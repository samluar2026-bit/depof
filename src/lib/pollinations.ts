// Modelos EXTERNOS oficiales SIN API key (Pollinations.ai, nivel anónimo).
// No usan Lovable AI Gateway ni OpenRouter: depof solo reenvía la petición.
// Límites de Pollinations sin clave: ritmo bajo por IP e imágenes de hasta ~768×768.
export const POLLINATIONS_TEXT = "https://text.pollinations.ai/openai";
export const POLLINATIONS_IMAGE = "https://image.pollinations.ai/prompt/";

export type ExternalModel = {
  id: string; upstream: string; name: string; kind: "texto" | "imagen" | "video";
  tags: string[]; description: string; available: boolean;
};

export const EXTERNAL_MODELS: ExternalModel[] = [
  { id: "pollinations/openai-fast", upstream: "openai-fast", name: "Pollinations Texto rápido", kind: "texto", tags: ["Texto", "Tools", "Gratis", "Sin API key"], description: "Chat compatible con OpenAI. Rápido, sin razonamiento largo.", available: true },
  { id: "pollinations/sana", upstream: "sana", name: "Pollinations Sana", kind: "imagen", tags: ["Genera imágenes", "Gratis", "Sin API key"], description: "Genera imágenes desde un texto (hasta 768×768).", available: true },
];
// Vídeo: Pollinations y los demás proveedores oficiales piden API key para vídeo.
export const VIDEO_NOTE = "Vídeo: por ahora ningún proveedor oficial ofrece generar vídeo sin API key.";

export const externalModel = (id: unknown) => EXTERNAL_MODELS.find((m) => m.id === id);
export const isExternalModel = (id: unknown) => typeof id === "string" && id.startsWith("pollinations/");

export function imageUrl(prompt: string, opts: { width?: number | undefined; height?: number | undefined; seed?: number | undefined; model?: string | undefined } = {}) {
  const w = Math.min(Math.max(Math.round(opts.width || 768), 64), 768);
  const h = Math.min(Math.max(Math.round(opts.height || 768), 64), 768);
  const q = new URLSearchParams({ model: opts.model ?? "sana", width: String(w), height: String(h), nologo: "true" });
  if (Number.isFinite(opts.seed)) q.set("seed", String(Math.round(opts.seed!)));
  return POLLINATIONS_IMAGE + encodeURIComponent(prompt.slice(0, 1500)) + "?" + q.toString();
}

// Ritmo por IP del visitante (en memoria, por instancia del servidor).
const hits = new Map<string, number[]>();
export function allowExternal(ip: string, perMinute: number) {
  const now = Date.now(); const list = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (list.length >= perMinute) return false; list.push(now); hits.set(ip, list); return true;
}
export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("cf-connecting-ip") || "unknown";

export function externalConfigText(m: ExternalModel, base: string) {
  if (m.kind === "imagen") return `// Depof Gateway — imagen gratis SIN API key (${m.name})
const res = await fetch("${base}/images/generations", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ model: "${m.id}", prompt: "un gato astronauta", size: "768x768" }),
});
const data = await res.json();
document.querySelector("img").src = data.data[0].url; // o data.data[0].b64_json con response_format: "b64_json"`;
  return `// Depof Gateway — texto gratis SIN API key (${m.name})
const res = await fetch("${base}/chat/completions", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ model: "${m.id}", messages: [{ role: "user", content: "Hola" }] }),
});
const data = await res.json();
console.log(data.choices?.[0]?.message?.content);`;
}
