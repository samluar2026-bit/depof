import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

// ===== Proveedores compatibles (texto con formato OpenAI chat/completions) =====
type Prov = { url: string; key: string; label: string; auth?: "bearer" | "anthropic" };
const TEXT_PROVIDERS: Record<string, Prov> = {
  groq: { label: "Groq", url: "https://api.groq.com/openai/v1/chat/completions", key: "GROQ_API_KEY" },
  openai: { label: "OpenAI", url: "https://api.openai.com/v1/chat/completions", key: "OPENAI_API_KEY" },
  gemini: { label: "Google Gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", key: "GEMINI_API_KEY" },
  anthropic: { label: "Anthropic Claude", url: "https://api.anthropic.com/v1/chat/completions", key: "ANTHROPIC_API_KEY", auth: "anthropic" },
  openrouter: { label: "OpenRouter", url: "https://openrouter.ai/api/v1/chat/completions", key: "OPENROUTER_API_KEY" },
  mistral: { label: "Mistral", url: "https://api.mistral.ai/v1/chat/completions", key: "MISTRAL_API_KEY" },
  deepseek: { label: "DeepSeek", url: "https://api.deepseek.com/chat/completions", key: "DEEPSEEK_API_KEY" },
  xai: { label: "xAI Grok", url: "https://api.x.ai/v1/chat/completions", key: "XAI_API_KEY" },
  together: { label: "Together AI", url: "https://api.together.xyz/v1/chat/completions", key: "TOGETHER_API_KEY" },
  fireworks: { label: "Fireworks", url: "https://api.fireworks.ai/inference/v1/chat/completions", key: "FIREWORKS_API_KEY" },
  cerebras: { label: "Cerebras", url: "https://api.cerebras.ai/v1/chat/completions", key: "CEREBRAS_API_KEY" },
  perplexity: { label: "Perplexity", url: "https://api.perplexity.ai/chat/completions", key: "PERPLEXITY_API_KEY" },
  deepinfra: { label: "DeepInfra", url: "https://api.deepinfra.com/v1/openai/chat/completions", key: "DEEPINFRA_API_KEY" },
  sambanova: { label: "SambaNova", url: "https://api.sambanova.ai/v1/chat/completions", key: "SAMBANOVA_API_KEY" },
  nvidia: { label: "NVIDIA NIM", url: "https://integrate.api.nvidia.com/v1/chat/completions", key: "NVIDIA_API_KEY" },
  huggingface: { label: "Hugging Face", url: "https://router.huggingface.co/v1/chat/completions", key: "HF_TOKEN" },
  cohere: { label: "Cohere", url: "https://api.cohere.ai/compatibility/v1/chat/completions", key: "COHERE_API_KEY" },
  moonshot: { label: "Moonshot Kimi", url: "https://api.moonshot.ai/v1/chat/completions", key: "MOONSHOT_API_KEY" },
  qwen: { label: "Alibaba Qwen", url: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions", key: "DASHSCOPE_API_KEY" },
  zai: { label: "Z.ai GLM", url: "https://api.z.ai/api/paas/v4/chat/completions", key: "ZAI_API_KEY" },
  novita: { label: "Novita", url: "https://api.novita.ai/openai/v1/chat/completions", key: "NOVITA_API_KEY" },
  hyperbolic: { label: "Hyperbolic", url: "https://api.hyperbolic.xyz/v1/chat/completions", key: "HYPERBOLIC_API_KEY" },
  nebius: { label: "Nebius", url: "https://api.studio.nebius.com/v1/chat/completions", key: "NEBIUS_API_KEY" },
  github: { label: "GitHub Models", url: "https://models.github.ai/inference/chat/completions", key: "GITHUB_TOKEN" },
};
const authHeaders = (p: Prov, key: string): Record<string, string> =>
  p.auth === "anthropic"
    ? { "x-api-key": key, "anthropic-version": "2023-06-01", "Authorization": `Bearer ${key}` }
    : { "Authorization": `Bearer ${key}` };
// ===== fin proveedores =====

// ===== Generación de imágenes con la clave guardada =====
const IMAGE_PROVIDERS: Record<string, { label: string; key: string; ejemplo: string }> = {
  openai: { label: "OpenAI", key: "OPENAI_API_KEY", ejemplo: "gpt-image-1" },
  gemini: { label: "Google Gemini / Imagen", key: "GEMINI_API_KEY", ejemplo: "gemini-2.5-flash-image" },
  xai: { label: "xAI Grok", key: "XAI_API_KEY", ejemplo: "grok-2-image" },
  openrouter: { label: "OpenRouter", key: "OPENROUTER_API_KEY", ejemplo: "google/gemini-2.5-flash-image" },
  together: { label: "Together AI", key: "TOGETHER_API_KEY", ejemplo: "black-forest-labs/FLUX.1-schnell" },
  deepinfra: { label: "DeepInfra", key: "DEEPINFRA_API_KEY", ejemplo: "black-forest-labs/FLUX-1-schnell" },
  nebius: { label: "Nebius", key: "NEBIUS_API_KEY", ejemplo: "black-forest-labs/flux-schnell" },
  huggingface: { label: "Hugging Face", key: "HF_TOKEN", ejemplo: "black-forest-labs/FLUX.1-schnell" },
  replicate: { label: "Replicate", key: "REPLICATE_API_TOKEN", ejemplo: "black-forest-labs/flux-schnell" },
  fal: { label: "fal.ai", key: "FAL_KEY", ejemplo: "fal-ai/flux/schnell" },
  recraft: { label: "Recraft", key: "RECRAFT_API_TOKEN", ejemplo: "recraftv3" },
};

const toB64 = (buf: ArrayBuffer) => {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
type Img = { b64_json?: string; url?: string };
const fromDataOrUrl = (u: string): Img => {
  const m = /^data:[^;]+;base64,(.+)$/.exec(u);
  return m ? { b64_json: m[1] } : { url: u };
};

async function generateImage(provider: string, key: string, model: string, prompt: string, n: number, size: string) {
  const [w, h] = size.split("x").map(Number);
  const j = (body: unknown, extra: Record<string, string> = {}) => ({
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}`, ...extra },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000),
  });
  const read = async (r: Response) => {
    const t = await r.text();
    try { return JSON.parse(t); } catch { return { error: t.slice(0, 500) || "Respuesta no válida" }; }
  };
  const fail = (status: number, body: unknown) => ({ status, body });
  const ok = (data: Img[]) => ({ status: 200, body: { created: Math.floor(Date.now() / 1000), provider, model, data } });
  const openaiLike = async (url: string, body: Record<string, unknown>) => {
    const r = await fetch(url, j(body));
    const d = await read(r);
    if (!r.ok) return fail(r.status, d);
    return ok((d.data ?? []).map((x: Img) => ({ b64_json: x.b64_json, url: x.url })));
  };

  switch (provider) {
    case "openai":
      return openaiLike("https://api.openai.com/v1/images/generations", { model, prompt, n, size });
    case "xai":
      return openaiLike("https://api.x.ai/v1/images/generations", { model, prompt, n, response_format: "b64_json" });
    case "together":
      return openaiLike("https://api.together.xyz/v1/images/generations", { model, prompt, n, width: w, height: h, response_format: "b64_json" });
    case "deepinfra":
      return openaiLike("https://api.deepinfra.com/v1/openai/images/generations", { model, prompt, n, size, response_format: "b64_json" });
    case "nebius":
      return openaiLike("https://api.studio.nebius.com/v1/images/generations", { model, prompt, width: w, height: h, response_format: "b64_json" });
    case "recraft":
      return openaiLike("https://external.api.recraft.ai/v1/images/generations", { model, prompt, n, size, response_format: "b64_json" });
    case "gemini": {
      const base = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`;
      const hdr = { "Content-Type": "application/json", "x-goog-api-key": key };
      if (model.startsWith("imagen")) {
        const r = await fetch(`${base}:predict`, { method: "POST", headers: hdr, body: JSON.stringify({ instances: [{ prompt }], parameters: { sampleCount: n } }), signal: AbortSignal.timeout(120000) });
        const d = await read(r);
        if (!r.ok) return fail(r.status, d);
        return ok((d.predictions ?? []).map((p: { bytesBase64Encoded?: string }) => ({ b64_json: p.bytesBase64Encoded })));
      }
      const r = await fetch(`${base}:generateContent`, { method: "POST", headers: hdr, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["TEXT", "IMAGE"] } }), signal: AbortSignal.timeout(120000) });
      const d = await read(r);
      if (!r.ok) return fail(r.status, d);
      const parts = d.candidates?.[0]?.content?.parts ?? [];
      return ok(parts.filter((p: { inlineData?: unknown }) => p.inlineData).map((p: { inlineData: { data: string } }) => ({ b64_json: p.inlineData.data })));
    }
    case "openrouter": {
      const r = await fetch("https://openrouter.ai/api/v1/chat/completions", j({ model, modalities: ["image", "text"], messages: [{ role: "user", content: prompt }] }));
      const d = await read(r);
      if (!r.ok) return fail(r.status, d);
      const imgs = d.choices?.[0]?.message?.images ?? [];
      return ok(imgs.map((i: { image_url?: { url?: string } }) => fromDataOrUrl(i.image_url?.url ?? "")));
    }
    case "huggingface": {
      const r = await fetch(`https://router.huggingface.co/hf-inference/models/${model}`, j({ inputs: prompt }, { "Accept": "image/png" }));
      if (!r.ok) return fail(r.status, await read(r));
      return ok([{ b64_json: toB64(await r.arrayBuffer()) }]);
    }
    case "replicate": {
      const r = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, j({ input: { prompt, num_outputs: n } }, { "Prefer": "wait=60" }));
      const d = await read(r);
      if (!r.ok) return fail(r.status, d);
      if (d.status && d.status !== "succeeded") return fail(202, { error: "Replicate sigue procesando la imagen", status: d.status, id: d.id });
      const out = Array.isArray(d.output) ? d.output : [d.output];
      return ok(out.filter(Boolean).map((u: string) => ({ url: u })));
    }
    case "fal": {
      const r = await fetch(`https://fal.run/${model}`, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Key ${key}` }, body: JSON.stringify({ prompt, num_images: n }), signal: AbortSignal.timeout(120000) });
      const d = await read(r);
      if (!r.ok) return fail(r.status, d);
      return ok((d.images ?? []).map((i: { url: string }) => fromDataOrUrl(i.url)));
    }
  }
  return fail(400, { error: "Proveedor de imágenes no compatible" });
}
// ===== fin imágenes =====

const providerList = () => ({
  texto: Object.entries(TEXT_PROVIDERS).map(([id, p]) => ({ id, nombre: p.label, keyName: p.key })),
  imagenes: Object.entries(IMAGE_PROVIDERS).map(([id, p]) => ({ id, nombre: p.label, keyName: p.key, modeloEjemplo: p.ejemplo })),
});

async function getSavedKey(spaceId: string, keyName: string) {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) throw new Error("Faltan secretos internos de Supabase");
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.from("depof_api_keys").select("value")
    .eq("space_id", spaceId).eq("name", keyName).maybeSingle();
  if (error || typeof data?.value !== "string") return null;
  const { data: plain, error: decryptError } = await admin.rpc("depof_decrypt_secret", { p_value: data.value });
  return decryptError || typeof plain !== "string" ? null : plain;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method === "GET") return json(providerList());
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const input = await req.json();
    const { spaceId, provider = "groq", model, messages, tools, tool_choice, response_format } = input ?? {};
    const isImage = input?.type === "image" || input?.task === "image";
    const keyName = input?.keyName ?? (isImage ? IMAGE_PROVIDERS[provider]?.key : TEXT_PROVIDERS[provider]?.key) ?? "GROQ_API_KEY";

    if (typeof spaceId !== "string" || !/^[0-9a-f-]{36}$/i.test(spaceId)) {
      return json({ error: "spaceId no válido" }, 400);
    }
    if (typeof keyName !== "string" || !/^[A-Z][A-Z0-9_]{0,99}$/.test(keyName)) {
      return json({ error: "keyName no válido" }, 400);
    }
    if (typeof model !== "string" || !/^[a-zA-Z0-9._:/-]{1,120}$/.test(model) || model.includes("..")) {
      return json({ error: "model no válido" }, 400);
    }

    if (isImage) {
      if (!IMAGE_PROVIDERS[provider]) {
        return json({ error: `Proveedor de imágenes no compatible. Usa: ${Object.keys(IMAGE_PROVIDERS).join(", ")}` }, 400);
      }
      const prompt = input?.prompt;
      if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 4000) {
        return json({ error: "prompt debe tener entre 1 y 4000 caracteres" }, 400);
      }
      const n = Math.min(Math.max(Math.floor(Number(input.n) || 1), 1), 4);
      const size = typeof input.size === "string" && /^\d{3,4}x\d{3,4}$/.test(input.size) ? input.size : "1024x1024";
      const key = await getSavedKey(spaceId, keyName);
      if (!key) return json({ error: "No se encontró esa API Key para el espacio" }, 404);
      const result = await generateImage(provider, key, model, prompt, n, size);
      return json(result.body, result.status);
    }

    const prov = TEXT_PROVIDERS[provider];
    if (!prov) {
      return json({ error: `Proveedor no compatible. Usa: ${Object.keys(TEXT_PROVIDERS).join(", ")}` }, 400);
    }
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 30) {
      return json({ error: "messages debe contener entre 1 y 30 mensajes" }, 400);
    }

    const isValidContent = (content: unknown): boolean => {
      if (typeof content === "string") return content.length <= 20000;
      if (content === null) return true;
      if (!Array.isArray(content) || content.length < 1 || content.length > 16) return false;

      return content.every((part) => {
        if (!part || typeof part !== "object" || Array.isArray(part)) return false;
        if (part.type === "text") {
          return typeof part.text === "string" && part.text.length <= 20000;
        }
        if (part.type === "image_url") {
          const imageUrl = typeof part.image_url === "string"
            ? part.image_url
            : part.image_url && typeof part.image_url === "object" &&
                !Array.isArray(part.image_url)
              ? part.image_url.url
              : null;
          const validUrl = typeof imageUrl === "string" &&
            imageUrl.length <= 7_000_000 &&
            (/^https:\/\//i.test(imageUrl) ||
              /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/]+=*$/i.test(imageUrl));
          const detail = typeof part.image_url === "object" && part.image_url !== null
            ? part.image_url.detail
            : undefined;
          return validUrl && (detail === undefined || ["auto", "low", "high"].includes(detail));
        }
        return false;
      });
    };

    let totalChars = 0;
    for (const message of messages) {
      if (!message || typeof message !== "object" ||
          !["system", "user", "assistant", "tool"].includes(message.role) ||
          !isValidContent(message.content)) {
        return json({ error: "Formato de messages no válido" }, 400);
      }
      if (message.role === "tool" && typeof message.tool_call_id !== "string") {
        return json({ error: "Los mensajes tool requieren tool_call_id" }, 400);
      }
      if (message.tool_calls !== undefined && !Array.isArray(message.tool_calls)) {
        return json({ error: "tool_calls debe ser un arreglo" }, 400);
      }
      totalChars += message.content === null ? 0 : JSON.stringify(message.content).length;
      totalChars += message.tool_calls ? JSON.stringify(message.tool_calls).length : 0;
    }
    if (totalChars > 8_000_000) return json({ error: "La solicitud es demasiado grande" }, 413);

    if (tools !== undefined) {
      if (!Array.isArray(tools) || tools.length > 32 ||
          tools.some((tool) => !tool || tool.type !== "function" ||
            !tool.function || typeof tool.function.name !== "string" ||
            !/^[a-zA-Z0-9_-]{1,64}$/.test(tool.function.name))) {
        return json({ error: "Formato de tools no válido. Usa herramientas de tipo function." }, 400);
      }
      if (JSON.stringify(tools).length > 30000) {
        return json({ error: "La definición de tools es demasiado grande" }, 413);
      }
    }
    if (tool_choice !== undefined &&
        !(typeof tool_choice === "string" || (tool_choice && typeof tool_choice === "object" && !Array.isArray(tool_choice)))) {
      return json({ error: "tool_choice no válido" }, 400);
    }
    if (response_format !== undefined &&
        (!response_format || typeof response_format !== "object" || Array.isArray(response_format) ||
          !["json_object", "json_schema", "text"].includes(response_format.type) ||
          JSON.stringify(response_format).length > 30000)) {
      return json({ error: "response_format no válido" }, 400);
    }

    const savedValue = await getSavedKey(spaceId, keyName);
    if (!savedValue) return json({ error: "No se encontró esa API Key para el espacio" }, 404);

    const upstream = await fetch(prov.url, {
      method: "POST",
      headers: { ...authHeaders(prov, savedValue), "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        max_tokens: Math.min(Math.max(Number(input.max_tokens) || 1024, 1), 8192),
        ...(typeof input.temperature === "number"
          ? { temperature: Math.min(Math.max(input.temperature, 0), 2) }
          : {}),
        ...(tools !== undefined ? { tools } : {}),
        ...(tool_choice !== undefined ? { tool_choice } : {}),
        ...(response_format !== undefined ? { response_format } : {}),
      }),
      signal: AbortSignal.timeout(90000),
    });

    const responseText = await upstream.text();
    let responseBody: unknown;
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      responseBody = { error: "El proveedor devolvió una respuesta no válida" };
    }

    return json(responseBody, upstream.status);
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return json({ error: "El proveedor tardó demasiado en responder" }, 504);
    }
    console.error("depof-ai-proxy:", error);
    return json({ error: "No se pudo procesar la solicitud" }, 500);
  }
});
