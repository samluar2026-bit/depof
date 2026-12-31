// Depof Models: todos los modelos gratis de Depof SIN API key para quien la usa.
// Las claves de proveedor (OPENROUTER_API_KEY, GROQ_API_KEY, GEMINI_API_KEY) viven solo en los
// secretos de Edge Functions; Pollinations no necesita clave. Sin cuotas ni tokens a la vista.
// - GET                      → catálogo por categorías (texto, multimodal, imagen, video, audio).
// - GET /config              → configuración automática de GenerateDepofai (Gemini con GEMINI_API_KEY
//                              de los secretos de Supabase Depof). Nunca devuelve la clave.
// - POST /chat  {model, messages | prompt, system?, stream?, tools?...} → respuesta compatible con OpenAI.
// - POST /image {model, prompt, width?, height?, seed?}                  → { url } o { b64_json, mime_type }.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const err = (message: string, status: number, code: string) => json({ error: { message, code, type: "depof_models" } }, status);

const GATEWAY_FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-llm-gateway";
const POLL_TEXT = "https://text.pollinations.ai";
const POLL_IMAGE = "https://image.pollinations.ai";

type Category = "texto" | "multimodal" | "imagen" | "video" | "audio";
type Model = {
  id: string; name: string; provider: string; categories: Category[]; input: string[]; output: string[];
  context: number | null; tools: boolean; vision: boolean; reasoning: boolean; description: string; source: "depof" | "pollinations" | "lovable" | "gemini";
};

function categoriesOf(input: string[], output: string[]): Category[] {
  const c = new Set<Category>();
  if (output.includes("image")) c.add("imagen");
  if (output.includes("video") || input.includes("video")) c.add("video");
  if (output.includes("audio") || input.includes("audio")) c.add("audio");
  if (output.includes("text")) c.add("texto");
  if (input.some((m) => m !== "text")) c.add("multimodal");
  return [...c];
}

let cache: { at: number; models: Model[] } | null = null;

async function gatewayModels(): Promise<Model[]> {
  const res = await fetch(GATEWAY_FN, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) return [];
  const data = await res.json();
  return ((data?.models ?? []) as Record<string, any>[]).map((m) => ({
    id: m.id, name: m.name, provider: m.provider, input: m.input ?? ["text"], output: m.output ?? ["text"],
    categories: categoriesOf(m.input ?? ["text"], m.output ?? ["text"]), context: m.context ?? null,
    tools: !!m.features?.tools, vision: !!m.features?.vision, reasoning: !!m.features?.reasoning,
    description: m.description ?? "", source: "depof" as const,
  }));
}

async function lovableModels(): Promise<Model[]> {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) return [];
  const res = await fetch("https://ai.gateway.lovable.dev/v1/models", {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res?.ok) return [];
  const data = await res.json().catch(() => ({}));
  const rows = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
  return (rows as Record<string, any>[]).flatMap((m) => {
    const id = String(m?.id ?? m?.name ?? "").trim();
    if (!id) return [];
    const input = (m.input_modalities ?? m.architecture?.input_modalities ?? ["text"]).map(String);
    const output = (m.output_modalities ?? m.architecture?.output_modalities ?? ["text"]).map(String);
    const surfaces = Array.isArray(m.supported_surfaces) ? m.supported_surfaces.map(String) : [];
    if (surfaces.some((s) => /image/i.test(s)) && !output.includes("image")) output.push("image");
    if (surfaces.some((s) => /video/i.test(s)) && !output.includes("video")) output.push("video");
    if (surfaces.some((s) => /speech|audio|transcription/i.test(s)) && !output.includes("audio")) output.push("audio");
    const provider = String(m.owned_by ?? m.provider ?? id.split("/")[0] ?? "lovable");
    return [{
      id: `lovable/${id}`, name: String(m.name ?? m.display_name ?? id), provider: "lovable",
      input, output, categories: categoriesOf(input, output), context: Number(m.context_length ?? m.context_window) || null,
      tools: !!(m.features?.tools ?? m.supported_parameters?.includes?.("tools")),
      vision: input.includes("image") || !!m.features?.vision,
      reasoning: !!m.features?.reasoning || /reason/i.test(String(m.description ?? "")),
      description: String(m.description ?? `Modelo ${id} del gateway de Lovable (${provider}).`).slice(0, 280),
      source: "lovable" as const,
    }];
  });
}

async function pollinationsModels(): Promise<Model[]> {
  const out: Model[] = [];
  const [text, image] = await Promise.all([
    fetch(`${POLL_TEXT}/models`, { signal: AbortSignal.timeout(10_000) }).then((r) => r.ok ? r.json() : []).catch(() => []),
    fetch(`${POLL_IMAGE}/models`, { signal: AbortSignal.timeout(10_000) }).then((r) => r.ok ? r.json() : []).catch(() => []),
  ]);
  for (const m of (Array.isArray(text) ? text : []) as Record<string, any>[]) {
    if (!m?.name || (m.tier && m.tier !== "anonymous")) continue;
    const input = m.input_modalities ?? ["text"]; const output = m.output_modalities ?? ["text"];
    out.push({ id: `pollinations/${m.name}`, name: `Pollinations ${m.name}`, provider: "pollinations", input, output, categories: categoriesOf(input, output), context: null, tools: !!m.tools, vision: !!m.vision, reasoning: !!m.reasoning, description: m.description ?? "", source: "pollinations" });
  }
  for (const name of (Array.isArray(image) ? image : []) as unknown[]) {
    if (typeof name !== "string") continue;
    out.push({ id: `pollinations-image/${name}`, name: `Pollinations ${name} (imágenes)`, provider: "pollinations", input: ["text"], output: ["image"], categories: ["imagen"], context: null, tools: false, vision: false, reasoning: false, description: "Genera imágenes desde un texto.", source: "pollinations" });
  }
  return out;
}


// Modelos de Gemini con la GEMINI_API_KEY guardada en los secretos de Supabase Depof.
async function geminiModels(): Promise<Model[]> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return [];
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
    headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res?.ok) return [];
  const data = await res.json().catch(() => ({}));
  return ((data?.models ?? []) as Record<string, any>[]).flatMap((m) => {
    const name = String(m?.name ?? "").replace(/^models\//, "");
    if (!/^gem/i.test(name) || !(m.supportedGenerationMethods ?? []).includes("generateContent")) return [];
    if (/tts|embedding|live|native-audio/i.test(name)) return [];
    const img = /image/i.test(name);
    const input = ["text", "image"]; const output = img ? ["image", "text"] : ["text"];
    return [{
      id: `google-ai/${name}`, name: String(m.displayName ?? name), provider: "google", input, output,
      categories: categoriesOf(input, output), context: Number(m.inputTokenLimit) || null, tools: !img, vision: true,
      reasoning: !!m.thinking, description: String(m.description ?? "Gemini de Google, gestionado por Depof.").slice(0, 280), source: "gemini" as const,
    }];
  });
}

// Los que esta GEMINI_API_KEY puede usar (los 2.5 ya no se abren a cuentas nuevas).
const GEMINI_TEXT_PREF = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite"];
function preferred(models: Model[], prefs: string[], image: boolean): string {
  const g = models.filter((m) => m.source === "gemini" && (image ? m.output.includes("image") : !m.output.includes("image")));
  for (const p of prefs) { const f = g.find((m) => m.id === `google-ai/${p}`); if (f) return f.id; }
  return g.find((m) => /flash-lite/i.test(m.id))?.id ?? g[0]?.id ?? "";
}
function defaultText(models: Model[]) {
  return preferred(models, GEMINI_TEXT_PREF, false) || backupText(models);
}
function backupText(models: Model[]) {
  return models.find((m) => m.source === "pollinations" && m.categories.includes("texto"))?.id || "";
}
function defaultImage(models: Model[]) {
  // La clave de Gemini no tiene cupo gratis de imágenes: por defecto, Pollinations (gratis y sin clave).
  return models.find((m) => m.id.startsWith("pollinations-image/"))?.id || models.find((m) => m.categories.includes("imagen"))?.id || "pollinations-image/sana";
}

// Configuración automática de GenerateDepofai: la decide el servidor, nadie la rellena a mano.
async function serverConfig() {
  const models = await catalog();
  const texto = defaultText(models);
  return {
    // modelo vacío = el servidor elige (Gemini y, si falla, respaldo). modeloActivo es solo informativo.
    origen: "supabase-depof", gemini: texto.startsWith("google-ai/"), modeloActivo: texto, imagenActiva: defaultImage(models),
    modelo: "", sistema: "Eres el asistente de esta web. Responde claro, amable y breve.", tono: "natural",
    idioma: "español", temperatura: 0.7, maxTokens: 800, formato: "texto", memoria: true, maxHistorial: 20,
    respaldo: true, auto: true, imagen: { modelo: "", ancho: 1024, alto: 1024 },
  };
}

async function catalog(): Promise<Model[]> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.models;
  const [g, a, b, c] = await Promise.all([geminiModels().catch(() => []), gatewayModels().catch(() => []), pollinationsModels().catch(() => []), lovableModels().catch(() => [])]);
  const seen = new Set<string>();
  const models = [...g, ...a, ...b, ...c].filter((m) => !seen.has(m.id) && !!seen.add(m.id));
  if (!models.length && cache) return cache.models;
  cache = { at: Date.now(), models };
  return models;
}

function upstreamFor(model: string) {
  if (model.startsWith("groq/")) return { url: "https://api.groq.com/openai/v1/chat/completions", key: Deno.env.get("GROQ_API_KEY"), model: model.slice(5), headers: {} as Record<string, string>, openrouter: false };
  if (model.startsWith("google-ai/")) return { url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", key: Deno.env.get("GEMINI_API_KEY"), model: model.slice(10), headers: {}, openrouter: false };
  return { url: "https://openrouter.ai/api/v1/chat/completions", key: Deno.env.get("OPENROUTER_API_KEY"), model, headers: { "HTTP-Referer": "https://depof.lovable.app", "X-Title": "Depof Models" }, openrouter: true };
}

// Quita el uso de tokens: Depof lo gestiona, nadie tiene que verlo.
function hideUsage(text: string) {
  try { const j = JSON.parse(text); if (j && typeof j === "object") delete j.usage; return JSON.stringify(j); } catch { return text; }
}

async function chat(req: Request) {
  let input: Record<string, any>;
  try { input = await req.json(); } catch { return err("El cuerpo debe ser JSON.", 400, "bad_json"); }
  const models = await catalog();
  if (input?.model) return chatWith(String(input.model), input, models);
  // Sin modelo: Gemini (GEMINI_API_KEY de Supabase Depof) y, si falla, el respaldo gratis.
  const first = defaultText(models);
  const res = await chatWith(first, input, models);
  const backup = backupText(models);
  if (res.ok || input.stream || !backup || backup === first) return res;
  return chatWith(backup, input, models);
}

async function chatWith(id: string, input: Record<string, any>, models: Model[]) {
  const model = models.find((m) => m.id === id);
  if (!model || !model.output.includes("text")) return err("Ese modelo de texto no está en Depof models ahora mismo. Mira la lista con chatdepofAi.models().", 400, "model_unavailable");
  let messages = Array.isArray(input.messages) ? input.messages : [];
  if (!messages.length && typeof input.prompt === "string") messages = [{ role: "user", content: input.prompt }];
  if (typeof input.system === "string" && input.system) messages = [{ role: "system", content: input.system }, ...messages];
  if (messages.length < 1 || messages.length > 200) return err("Faltan messages o prompt.", 400, "bad_messages");
  const payload: Record<string, unknown> = { ...input, messages };
  for (const k of ["prompt", "system", "model", "models", "provider", "route", "max_completion_tokens"]) delete payload[k];
  if (!model.tools) { delete payload.tools; delete payload.tool_choice; delete payload.parallel_tool_calls; }
  if (!model.vision) payload.messages = messages.map((m: any) => Array.isArray(m?.content) ? { ...m, content: m.content.filter((p: any) => p?.type !== "image_url") } : m);

  let url: string; let headers: Record<string, string> = { "Content-Type": "application/json" };
  if (model.source === "lovable") { url = "https://ai.gateway.lovable.dev/v1/chat/completions"; const key = Deno.env.get("LOVABLE_API_KEY"); if (!key) return err("LOVABLE_API_KEY no está configurada en los secretos de Depof.", 503, "not_configured"); headers = { ...headers, Authorization: `Bearer ${key}` }; payload.model = id.slice("lovable/".length); }
  else if (model.source === "pollinations") { url = `${POLL_TEXT}/openai`; payload.model = id.slice("pollinations/".length); }
  else {
    const up = upstreamFor(id);
    if (!up.key) return err("Este modelo no está activo en los servidores de Depof ahora mismo. Prueba otro.", 503, "not_configured");
    url = up.url; payload.model = up.model; headers = { ...headers, Authorization: `Bearer ${up.key}`, ...up.headers };
    if (!up.openrouter) { delete payload.reasoning; delete payload.include_reasoning; }
  }
  const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(120_000) }).catch((e) => e as Error);
  if (res instanceof Error) return err("El modelo tardó demasiado en responder.", 504, "timeout");
  const out = { ...cors, "Content-Type": res.headers.get("content-type") ?? "application/json", "X-Depof-Model": id };
  if (payload.stream) return new Response(res.body, { status: res.status, headers: out });
  const text = await res.text();
  if (res.status === 429) return err("Este modelo está muy ocupado ahora. Prueba en unos segundos u otro modelo.", 429, "busy");
  return new Response(hideUsage(text), { status: res.status, headers: out });
}

async function image(req: Request) {
  let input: Record<string, any>;
  try { input = await req.json(); } catch { return err("El cuerpo debe ser JSON.", 400, "bad_json"); }
  const prompt = String(input?.prompt ?? "").trim().slice(0, 2000);
  if (!prompt) return err("Falta prompt.", 400, "missing_prompt");
  const models = await catalog();
  const id = String(input?.model ?? "") || defaultImage(models);
  const model = models.find((m) => m.id === id);
  if (!model || !model.output.includes("image")) return err("Ese modelo no genera imágenes. Elige uno de la categoría Imágenes.", 400, "not_image_model");
  if (model.source === "lovable") {
    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) return err("LOVABLE_API_KEY no está configurada en los secretos de Depof.", 503, "not_configured");
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: id.slice("lovable/".length), modalities: ["image", "text"], messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(120_000),
    }).catch((e) => e as Error);
    if (res instanceof Error) return err("La generación tardó demasiado.", 504, "timeout");
    const body = await res.json().catch(() => ({}));
    const image = body?.choices?.[0]?.message?.images?.[0]?.image_url?.url ?? body?.data?.[0]?.url;
    if (!res.ok || !image) return err(body?.error?.message ?? "El modelo de Lovable no devolvió una imagen.", 502, "no_image");
    return json({ model: id, url: image });
  }
  if (id.startsWith("pollinations-image/")) {
    const w = Math.min(Math.max(Math.round(Number(input.width) || 768), 64), 1024);
    const h = Math.min(Math.max(Math.round(Number(input.height) || 768), 64), 1024);
    const q = new URLSearchParams({ model: id.slice("pollinations-image/".length), width: String(w), height: String(h), nologo: "true" });
    if (Number.isFinite(Number(input.seed))) q.set("seed", String(Math.round(Number(input.seed))));
    return json({ model: id, url: `${POLL_IMAGE}/prompt/${encodeURIComponent(prompt)}?${q}` });
  }
  if (id.startsWith("google-ai/")) {
    const key = Deno.env.get("GEMINI_API_KEY");
    if (!key) return err("Este modelo no está activo en los servidores de Depof ahora mismo.", 503, "not_configured");
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${id.slice(10)}:generateContent`, {
      method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["TEXT", "IMAGE"] } }),
      signal: AbortSignal.timeout(120_000),
    }).catch((e) => e as Error);
    if (res instanceof Error) return err("La imagen tardó demasiado.", 504, "timeout");
    const body = await res.json().catch(() => ({}));
    const part = (body?.candidates?.[0]?.content?.parts ?? []).find((p: any) => p?.inlineData?.data);
    if (!res.ok || !part) return err(body?.error?.message ?? "El modelo no devolvió imagen.", 502, "no_image");
    return json({ model: id, b64_json: part.inlineData.data, mime_type: part.inlineData.mimeType });
  }
  // Modelos de OpenRouter que devuelven imagen por chat.
  const up = upstreamFor(id);
  if (!up.key) return err("Este modelo no está activo en los servidores de Depof ahora mismo.", 503, "not_configured");
  const res = await fetch(up.url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${up.key}`, ...up.headers }, body: JSON.stringify({ model: up.model, modalities: ["image", "text"], messages: [{ role: "user", content: prompt }] }), signal: AbortSignal.timeout(120_000) }).catch((e) => e as Error);
  if (res instanceof Error) return err("La imagen tardó demasiado.", 504, "timeout");
  const body = await res.json().catch(() => ({}));
  const url = body?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!res.ok || !url) return err(body?.error?.message ?? "El modelo no devolvió imagen.", 502, "no_image");
  return json({ model: id, url });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const path = new URL(req.url).pathname;
  try {
    if (req.method === "GET" && path.endsWith("/config")) return json(await serverConfig());
    if (req.method === "GET") {
      const models = await catalog();
      const count = (c: Category) => models.filter((m) => m.categories.includes(c)).length;
      return json({ name: "Depof models", updatedAt: new Date(cache?.at ?? Date.now()).toISOString(), categories: { texto: count("texto"), multimodal: count("multimodal"), imagen: count("imagen"), video: count("video"), audio: count("audio") }, models });
    }
    if (req.method !== "POST") return err("Método no permitido.", 405, "method_not_allowed");
    if (path.endsWith("/image")) return await image(req);
    return await chat(req);
  } catch (e) {
    console.error("depof-models", e);
    return err("No se pudo procesar la solicitud.", 500, "server_error");
  }
});
