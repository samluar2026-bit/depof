// Depof Gateway: modelos LLM gratis de OpenRouter con cuotas por clave.
// La lógica y la clave OPENROUTER_API_KEY viven en la Edge Function depof-llm-gateway (Supabase de Depof).
export const GATEWAY_FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-llm-gateway";
export const GATEWAY_PUBLIC_BASE = "https://depof.lovable.app/v1";
export const CORS_PROXY = "https://depof.lovable.app/cors";
export const GATEWAY_MAX_TOKENS = 80_000;
export const GATEWAY_MAX_DAILY = 500;

export type GatewayFeatures = { tools: boolean; vision: boolean; reasoning: boolean; json: boolean; audio: boolean; video: boolean };
export type GatewayModel = { id: string; name: string; provider: string; context: number; maxOutput: number | null; input: string[]; output: string[]; features: GatewayFeatures; expires: string | null; description: string };
export type GatewayCatalog = { name: string; updatedAt: string; configured: boolean; limits: { maxTokens: number; maxDailyRequests: number; perMinute: number }; providers: Record<string, string>; models: GatewayModel[] };
export type GatewayKey = { key: string; label: string; model: string; provider: string; features: Partial<GatewayFeatures>; max_tokens: number; daily_requests: number; task_reserve: number };

const LOGOS: Record<string, string> = {
  groq: "groq", "google-ai": "gemini-color",
  openai: "openai", anthropic: "claude-color", google: "gemma-color", "meta-llama": "meta-color", meta: "meta-color", "x-ai": "grok", deepseek: "deepseek-color",
  mistralai: "mistral-color", qwen: "qwen-color", nvidia: "nvidia-color", "z-ai": "zhipu-color", openrouter: "openrouter", liquid: "liquid", moonshotai: "kimi-color",
  pollinations: "pollinations", microsoft: "microsoft-color", cohere: "cohere-color", minimax: "minimax-color", tencent: "hunyuan-color", amazon: "aws-color", baidu: "wenxin-color", "bytedance-seed": "bytedance-color",
};
export const providerLogo = (provider: string) => LOGOS[provider] ? `https://unpkg.com/@lobehub/icons-static-svg@latest/icons/${LOGOS[provider]}.svg` : null;

export async function loadGatewayCatalog(): Promise<GatewayCatalog> {
  const res = await fetch(GATEWAY_FN);
  if (!res.ok) throw new Error("No se pudo cargar la lista de modelos.");
  return res.json();
}

export async function createGatewayKey(input: { owner: string; label: string; model: string; features: Partial<GatewayFeatures>; max_tokens: number; daily_requests: number; task_reserve: number }): Promise<GatewayKey> {
  const res = await fetch(GATEWAY_FN, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "create_key", ...input }) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message ?? "No se pudo crear la configuración.");
  return body as GatewayKey;
}

export async function revokeGatewayKey(key: string): Promise<{ revoked: boolean; label?: string }> {
  const res = await fetch(GATEWAY_FN, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "revoke_key", key: key.trim() }) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message ?? "No se pudo revocar la clave.");
  return body;
}

export function gatewayConfigText(k: GatewayKey) {
  if (k.provider === "google-ai" && /image/i.test(k.model)) return `// Depof Gateway — imágenes con ${k.model}
// Guarda la clave en un secreto del servidor, no la pongas en el navegador.
const API_KEY = "${k.key}";

const res = await fetch("${GATEWAY_PUBLIC_BASE}/images/generations", {
  method: "POST",
  headers: { "Authorization": \`Bearer \${API_KEY}\`, "Content-Type": "application/json" },
  body: JSON.stringify({ prompt: "un gato astronauta en la luna", n: 1 }),
});
const data = await res.json();
document.querySelector("img").src = \`data:\${data.data[0].mime_type};base64,\${data.data[0].b64_json}\`;
// Cuota: ${k.daily_requests} peticiones/día`;
  return `// Depof Gateway — compatible con OpenAI
// Base URL: ${GATEWAY_PUBLIC_BASE}
// Guarda la clave en un secreto del servidor, no la pongas en el navegador.
const API_KEY = "${k.key}";

const res = await fetch("${GATEWAY_PUBLIC_BASE}/chat/completions", {
  method: "POST",
  headers: {
    "Authorization": \`Bearer \${API_KEY}\`,
    "Content-Type": "application/json",
    // "X-Depof-Task": "1", // usa la reserva para tareas
  },
  body: JSON.stringify({
    model: "${k.model}",
    max_tokens: ${k.max_tokens},
    messages: [{ role: "user", content: "Hola" }],
  }),
});
const data = await res.json();
console.log(data.choices?.[0]?.message?.content);

// SDK de OpenAI: new OpenAI({ baseURL: "${GATEWAY_PUBLIC_BASE}", apiKey: API_KEY })
// Cuota: ${k.daily_requests} peticiones/día · ${k.task_reserve} reservadas para tareas · máx. ${k.max_tokens} tokens por respuesta

// CORS: ya configurado. ${GATEWAY_PUBLIC_BASE} responde con Access-Control-Allow-Origin: *,
// así que funciona desde cualquier dominio sin servidor propio.
// Para otras APIs que bloquean CORS, usa el proxy CORS gratis de Depof:
//   fetch("${CORS_PROXY}?url=" + encodeURIComponent("https://api.ejemplo.com/datos"))`;
}
