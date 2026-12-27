// Depof · Entrenar modelo: genera transformers.js + tokenizers.js dentro del espacio.
import transformersRuntime from "./runtime-transformers.js?raw";
import tokenizersRuntime from "./runtime-tokenizers.js?raw";

export const MAX_TOKENS = 900_000;
export const MAX_PETICIONES = 99_008;
export const TRANSFORMERS_FILE = "transformers.js";
export const TOKENIZERS_FILE = "tokenizers.js";

/** Modelos base gratis, oficiales y solo de texto que corren en el navegador con Transformers.js (comprobados en Hugging Face). */
export const BASE_MODELS = [
  { id: "onnx-community/Qwen2.5-0.5B-Instruct", nombre: "Qwen2.5 0.5B Instruct", autor: "Qwen (Alibaba)", tamano: "≈490 MB", licencia: "Apache-2.0", nota: "Recomendado: buen español", dtypeWasm: "q4" },
  { id: "HuggingFaceTB/SmolLM2-135M-Instruct", nombre: "SmolLM2 135M Instruct", autor: "Hugging Face", tamano: "≈130 MB", licencia: "Apache-2.0", nota: "El más ligero; mejor en inglés", dtypeWasm: "q4" },
  { id: "HuggingFaceTB/SmolLM2-360M-Instruct", nombre: "SmolLM2 360M Instruct", autor: "Hugging Face", tamano: "≈350 MB", licencia: "Apache-2.0", nota: "Ligero; mejor en inglés", dtypeWasm: "q4" },
  { id: "onnx-community/gemma-3-270m-it-ONNX", nombre: "Gemma 3 270M IT", autor: "Google", tamano: "≈520 MB", licencia: "Gemma", nota: "Pequeño y multilingüe", dtypeWasm: "q4" },
  { id: "onnx-community/Qwen3-0.6B-ONNX", nombre: "Qwen3 0.6B", autor: "Qwen (Alibaba)", tamano: "≈590 MB", licencia: "Apache-2.0", nota: "Más listo, algo más pesado", dtypeWasm: "q4" },
  { id: "onnx-community/Llama-3.2-1B-Instruct-ONNX", nombre: "Llama 3.2 1B Instruct", autor: "Meta", tamano: "≈1,1 GB", licencia: "Llama 3.2", nota: "El más potente; necesita buen equipo", dtypeWasm: "q4" },
] as const;
export type BaseModel = (typeof BASE_MODELS)[number];

export type ModelExample = { pregunta: string; respuesta: string };
export type ModelConfig = {
  id: string;
  nombre: string;
  icono: string; // emoji o imagen data:
  base: { id: string; nombre: string; dtypeWasm: string };
  personalidad: string;
  instrucciones: string;
  ejemplos: ModelExample[];
  conocimiento: string[];
  conocimientoArchivos: string[];
  maxTokens: number;
  maxPeticiones: number;
  maxRespuesta: number;
  temperatura: number;
  mantenerTareas: boolean;
  chat: boolean;
  saludo: string;
  creado: string;
};

const clamp = (n: unknown, min: number, max: number, fallback: number) => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
};

/** Trocea el conocimiento en párrafos de ~600 caracteres para buscarlo al responder. */
export function chunkKnowledge(text: string, max = 600): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r/g, "").split(/\n\s*\n/)) {
    const clean = para.replace(/\s+/g, " ").trim();
    if (!clean) continue;
    if (clean.length <= max) { out.push(clean); continue; }
    let rest = clean;
    while (rest.length > max) {
      let cut = rest.lastIndexOf(". ", max);
      if (cut < max * 0.5) cut = rest.lastIndexOf(" ", max);
      if (cut < 1) cut = max;
      out.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

export function normalizeConfig(c: Partial<ModelConfig> & { conocimientoTexto?: string }): ModelConfig {
  const base = BASE_MODELS.find((m) => m.id === c.base?.id) ?? BASE_MODELS[0];
  return {
    id: c.id || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)),
    nombre: (c.nombre || "Mi modelo").trim().slice(0, 60),
    icono: (c.icono || "🤖").slice(0, 60_000),
    base: { id: base.id, nombre: base.nombre, dtypeWasm: base.dtypeWasm },
    personalidad: (c.personalidad ?? "").trim().slice(0, 2000),
    instrucciones: (c.instrucciones ?? "").trim().slice(0, 4000),
    ejemplos: (c.ejemplos ?? []).map((e) => ({ pregunta: String(e.pregunta ?? "").trim().slice(0, 1000), respuesta: String(e.respuesta ?? "").trim().slice(0, 2000) })).filter((e) => e.pregunta && e.respuesta).slice(0, 20),
    conocimiento: (c.conocimiento ?? []).slice(0, 400),
    conocimientoArchivos: (c.conocimientoArchivos ?? []).slice(0, 50),
    maxTokens: clamp(c.maxTokens, 1000, MAX_TOKENS, MAX_TOKENS),
    maxPeticiones: clamp(c.maxPeticiones, 1, MAX_PETICIONES, MAX_PETICIONES),
    maxRespuesta: clamp(c.maxRespuesta, 16, 1024, 256),
    temperatura: Math.min(1.5, Math.max(0, Number(c.temperatura ?? 0.7) || 0)),
    mantenerTareas: !!c.mantenerTareas,
    chat: c.chat ?? true,
    saludo: (c.saludo ?? "").trim().slice(0, 300),
    creado: c.creado || new Date().toISOString(),
  };
}

const json = (v: unknown) => JSON.stringify(v, null, 2).replace(/<\/(script)/gi, "<\\/$1").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

export function buildTransformersJs(config: ModelConfig) {
  const block = `/* DEPOF_CONFIG */ const CONFIG = ${json(config)}; /* FIN_DEPOF_CONFIG */`;
  return transformersRuntime.replace(/\/\* DEPOF_CONFIG \*\/[\s\S]*?\/\* FIN_DEPOF_CONFIG \*\//, () => block);
}

export function buildTokenizersJs(config: ModelConfig) {
  const limits = { id: config.id, modelo: config.base.id, maxTokens: config.maxTokens, maxPeticiones: config.maxPeticiones };
  const block = `/* DEPOF_LIMITES */ export const LIMITES = ${json(limits)}; /* FIN_DEPOF_LIMITES */`;
  return tokenizersRuntime.replace(/\/\* DEPOF_LIMITES \*\/[\s\S]*?\/\* FIN_DEPOF_LIMITES \*\//, () => block);
}

/** Lee la configuración guardada dentro de transformers.js (para editar o importar). */
export function readConfig(content: string | null | undefined): ModelConfig | null {
  const m = content?.match(/\/\* DEPOF_CONFIG \*\/ const CONFIG = ([\s\S]*?); \/\* FIN_DEPOF_CONFIG \*\//);
  if (!m) return null;
  try { return normalizeConfig(JSON.parse(m[1] ?? "")); } catch { return null; }
}

type SpaceFile = { path: string; content: string | null; is_folder?: boolean };
export type ImportPlan = { path: string; content: string; created: boolean; how: string } | { error: string };

/** Conecta el modelo a la web del espacio: añade el import al archivo de entrada o el <script> a index.html. */
export function planImport(files: SpaceFile[]): ImportPlan {
  const byPath = new Map(files.filter((f) => !f.is_folder).map((f) => [f.path.replace(/^\/+/, ""), f.content ?? ""]));
  const already = /(?:import\s*(?:[^"';]*from\s*)?["'](?:\.\/|\/|(?:\.\.\/)+)transformers\.js["']|<script\b[^>]*src=["'](?:\.\/|\/)?transformers\.js["'])/;
  for (const [path, content] of byPath) if (path !== TRANSFORMERS_FILE && already.test(content)) return { path, content, created: false, how: "ya estaba importado" };
  const rel = (from: string) => { const depth = from.split("/").length - 1; return (depth ? "../".repeat(depth) : "./") + TRANSFORMERS_FILE; };
  const prepend = (path: string) => ({ path, content: `import "${rel(path)}"; // Modelo de Depof (Entrenar modelo)\n` + (byPath.get(path) ?? ""), created: false, how: `import añadido en ${path}` });

  const html = byPath.get("index.html");
  if (html !== undefined) {
    for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["'](?:\.\/|\/)?([^"':?#]+\.(?:m?[jt]sx?))(?:[?#][^"']*)?["'][^>]*>/gi)) {
      const p = m[1] ?? "";
      if (p !== TRANSFORMERS_FILE && byPath.has(p) && (/type\s*=\s*["']module["']/i.test(m[0]) || /\.(tsx?|jsx)$/.test(p))) return prepend(p);
    }
    const tag = `<script type="module" src="${TRANSFORMERS_FILE}"></script>`;
    return { path: "index.html", content: /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `  ${tag}\n</body>`) : html + "\n" + tag + "\n", created: false, how: "script añadido en index.html" };
  }
  const entry = ["src/main.tsx", "src/main.jsx", "src/index.tsx", "src/index.jsx", "main.tsx", "main.jsx", "index.tsx", "index.jsx", "src/main.ts", "src/main.js", "main.js", "index.js"].find((p) => byPath.has(p));
  if (entry) return prepend(entry);
  return {
    path: "index.html",
    created: true,
    how: "index.html creado",
    content: `<!doctype html>\n<html lang="es">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>Mi modelo</title>\n</head>\n<body>\n  <h1>Mi modelo de Depof</h1>\n  <p>Toca el botón de abajo a la derecha para hablar con él.</p>\n  <script type="module" src="${TRANSFORMERS_FILE}"></script>\n</body>\n</html>\n`,
  };
}
