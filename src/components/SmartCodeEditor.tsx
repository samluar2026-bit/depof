import { useMemo, useRef, useState, type UIEvent } from "react";

type Props = {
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
  const noComment = ext === "py" ? clean.replace(/#.*$/, "") : JS_EXT.includes(ext) ? clean.replace(/\/\/.*$/, "") : clean;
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
  const isHtml = ext === "html" || ext === "htm";
  const isCss = ext === "css";
  const setError = (i: number, message: string) => result.set(i, { kind: "error", message });
  const setWarning = (i: number, message: string) => { if (result.get(i)?.kind !== "error") result.set(i, { kind: "warning", message }); };

  if (ext === "json" && code.trim()) {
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

  lines.forEach((line, i) => {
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

    if (/\b(TODO|FIXME|HACK)\b/.test(trimmed)) setWarning(i, "Tarea pendiente en el código");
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

function ErrorIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="2" />
      <path d="m9 9 6 6M15 9l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function SmartCodeEditor({ value, onChange, readOnly, path, files }: Props) {
  const editorRef = useRef<HTMLTextAreaElement>(null);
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
    const base = extension === "html" ? HTML_WORDS : extension === "css" ? CSS_WORDS : [...JS_WORDS, ...(extension === "ts" || extension === "tsx" ? TS_WORDS : []), ...(extension === "jsx" || extension === "tsx" ? REACT_WORDS : [])];
    const projectNames = files.map((file) => file.split("/").pop() ?? file);
    return [...new Set([...base, ...projectNames])].filter((item) => item.toLowerCase().startsWith(token.toLowerCase()) && item !== token).slice(0, 7);
  }, [extension, files, readOnly, token]);

  const lines = useMemo(() => value.split("\n"), [value]);
  const issues = useMemo(() => analyze(value, extension), [value, extension]);
  const changed = useMemo(() => changedLines(baseline ?? value, value), [baseline, value]);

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

  const textMetrics = "font-mono text-sm leading-6 whitespace-pre p-3 sm:p-4";

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      <div ref={wrapperRef} className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-card">
        <div ref={gutterRef} aria-hidden="true" className="w-12 shrink-0 select-none overflow-hidden border-r border-border/60 bg-muted/30 py-3 font-mono text-xs leading-6 text-muted-foreground sm:py-4">
          {lineInfo.map((info, i) => (
            <div key={i} title={info.message} className={`flex h-6 items-center justify-end gap-1 pr-2 ${KIND_STYLES[info.kind].bg}`}>
              {info.kind === "warning" && <WarningIcon className="h-3.5 w-3.5 shrink-0 text-orange-500" />}
              {info.kind === "error" && <ErrorIcon className="h-3.5 w-3.5 shrink-0 text-red-500" />}
              {info.kind === "changed" && <span className="font-bold text-green-600 dark:text-green-400">+</span>}
              <span className={info.kind === "normal" ? "" : KIND_STYLES[info.kind].text}>{i + 1}</span>
            </div>
          ))}
        </div>
        <div className="relative min-h-0 min-w-0 flex-1">
          <pre ref={highlightRef} aria-hidden="true" className={`pointer-events-none absolute inset-0 m-0 overflow-hidden ${textMetrics}`} style={{ tabSize: 2 }}>
            {lineInfo.map((info, i) => (
              <div key={i} title={info.message} className={`-mx-3 h-6 px-3 sm:-mx-4 sm:px-4 ${KIND_STYLES[info.kind].bg} ${KIND_STYLES[info.kind].text}`}>
                {lines[i] || " "}
              </div>
            ))}
            <div className="h-6" />
          </pre>
          <textarea ref={editorRef} aria-label="Editor" value={value} readOnly={readOnly} wrap="off"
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
              if (!suggestions.length) return;
              if (event.key === "ArrowDown") { event.preventDefault(); setActive((current) => (current + 1) % suggestions.length); }
              else if (event.key === "ArrowUp") { event.preventDefault(); setActive((current) => (current - 1 + suggestions.length) % suggestions.length); }
              else if (event.key === "Tab") { event.preventDefault(); insert(suggestions[active] ?? suggestions[0] ?? ""); }
              else if (event.key === "Escape") setActive(0);
            }}
            spellCheck={false}
            style={{ tabSize: 2, color: "transparent", caretColor: "var(--foreground)" }}
            className={`absolute inset-0 h-full w-full resize-none overflow-auto bg-transparent outline-hidden selection:bg-primary/25 ${textMetrics}`} />
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 bg-muted/30 px-3 py-1.5 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />Normal</span>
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
