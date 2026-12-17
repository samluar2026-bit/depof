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

// Convert Lucide named imports into bindings supplied by the preview runtime,
// then strip the remaining module imports so the existing shared React scope is preserved.
function toScript(code: string) {
  return code
    .replace(/import\\s*\\{([\\s\\S]*?)\\}\\s*from\\s*(['"])lucide-react\\2\\s*;?/g, (_match, names: string) => {
      const bindings = names.split(",").map((name) => name.trim()).filter(Boolean).map((name) => {
        const parts = name.split(/\\s+as\\s+/);
        return parts.length === 2 ? `${parts[0]}: ${parts[1]}` : parts[0];
      });
      return bindings.length ? `const { ${bindings.join(", ")} } = LucideReact;` : "";
    })
    .replace(/^\\s*import\\s[^;]*?from\\s*['"][^'"]+['"];?\\s*$/gm, "")
    .replace(/^\\s*import\\s*['"][^'"]+['"];?\\s*$/gm, "")
    .replace(/^\\s*export\\s+default\\s+function/gm, "function")
    .replace(/^\\s*export\\s+default\\s+([A-Za-z_$][\\w$]*);?\\s*$/gm, "")
    .replace(/^\\s*export\\s+(?=(const|let|var|function|class|type|interface)\\b)/gm, "");
}

function reactBundle(files: PreviewFile[]) {
  const react = files.filter((f) => isReact(f.path));
  const main = react.find((f) => /(^|\\/)(main|index)\\.(jsx|tsx)$/.test(f.path));
  const ordered = [...react.filter((f) => f !== main), ...(main ? [main] : [])];
  // A copied React file can appear at multiple paths (for example App.jsx and src/App.jsx).
  // Keep the first copy so its declarations are not evaluated twice in the shared scope.
  const seenContents = new Set<string>();
  const unique = ordered.filter((f) => {
    if (seenContents.has(f.content)) return false;
    seenContents.add(f.content);
    return true;
  });
  const code = unique.map((f) => `// ${f.path}\\n${toScript(f.content)}`).join("\\n");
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
<script type="importmap">{"imports":{"react":"https://esm.sh/react@18.3.1"}}</script>
<script>
window.addEventListener("error",e=>{document.body.insertAdjacentHTML("beforeend","<pre style='color:#c00;padding:8px'>"+String(e.message).replace(/</g,"&lt;")+"</pre>")});
const { useState, useEffect, useRef, useMemo, useCallback, useReducer, useContext, createContext, Fragment } = React;
Babel.registerPreset("depof-preset", {
  presets: [
    [Babel.availablePresets["typescript"]],
    [Babel.availablePresets["react"], { runtime: "classic" }]
  ]
});
</script>
<script type="module">
try {
  const LucideReact = await import("https://esm.sh/lucide-react@0.575.0?external=react");
  const source = ${JSON.stringify(code + mount)};
  const compiled = Babel.transform(source, { filename: "app.tsx", presets: ["depof-preset"] }).code;
  new Function("React", "ReactDOM", "LucideReact", compiled)(React, ReactDOM, LucideReact);
} catch (error) {
  const pre = document.createElement("pre");
  pre.style.cssText = "color:#c00;padding:8px;white-space:pre-wrap";
  pre.textContent = error?.stack || String(error);
  document.body.appendChild(pre);
}
</script>`;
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


function componentPreview(kind: "vue" | "svelte", source: string, css: string, shim: string) {
  const importMap = kind === "vue"
    ? { imports: { vue: "https://esm.sh/vue@3.5.13" } }
    : { imports: { svelte: "https://esm.sh/svelte@5.0.0", "svelte/": "https://esm.sh/svelte@5.0.0/" } };
  const compilerUrl = kind === "vue"
    ? "https://esm.sh/@vue/compiler-sfc@3.5.13?bundle"
    : "https://esm.sh/svelte@5.0.0/compiler?bundle";
  const script = [
    "const root = document.getElementById('root');",
    "const showError = (error) => { const pre = document.createElement('pre'); pre.style.cssText = 'color:#dc2626;padding:12px;white-space:pre-wrap'; pre.textContent = error?.stack || String(error); root.replaceChildren(pre); };",
    "try {",
    "  const source = __SOURCE__;",
    "  const compiler = await import(" + JSON.stringify(compilerUrl) + ");",
    kind === "vue"
      ? "  let parsed = compiler.parse(source, { filename: 'App.vue' }); if (parsed.errors?.length) throw parsed.errors[0]; if (!parsed.descriptor.script && !parsed.descriptor.scriptSetup) parsed = compiler.parse('<script>export default {}</script>\\n' + source, { filename: 'App.vue' }); const compiled = compiler.compileScript(parsed.descriptor, { id: 'depof-preview-vue', inlineTemplate: true }); const url = URL.createObjectURL(new Blob([compiled.content], { type: 'text/javascript' })); const component = await import(url); const vue = await import('vue'); vue.createApp(component.default).mount(root);"
      : "  const compiled = compiler.compile(source, { filename: 'App.svelte', generate: 'client' }); const url = URL.createObjectURL(new Blob([compiled.js.code], { type: 'text/javascript' })); const component = await import(url); const runtime = await import('svelte'); runtime.mount(component.default, { target: root });",
    "} catch (error) { showError(error); }"
  ].join("\n").replace("__SOURCE__", JSON.stringify(source));
  return shim + '<style>' + css + '</style><div id="root"></div><script type="importmap">' +
    JSON.stringify(importMap) + '</script><script type="module">' + escScript(script) + '</script>';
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
  const vueFile = files.find((file) => file.path.endsWith(".vue"));
  const svelteFile = files.find((file) => file.path.endsWith(".svelte"));
  if (current?.path.endsWith(".vue")) return componentPreview("vue", current.content, css, shim);
  if (current?.path.endsWith(".svelte")) return componentPreview("svelte", current.content, css, shim);
  if (vueFile) return componentPreview("vue", vueFile.content, css, shim);
  if (svelteFile) return componentPreview("svelte", svelteFile.content, css, shim);
  if (html !== undefined) {
    const body = hasReact && !/id=["']root["']/.test(html) ? html + '<div id="root"></div>' : html;
    return `${shim}<style>${css}</style>${body}<script>${escScript(js)}</script>${react}`;
  }
  if (hasReact) return `${shim}<style>${css}</style><div id="root"></div>${react}`;
  const py = files.find((f) => f.path.endsWith(".py"));
  if (py) return pythonPage(py.content);
  return `<pre style="font-family:monospace;padding:16px">${escHtml(current?.content ?? "") || "Crea un index.html, App.tsx o main.py para ver tu web."}</pre>`;
}
