// Comentarios de colores del editor de Depof (estilo «Better Comments»).
// Detecta comentarios de línea, de bloque y HTML en muchos lenguajes, sin confundirlos con
// textos entre comillas ni con URLs (https://…), y les asigna un color según su marca:
//   // hola            → gris (comentario normal)
//   // ! importante    → rojo
//   // ? pregunta      → azul
//   // TODO / FIXME    → naranja
//   // * destacado     → verde
//   // @ nota / NOTE   → morado
//   // & idea          → rosa
//   // > info          → cian
//   //// apagado       → tachado

export type CommentTag = "normal" | "rojo" | "azul" | "naranja" | "verde" | "morado" | "rosa" | "cian" | "tachado";
export type CommentRange = { from: number; to: number; tag: CommentTag };

export const COMMENT_TAGS: { tag: CommentTag; label: string; example: string; text: string; dot: string }[] = [
  { tag: "normal", label: "Comentario", example: "// hola", text: "text-muted-foreground", dot: "bg-gray-400" },
  { tag: "rojo", label: "Importante", example: "// ! cuidado", text: "text-red-500 dark:text-red-400", dot: "bg-red-500" },
  { tag: "naranja", label: "Pendiente", example: "// TODO arreglar", text: "text-orange-500 dark:text-orange-400", dot: "bg-orange-500" },
  { tag: "morado", label: "Nota", example: "// @ nota", text: "text-violet-500 dark:text-violet-400", dot: "bg-violet-500" },
  { tag: "azul", label: "Pregunta", example: "// ? por qué", text: "text-sky-500 dark:text-sky-400", dot: "bg-sky-500" },
  { tag: "verde", label: "Destacado", example: "// * listo", text: "text-emerald-600 dark:text-emerald-400", dot: "bg-emerald-500" },
  { tag: "rosa", label: "Idea", example: "// & idea", text: "text-pink-500 dark:text-pink-400", dot: "bg-pink-500" },
  { tag: "cian", label: "Info", example: "// > info", text: "text-cyan-600 dark:text-cyan-400", dot: "bg-cyan-500" },
  { tag: "tachado", label: "Apagado", example: "//// viejo", text: "text-muted-foreground/70 line-through", dot: "bg-gray-300" },
];
export const TAG_STYLE: Record<CommentTag, (typeof COMMENT_TAGS)[number]> = Object.fromEntries(COMMENT_TAGS.map((t) => [t.tag, t])) as never;

type Syntax = { line: string[]; block: [string, string][]; quotes: string[]; lineStartOnly?: string[] };

const C_LIKE = ["js", "jsx", "ts", "tsx", "mjs", "cjs", "mts", "cts", "java", "c", "h", "cpp", "hpp", "cc", "cs", "go", "rs", "swift", "kt", "kts", "dart", "scala", "php", "scss", "less", "sass", "groovy", "json5", "jsonc", "proto", "glsl", "wgsl", "zig"];
const HASH = ["py", "rb", "sh", "bash", "zsh", "yaml", "yml", "toml", "r", "pl", "ex", "exs", "dockerfile", "conf", "cfg", "properties", "gitignore", "env", "makefile", "mk", "graphql", "gql", "nim", "jl", "cr", "coffee", "ps1", "tf"];
const DASH = ["sql", "lua", "hs", "elm", "ada", "prisma"];
const MARKUP = ["html", "htm", "html5", "xml", "svg", "md", "markdown", "vue", "svelte", "astro", "xhtml"];

export function commentSyntax(ext: string): Syntax | null {
  const e = ext.toLowerCase();
  if (e === "css") return { line: [], block: [["/*", "*/"]], quotes: ['"', "'"] };
  if (C_LIKE.includes(e)) return { line: ["//"], block: [["/*", "*/"]], quotes: ['"', "'", "`"] };
  if (HASH.includes(e)) return { line: ["#"], block: e === "py" ? [] : [], quotes: ['"', "'"] };
  if (DASH.includes(e)) return { line: ["--"], block: e === "lua" ? [["--[[", "]]"]] : [["/*", "*/"]], quotes: ['"', "'"] };
  if (e === "ini") return { line: [";", "#"], block: [], quotes: [] };
  if (e === "bat" || e === "cmd") return { line: ["::", "REM "], block: [], quotes: [] };
  // En HTML/Markdown el texto normal lleva apóstrofos: no se siguen comillas. «//» solo cuenta al inicio de la línea
  // (scripts integrados), así una URL en el texto nunca se pinta como comentario.
  if (MARKUP.includes(e)) return { line: [], block: [["<!--", "-->"], ["/*", "*/"]], quotes: [], lineStartOnly: ["//"] };
  if (e === "depof" || e === "def") return { line: [], block: [], quotes: [], lineStartOnly: ["//", "#"] };
  return null;
}

/** Color según lo que va justo después del marcador del comentario. */
export function tagFor(body: string): CommentTag {
  const t = body.replace(/^\s+/, "");
  if (t.startsWith("//")) return "tachado";
  if (t.startsWith("/")) return "normal";
  if (/^(TODO|FIXME|HACK|XXX|PENDIENTE)\b/i.test(t)) return "naranja";
  if (/^(NOTE|NOTA|IDEA)\b:?/i.test(t)) return /^IDEA/i.test(t) ? "rosa" : "morado";
  const c = t[0];
  if (c === "!") return "rojo";
  if (c === "?" || c === "¿") return "azul";
  if (c === "*") return "verde";
  if (c === "@") return "morado";
  if (c === "&") return "rosa";
  if (c === ">") return "cian";
  return "normal";
}

/**
 * Busca los comentarios de cada línea. Devuelve, por línea, los tramos [from, to) que son comentario.
 * Sigue los comentarios de bloque entre líneas (/* … *\/, <!-- … -->).
 */
export function scanComments(lines: string[], ext: string): CommentRange[][] {
  const syntax = commentSyntax(ext);
  const out: CommentRange[][] = lines.map(() => []);
  if (!syntax) return out;
  let open: { close: string; tag: CommentTag } | null = null;
  lines.forEach((line, row) => {
    const ranges = out[row]!;
    let i = 0;
    let quote: string | null = null;
    if (open) {
      const end = line.indexOf(open.close);
      // Las líneas intermedias tipo « * texto» toman su propio color.
      const inner = line.replace(/^\s*\*?/, "");
      const own = inner.trim().startsWith("/") ? "normal" : tagFor(inner);
      const tag = own !== "normal" ? own : open.tag;
      if (end === -1) { if (line.length) ranges.push({ from: 0, to: line.length, tag }); return; }
      ranges.push({ from: 0, to: end + open.close.length, tag });
      i = end + open.close.length;
      open = null;
    }
    const first = line.length - line.trimStart().length;
    if (syntax.lineStartOnly?.some((m) => line.startsWith(m, first))) {
      const marker = syntax.lineStartOnly.find((m) => line.startsWith(m, first))!;
      if (first >= i) { ranges.push({ from: first, to: line.length, tag: tagFor(line.slice(first + marker.length)) }); return; }
    }
    while (i < line.length) {
      const ch = line[i]!;
      if (quote) {
        if (ch === "\\") { i += 2; continue; }
        if (ch === quote) quote = null;
        i++;
        continue;
      }
      if (syntax.quotes.includes(ch)) { quote = ch; i++; continue; }
      const block = syntax.block.find(([o]) => line.startsWith(o, i));
      if (block) {
        const [o, c] = block;
        const end = line.indexOf(c, i + o.length);
        const tag = tagFor(line.slice(i + o.length).replace(/^\*(?!\/)/, ""));
        if (end === -1) { ranges.push({ from: i, to: line.length, tag }); open = { close: c, tag }; return; }
        ranges.push({ from: i, to: end + c.length, tag });
        i = end + c.length;
        continue;
      }
      const marker = syntax.line.find((m) => line.startsWith(m, i));
      // «://» es una URL (https://…), no un comentario.
      if (marker && !(marker === "//" && line[i - 1] === ":") && !(marker === "#" && i > 0 && /[\w$&]/.test(line[i - 1] ?? "") )) {
        ranges.push({ from: i, to: line.length, tag: tagFor(line.slice(i + marker.length)) });
        return;
      }
      i++;
    }
  });
  return out;
}

/** La línea con sus comentarios cambiados por espacios: para revisar el código sin falsos avisos. */
export function withoutComments(line: string, ranges: CommentRange[]) {
  if (!ranges.length) return line;
  let out = line;
  for (const r of ranges) out = out.slice(0, r.from) + " ".repeat(r.to - r.from) + out.slice(r.to);
  return out;
}

/** true si toda la línea (sin contar espacios) es comentario. */
export function isWholeComment(line: string, ranges: CommentRange[]) {
  if (!ranges.length || !line.trim()) return false;
  return withoutComments(line, ranges).trim() === "";
}

/** Marcador para Ctrl + / según el lenguaje. */
export function toggleMarkers(ext: string): { line: string } | { open: string; close: string } {
  const e = ext.toLowerCase();
  if (e === "css") return { open: "/* ", close: " */" };
  if (MARKUP.includes(e) && e !== "vue" && e !== "svelte") return { open: "<!-- ", close: " -->" };
  if (HASH.includes(e)) return { line: "# " };
  if (DASH.includes(e)) return { line: "-- " };
  if (e === "ini") return { line: "; " };
  return { line: "// " };
}
