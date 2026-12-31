// «Ejecutar pruebas» de Depof: pruebas reales de la web del espacio, todas en el navegador.
//  1. Compilar como Vite: cada JS/TS/JSX/TSX/CSS (y los <script> dentro del HTML) pasa por esbuild,
//     el mismo compilador que usa Vite. JSON se valida con JSON.parse.
//  2. Referencias: los src/href locales del HTML apuntan a archivos que existen.
//  3. Ejecutar la web en PC y móvil: errores de JavaScript, promesas sin capturar, console.error,
//     recursos que no cargan y pantalla en blanco (ver probeScript).
//  4. Tus pruebas: archivos *.test.* / *.spec.* con describe/it/test/expect (API de Vitest).
export type TestFile = { path: string; content: string };
export type TestIssue = { test: string; file: string; error: string };
export type RuntimeEvent = { kind: "error" | "console" | "resource" | "fetch" | "loaded"; msg: string; frame: string };

const ESBUILD = "0.25.5";
type Esbuild = {
  transform: (code: string, options: Record<string, unknown>) => Promise<{ code: string; warnings: unknown[] }>;
  build: (options: Record<string, unknown>) => Promise<{ outputFiles?: { text: string }[] }>;
};
let esbuildReady: Promise<Esbuild> | null = null;
export function loadEsbuild(): Promise<Esbuild> {
  esbuildReady ??= (async () => {
    const mod = await import(/* @vite-ignore */ `https://esm.sh/esbuild-wasm@${ESBUILD}?bundle`);
    const esbuild = (typeof mod.initialize === "function" ? mod : mod.default) as Esbuild & { initialize: (o: Record<string, unknown>) => Promise<void> };
    try { await esbuild.initialize({ wasmURL: `https://unpkg.com/esbuild-wasm@${ESBUILD}/esbuild.wasm` }); }
    catch (e) { if (!/more than once/i.test(String(e))) throw e; }
    return esbuild;
  })();
  esbuildReady.catch(() => { esbuildReady = null; });
  return esbuildReady;
}

const skip = (path: string) => /(^|\/)(\.depof|node_modules|dist|\.git)\//.test(path) || path.startsWith(".depof/");
const ext = (path: string) => path.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
const LOADERS: Record<string, string> = { js: "js", mjs: "js", cjs: "js", jsx: "jsx", ts: "ts", mts: "ts", cts: "ts", tsx: "tsx", css: "css" };

/** Archivos de código del espacio que se pueden probar. */
export const testableFiles = (files: TestFile[]) => files.filter((f) => !skip(f.path) && (LOADERS[ext(f.path)] || ["json", "html", "htm", "html5"].includes(ext(f.path))));

function esbuildMessage(e: unknown) {
  const err = e as { errors?: { text: string; location?: { line: number; column: number; lineText?: string } | null }[] };
  const first = err?.errors?.[0];
  if (!first) return String((e as Error)?.message ?? e);
  return first.location ? `Línea ${first.location.line}:${first.location.column + 1} — ${first.text}` : first.text;
}

/** Paso 1: compila cada archivo como lo haría Vite (esbuild). */
export async function compileCheck(files: TestFile[], esbuild: Esbuild): Promise<TestIssue[]> {
  const issues: TestIssue[] = [];
  for (const file of testableFiles(files)) {
    const e = ext(file.path);
    if (e === "json") {
      if (!file.content.trim()) continue;
      try { JSON.parse(file.content); } catch (err) { issues.push({ test: "Compilar", file: file.path, error: `JSON no válido: ${(err as Error).message}` }); }
      continue;
    }
    if (["html", "htm", "html5"].includes(e)) {
      // Los <script> escritos dentro del HTML también se compilan.
      const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
      let m: RegExpExecArray | null;
      while ((m = re.exec(file.content))) {
        const attrs = m[1] ?? "", code = m[2] ?? "";
        if (/\bsrc\s*=/i.test(attrs) || !code.trim()) continue;
        const type = attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i)?.[1]?.toLowerCase() ?? "";
        const loader = !type || type === "module" || type.includes("javascript") ? "js" : type === "text/babel" || type === "text/jsx" ? "jsx" : type === "text/typescript" ? "ts" : "";
        if (!loader) continue;
        const line = file.content.slice(0, m.index).split("\n").length;
        try { await esbuild.transform(code, { loader, format: type === "module" ? "esm" : undefined, logLevel: "silent" }); }
        catch (err) { issues.push({ test: "Compilar", file: `${file.path} (<script> de la línea ${line})`, error: esbuildMessage(err) }); }
      }
      continue;
    }
    if (!file.content.trim()) continue;
    try { await esbuild.transform(file.content, { loader: LOADERS[e], jsx: "automatic", logLevel: "silent", sourcefile: file.path }); }
    catch (err) { issues.push({ test: "Compilar", file: file.path, error: esbuildMessage(err) }); }
  }
  return issues;
}

const norm = (path: string) => {
  const out: string[] = [];
  for (const part of path.split("/")) { if (!part || part === ".") continue; if (part === "..") out.pop(); else out.push(part); }
  return out.join("/");
};
const dir = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "");

/** Paso 2: src/href locales del HTML que apuntan a archivos que no existen. */
export function referenceCheck(files: TestFile[]): TestIssue[] {
  const paths = new Set(files.map((f) => f.path.replace(/^\/+/, "")));
  const has = (p: string) => paths.has(p) || paths.has(`public/${p}`) || paths.has(`${p}/index.html`) || paths.has(`${p}.html`);
  const issues: TestIssue[] = [];
  for (const file of files) {
    if (skip(file.path) || !["html", "htm", "html5"].includes(ext(file.path))) continue;
    const re = /<(?:script|link|img|source|video|audio|iframe)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"'#?]+)[^"']*["']/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(file.content))) {
      const raw = (m[1] ?? "").trim();
      if (!raw || /^(?:[a-z][a-z0-9+.-]*:|\/\/|\$\{|\{\{)/i.test(raw)) continue;
      const target = raw.startsWith("/") ? norm(raw) : norm(dir(file.path) + raw);
      if (target && !has(target)) issues.push({ test: "Referencias", file: file.path, error: `No existe «${raw}»` });
    }
  }
  return issues;
}

/** Script que se pone al principio de la web en la prueba: avisa a Depof de cada error. */
export function probeScript(token: string, frame: string) {
  return `<script>(function(){var T=${JSON.stringify(token)},F=${JSON.stringify(frame)};function s(k,m){try{parent.postMessage({depofTest:T,frame:F,kind:k,msg:String(m).slice(0,400)},"*")}catch(_){}}
addEventListener("error",function(e){var t=e.target;if(t&&t!==window&&t.tagName){s("resource",(t.tagName.toLowerCase())+" "+(t.currentSrc||t.src||t.href||""));return}s("error",(e.message||"Error")+(e.lineno?" (línea "+e.lineno+")":""))},true);
addEventListener("unhandledrejection",function(e){var r=e.reason;s("error","Promesa sin capturar: "+(r&&r.message||r))});
var ce=console.error;console.error=function(){try{s("console",[].map.call(arguments,function(a){return a&&a.message?a.message:typeof a==="object"?JSON.stringify(a):String(a)}).join(" "))}catch(_){}return ce.apply(console,arguments)};
var f=window.fetch;if(f)window.fetch=function(i){var u=String(i&&i.url||i),h;try{h=new URL(u,location.href).host||"esta web"}catch(_){h="esta web"}return f.apply(this,arguments).then(function(r){s("fetch",h+"|"+r.status);return r},function(e){s("fetch",h+"|0");throw e})};
addEventListener("load",function(){setTimeout(function(){var b=document.body;s("loaded",b?((b.innerText||"").trim().length+b.querySelectorAll("img,canvas,svg,video,iframe,input,button").length):0)},900)});})();</script>`;
}

/** Pone algo al principio de una página sin romper su <!doctype html>. */
export function prependHtml(prefix: string, html: string) {
  const m = html.match(/^\s*<!doctype[^>]*>/i);
  return m ? m[0] + prefix + html.slice(m[0].length) : prefix + html;
}

/** Convierte lo que pasó al ejecutar la web en problemas de la tabla. */
export function runtimeIssues(events: RuntimeEvent[], frames: string[]): TestIssue[] {
  const issues: TestIssue[] = [];
  const seen = new Set<string>();
  for (const ev of events) {
    if (ev.kind === "fetch" || ev.kind === "loaded") continue;
    const error = ev.kind === "resource" ? `No cargó: ${ev.msg}` : ev.kind === "console" ? `console.error: ${ev.msg}` : ev.msg;
    const key = ev.frame + error;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push({ test: `Ejecutar web (${ev.frame})`, file: "vista previa", error });
  }
  for (const frame of frames) {
    const loaded = events.filter((e) => e.kind === "loaded" && e.frame === frame);
    if (!loaded.length) issues.push({ test: `Ejecutar web (${frame})`, file: "vista previa", error: "La web no terminó de cargar a tiempo." });
    else if (loaded.every((e) => Number(e.msg) === 0)) issues.push({ test: `Ejecutar web (${frame})`, file: "vista previa", error: "La página quedó en blanco." });
  }
  return issues;
}

/** Peticiones de red que hizo la web durante la prueba, por servidor. */
export function requestsByHost(events: RuntimeEvent[]) {
  const map = new Map<string, { host: string; ok: number; fail: number }>();
  for (const ev of events) {
    if (ev.kind !== "fetch") continue;
    const [host, status] = [ev.msg.slice(0, ev.msg.lastIndexOf("|")), Number(ev.msg.slice(ev.msg.lastIndexOf("|") + 1))];
    const row = map.get(host) ?? { host, ok: 0, fail: 0 };
    if (status >= 200 && status < 400) row.ok++; else row.fail++;
    map.set(host, row);
  }
  return [...map.values()].sort((a, b) => b.ok + b.fail - (a.ok + a.fail));
}

/** Conectores que usa el código del espacio, con cuántas veces aparece en cada archivo. */
const CONNECTORS: { name: string; color: string; re: RegExp }[] = [
  { name: "Base de datos Depof", color: "#3b82f6", re: /depof\.db\.|\/rest\/v1\//g },
  { name: "Depof Auth", color: "#8b5cf6", re: /depof\.auth\b/g },
  { name: "Edge Functions", color: "#10b981", re: /depof-edge-run|\/functions\/v1\//g },
  { name: "Supabase", color: "#22c55e", re: /supabase\.co|createClient\(/g },
  { name: "Firebase", color: "#f59e0b", re: /firebase(?:app|io|\.google)?/gi },
  { name: "Stripe", color: "#635bff", re: /stripe/gi },
  { name: "IA", color: "#ec4899", re: /chatdepofAi|useChat|useCompletion|\/api\/chat|\/v1\/chat\/completions/g },
  { name: "CORS de Depof", color: "#06b6d4", re: /depof\.lovable\.app\/cors/g },
  { name: "Proxy de Depof", color: "#0ea5e9", re: /\/api\/public\/proxy/g },
  { name: "APIs externas", color: "#f97316", re: /(?:fetch|axios\.\w+|axios)\(\s*["'`]https?:\/\//g },
  { name: "TinyFish", color: "#14b8a6", re: /tinyfish/gi },
];
export function connectorsInCode(files: TestFile[]) {
  const code = files.filter((f) => !skip(f.path) && !/\.(png|jpe?g|gif|webp|svg|ico|mp3|mp4|woff2?)$/i.test(f.path));
  return CONNECTORS.map((c) => {
    const perFile = code.map((f) => ({ path: f.path, count: (f.content.match(c.re) ?? []).length })).filter((x) => x.count > 0);
    return { name: c.name, color: c.color, total: perFile.reduce((s, x) => s + x.count, 0), perFile };
  }).filter((c) => c.total > 0);
}

/** Duración natural de la rueda: más tiempo cuanto más pesa la web (de 3 a 14 s). */
export const wheelSeconds = (bytes: number) => Math.min(14, Math.max(3, Math.round((2 + bytes / 150_000) * 10) / 10));

/** Paso 4: pruebas del usuario (*.test.* / *.spec.*) con la API de Vitest. */
export const userTestFiles = (files: TestFile[]) => files.filter((f) => !skip(f.path) && /\.(test|spec)\.(m?[jt]sx?)$/i.test(f.path));

const VITEST_SHIM = `const g = globalThis.__depofTest;
export const describe = g.describe, it = g.it, test = g.test, expect = g.expect, beforeEach = g.beforeEach, afterEach = g.afterEach, beforeAll = g.beforeAll, afterAll = g.afterAll, vi = g.vi;
export default { describe, it, test, expect };`;

export async function bundleUserTest(file: TestFile, files: TestFile[], esbuild: Esbuild): Promise<string> {
  const byPath = new Map(files.map((f) => [f.path.replace(/^\/+/, ""), f.content]));
  const find = (p: string) => {
    for (const c of [p, ...["ts", "tsx", "js", "jsx", "mjs"].map((e) => `${p}.${e}`), ...["ts", "tsx", "js", "jsx"].map((e) => `${p}/index.${e}`)]) if (byPath.has(c)) return c;
    return null;
  };
  const result = await esbuild.build({
    stdin: { contents: file.content, sourcefile: file.path, loader: LOADERS[ext(file.path)] ?? "ts", resolveDir: "/" + dir(file.path) },
    bundle: true, write: false, format: "esm", jsx: "automatic", logLevel: "silent", platform: "browser",
    plugins: [{
      name: "depof-space",
      setup(build: { onResolve: (o: { filter: RegExp }, cb: (a: { path: string; resolveDir: string; importer: string }) => unknown) => void; onLoad: (o: { filter: RegExp; namespace?: string }, cb: (a: { path: string; namespace: string }) => unknown) => void }) {
        build.onResolve({ filter: /^(vitest|@jest\/globals)$/ }, () => ({ path: "vitest", namespace: "depof-vitest" }));
        build.onResolve({ filter: /^\.{0,2}\// }, (a) => {
          const base = a.importer && a.importer !== "<stdin>" ? dir(a.importer.replace(/^\//, "")) : dir(file.path);
          const target = a.path.startsWith("/") ? norm(a.path) : norm(base + a.path);
          const found = find(target);
          if (!found) return { errors: [{ text: `No existe el archivo «${a.path}»` }] };
          return { path: "/" + found, namespace: "depof" };
        });
        build.onResolve({ filter: /^[^./]/ }, (a) => ({ path: `https://esm.sh/${a.path}`, external: true }));
        build.onLoad({ filter: /.*/, namespace: "depof-vitest" }, () => ({ contents: VITEST_SHIM, loader: "js" }));
        build.onLoad({ filter: /.*/, namespace: "depof" }, (a) => {
          const p = a.path.replace(/^\//, "");
          const e = ext(p);
          if (e === "css") return { contents: "", loader: "js" };
          if (e === "json") return { contents: byPath.get(p) ?? "{}", loader: "json" };
          return { contents: byPath.get(p) ?? "", loader: LOADERS[e] ?? "js", resolveDir: "/" + dir(p) };
        });
      },
    }],
  });
  return result.outputFiles?.[0]?.text ?? "";
}

/** Página que ejecuta una prueba empaquetada y manda el resultado a Depof. */
export function userTestPage(token: string, file: string, bundle: string) {
  const harness = `(function(){var T=${JSON.stringify(token)},FILE=${JSON.stringify(file)};var tests=[],stack=[],be=[],ae=[],ba=[],aa=[];
function name(n){return stack.concat([n]).join(" › ")}
function describe(n,fn){stack.push(n);try{fn()}finally{stack.pop()}}
function test(n,fn){tests.push({name:name(n),fn:fn})}
test.skip=function(){};test.only=test;test.todo=function(){};describe.skip=function(){};describe.only=describe;
function fmt(v){try{return typeof v==="string"?JSON.stringify(v):typeof v==="function"?"función":JSON.stringify(v)}catch(_){return String(v)}}
function eq(a,b){if(Object.is(a,b))return true;if(a&&b&&typeof a==="object"&&typeof b==="object"){if(Array.isArray(a)!==Array.isArray(b))return false;var ka=Object.keys(a),kb=Object.keys(b);if(ka.length!==kb.length)return false;return ka.every(function(k){return eq(a[k],b[k])})}return false}
function expect(v){function make(not){var m={};function ok(pass,msg){if(pass===not)throw new Error((not?"No se esperaba: ":"")+msg)}
m.toBe=function(x){ok(Object.is(v,x),"se esperaba "+fmt(x)+" y llegó "+fmt(v))};
m.toEqual=m.toStrictEqual=function(x){ok(eq(v,x),"se esperaba "+fmt(x)+" y llegó "+fmt(v))};
m.toBeTruthy=function(){ok(!!v,fmt(v)+" no es verdadero")};m.toBeFalsy=function(){ok(!v,fmt(v)+" no es falso")};
m.toBeNull=function(){ok(v===null,fmt(v)+" no es null")};m.toBeUndefined=function(){ok(v===undefined,fmt(v)+" no es undefined")};m.toBeDefined=function(){ok(v!==undefined,"es undefined")};
m.toContain=function(x){ok(v!=null&&v.indexOf(x)>=0,fmt(v)+" no contiene "+fmt(x))};m.toHaveLength=function(n){ok(v!=null&&v.length===n,"largo "+(v&&v.length)+", se esperaba "+n)};
m.toMatch=function(r){ok(typeof r==="string"?String(v).indexOf(r)>=0:r.test(String(v)),fmt(v)+" no coincide con "+r)};
m.toBeGreaterThan=function(n){ok(v>n,v+" no es mayor que "+n)};m.toBeLessThan=function(n){ok(v<n,v+" no es menor que "+n)};
m.toBeGreaterThanOrEqual=function(n){ok(v>=n,v+" no es ≥ "+n)};m.toBeLessThanOrEqual=function(n){ok(v<=n,v+" no es ≤ "+n)};
m.toBeCloseTo=function(n,d){ok(Math.abs(v-n)<Math.pow(10,-(d==null?2:d))/2,v+" no es cercano a "+n)};
m.toBeInstanceOf=function(c){ok(v instanceof c,"no es instancia de "+(c&&c.name))};m.toHaveProperty=function(k){ok(v!=null&&k in Object(v),"no tiene la propiedad "+k)};
m.toThrow=function(t){var threw=false,err;try{v()}catch(e){threw=true;err=e}ok(threw&&(!t||String(err&&err.message).indexOf(t)>=0),"se esperaba que lanzara un error")};
return m}var r=make(false);r.not=make(true);r.resolves={toBe:function(x){return Promise.resolve(v).then(function(y){expect(y).toBe(x)})},toEqual:function(x){return Promise.resolve(v).then(function(y){expect(y).toEqual(x)})}};return r}
function fn(impl){var f=function(){f.mock.calls.push([].slice.call(arguments));return impl?impl.apply(this,arguments):undefined};f.mock={calls:[]};return f}
globalThis.__depofTest={describe:describe,it:test,test:test,expect:expect,beforeEach:function(f){be.push(f)},afterEach:function(f){ae.push(f)},beforeAll:function(f){ba.push(f)},afterAll:function(f){aa.push(f)},vi:{fn:fn}};
Object.assign(globalThis,{describe:describe,it:test,test:test,expect:expect});
function send(d){d.depofTest=T;d.file=FILE;parent.postMessage(d,"*")}
addEventListener("error",function(e){send({kind:"crash",msg:e.message||"Error"})});
globalThis.__depofRun=async function(){var results=[];for(var f of ba)await f();for(var t of tests){try{for(var b of be)await b();await Promise.race([Promise.resolve().then(t.fn),new Promise(function(_,rej){setTimeout(function(){rej(new Error("Tardó más de 10 s"))},10000)})]);for(var a of ae)await a();results.push({name:t.name,ok:true})}catch(e){results.push({name:t.name,ok:false,msg:String(e&&e.message||e)})}}for(var f2 of aa)await f2();send({kind:"done",results:results})};})();`;
  const code = bundle.replace(/<\/script/gi, "<\\/script");
  const fail = `parent.postMessage({depofTest:${JSON.stringify(token)},file:${JSON.stringify(file)},kind:'crash',msg:'No se pudo cargar un import de la prueba'},'*')`;
  return `<!doctype html><meta charset="utf-8"><script>${harness}</script><script type="module" onerror="${fail.replace(/"/g, "&quot;")}">\n${code}\n</script><script type="module">globalThis.__depofRun()</script>`;
}
