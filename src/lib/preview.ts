import { dbRuntimeScript } from "./depofDb";

export type PreviewFile = { path: string; content: string };
export type PreviewOptions = { spaceId?: string };

const PREVIEW_STORAGE_SHIM = `<script>
(() => {
  const createMemoryStorage = () => {
    const values = new Map();
    return {
      get length() { return values.size; },
      key(index) { return Array.from(values.keys())[index] ?? null; },
      getItem(key) {
        const normalizedKey = String(key);
        return values.has(normalizedKey) ? values.get(normalizedKey) : null;
      },
      setItem(key, value) { values.set(String(key), String(value)); },
      removeItem(key) { values.delete(String(key)); },
      clear() { values.clear(); },
    };
  };

  try {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: createMemoryStorage(),
    });
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      value: createMemoryStorage(),
    });
  } catch (error) {
    console.error("Depof preview storage could not be initialized", error);
  }
})();
</script>`;

const escScript = (s: string) => s.replace(/<\/script/gi, "<\\/script");
const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const isReact = (p: string) => /\.(jsx|tsx)$/.test(p);

// Strip ES module syntax so all React files share one global scope in the browser.
function toScript(code: string) {
  return code
    .replace(/^\s*import\s[^;]*?from\s*['"][^'"]+['"];?\s*$/gm, "")
    .replace(/^\s*import\s*['"][^'"]+['"];?\s*$/gm, "")
    .replace(/^\s*export\s+default\s+function/gm, "function")
    .replace(/^\s*export\s+default\s+([A-Za-z_$][\w$]*);?\s*$/gm, "")
    .replace(/^\s*export\s+(?=(const|let|var|function|class|type|interface)\b)/gm, "");
}

function reactBundle(files: PreviewFile[]) {
  const react = files.filter((f) => isReact(f.path));
  const main = react.find((f) => /(^|\/)(main|index)\.(jsx|tsx)$/.test(f.path));
  const ordered = [...react.filter((f) => f !== main), ...(main ? [main] : [])];
  // A copied React file can appear at multiple paths (for example App.jsx and src/App.jsx).
  // Keep the first copy so its declarations are not evaluated twice in the shared scope.
  const seenContents = new Set<string>();
  const unique = ordered.filter((f) => {
    if (seenContents.has(f.content)) return false;
    seenContents.add(f.content);
    return true;
  });
  const code = unique.map((f) => `// ${f.path}\n${toScript(f.content)}`).join("\n");
  const mount = `
;(() => {
  const el = document.getElementById("root");
  if (!el || el.childNodes.length) return;
  const C = typeof App !== "undefined" ? App : (typeof Home !== "undefined" ? Home : null);
  if (C) ReactDOM.createRoot(el).render(React.createElement(C));
})();`;
  return `<script src="https://unpkg.com/react@18/umd/react.development.js"></script>
<script src="https://unpkg.com/react-dom@18/umd/react-dom.development.js"></script>
<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
<script>
window.addEventListener("error",e=>{document.body.insertAdjacentHTML("beforeend","<pre style='color:#c00;padding:8px'>"+String(e.message).replace(/</g,"&lt;")+"</pre>")});
const { useState, useEffect, useRef, useMemo, useCallback, useReducer, useContext, createContext, Fragment } = React;
// Configure classic JSX in Babel itself; file-level @jsxRuntime pragmas conflict with this preset.
Babel.registerPreset("depof-preset", {
  presets: [
    [Babel.availablePresets["typescript"]],
    [Babel.availablePresets["react"], { runtime: "classic" }]
  ]
});
</script>
<script type="text/babel" data-presets="depof-preset" data-filename="app.tsx">${escScript(code + mount)}</script>`;
}

function pythonPage(code: string) {
  return `${PREVIEW_STORAGE_SHIM}<style>body{margin:0;background:#0d1117;color:#e6edf3;font:14px monospace}#out{white-space:pre-wrap;padding:16px}.err{color:#ff7b72}</style>
<div id="out">⏳ Cargando Python…</div>
<script src="https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js"></script>
<script>
(async()=>{const out=document.getElementById("out");
try{const py=await loadPyodide();out.textContent="";
const w=(t,c)=>{const s=document.createElement("span");if(c)s.className=c;s.textContent=t+"\\n";out.appendChild(s)};
py.setStdout({batched:t=>w(t)});py.setStderr({batched:t=>w(t,"err")});
py.globals.set("input",(m)=>window.prompt(m??"")??"");
await py.runPythonAsync(${JSON.stringify(code)});
if(!out.textContent)w("✅ Ejecutado sin salida.");
}catch(e){const s=document.createElement("span");s.className="err";s.textContent=String(e);out.appendChild(s)}})();
</script>`;
}

export function buildPreview(files: PreviewFile[], current: PreviewFile | undefined, options: PreviewOptions = {}) {
  // Con spaceId, las webs del espacio tienen window.depof.db (base de datos real).
  const shim = PREVIEW_STORAGE_SHIM + (options.spaceId ? dbRuntimeScript(options.spaceId) : "");
  const get = (p: string) => files.find((f) => f.path === p)?.content;
  if (current?.path.endsWith(".py")) return pythonPage(current.content);
  const html = get("index.html") ?? (current?.path.endsWith(".html") ? current.content : undefined);
  const css = files.filter((f) => f.path.endsWith(".css")).map((f) => f.content).join("\n");
  const js = files.filter((f) => f.path.endsWith(".js")).map((f) => f.content).join("\n");
  const hasReact = files.some((f) => isReact(f.path));
  const react = hasReact ? reactBundle(files) : "";
  if (html !== undefined) {
    const body = hasReact && !/id=["']root["']/.test(html) ? html + '<div id="root"></div>' : html;
    return `${shim}<style>${css}</style>${body}<script>${escScript(js)}</script>${react}`;
  }
  if (hasReact) return `${shim}<style>${css}</style><div id="root"></div>${react}`;
  const py = files.find((f) => f.path.endsWith(".py"));
  if (py) return pythonPage(py.content);
  return `<pre style="font-family:monospace;padding:16px">${escHtml(current?.content ?? "") || "Crea un index.html, App.tsx o main.py para ver tu web."}</pre>`;
}
