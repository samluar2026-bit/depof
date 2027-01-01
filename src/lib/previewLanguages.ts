// Más lenguajes en la vista previa de Depof, todos ejecutados de verdad en el navegador (WebAssembly/compiladores oficiales):
// PHP 8 (php-wasm), Lua 5.4 (wasmoon), SQL/SQLite (sql.js), CoffeeScript 2, Graphviz (.dot), Scheme (.scm) y Brainfuck (.bf).

const json = (value: unknown) => JSON.stringify(value).replace(/<\//g, "<\\/");
const escScript = (code: string) => code.replace(/<\/script/gi, "<\\/script");

export const LANGUAGE_VERSIONS = { php: "0.2.0", wasmoon: "1.16.0", sqljs: "1.13.0", coffee: "2.7.0", viz: "3.32.0", biwa: "0.8.3" } as const;

const CONSOLE_STYLE = '<style>body{margin:0;background:#0d1117;color:#e6edf3;font:14px ui-monospace,monospace}#out{white-space:pre-wrap;padding:16px}.err{color:#ff7b72}table{border-collapse:collapse;margin:8px 0 16px;font:13px ui-monospace,monospace}th,td{border:1px solid #30363d;padding:4px 10px;text-align:left}th{background:#161b22;color:#7ee787}.q{color:#8b949e;margin-top:10px}</style>';
const CONSOLE_HELPERS = `const out = document.getElementById("out");
const write = (t, cls) => { const s = document.createElement("span"); if (cls) s.className = cls; s.textContent = t; out.appendChild(s); };`;

function consolePage(shim: string, label: string, script: string) {
  return shim + CONSOLE_STYLE + '<div id="out">⏳ Cargando ' + label + '…</div><script type="module">' + escScript(CONSOLE_HELPERS + script) + "</script>";
}

/** PHP 8 real: la salida del script se muestra como página web (HTML), igual que en un servidor PHP. */
export function phpPage(code: string, shim: string) {
  const script = `
try {
  const { PhpWeb } = await import("https://cdn.jsdelivr.net/npm/php-wasm@${LANGUAGE_VERSIONS.php}/PhpWeb.mjs");
  const php = new PhpWeb();
  let html = "", errors = "";
  php.addEventListener("output", (e) => { html += e.detail.join(""); });
  php.addEventListener("error", (e) => { errors += e.detail.join(""); });
  await new Promise((resolve) => php.addEventListener("ready", resolve, { once: true }));
  const exit = await php.run(${json(code)});
  if (html.trim()) { document.open(); document.write(html + (errors.trim() ? '<pre style="color:#b91c1c;white-space:pre-wrap">' + errors.replace(/[&<]/g, (c) => c === "&" ? "&amp;" : "&lt;") + "</pre>" : "")); document.close(); }
  else { out.textContent = ""; if (errors) write(errors, "err"); else write(exit ? "PHP terminó con código " + exit : "✅ Ejecutado sin salida."); }
} catch (error) { out.textContent = ""; write("PHP: " + (error?.message || error), "err"); }`;
  return consolePage(shim, "PHP", script);
}

/** Lua 5.4 real (wasmoon). print sale en pantalla; io.read usa un diálogo. */
export function luaPage(code: string, shim: string) {
  const script = `
try {
  const { LuaFactory } = await import("https://esm.sh/wasmoon@${LANGUAGE_VERSIONS.wasmoon}");
  const lua = await new LuaFactory().createEngine();
  out.textContent = "";
  let printed = false;
  lua.global.set("print", (...args) => { printed = true; write(args.map((a) => a === null || a === undefined ? "nil" : String(a)).join("\\t") + "\\n"); });
  lua.global.set("__depof_prompt", (m) => window.prompt(m ?? "") ?? null);
  await lua.doString("io = io or {}; io.read = function() return __depof_prompt('') end; io.write = function(...) print(table.concat({...})) end");
  try { await lua.doString(${json(code)}); } catch (error) { printed = true; write(String(error?.message || error), "err"); }
  finally { lua.global.close(); }
  if (!printed) write("✅ Ejecutado sin salida.");
} catch (error) { write("Lua: " + (error?.message || error), "err"); }`;
  return consolePage(shim, "Lua", script);
}

/** SQL con SQLite real (sql.js): ejecuta todas las sentencias y muestra cada resultado como tabla. */
export function sqlPage(code: string, shim: string) {
  const script = `
try {
  const base = "https://cdn.jsdelivr.net/npm/sql.js@${LANGUAGE_VERSIONS.sqljs}/dist/";
  await new Promise((resolve, reject) => { const s = document.createElement("script"); s.src = base + "sql-wasm.js"; s.onload = resolve; s.onerror = () => reject(new Error("No se pudo cargar SQLite")); document.head.appendChild(s); });
  const SQL = await window.initSqlJs({ locateFile: (f) => base + f });
  const db = new SQL.Database();
  out.textContent = "";
  let results;
  try { results = db.exec(${json(code)}); } catch (error) { write("SQL: " + (error?.message || error), "err"); results = []; }
  results.forEach((r, i) => {
    const q = document.createElement("div"); q.className = "q"; q.textContent = "Resultado " + (i + 1) + " · " + r.values.length + " filas"; out.appendChild(q);
    const t = document.createElement("table"); const head = t.insertRow(); r.columns.forEach((c) => { const th = document.createElement("th"); th.textContent = c; head.appendChild(th); });
    r.values.slice(0, 2000).forEach((row) => { const tr = t.insertRow(); row.forEach((v) => { tr.insertCell().textContent = v === null ? "NULL" : String(v); }); });
    out.appendChild(t);
  });
  if (!results.length && !out.textContent) write("✅ SQL ejecutado. Añade un SELECT para ver resultados.");
} catch (error) { write("SQL: " + (error?.message || error), "err"); }`;
  return consolePage(shim, "SQLite", script);
}

/** CoffeeScript 2: se compila a JavaScript y se ejecuta; console.log sale en pantalla. */
export function coffeePage(code: string, shim: string) {
  const script = `
try {
  await new Promise((resolve, reject) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/coffeescript@${LANGUAGE_VERSIONS.coffee}/lib/coffeescript-browser-compiler-legacy/coffeescript.js"; s.onload = resolve; s.onerror = () => reject(new Error("No se pudo cargar CoffeeScript")); document.head.appendChild(s); });
  out.textContent = "";
  let printed = false;
  const log = console.log.bind(console);
  console.log = (...a) => { printed = true; write(a.map((v) => typeof v === "string" ? v : JSON.stringify(v)).join(" ") + "\\n"); log(...a); };
  const js = window.CoffeeScript.compile(${json(code)}, { bare: true });
  try { new Function(js)(); } catch (error) { printed = true; write(String(error?.message || error), "err"); }
  if (!printed) write("✅ Ejecutado sin salida.");
} catch (error) { write("CoffeeScript: " + (error?.message || error), "err"); }`;
  return consolePage(shim, "CoffeeScript", script);
}

/** Graphviz (.dot/.gv): dibuja el diagrama como SVG real con Viz.js (WebAssembly). */
export function dotPage(code: string, shim: string) {
  const script = `
try {
  const { instance } = await import("https://cdn.jsdelivr.net/npm/@viz-js/viz@${LANGUAGE_VERSIONS.viz}/+esm");
  const viz = await instance();
  out.textContent = "";
  document.body.style.background = "#fff"; out.style.color = "#111";
  try { const svg = viz.renderSVGElement(${json(code)}); svg.style.maxWidth = "100%"; svg.style.height = "auto"; out.appendChild(svg); }
  catch (error) { write("Graphviz: " + (error?.message || error), "err"); }
} catch (error) { write("Graphviz: " + (error?.message || error), "err"); }`;
  return consolePage(shim, "Graphviz", script);
}

/** Scheme (.scm) con BiwaScheme: display y newline salen en pantalla. */
export function schemePage(code: string, shim: string) {
  const script = `
try {
  await new Promise((resolve, reject) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/biwascheme@${LANGUAGE_VERSIONS.biwa}/release/biwascheme-min.js"; s.onload = resolve; s.onerror = () => reject(new Error("No se pudo cargar Scheme")); document.head.appendChild(s); });
  out.textContent = "";
  const B = window.BiwaScheme; let printed = false;
  B.Port.current_output = new B.Port.CustomOutput((t) => { printed = true; write(String(t)); });
  const it = new B.Interpreter((e) => { printed = true; write(String(e?.message || e) + "\\n", "err"); });
  const result = await new Promise((resolve) => { const r = it.evaluate(${json(code)}, resolve); if (r !== undefined && !(r instanceof B.Pause)) resolve(r); });
  if (result !== undefined && result !== B.undef) { printed = true; write("\\n⇒ " + B.to_write(result)); }
  if (!printed) write("✅ Ejecutado sin salida.");
} catch (error) { write("Scheme: " + (error?.message || error), "err"); }`;
  return consolePage(shim, "Scheme", script);
}

/** Brainfuck (.bf): intérprete propio con 30 000 celdas; ',' pide la entrada una vez. */
export function brainfuckPage(code: string, shim: string) {
  const script = `
out.textContent = "";
try {
  const src = ${json(code)}.replace(/[^<>+\\-.,\\[\\]]/g, ""), jump = new Map(), stack = [];
  for (let i = 0; i < src.length; i++) { if (src[i] === "[") stack.push(i); else if (src[i] === "]") { if (!stack.length) throw new Error("']' sin su '['"); const j = stack.pop(); jump.set(i, j); jump.set(j, i); } }
  if (stack.length) throw new Error("'[' sin cerrar");
  const mem = new Uint8Array(30000); let p = 0, ip = 0, steps = 0, input = null, ii = 0, text = "";
  while (ip < src.length) {
    if (++steps > 50000000) throw new Error("Demasiados pasos (¿bucle infinito?)");
    const c = src[ip];
    if (c === ">") p = (p + 1) % 30000; else if (c === "<") p = (p + 29999) % 30000;
    else if (c === "+") mem[p]++; else if (c === "-") mem[p]--;
    else if (c === ".") text += String.fromCharCode(mem[p]);
    else if (c === ",") { if (input === null) input = window.prompt("Entrada para Brainfuck") ?? ""; mem[p] = ii < input.length ? input.charCodeAt(ii++) : 0; }
    else if (c === "[" && !mem[p]) ip = jump.get(ip); else if (c === "]" && mem[p]) ip = jump.get(ip);
    ip++;
  }
  write(text || "✅ Ejecutado sin salida.");
} catch (error) { write("Brainfuck: " + (error?.message || error), "err"); }`;
  return consolePage(shim, "Brainfuck", script);
}

/** Elige el lenguaje por la extensión del archivo. */
export function languagePage(path: string, code: string, shim: string): string | null {
  const p = path.toLowerCase();
  if (p.endsWith(".php")) return phpPage(code, shim);
  if (p.endsWith(".lua")) return luaPage(code, shim);
  if (p.endsWith(".sql")) return sqlPage(code, shim);
  if (p.endsWith(".coffee")) return coffeePage(code, shim);
  if (p.endsWith(".dot") || p.endsWith(".gv")) return dotPage(code, shim);
  if (p.endsWith(".scm") || p.endsWith(".ss")) return schemePage(code, shim);
  if (p.endsWith(".bf")) return brainfuckPage(code, shim);
  return null;
}

export const LANGUAGE_FILE = /\.(php|lua|sql|coffee|dot|gv|scm|ss|bf)$/i;
