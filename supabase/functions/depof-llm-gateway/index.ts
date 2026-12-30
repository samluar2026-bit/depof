// Depof Gateway: API compatible con OpenAI para los modelos GRATIS de OpenRouter.
// - GET  ?catalog=1        → modelos gratis vigentes (en vivo desde OpenRouter, sin los retirados).
// - POST {action:"create_key"} → crea una clave dgw_ con modelo, funciones y cuotas (se muestra una sola vez).
// - POST {action:"usage", key}  → uso de hoy de esa clave.
// - POST {action:"revoke_key", key} → revoca la clave para siempre.
// - POST /chat/completions (Authorization: Bearer dgw_...) → reenvía a OpenRouter con la clave de Depof.
// - POST /images/generations (Authorization: Bearer dgw_...) → genera imágenes con el modelo de la clave.
// Proveedores: OpenRouter (modelos gratis), Groq (GROQ_API_KEY) y Google AI Studio (GEMINI_API_KEY).
// Las claves de proveedor viven solo en los secretos de Edge Functions.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-depof-task",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const err = (message: string, status: number, code: string) => json({ error: { message, code, type: "depof_gateway" } }, status);

const MAX_TOKENS = 80_000;
const MAX_DAILY = 500;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

type OrModel = {
  id: string; name: string; created: number; context_length: number; description?: string;
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
  pricing?: Record<string, string>; supported_parameters?: string[];
  top_provider?: { max_completion_tokens?: number | null }; expiration_date?: string | null;
};
export type GatewayModel = {
  id: string; name: string; provider: string; context: number; maxOutput: number | null;
  input: string[]; output: string[]; features: { tools: boolean; vision: boolean; reasoning: boolean; json: boolean; audio: boolean; video: boolean };
  expires: string | null; description: string;
};

let cache: { at: number; models: GatewayModel[] } | null = null;
const isFree = (m: OrModel) => m.id.endsWith(":free") || (Object.keys(m.pricing ?? {}).length > 0 && ["prompt", "completion", "request", "image"].every((k) => !m.pricing?.[k] || Number(m.pricing[k]) === 0));
const PROVIDER_NAMES: Record<string, string> = { groq: "Groq", "google-ai": "Google AI Studio (Gemini)", openai: "OpenAI", anthropic: "Anthropic", google: "Google", "meta-llama": "Meta", meta: "Meta", "x-ai": "xAI", deepseek: "DeepSeek", mistralai: "Mistral", qwen: "Qwen", nvidia: "NVIDIA", "z-ai": "Z.ai (GLM)", moonshotai: "Moonshot (Kimi)", microsoft: "Microsoft", cohere: "Cohere", liquid: "Liquid", "prime-intellect": "Prime Intellect", openrouter: "OpenRouter", recursive: "Recursive", scaledown: "ScaleDown", "particle-ai": "Particle AI", minimax: "MiniMax", tencent: "Tencent", amazon: "Amazon", baidu: "Baidu", "bytedance-seed": "ByteDance" };
export const providerOf = (id: string) => id.split("/")[0].replace(/^~/, "");

const noFeatures = { tools: false, vision: false, reasoning: false, json: false, audio: false, video: false };

// Groq: modelos de chat de la cuenta de Depof (sin voz, transcripción ni filtros de seguridad).
async function groqCatalog(): Promise<GatewayModel[]> {
  const key = Deno.env.get("GROQ_API_KEY"); if (!key) return [];
  const res = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!res?.ok) return [];
  const data = ((await res.json()).data ?? []) as { id: string; owned_by?: string; active?: boolean; context_window?: number; max_completion_tokens?: number }[];
  return data
    .filter((m) => m.active !== false && !/whisper|tts|playai|orpheus|guard|prompt-guard|safeguard|distil|compound/i.test(m.id))
    .map((m) => {
      const vision = /llama-4|vision|scout|maverick/i.test(m.id);
      return {
        id: `groq/${m.id}`, name: `${m.id} (Groq)`, provider: "groq", context: m.context_window ?? 8192, maxOutput: m.max_completion_tokens ?? null,
        input: vision ? ["text", "image"] : ["text"], output: ["text"],
        features: { ...noFeatures, tools: true, vision, json: true, reasoning: /gpt-oss|qwen3|deepseek|r1|qwq/i.test(m.id) },
        expires: null, description: `Modelo ${m.id} servido por Groq (muy rápido). Proveedor original: ${m.owned_by ?? "—"}.`,
      };
    });
}

// Google AI Studio: modelos Gemini de texto y el generador de imágenes, con la clave de Depof.
async function geminiCatalog(): Promise<GatewayModel[]> {
  const key = Deno.env.get("GEMINI_API_KEY"); if (!key) return [];
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!res?.ok) return [];
  const data = ((await res.json()).models ?? []) as { name: string; displayName?: string; description?: string; inputTokenLimit?: number; outputTokenLimit?: number; supportedGenerationMethods?: string[] }[];
  return data
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && /gemini|gemma/i.test(m.name) && !/embedding|tts|live|audio|robotics|computer-use|aqa/i.test(m.name))
    .map((m) => {
      const id = m.name.replace(/^models\//, "");
      const image = /image/i.test(id);
      const gemma = /gemma/i.test(id);
      return {
        id: `google-ai/${id}`, name: `${m.displayName ?? id}`, provider: "google-ai", context: m.inputTokenLimit ?? 32_000, maxOutput: m.outputTokenLimit ?? null,
        input: gemma ? ["text"] : ["text", "image"], output: image ? ["text", "image"] : ["text"],
        features: { ...noFeatures, tools: !image && !gemma, vision: !gemma, json: !image && !gemma, reasoning: /2\.5|3/.test(id) && !image },
        expires: null, description: (m.description ?? `Gemini ${id} desde Google AI Studio.`).slice(0, 280),
      };
    });
}

async function catalog(): Promise<GatewayModel[]> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.models;
  const [or, groq, gemini] = await Promise.all([openRouterCatalog().catch(() => cache?.models.filter((m) => !["groq", "google-ai"].includes(m.provider)) ?? []), groqCatalog().catch(() => []), geminiCatalog().catch(() => [])]);
  const models = [...or, ...groq, ...gemini].sort((a, b) => a.provider.localeCompare(b.provider) || a.name.localeCompare(b.name));
  if (!models.length) throw new Error("Ningún proveedor respondió.");
  cache = { at: Date.now(), models };
  return models;
}

async function openRouterCatalog(): Promise<GatewayModel[]> {
  const res = await fetch("https://openrouter.ai/api/v1/models", { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`OpenRouter ${res.status}`);
  const data = (await res.json()).data as OrModel[];
  const now = Date.now();
  const models = data
    .filter((m) => isFree(m) && (!m.expiration_date || Date.parse(m.expiration_date) > now))
    .map((m) => {
      const input = m.architecture?.input_modalities ?? ["text"]; const output = m.architecture?.output_modalities ?? ["text"]; const p = m.supported_parameters ?? [];
      return {
        id: m.id, name: m.name, provider: providerOf(m.id), context: m.context_length, maxOutput: m.top_provider?.max_completion_tokens ?? null, input, output,
        features: { tools: p.includes("tools"), vision: input.includes("image"), reasoning: p.includes("reasoning") || p.includes("include_reasoning"), json: p.includes("response_format") || p.includes("structured_outputs"), audio: input.includes("audio") || output.includes("audio"), video: input.includes("video") || output.includes("video") },
        expires: m.expiration_date ?? null, description: (m.description ?? "").slice(0, 280),
      };
    })
    .sort((a, b) => a.provider.localeCompare(b.provider) || a.name.localeCompare(b.name));
  return models;
}

// A qué API va cada modelo: el prefijo del id decide el proveedor.
function upstreamFor(model: string): { url: string; key: string | undefined; model: string; name: string; headers: Record<string, string> } {
  if (model.startsWith("groq/")) return { url: "https://api.groq.com/openai/v1/chat/completions", key: Deno.env.get("GROQ_API_KEY"), model: model.slice(5), name: "GROQ_API_KEY", headers: {} };
  if (model.startsWith("google-ai/")) return { url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", key: Deno.env.get("GEMINI_API_KEY"), model: model.slice(10), name: "GEMINI_API_KEY", headers: {} };
  return { url: "https://openrouter.ai/api/v1/chat/completions", key: Deno.env.get("OPENROUTER_API_KEY"), model, name: "OPENROUTER_API_KEY", headers: { "HTTP-Referer": "https://depof.lovable.app", "X-Title": "Depof Gateway" } };
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const randomKey = () => "dgw_" + Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, "0")).join("");
const clampInt = (v: unknown, min: number, max: number, def: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : def; };

// Limite de ritmo por IP para crear claves (en memoria, por instancia).
const createHits = new Map<string, number[]>();
function allowCreate(ip: string) {
  const now = Date.now(); const list = (createHits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  if (list.length >= 10) return false; list.push(now); createHits.set(ip, list); return true;
}
// Ritmo por clave: máximo 20 peticiones por minuto (el límite de OpenRouter para modelos gratis).
const keyHits = new Map<string, number[]>();
function allowRate(id: string) {
  const now = Date.now(); const list = (keyHits.get(id) ?? []).filter((t) => now - t < 60_000);
  if (list.length >= 20) return false; list.push(now); keyHits.set(id, list); return true;
}

async function createKey(body: Record<string, unknown>, ip: string) {
  if (!allowCreate(ip)) return err("Creaste demasiadas claves. Prueba en una hora.", 429, "rate_limited");
  const owner = String(body.owner ?? "").trim().slice(0, 80);
  if (!owner) return err("Falta tu nombre de Depof.", 400, "missing_owner");
  const label = (String(body.label ?? "Mi web").trim() || "Mi web").slice(0, 80);
  const modelId = String(body.model ?? "");
  const model = (await catalog()).find((m) => m.id === modelId);
  if (!model) return err("Ese modelo no está disponible gratis ahora mismo. Elige otro de la lista.", 400, "model_unavailable");
  const want = (body.features ?? {}) as Record<string, unknown>;
  const features = { tools: model.features.tools && want.tools !== false, vision: model.features.vision && want.vision !== false, reasoning: model.features.reasoning && want.reasoning !== false, json: model.features.json && want.json !== false };
  const modelMax = model.maxOutput ?? MAX_TOKENS;
  const max_tokens = clampInt(body.max_tokens, 1, Math.min(MAX_TOKENS, modelMax), Math.min(4096, modelMax));
  const daily_requests = clampInt(body.daily_requests, 1, MAX_DAILY, 100);
  const task_reserve = clampInt(body.task_reserve, 0, daily_requests, Math.min(20, daily_requests));
  const key = randomKey();
  const { error } = await db.from("gateway_keys").insert({ key_hash: await sha256(key), key_prefix: key.slice(0, 10), owner_name: owner, label, provider: model.provider, model: model.id, features, max_tokens, daily_requests, task_reserve });
  if (error) { console.error(error); return err("No se pudo crear la clave.", 500, "db_error"); }
  return json({ key, label, model: model.id, provider: model.provider, features, max_tokens, daily_requests, task_reserve });
}

async function usage(body: Record<string, unknown>) {
  const key = String(body.key ?? "");
  if (!/^dgw_[a-f0-9]{48}$/.test(key)) return err("Clave no válida.", 401, "invalid_key");
  const { data } = await db.from("gateway_keys").select("label, model, max_tokens, daily_requests, task_reserve, requests_today, tokens_today, usage_day, total_requests").eq("key_hash", await sha256(key)).maybeSingle();
  if (!data) return err("Clave no válida.", 401, "invalid_key");
  const today = new Date().toISOString().slice(0, 10);
  if (data.usage_day !== today) { data.requests_today = 0; data.tokens_today = 0; }
  return json(data);
}

// Revocar: quien tiene la clave puede desactivarla para siempre (no se puede deshacer).
async function revokeKey(body: Record<string, unknown>) {
  const key = String(body.key ?? "").trim();
  if (!/^dgw_[a-f0-9]{48}$/.test(key)) return err("Clave no válida.", 401, "invalid_key");
  const { data, error } = await db.from("gateway_keys").update({ revoked: true }).eq("key_hash", await sha256(key)).select("label, revoked").maybeSingle();
  if (error) { console.error(error); return err("No se pudo revocar la clave.", 500, "db_error"); }
  if (!data) return err("Esa clave no existe en Depof Gateway.", 404, "not_found");
  return json({ revoked: true, label: data.label });
}

async function chat(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!/^dgw_[a-f0-9]{48}$/.test(token)) return err("Falta tu clave de Depof Gateway (Authorization: Bearer dgw_...).", 401, "invalid_key");
  if (Number(req.headers.get("content-length") || 0) > 4_000_000) return err("La solicitud supera 4 MB.", 413, "too_large");
  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return err("El cuerpo debe ser JSON.", 400, "bad_json"); }
  if (!input || typeof input !== "object" || !Array.isArray(input.messages) || input.messages.length < 1 || input.messages.length > 200) return err("messages debe tener entre 1 y 200 mensajes.", 400, "bad_messages");

  const isTask = Array.isArray(input.tools) && input.tools.length > 0 || req.headers.get("x-depof-task") === "1" || input.messages.some((m: { role?: string }) => m?.role === "tool");
  const { data, error } = await db.rpc("gateway_consume", { p_key_hash: await sha256(token), p_is_task: isTask });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) { console.error(error); return err("No se pudo comprobar la cuota.", 500, "db_error"); }
  if (!row.ok) {
    if (row.reason === "invalid_key") return err("Clave de Depof Gateway no válida o revocada.", 401, "invalid_key");
    if (row.reason === "quota_reserved_for_tasks") return err(`Cuota de hoy usada. Quedan ${row.remaining} peticiones reservadas solo para tareas (peticiones con tools).`, 429, "quota_reserved_for_tasks");
    return err("Llegaste a tu cuota de hoy. Se reinicia a las 00:00 UTC o súbela en Depof Gateway.", 429, "quota_exceeded");
  }
  if (!allowRate(row.key_id)) return err("Máximo 20 peticiones por minuto. Espera un momento.", 429, "rate_limited");

  const up = upstreamFor(String(row.model));
  if (!up.key) return err(`El dueño de Depof todavía no añadió ${up.name} en los secretos de Edge Functions.`, 503, "not_configured");
  if (String(row.model).startsWith("google-ai/") && /image/i.test(String(row.model))) return err("Esta clave es de un modelo de imágenes: usa /v1/images/generations.", 400, "use_images_endpoint");
  const features = (row.features ?? {}) as Record<string, boolean>;
  const requested = Number(input.max_tokens ?? input.max_completion_tokens);
  const payload: Record<string, unknown> = { ...input, model: up.model, max_tokens: Math.min(Number.isFinite(requested) && requested > 0 ? requested : row.max_tokens, row.max_tokens, MAX_TOKENS) };
  delete payload.max_completion_tokens; delete payload.models; delete payload.provider; delete payload.route;
  if (!features.tools) { delete payload.tools; delete payload.tool_choice; delete payload.parallel_tool_calls; }
  if (!features.json) { delete payload.response_format; }
  if (up.name !== "OPENROUTER_API_KEY") { delete payload.reasoning; delete payload.include_reasoning; delete payload.transforms; }
  else if (!features.reasoning) { payload.reasoning = { enabled: false, exclude: true }; delete payload.include_reasoning; }
  if (!features.vision) {
    payload.messages = (input.messages as { content?: unknown }[]).map((m) => Array.isArray(m.content) ? { ...m, content: m.content.filter((p: { type?: string }) => p?.type !== "image_url") } : m);
  }

  const upstream = await fetch(up.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${up.key}`, "Content-Type": "application/json", ...up.headers },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(120_000),
  }).catch((e) => e as Error);
  if (upstream instanceof Error) return err("El modelo tardó demasiado en responder.", 504, "timeout");
  const headers = { ...cors, "Content-Type": upstream.headers.get("content-type") ?? "application/json", "X-Depof-Remaining": String(row.remaining), "X-Depof-Provider": String(row.model).split("/")[0] };
  if (payload.stream) return new Response(upstream.body, { status: upstream.status, headers });
  const text = await upstream.text();
  try { const tokens = JSON.parse(text)?.usage?.total_tokens; if (tokens) await db.rpc("gateway_add_tokens", { p_key_id: row.key_id, p_tokens: tokens }); } catch { /* respuesta no JSON */ }
  return new Response(text, { status: upstream.status, headers });
}

// Imágenes con la clave dgw_ de un modelo de imagen de Google AI Studio (p. ej. gemini-2.5-flash-image).
async function images(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!/^dgw_[a-f0-9]{48}$/.test(token)) return err("Falta tu clave de Depof Gateway (Authorization: Bearer dgw_...).", 401, "invalid_key");
  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return err("El cuerpo debe ser JSON.", 400, "bad_json"); }
  const prompt = String(input.prompt ?? "").trim().slice(0, 4000);
  if (!prompt) return err("Falta prompt.", 400, "missing_prompt");
  const { data, error } = await db.rpc("gateway_consume", { p_key_hash: await sha256(token), p_is_task: false });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) { console.error(error); return err("No se pudo comprobar la cuota.", 500, "db_error"); }
  if (!row.ok) return err(row.reason === "invalid_key" ? "Clave de Depof Gateway no válida o revocada." : "Llegaste a tu cuota de hoy.", row.reason === "invalid_key" ? 401 : 429, row.reason ?? "quota_exceeded");
  if (!allowRate(row.key_id)) return err("Máximo 20 peticiones por minuto. Espera un momento.", 429, "rate_limited");
  const model = String(row.model);
  if (!model.startsWith("google-ai/") || !/image/i.test(model)) return err("Esta clave no es de un modelo de imágenes. Crea una clave con un modelo «Genera imágenes».", 400, "not_image_model");
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return err("El dueño de Depof todavía no añadió GEMINI_API_KEY en los secretos de Edge Functions.", 503, "not_configured");
  const n = Math.min(Math.max(Math.round(Number(input.n ?? 1)) || 1, 1), 4);
  const out: { b64_json: string; mime_type: string; revised_prompt: string }[] = [];
  for (let i = 0; i < n; i++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model.slice(10)}:generateContent`, {
      method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["TEXT", "IMAGE"] } }),
      signal: AbortSignal.timeout(120_000),
    }).catch((e) => e as Error);
    if (res instanceof Error) return err("La imagen tardó demasiado.", 504, "timeout");
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return err(body?.error?.message ?? `Google respondió ${res.status}.`, res.status === 429 ? 429 : 502, res.status === 429 ? "upstream_rate_limited" : "upstream_error");
    const parts = (body?.candidates?.[0]?.content?.parts ?? []) as { inlineData?: { data: string; mimeType: string } }[];
    const img = parts.find((p) => p.inlineData?.data);
    if (!img?.inlineData) return err("El modelo no devolvió imagen. Prueba con otro prompt.", 502, "no_image");
    out.push({ b64_json: img.inlineData.data, mime_type: img.inlineData.mimeType, revised_prompt: prompt });
  }
  return json({ created: Math.floor(Date.now() / 1000), model, data: out });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  try {
    if (req.method === "GET") {
      const models = await catalog();
      if (url.pathname.endsWith("/models")) return json({ object: "list", data: models.map((m) => ({ id: m.id, object: "model", owned_by: m.provider, created: 0 })) });
      return json({ name: "Depof Gateway", updatedAt: new Date(cache?.at ?? Date.now()).toISOString(), configured: Boolean(Deno.env.get("OPENROUTER_API_KEY") || Deno.env.get("GROQ_API_KEY") || Deno.env.get("GEMINI_API_KEY")), limits: { maxTokens: MAX_TOKENS, maxDailyRequests: MAX_DAILY, perMinute: 20 }, providers: Object.fromEntries([...new Set(models.map((m) => m.provider))].map((p) => [p, PROVIDER_NAMES[p] ?? p])), models });
    }
    if (req.method !== "POST") return err("Método no permitido.", 405, "method_not_allowed");
    if (url.pathname.endsWith("/chat/completions")) return await chat(req);
    if (url.pathname.endsWith("/images/generations")) return await images(req);
    const body = await req.json().catch(() => ({}));
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (body.action === "create_key") return await createKey(body, ip);
    if (body.action === "usage") return await usage(body);
    if (body.action === "revoke_key") return await revokeKey(body);
    return err("Acción no válida.", 400, "bad_action");
  } catch (e) {
    console.error("depof-llm-gateway", e);
    return err("No se pudo procesar la solicitud del Gateway.", 500, "server_error");
  }
});
