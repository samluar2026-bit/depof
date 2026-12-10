import { useMemo, useRef, useState } from "react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  readOnly: boolean;
  path: string;
  files: string[];
};

const JS_WORDS = ["const", "let", "var", "function", "return", "if", "else", "for", "while", "async", "await", "try", "catch", "import", "export", "default", "class", "new", "this", "true", "false", "null", "undefined", "console.log", "document", "window"];
const TS_WORDS = ["type", "interface", "string", "number", "boolean", "unknown", "never", "Promise", "Record", "Array"];
const REACT_WORDS = ["useState", "useEffect", "useMemo", "useCallback", "useRef", "useContext", "Fragment", "React"];
const HTML_WORDS = ["div", "main", "section", "header", "footer", "nav", "button", "input", "form", "label", "h1", "h2", "p", "span", "a", "img", "ul", "li", "script", "style"];
const CSS_WORDS = ["display", "flex", "grid", "position", "margin", "padding", "color", "background", "width", "height", "gap", "align-items", "justify-content", "border", "border-radius", "font-size", "font-weight", "transform", "transition"];

export function SmartCodeEditor({ value, onChange, readOnly, path, files }: Props) {
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [active, setActive] = useState(0);
  const extension = path.split(".").pop()?.toLowerCase() ?? "";
  const tokenMatch = value.slice(0, editorRef.current?.selectionStart ?? value.length).match(/[A-Za-z_$][\w$.-]*$/);
  const token = tokenMatch?.[0] ?? "";
  const suggestions = useMemo(() => {
    if (!token || readOnly) return [];
    const base = extension === "html" ? HTML_WORDS : extension === "css" ? CSS_WORDS : [...JS_WORDS, ...(extension === "ts" || extension === "tsx" ? TS_WORDS : []), ...(extension === "jsx" || extension === "tsx" ? REACT_WORDS : [])];
    const projectNames = files.map((file) => file.split("/").pop() ?? file);
    return [...new Set([...base, ...projectNames])].filter((item) => item.toLowerCase().startsWith(token.toLowerCase()) && item !== token).slice(0, 7);
  }, [extension, files, readOnly, token]);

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

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      {suggestions.length > 0 && (
        <div className="absolute bottom-3 left-3 z-20 max-h-52 w-[min(300px,calc(100%-24px))] overflow-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-xl" role="listbox" aria-label="Sugerencias de código">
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
      <textarea ref={editorRef} aria-label="Editor" value={value} readOnly={readOnly}
        onChange={(event) => {
          onChange(event.target.value);
          setActive(0);
          if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            event.currentTarget.animate(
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
          else if (event.key === "Tab") { event.preventDefault(); insert(suggestions[active] ?? suggestions[0]); }
          else if (event.key === "Escape") setActive(0);
        }}
        spellCheck={false}
        className="min-h-0 min-w-0 flex-1 resize-none bg-card p-2 font-mono text-sm outline-hidden sm:p-4" />
    </div>
  );
}
