// Ejecuta el código de un usuario dentro de QuickJS (aislado): sin acceso a Deno, archivos ni claves del servidor.
// Solo ve: req, env (sus secretos), console y fetch (con límites).
import { getQuickJS, shouldInterruptAfterDeadline } from "npm:quickjs-emscripten@0.32.0";

export type SandboxReq = { method: string; path: string; query: Record<string, string>; headers: Record<string, string>; body: string };
export type SandboxRes = { status: number; headers: Record<string, string>; body: string; logs: string[]; error?: string };
export type HostFetch = (url: string, init: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ status: number; statusText: string; headers: Record<string, string>; body: string; url: string }>;

const PRELUDE = `
const __fmt = (v) => { if (typeof v === "string") return v; try { return JSON.stringify(v); } catch { return String(v); } };
globalThis.console = { log: (...a) => __log(a.map(__fmt).join(" ")), info: (...a) => __log(a.map(__fmt).join(" ")), warn: (...a) => __log("⚠️ " + a.map(__fmt).join(" ")), error: (...a) => __log("❌ " + a.map(__fmt).join(" ")) };
class Headers { constructor(h) { this.m = {}; if (h) for (const [k, v] of (Array.isArray(h) ? h : Object.entries(h instanceof Headers ? h.m : h))) this.m[String(k).toLowerCase()] = String(v); }
  get(k) { const v = this.m[String(k).toLowerCase()]; return v === undefined ? null : v; } set(k, v) { this.m[String(k).toLowerCase()] = String(v); } has(k) { return String(k).toLowerCase() in this.m; } entries() { return Object.entries(this.m); } }
globalThis.Headers = Headers;
class Response { constructor(body, init = {}) { this.body = body == null ? "" : String(body); this.status = init.status ?? 200; this.statusText = init.statusText ?? ""; this.headers = new Headers(init.headers); this.ok = this.status >= 200 && this.status < 300; this.url = init.url ?? ""; }
  async text() { return this.body; } async json() { return JSON.parse(this.body); }
  static json(data, init = {}) { const r = new Response(JSON.stringify(data), init); if (!r.headers.has("content-type")) r.headers.set("content-type", "application/json; charset=utf-8"); return r; } }
globalThis.Response = Response;
globalThis.fetch = async (url, init = {}) => {
  const h = init.headers instanceof Headers ? init.headers.m : (init.headers || {});
  const raw = await __fetch(String(url), JSON.stringify({ method: init.method || "GET", headers: h, body: init.body == null ? undefined : typeof init.body === "string" ? init.body : JSON.stringify(init.body) }));
  const r = JSON.parse(raw); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers, url: r.url });
};
globalThis.__serialize = (r) => {
  if (r instanceof Response) return JSON.stringify({ status: r.status, headers: r.headers.m, body: r.body });
  if (r === undefined) return JSON.stringify({ status: 204, headers: {}, body: "" });
  if (typeof r === "string") return JSON.stringify({ status: 200, headers: { "content-type": "text/plain; charset=utf-8" }, body: r });
  return JSON.stringify({ status: 200, headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify(r) });
};
`;

export function prepareCode(code: string) {
  if (/^\s*import\s/m.test(code)) throw new Error("Las Edge Functions de Depof no admiten import: usa fetch() para llamar a otras APIs.");
  const replaced = code.replace(/export\s+default\s+/, "globalThis.__handler = ");
  if (replaced === code) throw new Error("Falta «export default async (req, env) => { … }».");
  return replaced;
}

export async function runSandbox(code: string, req: SandboxReq, env: Record<string, string>, hostFetch: HostFetch, opts = { timeoutMs: 10_000, maxFetches: 10 }): Promise<SandboxRes> {
  const logs: string[] = [];
  const QuickJS = await getQuickJS();
  const rt = QuickJS.newRuntime();
  rt.setMemoryLimit(32 * 1024 * 1024);
  rt.setMaxStackSize(512 * 1024);
  const deadline = Date.now() + opts.timeoutMs;
  rt.setInterruptHandler(shouldInterruptAfterDeadline(deadline));
  const vm = rt.newContext();
  let fetches = 0;
  try {
    const log = vm.newFunction("__log", (h) => { if (logs.length < 100) logs.push(vm.getString(h).slice(0, 2000)); });
    vm.setProp(vm.global, "__log", log); log.dispose();
    const f = vm.newFunction("__fetch", (urlH, initH) => {
      const p = vm.newPromise();
      const url = vm.getString(urlH);
      let init = {};
      try { init = JSON.parse(vm.getString(initH) || "{}"); } catch { /* vacío */ }
      const fail = (m: string) => { if (!vm.alive) return; const e = vm.newError(m); p.reject(e); e.dispose(); };
      if (++fetches > opts.maxFetches) fail(`Límite de ${opts.maxFetches} fetch por petición.`);
      else hostFetch(url, init).then((r) => { if (!vm.alive) return; const s = vm.newString(JSON.stringify(r)); p.resolve(s); s.dispose(); }, (e) => fail(e instanceof Error ? e.message : String(e)));
      p.settled.then(() => { if (vm.alive) rt.executePendingJobs(); });
      return p.handle;
    });
    vm.setProp(vm.global, "__fetch", f); f.dispose();
    const set = (name: string, value: unknown) => { const r = vm.evalCode(`(${JSON.stringify(JSON.stringify(value))})`); const v = vm.unwrapResult(r); const parsed = vm.unwrapResult(vm.evalCode("JSON.parse")); const out = vm.unwrapResult(vm.callFunction(parsed, vm.undefined, v)); vm.setProp(vm.global, name, out); v.dispose(); parsed.dispose(); out.dispose(); };
    vm.unwrapResult(vm.evalCode(PRELUDE, "prelude.js")).dispose();
    set("__req", req); set("__env", env);
    vm.unwrapResult(vm.evalCode(`__req.json = async () => JSON.parse(__req.body || "null"); __req.text = async () => __req.body;`)).dispose();
    const user = vm.evalCode(prepareCode(code), "funcion.js");
    if (user.error) { const e = vm.dump(user.error); user.error.dispose(); const syn = /SyntaxError/.test(String((e && (e as { name?: string }).name) || errText(e))); throw new Error(syn ? `Error de sintaxis en tu función: ${errText(e)}. Revisa que el código esté completo (paréntesis, llaves y la última línea) y vuelve a desplegar.` : errText(e)); }
    user.value.dispose();
    const ph = vm.unwrapResult(vm.evalCode(`(async () => { if (typeof __handler !== "function") throw new Error("export default debe ser una función"); return __serialize(await __handler(__req, __env)); })()`));
    const native = vm.resolvePromise(ph); ph.dispose();
    rt.executePendingJobs();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error(`Tardó más de ${opts.timeoutMs / 1000} s y se detuvo.`)), Math.max(0, deadline - Date.now())); });
    const result = await Promise.race([native, timeout]).finally(() => clearTimeout(timer));
    if (result.error) { const e = vm.dump(result.error); result.error.dispose(); throw new Error(errText(e)); }
    const out = JSON.parse(vm.getString(result.value)); result.value.dispose();
    return { status: Math.min(599, Math.max(200, Number(out.status) || 200)), headers: out.headers ?? {}, body: String(out.body ?? ""), logs };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { status: 500, headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ error: msg.includes("interrupted") ? `Tardó más de ${opts.timeoutMs / 1000} s y se detuvo.` : msg }), logs, error: msg };
  } finally {
    try { vm.dispose(); } catch { /* handles colgando tras timeout */ }
    try { rt.dispose(); } catch { /* idem */ }
  }
}

function errText(e: unknown) {
  if (e && typeof e === "object") { const o = e as { name?: string; message?: string }; return `${o.name ?? "Error"}: ${o.message ?? JSON.stringify(e)}`; }
  return String(e);
}
