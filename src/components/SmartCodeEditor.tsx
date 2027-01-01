import { useDeferredValue, useMemo, useRef, useState, type KeyboardEvent, type UIEvent } from "react";
import { DepofChristmasHat } from "@/components/DepofLogo";
import { COMMENT_TAGS, TAG_STYLE, isWholeComment, scanComments, toggleMarkers, withoutComments, type CommentRange } from "@/lib/codeComments";

export type RemoteCursor = { key: string; name: string; color: string; line: number; col: number };
type Props = {
  /** Cursores de colaboradores en vivo (línea y columna, desde 0). */
  remoteCursors?: RemoteCursor[];
  /** Avisa dónde está mi cursor para que lo vean los demás. */
  onCursor?: (line: number, col: number) => void;
  value: string;
  onChange: (value: string) => void;
  readOnly: boolean;
  path: string;
  files: string[];
};

type LineKind = "normal" | "warning" | "error" | "changed";
type LineInfo = { kind: LineKind; message?: string };

const JS_WORDS = ["const", "let", "var", "function", "return", "if", "else", "for", "while", "async", "await", "try", "catch", "import", "export", "default", "class", "new", "this", "true", "false", "null", "undefined", "console.log", "document", "window"];
const TS_WORDS = ["type", "interface", "string", "number", "boolean", "unknown", "never", "Promise", "Record", "Array"];
const REACT_WORDS = ["useState", "useEffect", "useMemo", "useCallback", "useRef", "useContext", "Fragment", "React"];
const HTML_WORDS = ["div", "main", "section", "header", "footer", "nav", "button", "input", "form", "label", "h1", "h2", "p", "span", "a", "img", "ul", "li", "script", "style"];
const CSS_WORDS = ["display", "flex", "grid", "position", "margin", "padding", "color", "background", "width", "height", "gap", "align-items", "justify-content", "border", "border-radius", "font-size", "font-weight", "transform", "transition"];

const JS_EXT = ["js", "jsx", "ts", "tsx", "mjs", "cjs"];
const PAIRS: Record<string, string> = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'", "`": "`" };
const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const MARKUP_EXT = ["html", "htm", "html5", "vue", "svelte", "jsx", "tsx", "xml", "svg", "php"];

/** Abreviatura estilo Emmet: div.card#top>p*2 → HTML. Devuelve null si no lo parece. */
export function expandAbbreviation(abbr: string, jsx: boolean): string | null {
  if (!/^[a-z][\w-]*(?:[.#][\w-]+)*(?:\*\d{1,2})?(?:>[a-z][\w-]*(?:[.#][\w-]+)*(?:\*\d{1,2})?)*$/i.test(abbr)) return null;
  if (!/[.#>*]/.test(abbr) && !HTML_WORDS.includes(abbr)) return null;
  const parts = abbr.split(">");
  const build = (index: number, indent: string): string => {
    const m = (parts[index] ?? "").match(/^([a-z][\w-]*)((?:[.#][\w-]+)*)(?:\*(\d+))?$/i);
    if (!m) return "";
    const tag = m[1] ?? "div"; const rest = m[2] ?? ""; const times = m[3];
    const classes = [...rest.matchAll(/\.([\w-]+)/g)].map((x) => x[1]);
    const id = rest.match(/#([\w-]+)/)?.[1];
    const attrs = (id ? ` id="${id}"` : "") + (classes.length ? ` ${jsx ? "className" : "class"}="${classes.join(" ")}"` : "");
    const one = VOID_TAGS.has(tag.toLowerCase())
      ? `${indent}<${tag}${attrs}${jsx ? " />" : ">"}`
      : index + 1 < parts.length
        ? `${indent}<${tag}${attrs}>\n${build(index + 1, indent + "  ")}\n${indent}</${tag}>`
        : `${indent}<${tag}${attrs}>\u0000</${tag}>`;
    return Array.from({ length: Math.min(Number(times) || 1, 50) }, () => one).join("\n");
  };
  return build(0, "");
}

/** Líneas cambiadas o añadidas respecto a la versión original (como un diff de GitHub). */
function changedLines(original: string, current: string): Set<number> {
  const a = original.split("\n");
  const b = current.split("\n");
  const changed = new Set<number>();
  if (original === current) return changed;
  if (a.length * b.length > 4_000_000) {
    b.forEach((line, i) => { if (a[i] !== line) changed.add(i); });
    return changed;
  }
  const n = a.length;
  const m = b.length;
  const w = m + 1;
  const dp = new Uint32Array((n + 1) * w);
  const at = (x: number, y: number) => dp[x * w + y] ?? 0;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  let i = 0;
  let j = 0;
  while (j < m) {
    if (i < n && a[i] === b[j]) { i++; j++; }
    else if (i < n && at(i + 1, j) >= at(i, j + 1)) i++;
    else { changed.add(j); j++; }
  }
  return changed;
}

/** Quita comentarios y textos para revisar llaves sin falsos positivos. */
function stripStringsAndComments(line: string, ext: string) {
  let out = line.replace(/\\./g, "  ").replace(/(["'`])(?:(?!\1).)*\1/g, (s) => " ".repeat(s.length));
  if (ext === "py") out = out.replace(/#.*$/, "");
  else if (ext !== "html" && ext !== "css") out = out.replace(/\/\/.*$/, "");
  return out;
}

function unclosedQuote(line: string, ext: string) {
  const clean = line.replace(/\\./g, "");
  // Los comentarios ya llegan quitados (scanComments): cortar en «//» rompía URLs como "https://…".
  const noComment = clean;
  for (const q of ext === "html" ? ['"'] : ['"', "'"]) {
    let count = 0;
    let inOther: string | null = null;
    for (const ch of noComment) {
      if (inOther) { if (ch === inOther) inOther = null; continue; }
      if (ch === q) count++;
      else if ((ch === '"' || ch === "'" || ch === "`") && count % 2 === 0) inOther = ch;
    }
    if (count % 2 === 1) return true;
  }
  return false;
}

function analyze(code: string, ext: string): Map<number, LineInfo> {
  const result = new Map<number, LineInfo>();
  const lines = code.split("\n");
  const isJs = JS_EXT.includes(ext);
  const isPy = ext === "py";
  const isHtml = ext === "html" || ext === "htm" || ext === "html5";
  const isCss = ext === "css";
  const setError = (i: number, message: string) => result.set(i, { kind: "error", message });
  const setWarning = (i: number, message: string) => { if (result.get(i)?.kind !== "error") result.set(i, { kind: "warning", message }); };

  if ((ext === "json" || (ext === "depof" && code.trim().startsWith("{"))) && code.trim()) {
    try { JSON.parse(code); } catch (error) {
      const msg = error instanceof Error ? error.message : "JSON inválido";
      const pos = Number(msg.match(/position (\d+)/)?.[1]);
      const lineMatch = Number(msg.match(/line (\d+)/)?.[1]);
      const line = lineMatch ? lineMatch - 1 : Number.isFinite(pos) ? code.slice(0, pos).split("\n").length - 1 : lines.length - 1;
      setError(Math.max(0, line), `Error de JSON: ${msg}`);
    }
    return result;
  }

  // Llaves, corchetes y paréntesis sin pareja.
  if (isJs || isPy || isCss || ext === "json") {
    const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
    const stack: { ch: string; line: number }[] = [];
    let inBlockComment = false;
    let inTemplate = false;
    lines.forEach((raw, i) => {
      let line = raw;
      if (inBlockComment) {
        const end = line.indexOf("*/");
        if (end === -1) return;
        line = line.slice(end + 2);
        inBlockComment = false;
      }
      if (!isPy) {
        line = line.replace(/\/\*.*?\*\//g, "");
        const start = line.indexOf("/*");
        if (start !== -1) { line = line.slice(0, start); inBlockComment = true; }
      }
      if (isJs) {
        const ticks = (line.replace(/\\./g, "").match(/`/g) ?? []).length;
        if (inTemplate) { if (ticks % 2 === 1) inTemplate = false; return; }
        if (ticks % 2 === 1) { inTemplate = true; line = line.slice(0, line.indexOf("`")); }
      }
      const clean = stripStringsAndComments(line, ext);
      for (const ch of clean) {
        if (ch === "(" || ch === "[" || ch === "{") stack.push({ ch, line: i });
        else if (pairs[ch]) {
          const top = stack[stack.length - 1];
          if (top && top.ch === pairs[ch]) stack.pop();
          else setError(i, `Cierre "${ch}" sin su apertura`);
        }
      }
    });
    stack.forEach((open) => setError(open.line, `"${open.ch}" abierto sin cerrar`));
  }

  // Los comentarios no se revisan como código: así «// console.log» o «// it's» no dan avisos falsos.
  const comments = scanComments(lines, ext);
  lines.forEach((original, i) => {
    if (/\b(TODO|FIXME|HACK)\b/.test(original)) setWarning(i, "Tarea pendiente en el código");
    const line = withoutComments(original, comments[i] ?? []);
    const trimmed = line.trim();
    if (!trimmed) return;

    if ((isJs || isPy) && unclosedQuote(line, ext) && !/`/.test(line) && !/^\s*(\/\/|#|\*)/.test(line)) {
      setError(i, "Comillas sin cerrar");
    }

    if (isPy) {
      if (/^(if|elif|else|for|while|def|class|try|except|finally|with)\b/.test(trimmed) && !/:\s*(#.*)?$/.test(trimmed) && !/[\\(,[{]$/.test(trimmed)) {
        setError(i, "Falta \":\" al final de la línea");
      }
      if (/^except\s*:/.test(trimmed)) setWarning(i, "\"except:\" atrapa todos los errores; mejor indica cuál");
      if (/\beval\(|\bexec\(/.test(trimmed)) setWarning(i, "eval/exec puede ser inseguro");
      if (/^\s*\t/.test(line) && lines.some((l) => /^ {2,}\S/.test(l))) setWarning(i, "Mezcla de tabs y espacios");
    }

    if (isJs) {
      if (/\bconsole\.log\(/.test(trimmed)) setWarning(i, "console.log olvidado");
      if (/(^|[^=!<>])==(?!=)/.test(stripStringsAndComments(line, ext)) || /!=(?!=)/.test(stripStringsAndComments(line, ext))) setWarning(i, "Usa === o !== para comparar");
      if (/^var\s/.test(trimmed)) setWarning(i, "Mejor usa let o const en vez de var");
      if (/\beval\(/.test(trimmed)) setWarning(i, "eval puede ser inseguro");
      if (/\bdebugger\b/.test(trimmed)) setWarning(i, "debugger olvidado");
      if (/\.innerHTML\s*=/.test(trimmed)) setWarning(i, "innerHTML puede abrir huecos de seguridad");
      if (/document\.write\(/.test(trimmed)) setWarning(i, "document.write puede romper la página");
      if (/\bany\b/.test(trimmed) && (ext === "ts" || ext === "tsx") && /:\s*any\b/.test(trimmed)) setWarning(i, "El tipo any quita las comprobaciones");
    }

    if (isHtml) {
      if (/<img\b(?![^>]*\balt=)/i.test(line)) setWarning(i, "Imagen sin texto alternativo (alt)");
      if (/<a\b[^>]*target=["']_blank["'](?![^>]*rel=)/i.test(line)) setWarning(i, "Enlace _blank sin rel=\"noopener\"");
      if (/\bon\w+=["']/i.test(line)) setWarning(i, "Evento en línea; puede fallar con políticas de seguridad");
      if (unclosedQuote(line.replace(/>[^<]*</g, "><"), ext) && /<[a-z]/i.test(line)) setError(i, "Atributo con comillas sin cerrar");
    }

    if (isCss) {
      if (/^[a-z-]+\s*:[^;{}]+$/i.test(trimmed) && !trimmed.endsWith(",")) {
        const next = lines.slice(i + 1).find((l) => l.trim());
        if (next && !next.trim().startsWith("}")) setError(i, "Falta \";\" al final");
      }
      if (/!important/.test(trimmed)) setWarning(i, "!important dificulta cambiar estilos");
    }

  });

  return result;
}

const KIND_STYLES: Record<LineKind, { text: string; bg: string }> = {
  normal: { text: "text-blue-600 dark:text-blue-400", bg: "" },
  warning: { text: "text-orange-600 dark:text-orange-400", bg: "bg-orange-500/10" },
  error: { text: "text-red-600 dark:text-red-400", bg: "bg-red-500/10" },
  changed: { text: "text-green-700 dark:text-green-400", bg: "bg-green-500/10" },
};

function WarningIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M12 9v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="17" r="1.1" fill="currentColor" />
    </svg>
  );
}

/** Pinta cada comentario con su color (// hola gris, // ! rojo, // TODO naranja, // @ morado…). */
function renderLineTokens(line: string, lineIndex: number, ranges: CommentRange[]) {
  const parts: { text: string; cls?: string; at: number }[] = [];
  let pos = 0;
  for (const r of ranges) {
    if (r.from > pos) parts.push({ text: line.slice(pos, r.from), at: pos });
    parts.push({ text: line.slice(r.from, r.to), cls: TAG_STYLE[r.tag].text, at: r.from });
    pos = r.to;
  }
  if (pos < line.length) parts.push({ text: line.slice(pos), at: pos });
  if (!parts.length) return " ";
  // El gorrito de Depof va sobre el primer carácter del archivo, sin mover ni perder letras.
  const withHat = lineIndex === 0 && line.length > 0;
  return (
    <>
      {parts.map((part, k) => {
        if (!withHat || part.at !== 0) return part.cls ? <span key={k} className={part.cls}>{part.text}</span> : <span key={k}>{part.text}</span>;
        return (
          <span key={k} className={part.cls}>
            <span className="depof-code-first-character"><DepofChristmasHat hatClass="depof-code-hat" />{part.text[0]}</span>
            {part.text.slice(1)}
          </span>
        );
      })}
    </>
  );
}

function ErrorIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="2" />
      <path d="m9 9 6 6M15 9l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function SmartCodeEditor({ value, onChange, readOnly, path, files, remoteCursors, onCursor }: Props) {
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const cursorsRef = useRef<HTMLDivElement>(null);
  const reportCursor = () => {
    const el = editorRef.current;
    if (!el || !onCursor) return;
    const before = el.value.slice(0, el.selectionStart);
    const line = before.split("\n").length - 1;
    const lastLine = before.slice(before.lastIndexOf("\n") + 1);
    onCursor(line, lastLine.replace(/\t/g, "  ").length);
  };
  const highlightRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const baselines = useRef<Record<string, string>>({});
  const [active, setActive] = useState(0);
  const extension = path.split(".").pop()?.toLowerCase() ?? "";
  const tokenMatch = value.slice(0, editorRef.current?.selectionStart ?? value.length).match(/[A-Za-z_$][\w$.-]*$/);
  const token = tokenMatch?.[0] ?? "";

  if (!(path in baselines.current)) baselines.current[path] = value;
  const baseline = baselines.current[path];

  const suggestions = useMemo(() => {
    if (!token || readOnly) return [];
    const base = (extension === "html" || extension === "htm" || extension === "html5") ? HTML_WORDS : extension === "css" ? CSS_WORDS : [...JS_WORDS, ...(extension === "ts" || extension === "tsx" ? TS_WORDS : []), ...(extension === "jsx" || extension === "tsx" ? REACT_WORDS : [])];
    const projectNames = files.map((file) => file.split("/").pop() ?? file);
    return [...new Set([...base, ...projectNames])].filter((item) => item.toLowerCase().startsWith(token.toLowerCase()) && item !== token).slice(0, 7);
  }, [extension, files, readOnly, token]);

  const lines = useMemo(() => value.split("\n"), [value]);
  const commentRanges = useMemo(() => scanComments(lines, extension), [lines, extension]);
  const [legendOpen, setLegendOpen] = useState(false);
  // El análisis y el diff van "diferidos": escribir nunca espera a que terminen (teclado fluido).
  const deferredValue = useDeferredValue(value);
  const issues = useMemo(() => analyze(deferredValue, extension), [deferredValue, extension]);
  const changed = useMemo(() => changedLines(baseline ?? deferredValue, deferredValue), [baseline, deferredValue]);

  const lineInfo: LineInfo[] = useMemo(() => lines.map((_, i) => {
    const issue = issues.get(i);
    if (issue) return issue;
    if (changed.has(i)) return { kind: "changed", message: "Línea cambiada" };
    return { kind: "normal" };
  }), [lines, issues, changed]);

  const counts = useMemo(() => {
    const c = { error: 0, warning: 0, changed: 0 };
    lineInfo.forEach((info) => { if (info.kind !== "normal") c[info.kind]++; });
    return c;
  }, [lineInfo]);

  const syncScroll = (event: UIEvent<HTMLTextAreaElement>) => {
    const { scrollTop, scrollLeft } = event.currentTarget;
    if (highlightRef.current) { highlightRef.current.scrollTop = scrollTop; highlightRef.current.scrollLeft = scrollLeft; }
    if (gutterRef.current) gutterRef.current.scrollTop = scrollTop;
    if (cursorsRef.current) { cursorsRef.current.scrollTop = scrollTop; cursorsRef.current.scrollLeft = scrollLeft; }
  };

  const insert = (suggestion: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    const cursor = editor.selectionStart;
    const start = cursor - token.length;
    const next = value.slice(0, start) + suggestion + value.slice(cursor);
    onChange(next);
    setActive(0);
    requestAnimationFrame(() => {
      editor.focus();
      editor.setSelectionRange(start + suggestion.length, start + suggestion.length);
    });
  };

  // Inserta texto conservando Ctrl+Z (deshacer) del navegador.
  const typeText = (editor: HTMLTextAreaElement, start: number, end: number, text: string, caret: number) => {
    editor.focus();
    editor.setSelectionRange(start, end);
    let ok = false;
    try { ok = document.execCommand("insertText", false, text); } catch { ok = false; }
    if (!ok || editor.value === value) {
      const next = value.slice(0, start) + text + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => editor.setSelectionRange(caret, caret));
      return;
    }
    editor.setSelectionRange(caret, caret);
  };

  const markers = toggleMarkers(extension);
  const commentToken = "line" in markers ? markers.line : null;

  const fastKeys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (readOnly) return false;
    const editor = event.currentTarget;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const before = value.slice(0, start);
    const after = value.slice(end);
    const lineStart = before.lastIndexOf("\n") + 1;
    const lineEndRel = value.indexOf("\n", end);
    const lineEnd = lineEndRel === -1 ? value.length : lineEndRel;
    const indent = before.slice(lineStart).match(/^[\t ]*/)?.[0] ?? "";
    const mod = event.ctrlKey || event.metaKey;

    // Ctrl/Cmd + D: duplicar línea.
    if (mod && event.key.toLowerCase() === "d") {
      const line = value.slice(lineStart, lineEnd);
      typeText(editor, lineEnd, lineEnd, "\n" + line, end + line.length + 1);
      return true;
    }
    // Ctrl/Cmd + /: comentar o descomentar las líneas.
    if (mod && event.key === "/") {
      const blockEnd = value.indexOf("\n", end - (end > start && value[end - 1] === "\n" ? 1 : 0));
      const to = blockEnd === -1 ? value.length : blockEnd;
      const block = value.slice(lineStart, to);
      const rows = block.split("\n");
      let out: string;
      if (commentToken) {
        const t = commentToken.trim();
        const allCommented = rows.every((row) => !row.trim() || row.trim().startsWith(t));
        out = rows.map((row) => !row.trim() ? row : allCommented ? row.replace(new RegExp("^(\\s*)" + t.replace(/[.*+?^${}()|[\]\\/#-]/g, "\\$&") + " ?"), "$1") : row.replace(/^(\s*)/, "$1" + commentToken)).join("\n");
      } else {
        const [o, c] = "open" in markers ? [markers.open, markers.close] : ["/* ", " */"];
        const trimmed = block.trim();
        out = trimmed.startsWith(o.trim()) && trimmed.endsWith(c.trim())
          ? block.replace(o.trim() + " ", "").replace(o.trim(), "").replace(" " + c.trim(), "").replace(c.trim(), "")
          : block.replace(/^(\s*)/, "$1" + o) + c;
      }
      typeText(editor, lineStart, to, out, lineStart + out.length);
      return true;
    }
    // Tab: abreviatura estilo Emmet o sangría; Shift+Tab quita sangría.
    if (event.key === "Tab") {
      if (event.shiftKey) {
        const line = value.slice(lineStart, lineEnd);
        const removed = line.match(/^( {1,2}|\t)/)?.[0].length ?? 0;
        if (removed) typeText(editor, lineStart, lineStart + removed, "", Math.max(lineStart, start - removed));
        return true;
      }
      if (start === end && MARKUP_EXT.includes(extension)) {
        const abbr = before.slice(lineStart).match(/[a-z][\w.#>*-]*$/i)?.[0];
        const expanded = abbr ? expandAbbreviation(abbr, extension === "jsx" || extension === "tsx") : null;
        if (abbr && expanded) {
          const text = expanded.split("\n").map((row, i) => (i ? indent + row : row)).join("\n");
          const marker = text.indexOf("\u0000");
          const clean = text.replace(/\u0000/g, "");
          typeText(editor, start - abbr.length, end, clean, start - abbr.length + (marker === -1 ? clean.length : marker));
          return true;
        }
      }
      typeText(editor, start, end, "  ", start + 2);
      return true;
    }
    // Enter: mantiene la sangría y abre bloque entre llaves o etiquetas.
    if (event.key === "Enter" && !event.shiftKey && !mod) {
      const prev = before.slice(-1);
      const next = after.slice(0, 1);
      const opensBlock = /[{[(]$/.test(before.trimEnd()) || (extension === "py" && /:\s*$/.test(before));
      const betweenTags = /<([a-z][\w-]*)[^>]*>$/i.test(before) && after.startsWith("</");
      if ((PAIRS[prev] === next && "([{".includes(prev)) || betweenTags) {
        const text = "\n" + indent + "  \n" + indent;
        typeText(editor, start, end, text, start + indent.length + 3);
        return true;
      }
      const text = "\n" + indent + (opensBlock ? "  " : "");
      typeText(editor, start, end, text, start + text.length);
      return true;
    }
    // Cierre automático de paréntesis, corchetes, llaves y comillas.
    if (event.key.length === 1 && !mod && !event.altKey) {
      const ch = event.key;
      const next = after.slice(0, 1);
      if ((ch === ")" || ch === "]" || ch === "}" || ch === '"' || ch === "'" || ch === "`") && next === ch && start === end) {
        editor.setSelectionRange(start + 1, start + 1);
        return true;
      }
      if (PAIRS[ch]) {
        const isQuote = ch === '"' || ch === "'" || ch === "`";
        const prev = before.slice(-1);
        if (isQuote && (/[\w\\]/.test(prev) || (extension === "html" && ch === "`"))) return false;
        if (start !== end) {
          const selected = value.slice(start, end);
          typeText(editor, start, end, ch + selected + PAIRS[ch], end + 2);
          return true;
        }
        if (!next || /[\s)\]};,>]/.test(next)) {
          typeText(editor, start, end, ch + PAIRS[ch], start + 1);
          return true;
        }
      }
      // Cierre automático de etiquetas HTML al escribir ">".
      if (ch === ">" && MARKUP_EXT.includes(extension) && start === end) {
        const open = before.match(/<([a-zA-Z][\w.-]*)(?:\s[^<>]*)?$/);
        const tagName = open?.[1];
        if (tagName && !before.endsWith("/") && !VOID_TAGS.has(tagName.toLowerCase()) && !after.startsWith("</" + tagName)) {
          const text = "></" + tagName + ">";
          typeText(editor, start, end, text, start + 1);
          return true;
        }
      }
    }
    if (event.key === "Backspace" && start === end && start > 0) {
      const prev = before.slice(-1);
      if (PAIRS[prev] && after.slice(0, 1) === PAIRS[prev]) {
        typeText(editor, start - 1, start + 1, "", start - 1);
        return true;
      }
    }
    return false;
  };

  const textMetrics = "font-mono text-sm leading-6 whitespace-pre p-3 sm:p-4";

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      <div ref={wrapperRef} className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-card">
        <div ref={gutterRef} aria-hidden="true" className="w-12 shrink-0 select-none overflow-hidden border-r border-border/60 bg-muted/30 py-3 font-mono text-xs leading-6 text-muted-foreground sm:py-4">
          {lineInfo.map((info, i) => {
            const ranges = commentRanges[i] ?? [];
            const tag = ranges[0]?.tag;
            const whole = isWholeComment(lines[i] ?? "", ranges);
            return (
              <div key={i} title={info.message ?? (tag ? TAG_STYLE[tag].label : undefined)} className={`flex h-6 items-center justify-end gap-1 pr-2 ${KIND_STYLES[info.kind].bg}`}>
                {info.kind === "warning" && <WarningIcon className="h-3.5 w-3.5 shrink-0 text-orange-500" />}
                {info.kind === "error" && <ErrorIcon className="h-3.5 w-3.5 shrink-0 text-red-500" />}
                {info.kind === "changed" && <span className="font-bold text-green-600 dark:text-green-400">+</span>}
                {tag && info.kind === "normal" && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${TAG_STYLE[tag].dot} ${whole ? "" : "opacity-60"}`} />}
                <span className={info.kind === "normal" ? "" : KIND_STYLES[info.kind].text}>{i + 1}</span>
              </div>
            );
          })}
        </div>
        <div className="relative min-h-0 min-w-0 flex-1">
          <pre ref={highlightRef} aria-hidden="true" className={`pointer-events-none absolute inset-0 m-0 overflow-hidden ${textMetrics}`} style={{ tabSize: 2 }}>
            {lineInfo.map((info, i) => (
              <div key={i} title={info.message} className={`-mx-3 h-6 px-3 sm:-mx-4 sm:px-4 ${KIND_STYLES[info.kind].bg} ${KIND_STYLES[info.kind].text}`}>
                {renderLineTokens(lines[i] ?? "", i, commentRanges[i] ?? [])}
              </div>
            ))}
            <div className="h-6" />
          </pre>
          {!!remoteCursors?.length && (
            <div ref={cursorsRef} aria-hidden="true" className={`pointer-events-none absolute inset-0 z-10 m-0 overflow-hidden ${textMetrics}`}>
              <div className="relative" style={{ height: `${(lines.length + 1) * 1.5}rem`, width: "max-content", minWidth: "100%" }}>
                {remoteCursors.map((c) => (
                  <span key={c.key} className="depof-live-cursor absolute" style={{ top: `${c.line * 1.5}rem`, left: `${c.col}ch`, ["--c" as string]: c.color }}>
                    <span className="depof-live-caret" />
                    <span className="depof-live-name">{c.name}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
          <textarea ref={editorRef} aria-label="Editor" value={value} readOnly={readOnly} wrap="off"
            onSelect={reportCursor} onKeyUp={reportCursor} onClick={reportCursor}
            onScroll={syncScroll}
            onChange={(event) => {
              onChange(event.target.value);
              setActive(0);
              const wrapper = wrapperRef.current;
              if (wrapper && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                wrapper.animate(
                  [
                    { backgroundColor: "color-mix(in srgb, var(--primary) 7%, var(--card))" },
                    { backgroundColor: "var(--card)" },
                  ],
                  { duration: 140, easing: "ease-out" },
                );
              }
            }}
            onKeyDown={(event) => {
              if (suggestions.length && ["ArrowDown", "ArrowUp", "Tab", "Escape"].includes(event.key)) {
                if (event.key === "ArrowDown") { event.preventDefault(); setActive((current) => (current + 1) % suggestions.length); }
                else if (event.key === "ArrowUp") { event.preventDefault(); setActive((current) => (current - 1 + suggestions.length) % suggestions.length); }
                else if (event.key === "Tab" && !event.shiftKey) {
                  // Si lo escrito es una abreviatura (div.card), Tab la expande; si no, completa la sugerencia.
                  const abbr = token && MARKUP_EXT.includes(extension) && /[.#>*]/.test(token) ? expandAbbreviation(token, extension === "jsx" || extension === "tsx") : null;
                  if (!abbr) { event.preventDefault(); insert(suggestions[active] ?? suggestions[0] ?? ""); return; }
                } else if (event.key === "Escape") { setActive(0); return; }
                if (event.key !== "Tab") return;
              }
              if (fastKeys(event)) event.preventDefault();
            }}
            spellCheck={false}
            style={{ tabSize: 2, color: "transparent", caretColor: "var(--primary)" }}
            className={`depof-editor-caret absolute inset-0 h-full w-full resize-none overflow-auto bg-transparent outline-hidden selection:bg-primary/25 ${textMetrics}`} />
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 bg-muted/30 px-3 py-1.5 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />Normal</span>
        <span className="relative">
          <button type="button" onClick={() => setLegendOpen((open) => !open)} aria-expanded={legendOpen} className="flex items-center gap-1.5 rounded px-1 hover:bg-muted hover:text-foreground" title="Colores de los comentarios">
            <span className="flex -space-x-0.5">{COMMENT_TAGS.slice(0, 4).map((t) => <span key={t.tag} className={`h-2.5 w-2.5 rounded-full ring-1 ring-card ${t.dot}`} />)}</span>Comentarios
          </button>
          {legendOpen && (
            <span className="depof-pop-up absolute bottom-6 left-0 z-30 grid w-60 gap-1 rounded-lg border bg-popover p-2 text-popover-foreground shadow-xl">
              <b className="px-1 text-xs">Comentarios de colores</b>
              {COMMENT_TAGS.map((t) => (
                <span key={t.tag} className="flex items-center justify-between gap-2 rounded px-1 py-0.5 text-[11px] hover:bg-muted">
                  <span className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${t.dot}`} />{t.label}</span>
                  <code className={`font-mono ${t.text}`}>{t.example}</code>
                </span>
              ))}
              <span className="px-1 text-[10px] text-muted-foreground">Ctrl + / comenta o descomenta las líneas.</span>
            </span>
          )}
        </span>
        <span className="flex items-center gap-1.5 text-orange-600 dark:text-orange-400"><WarningIcon className="h-3.5 w-3.5" />Puede fallar · {counts.warning}</span>
        <span className="flex items-center gap-1.5 text-red-600 dark:text-red-400"><ErrorIcon className="h-3.5 w-3.5" />Falla · {counts.error}</span>
        <span className="flex items-center gap-1.5 text-green-700 dark:text-green-400"><span className="font-bold">+</span>Cambiado · {counts.changed}</span>
      </div>
      {suggestions.length > 0 && (
        <div className="absolute bottom-10 left-14 z-20 max-h-52 w-[min(300px,calc(100%-72px))] overflow-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-xl" role="listbox" aria-label="Sugerencias de código">
          {suggestions.map((suggestion, index) => (
            <button key={suggestion} type="button" role="option" aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insert(suggestion)}
              className={`block w-full rounded px-2 py-1.5 text-left font-mono text-xs ${index === active ? "bg-accent text-accent-foreground" : "hover:bg-muted"}`}>
              {suggestion}
            </button>
          ))}
          <p className="px-2 py-1 text-[10px] text-muted-foreground">Tab para completar · ↑ ↓ para elegir · Esc para cerrar</p>
        </div>
      )}
    </div>
  );
}
