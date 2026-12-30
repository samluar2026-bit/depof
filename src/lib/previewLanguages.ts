// Más lenguajes en la vista previa de Depof, todos ejecutados de verdad en el navegador (WebAssembly/compiladores oficiales):
// PHP 8 (php-wasm), Lua 5.4 (wasmoon), SQL/SQLite (sql.js) y CoffeeScript 2.

const json = (value: unknown) => JSON.stringify(value).replace(/<\//g, "<\\/");
const escScript = (code: string) => code.replace(/<\/script/gi, "<\\/script");

export const LANGUAGE_VERSIONS = { php: "0.2.0", wasmoon: "1.16.0", sqljs: "1.13.0", coffee: "2.7.0" } as const;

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

/** Elige el lenguaje por la extensión del archivo. */
export function languagePage(path: string, code: string, shim: string): string | null {
  const p = path.toLowerCase();
  if (p.endsWith(".php")) return phpPage(code, shim);
  if (p.endsWith(".lua")) return luaPage(code, shim);
  if (p.endsWith(".sql")) return sqlPage(code, shim);
  if (p.endsWith(".coffee")) return coffeePage(code, shim);
  return null;
}

export const LANGUAGE_FILE = /\.(php|lua|sql|coffee)$/i;
