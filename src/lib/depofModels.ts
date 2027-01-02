// Depof models: todos los modelos gratis de Depof SIN API key, llamados con el comando chatdepofAi.
// Los servidores de Depof (Edge Function depof-models) guardan las claves y gestionan todo:
// nadie necesita API key ni ve tokens o cuotas. Además, cada espacio puede añadir sus propios
// proxies en .depof/proxies.json; esos se llaman directamente desde el navegador.
export const MODELS_FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-models";
const LOVABLE_CLOUD_URL = String(import.meta.env["VITE_SUPABASE_URL"] ?? "").replace(/\/+$/, "");
const LOVABLE_GATEWAY_KEY = String(import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? "");
export const LOVABLE_GATEWAY_FN = `${LOVABLE_CLOUD_URL}/functions/v1/depof-lovable-gateway`;
export const PROXIES_META = "proxies";
export const PROXIES_PATH = ".depof/proxies.json";

export type ModelCategory = "texto" | "multimodal" | "imagen" | "video" | "audio";
export type DepofModel = {
  id: string; name: string; provider: string; categories: ModelCategory[]; input: string[]; output: string[];
  context: number | null; tools: boolean; vision: boolean; reasoning: boolean; description: string; source: "depof" | "pollinations" | "lovable" | "proxy";
};
export type DepofModelsCatalog = { name: string; updatedAt: string; categories: Record<ModelCategory, number>; models: DepofModel[] };

/** Proxy JSON que añade la gente: un endpoint compatible con OpenAI (texto) o que devuelve una URL/base64 (imagen, video, audio). */
export type DepofProxy = { name: string; url: string; model?: string; type?: ModelCategory; headers?: Record<string, string>; description?: string };

export const CATEGORY_LABELS: Record<ModelCategory, string> = { texto: "Texto", multimodal: "Multimodal", imagen: "Generar imágenes", video: "Video", audio: "Audio" };

export const PROXY_EXAMPLE: DepofProxy[] = [
  { name: "mi-proxy", url: "https://mi-servidor.com/v1/chat/completions", model: "mi-modelo", type: "texto", description: "Mi proxy compatible con OpenAI" },
];

export async function loadDepofModels(): Promise<DepofModelsCatalog> {
  const [res, lovableRes] = await Promise.all([
    fetch(MODELS_FN),
    fetch(LOVABLE_GATEWAY_FN, { headers: { apikey: LOVABLE_GATEWAY_KEY } }).catch(() => null),
  ]);
  if (!res.ok) throw new Error("No se pudo cargar Depof models.");
  const base = await res.json() as DepofModelsCatalog;
  const lovable = lovableRes?.ok ? await lovableRes.json().catch(() => null) : null;
  const models = [...(base.models ?? []), ...((lovable?.models ?? []) as DepofModel[])];
  const uniqueModels = [...new Map(models.map((model) => [model.id, model])).values()];
  const categories = Object.fromEntries((["texto", "multimodal", "imagen", "video", "audio"] as ModelCategory[]).map((category) => [category, uniqueModels.filter((model) => model.categories.includes(category)).length])) as Record<ModelCategory, number>;
  return { ...base, models: uniqueModels, categories };
}

/** Valida el JSON de proxies. Devuelve la lista limpia o lanza un error en español. */
export function parseProxies(text: string): DepofProxy[] {
  let data: unknown;
  try { data = JSON.parse(text || "[]"); } catch { throw new Error("El JSON no es válido."); }
  const list = Array.isArray(data) ? data : data && typeof data === "object" && Array.isArray((data as { proxies?: unknown }).proxies) ? (data as { proxies: unknown[] }).proxies : null;
  if (!list) throw new Error("Debe ser una lista: [ { \"name\": ..., \"url\": ... } ].");
  const names = new Set<string>();
  return list.map((raw, i) => {
    const p = raw as Record<string, unknown>;
    const name = String(p?.["name"] ?? "").trim();
    const url = String(p?.["url"] ?? "").trim();
    if (!/^[a-zA-Z0-9._:/-]{1,60}$/.test(name)) throw new Error(`Proxy ${i + 1}: "name" solo letras, números, - _ . : /`);
    if (names.has(name)) throw new Error(`Proxy ${i + 1}: el nombre "${name}" está repetido.`);
    names.add(name);
    if (!/^https:\/\/[^\s]+$/i.test(url)) throw new Error(`Proxy ${i + 1}: "url" debe empezar por https://`);
    const type = (["texto", "multimodal", "imagen", "video", "audio"].includes(String(p["type"])) ? p["type"] : "texto") as ModelCategory;
    const headers: Record<string, string> = {};
    if (p["headers"] && typeof p["headers"] === "object" && !Array.isArray(p["headers"])) for (const [k, v] of Object.entries(p["headers"])) if (typeof v === "string") headers[k] = v;
    const out: DepofProxy = { name, url, type };
    if (typeof p["model"] === "string" && p["model"]) out["model"] = p["model"];
    if (Object.keys(headers).length) out.headers = headers;
    if (typeof p["description"] === "string" && p["description"]) out["description"] = p["description"].slice(0, 200);
    return out;
  });
}

export function proxyAsModel(p: DepofProxy): DepofModel {
  const type = p.type ?? "texto";
  const output = type === "imagen" ? ["image"] : type === "video" ? ["video"] : type === "audio" ? ["audio"] : ["text"];
  return { id: `proxy/${p.name}`, name: p.name, provider: "proxy", categories: [type], input: ["text"], output, context: null, tools: false, vision: type === "multimodal", reasoning: false, description: p.description ?? p.url, source: "proxy" };
}

export function snippetFor(model: DepofModel) {
  const out = model.output;
  if (out.includes("image") && !out.includes("text")) return `const url = await chatdepofAi.image("un gato astronauta", { model: "${model.id}" });\ndocument.querySelector("img").src = url;`;
  if (model.source === "proxy" && !out.includes("text")) return `const resultado = await chatdepofAi({ model: "${model.id}", prompt: "Hola" });`;
  return `const respuesta = await chatdepofAi({ model: "${model.id}", prompt: "Hola" });\nconsole.log(respuesta);`;
}

function readProxies(files: { path: string; content?: string | null }[]): DepofProxy[] {
  const file = files.find((f) => f.path === PROXIES_PATH);
  if (!file?.content) return [];
  try { return parseProxies(file.content); } catch { return []; }
}

/** Script para la vista previa y la web publicada: define window.chatdepofAi. Solo si el código lo usa. */
export function chatdepofAiRuntimeScript(files: { path: string; content?: string | null }[]) {
  if (!files.some((f) => f.path !== PROXIES_PATH && typeof f.content === "string" && (f.content.includes("chatdepofAi") || (!/\.(md|markdown)$/i.test(f.path) && /generatedepofai/i.test(f.content))))) return "";
  const cfg = JSON.stringify({ fn: MODELS_FN, lovableFn: LOVABLE_GATEWAY_FN, lovableKey: LOVABLE_GATEWAY_KEY, proxies: readProxies(files) }).replace(/</g, "\\u003c");
  return `<script data-depof="chatdepofAi">(() => {
  if (window.chatdepofAi) return;
  const CFG = ${cfg};
  const FALLBACKS = ["openrouter/free", "pollinations/openai-fast"];
  const post = async (url, body, headers) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...(headers || {}) }, body: JSON.stringify(body) });
    const type = res.headers.get("content-type") || "";
    const data = /json/i.test(type) ? await res.json().catch(() => null) : type.startsWith("text/") ? await res.text() : await res.blob();
    if (!res.ok) { const e = new Error((data && data.error && (data.error.message || data.error)) || ("Error " + res.status)); e.status = res.status; throw e; }
    return data;
  };
  const toMessages = (o) => {
    let m = Array.isArray(o.messages) ? o.messages : [{ role: "user", content: String(o.prompt ?? "") }];
    if (o.system) m = [{ role: "system", content: String(o.system) }, ...m];
    return m;
  };
  const textOf = (d) => typeof d === "string" ? d : d && d.choices && d.choices[0] && d.choices[0].message ? (d.choices[0].message.content ?? "") : "";
  const mediaOf = (d) => {
    if (d instanceof Blob) return URL.createObjectURL(d);
    if (typeof d === "string") return d;
    const x = (d && Array.isArray(d.data) ? d.data[0] : d) || {};
    if (x.url) return x.url;
    if (x.b64_json) return "data:" + (x.mime_type || "image/png") + ";base64," + x.b64_json;
    return textOf(d) || JSON.stringify(d);
  };
  const proxyOf = (model) => { const n = String(model || "").replace(/^proxy\\//, ""); return CFG.proxies.find((p) => p.name === n); };
  async function viaProxy(p, o) {
    const media = p.type === "imagen" || p.type === "video" || p.type === "audio";
    const body = media ? { model: p.model, prompt: String(o.prompt ?? "") } : { model: p.model, messages: toMessages(o) };
    for (const k of ["temperature", "max_tokens", "tools", "tool_choice", "response_format", "size", "n", "width", "height"]) if (o[k] !== undefined) body[k] = o[k];
    const data = await post(p.url, body, p.headers);
    if (o.raw) return data;
    return media ? mediaOf(data) : textOf(data);
  }
  async function chatdepofAi(input, opts) {
    const o = typeof input === "string" ? { prompt: input, ...(opts || {}) } : { ...(input || {}) };
    const p = proxyOf(o.model);
    if (p) return viaProxy(p, o);
    if (o.type === "imagen" || o.type === "image") return chatdepofAi.image(String(o.prompt ?? ""), o);
    const body = { ...o, messages: toMessages(o) };
    delete body.prompt; delete body.system; delete body.raw; delete body.fallback; delete body.type;
    const tries = [o.model, ...(o.fallback === false ? [] : FALLBACKS)].filter((m, i, a) => m !== undefined && a.indexOf(m) === i);
    if (!tries.length) tries.push(undefined);
    let last;
    for (const model of tries) {
      const useLovable = String(model || "").startsWith("lovable/");
      const endpoint = useLovable ? CFG.lovableFn : CFG.fn;
      const headers = useLovable ? { apikey: CFG.lovableKey } : {};
      try { const data = await post(endpoint + "/chat", { ...body, model }, headers); return o.raw ? data : textOf(data); }
      catch (e) { last = e; if (e.status !== 429 && e.status !== 503 && e.status !== 504 && e.status !== 502) throw e; }
    }
    throw last;
  }
  chatdepofAi.image = async (prompt, opts) => {
    const o = { ...(opts || {}), prompt };
    const p = proxyOf(o.model);
    if (p) return viaProxy({ ...p, type: p.type === "texto" ? "imagen" : p.type }, o);
    const useLovable = String(o.model || "").startsWith("lovable/");
    const endpoint = useLovable ? CFG.lovableFn : CFG.fn;
    const headers = useLovable ? { apikey: CFG.lovableKey } : {};
    const data = await post(endpoint + "/image", o, headers);
    return mediaOf(data);
  };
  chatdepofAi.models = async () => {
    const [res, lovableRes] = await Promise.all([
      fetch(CFG.fn),
      fetch(CFG.lovableFn, { headers: { apikey: CFG.lovableKey } }).catch(() => null),
    ]);
    const data = await res.json();
    const lovableData = lovableRes && lovableRes.ok ? await lovableRes.json().catch(() => ({})) : {};
    return [...(data.models || []), ...(lovableData.models || []), ...CFG.proxies.map((p) => ({ id: "proxy/" + p.name, name: p.name, provider: "proxy", categories: [p.type || "texto"], source: "proxy" }))];
  };
  chatdepofAi.proxies = () => CFG.proxies.map((p) => ({ name: p.name, type: p.type || "texto" }));
  window.chatdepofAi = chatdepofAi;
})();</script>`;
}

/** Llamada desde el propio editor (panel Depof models), con los proxies del espacio. */
export async function runModel(model: DepofModel, prompt: string, proxies: DepofProxy[]): Promise<{ kind: "text" | "media"; value: string }> {
  const media = !model.output.includes("text");
  if (model.source === "lovable") {
    const res = await fetch(`${LOVABLE_GATEWAY_FN}/${media ? "image" : "chat"}`, { method: "POST", headers: { "Content-Type": "application/json", apikey: LOVABLE_GATEWAY_KEY }, body: JSON.stringify({ model: model.id, prompt }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message ?? `Error ${res.status}`);
    if (media) return { kind: "media", value: data.url ?? `data:${data.mime_type ?? "image/png"};base64,${data.b64_json}` };
    return { kind: "text", value: data?.choices?.[0]?.message?.content ?? "" };
  }
  if (model.source === "proxy") {
    const p = proxies.find((x) => `proxy/${x.name}` === model.id);
    if (!p) throw new Error("Ese proxy ya no existe.");
    const body: Record<string, unknown> = media ? { model: p.model, prompt } : { model: p.model, messages: [{ role: "user", content: prompt }] };
    const res = await fetch(p.url, { method: "POST", headers: { "Content-Type": "application/json", ...(p.headers ?? {}) }, body: JSON.stringify(body) });
    const type = res.headers.get("content-type") ?? "";
    if (!/json/i.test(type)) {
      if (!res.ok) throw new Error(`El proxy respondió ${res.status}.`);
      if (type.startsWith("text/")) return { kind: media ? "media" : "text", value: await res.text() };
      return { kind: "media", value: URL.createObjectURL(await res.blob()) };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message ?? data?.error ?? `El proxy respondió ${res.status}.`);
    if (!media) return { kind: "text", value: data?.choices?.[0]?.message?.content ?? JSON.stringify(data) };
    const x = Array.isArray(data?.data) ? data.data[0] : data;
    return { kind: "media", value: x?.url ?? (x?.b64_json ? `data:${x.mime_type ?? "image/png"};base64,${x.b64_json}` : JSON.stringify(data)) };
  }
  const res = await fetch(`${MODELS_FN}/${media ? "image" : "chat"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: model.id, prompt }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message ?? `Error ${res.status}`);
  if (media) return { kind: "media", value: data.url ?? `data:${data.mime_type ?? "image/png"};base64,${data.b64_json}` };
  return { kind: "text", value: data?.choices?.[0]?.message?.content ?? "" };
}
