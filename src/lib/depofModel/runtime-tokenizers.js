// Depof · tokenizers.js — cuenta los tokens con Tokenizers.js oficial de Hugging Face
// y aplica los límites que pusiste al entrenar tu modelo. Se descarga solo; no instales nada.
const TOKENIZERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/tokenizers@0.3.0";

/* DEPOF_LIMITES */ export const LIMITES = {}; /* FIN_DEPOF_LIMITES */

const CLAVE = "depof-modelo-uso:" + LIMITES.id;
let tokenizer = null;

/** Descarga el tokenizer del modelo base (una sola vez). */
export async function cargarTokenizer() {
  if (!tokenizer) tokenizer = (async () => {
    const { Tokenizer } = await import(/* @vite-ignore */ TOKENIZERS_URL);
    const base = "https://huggingface.co/" + LIMITES.modelo + "/resolve/main/";
    const [json, config] = await Promise.all([
      fetch(base + "tokenizer.json").then((r) => { if (!r.ok) throw new Error("No se pudo descargar tokenizer.json (" + r.status + ")"); return r.json(); }),
      fetch(base + "tokenizer_config.json").then((r) => (r.ok ? r.json() : {})),
    ]);
    return new Tokenizer(json, config);
  })().catch((e) => { tokenizer = null; throw e; });
  return tokenizer;
}

/** Número real de tokens de un texto para este modelo. */
export async function contarTokens(texto) {
  const t = await cargarTokenizer();
  return t.encode(String(texto ?? "")).ids.length;
}

function leer() {
  try { const u = JSON.parse(localStorage.getItem(CLAVE) || "null"); if (u && typeof u.tokens === "number") return u; } catch { /* sin almacenamiento */ }
  return { tokens: 0, peticiones: 0, desde: new Date().toISOString() };
}
function guardar(u) { try { localStorage.setItem(CLAVE, JSON.stringify(u)); } catch { /* sin almacenamiento */ } }

/** Lo gastado y lo que queda en este navegador. */
export function uso() {
  const u = leer();
  return { ...u, maxTokens: LIMITES.maxTokens, maxPeticiones: LIMITES.maxPeticiones, quedanTokens: Math.max(0, LIMITES.maxTokens - u.tokens), quedanPeticiones: Math.max(0, LIMITES.maxPeticiones - u.peticiones) };
}

/** ¿Cabe una petición que gastará como máximo `tokens`? */
export function puedePedir(tokens) {
  const u = uso();
  if (u.quedanPeticiones <= 0) return { ok: false, motivo: "Se acabaron las peticiones (" + LIMITES.maxPeticiones.toLocaleString("es") + ")." };
  if (u.quedanTokens <= 0 || tokens > u.quedanTokens) return { ok: false, motivo: "No quedan tokens suficientes (quedan " + u.quedanTokens.toLocaleString("es") + " de " + LIMITES.maxTokens.toLocaleString("es") + ")." };
  return { ok: true };
}

/** Suma una petición y sus tokens al contador. */
export function registrar(tokens) {
  const u = leer(); u.tokens += Math.max(0, Math.round(tokens)); u.peticiones += 1; guardar(u); return uso();
}

export function reiniciarUso() { guardar({ tokens: 0, peticiones: 0, desde: new Date().toISOString() }); return uso(); }
