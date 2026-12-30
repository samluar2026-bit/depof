// Lovable Gateway proxy for Depof Models.
// This function runs in Depof's Lovable Cloud backend, where LOVABLE_API_KEY is managed by Lovable.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const err = (message: string, status: number, code: string) =>
  json({ error: { message, code, type: "depof_lovable_gateway" } }, status);

type Category = "texto" | "multimodal" | "imagen" | "video" | "audio";
type Model = {
  id: string;
  name: string;
  provider: string;
  categories: Category[];
  input: string[];
  output: string[];
  context: number | null;
  tools: boolean;
  vision: boolean;
  reasoning: boolean;
  description: string;
  source: "lovable";
};

function apiKey(): string {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) throw new Error("LOVABLE_API_KEY no está disponible en el backend de Lovable Cloud.");
  return key;
}

function categoriesOf(input: string[], output: string[]): Category[] {
  const categories = new Set<Category>();
  if (output.includes("image")) categories.add("imagen");
  if (output.includes("video") || input.includes("video")) categories.add("video");
  if (output.includes("audio") || input.includes("audio")) categories.add("audio");
  if (output.includes("text")) categories.add("texto");
  if (input.some((modality) => modality !== "text")) categories.add("multimodal");
  return [...categories];
}

let cache: { at: number; models: Model[] } | null = null;

async function loadModels(): Promise<Model[]> {
  const response = await fetch("https://ai.gateway.lovable.dev/v1/models", {
    headers: { Authorization: "Bearer " + apiKey(), Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Lovable AI Gateway respondió " + response.status + " al cargar los modelos.");
  const data = await response.json().catch(() => ({}));
  const rows = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
  return (rows as Record<string, any>[]).flatMap((model) => {
    const rawId = String(model?.id ?? model?.name ?? "").trim();
    if (!rawId) return [];
    const inputRaw = model.input_modalities ?? model.architecture?.input_modalities;
    const outputRaw = model.output_modalities ?? model.architecture?.output_modalities;
    const input = (Array.isArray(inputRaw) ? inputRaw : ["text"]).map(String);
    const output = (Array.isArray(outputRaw) ? outputRaw : ["text"]).map(String);
    const surfaces = Array.isArray(model.supported_surfaces) ? model.supported_surfaces.map(String) : [];
    if (surfaces.some((surface) => /image/i.test(surface)) && !output.includes("image")) output.push("image");
    if (surfaces.some((surface) => /video/i.test(surface)) && !output.includes("video")) output.push("video");
    if (surfaces.some((surface) => /speech|audio|transcription/i.test(surface)) && !output.includes("audio")) output.push("audio");
    const owner = String(model.owned_by ?? model.provider ?? rawId.split("/")[0] ?? "lovable");
    return [{
      id: "lovable/" + rawId,
      name: String(model.name ?? model.display_name ?? rawId),
      provider: "lovable",
      input,
      output,
      categories: categoriesOf(input, output),
      context: Number(model.context_length ?? model.context_window) || null,
      tools: !!(model.features?.tools ?? model.supported_parameters?.includes?.("tools")),
      vision: input.includes("image") || !!model.features?.vision,
      reasoning: !!model.features?.reasoning || /reason/i.test(String(model.description ?? "")),
      description: String(model.description ?? ("Modelo " + rawId + " de Lovable AI Gateway (" + owner + ").")).slice(0, 280),
      source: "lovable" as const,
    }];
  });
}

async function catalog(): Promise<Model[]> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.models;
  const models = await loadModels();
  cache = { at: Date.now(), models };
  return models;
}

function hideUsage(value: string): string {
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed === "object") delete parsed.usage;
    return JSON.stringify(parsed);
  } catch {
    return value;
  }
}

async function chat(request: Request) {
  let input: Record<string, any>;
  try {
    input = await request.json();
  } catch {
    return err("El cuerpo debe ser JSON.", 400, "bad_json");
  }
  const models = await catalog();
  const requestedModel = String(input?.model ?? "");
  const model = models.find((item) => item.id === requestedModel);
  if (!model || !model.output.includes("text")) return err("Ese modelo de Lovable no está disponible para texto.", 400, "model_unavailable");

  let messages = Array.isArray(input.messages) ? input.messages : [];
  if (!messages.length && typeof input.prompt === "string") messages = [{ role: "user", content: input.prompt }];
  if (typeof input.system === "string" && input.system) messages = [{ role: "system", content: input.system }, ...messages];
  if (!messages.length || messages.length > 200) return err("Faltan messages o prompt.", 400, "bad_messages");

  const payload: Record<string, any> = { ...input, messages, model: requestedModel.slice("lovable/".length) };
  for (const field of ["prompt", "system", "models", "provider", "route"]) delete payload[field];
  if (!model.tools) {
    delete payload.tools;
    delete payload.tool_choice;
    delete payload.parallel_tool_calls;
  }
  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(120000),
  }).catch((error) => error as Error);
  if (response instanceof Error) return err("El modelo de Lovable tardó demasiado en responder.", 504, "timeout");
  const headers = { ...cors, "Content-Type": response.headers.get("content-type") ?? "application/json" };
  if (payload.stream) return new Response(response.body, { status: response.status, headers });
  return new Response(hideUsage(await response.text()), { status: response.status, headers });
}

async function image(request: Request) {
  let input: Record<string, any>;
  try {
    input = await request.json();
  } catch {
    return err("El cuerpo debe ser JSON.", 400, "bad_json");
  }
  const prompt = String(input?.prompt ?? "").trim().slice(0, 2000);
  if (!prompt) return err("Falta prompt.", 400, "missing_prompt");
  const requestedModel = String(input?.model ?? "");
  const models = await catalog();
  const model = models.find((item) => item.id === requestedModel);
  if (!model || !model.output.includes("image")) return err("Ese modelo de Lovable no genera imágenes.", 400, "not_image_model");

  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey(), "Content-Type": "application/json" },
    body: JSON.stringify({
      model: requestedModel.slice("lovable/".length),
      modalities: ["image", "text"],
      messages: [{ role: "user", content: prompt }],
    }),
    signal: AbortSignal.timeout(120000),
  }).catch((error) => error as Error);
  if (response instanceof Error) return err("La generación de imágenes tardó demasiado.", 504, "timeout");
  const body = await response.json().catch(() => ({}));
  const imageData = body?.choices?.[0]?.message?.images?.[0]?.image_url;
  const url = typeof imageData === "string" ? imageData : imageData?.url ?? body?.data?.[0]?.url;
  const b64 = imageData?.b64_json ?? body?.data?.[0]?.b64_json;
  const mime = imageData?.mime_type ?? body?.data?.[0]?.mime_type ?? "image/png";
  if (!response.ok || (!url && !b64)) {
    return err(body?.error?.message ?? "Lovable AI Gateway no devolvió una imagen.", 502, "no_image");
  }
  return json(url ? { model: requestedModel, url } : { model: requestedModel, b64_json: b64, mime_type: mime });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (request.method === "GET") {
      const models = await catalog();
      const count = (category: Category) => models.filter((model) => model.categories.includes(category)).length;
      return json({
        name: "Lovable Gateway",
        updatedAt: new Date(cache?.at ?? Date.now()).toISOString(),
        categories: {
          texto: count("texto"),
          multimodal: count("multimodal"),
          imagen: count("imagen"),
          video: count("video"),
          audio: count("audio"),
        },
        models,
      });
    }
    if (request.method !== "POST") return err("Método no permitido.", 405, "method_not_allowed");
    if (new URL(request.url).pathname.endsWith("/image")) return await image(request);
    return await chat(request);
  } catch (error) {
    console.error("depof-lovable-gateway", error);
    const message = error instanceof Error ? error.message : "No se pudo procesar la solicitud.";
    const missingKey = message.includes("LOVABLE_API_KEY");
    return err(message, missingKey ? 503 : 502, missingKey ? "not_configured" : "gateway_unavailable");
  }
});
