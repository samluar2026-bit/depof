// GenerateDepofai: responde con IA desde cualquier web de un espacio de Depof (propio, de colaborador
// aprobado o público), sin API key. La configuración es automática: no se rellena a mano. Al arrancar,
// el runtime la consulta en Supabase Depof (Edge Function depof-models → GET /config), que usa la
// GEMINI_API_KEY guardada en los secretos de Supabase Depof (Gemini) y un respaldo gratis si falla.
// Comandos en la web: GenerateDepofai.text(), .chat(), .json(), .image(), .configure(), .reset().
// Fuera de Depof: <script src="https://depof.lovable.app/api/public/generatedepofai"></script>
import { LOVABLE_GATEWAY_FN, MODELS_FN } from "./depofModels";

export const GENERATE_META = "generatedepofai";
export const GENERATE_META_PATH = ".depof/generatedepofai.json";
export const GENERATE_ROOT_PATH = "generatedepofai.json";
export const GENERATE_SCRIPT_URL = "https://depof.lovable.app/api/public/generatedepofai";
export const GENERATE_CONFIG_URL = `${MODELS_FN}/config`;

/** Configuración automática que decide Supabase Depof (Gemini con su GEMINI_API_KEY). */
export type ServerGenerateConfig = GenerateDepofaiConfig & { origen?: string; gemini?: boolean; modeloActivo?: string; imagenActiva?: string };
export async function loadServerGenerateConfig(): Promise<ServerGenerateConfig> {
  const res = await fetch(GENERATE_CONFIG_URL);
  if (!res.ok) throw new Error(`No se pudo leer la configuración de Supabase Depof (${res.status}).`);
  const raw = await res.json();
  return { ...normalizeGenerateConfig(raw), origen: raw?.origen, gemini: !!raw?.gemini, modeloActivo: raw?.modeloActivo, imagenActiva: raw?.imagenActiva };
}

export type GenerateFormat = "texto" | "markdown" | "json";
export type GenerateDepofaiConfig = {
  modelo: string; sistema: string; tono: string; idioma: string; temperatura: number; maxTokens: number;
  formato: GenerateFormat; memoria: boolean; maxHistorial: number; respaldo: boolean; auto: boolean;
  imagen: { modelo: string; ancho: number; alto: number };
};

export const DEFAULT_GENERATE_CONFIG: GenerateDepofaiConfig = {
  modelo: "",
  sistema: "Eres el asistente de esta web. Responde claro, amable y breve.",
  tono: "natural",
  idioma: "español",
  temperatura: 0.7,
  maxTokens: 800,
  formato: "texto",
  memoria: true,
  maxHistorial: 20,
  respaldo: true,
  auto: true,
  imagen: { modelo: "", ancho: 1024, alto: 1024 },
};

const num = (v: unknown, min: number, max: number, fb: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb; };
const str = (v: unknown, fb: string, max = 4000) => typeof v === "string" ? v.slice(0, max) : fb;
const bool = (v: unknown, fb: boolean) => typeof v === "boolean" ? v : fb;
const pick = (o: Record<string, unknown>, ...keys: string[]) => { for (const k of keys) if (o[k] !== undefined) return o[k]; return undefined; };

/** Acepta claves en español o inglés (model, system, temperature, max_tokens…). */
export function normalizeGenerateConfig(raw: unknown, base: GenerateDepofaiConfig = DEFAULT_GENERATE_CONFIG): GenerateDepofaiConfig {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const img = pick(o, "imagen", "image");
  const i = img && typeof img === "object" ? img as Record<string, unknown> : {};
  const f = String(pick(o, "formato", "format") ?? base.formato).toLowerCase();
  return {
    modelo: str(pick(o, "modelo", "model"), base.modelo, 200),
    sistema: str(pick(o, "sistema", "system"), base.sistema),
    tono: str(pick(o, "tono", "tone"), base.tono, 200),
    idioma: str(pick(o, "idioma", "language"), base.idioma, 100),
    temperatura: num(pick(o, "temperatura", "temperature"), 0, 2, base.temperatura),
    maxTokens: Math.round(num(pick(o, "maxTokens", "max_tokens"), 1, 8000, base.maxTokens)),
    formato: f === "json" || f === "markdown" ? f : f === "texto" || f === "text" ? "texto" : base.formato,
    memoria: bool(pick(o, "memoria", "memory"), base.memoria),
    maxHistorial: Math.round(num(pick(o, "maxHistorial", "maxHistory"), 1, 100, base.maxHistorial)),
    respaldo: bool(pick(o, "respaldo", "fallback"), base.respaldo),
    auto: bool(o["auto"], base.auto),
    imagen: {
      modelo: str(pick(i, "modelo", "model"), base.imagen.modelo, 200),
      ancho: Math.round(num(pick(i, "ancho", "width"), 64, 2048, base.imagen.ancho)),
      alto: Math.round(num(pick(i, "alto", "height"), 64, 2048, base.imagen.alto)),
    },
  };
}

type F = { path: string; content?: string | null };


export function usesGenerateDepofai(files: F[]) {
  // El readme.md solo lo explica: no activa GenerateDepofai en las páginas (el visor de Markdown lo trae por su cuenta).
  return files.some((f) => f.path !== GENERATE_META_PATH && f.path !== GENERATE_ROOT_PATH && !/\.(md|markdown)$/i.test(f.path) && typeof f.content === "string" && /generatedepofai/i.test(f.content));
}

/** JavaScript que define window.GenerateDepofai (sin etiqueta <script>). */
export function generateDepofaiRuntimeJs(config: GenerateDepofaiConfig = DEFAULT_GENERATE_CONFIG) {
  const boot = JSON.stringify({ fn: MODELS_FN, lovableFn: LOVABLE_GATEWAY_FN, lovableKey: String(import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? ""), config }).replace(/</g, "\\u003c");
  return `(() => {
  if (window.GenerateDepofai) return;
  const BOOT = ${boot};
  const FALLBACKS = ["openrouter/free", "pollinations/openai-fast"];
  const clamp = (v, a, b, f) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : f; };
  const pick = (o, ...k) => { for (const x of k) if (o && o[x] !== undefined) return o[x]; };
  const norm = (o, base) => {
    o = o && typeof o === "object" ? o : {};
    const i = pick(o, "imagen", "image") || {};
    const f = String(pick(o, "formato", "format") ?? base.formato).toLowerCase();
    const s = (v, fb) => typeof v === "string" ? v : fb;
    const b = (v, fb) => typeof v === "boolean" ? v : fb;
    return {
      modelo: s(pick(o, "modelo", "model"), base.modelo), sistema: s(pick(o, "sistema", "system"), base.sistema),
      tono: s(pick(o, "tono", "tone"), base.tono), idioma: s(pick(o, "idioma", "language"), base.idioma),
      temperatura: clamp(pick(o, "temperatura", "temperature"), 0, 2, base.temperatura),
      maxTokens: Math.round(clamp(pick(o, "maxTokens", "max_tokens"), 1, 8000, base.maxTokens)),
      formato: f === "json" || f === "markdown" ? f : f === "texto" || f === "text" ? "texto" : base.formato,
      memoria: b(pick(o, "memoria", "memory"), base.memoria), maxHistorial: Math.round(clamp(pick(o, "maxHistorial", "maxHistory"), 1, 100, base.maxHistorial)),
      respaldo: b(pick(o, "respaldo", "fallback"), base.respaldo), auto: b(o.auto, base.auto),
      imagen: { modelo: s(pick(i, "modelo", "model"), base.imagen.modelo), ancho: Math.round(clamp(pick(i, "ancho", "width"), 64, 2048, base.imagen.ancho)), alto: Math.round(clamp(pick(i, "alto", "height"), 64, 2048, base.imagen.alto)) },
    };
  };
  // Base automática de Supabase Depof; configure() solo añade cambios desde el código de la web.
  let BASE = norm({}, BOOT.config);
  let OVR = {};
  let CFG = BASE;
  const ready = fetch(BOOT.fn + "/config").then((r) => r.ok ? r.json() : null).then((c) => { if (c) { BASE = norm(c, BASE); CFG = norm(OVR, BASE); } }).catch(() => {});
  const KEY = "generatedepofai-historial:" + location.pathname;
  let history = [];
  try { history = JSON.parse(sessionStorage.getItem(KEY) || "[]"); if (!Array.isArray(history)) history = []; } catch (e) { history = []; }
  const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(history.slice(-200))); } catch (e) {} };
  const post = async (url, body, headers) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...(headers || {}) }, body: JSON.stringify(body) });
    const type = res.headers.get("content-type") || "";
    const data = /json/i.test(type) ? await res.json().catch(() => null) : type.startsWith("text/") ? await res.text() : await res.blob();
    if (!res.ok) { const e = new Error((data && data.error && (data.error.message || data.error)) || ("GenerateDepofai: error " + res.status)); e.status = res.status; throw e; }
    return data;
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
  const route = (model) => String(model || "").startsWith("lovable/") ? { url: BOOT.lovableFn, headers: { apikey: BOOT.lovableKey } } : { url: BOOT.fn, headers: {} };
  const systemOf = (c) => {
    const p = [];
    if (c.sistema) p.push(c.sistema);
    if (c.tono) p.push("Tono: " + c.tono + ".");
    if (c.idioma) p.push("Responde siempre en " + c.idioma + ".");
    if (c.formato === "json") p.push("Responde solo con JSON válido, sin texto extra ni bloques de código.");
    if (c.formato === "markdown") p.push("Usa Markdown cuando ayude.");
    return p.join("\\n");
  };
  async function ask(messages, c) {
    await ready;
    const sys = systemOf(c);
    const all = sys ? [{ role: "system", content: sys }, ...messages] : messages;
    if (String(c.modelo).startsWith("proxy/")) {
      if (!window.chatdepofAi) throw new Error("GenerateDepofai: los proxies solo funcionan dentro de Depof.");
      return window.chatdepofAi({ model: c.modelo, messages: all, temperature: c.temperatura, max_tokens: c.maxTokens });
    }
    const tries = [c.modelo || undefined, ...(c.respaldo ? FALLBACKS : [])].filter((m, i, a) => a.indexOf(m) === i);
    let last;
    for (const model of tries) {
      const r = route(model);
      try { return textOf(await post(r.url + "/chat", { model, messages: all, temperature: c.temperatura, max_tokens: c.maxTokens }, r.headers)); }
      catch (e) { last = e; if (![429, 500, 502, 503, 504].includes(e.status)) throw e; }
    }
    throw last || new Error("GenerateDepofai: ningún modelo respondió.");
  }
  const merge = (opts) => norm(opts || {}, CFG);
  const settled = async (opts) => { await ready; return merge(opts); };
  const parseJson = (t) => { const s = String(t).trim().replace(/^\`\`\`(?:json)?\\s*/i, "").replace(/\`\`\`$/, "").trim(); return JSON.parse(s); };
  const api = {
    version: 1,
    config: () => JSON.parse(JSON.stringify(CFG)),
    ready: () => ready.then(() => api.config()),
    configure: (partial) => { OVR = { ...OVR, ...(partial || {}) }; CFG = norm(OVR, BASE); return api.config(); },
    text: async (prompt, opts) => ask([{ role: "user", content: String(prompt ?? "") }], await settled(opts)),
    async chat(message, opts) {
      const c = await settled(opts);
      if (!c.memoria) return ask([{ role: "user", content: String(message ?? "") }], c);
      history.push({ role: "user", content: String(message ?? "") });
      try {
        const reply = await ask(history.slice(-c.maxHistorial), c);
        history.push({ role: "assistant", content: reply }); keep();
        return reply;
      } catch (e) { history.pop(); throw e; }
    },
    async json(prompt, opts) {
      const t = await ask([{ role: "user", content: String(prompt ?? "") }], await settled({ ...(opts || {}), formato: "json" }));
      try { return parseJson(t); } catch (e) { const err = new Error("GenerateDepofai: la IA no devolvió JSON válido."); err.text = t; throw err; }
    },
    async image(prompt, opts) {
      const c = await settled(opts);
      const model = c.imagen.modelo || undefined;
      if (String(model || "").startsWith("proxy/") && window.chatdepofAi) return window.chatdepofAi.image(String(prompt ?? ""), { model });
      const r = route(model);
      return mediaOf(await post(r.url + "/image", { model, prompt: String(prompt ?? ""), width: c.imagen.ancho, height: c.imagen.alto }, r.headers));
    },
    history: () => history.slice(),
    reset: () => { history = []; keep(); OVR = {}; CFG = BASE; },
    scan: () => run(true),
    models: async () => { const r = await fetch(BOOT.fn); const d = await r.json(); return d.models || []; },
  };
  window.GenerateDepofai = api;
  window.generateDepofai = api;
  // Modo sin código: <p data-generatedepofai="Escribe un saludo"></p> · <img data-generatedepofai="un gato" data-generatedepofai-tipo="imagen">
  const run = async (force) => {
    await ready;
    if (!CFG.auto && force !== true) return;
    document.querySelectorAll("[data-generatedepofai]").forEach(async (el) => {
      if (el.hasAttribute("data-generatedepofai-listo")) return;
      el.setAttribute("data-generatedepofai-listo", "");
      const prompt = el.getAttribute("data-generatedepofai") || "";
      const image = el.tagName === "IMG" || el.getAttribute("data-generatedepofai-tipo") === "imagen";
      el.setAttribute("aria-busy", "true");
      try { if (image) el.src = await api.image(prompt); else el.textContent = await api.text(prompt); }
      catch (e) { el.textContent = "⚠️ " + (e && e.message || "GenerateDepofai no respondió."); }
      finally { el.removeAttribute("aria-busy"); }
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => run()); else run();
})();`;
}

/** Script para la vista previa y la web publicada. Solo se añade si el código usa GenerateDepofai.
 *  La configuración la pone Supabase Depof al arrancar (no se lee de archivos del espacio). */
export function generateDepofaiRuntimeScript(files: F[], force = false) {
  if (!force && !usesGenerateDepofai(files)) return "";
  return `<script data-depof="GenerateDepofai">${generateDepofaiRuntimeJs().replace(/<\/script/gi, "<\\/script")}</script>`;
}

/** System prompt que arma GenerateDepofai a partir de la configuración (igual que en el runtime). */
export function generateSystemPrompt(c: GenerateDepofaiConfig) {
  const p: string[] = [];
  if (c.sistema) p.push(c.sistema);
  if (c.tono) p.push(`Tono: ${c.tono}.`);
  if (c.idioma) p.push(`Responde siempre en ${c.idioma}.`);
  if (c.formato === "json") p.push("Responde solo con JSON válido, sin texto extra ni bloques de código.");
  if (c.formato === "markdown") p.push("Usa Markdown cuando ayude.");
  return p.join("\n");
}

/** Prueba desde el editor (panel Depof models › GenerateDepofai) con la configuración automática. */
export async function testGenerate(c: GenerateDepofaiConfig, prompt: string): Promise<string> {
  const sys = generateSystemPrompt(c);
  const messages = [...(sys ? [{ role: "system", content: sys }] : []), { role: "user", content: prompt }];
  const tries = [c.modelo || undefined, ...(c.respaldo ? ["openrouter/free", "pollinations/openai-fast"] : [])].filter((m, i, a) => a.indexOf(m) === i);
  let last: unknown;
  for (const model of tries) {
    const lovable = String(model ?? "").startsWith("lovable/");
    const res = await fetch(`${lovable ? LOVABLE_GATEWAY_FN : MODELS_FN}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(lovable ? { apikey: String(import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? "") } : {}) },
      body: JSON.stringify({ model, messages, temperature: c.temperatura, max_tokens: c.maxTokens }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data?.choices?.[0]?.message?.content ?? "";
    last = new Error(data?.error?.message ?? `Error ${res.status}`);
    if (![429, 500, 502, 503, 504].includes(res.status)) break;
  }
  throw last ?? new Error("No respondió.");
}
