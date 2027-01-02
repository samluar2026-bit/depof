import { moreLibraryTags } from "./previewMore";
// Tecnologías extra de la vista previa de Depof (todas en el navegador, sin servidor ni claves):
// Markdown + Mermaid, Ruby (ruby.wasm), SCSS/Sass, Less, JSON, CSV, TXT/XML, htmx,
// Bootstrap JS, importmap automático para paquetes npm en <script type="module"> y Tailwind 4.
export type ExtraFile = { path: string; content: string };

export const VERSIONS = {
  marked: "18.4.4",
  dompurify: "3.5.1",
  mermaid: "13.0.0",
  ruby: "2.10.1",
  sass: "2.3.0",
  less: "4.9.1",
  htmx: "2.0.11",
  bootstrap: "5.3.9",
  papaparse: "5.7.1",
};

// Motores de juegos y animación (Phaser, Three.js, PixiJS, Rapier, Matter.js y GSAP), con versión fija para que
// la vista previa, "Publicar" y "Publicar con servidor" carguen exactamente lo mismo.
export const GAME_VERSIONS: Record<string, string> = {
  phaser: "4.2.1",
  three: "0.187.0",
  "pixi.js": "8.24.0",
  "matter-js": "0.20.0",
  gsap: "3.15.1",
  "@dimforge/rapier2d": "0.21.0",
  "@dimforge/rapier3d": "0.21.0",
  "@dimforge/rapier2d-compat": "0.21.0",
  "@dimforge/rapier3d-compat": "0.21.0",
  // Más motores (2-ene): física 3D, PlayCanvas, Excalibur, Box2D (Planck), interpolaciones y paneles de depuración.
  "cannon-es": "0.20.0",
  playcanvas: "2.25.0",
  excalibur: "1.0.1",
  planck: "1.5.1",
  "@tweenjs/tween.js": "25.0.0",
  "lil-gui": "0.21.0",
  "stats.js": "0.17.0",
};

// @dimforge/rapier2d y rapier3d (sin -compat) necesitan un empaquetador con WebAssembly y fallan en el navegador:
// se cargan desde la versión -compat, ya inicializada, con la misma API.
export function rapierShimUrl(name: string) {
  const compat = "https://esm.sh/" + name + "-compat@" + GAME_VERSIONS[name + "-compat"];
  return "data:text/javascript," + encodeURIComponent(`import R from "${compat}"; await R.init(); export * from "${compat}"; export default R;`);
}
/** La misma función como texto (sin toString, que el minificador cambia), para los compiladores de la vista previa. */
export const RAPIER_SHIM_JS = "((name) => { const compat = 'https://esm.sh/' + name + '-compat@" + GAME_VERSIONS["@dimforge/rapier3d-compat"] + "'; " +
  "return 'data:text/javascript,' + encodeURIComponent('import R from \"' + compat + '\"; await R.init(); export * from \"' + compat + '\"; export default R;'); })(name)";

const IMPORT_SPEC = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*)["']([^"'./][^"']*)["']/g;
const rootPackage = (spec: string) => spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0] ?? spec;

/** Paquetes de juegos que el código importa (import, import() o require). */
export function usedGamePackages(sources: string[]) {
  const used = new Set<string>();
  for (const code of sources) for (const m of code.matchAll(IMPORT_SPEC)) {
    const name = rootPackage(m[1] ?? "");
    if (GAME_VERSIONS[name]) used.add(name);
  }
  return used;
}

/** Añade al package.json los paquetes de juegos que el código usa y no están declarados (Next.js y npm los instalan). */
export function withGameDependencies<T extends { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }>(manifest: T, sources: string[]): T {
  const deps = { ...(manifest.dependencies ?? {}) };
  let changed = false;
  for (const name of usedGamePackages(sources)) {
    if (deps[name] || manifest.devDependencies?.[name]) continue;
    deps[name] = "^" + GAME_VERSIONS[name]; changed = true;
  }
  return changed ? { ...manifest, dependencies: deps } : manifest;
}

const escScript = (s: string) => s.replace(/<\/script/gi, "<\\/script");
const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

const DOC_STYLE = "<style>:root{color-scheme:light dark}body{margin:0;font:16px/1.65 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:Canvas;color:CanvasText}" +
  ".doc{max-width:860px;margin:0 auto;padding:32px 22px 64px}.doc h1,.doc h2{border-bottom:1px solid color-mix(in srgb,CanvasText 14%,transparent);padding-bottom:.3em}" +
  ".doc pre{background:color-mix(in srgb,CanvasText 6%,Canvas);padding:14px;border-radius:10px;overflow:auto}.doc code{font:13px ui-monospace,SFMono-Regular,Menlo,monospace}" +
  ".doc :not(pre)>code{background:color-mix(in srgb,CanvasText 8%,Canvas);padding:.15em .35em;border-radius:6px}.doc img{max-width:100%}.doc table{border-collapse:collapse;display:block;overflow:auto}" +
  ".doc th,.doc td{border:1px solid color-mix(in srgb,CanvasText 18%,transparent);padding:6px 12px}.doc blockquote{margin:0;padding:0 1em;border-left:4px solid color-mix(in srgb,CanvasText 22%,transparent);opacity:.85}" +
  ".err{color:#dc2626;white-space:pre-wrap;padding:12px;font:13px ui-monospace,monospace}</style>";

/** Markdown (.md) renderizado de verdad, con tablas, listas de tareas y diagramas Mermaid. */
const GDA_STYLE = "<style>.gda-box{margin:1em 0}.gda-box pre{margin-bottom:.5em}.gda-btn{font:inherit;font-size:.85em;font-weight:600;padding:.45em .9em;border-radius:6px;border:1px solid #3fb950;background:#3fb95022;color:inherit;cursor:pointer}.gda-btn:disabled{opacity:.6;cursor:wait}.gda-out{white-space:pre-wrap;border-left:3px solid #3fb950}</style>";

export function markdownPage(source: string, shim: string) {
  const script = `
try {
  const { marked } = await import("https://cdn.jsdelivr.net/npm/marked@${VERSIONS.marked}/lib/marked.esm.js");
  const DOMPurify = (await import("https://cdn.jsdelivr.net/npm/dompurify@${VERSIONS.dompurify}/dist/purify.es.mjs")).default;
  const doc = document.getElementById("doc");
  doc.innerHTML = DOMPurify.sanitize(marked.parse(${json(source)}, { gfm: true }));
  const blocks = doc.querySelectorAll("pre > code.language-mermaid");
  if (blocks.length) {
    blocks.forEach((code) => { const div = document.createElement("div"); div.className = "mermaid"; div.textContent = code.textContent; code.parentElement.replaceWith(div); });
    const mermaid = (await import("https://cdn.jsdelivr.net/npm/mermaid@${VERSIONS.mermaid}/dist/mermaid.esm.min.mjs")).default;
    mermaid.initialize({ startOnLoad: false, theme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "default" });
    await mermaid.run({ querySelector: ".mermaid" });
  }
  // GenerateDepofai en el readme: los bloques \`\`\`generatedepofai se pueden probar aquí mismo.
  if (window.GenerateDepofai) {
    const AsyncFn = Object.getPrototypeOf(async function () {}).constructor;
    doc.querySelectorAll("pre > code.language-generatedepofai").forEach((code) => {
      const pre = code.parentElement;
      const box = document.createElement("div"); box.className = "gda-box";
      const btn = document.createElement("button"); btn.type = "button"; btn.className = "gda-btn"; btn.textContent = "▶ Probar con GenerateDepofai";
      const out = document.createElement("pre"); out.className = "gda-out"; out.hidden = true;
      btn.onclick = async () => {
        btn.disabled = true; out.hidden = false; out.textContent = "Pensando…";
        try {
          const value = await new AsyncFn("GenerateDepofai", code.textContent || "")(window.GenerateDepofai);
          if (typeof value === "string" && /^(https?:|data:image|blob:)/.test(value)) { out.textContent = ""; const img = document.createElement("img"); img.src = value; img.style.maxWidth = "100%"; out.appendChild(img); }
          else out.textContent = value === undefined ? "(listo, sin valor devuelto: usa return)" : typeof value === "string" ? value : JSON.stringify(value, null, 2);
        } catch (e) { out.textContent = "⚠️ " + (e && e.message || e); }
        finally { btn.disabled = false; }
      };
      pre.replaceWith(box); box.append(pre, btn, out);
    });
    window.GenerateDepofai.scan();
  }
} catch (error) { document.getElementById("doc").innerHTML = '<p class="err"></p>'; document.querySelector(".err").textContent = "Markdown: " + (error?.message || error); }`;
  return shim + DOC_STYLE + GDA_STYLE + '<article id="doc" class="doc">Cargando Markdown…</article><script type="module">' + escScript(script) + "</script>";
}

/** Ruby 3.4 real en el navegador (ruby.wasm oficial). puts/print salen en pantalla; gets usa un diálogo. */
export function rubyPage(code: string, shim: string) {
  const script = `
const out = document.getElementById("out");
const write = (t, cls) => { const s = document.createElement("span"); if (cls) s.className = cls; s.textContent = t; out.appendChild(s); };
try {
  const { DefaultRubyVM } = await import("https://cdn.jsdelivr.net/npm/@ruby/wasm-wasi@${VERSIONS.ruby}/dist/browser/+esm");
  const res = await fetch("https://cdn.jsdelivr.net/npm/@ruby/3.4-wasm-wasi@${VERSIONS.ruby}/dist/ruby+stdlib.wasm");
  const module = await WebAssembly.compileStreaming(res);
  const { vm } = await DefaultRubyVM(module);
  out.textContent = "";
  vm.eval('require "stringio"; require "js"; $stdout = StringIO.new; $stderr = StringIO.new; def gets(*); r = JS.global.call(:prompt, ""); r.typeof == "string" ? r.to_s + 10.chr : nil; end');
  let failed = null;
  try { vm.eval(${json(code)}); } catch (error) { failed = error; }
  const printed = vm.eval("$stdout.string").toString();
  const warned = vm.eval("$stderr.string").toString();
  if (printed) write(printed);
  if (warned) write(warned, "err");
  if (failed) write(String(failed?.message || failed), "err");
  if (!printed && !warned && !failed) write("✅ Ejecutado sin salida.");
} catch (error) { write("Ruby: " + (error?.message || error), "err"); }`;
  return shim + '<style>body{margin:0;background:#0d1117;color:#e6edf3;font:14px ui-monospace,monospace}#out{white-space:pre-wrap;padding:16px}.err{color:#ff7b72}</style>' +
    '<div id="out">⏳ Cargando Ruby…</div><script type="module">' + escScript(script) + "</script>";
}

/** Visor para datos: JSON (árbol), CSV (tabla), TXT/XML/LOG (texto). */
export function dataPage(file: ExtraFile, shim: string) {
  const ext = file.path.split(".").pop()?.toLowerCase() ?? "";
  const base = shim + DOC_STYLE + "<style>.doc{max-width:none}details{margin-left:14px}summary{cursor:pointer}.k{color:#7c3aed}.s{color:#059669}.n{color:#2563eb}.b{color:#d97706}</style>";
  if (ext === "json" || ext === "geojson" || ext === "webmanifest") {
    const script = `
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const view = (v, depth) => {
  if (v === null) return '<span class="b">null</span>';
  if (Array.isArray(v) || typeof v === "object") {
    const entries = Array.isArray(v) ? v.map((x, i) => [i, x]) : Object.entries(v);
    const label = Array.isArray(v) ? "Array(" + entries.length + ")" : "{" + entries.length + "}";
    return "<details" + (depth < 2 ? " open" : "") + "><summary>" + label + "</summary>" + entries.map(([k, x]) => '<div><span class="k">' + esc(k) + "</span>: " + view(x, depth + 1) + "</div>").join("") + "</details>";
  }
  const cls = typeof v === "string" ? "s" : typeof v === "number" ? "n" : "b";
  return '<span class="' + cls + '">' + esc(typeof v === "string" ? JSON.stringify(v) : v) + "</span>";
};
const doc = document.getElementById("doc");
try { doc.innerHTML = "<code>" + view(JSON.parse(${json(file.content)}), 0) + "</code>"; }
catch (error) { doc.innerHTML = '<p class="err"></p>'; doc.querySelector(".err").textContent = "JSON inválido: " + error.message; }`;
    return base + '<div id="doc" class="doc"></div><script>' + escScript(script) + "</script>";
  }
  if (/(^|\/)\.env(?:\.[\w.-]+)?$/i.test(file.path)) {
    // .env: tabla de variables con valores ocultos y cómo usarlas en el código.
    const script = `
const rows = [];
for (const raw of ${json(file.content)}.split(/\\r?\\n/)) {
  const line = raw.trim(); if (!line || line.startsWith("#")) continue;
  const m = line.match(/^(?:export\\s+)?([A-Za-z_][\\w.-]*)\\s*[=:]\\s*(.*)$/); if (!m) continue;
  rows.push([m[1], m[2].replace(/^(['"\`])([\\s\\S]*)\\1$/, "$2").replace(/\\s+#.*$/, "")]);
}
const doc = document.getElementById("doc");
const h = document.createElement("h2"); h.textContent = "Variables de entorno (" + rows.length + ")"; doc.appendChild(h);
const p = document.createElement("p"); p.textContent = "Depof las carga en la vista previa: process.env.NOMBRE en scripts y servidores, import.meta.env.VITE_… en webs Vite."; doc.appendChild(p);
const table = document.createElement("table"); const head = table.insertRow(); ["Nombre", "Valor", "Uso"].forEach((t) => { const th = document.createElement("th"); th.textContent = t; head.appendChild(th); });
for (const [k, v] of rows) { const tr = table.insertRow(); tr.insertCell().innerHTML = "<code></code>"; tr.cells[0].firstChild.textContent = k;
  const cell = tr.insertCell(); const val = document.createElement("code"); const mask = v ? "•".repeat(Math.min(12, v.length)) : "(vacío)"; val.textContent = mask; const b = document.createElement("button"); b.textContent = "Ver"; b.style.marginLeft = "8px"; b.onclick = () => { const show = val.textContent === mask; val.textContent = show ? v : mask; b.textContent = show ? "Ocultar" : "Ver"; }; cell.append(val); if (v) cell.append(b);
  tr.insertCell().textContent = /^VITE_/.test(k) ? "import.meta.env." + k : "process.env." + k; }
if (rows.length) doc.appendChild(table); else doc.insertAdjacentHTML("beforeend", "<p>Este archivo no tiene variables todavía. Escribe NOMBRE=valor en cada línea.</p>");`;
    return base + '<div id="doc" class="doc"></div><script>' + escScript(script) + "</script>";
  }
  if (ext === "csv" || ext === "tsv") {
    const script = `
try {
  const Papa = (await import("https://cdn.jsdelivr.net/npm/papaparse@${VERSIONS.papaparse}/+esm")).default;
  const { data } = Papa.parse(${json(file.content)}, { skipEmptyLines: true${ext === "tsv" ? ', delimiter: "\\t"' : ""} });
  const table = document.createElement("table");
  data.slice(0, 5000).forEach((row, i) => { const tr = table.insertRow(); row.forEach((cell) => { const td = document.createElement(i ? "td" : "th"); td.textContent = cell; tr.appendChild(td); }); });
  const doc = document.getElementById("doc"); doc.textContent = ""; doc.appendChild(table);
  if (data.length > 5000) doc.insertAdjacentHTML("beforeend", "<p>Mostrando 5000 de " + data.length + " filas.</p>");
} catch (error) { document.getElementById("doc").textContent = "CSV: " + (error?.message || error); }`;
    return base + '<div id="doc" class="doc">Cargando tabla…</div><script type="module">' + escScript(script) + "</script>";
  }
  return base + '<div class="doc"><pre></pre></div><script>document.querySelector("pre").textContent = ' + escScript(json(file.content)) + ";</script>";
}

export function isDataFile(path: string) {
  return /\.(json|jsonc|json5|ndjson|jsonl|geojson|webmanifest|csv|tsv|txt|xml|log|ya?ml|toml|ini|conf|cfg|properties|graphql|gql|sql|prisma|env\.example)$/i.test(path);
}

/** SCSS/Sass (Dart Sass oficial) y Less compilados en el navegador, con @use/@import entre archivos del espacio. */
export function stylePreprocessorScript(files: ExtraFile[]) {
  const sassFiles = files.filter((f) => /\.(scss|sass)$/i.test(f.path));
  const lessFiles = files.filter((f) => /\.less$/i.test(f.path));
  if (!sassFiles.length && !lessFiles.length) return "";
  const map = Object.fromEntries([...sassFiles, ...lessFiles].map((f) => [f.path.replace(/^\/+/, ""), f.content]));
  // Los parciales (_algo.scss) solo se compilan cuando otro archivo los importa.
  const sassEntries = sassFiles.map((f) => f.path).filter((p) => !/(^|\/)_[^/]+$/.test(p));
  const lessEntries = lessFiles.map((f) => f.path);
  const script = `
const files = ${json(map)};
const addCss = (css, from) => { const s = document.createElement("style"); s.dataset.from = from; s.textContent = css; document.head.appendChild(s); };
const showError = (from, error) => { console.error(from + ": " + (error?.message || error)); const pre = document.createElement("pre"); pre.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;max-height:40vh;overflow:auto;background:#1f0b0b;color:#fca5a5;padding:10px;border-radius:8px;font:12px ui-monospace,monospace;white-space:pre-wrap"; pre.textContent = from + ": " + (error?.message || error); document.body.appendChild(pre); };
const norm = (p) => p.split("/").reduce((a, x) => { if (x === "..") a.pop(); else if (x && x !== ".") a.push(x); return a; }, []).join("/");
const dir = (p) => p.split("/").slice(0, -1).join("/");
${sassEntries.length ? `
try {
  const sass = await import("https://esm.sh/sass@${VERSIONS.sass}");
  const find = (url, from) => {
    const raw = norm((from ? dir(from) + "/" : "") + url.replace(/^depof:/, ""));
    const name = raw.split("/").pop(); const d = dir(raw);
    const bases = [raw, (d ? d + "/" : "") + "_" + name];
    for (const b of bases) for (const ext of ["", ".scss", ".sass", ".css", "/_index.scss", "/index.scss"]) if (files[b + ext] !== undefined) return b + ext;
    return null;
  };
  for (const entry of ${json(sassEntries)}) {
    try {
      const importer = {
        canonicalize(url, ctx) { const from = ctx.containingUrl ? decodeURIComponent(ctx.containingUrl.pathname.replace(/^\\//, "")) : entry; const hit = find(url, from); return hit ? new URL("depof:/" + hit) : null; },
        load(url) { const p = decodeURIComponent(url.pathname.replace(/^\\//, "")); return { contents: files[p], syntax: p.endsWith(".sass") ? "indented" : p.endsWith(".css") ? "css" : "scss" }; },
      };
      const result = await sass.compileStringAsync(files[entry], { url: new URL("depof:/" + entry), importers: [importer], syntax: entry.endsWith(".sass") ? "indented" : "scss", style: "expanded" });
      addCss(result.css, entry);
    } catch (error) { showError(entry, error); }
  }
} catch (error) { showError("Sass", error); }` : ""}
${lessEntries.length ? `
try {
  await new Promise((ok, fail) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/less@${VERSIONS.less}/dist/less.min.js"; s.onload = ok; s.onerror = () => fail(new Error("No se pudo cargar Less")); window.less = { env: "production", logLevel: 1 }; document.head.appendChild(s); });
  const inline = (text, from, depth = 0) => depth > 8 ? text : text.replace(/@import\\s+(?:\\([^)]*\\)\\s*)?["']([^"']+)["']\\s*;/g, (m, url) => {
    const p = norm((dir(from) ? dir(from) + "/" : "") + url); const hit = [p, p + ".less"].find((x) => files[x] !== undefined);
    return hit ? inline(files[hit], hit, depth + 1) : m;
  });
  const importedOnly = new Set();
  for (const p of Object.keys(files)) if (p.endsWith(".less")) for (const m of files[p].matchAll(/@import\\s+(?:\\([^)]*\\)\\s*)?["']([^"']+)["']/g)) { const q = norm((dir(p) ? dir(p) + "/" : "") + m[1]); importedOnly.add(q); importedOnly.add(q + ".less"); }
  for (const entry of ${json(lessEntries)}) {
    if (importedOnly.has(entry)) continue;
    try { const out = await window.less.render(inline(files[entry], entry)); addCss(out.css, entry); } catch (error) { showError(entry, error); }
  }
} catch (error) { showError("Less", error); }` : ""}`;
  return '<script type="module">' + escScript(script) + "</script>";
}

const BARE = /(?:^|[\s;])(?:import|export)\s*(?:[\w*${}\s,]+from\s*)?["']([^"'./][^"']*)["']|import\(\s*["']([^"'./][^"']*)["']\s*\)/g;

/** Importmap automático: `import * as THREE from "three"` en un <script type="module"> funciona sin configurar nada. */
export function bareImportMap(html: string) {
  if (/<script[^>]+type=["']importmap["']/i.test(html)) return "";
  const names = new Set<string>();
  for (const m of html.matchAll(/<script\b[^>]*type=["']module["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    for (const im of (m[1] ?? "").matchAll(BARE)) {
      const spec = im[1] ?? im[2];
      if (!spec || /^(https?:|data:|blob:|node:)/.test(spec)) continue;
      names.add(spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0] ?? spec);
    }
  }
  if (!names.size) return "";
  const imports: Record<string, string> = {};
  for (const n of names) {
    if (/^@dimforge\/rapier[23]d$/.test(n)) { imports[n] = rapierShimUrl(n); continue; }
    const base = "https://esm.sh/" + n + (GAME_VERSIONS[n] ? "@" + GAME_VERSIONS[n] : "");
    imports[n] = base; imports[n + "/"] = base + "/";
  }
  return '<script type="importmap">' + json({ imports }) + "</script>";
}

/** Librerías que se cargan solas cuando la web las usa (versiones actuales). */
export function extraLibraryTags(source: string) {
  const tags: string[] = [];
  if (/\bhx-(?:get|post|put|patch|delete|target|swap|trigger|boost)\b/.test(source) && !/htmx(?:\.org)?(?:@[\d.]+)?\/dist|htmx\.min\.js/.test(source)) {
    tags.push(`<script src="https://cdn.jsdelivr.net/npm/htmx.org@${VERSIONS.htmx}/dist/htmx.min.js"></script>`);
  }
  if (/\bdata-bs-(?:toggle|dismiss|target|ride)\b/.test(source) && !/bootstrap(?:\.bundle)?(?:\.min)?\.js/.test(source)) {
    tags.push(`<script defer src="https://cdn.jsdelivr.net/npm/bootstrap@${VERSIONS.bootstrap}/dist/js/bootstrap.bundle.min.js"></script>`);
  }
  if (/class=["'][^"']*\bmermaid\b/.test(source) && !/mermaid(?:@[\d.]+)?\/dist/.test(source)) {
    tags.push(`<script type="module">const m=(await import("https://cdn.jsdelivr.net/npm/mermaid@${VERSIONS.mermaid}/dist/mermaid.esm.min.mjs")).default;m.initialize({startOnLoad:false});await m.run({querySelector:".mermaid"});</script>`);
  }
  tags.push(...gameGlobalTags(source));
  // jQuery, Chart.js, D3, Leaflet, Shoelace, Ionic, DaisyUI, PyScript… (ver previewMore.ts).
  const more = moreLibraryTags(source);
  if (more) tags.push(more);
  return tags.join("\n");
}

const jsd = (path: string) => `<script src="https://cdn.jsdelivr.net/npm/${path}"></script>`;
const GSAP_PLUGINS = ["ScrollTrigger", "ScrollToPlugin", "Draggable", "Flip", "MotionPathPlugin", "TextPlugin", "Observer", "SplitText", "CustomEase", "ScrollSmoother", "DrawSVGPlugin", "MorphSVGPlugin", "InertiaPlugin", "Physics2DPlugin"];

/** Scripts clásicos que usan la variable global (Phaser, THREE, PIXI, Matter, gsap) sin cargar la librería: se carga sola. */
export function gameGlobalTags(source: string) {
  const tags: string[] = [];
  const has = (re: RegExp) => re.test(source);
  const imported = (name: string) => new RegExp(`(?:from|import)\\s*\\(?\\s*["']${name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}(?:/[^"']*)?["']`).test(source);
  const loaded = (re: RegExp) => new RegExp(`<script[^>]+src=["'][^"']*${re.source}`, "i").test(source);
  if (has(/\bPhaser\.(?:Game|Scene|AUTO|WEBGL|CANVAS|Physics|Math|Scale|Input|GameObjects|Types|Display|Geom|Tweens|Utils)\b/) && !imported("phaser") && !loaded(/phaser/)) {
    tags.push(jsd(`phaser@${GAME_VERSIONS["phaser"]}/dist/phaser.min.js`));
  }
  // three.js dejó de publicar build/three.min.js (global THREE) en la r160: es la última versión con variable global.
  if (has(/\bTHREE\.[A-Z]/) && !imported("three") && !loaded(/three(?:@[\w.]+)?\/build/)) tags.push(jsd("three@0.160.0/build/three.min.js"));
  if (has(/\bPIXI\.[A-Za-z]/) && !imported("pixi.js") && !loaded(/pixi/)) tags.push(jsd(`pixi.js@${GAME_VERSIONS["pixi.js"]}/dist/pixi.min.js`));
  if (has(/\bMatter\.(?:Engine|World|Bodies|Body|Composite|Runner|Render|Events|Mouse|MouseConstraint|Constraint|Vector|Query|Common|Composites)\b/) && !imported("matter-js") && !loaded(/matter/)) {
    tags.push(jsd(`matter-js@${GAME_VERSIONS["matter-js"]}/build/matter.min.js`));
  }
  if (has(/\bgsap\.(?:to|from|fromTo|set|timeline|registerPlugin|utils|context|matchMedia|quickTo|ticker|defaults)\b/) && !imported("gsap") && !loaded(/gsap/)) {
    tags.push(jsd(`gsap@${GAME_VERSIONS["gsap"]}/dist/gsap.min.js`));
    for (const plugin of GSAP_PLUGINS) if (new RegExp(`\\b${plugin}\\b`).test(source)) tags.push(jsd(`gsap@${GAME_VERSIONS["gsap"]}/dist/${plugin}.min.js`));
  }
  // PlayCanvas (3D), Planck.js (Box2D), Tween.js, lil-gui, Stats.js y Cannon (global CANNON, última versión con script clásico).
  if (has(/\bpc\.(?:Application|Entity|Color|Vec3|Quat|StandardMaterial|FILLMODE_\w+|RESOLUTION_\w+|Mouse|Keyboard|TouchDevice|createScript)\b/) && !imported("playcanvas") && !loaded(/playcanvas/)) {
    tags.push(jsd(`playcanvas@${GAME_VERSIONS["playcanvas"]}/build/playcanvas.min.js`));
  }
  if (has(/\bplanck\.(?:World|Vec2|Box|Circle|Edge|Polygon|Chain|Testbed)\b/) && !imported("planck") && !loaded(/planck/)) tags.push(jsd(`planck@${GAME_VERSIONS["planck"]}/dist/planck.min.js`));
  if (has(/\bTWEEN\.(?:Tween|Easing|Group|update|Interpolation)\b/) && !imported("@tweenjs/tween.js") && !loaded(/tween/)) tags.push(jsd(`@tweenjs/tween.js@${GAME_VERSIONS["@tweenjs/tween.js"]}/dist/tween.umd.js`));
  if (has(/\bnew\s+lil\.GUI\b/) && !imported("lil-gui") && !loaded(/lil-gui/)) tags.push(jsd(`lil-gui@${GAME_VERSIONS["lil-gui"]}/dist/lil-gui.umd.min.js`));
  if (has(/\bnew\s+Stats\s*\(\s*\)/) && !has(/\b(?:class|function)\s+Stats\b/) && !imported("stats.js") && !loaded(/stats(?:\.min)?\.js/)) tags.push(jsd(`stats.js@${GAME_VERSIONS["stats.js"]}/build/stats.min.js`));
  if (has(/\bCANNON\.(?:World|Body|Vec3|Box|Sphere|Plane|Material|ContactMaterial|NaiveBroadphase|SAPBroadphase)\b/) && !imported("cannon-es") && !loaded(/cannon/)) tags.push(jsd("cannon@0.6.2/build/cannon.min.js"));
  return tags;
}

/** Tailwind 4 (sintaxis nueva: @import "tailwindcss", @theme, @utility) en webs HTML. */
export function usesTailwind4(css: string) {
  return /@import\s+["']tailwindcss["']|@theme\b|@utility\b|@custom-variant\b/.test(css);
}
