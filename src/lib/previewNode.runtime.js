// Depof: Node, .env, MCP y Auth.js dentro de la vista previa (se ejecuta en el iframe, antes de esbuild).
// Usa `files` (archivos del espacio) y `envTexts` (.env, .env.local, …) definidos por la vista previa.
const depofEnv = (() => {
  const out = {};
  for (const txt of envTexts) {
    for (const raw of String(txt).split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const m = line.match(/^(?:export\s+)?([A-Za-z_][\w.-]*)\s*[=:]\s*(.*)$/);
      if (!m) continue;
      let v = m[2];
      const q = v.match(/^(['"`])([\s\S]*)\1$/);
      if (q) v = q[1] === '"' ? q[2].replace(/\\n/g, '\n') : q[2];
      else v = v.replace(/\s+#.*$/, '');
      v = v.replace(/\$\{([A-Za-z_]\w*)\}/g, (_, k) => out[k] ?? '');
      out[m[1]] = v;
    }
  }
  return out;
})();
globalThis.__depofEnv = depofEnv;
if (!globalThis.process || !globalThis.process.versions || !globalThis.process.versions.node) {
  const listeners = {};
  const stream = (kind) => ({ isTTY: false, write: (s) => { (kind === 'err' ? console.error : console.log)(String(s).replace(/\n$/, '')); return true; }, on() { return this; }, once() { return this; }, off() { return this; }, end() {}, setEncoding() {}, resume() {}, pause() {} });
  globalThis.process = Object.assign(globalThis.process || {}, {
    env: Object.assign({ NODE_ENV: 'development' }, depofEnv),
    argv: ['node', 'index.js'], argv0: 'node', execArgv: [], pid: 1, ppid: 0, title: 'depof',
    platform: 'browser', arch: 'wasm', version: 'v20.0.0', versions: { node: '20.0.0', depof: '1' }, browser: true, release: { name: 'node' },
    cwd: () => '/', chdir() {}, umask: () => 0, uptime: () => performance.now() / 1000, hrtime: Object.assign((p) => { const t = performance.now() * 1e6; const s = Math.floor(t / 1e9), n = Math.floor(t % 1e9); return p ? [s - p[0], n - p[1]] : [s, n]; }, { bigint: () => BigInt(Math.floor(performance.now() * 1e6)) }),
    memoryUsage: () => ({ rss: 0, heapTotal: 0, heapUsed: 0, external: 0 }),
    exit: (code) => console.info('process.exit(' + (code ?? 0) + ')'), kill() {}, abort() {},
    nextTick: (fn, ...a) => queueMicrotask(() => fn(...a)), emitWarning: (w) => console.warn(w),
    on(ev, fn) { (listeners[ev] ||= []).push(fn); return this; }, once(ev, fn) { return this.on(ev, fn); }, off() { return this; }, removeListener() { return this; }, removeAllListeners() { return this; }, emit(ev, ...a) { (listeners[ev] || []).forEach((f) => f(...a)); return true; }, listeners: (ev) => listeners[ev] || [],
    stdin: stream('in'), stdout: stream('out'), stderr: stream('err'),
  });
}
globalThis.global ||= globalThis;

// Sistema de archivos en memoria con los archivos del espacio.
const depofFs = (() => {
  const mem = new Map(Object.entries(Object.assign({}, typeof depofExtraFiles === 'object' ? depofExtraFiles : {}, files)).map(([p, c]) => ['/' + p.replace(/^\/+/, ''), c]));
  const norm = (p) => { const s = String(p && p.href ? p.pathname : p).replace(/^file:\/\//, ''); const out = []; for (const part of (s.startsWith('/') ? s : '/' + s).split('/')) { if (part === '..') out.pop(); else if (part && part !== '.') out.push(part); } return '/' + out.join('/'); };
  const err = (code, p) => Object.assign(new Error(code + ': no existe el archivo ' + p), { code });
  const isDir = (p) => { const d = p === '/' ? '/' : p + '/'; for (const k of mem.keys()) if (k.startsWith(d)) return true; return false; };
  const readFileSync = (p, opt) => { const k = norm(p); if (!mem.has(k)) throw err('ENOENT', k); const v = mem.get(k); const enc = typeof opt === 'string' ? opt : opt && opt.encoding; return enc ? v : new TextEncoder().encode(v); };
  const writeFileSync = (p, data) => { mem.set(norm(p), typeof data === 'string' ? data : new TextDecoder().decode(data)); };
  const appendFileSync = (p, data) => { const k = norm(p); mem.set(k, (mem.get(k) || '') + String(data)); };
  const existsSync = (p) => { const k = norm(p); return mem.has(k) || isDir(k); };
  const readdirSync = (p) => { const k = norm(p); const d = k === '/' ? '/' : k + '/'; const names = new Set(); for (const key of mem.keys()) if (key.startsWith(d)) names.add(key.slice(d.length).split('/')[0]); if (!names.size && !isDir(k)) throw err('ENOENT', k); return [...names]; };
  const statSync = (p) => { const k = norm(p); const file = mem.has(k); if (!file && !isDir(k)) throw err('ENOENT', k); const size = file ? mem.get(k).length : 0; const now = new Date(); return { size, isFile: () => file, isDirectory: () => !file, isSymbolicLink: () => false, mtime: now, ctime: now, birthtime: now, mtimeMs: +now }; };
  const unlinkSync = (p) => { mem.delete(norm(p)); };
  const mkdirSync = () => undefined;
  const p = (fn) => async (...a) => fn(...a);
  const promises = { readFile: p(readFileSync), writeFile: p(writeFileSync), appendFile: p(appendFileSync), readdir: p(readdirSync), stat: p(statSync), lstat: p(statSync), unlink: p(unlinkSync), rm: p(unlinkSync), mkdir: p(mkdirSync), access: p((x) => { if (!existsSync(x)) throw err('ENOENT', norm(x)); }) };
  const cb = (fn) => (...a) => { const done = typeof a[a.length - 1] === 'function' ? a.pop() : null; try { const r = fn(...a); done && queueMicrotask(() => done(null, r)); } catch (e) { done && queueMicrotask(() => done(e)); } };
  return { readFileSync, writeFileSync, appendFileSync, existsSync, readdirSync, statSync, lstatSync: statSync, unlinkSync, rmSync: unlinkSync, mkdirSync, promises,
    readFile: cb(readFileSync), writeFile: cb(writeFileSync), readdir: cb(readdirSync), stat: cb(statSync), mkdir: cb(mkdirSync), unlink: cb(unlinkSync), exists: (x, done) => done && done(existsSync(x)),
    createReadStream: () => { throw new Error('fs.createReadStream no está disponible en la vista previa.'); }, watch: () => ({ close() {} }), constants: { F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1 } };
})();
globalThis.__depofFs = depofFs;

// Panel MCP: el servidor corre de verdad en el navegador y aquí se prueban sus herramientas.
globalThis.__depofMcpAttach = (t) => {
  let id = 0; const pending = new Map();
  t.__deliver = (m) => {
    if (m && m.id != null && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.rej(new Error(m.error.message || 'Error MCP')); else p.res(m.result); }
    else if (m && m.method) console.info('[MCP] ' + m.method + ' ' + (m.params ? JSON.stringify(m.params) : ''));
  };
  const rpc = (method, params) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); try { t.onmessage && t.onmessage({ jsonrpc: '2.0', id: i, method, params }); } catch (e) { pending.delete(i); rej(e); } });
  const note = (method, params) => t.onmessage && t.onmessage({ jsonrpc: '2.0', method, params });
  const sample = (schema) => { const props = (schema && schema.properties) || {}; const o = {}; for (const [k, s] of Object.entries(props)) o[k] = s.default !== undefined ? s.default : s.enum ? s.enum[0] : s.type === 'number' || s.type === 'integer' ? 0 : s.type === 'boolean' ? false : s.type === 'array' ? [] : s.type === 'object' ? {} : ''; return o; };
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; };
  const render = (info, tools, resources, prompts) => {
    const box = el('section', 'font:13px/1.5 system-ui,sans-serif;margin:12px;padding:14px;border:1px solid #334155;border-radius:12px;background:#0f172a;color:#e2e8f0');
    box.id = 'depof-mcp';
    box.appendChild(el('div', 'font-weight:700;font-size:15px;color:#22c55e', '🔌 Servidor MCP: ' + (info.name || 'sin nombre') + (info.version ? ' v' + info.version : '')));
    box.appendChild(el('div', 'color:#94a3b8;margin-bottom:10px', tools.length + ' herramientas · ' + resources.length + ' recursos · ' + prompts.length + ' prompts · corre en el navegador con Depof'));
    for (const tool of tools) {
      const card = el('div', 'border:1px solid #1e293b;border-radius:10px;padding:10px;margin:8px 0;background:#020617');
      card.appendChild(el('div', 'font-weight:600;font-family:ui-monospace,monospace', tool.name));
      if (tool.description) card.appendChild(el('div', 'color:#94a3b8', tool.description));
      const area = el('textarea', 'width:100%;box-sizing:border-box;min-height:60px;margin-top:6px;background:#0b1220;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:6px;font:12px ui-monospace,monospace');
      area.value = JSON.stringify(sample(tool.inputSchema), null, 2);
      const btn = el('button', 'margin-top:6px;background:#22c55e;color:#052e16;border:0;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer', 'Ejecutar');
      const out = el('pre', 'white-space:pre-wrap;word-break:break-word;margin:6px 0 0;color:#cbd5e1');
      btn.onclick = async () => {
        out.textContent = 'Ejecutando…';
        try { const args = area.value.trim() ? JSON.parse(area.value) : {}; const r = await rpc('tools/call', { name: tool.name, arguments: args }); out.style.color = r && r.isError ? '#f87171' : '#cbd5e1'; out.textContent = (r && Array.isArray(r.content) ? r.content.map((c) => c.type === 'text' ? c.text : JSON.stringify(c, null, 2)).join('\n') : '') || JSON.stringify(r, null, 2); }
        catch (e) { out.style.color = '#f87171'; out.textContent = e && e.message || String(e); }
      };
      card.append(area, btn, out); box.appendChild(card);
    }
    for (const r of resources) box.appendChild(el('div', 'color:#93c5fd;font-family:ui-monospace,monospace', '📄 ' + (r.name || '') + ' — ' + r.uri));
    for (const p of prompts) box.appendChild(el('div', 'color:#facc15;font-family:ui-monospace,monospace', '💬 ' + p.name + (p.description ? ' — ' + p.description : '')));
    const old = document.getElementById('depof-mcp'); if (old) old.remove();
    const consoleEl = document.getElementById('depof-console');
    if (consoleEl && consoleEl.parentNode) consoleEl.parentNode.insertBefore(box, consoleEl); else document.body.prepend(box);
  };
  globalThis.depofMcp = { rpc, call: (name, args) => rpc('tools/call', { name, arguments: args || {} }), list: () => rpc('tools/list', {}) };
  (async () => {
    try {
      const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'depof-preview', version: '1.0.0' } });
      note('notifications/initialized');
      const caps = (init && init.capabilities) || {};
      const tools = caps.tools ? ((await rpc('tools/list', {})).tools || []) : [];
      const resources = caps.resources ? ((await rpc('resources/list', {}).catch(() => ({}))).resources || []) : [];
      const prompts = caps.prompts ? ((await rpc('prompts/list', {}).catch(() => ({}))).prompts || []) : [];
      console.info('[MCP] Conectado: ' + tools.length + ' herramientas. Pruébalas en el panel o con depofMcp.call(nombre, args).');
      render((init && init.serverInfo) || {}, tools, resources, prompts);
    } catch (e) { console.error('[MCP] No se pudo iniciar el servidor: ' + (e && e.message || e)); }
  })();
};

const MCP_TRANSPORT = "class DepofMcpTransport { constructor(){ this.sessionId = 'depof-' + Math.random().toString(36).slice(2); } async start(){ setTimeout(() => globalThis.__depofMcpAttach(this), 0); } async send(m){ this.__deliver && this.__deliver(m); } async close(){ this.onclose && this.onclose(); } async handleRequest(){ throw new Error('En la vista previa de Depof el MCP corre en el navegador: pruébalo en el panel MCP.'); } async handlePostMessage(){ return this.handleRequest(); } }\n" +
  "export { DepofMcpTransport as StdioServerTransport, DepofMcpTransport as StreamableHTTPServerTransport, DepofMcpTransport as SSEServerTransport, DepofMcpTransport as WebStandardStreamableHTTPServerTransport }; export default DepofMcpTransport;";

// Auth.js (NextAuth): sesión real en la vista previa, guardada en el navegador. Ejecuta authorize() de Credentials.
const AUTHJS_CORE = `
const KEY = 'depof-authjs-session'; const subs = new Set();
const g = globalThis.__depofAuthjs || (globalThis.__depofAuthjs = { config: null });
const read = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && new Date(s.expires) > new Date() ? s : null; } catch { return null; } };
const write = (s) => { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch {} subs.forEach((f) => f()); };
const providerId = (p) => typeof p === 'function' ? (p().id || 'oauth') : (p && (p.id || p.name)) || 'credentials';
export const getSession = async () => read();
export const auth = async (...a) => { const s = read(); if (typeof a[0] === 'function') return (...b) => a[0]({ ...(b[0] || {}), auth: s }, ...b.slice(1)); return s; };
export const signIn = async (provider = 'credentials', options = {}) => {
  const cfg = g.config || {}; const id = typeof provider === 'string' ? provider : 'credentials';
  const prov = (cfg.providers || []).map((p) => typeof p === 'function' ? p() : p).find((p) => (p.id || p.name) === id);
  let user = null;
  if (id === 'credentials' || (prov && prov.type === 'credentials')) {
    const creds = { email: 'example@depof.bit', password: '', ...options };
    if (prov && typeof (prov.authorize || (prov.options && prov.options.authorize)) === 'function') {
      user = await (prov.authorize || prov.options.authorize)(creds, { headers: {} });
      if (!user) { console.warn('[Auth.js] Credenciales incorrectas'); return { ok: false, error: 'CredentialsSignin', status: 401, url: null }; }
    } else user = { id: creds.email, email: creds.email, name: String(creds.email).split('@')[0] };
  } else user = { id: id + '-demo', name: 'Usuario de ' + id, email: 'example@depof.bit', image: null };
  let session = { user: { name: user.name ?? null, email: user.email ?? null, image: user.image ?? null, id: user.id }, expires: new Date(Date.now() + 30 * 864e5).toISOString() };
  try { if (cfg.callbacks && cfg.callbacks.jwt) { const token = await cfg.callbacks.jwt({ token: { ...session.user, sub: user.id }, user, account: { provider: id }, trigger: 'signIn' }); if (cfg.callbacks.session) session = (await cfg.callbacks.session({ session, token, user })) || session; } else if (cfg.callbacks && cfg.callbacks.session) session = (await cfg.callbacks.session({ session, user, token: {} })) || session; } catch (e) { console.warn('[Auth.js] callback: ' + (e && e.message || e)); }
  write(session); console.info('[Auth.js] Sesión iniciada como ' + (session.user && (session.user.email || session.user.name)));
  return { ok: true, error: null, status: 200, url: options.callbackUrl || options.redirectTo || null };
};
export const signOut = async () => { write(null); console.info('[Auth.js] Sesión cerrada'); return { url: null }; };
export const getProviders = async () => Object.fromEntries(((g.config && g.config.providers) || []).map((p) => typeof p === 'function' ? p() : p).map((p) => [p.id, { id: p.id, name: p.name, type: p.type, signinUrl: '/api/auth/signin/' + p.id, callbackUrl: '/api/auth/callback/' + p.id }]));
export const getCsrfToken = async () => 'depof-csrf';
export const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const readSession = read;
const handler = async () => new Response(JSON.stringify(read() || {}), { headers: { 'content-type': 'application/json' } });
export default function NextAuth(config) { const cfg = typeof config === 'function' ? config() : config; g.config = cfg || {}; return { handlers: { GET: handler, POST: handler }, auth, signIn, signOut, unstable_update: async (d) => { const s = read(); if (s) write({ ...s, ...d }); return read(); } }; }
export const Auth = async () => handler();
export const customFetch = Symbol('customFetch');
`;
const AUTHJS_REACT = `
import { createElement, useSyncExternalStore } from 'react';
import { signIn, signOut, getSession, getProviders, getCsrfToken, subscribe, readSession } from 'depof:authjs-core';
export { signIn, signOut, getSession, getProviders, getCsrfToken };
let last = readSession(); let lastJson = JSON.stringify(last);
const snap = () => { const s = readSession(); const j = JSON.stringify(s); if (j !== lastJson) { last = s; lastJson = j; } return last; };
export function useSession(opts) { const data = useSyncExternalStore(subscribe, snap, snap); if (!data && opts && opts.required && opts.onUnauthenticated) queueMicrotask(opts.onUnauthenticated); return { data, status: data ? 'authenticated' : 'unauthenticated', update: async () => readSession() }; }
export function SessionProvider(props) { return createElement('div', { style: { display: 'contents' } }, props.children); }
`;
const authProvider = (spec) => { const id = spec.split('/').pop().replace(/\.(m?js|ts)$/, ''); return "export default function Provider(options = {}) { return { id: options.id || " + JSON.stringify(id) + ", name: options.name || " + JSON.stringify(id.charAt(0).toUpperCase() + id.slice(1)) + ", type: " + JSON.stringify(id === 'credentials' ? 'credentials' : id === 'email' || id === 'nodemailer' || id === 'resend' ? 'email' : 'oauth') + ", options, authorize: options.authorize, ...options }; }"; };

// Nombres importados de un módulo, para crear exportaciones con nombre en los módulos simulados.
const importedNames = (spec) => {
  const names = new Set();
  const esc = spec.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const re = new RegExp('import\\s+(?:[\\w$]+\\s*,\\s*)?\\{([^}]*)\\}\\s*from\\s*["\']' + esc + '["\']|export\\s*\\{([^}]*)\\}\\s*from\\s*["\']' + esc + '["\']', 'g');
  for (const code of Object.values(files)) for (const m of String(code).matchAll(re)) for (const part of (m[1] || m[2]).split(',')) { const n = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim(); if (/^[A-Za-z_$][\w$]*$/.test(n) && n !== 'default') names.add(n); }
  return [...names];
};
const fromGlobal = (expr, extra = []) => (spec) => { const names = new Set([...importedNames(spec), ...extra]); return 'const m = ' + expr + '; export default m;' + [...names].map((n) => 'export const ' + n + ' = m[' + JSON.stringify(n) + '];').join(''); };
const unavailable = (spec) => { const mod = spec.replace(/^node:/, ''); const names = importedNames(spec); return "const no = (n) => function () { throw new Error('" + mod + ".' + n + ' no está disponible en la vista previa del navegador (Depof).'); };" +
  "const m = new Proxy({}, { get: (_, k) => k === '__esModule' ? false : typeof k === 'string' ? no(k) : undefined }); export default m;" + names.map((n) => 'export const ' + n + ' = no(' + JSON.stringify(n) + ');').join(''); };
const PATH_JS = "const norm=(p)=>{const abs=String(p).startsWith('/');const out=[];for(const part of String(p).split('/')){if(part==='..')out.pop();else if(part&&part!=='.')out.push(part);}return (abs?'/':'')+out.join('/')||'.';};export const resolve=(...a)=>{let r='/';for(const s of a){const v=String(s);r=v.startsWith('/')?v:r+'/'+v;}return norm(r);};export const join=(...a)=>norm(a.filter(Boolean).join('/'));export const normalize=norm;export const dirname=(p)=>{const s=String(p).split('/');s.pop();return s.join('/')||(String(p).startsWith('/')?'/':'.');};export const basename=(p,e)=>{let b=String(p).split('/').pop()||'';if(e&&b.endsWith(e))b=b.slice(0,-e.length);return b;};export const extname=(p)=>{const b=basename(p);const i=b.lastIndexOf('.');return i>0?b.slice(i):'';};export const isAbsolute=(p)=>String(p).startsWith('/');export const relative=(a,b)=>{const x=resolve(a).split('/').filter(Boolean),y=resolve(b).split('/').filter(Boolean);while(x.length&&y.length&&x[0]===y[0]){x.shift();y.shift();}return [...x.map(()=>'..'),...y].join('/');};export const parse=(p)=>({root:isAbsolute(p)?'/':'',dir:dirname(p),base:basename(p),ext:extname(p),name:basename(p,extname(p))});export const format=(o)=>(o.dir?o.dir+'/':'')+(o.base||(o.name||'')+(o.ext||''));export const sep='/';export const delimiter=':';const path={resolve,join,normalize,dirname,basename,extname,isAbsolute,relative,parse,format,sep,delimiter};path.posix=path;export const posix=path;export default path;";
const NODE_STUBS = {
  fs: fromGlobal('globalThis.__depofFs'), 'fs/promises': fromGlobal('globalThis.__depofFs.promises'),
  path: () => PATH_JS, 'path/posix': () => PATH_JS,
  process: fromGlobal('globalThis.process', ['env', 'argv', 'cwd', 'exit', 'nextTick', 'stdin', 'stdout', 'stderr', 'platform']),
  url: () => "export const fileURLToPath=(u)=>String(u&&u.href||u).replace(/^file:\\/\\//,'');export const pathToFileURL=(p)=>new URL('file://'+(String(p).startsWith('/')?'':'/')+p);export const URL=globalThis.URL;export const URLSearchParams=globalThis.URLSearchParams;export const parse=(u)=>new globalThis.URL(u,'http://localhost');export const format=(u)=>String(u);export default {fileURLToPath,pathToFileURL,URL,URLSearchParams,parse,format};",
  os: () => "export const platform=()=> 'browser';export const type=()=> 'Browser';export const arch=()=> 'wasm';export const release=()=> '1.0.0';export const homedir=()=> '/home/depof';export const tmpdir=()=> '/tmp';export const hostname=()=> 'depof';export const cpus=()=>Array.from({length:navigator.hardwareConcurrency||4},()=>({model:'browser',speed:0}));export const totalmem=()=>4e9;export const freemem=()=>2e9;export const userInfo=()=>({username:'depof',homedir:'/home/depof'});export const networkInterfaces=()=>({});export const EOL='\\n';export default {platform,type,arch,release,homedir,tmpdir,hostname,cpus,totalmem,freemem,userInfo,networkInterfaces,EOL};",
  crypto: () => "export const webcrypto=globalThis.crypto;export const randomUUID=()=>globalThis.crypto.randomUUID();export const getRandomValues=(a)=>globalThis.crypto.getRandomValues(a);export const randomBytes=(n)=>{const b=globalThis.crypto.getRandomValues(new Uint8Array(n));b.toString=(enc)=>enc==='hex'?Array.from(b,(x)=>x.toString(16).padStart(2,'0')).join(''):btoa(String.fromCharCode(...b));return b;};export const randomInt=(a,b)=>{if(b===undefined){b=a;a=0;}return a+Math.floor(Math.random()*(b-a));};export const subtle=globalThis.crypto.subtle;export const createHash=(alg)=>{throw new Error('crypto.createHash(\"'+alg+'\") no está disponible en el navegador: usa crypto.subtle.digest.');};export const timingSafeEqual=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);export default {webcrypto,randomUUID,getRandomValues,randomBytes,randomInt,subtle,createHash,timingSafeEqual};",
  events: () => "export * from 'https://esm.sh/events@3.3.0'; import E from 'https://esm.sh/events@3.3.0'; export default E;",
  buffer: () => "export * from 'https://esm.sh/buffer@6.0.3'; import * as B from 'https://esm.sh/buffer@6.0.3'; export default B;",
  util: () => "export const promisify=(fn)=>(...a)=>new Promise((res,rej)=>fn(...a,(e,v)=>e?rej(e):res(v)));export const inspect=(v)=>{try{return typeof v==='string'?v:JSON.stringify(v,null,2);}catch{return String(v);}};export const format=(f,...a)=>{let i=0;return String(f).replace(/%[sdifjoO%]/g,(m)=>m==='%%'?'%':inspect(a[i++]))+(a.slice(i).length?' '+a.slice(i).map(inspect).join(' '):'');};export const deprecate=(fn)=>fn;export const inherits=(c,p)=>{Object.setPrototypeOf(c.prototype,p.prototype);Object.setPrototypeOf(c,p);};export const isDeepStrictEqual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);export const TextEncoder=globalThis.TextEncoder;export const TextDecoder=globalThis.TextDecoder;export const types={isPromise:(v)=>v instanceof Promise,isDate:(v)=>v instanceof Date,isRegExp:(v)=>v instanceof RegExp};export const parseArgs=()=>({values:{},positionals:[]});export const styleText=(_s,t)=>t;export default {promisify,inspect,format,deprecate,inherits,isDeepStrictEqual,TextEncoder,TextDecoder,types,parseArgs,styleText};",
  timers: () => "export const setTimeout=globalThis.setTimeout.bind(globalThis);export const clearTimeout=globalThis.clearTimeout.bind(globalThis);export const setInterval=globalThis.setInterval.bind(globalThis);export const clearInterval=globalThis.clearInterval.bind(globalThis);export const setImmediate=(f,...a)=>globalThis.setTimeout(f,0,...a);export default {setTimeout,clearTimeout,setInterval,clearInterval,setImmediate};",
  'timers/promises': () => "export const setTimeout=(ms,v)=>new Promise((r)=>globalThis.setTimeout(()=>r(v),ms));export const setImmediate=(v)=>Promise.resolve(v);export default {setTimeout,setImmediate};",
  assert: () => "const assert=(v,m)=>{if(!v)throw new Error(m||'Assertion failed');};assert.ok=assert;assert.equal=(a,b,m)=>assert(a==b,m);assert.strictEqual=(a,b,m)=>assert(a===b,m||(a+' !== '+b));assert.deepStrictEqual=(a,b,m)=>assert(JSON.stringify(a)===JSON.stringify(b),m);assert.deepEqual=assert.deepStrictEqual;assert.notEqual=(a,b,m)=>assert(a!=b,m);assert.throws=(f,_e,m)=>{try{f();}catch{return;}throw new Error(m||'No lanzó error');};export const ok=assert;export const strictEqual=assert.strictEqual;export const deepStrictEqual=assert.deepStrictEqual;export const equal=assert.equal;export default assert;",
  dotenv: () => "const config=()=>({parsed:{...globalThis.__depofEnv}});export {config};export const parse=(src)=>{const o={};for(const l of String(src).split(/\\r?\\n/)){const m=l.match(/^\\s*(?:export\\s+)?([\\w.-]+)\\s*=\\s*(.*)$/);if(m)o[m[1]]=m[2].replace(/^(['\"])(.*)\\1$/,'$2');}return o;};export default {config,parse};",
  'dotenv/config': () => "export default {};",
  '@dotenvx/dotenvx': () => "export const config=()=>({parsed:{...globalThis.__depofEnv}});export default {config};",
};
const UNAVAILABLE = /^(child_process|cluster|dgram|dns|dns\/promises|http|http2|https|inspector|module|net|perf_hooks|readline|readline\/promises|repl|stream|stream\/promises|stream\/web|string_decoder|tls|trace_events|tty|v8|vm|wasi|worker_threads|zlib|async_hooks|diagnostics_channel|sqlite|test)$/;
/** Código del módulo simulado para `spec`, o null si se carga normal (npm/esm.sh o archivo del espacio). */
const nodeStubFor = (spec) => {
  if (spec === 'depof:authjs-core') return AUTHJS_CORE;
  if (/^@modelcontextprotocol\/sdk\/server\/(stdio|streamableHttp|sse|webStandardStreamableHttp)(\.js)?$/.test(spec)) return MCP_TRANSPORT;
  if (/^(next-auth|@auth\/core|@auth\/nextjs|@auth\/sveltekit|@auth\/express|@auth\/qwik|@auth\/solid-start)$/.test(spec) || /^next-auth\/(next|jwt|middleware)$/.test(spec)) return "export * from 'depof:authjs-core'; export { default } from 'depof:authjs-core';";
  if (/^(next-auth\/react|@auth\/react|next-auth\/client)$/.test(spec)) return AUTHJS_REACT;
  if (/^(next-auth|@auth\/core)\/providers\/.+/.test(spec)) return authProvider(spec);
  const bare = spec.replace(/^node:/, '');
  if (NODE_STUBS[bare]) return NODE_STUBS[bare](spec);
  if (spec.startsWith('node:') || UNAVAILABLE.test(bare)) return unavailable(spec);
  return null;
};
