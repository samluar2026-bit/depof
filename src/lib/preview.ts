import { dbRuntimeScript } from "./depofDb";
import { mysqlRuntimeScript } from "./depofMysql";
import { stripeRuntimeScript } from "./depofStripe";
import { insertAfterTag, insertBeforeLastTag } from "./htmlTags";
import { isModuleFile, kitHead, kitModules, kitStart, usesKit } from "./appKit";
import { GAME_VERSIONS, RAPIER_SHIM_JS, bareImportMap, dataPage, extraLibraryTags, isDataFile, markdownPage, rubyPage, stylePreprocessorScript, usesTailwind4 } from "./previewExtras";

export type PreviewFile = { path: string; content: string };
import { buildDefPreview } from "@/lib/defFormat";
import { buildDepofPreview } from "@/lib/depofPack";
import { aiSdkRuntimeScript } from "./depofAiSdk";
import { chatdepofAiRuntimeScript } from "./depofModels";
import { generateDepofaiRuntimeScript } from "./generateDepofai";
import { serverOnlyPaths } from "./depofServerApi";
import { solidPreview, usesSolid } from "./previewSolid";
import { LANGUAGE_FILE, languagePage } from "./previewLanguages";
import { MORE_FILE, morePage, templateIndex } from "./previewMore";
import nodeRuntime from "./previewNode.runtime.js?raw";
import { envFileOrder, isEnvFile, isNodeScript, isPlainTextFile, requirePrelude } from "./previewNode";
export type PreviewOptions = { spaceId?: string; vueVersion?: "3.5.48" | "3.6.0-rc.21" };

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "gif", "avif", "svg"]);

export function isImagePreviewFile(file: { path: string; content?: string; is_folder?: boolean } | undefined) {
  if (!file || file.is_folder) return false;
  const extension = file.path.split(".").pop()?.toLowerCase() ?? "";
  return IMAGE_EXTENSIONS.has(extension) || /^data:image\/(?:png|jpeg|webp|gif|avif|svg\+xml);base64,/i.test(file.content ?? "");
}

export function getImagePreviewSource(file: { path: string; content?: string; is_folder?: boolean } | null | undefined) {
  if (!file || !isImagePreviewFile(file)) return "";
  const content = (file.content ?? "").replace(/^\uFEFF/, "").trim();
  if (content.startsWith("data:image/")) return content;
  if (/\.svg$/i.test(file.path) && /<svg[\s>]/i.test(content)) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(content)}`;
  }
  return "";
}

export function inlinePublicAssets(content: string, files: { path: string; content: string | null }[]) {
  let result = content;
  for (const file of files) {
    if (!file.path.startsWith("public/assets/")) continue;
    if (file.content === null) continue;
    const assetContent = file.content.startsWith("data:image/")
      ? file.content
      : /\.svg$/i.test(file.path) && /<svg[\s>]/i.test(file.content)
        ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(file.content)}`
        : null;
    if (!assetContent) continue;
    const assetPath = file.path.slice("public".length);
    const plainPath = assetPath.replace(/^\//, "");
    const variants = [`/public/${plainPath}`, `public/${plainPath}`, `./${plainPath}`, plainPath, assetPath]
      .sort((a, b) => b.length - a.length);
    for (const variant of variants) result = result.split(variant).join(assetContent);
  }
  return result;
}

// Almacenamiento de las webs: en la página real usa el localStorage real con un prefijo por espacio
// (persistente y sin pisar las claves de depof); en el iframe sandbox de la vista previa, memoria.
function previewStorageShim(spaceId?: string) {
  const prefix = JSON.stringify(spaceId ? `depof-site:${spaceId}:` : "").replace(/</g, "\\u003c");
  return `<script>
(() => {
  const prefix = ${prefix};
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
  const createPrefixedStorage = (real) => {
    const keys = () => {
      const out = [];
      for (let i = 0; i < real.length; i++) { const k = real.key(i); if (k && k.startsWith(prefix)) out.push(k.slice(prefix.length)); }
      return out;
    };
    return {
      get length() { return keys().length; },
      key(index) { return keys()[index] ?? null; },
      getItem(key) { return real.getItem(prefix + String(key)); },
      setItem(key, value) { real.setItem(prefix + String(key), String(value)); },
      removeItem(key) { real.removeItem(prefix + String(key)); },
      clear() { keys().forEach((k) => real.removeItem(prefix + k)); },
    };
  };
  let local = null, session = null;
  if (prefix) {
    try { local = createPrefixedStorage(window.localStorage); session = createPrefixedStorage(window.sessionStorage); local.length; }
    catch { local = null; session = null; }
  }
  try {
    Object.defineProperty(window, "localStorage", { configurable: true, value: local || createMemoryStorage() });
    Object.defineProperty(window, "sessionStorage", { configurable: true, value: session || createMemoryStorage() });
  } catch (error) {
    console.error("Depof preview storage could not be initialized", error);
  }
})();
// CORS automático de Depof: si una web pide datos (GET/HEAD) a otra web y el navegador lo bloquea por CORS,
// se reintenta una sola vez por el proxy gratis https://depof.lovable.app/cors. POST/PUT/DELETE no se repiten
// para no enviar dos veces el mismo pedido.
(() => {
  if (window.__depofCors || typeof window.fetch !== "function") return;
  window.__depofCors = true;
  const PROXY = "https://depof.lovable.app/cors?url=";
  const original = window.fetch.bind(window);
  const blockedHost = (h) => h === "localhost" || h.startsWith("127.") || h.startsWith("10.") || h.startsWith("192.168.") || h.endsWith(".local");
  window.fetch = async (input, init) => {
    try {
      return await original(input, init);
    } catch (error) {
      if (error && error.name === "AbortError") throw error;
      let target;
      try {
        const req = typeof Request !== "undefined" && input instanceof Request ? input : null;
        const url = new URL(req ? req.url : String(input), location.href);
        const method = String((init && init.method) || (req && req.method) || "GET").toUpperCase();
        const sameOrigin = location.origin !== "null" && url.origin === location.origin;
        if (!/^https?:$/.test(url.protocol) || sameOrigin || url.href.startsWith("https://depof.lovable.app/cors") || blockedHost(url.hostname) || (method !== "GET" && method !== "HEAD")) throw error;
        target = { url: PROXY + encodeURIComponent(url.href), options: { method, headers: new Headers((init && init.headers) || (req && req.headers) || undefined), signal: init && init.signal } };
      } catch {
        throw error;
      }
      return original(target.url, target.options);
    }
  };
})();
</script>`;
}
const PREVIEW_STORAGE_SHIM = previewStorageShim();

// Archivos del espacio para fetch("styles.md") / fetch("./datos.json") en la vista previa.
// La vista previa corre en un iframe srcdoc (sin servidor), así que un fetch relativo fallaría
// aunque el archivo exista. Solo se incluyen archivos de texto que otro archivo menciona por su nombre.
// Si el archivo NO existe, se responde 404 «Falta el archivo» (antes salía un fallo de red confuso).
const LOCAL_FETCH_MAX = 2_000_000;
export function localFilesRuntimeScript(files: PreviewFile[]) {
  const code = files.filter((f) => /\.(html?|jsx?|tsx?|mjs|vue|svelte|py|md)$/i.test(f.path)).map((f) => f.content).join("\n");
  if (!/\bfetch\s*\(|XMLHttpRequest|\.load\s*\(/.test(code)) return "";
  const map: Record<string, string> = {};
  let size = 0;
  for (const f of files) {
    const content = f.content ?? "";
    if (content.startsWith("data:") || !/\.(md|markdown|txt|json|csv|tsv|xml|svg|html?|css|js|mjs|yaml|yml|glsl|frag|vert|pgn|fen)$/i.test(f.path)) continue;
    const name = f.path.split("/").pop() ?? f.path;
    if (!code.includes(name)) continue;
    if (size + content.length > LOCAL_FETCH_MAX) break;
    size += content.length; map[f.path] = content;
  }
  const paths = files.map((f) => f.path);
  return `<script>(() => {
  if (window.__depofLocalFiles || typeof window.fetch !== "function") return;
  const FILES = ${JSON.stringify(map).replace(/<\/script/gi, "<\\/script")};
  const ALL = new Set(${JSON.stringify(paths).replace(/<\/script/gi, "<\\/script")});
  window.__depofLocalFiles = true;
  const clean = (u) => { const out = []; for (const part of String(u).split(/[?#]/)[0].split("/")) { if (!part || part === ".") continue; if (part === "..") out.pop(); else out.push(part); } return out.join("/"); };
  const isLocal = (u) => typeof u === "string" && !/^(?:[a-z][a-z0-9+.-]*:|\\/\\/)/i.test(u.trim()) && u.trim() !== "";
  const type = (p) => /\\.json$/i.test(p) ? "application/json" : /\\.svg$/i.test(p) ? "image/svg+xml" : /\\.html?$/i.test(p) ? "text/html" : /\\.css$/i.test(p) ? "text/css" : /\\.m?js$/i.test(p) ? "text/javascript" : "text/plain";
  const original = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input && input.url;
    if (!isLocal(raw)) return original(input, init);
    const p = clean(raw);
    const found = [p, "public/" + p].find((k) => k in FILES);
    if (found !== undefined) return Promise.resolve(new Response(FILES[found], { status: 200, headers: { "Content-Type": type(found) + "; charset=utf-8" } }));
    if (ALL.has(p) || ALL.has("public/" + p)) return original(input, init);
    try { window.dispatchEvent(new CustomEvent("depof:missing-file", { detail: { path: p, url: raw } })); } catch {}
    console.warn("Depof: falta el archivo «" + p + "» en el espacio. Tu código lo pide con fetch(\\"" + raw + "\\").");
    return Promise.resolve(new Response("Falta el archivo " + p, { status: 404, statusText: "Falta el archivo", headers: { "Content-Type": "text/plain; charset=utf-8", "X-Depof-Missing": p } }));
  };
})();</script>`;
}


const escScript = (s: string) => s.replace(/<\/script/gi, "<\\/script");
const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const isReact = (p: string) => /\.(jsx|tsx)$/.test(p);

// Convert Lucide named imports into bindings supplied by the preview runtime,
// then strip the remaining module imports so the existing shared React scope is preserved.
function toScript(code: string) {
  return code
    .replace(/import\s*\{([\s\S]*?)\}\s*from\s*(['"])lucide-react\2\s*;?/g, (_match, names: string) => {
      const bindings = names.split(",").map((name) => name.trim()).filter(Boolean).map((name) => {
        const parts = name.split(/\s+as\s+/);
        return parts.length === 2 ? `${parts[0]}: ${parts[1]}` : parts[0];
      });
      return bindings.length ? `const { ${bindings.join(", ")} } = LucideReact;` : "";
    })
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
<script src="https://unpkg.com/@babel/standalone@7.29.18/babel.min.js"></script>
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
// Versiones por defecto cuando el espacio no tiene package.json (probadas en la vista previa).
const UI_LIBRARY_DEFAULTS: Record<string, string> = {
  antd: "5",
  "@a2ui/react": "0.17.3",
  "@a2ui/web_core": "0.19.1",
  "@json-render/core": "0.24.0",
  "@json-render/react": "0.24.0",
  "@arrow-js/core": "1.0.6",
};
// zod que se usa con el Vercel AI SDK cuando el espacio no lo fija (en esm.sh, zod 4.x/v4 sale roto; 3.25 incluye zod/v4 completo).
const AI_ZOD_VERSION = "3.25.76";
// Ant Design Pro sin package.json: ProComponents 3 + antd 6 (probados juntos en la vista previa).
const ANT_PRO_DEFAULTS: Record<string, string> = { antd: "6", "@ant-design/pro-components": "3" };

// Estilos de paquetes npm (@import "@heroui/styles", "@mantine/core/styles.css"…) dentro del CSS del espacio:
// se descargan y se pegan en el <style type="text/tailwindcss"> para que Tailwind los procese.
const VITE_CONFIG_LOADER = "// vite.config.ts: se ejecuta de verdad con esbuild para leer alias, define y variables VITE_ de .env.\nconst viteEnv = { MODE: 'development', DEV: true, PROD: false, SSR: false, BASE_URL: '/' };\nfor (const txt of envTexts) { for (const line of String(txt).split(/\\r?\\n/)) { const m = line.match(/^\\s*(?:export\\s+)?([A-Za-z_]\\w*)\\s*=\\s*(.*?)\\s*$/); if (m && /^VITE_/.test(m[1])) viteEnv[m[1]] = m[2].replace(/^(['\"])(.*)\\1$/, '$2'); } }\nconst viteAliases = []; const viteDefine = {};\nconst viteConfigPath = ['vite.config.ts', 'vite.config.mts', 'vite.config.js', 'vite.config.mjs'].find((p) => Object.prototype.hasOwnProperty.call(files, p));\nconst loadViteConfig = async (esbuild) => {\n  if (!viteConfigPath) return;\n  try {\n    const stubs = {\n      path: \"const norm=(p)=>{const out=[];for(const part of String(p).split('/')){if(part==='..')out.pop();else if(part&&part!=='.')out.push(part);}return '/'+out.join('/');};export const resolve=(...a)=>{let r='';for(const s of a){const v=String(s);r=v.startsWith('/')?v:r+'/'+v;}return norm(r);};export const join=(...a)=>norm(a.join('/'));export const dirname=(p)=>norm(String(p).split('/').slice(0,-1).join('/'));export const basename=(p)=>String(p).split('/').pop();export const sep='/';export default {resolve,join,dirname,basename,sep};\",\n      url: \"export const fileURLToPath=(u)=>String(u&&u.href||u).replace(/^file:\\\\/\\\\//,'');export const pathToFileURL=(p)=>new URL('file://'+p);export const URL=globalThis.URL;export default {fileURLToPath,pathToFileURL};\",\n      vite: \"export const defineConfig=(c)=>c;export const loadEnv=()=>({});export const mergeConfig=(a,b)=>Object.assign({},a,b);export default {};\",\n    };\n    const pluginStub = (spec) => {\n      const names = new Set();\n      const esc = spec.replace(/[.*+?^${}()|[\\]\\\\/]/g, '\\\\$&');\n      const re = new RegExp('import\\\\s+(?:[\\\\w$]+\\\\s*,\\\\s*)?\\\\{([^}]*)\\\\}\\\\s*from\\\\s*[\"\\']' + esc + '[\"\\']', 'g');\n      for (const code of Object.values(files)) for (const m of String(code).matchAll(re)) for (const part of m[1].split(',')) { const n = part.trim().replace(/^type\\s+/, '').split(/\\s+as\\s+/)[0].trim(); if (/^[A-Za-z_$][\\w$]*$/.test(n) && n !== 'default') names.add(n); }\n      return \"const f=function(){return {name:'depof-stub'};};export default f;\" + Array.from(names).map((n) => 'export const ' + n + '=f;').join('');\n    };\n    const out = await esbuild.build({\n      entryPoints: [viteConfigPath], bundle: true, write: false, format: 'esm', platform: 'browser', target: 'es2022',\n      define: { __dirname: '\"/\"', __filename: JSON.stringify('/' + viteConfigPath), 'import.meta.dirname': '\"/\"', 'import.meta.url': JSON.stringify('file:///' + viteConfigPath), 'process.env.NODE_ENV': '\"development\"' },\n      plugins: [{ name: 'depof-vite-config', setup(b) {\n        b.onResolve({ filter: /.*/ }, (a) => {\n          if (a.kind === 'entry-point') return { path: a.path, namespace: 'cfg' };\n          if (a.path.startsWith('.')) {\n            const base = (a.importer || '').split('/').slice(0, -1);\n            const norm = (base.concat(a.path.split('/'))).reduce((p, s) => { if (s === '..') p.pop(); else if (s && s !== '.') p.push(s); return p; }, []).join('/');\n            const hit = ['', '.ts', '.mts', '.js', '.mjs', '.json'].map((e) => norm + e).find((c) => Object.prototype.hasOwnProperty.call(files, c));\n            if (hit) return { path: hit, namespace: 'cfg' };\n          }\n          const bare = a.path.replace(/^node:/, '');\n          return { path: bare, namespace: 'stub' };\n        });\n        b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs[a.path] ?? pluginStub(a.path), loader: 'js' }));\n        b.onLoad({ filter: /.*/, namespace: 'cfg' }, (a) => ({ contents: files[a.path], loader: /\\.json$/.test(a.path) ? 'json' : /\\.m?ts$/.test(a.path) ? 'ts' : 'js' }));\n      } }]\n    });\n    const mod = await import(URL.createObjectURL(new Blob([out.outputFiles[0].text], { type: 'text/javascript' })));\n    let cfg = mod.default ?? mod;\n    if (typeof cfg === 'function') cfg = cfg({ mode: 'development', command: 'serve', isSsrBuild: false, isPreview: false });\n    cfg = (await cfg) || {};\n    const alias = cfg.resolve && cfg.resolve.alias;\n    const entries = Array.isArray(alias) ? alias : alias && typeof alias === 'object' ? Object.entries(alias).map(([find, replacement]) => ({ find, replacement })) : [];\n    for (const e of entries) if (e && e.find && typeof e.replacement === 'string') viteAliases.push({ find: e.find, replacement: e.replacement });\n    viteAliases.sort((x, y) => String(y.find).length - String(x.find).length);\n    for (const [k, v] of Object.entries(cfg.define || {})) viteDefine[k] = typeof v === 'string' ? v : JSON.stringify(v);\n  } catch (error) {\n    console.warn('[depof] No se pudo ejecutar ' + viteConfigPath + ': ' + (error && error.message || error));\n  }\n};\nconst applyViteAlias = (spec) => {\n  for (const a of viteAliases) {\n    const hit = a.find instanceof RegExp ? a.find.test(spec) : spec === a.find || spec.startsWith(a.find + '/');\n    if (hit) { const replaced = a.find instanceof RegExp ? spec.replace(a.find, a.replacement) : a.replacement + spec.slice(String(a.find).length); return '/' + replaced.replace(/^\\.?\\/+/, ''); }\n  }\n  return spec;\n};\n";

const CSS_INLINER = [
  "const cssPackageUrl = (spec) => {",
  "  if (spec === '@heroui/styles') return 'https://cdn.jsdelivr.net/npm/@heroui/styles@' + ((versions['@heroui/styles'] || versions['@heroui/react'] || '3').replace(/^[\\^~>= ]+/, '')) + '/dist/index.css';",
  "  return 'https://cdn.jsdelivr.net/npm/' + spec;",
  "};",
  "const inlineCss = async (text, base, depth = 0) => {",
  "  if (depth > 6) return text;",
  "  const re = /@import\\s+(?:url\\()?[\"']([^\"']+)[\"']\\)?\\s*([^;]*);/g;",
  "  let out = ''; let last = 0; let m;",
  "  while ((m = re.exec(text))) {",
  "    out += text.slice(last, m.index); last = re.lastIndex;",
  "    const spec = m[1]; const layer = (m[2].match(/layer\\(([^)]+)\\)/) || [])[1];",
  "    if (spec === 'tailwindcss') { if (!base) out += m[0]; continue; }",
  "    if (spec === 'tw-animate-css') continue;",
  "    const isRelative = spec.startsWith('.') || spec.startsWith('/');",
  "    if (!base && isRelative) { out += m[0]; continue; }",
  "    const url = /^https?:/.test(spec) ? spec : isRelative ? new URL(spec, base).href : cssPackageUrl(spec);",
  "    try { const res = await fetch(url); if (!res.ok) throw new Error(res.status); const inner = await inlineCss(await res.text(), url, depth + 1); out += layer ? '@layer ' + layer + ' {\\n' + inner + '\\n}\\n' : inner + '\\n'; }",
  "    catch { console.warn('Depof: no se pudo cargar el CSS ' + url); }",
  "  }",
  "  return out + text.slice(last);",
  "};",
  "const inlinePackageCss = async () => {",
  "  const style = document.querySelector('style[type=\"text/tailwindcss\"]');",
  "  if (!style) return;",
  "  let text = style.textContent || '';",
  "  if (Object.values(files).some((c) => /from\\s*['\"]@heroui\\/react['\"]/.test(c)) && !/@heroui\\/styles/.test(text)) text = '@import \"@heroui/styles\";\\n' + text;",
  "  if (!/@import\\s+(?:url\\()?[\"'](?!tailwindcss[\"'])(?![.\\/])/.test(text)) return;",
  "  style.textContent = await inlineCss(text, null);",
  "};",
].join("\n");

// Scripts clásicos locales (<script src="app.js">) se pegan dentro: en la vista previa no hay servidor de archivos.
function inlineClassicScripts(html: string, projectFiles: Record<string, string>) {
  return html.replace(/<script\b([^>]*)\bsrc\s*=\s*["'](?:\.\/|\/)?([^"':]+\.js)(?:[?#][^"']*)?["']([^>]*)>\s*<\/script>/gi, (tag, a: string, path: string, b: string) => {
    const code = projectFiles[path];
    return code === undefined ? tag : "<script" + (a + b).replace(/\s+(?:defer|async)\b/gi, "") + ">" + escScript(code) + "</script>";
  });
}

/** index.html carga un módulo local (Vite vanilla, TypeScript, Three.js…): se compila con esbuild. */
function htmlModuleEntry(html: string | undefined, files: PreviewFile[]) {
  if (!html) return false;
  const paths = new Set(files.map((f) => f.path.replace(/^\/+/, "")));
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["'](?:\.\/|\/)?([^"':]+\.(?:m?ts|m?js))(?:[?#][^"']*)?["'][^>]*>/gi)) {
    const path = m[1] ?? "";
    if (!paths.has(path)) continue;
    if (/\.m?ts$/.test(path)) return true;
    const code = files.find((f) => f.path.replace(/^\/+/, "") === path)?.content ?? "";
    if (/\btype\s*=\s*["']module["']/i.test(m[0]) && /^\s*(?:import|export)\b/m.test(code)) return true;
  }
  return false;
}

function shadcnReactPreview(files: PreviewFile[], css: string, shim: string, plain = false) {
  const projectFiles: Record<string, string> = Object.fromEntries(
    files.filter((file) => (plain ? /\.(tsx?|jsx?|mjs|mts|cjs|cts|css|json|html)$/ : /\.(tsx?|jsx?|mjs|mts|cjs|cts|css|json)$/).test(file.path)).map((file) => [file.path.replace(/^\/+/, ""), file.content])
  );
  let dependencies: Record<string, string> = {};
  try {
    const manifest = JSON.parse(projectFiles["package.json"] ?? "{}");
    dependencies = { ...(manifest.dependencies ?? {}), ...(manifest.devDependencies ?? {}) };
  } catch {
    // Projects without a valid package.json use compatible CDN defaults.
  }

  const indexHtml = projectFiles["index.html"] ?? "";
  const htmlEntry = Array.from(indexHtml.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+\.(?:tsx?|jsx?|mjs|mts)(?:[?#][^"']*)?)["'][^>]*>/gi))
    .filter((match) => !plain || /\btype\s*=\s*["']module["']/i.test(match[0]) || /\.m?ts(?:[?#]|$)/.test(match[1] ?? ""))
    .map((match) => ((match[1] ?? "").split(/[?#]/)[0] ?? "").replace(/^\.\//, "").replace(/^\/+/, ""))
    .find((path) => Object.prototype.hasOwnProperty.call(projectFiles, path));
  const reactPaths = Object.keys(projectFiles).filter((path) => /\.(tsx|jsx)$/.test(path));
  const conventionalEntry = reactPaths.find((path) => /(^|\/)(main|index)\.(tsx|jsx)$/.test(path))
    ?? reactPaths.find((path) => /(^|\/)App\.(tsx|jsx)$/.test(path));
  const componentEntry = reactPaths.find((path) => /export\s+default\s+(?:function|class|\w+)/.test(projectFiles[path] ?? "") || /export\s+(?:const|function)\s+(?:App|Home)\b/.test(projectFiles[path] ?? ""));
  let entry = htmlEntry ?? conventionalEntry ?? componentEntry ?? reactPaths[0];
  if (!entry) {
    return shim + '<div id="root"></div><pre style="padding:12px;color:#b91c1c">No se encontró ningún archivo React .jsx o .tsx para iniciar la vista previa.</pre>';
  }
  // Si el archivo de entrada solo exporta un componente (App.tsx sin createRoot), lo montamos nosotros.
  if (!plain && !/createRoot\s*\(|\brender\s*\(|hydrateRoot\s*\(/.test(projectFiles[entry] ?? "")) {
    const appEntry = reactPaths.find((path) => /(^|\/)App\.(tsx|jsx)$/.test(path) && /export\s+default/.test(projectFiles[path] ?? "")) ??
      (/export\s+default/.test(projectFiles[entry] ?? "") ? entry : componentEntry);
    if (appEntry) {
      const virtualEntry = "__depof_entry__.tsx";
      projectFiles[virtualEntry] = "import { createRoot } from 'react-dom/client';\nimport App from './" + appEntry + "';\n" +
        "const el = document.getElementById('root');\nif (el) createRoot(el).render(<App />);\n";
      entry = virtualEntry;
    }
  }

  const usesAntPro = Object.values(projectFiles).some((code) => /from\s*['"]@ant-design\/pro-/.test(code));
  // antd 4/5 usan findDOMNode, que no existe en React 19: con ProComponents se usa React 18 si el espacio no fija versión.
  const legacyAnt = usesAntPro && !!dependencies["antd"] && /^[\^~>= ]*[45]\./.test(dependencies["antd"] ?? "");
  const reactVersion = (dependencies["react"] ?? (legacyAnt ? "18.3.1" : "19.2.0")).replace(/^[\^~>= ]+/, "");
  const reactDomVersion = (dependencies["react-dom"] ?? reactVersion).replace(/^[\^~>= ]+/, "");
  const usesThree = Object.values(projectFiles).some((code) => /(?:from|import)\s*\(?\s*["'](?:three(?:\/[^"']*)?|@react-three\/[^"']+)["']/.test(code));
  const threeVersion = (dependencies["three"] ?? GAME_VERSIONS["three"] ?? "").replace(/^[\^~>= ]+/, "");
  const script = [
    "const root = document.getElementById('root');",
    "const files = " + JSON.stringify(projectFiles) + ";",
    // fs simulado: también ve los archivos que no son código (txt, md, datos…).
    "const depofExtraFiles = " + JSON.stringify(Object.fromEntries(files.filter((file) => !Object.prototype.hasOwnProperty.call(projectFiles, file.path.replace(/^\/+/, "")) && !/^data:/.test(file.content ?? "") && (file.content ?? "").length < 500_000).map((file) => [file.path.replace(/^\/+/, ""), file.content ?? ""]))) + ";",
    "const envTexts = " + JSON.stringify(envFileOrder(files).map((file) => file.content ?? "")) + ";",
    VITE_CONFIG_LOADER,
    nodeRuntime,
    "const versions = " + JSON.stringify({ ...UI_LIBRARY_DEFAULTS, ...GAME_VERSIONS, ...(reactVersion.startsWith("18") ? { "@react-three/fiber": "8", "@react-three/drei": "9" } : {}), ...(usesAntPro && !dependencies["antd"] ? ANT_PRO_DEFAULTS : {}), ...dependencies, react: reactVersion, "react-dom": reactDomVersion }) + ";",
    // Three.js compartido: una sola copia para el código del espacio, @react-three/fiber, drei y los addons.
    "const sharedThree = " + JSON.stringify(usesThree) + ";",
    "const rapierShim = (name) => " + RAPIER_SHIM_JS + ";",
    CSS_INLINER,
    "const packageUrl = (name) => {",
    "  const rootName = name.startsWith('@') ? name.split('/').slice(0, 2).join('/') : name.split('/')[0];",
    "  const version = versions[name] || versions[rootName] || '';",
    "  // Ant Design se carga empaquetado: sus dependencias sueltas fallan en esm.sh.",
    "  const bundle = /^(antd|@ant-design\\/)/.test(rootName) ? '&bundle' : '';",
    "  const sub = name.slice(rootName.length);",
    "  // Vercel AI SDK: esm.sh no entiende el rango de zod que piden (^3.25.76 || ^4.1.8); se fija una versión.",
    "  const aiDeps = /^(ai|@ai-sdk\\/.+)$/.test(rootName) ? '&deps=zod@' + String(versions.zod || '" + AI_ZOD_VERSION + "').replace(/^[\\^~>= ]+/, '') : '';",
    "  return 'https://esm.sh/' + rootName + (version ? '@' + version.replace(/^[\\\\^~>= ]+/, '') : '') + sub + '?external=react,react-dom' + (sharedThree ? ',three' : '') + bundle + aiDeps;",
    "};",
    "// Ant Design Pro: esm.sh rompe varias dependencias de Ant (fast-color, colors, qrcode…), así que se empaquetan desde jsDelivr",
    "// con una sola copia por paquete y React compartido.",
    "const antPro = Object.values(files).some((c) => /from\\s*['\"]@ant-design\\/pro-/.test(c));",
    "const cdnPinned = {};",
    "const cdnCache = new Map();",
    "const cdnUrl = (name, sub, version) => { const clean = (version || 'latest').replace(/^[\\^~>= ]+/, ''); const v = name === 'antd' ? (cdnPinned[name] || (cdnPinned[name] = clean)) : clean; return 'https://cdn.jsdelivr.net/npm/' + name + '@' + v + (sub || '') + '/+esm'; };",
    "// jsDelivr convierte mal los archivos CommonJS de Ant (locale/, lib/): se usa su versión ES (es/).",
    "const esSub = (name, sub) => name === '@ant-design/icons' ? (sub && !/^\\/es\\//.test(sub) ? '/es/icons/' + sub.replace(/^\\/(?:lib\\/)?(?:icons\\/)?/, '') : sub) : (sub && /^(antd|@ant-design\\/(?!icons)|rc-|@rc-component\\/)/.test(name) && !/^\\/es\\//.test(sub) && !/\\.css$/.test(sub)) ? '/es' + sub.replace(/^\\/lib\\//, '/') : sub;",
    "// Descargas limitadas a 12 a la vez (los iconos de Ant son cientos de archivos) y con reintentos.",
    "let cdnActive = 0; const cdnQueue = [];",
    "const cdnSlot = () => cdnActive < 12 ? (cdnActive++, Promise.resolve()) : new Promise(r => cdnQueue.push(r));",
    "const cdnFree = () => { const next = cdnQueue.shift(); if (next) next(); else cdnActive--; };",
    "const cdnFetch = async (url) => { await cdnSlot(); try { for (let i = 0; ; i++) { try { const r = await fetch(url); if (r.ok) return await r.text(); if (r.status < 500 || i >= 2) throw new Error('No se pudo descargar ' + url + ' (' + r.status + ')'); } catch (e) { if (i >= 2 || /No se pudo/.test(String(e))) throw e; } await new Promise(r => setTimeout(r, 400 * (i + 1))); } } finally { cdnFree(); } };",
    "const splitSpec = (spec) => { const parts = spec.split('/'); const n = spec.startsWith('@') ? 2 : 1; return [parts.slice(0, n).join('/'), parts.length > n ? '/' + parts.slice(n).join('/') : '']; };",
    "const useCdn = (name) => antPro && /^(antd|@ant-design\\/|rc-|@rc-component\\/)/.test(name);",
    "try {",
    "  await inlinePackageCss();",
    "  const esbuildModule = await import('https://esm.sh/esbuild-wasm@0.25.5?bundle');",
    "  const esbuild = typeof esbuildModule.initialize === 'function' ? esbuildModule : esbuildModule.default;",
    "  if (!esbuild || typeof esbuild.initialize !== 'function' || typeof esbuild.build !== 'function') throw new Error('No se pudo cargar la API de esbuild-wasm.');",
    "  await esbuild.initialize({ wasmURL: 'https://unpkg.com/esbuild-wasm@0.25.5/esbuild.wasm' });",
    "  await loadViteConfig(esbuild);",
    "  const result = await esbuild.build({",
    "    entryPoints: [" + JSON.stringify(entry) + "], bundle: true, write: false, format: 'esm', platform: 'browser', target: 'es2022',",
    "    jsx: 'automatic', sourcemap: 'inline', outdir: '/depof-out',",
    "    define: Object.assign({ 'import.meta.env': JSON.stringify(viteEnv) }, Object.fromEntries(Object.entries(viteEnv).map(([k, v]) => ['import.meta.env.' + k, JSON.stringify(v)])), viteDefine),",
    "    plugins: [{ name: 'depof-project-files', setup(build) {",
    "      build.onResolve({ filter: /.*/ }, args => {",
    "        if (args.namespace === 'depof-cdn') {",
    "          const m = args.path.match(/^\\/npm\\/((?:@[^/]+\\/)?[^@/]+)@([^/]+)(\\/.*)?$/);",
    "          if (!m) return { path: new URL(args.path, args.importer).href, namespace: 'depof-cdn' };",
    "          const sub = esSub(m[1], (m[3] || '').replace(/\\/\\+esm$/, ''));",
    "          if (/^(react|react-dom|scheduler)$/.test(m[1])) return { path: m[1] + sub, external: true };",
    "          return { path: cdnUrl(m[1], sub, m[2]), namespace: 'depof-cdn' };",
    "        }",
    "        if (args.kind === 'entry-point') {",
    "          const entryPath = args.path.replace(/^\\.\\//, '').replace(/^\\/+/, '');",
    "          return Object.prototype.hasOwnProperty.call(files, entryPath) ? { path: entryPath, namespace: 'depof' } : { errors: [{ text: 'No se encontró el punto de entrada ' + args.path }] };",
    "        }",
    "        if (/^react(-dom)?(\\/|$)/.test(args.path)) return { path: args.path, external: true };",
    "        if (/^https?:\\/\\//.test(args.path)) return { path: args.path, external: true };",
    "        if (nodeStubFor(args.path) !== null) return { path: args.path, namespace: 'depof-node' };",
    "        if (sharedThree && /^three(\\/|$)/.test(args.path)) return { path: args.path, external: true };",
    "        if (/^@dimforge\\/rapier[23]d$/.test(args.path)) return { path: rapierShim(args.path), external: true };",
    "        if (applyViteAlias(args.path) === args.path && !args.path.startsWith('.') && !args.path.startsWith('/') && !args.path.startsWith('@/') && /\\.css$/.test(args.path)) return { path: 'https://esm.sh/' + args.path, namespace: 'depof-css-url' };",
    "        const spec = applyViteAlias(args.path);",
    "        if (spec.startsWith('.') || spec.startsWith('@/') || spec.startsWith('/')) {",
    "          const rawPath = spec.startsWith('@/') ? spec.slice(2) : spec.startsWith('/') ? spec.slice(1) : (args.importer ? args.importer.split('/').slice(0,-1).join('/') + '/' : '') + spec;",
    "          const normalized = rawPath.split('/').reduce((parts, part) => { if (part === '..') parts.pop(); else if (part && part !== '.') parts.push(part); return parts; }, []).join('/');",
    "          const roots = spec.startsWith('@/') ? ['src/' + normalized, normalized] : [normalized];",
    "          const extensions = ['', '.tsx', '.ts', '.mts', '.cts', '.jsx', '.js', '.mjs', '.cjs', '.css', '.json', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'];",
    "          const candidates = roots.flatMap(root => extensions.map(extension => root + extension));",
    "          const found = candidates.find(candidate => Object.prototype.hasOwnProperty.call(files, candidate));",
    "          return found ? { path: found, namespace: 'depof' } : { errors: [{ text: 'No se encontró el archivo local ' + args.path + '. Rutas comprobadas: ' + candidates.join(', ') + ' (desde ' + args.importer + ')' }] };",
    "        }",
    "        const [pkgName, pkgSub] = splitSpec(args.path);",
    "        if (useCdn(pkgName)) return { path: cdnUrl(pkgName, esSub(pkgName, pkgSub), versions[pkgName]), namespace: 'depof-cdn' };",
    "        return { path: packageUrl(args.path), external: true };",
    "      });",
    "      build.onLoad({ filter: /.*/, namespace: 'depof-node' }, args => ({ contents: nodeStubFor(args.path), loader: 'js' }));",
    "      build.onLoad({ filter: /.*/, namespace: 'depof-cdn' }, async args => {",
    "        if (!cdnCache.has(args.path)) cdnCache.set(args.path, cdnFetch(args.path));",
    "        return { contents: await cdnCache.get(args.path), loader: 'js' };",
    "      });",
    "      build.onLoad({ filter: /.*/, namespace: 'depof-css-url' }, args => ({ contents: 'const l = document.createElement(\"link\"); l.rel = \"stylesheet\"; l.href = ' + JSON.stringify(args.path) + '; document.head.appendChild(l);', loader: 'js' }));",
    "      build.onLoad({ filter: /.*/, namespace: 'depof' }, args => {",
    "        const ext = args.path.split('.').pop();",
    "        return { contents: files[args.path], loader: ext === 'tsx' ? 'tsx' : ext === 'ts' || ext === 'mts' || ext === 'cts' ? 'ts' : ext === 'jsx' ? 'jsx' : ext === 'json' ? 'json' : ext === 'css' ? 'css' : 'js' };",
    "      });",
    "    }}]",
    "  });",
    "  for (const output of result.outputFiles) {",
    "    if (output.path.endsWith('.css')) { const style = document.createElement('style'); style.textContent = output.text; document.head.appendChild(style); }",
    "  }",
    "  const js = result.outputFiles.find(file => file.path.endsWith('.js'));",
    "  if (!js) throw new Error('El compilador no generó JavaScript.');",
    "  const url = URL.createObjectURL(new Blob([js.text], { type: 'text/javascript' }));",
    "  // Código estilo CDN (const { useState } = React;): React y ReactDOM también como globales, la misma copia del import map.",
    "  if (!globalThis.React) { const r = await import('react'); globalThis.React = r.default && r.default.useState ? r.default : r; }",
    "  if (!globalThis.ReactDOM) { const [d, c] = await Promise.all([import('react-dom'), import('react-dom/client')]); globalThis.ReactDOM = Object.assign({}, d.default || d, c.default || c); }",
    "  await import(url);",
    "} catch (error) {",
    "  const pre = document.createElement('pre'); pre.style.cssText = 'color:#b91c1c;padding:12px;white-space:pre-wrap';",
    "  pre.textContent = error?.stack || String(error); if (root) root.replaceChildren(pre); else document.body.appendChild(pre);",
    "}"
  ].join("\n");
  const reactImportMap = '<script type="importmap">' + JSON.stringify({ imports: {
    react: "https://esm.sh/react@" + reactVersion,
    "react/": "https://esm.sh/react@" + reactVersion + "/",
    "react-dom": "https://esm.sh/react-dom@" + reactDomVersion + "?external=react",
    "react-dom/": "https://esm.sh/react-dom@" + reactDomVersion + "/",
    ...(usesThree ? { three: "https://esm.sh/three@" + threeVersion, "three/": "https://esm.sh/three@" + threeVersion + "/" } : {}),
    scheduler: "https://esm.sh/scheduler@" + (reactDomVersion.startsWith("18") ? "0.23.2" : reactDomVersion.startsWith("19.0") || reactDomVersion.startsWith("19.1") ? "0.26.0" : "0.27.0"),
  } }) + '</script>';
  // Modo "plain" (Vite vanilla, Three.js, TypeScript sin React): sin Tailwind forzado ni montaje React.
  const tw4 = !plain || usesTailwind4(css);
  const extraTags = (tw4 ? interfaceLibraryTags("", files).replace(/<script src="https:\/\/cdn\.tailwindcss\.com"><\/script>/g, "") : interfaceLibraryTags(indexHtml, files)) + extraLibraryTags(indexHtml);
  const tailwind = tw4 ? '<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>' : "";
  const runtimeScripts = shim + reactImportMap + extraTags + tailwind + (tw4 ? '<style type="text/tailwindcss">' : '<style>') + css + '</style>' +
    '<script type="module">' + escScript(script) + '</script>';
  if (!indexHtml) return runtimeScripts + '<div id="root"></div>';
  let htmlShell = plain
    ? inlineClassicScripts(indexHtml.replace(/<script\b(?=[^>]*\bsrc\s*=\s*["'](?:\.\/|\/)?([^"':]+\.(?:tsx?|jsx?|mjs|mts))(?:[?#][^"']*)?["'])(?=[^>]*\btype\s*=\s*["']module["']|[^>]*\bsrc\s*=\s*["'][^"']+\.m?ts["'])[^>]*>\s*<\/script>/gi, ""), projectFiles)
    : indexHtml.replace(/<script\b(?=[^>]*\bsrc\s*=\s*["'][^"']+\.(?:tsx?|jsx?)(?:[?#][^"']*)?["'])[^>]*>\s*<\/script>/gi, "");
  if (plain) {
    htmlShell = htmlShell.replace(/<link\b(?=[^>]*rel=["']stylesheet["'])(?=[^>]*href=["'](?!https?:|\/\/)[^"']+\.css["'])[^>]*>/gi, "");
    return insertBeforeLastTag(htmlShell, /<\/body\s*>/i, runtimeScripts) ?? htmlShell + runtimeScripts;
  }
  if (!/id=["']root["']/.test(htmlShell)) {
    htmlShell = insertBeforeLastTag(htmlShell, /<\/body\s*>/i, '<div id="root"></div>') ?? htmlShell + '<div id="root"></div>';
  }
  return insertBeforeLastTag(htmlShell, /<\/body\s*>/i, runtimeScripts) ?? htmlShell + runtimeScripts;
}

function pythonPage(code: string) {
  return `${PREVIEW_STORAGE_SHIM}<style>body{margin:0;background:#0d1117;color:#e6edf3;font:14px monospace}#out{white-space:pre-wrap;padding:16px}.err{color:#ff7b72}</style>
<div id="out">⏳ Cargando Python…</div>
<script src="https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.js"></script>
<script>
(async()=>{const out=document.getElementById("out");
try{const py=await loadPyodide();out.textContent="";
const w=(t,c)=>{const s=document.createElement("span");if(c)s.className=c;s.textContent=t+"\\n";out.appendChild(s)};
py.setStdout({batched:t=>w(t)});py.setStderr({batched:t=>w(t,"err")});
py.globals.set("input",(m)=>window.prompt(m??"")??"");
try{await py.loadPackagesFromImports(${JSON.stringify(code)},{messageCallback:()=>{}})}catch(e){w("No se pudo instalar un paquete: "+e,"err")}
await py.runPythonAsync(${JSON.stringify(code)});
if(!out.textContent)w("✅ Ejecutado sin salida.");
}catch(e){const s=document.createElement("span");s.className="err";s.textContent=String(e);out.appendChild(s)}})();
</script>`;
}


function componentPreview(kind: "vue" | "svelte", source: string, css: string, shim: string, vueVersion: "3.5.48" | "3.6.0-rc.21" = "3.5.48") {
  const importMap = kind === "vue"
    ? { imports: { vue: `https://esm.sh/vue@${vueVersion}` } }
    : { imports: { svelte: "https://esm.sh/svelte@5.63.0", "svelte/": "https://esm.sh/svelte@5.63.0/" } };
  const compilerUrl = kind === "vue"
    ? `https://esm.sh/@vue/compiler-sfc@${vueVersion}?bundle`
    : "https://esm.sh/svelte@5.63.0/compiler?bundle";
  const vueCompile = "  const parsed = compiler.parse(source, { filename: 'App.vue' }); if (parsed.errors?.length) throw parsed.errors[0]; const descriptor = parsed.descriptor; const id = 'data-v-depof'; let moduleCode; const componentStyles = descriptor.styles.map(style => style.content).join('\\n'); if (descriptor.scriptSetup) { const compiled = compiler.compileScript(descriptor, { id, inlineTemplate: true }); moduleCode = compiled.content; } else { const scriptBlock = descriptor.script?.content || 'export default {}'; const compiledTemplate = compiler.compileTemplate({ source: descriptor.template?.content || '<div></div>', filename: 'App.vue', id, compilerOptions: { mode: 'module' } }); if (compiledTemplate.errors?.length) throw compiledTemplate.errors[0]; const componentCode = scriptBlock.replace(/export\\s+default/, 'const __component ='); const renderCode = compiledTemplate.code.replace(/export\\s+function\\s+render/, 'function render'); moduleCode = componentCode + '\\n' + renderCode + '\\n__component.render = render;\\nexport default __component;'; } const url = URL.createObjectURL(new Blob([moduleCode], { type: 'text/javascript' })); const component = await import(url); const vue = await import('vue'); vue.createApp(component.default).mount(root); if (componentStyles) { const style = document.createElement('style'); style.textContent = componentStyles; document.head.appendChild(style); }";
  const svelteCompile = "  const compiled = compiler.compile(source, { filename: 'App.svelte', generate: 'client' }); const url = URL.createObjectURL(new Blob([compiled.js.code], { type: 'text/javascript' })); const component = await import(url); const runtime = await import('svelte'); runtime.mount(component.default, { target: root }); if (compiled.css?.code) { const style = document.createElement('style'); style.textContent = compiled.css.code; document.head.appendChild(style); }";
  const script = [
    "const root = document.getElementById('root');",
    "const showError = (error) => { const pre = document.createElement('pre'); pre.style.cssText = 'color:#dc2626;padding:12px;white-space:pre-wrap'; pre.textContent = error?.stack || String(error); root.replaceChildren(pre); };",
    "try {",
    "  const source = __SOURCE__;",
    "  const compiler = await import(" + JSON.stringify(compilerUrl) + ");",
    kind === "vue" ? vueCompile : svelteCompile,
    "} catch (error) { showError(error); }"
  ].join("\n").replace("__SOURCE__", JSON.stringify(source));
  return shim + interfaceLibraryTags(source, [{ path: kind === "vue" ? "App.vue" : "App.svelte", content: source }]) +
    '<style>' + css + '</style><div id="root"></div><script type="importmap">' +
    JSON.stringify(importMap) + '</script><script type="module">' + escScript(script) + '</script>';
}


function toPreactScript(code: string) {
  return code
    .replace(/import\s*\{([\s\S]*?)\}\s*from\s*(['"])preact\2\s*;?/g, (_m, names: string) => {
      const bindings = names.split(",").map((name) => name.trim()).filter(Boolean).map((name) => {
        const parts = name.split(/\s+as\s+/);
        const original = parts[0] ?? "";
        const alias = parts[1];
        if (["h", "Fragment", "render"].includes(original)) return alias && alias !== original ? original + ": " + alias : "";
        return parts.length === 2 ? original + ": " + alias : original;
      });
      return bindings.length ? "const { " + bindings.join(", ") + " } = Preact;" : "";
    })
    .replace(/import\s*\{([\s\S]*?)\}\s*from\s*(['"])preact\/hooks\2\s*;?/g, (_m, names: string) => {
      const bindings = names.split(",").map((name) => name.trim()).filter(Boolean).map((name) => {
        const parts = name.split(/\s+as\s+/);
        return parts.length === 2 ? parts[0] + ": " + parts[1] : parts[0];
      });
      return bindings.length ? "const { " + bindings.join(", ") + " } = PreactHooks;" : "";
    })
    .replace(/^\s*import\s[^;]*?from\s*['"][^'"]+['"];?\s*$/gm, "")
    .replace(/^\s*import\s*['"][^'"]+['"];?\s*$/gm, "")
    .replace(/^\s*export\s+default\s+function/gm, "function")
    .replace(/^\s*export\s+default\s+([A-Za-z_$][\w$]*);?\s*$/gm, "")
    .replace(/^\s*export\s+(?=(const|let|var|function|class|type|interface)\b)/gm, "");
}


function preactPreview(files: PreviewFile[], css: string, shim: string) {
  const sources = files.filter((file) => isReact(file.path) && /from\s*['"]preact(?:\/hooks)?['"]/.test(file.content));
  const main = sources.find((file) => /(^|\/)(main|index)\.(jsx|tsx)$/.test(file.path));
  const ordered = [...sources.filter((file) => file !== main), ...(main ? [main] : [])];
  const code = ordered.map((file) => toPreactScript(file.content)).join("\n");
  const mount = ";(() => { const C = typeof App !== 'undefined' ? App : (typeof Home !== 'undefined' ? Home : null); if (C) render(h(C), document.getElementById('root')); })();";
  const script = [
    "try {",
    "  const Preact = await import('https://esm.sh/preact@10.29.8');",
    "  const PreactHooks = await import('https://esm.sh/preact@10.29.8/hooks');",
    "  const compiled = Babel.transform(" + JSON.stringify(code) + ", { filename: 'app.tsx', presets: ['typescript', ['react', { runtime: 'classic', pragma: 'h', pragmaFrag: 'Fragment' }]] }).code;",
    "  new Function('Preact', 'PreactHooks', \"const h = Preact.h; const Fragment = Preact.Fragment; const render = Preact.render;\\n\" + compiled + " + JSON.stringify(mount) + ")(Preact, PreactHooks);",
    "} catch (error) { const pre = document.createElement('pre'); pre.style.cssText = 'color:#c00;padding:8px;white-space:pre-wrap'; pre.textContent = error?.stack || String(error); document.body.appendChild(pre); }"
  ].join("\n");
  return shim + interfaceLibraryTags(code, files) + '<style>' + css + '</style><div id="root"></div>' +
    '<script src="https://unpkg.com/@babel/standalone@7.29.18/babel.min.js"></script><script type="module">' + escScript(script) + '</script>';
}

function litPreview(source: string, css: string, shim: string, files: PreviewFile[]) {
  const importMap = { imports: { lit: "https://esm.sh/lit@3.3.3", "lit/": "https://esm.sh/lit@3.3.3/" } };
  const script = [
    "const root = document.getElementById('root');",
    "const source = " + JSON.stringify(source) + ";",
    "try {",
    "  const compiled = Babel.transform(source, { filename: 'lit-entry.ts', sourceType: 'module', presets: [['typescript', { allExtensions: true }]] }).code;",
    "  const url = URL.createObjectURL(new Blob([compiled], { type: 'text/javascript' }));",
    "  await import(url);",
    "  const registered = Array.from(source.matchAll(/customElements\\.define\\(\\s*['\"]([^'\"]+)['\"]/g), match => match[1]);",
    "  if (registered.length && !root.childNodes.length) root.append(...registered.map(name => document.createElement(name)));",
    "} catch (error) { const pre = document.createElement('pre'); pre.style.cssText = 'color:#c00;padding:8px;white-space:pre-wrap'; pre.textContent = error?.stack || String(error); root.replaceChildren(pre); }"
  ].join("\n");
  return shim + interfaceLibraryTags(source, files) + '<style>' + css + '</style><div id="root"></div>' +
    '<script src="https://unpkg.com/@babel/standalone@7.29.18/babel.min.js"></script><script type="importmap">' + JSON.stringify(importMap) + '</script><script type="module">' + escScript(script) + '</script>';
}

// Park UI: tema visual sobre los componentes de Ark UI (data-scope / data-part). Va en :where() para que
// las clases propias del espacio (Tailwind, CSS) siempre ganen.
const PARK_UI_CSS = `:root{--park-accent:#e5484d;--park-bg:#fff;--park-fg:#1c1c1c;--park-muted:#6f6f6f;--park-border:#e2e2e2;--park-subtle:#f5f5f5;--park-radius:10px;--park-shadow:0 10px 30px -8px rgba(0,0,0,.18),0 2px 6px rgba(0,0,0,.06)}
@media (prefers-color-scheme:dark){:root{--park-bg:#191919;--park-fg:#ededed;--park-muted:#a0a0a0;--park-border:#2e2e2e;--park-subtle:#222}}
:where([data-scope]){font-family:inherit;color:var(--park-fg)}
:where([data-scope][data-part="trigger"]):not([data-scope="tabs"]){display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 16px;border-radius:var(--park-radius);border:1px solid var(--park-border);background:var(--park-bg);font-weight:500;cursor:pointer;transition:background .15s,border-color .15s}
:where([data-scope][data-part="trigger"]):not([data-scope="tabs"]):hover{background:var(--park-subtle)}
:where([data-scope="dialog"][data-part="backdrop"]){position:fixed;inset:0;background:rgba(0,0,0,.45);backdrop-filter:blur(3px);z-index:40}
:where([data-scope="dialog"][data-part="positioner"]){position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:50}
:where([data-scope="dialog"][data-part="content"]){background:var(--park-bg);border-radius:calc(var(--park-radius) + 4px);box-shadow:var(--park-shadow);padding:24px;width:min(420px,92vw);position:relative;animation:park-in .18s ease-out}
:where([data-scope="dialog"][data-part="title"]){font-size:18px;font-weight:600;margin:0 0 6px}
:where([data-scope="dialog"][data-part="description"]){color:var(--park-muted);margin:0 0 16px}
:where([data-scope="dialog"][data-part="close-trigger"]){position:absolute;top:12px;right:12px;height:32px;padding:0 10px;border:1px solid var(--park-border);border-radius:8px;background:transparent;color:var(--park-muted);cursor:pointer}
:where([data-part="content"][data-scope="menu"],[data-part="content"][data-scope="select"],[data-part="content"][data-scope="combobox"],[data-part="content"][data-scope="popover"],[data-part="content"][data-scope="hover-card"],[data-part="content"][data-scope="date-picker"]){background:var(--park-bg);border:1px solid var(--park-border);border-radius:var(--park-radius);box-shadow:var(--park-shadow);padding:6px;min-width:180px;z-index:50;animation:park-in .15s ease-out}
:where([data-scope="menu"][data-part="item"],[data-scope="select"][data-part="item"],[data-scope="combobox"][data-part="item"]){display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:calc(var(--park-radius) - 4px);cursor:pointer}
:where([data-scope="menu"][data-part="item"][data-highlighted],[data-scope="select"][data-part="item"][data-highlighted],[data-scope="combobox"][data-part="item"][data-highlighted]){background:var(--park-subtle)}
:where([data-scope="select"][data-part="item"][data-state="checked"]){color:var(--park-accent);font-weight:600}
:where([data-scope="tooltip"][data-part="content"]){background:var(--park-fg);color:var(--park-bg);font-size:13px;padding:6px 10px;border-radius:8px;z-index:60}
:where([data-scope="switch"][data-part="root"],[data-scope="checkbox"][data-part="root"],[data-scope="radio-group"][data-part="item"]){display:inline-flex;align-items:center;gap:10px;cursor:pointer}
:where([data-scope="switch"][data-part="control"]){display:inline-flex;align-items:center;width:44px;height:24px;padding:2px;border-radius:999px;background:var(--park-border);transition:background .2s}
:where([data-scope="switch"][data-part="control"][data-state="checked"]){background:var(--park-accent)}
:where([data-scope="switch"][data-part="thumb"]){width:20px;height:20px;border-radius:999px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .2s}
:where([data-scope="switch"][data-part="thumb"][data-state="checked"]){transform:translateX(20px)}
:where([data-scope="checkbox"][data-part="control"],[data-scope="radio-group"][data-part="item-control"]){width:20px;height:20px;border:1.5px solid var(--park-border);border-radius:6px;display:inline-flex;align-items:center;justify-content:center;background:var(--park-bg)}
:where([data-scope="radio-group"][data-part="item-control"]){border-radius:999px}
:where([data-scope="checkbox"][data-part="control"][data-state="checked"],[data-scope="radio-group"][data-part="item-control"][data-state="checked"]){background:var(--park-accent);border-color:var(--park-accent);color:#fff}
:where([data-scope="tabs"][data-part="list"]){display:flex;gap:4px;border-bottom:1px solid var(--park-border)}
:where([data-scope="tabs"][data-part="trigger"]){padding:10px 14px;background:none;border:0;border-bottom:2px solid transparent;color:var(--park-muted);font-weight:500;cursor:pointer;margin-bottom:-1px}
:where([data-scope="tabs"][data-part="trigger"][data-selected]){color:var(--park-fg);border-bottom-color:var(--park-accent)}
:where([data-scope="tabs"][data-part="content"]){padding:16px 0}
:where([data-scope="accordion"][data-part="item"]){border-bottom:1px solid var(--park-border)}
:where([data-scope="accordion"][data-part="item-trigger"]){display:flex;width:100%;justify-content:space-between;padding:14px 0;background:none;border:0;font-weight:600;cursor:pointer}
:where([data-scope="accordion"][data-part="item-content"]){padding:0 0 14px;color:var(--park-muted)}
:where([data-scope="slider"][data-part="track"],[data-scope="progress"][data-part="track"]){height:6px;border-radius:999px;background:var(--park-border);position:relative;overflow:hidden}
:where([data-scope="slider"][data-part="range"],[data-scope="progress"][data-part="range"]){height:100%;background:var(--park-accent);border-radius:999px}
:where([data-scope="slider"][data-part="thumb"]){width:18px;height:18px;border-radius:999px;background:#fff;border:2px solid var(--park-accent);box-shadow:0 1px 4px rgba(0,0,0,.2)}
:where([data-scope="avatar"][data-part="root"]){width:40px;height:40px;border-radius:999px;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;background:var(--park-subtle);font-weight:600}
:where([data-scope] input[data-part="input"],[data-scope="field"] input,[data-scope="field"] textarea,[data-scope="number-input"][data-part="input"],[data-scope="pin-input"][data-part="input"]){height:40px;padding:0 12px;border:1px solid var(--park-border);border-radius:var(--park-radius);background:var(--park-bg);color:var(--park-fg);outline:none}
:where([data-scope] input[data-part="input"]:focus,[data-scope="field"] input:focus,[data-scope="field"] textarea:focus){border-color:var(--park-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--park-accent) 20%,transparent)}
:where([data-scope][data-part="label"]){font-size:14px;font-weight:500}
:where([data-scope="toast"][data-part="root"]){background:var(--park-bg);border:1px solid var(--park-border);border-radius:var(--park-radius);box-shadow:var(--park-shadow);padding:14px 16px;min-width:280px}
@keyframes park-in{from{opacity:0;transform:translateY(4px) scale(.98)}to{opacity:1;transform:none}}`;

function interfaceLibraryTags(html: string, files: PreviewFile[]) {
  const source = html + "\n" + files.map((file) => file.content).join("\n");
  const tags: string[] = [];
  if (/\b(?:x-data|x-show|x-if|x-for|x-on:|@click=)/.test(source)) {
    tags.push('<script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>');
  }
  if (/\b(?:btn|btn-primary|container-fluid|row|col-md-\d|navbar-expand|form-control)\b/.test(source) || /bootstrap(?:\.min)?\.css/i.test(source)) {
    tags.push('<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css">');
  }
  if (/\b(?:is-primary|is-flex|columns|column|button is-|navbar-item)\b/.test(source) || /bulma(?:\.min)?\.css/i.test(source)) {
    tags.push('<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bulma@1.0.4/css/bulma.min.css">');
  }
  if (!usesTailwind4(source) && /\b(?:prose|md:|lg:|sm:|flex-col|items-center|justify-center|rounded-xl|bg-slate-|bg-blue-|bg-indigo-|text-gray-|text-blue-|shadow-lg|grid-cols-)\b/.test(source) || /tailwind(?:css)?/i.test(source)) {
    tags.push('<script src="https://cdn.tailwindcss.com"></script>');
  }
  // Depof UI 1V: motor propio de Depof (botones, textos, bloques 2D/3D/4D, personajes, iconos, IA y animaciones).
  if (/<depof-(?!(?:list|outlet)\b)[a-z-]+\b|\bDepofUI\.|\bdata-dui(?:-[a-z]+)?=/.test(source) && !/depof-ui\/v1\/depof-ui\.js/.test(source)) {
    tags.push('<script src="https://depof.lovable.app/depof-ui/v1/depof-ui.js"></script>');
  }
  // Park UI = componentes de Ark UI con el tema de Park UI.
  if (/from\s*['"]@ark-ui\/|@park-ui\/|park-ui/i.test(source)) {
    tags.push("<style data-depof=\"park-ui\">" + PARK_UI_CSS + "</style>");
  }
  if (/pico(?:\.min)?\.css/i.test(source) || /data-theme="light"|data-theme="dark"/.test(source)) {
    tags.push('<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css">');
  }
  return tags.join("\n");
}

// Tailwind 4 (@import "tailwindcss", @theme) en webs HTML; el resto del CSS queda igual que siempre.
function cssTag(css: string) {
  return usesTailwind4(css)
    ? '<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script><style type="text/tailwindcss">' + css + "</style>"
    : "<style>" + css + "</style>";
}

/** .html5 y .htm se ejecutan igual que .html (index.html5 → index.html, enlaces incluidos). */
export function normalizeHtmlFiles<T extends { path: string; content: string }>(files: T[]): T[] {
  const paths = new Set(files.map((file) => file.path));
  const alt = /\.(?:html5|htm)$/i;
  if (!files.some((file) => alt.test(file.path))) return files;
  return files.map((file) => {
    const target = file.path.replace(alt, ".html");
    const path = alt.test(file.path) && !paths.has(target) ? target : file.path;
    const content = /\.(?:html?|html5|jsx?|tsx?|vue|svelte)$/i.test(file.path)
      ? file.content.replace(/((?:href|src|action)\s*=\s*["'][^"'?#:]*?)\.html5(?=[?#"'])/gi, "$1.html")
      : file.content;
    return path === file.path && content === file.content ? file : { ...file, path, content };
  });
}


// Pantalla de carga mientras se descargan los imports: rueda animada arriba y «Cargando…» abajo
// con el tiempo transcurrido. Se quita sola cuando aparece la web o un error.
const PREVIEW_LOADER = `<script data-depof="cargando">(function(){try{
if(window.__depofLoader)return;window.__depofLoader=1;
var d=document,ov=null,t0=Date.now(),timer=0,obs=null,done=false;
function target(){return d.getElementById("root")||d.getElementById("app")}
function hasContent(el){if(!el)return true;for(var n=el.firstChild;n;n=n.nextSibling){if(n.nodeType===1)return true;if(n.nodeType===3&&n.textContent.trim())return true}return false}
function hide(){if(done)return;done=true;clearInterval(timer);if(obs)obs.disconnect();if(!ov)return;ov.style.opacity="0";setTimeout(function(){ov&&ov.remove()},250)}
function show(){if(ov||done||!d.body)return;ov=d.createElement("div");ov.setAttribute("data-depof","cargando");ov.setAttribute("role","status");ov.setAttribute("aria-live","polite");
ov.style.cssText="position:fixed;inset:0;z-index:2147482000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#0b0f0c;color:#e5e7eb;font:500 14px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;transition:opacity .25s";
ov.innerHTML='<style>@keyframes depofGira{to{transform:rotate(360deg)}}@keyframes depofBarra{0%{left:-40%}100%{left:100%}}</style>'+
'<svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="animation:depofGira 1.4s linear infinite"><path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12"/><circle cx="12" cy="12" r="4"/></svg>'+
'<div style="text-align:center"><div>Cargando imports…</div><div data-t style="margin-top:2px;font-size:12px;color:#9ca3af">⏱ 0 s</div></div>'+
'<div style="position:relative;width:140px;height:3px;border-radius:3px;background:#1f2937;overflow:hidden"><span style="position:absolute;top:0;height:100%;width:40%;border-radius:3px;background:#22c55e;animation:depofBarra 1.2s ease-in-out infinite"></span></div>';
d.body.appendChild(ov);var tl=ov.querySelector("[data-t]");
timer=setInterval(function(){var s=Math.floor((Date.now()-t0)/1000);if(tl)tl.textContent="⏱ "+(s<60?s+" s":Math.floor(s/60)+" min "+(s%60)+" s")},1000)}
function start(){var el=target();if(!el||hasContent(el))return hide();show();
obs=new MutationObserver(function(){if(hasContent(el))hide()});obs.observe(el,{childList:true,subtree:true,characterData:true});
var bodyObs=new MutationObserver(function(m){for(var i=0;i<m.length;i++)for(var j=0;j<m[i].addedNodes.length;j++){var n=m[i].addedNodes[j];if(n.nodeName==="PRE"){bodyObs.disconnect();return hide()}}});bodyObs.observe(d.body,{childList:true});
setTimeout(hide,120000)}
window.addEventListener("error",function(e){if(e&&e.message)hide()});window.addEventListener("unhandledrejection",hide);
if(d.readyState==="loading")d.addEventListener("DOMContentLoaded",start);else start();
}catch(e){}})();</script>`;

/**
 * El <!doctype html> de la web queda en medio del documento (detrás de los scripts de Depof) y el navegador
 * lo ignora (modo quirks). Si la web lo declara, o usa KaTeX (que no funciona sin él), se pone al principio.
 */
function standardsMode(source: string, out: string) {
  if (!/<!doctype\s+html/i.test(source) && !/katex@/.test(out)) return out;
  return "<!doctype html>" + out.replace(/<!doctype[^>]*>/gi, "");
}

function staticHtmlSite(html: string) {
  if (/id\s*=\s*["'](?:root|app)["']/i.test(html)) return false;
  if (/<script\b[^>]*\bsrc\s*=\s*["'][^"']+\.(?:jsx|tsx)(?:[?#][^"']*)?["']/i.test(html)) return false;
  const body = html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  return /<(?:header|main|section|nav|article|footer|h1|h2)\b/i.test(body);
}

function withPreviewLoader(html: string) {
  return insertAfterTag(html, /<body\b[^>]*>/i, PREVIEW_LOADER) ?? PREVIEW_LOADER + html;
}

export function buildPreview(files: PreviewFile[], current: PreviewFile | undefined, options: PreviewOptions = {}) {
  const currentPath = current?.path.replace(/\.(?:html5|htm)$/i, (ext) => files.some((f) => f.path === current!.path.slice(0, -ext.length) + ".html") ? ext : ".html");
  files = normalizeHtmlFiles(files);
  files = files.map((file) => ({ ...file, content: inlinePublicAssets(file.content, files) }));
  // Vercel AI SDK: useChat/useCompletion responden con el modelo gratis de Depof cuando no hay servidor.
  const aiSdk = aiSdkRuntimeScript(files);
  // Depof models: window.chatdepofAi (todos los modelos sin API key + proxies de .depof/proxies.json).
  const depofModels = chatdepofAiRuntimeScript(files);
  // GenerateDepofai: responder con IA usando la configuración del espacio (generatedepofai.json).
  const generateAi = generateDepofaiRuntimeScript(files);
  // Rutas de servidor (api/*.ts, app/api/**/route.ts): su código no se envía al navegador
  // (puede tener claves); solo se ejecuta en «Publicar con servidor».
  const serverOnly = serverOnlyPaths(files);
  if (serverOnly.size) files = files.filter((file) => !serverOnly.has(file.path.replace(/^\/+/, "")));
  current = currentPath ? files.find((file) => file.path === currentPath) : undefined;
  // Con spaceId, las webs del espacio tienen window.depof.db (base de datos real) y, si la usan, window.depof.mysql (MySQL de Depof, sin login).
  const baseShim = previewStorageShim(options.spaceId) + localFilesRuntimeScript(files) + aiSdk + depofModels + generateAi + (options.spaceId ? dbRuntimeScript(options.spaceId) + (files.some((f) => /depof\.mysql\b/.test(f.content)) ? mysqlRuntimeScript(options.spaceId) : "") + stripeRuntimeScript(options.spaceId) : "");
  // Depof App Kit: solo se activa si el espacio usa pages/, components/, modules/, depof.*.json o la API depof.*.
  const kit = usesKit(files);
  // SCSS/Sass/Less se compilan solos en cualquier tipo de web.
  const styles = stylePreprocessorScript(files);
  const shim = (kit ? baseShim + kitHead(files, options.spaceId, "react") + kitStart("react") : baseShim) + styles;
  const get = (p: string) => files.find((f) => f.path === p)?.content;
  if (current?.path.toLowerCase().endsWith(".def")) return buildDefPreview(current.content);
  // .depof: ejecuta la web que guarda dentro, con sus archivos y su historia.
  if (current?.path.toLowerCase().endsWith(".depof")) {
    return buildDepofPreview(current.content, current.path, (inner): string => {
      const list = inner.filter((f) => !f.path.toLowerCase().endsWith(".depof"));
      const entry = list.find((f) => f.path === "index.html") ?? list.find((f) => /\.html?$/i.test(f.path)) ?? list.find((f) => /(^|\/)(main|app|index)\.(tsx|jsx|ts|js|py|rb|md)$/i.test(f.path)) ?? list[0];
      return buildPreview(list, entry, options);
    });
  }
  // .env y archivos de texto (Dockerfile, .gitignore, .sh…): se ven siempre que los abras.
  if (current && (isEnvFile(current.path) || isPlainTextFile(current.path))) return dataPage(current, PREVIEW_STORAGE_SHIM);
  if (current?.path.endsWith(".py")) return pythonPage(current.content);
  if (current && /\.(md|markdown)$/i.test(current.path)) return markdownPage(current.content, PREVIEW_STORAGE_SHIM + (/generatedepofai/i.test(current.content) ? generateDepofaiRuntimeScript(files, true) : ""));
  if (current?.path.endsWith(".rb")) return rubyPage(current.content, PREVIEW_STORAGE_SHIM);
  if (current && LANGUAGE_FILE.test(current.path)) return languagePage(current.path, current.content, PREVIEW_STORAGE_SHIM)!;
  // Plantillas (Handlebars, EJS, Nunjucks, Liquid), MDX, AsciiDoc, Graphviz, Mermaid, R, WAT y Scheme.
  if (current && MORE_FILE.test(current.path)) return morePage(current.path, current.content, files, shim)!;
  const tplIndex = templateIndex(files);
  if (tplIndex && (!current || current.path === "index.html" || current.path === tplIndex.path)) return morePage(tplIndex.path, tplIndex.content, files, shim)!;
  // Webs PHP: sin index.html, index.php se ejecuta como página principal.
  if (!files.some((f) => f.path === "index.html") && files.some((f) => f.path === "index.php")) return languagePage("index.php", files.find((f) => f.path === "index.php")!.content, PREVIEW_STORAGE_SHIM)!;
  // Scripts de Node, servidores MCP y Auth.js: se ejecutan aunque el espacio tenga index.html.
  if (current && SCRIPT_FILE.test(current.path) && isNodeScript(current.content)) return scriptRunnerPage(files, current, css0(files), shim);
  const html = get("index.html") ?? (current?.path.endsWith(".html") ? current.content : undefined);
  const css = files.filter((f) => f.path.endsWith(".css")).map((f) => f.content).join("\n");
  const js = files.filter((f) => f.path.endsWith(".js") && !(kit && isModuleFile(f.path))).map((f) => f.content).join("\n");
  const hasReact = files.some((f) => isReact(f.path));
  const react = hasReact ? reactBundle(files) : "";
  // Todas las apps React publicadas usan el motor moderno (esbuild + React 19 por defecto).
  // Preact conserva su motor independiente.
  const hasPreact = files.some((file) => isReact(file.path) && /from\s*['"]preact(?:\/hooks)?['"]/.test(file.content));
  // Solid.js (JSX con solid-js): su propio compilador, no el de React.
  if (hasReact && !hasPreact && usesSolid(files)) return withPreviewLoader(solidPreview(files, cssTag(css), shim, interfaceLibraryTags(get("index.html") ?? "", files) + extraLibraryTags(get("index.html") ?? "")));
  // index.html completa que no usa React (sin #root, sin <script src="*.jsx|tsx">) y archivos .jsx/.tsx que no montan nada
  // (sin export default, sin createRoot/render): la web es el HTML, el .jsx es una copia suelta. Antes salía en blanco.
  const strayReact = hasReact && !hasPreact && html !== undefined && staticHtmlSite(html) &&
    !files.some((f) => isReact(f.path) && /export\s+default|createRoot\s*\(|hydrateRoot\s*\(|\brender\s*\(/.test(f.content));
  if (strayReact) return standardsMode(html + js, withPreviewLoader(`${bareImportMap(html)}${shim}${interfaceLibraryTags(html, files)}${extraLibraryTags(html + js)}${cssTag(css)}${html}<script>${escScript(js)}</script>`));
  if (hasReact && !hasPreact) return withPreviewLoader(shadcnReactPreview(files, css, shim));
  if (!kit && !hasPreact && htmlModuleEntry(get("index.html"), files)) return withPreviewLoader(shadcnReactPreview(files, css, shim, true));
  const vueFile = files.find((file) => file.path.endsWith(".vue"));
  const svelteFile = files.find((file) => file.path.endsWith(".svelte"));
  const preactFiles = files.filter((file) => isReact(file.path) && /from\s*['"]preact(?:\/hooks)?['"]/.test(file.content));
  const litFile = files.find((file) => /\.(js|ts|mjs)$/.test(file.path) && /from\s*['"]lit(?:\/[^'"]*)?['"]/.test(file.content));
  if (preactFiles.length) return withPreviewLoader(preactPreview(files, css, shim));
  if (litFile) return withPreviewLoader(litPreview(litFile.content, css, shim, files));
  if (current?.path.endsWith(".vue")) return withPreviewLoader(componentPreview("vue", current.content, css, shim, options.vueVersion));
  if (current?.path.endsWith(".svelte")) return withPreviewLoader(componentPreview("svelte", current.content, css, shim));
  if (vueFile) return withPreviewLoader(componentPreview("vue", vueFile.content, css, shim, options.vueVersion));
  if (svelteFile) return withPreviewLoader(componentPreview("svelte", svelteFile.content, css, shim));
  if (html !== undefined) {
    const body = hasReact && !/id=["']root["']/.test(html) ? html + '<div id="root"></div>' : html;
    if (kit) {
      // Webs grandes: varias páginas, componentes y módulos aislados sobre el mismo index.html.
      const pageSources = files.filter((f) => /\.html?$/i.test(f.path)).map((f) => f.content).join("\n");
      return standardsMode(body, withPreviewLoader(`${bareImportMap(body)}${baseShim}${styles}${kitHead(files, options.spaceId, "html")}${interfaceLibraryTags(body + pageSources, files)}${extraLibraryTags(body + pageSources)}${cssTag(css)}${body}<script>${escScript(js)}</script>${kitModules(files)}${kitStart("html")}${react}`));
    }
    return standardsMode(body + js, withPreviewLoader(`${bareImportMap(body)}${shim}${interfaceLibraryTags(body, files)}${extraLibraryTags(body + js)}${cssTag(css)}${body}<script>${escScript(js)}</script>${react}`));
  }
  if (hasReact) return withPreviewLoader(`${shim}<style>${css}</style><div id="root"></div>${react}`);
  // Archivos sueltos .ts/.mts/.cts/.js/.mjs/.cjs sin index.html: se ejecutan en el navegador y se muestra su consola.
  if (current && SCRIPT_FILE.test(current.path)) return scriptRunnerPage(files, current, css, shim);
  const py = files.find((f) => f.path.endsWith(".py"));
  if (py) return pythonPage(py.content);
  const rb = files.find((f) => f.path.endsWith(".rb"));
  if (rb) return rubyPage(rb.content, PREVIEW_STORAGE_SHIM);
  const other = files.find((f) => LANGUAGE_FILE.test(f.path));
  if (other) return languagePage(other.path, other.content, PREVIEW_STORAGE_SHIM)!;
  const more = files.find((f) => MORE_FILE.test(f.path));
  if (more) return morePage(more.path, more.content, files, shim)!;
  if (current && isDataFile(current.path)) return dataPage(current, PREVIEW_STORAGE_SHIM);
  const md = files.find((f) => /(^|\/)readme\.md$/i.test(f.path)) ?? files.find((f) => /\.md$/i.test(f.path));
  if (md) return markdownPage(md.content, PREVIEW_STORAGE_SHIM + (/generatedepofai/i.test(md.content) ? generateDepofaiRuntimeScript(files, true) : ""));
  return `<pre style="font-family:monospace;padding:16px">${escHtml(current?.content ?? "") || "Crea un index.html, App.tsx, main.py, main.rb, index.php, main.lua, datos.sql o README.md para ver tu web."}</pre>`;
}

const SCRIPT_FILE = /\.(?:m|c)?[jt]s$/i;
const css0 = (files: PreviewFile[]) => files.filter((f) => f.path.endsWith(".css")).map((f) => f.content).join("\n");

const CONSOLE_PANEL = `<style>#depof-console{margin:0;padding:14px 16px;min-height:100vh;box-sizing:border-box;background:#0b0f0c;color:#e5e7eb;font:13px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;word-break:break-word}#depof-console .t{color:#22c55e;font-weight:700;margin-bottom:8px}#depof-console .w{color:#facc15}#depof-console .e{color:#f87171}#depof-console .i{color:#93c5fd}</style>
<pre id="depof-console"><div class="t">Consola de Depof</div></pre>
<script>(function(){var out=document.getElementById("depof-console");
function fmt(v){if(typeof v==="string")return v;try{return v instanceof Error?(v.stack||String(v)):JSON.stringify(v,null,2)}catch(e){return String(v)}}
function add(kind,args){var d=document.createElement("div");if(kind)d.className=kind;d.textContent=Array.prototype.map.call(args,fmt).join(" ");out.appendChild(d)}
["log","info","debug","warn","error","table"].forEach(function(k){var o=console[k]&&console[k].bind(console);console[k]=function(){add(k==="warn"?"w":k==="error"?"e":k==="info"?"i":"",arguments);if(o)o.apply(null,arguments)}});
window.addEventListener("error",function(e){add("e",[e.message||"Error"])});
window.addEventListener("unhandledrejection",function(e){add("e",["Promesa rechazada: "+fmt(e.reason)])});
})();</script>`;

/** Ejecuta un archivo de script suelto (TypeScript o JavaScript) con el mismo motor esbuild de la vista previa. */
function scriptRunnerPage(files: PreviewFile[], current: PreviewFile, css: string, shim: string) {
  const dir = current.path.includes("/") ? current.path.slice(0, current.path.lastIndexOf("/") + 1) : "";
  const isCommonJs = /\.c[jt]s$/i.test(current.path) || (/\brequire\s*\(|module\.exports|\bexports\./.test(current.content) && !/^\s*(?:import|export)\b/m.test(current.content));
  // Siempre .ts: el cargador TypeScript de esbuild también entiende JavaScript normal.
  const entry = dir + "__depof_run__.ts";
  // CommonJS: cada require("x") se importa antes (npm, Node simulado o archivos del espacio).
  const code = isCommonJs ? requirePrelude(current.content, dir) + current.content.replace(/^#!.*\n/, "") : current.content.replace(/^#!.*\n/, "");
  const html = "<!doctype html><html><head><meta charset=\"utf-8\"><title>" + escHtml(current.path) + "</title></head><body>" + CONSOLE_PANEL +
    '<script>console.info("Ejecutando ' + current.path.replace(/["\\<]/g, "") + ' en el navegador…")</script><script type="module" src="' + entry + '"></script></body></html>';
  const list = files.filter((f) => f.path !== "index.html").concat([{ path: "index.html", content: html }, { path: entry, content: code }]);
  return shadcnReactPreview(list, css, shim, true);
}

/** Ruta de una página pedida por URL real (/about, about.html, carpeta/) → archivo del espacio. */
export function resolvePreviewPath(files: PreviewFile[], raw: string) {
  const path = decodeURIComponent(raw.split(/[?#]/)[0] || "").replace(/^\/+/, "");
  const has = (p: string) => files.some((f) => f.path === p);
  if (!path) return "index.html";
  if (has(path)) return path;
  if (path.endsWith("/") && has(path + "index.html")) return path + "index.html";
  if (has(path + ".html")) return path + ".html";
  if (has(path + "/index.html")) return path + "/index.html";
  if (has("public/" + path)) return "public/" + path;
  // Rutas tipo SPA (/productos/3) sin archivo: la app las resuelve desde index.html.
  return /\.[a-z0-9]{1,8}$/i.test(path) ? path : "index.html";
}

/**
 * Vista previa por URL real: construye la página pedida. Las páginas .html distintas de
 * index.html se arman como si fueran la principal, así about.html se ve como about.html.
 */
export function buildPreviewPage(files: PreviewFile[], path: string, options: PreviewOptions = {}) {
  const page = files.find((f) => f.path === path);
  if (!page) return buildPreview(files, files.find((f) => f.path === "index.html") ?? files[0], options);
  if (/\.html?$/i.test(path) && path !== "index.html" && files.some((f) => f.path === "index.html")) {
    const list = files.map((f) => (f.path === "index.html" ? { ...f, content: page.content } : f));
    return buildPreview(list, list.find((f) => f.path === "index.html"), options);
  }
  return buildPreview(files, page, options);
}
