// Depof Cloudflare y Redis: capa de caché, sesiones, almacenamiento, CDN, protección, DNS y
// distribución de recursos para las webs de cada espacio.
// La configuración vive en .depof/edge.json del propio espacio (la ven el dueño y los colaboradores).
// Todo funciona dentro de depof y del navegador del visitante: no necesita cuentas ni claves externas.
import { readMeta, writeMeta, metaPath } from "@/lib/depofMeta";

export type EdgeConfig = {
  // Redis
  cache: boolean;        // guarda la web y las respuestas GET repetidas
  cacheTtl: number;      // segundos
  sessions: boolean;     // recuerda sesión/contraseña sin volver a consultar
  sessionTtl: number;    // minutos
  storage: boolean;      // window.depof.kv (clave-valor estilo Redis)
  // Cloudflare
  cdn: boolean;          // service worker con caché de recursos (imágenes, fuentes, CSS, JS)
  protection: boolean;   // escudo de formularios y aviso anti self-XSS
  challenge: boolean;    // "Comprobando tu navegador…" una vez por sesión
  dnsPrefetch: boolean;  // dns-prefetch + preconnect a los dominios externos
  distribution: boolean; // carga diferida de imágenes/iframes y decodificación asíncrona
  purgedAt: number;      // "Purgar caché": todo lo guardado antes de esta fecha se descarta
  updatedBy?: string;
  updatedAt?: string;
};

export const EDGE_DEFAULTS: EdgeConfig = {
  cache: false, cacheTtl: 60, sessions: false, sessionTtl: 60, storage: false,
  cdn: false, protection: false, challenge: false, dnsPrefetch: false, distribution: false,
  purgedAt: 0,
};

export const EDGE_META = "edge";
export const EDGE_PATH = metaPath(EDGE_META);

export function normalizeEdge(value: unknown): EdgeConfig {
  const v = (value && typeof value === "object" ? value : {}) as Partial<EdgeConfig>;
  const num = (n: unknown, d: number, min: number, max: number) => { const x = Number(n); return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : d; };
  return {
    ...EDGE_DEFAULTS,
    ...Object.fromEntries(Object.entries(v).filter(([k]) => k in EDGE_DEFAULTS || k === "updatedBy" || k === "updatedAt")),
    cacheTtl: num(v.cacheTtl, EDGE_DEFAULTS.cacheTtl, 5, 86400),
    sessionTtl: num(v.sessionTtl, EDGE_DEFAULTS.sessionTtl, 1, 10080),
    purgedAt: num(v.purgedAt, 0, 0, Number.MAX_SAFE_INTEGER),
  } as EdgeConfig;
}

export function edgeFromFiles(files: { path: string; content?: string | null }[]): EdgeConfig {
  const file = files.find((f) => f.path === EDGE_PATH);
  if (!file?.content) return { ...EDGE_DEFAULTS };
  try { return normalizeEdge(JSON.parse(file.content)); } catch { return { ...EDGE_DEFAULTS }; }
}

export const anyEdgeOn = (c: EdgeConfig) => c.cache || c.sessions || c.storage || c.cdn || c.protection || c.challenge || c.dnsPrefetch || c.distribution;

export const readEdge = (spaceId: string) => readMeta<unknown>(spaceId, EDGE_META, EDGE_DEFAULTS).then(normalizeEdge);
export const saveEdge = (spaceId: string, config: EdgeConfig, userName: string) =>
  writeMeta(spaceId, EDGE_META, { ...normalizeEdge(config), updatedBy: userName, updatedAt: new Date().toISOString() });

// ---------- Estadísticas locales (este navegador) ----------
export type EdgeStats = { hits: number; misses: number; savedBytes: number; blocked: number };
const statsKey = (spaceId: string) => `depof-edge-stats:${spaceId}`;
export function readEdgeStats(spaceId: string): EdgeStats {
  try { return { hits: 0, misses: 0, savedBytes: 0, blocked: 0, ...JSON.parse(localStorage.getItem(statsKey(spaceId)) || "{}") }; }
  catch { return { hits: 0, misses: 0, savedBytes: 0, blocked: 0 }; }
}
export function bumpEdgeStats(spaceId: string, patch: Partial<EdgeStats>) {
  try {
    const s = readEdgeStats(spaceId);
    for (const [k, v] of Object.entries(patch)) (s as any)[k] = ((s as any)[k] || 0) + (v as number);
    localStorage.setItem(statsKey(spaceId), JSON.stringify(s));
  } catch { /* sin almacenamiento */ }
}
export function resetEdgeStats(spaceId: string) { try { localStorage.removeItem(statsKey(spaceId)); } catch { /* */ } }

// ---------- Caché de la web publicada (evita repetir las consultas de espacio y archivos) ----------
export type CachedSite = { spaceId: string; files: { path: string; content: string }[]; at: number };
const siteKey = (domain: string) => `depof-edge-site:${domain.toLowerCase()}`;

export function readSiteCache(domain: string): CachedSite | null {
  try {
    const raw = localStorage.getItem(siteKey(domain));
    if (!raw) return null;
    const site = JSON.parse(raw) as CachedSite;
    const cfg = edgeFromFiles(site.files);
    if (!cfg.cache || Date.now() - site.at > cfg.cacheTtl * 1000 || site.at < cfg.purgedAt) return null;
    return site;
  } catch { return null; }
}
export function writeSiteCache(domain: string, spaceId: string, files: { path: string; content: string | null }[]) {
  const cfg = edgeFromFiles(files);
  try {
    if (!cfg.cache) { localStorage.removeItem(siteKey(domain)); return; }
    localStorage.setItem(siteKey(domain), JSON.stringify({ spaceId, files: files.map((f) => ({ path: f.path, content: f.content ?? "" })), at: Date.now() }));
  } catch { /* La web es demasiado grande para guardarla: se consulta normal. */ }
}

// ---------- Sesiones: recuerda comprobaciones (contraseña, depof.auth) durante sessionTtl ----------
const sessKey = (spaceId: string, name: string) => `depof-edge-session:${spaceId}:${name}`;
export function readSession<T>(spaceId: string, name: string, cfg: EdgeConfig): T | undefined {
  if (!cfg.sessions) return undefined;
  try {
    const raw = localStorage.getItem(sessKey(spaceId, name));
    if (!raw) return undefined;
    const { value, at } = JSON.parse(raw);
    if (Date.now() - at > cfg.sessionTtl * 60000 || at < cfg.purgedAt) return undefined;
    return value as T;
  } catch { return undefined; }
}
export function writeSession(spaceId: string, name: string, value: unknown, cfg: EdgeConfig) {
  try {
    if (!cfg.sessions) { localStorage.removeItem(sessKey(spaceId, name)); return; }
    localStorage.setItem(sessKey(spaceId, name), JSON.stringify({ value, at: Date.now() }));
  } catch { /* */ }
}
export function clearSession(spaceId: string, name: string) { try { localStorage.removeItem(sessKey(spaceId, name)); } catch { /* */ } }

// ---------- Verificación de navegador (prueba de trabajo SHA-256, estilo Cloudflare) ----------
const challengeKey = (spaceId: string) => `depof-edge-challenge:${spaceId}`;
export function challengePassed(spaceId: string) { try { return sessionStorage.getItem(challengeKey(spaceId)) === "ok"; } catch { return false; } }
export async function solveChallenge(spaceId: string, difficulty = 4): Promise<number> {
  const started = performance.now();
  const seed = `${spaceId}:${Date.now()}:${Math.random()}`;
  const enc = new TextEncoder();
  const prefix = "0".repeat(difficulty);
  for (let nonce = 0; nonce < 2_000_000; nonce++) {
    const buf = await crypto.subtle.digest("SHA-256", enc.encode(seed + nonce));
    const hex = Array.from(new Uint8Array(buf).slice(0, 4), (b) => b.toString(16).padStart(2, "0")).join("");
    if (hex.startsWith(prefix)) break;
  }
  // Mínimo visible de ~1 s para que el visitante vea la comprobación.
  const elapsed = performance.now() - started;
  if (elapsed < 1000) await new Promise((r) => setTimeout(r, 1000 - elapsed));
  try { sessionStorage.setItem(challengeKey(spaceId), "ok"); } catch { /* */ }
  return Math.round(performance.now() - started);
}

// ---------- DNS (consulta real a Cloudflare 1.1.1.1 por DNS sobre HTTPS) ----------
export type DnsAnswer = { name: string; type: number; TTL: number; data: string };
export const DNS_TYPES: Record<number, string> = { 1: "A", 2: "NS", 5: "CNAME", 15: "MX", 16: "TXT", 28: "AAAA", 6: "SOA", 65: "HTTPS" };
export async function dnsLookup(name: string, type: string): Promise<{ status: number; answers: DnsAnswer[] }> {
  const clean = name.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(clean)}&type=${encodeURIComponent(type)}`, { headers: { accept: "application/dns-json" } });
  if (!res.ok) throw new Error(`Cloudflare DNS respondió ${res.status}`);
  const data = await res.json();
  return { status: Number(data.Status) || 0, answers: Array.isArray(data.Answer) ? data.Answer : [] };
}

// ---------- Script que se inyecta en la web ----------
export function edgeRuntimeScript(cfg: EdgeConfig, spaceId: string) {
  if (!anyEdgeOn(cfg)) return "";
  const conf = JSON.stringify({
    spaceId, cache: cfg.cache, ttl: cfg.cacheTtl, sessions: cfg.sessions, sessionTtl: cfg.sessionTtl, storage: cfg.storage,
    protection: cfg.protection, dnsPrefetch: cfg.dnsPrefetch, distribution: cfg.distribution, purgedAt: cfg.purgedAt,
  }).replace(/</g, "\\u003c");
  return `<script>
(() => {
  const C = ${conf};
  // Usa el localStorage real si se puede; si no (vista previa aislada), el de la web en ese momento.
  const realLs = (() => { try { const st = window.localStorage; void st.length; return st; } catch { return null; } })();
  const ls = new Proxy({}, { get: (_, p) => { let st = realLs; if (!st) { try { st = window.localStorage; } catch {} } if (!st) throw new Error("sin almacenamiento"); const v = st[p]; return typeof v === "function" ? v.bind(st) : v; } });
  const depof = window.depof = window.depof || {};
  const stat = (k, n = 1) => { try { const key = "depof-edge-stats:" + C.spaceId; const s = JSON.parse(ls.getItem(key) || "{}"); s[k] = (s[k] || 0) + n; ls.setItem(key, JSON.stringify(s)); } catch {} };
  const now = () => Date.now();

  // ---- Redis: almacenamiento clave-valor ----
  if (C.storage) {
    const P = "depof-kv:" + C.spaceId + ":";
    const read = (k) => { try { const r = JSON.parse(ls.getItem(P + k)); if (!r) return null; if ((r.e && r.e < now()) || r.t < C.purgedAt) { ls.removeItem(P + k); return null; } return r; } catch { return null; } };
    const write = (k, v, e) => { try { ls.setItem(P + k, JSON.stringify({ v, e: e || 0, t: now() })); } catch (err) { console.warn("depof.kv: sin espacio", err); } };
    const keys = () => { const out = []; try { for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(P)) out.push(k.slice(P.length)); } } catch {} return out; };
    const toRe = (p) => new RegExp("^" + String(p).split("*").map((part) => part.split("").map((ch) => ("\\\\^$.|?+()[]{}/".includes(ch) ? "\\\\" + ch : ch)).join("")).join(".*") + "$");
    depof.kv = {
      get: (k) => { const r = read(k); return r ? r.v : null; },
      set: (k, v, opts = {}) => { write(k, v, opts.ex ? now() + opts.ex * 1000 : opts.px ? now() + opts.px : 0); return "OK"; },
      del: (...ks) => ks.reduce((n, k) => { const had = read(k) !== null; try { ls.removeItem(P + k); } catch {} return n + (had ? 1 : 0); }, 0),
      exists: (k) => read(k) !== null,
      incr: (k, by = 1) => { const r = read(k); const v = (Number(r && r.v) || 0) + by; write(k, v, r && r.e); return v; },
      decr: (k, by = 1) => depof.kv.incr(k, -by),
      expire: (k, s) => { const r = read(k); if (!r) return false; write(k, r.v, now() + s * 1000); return true; },
      ttl: (k) => { const r = read(k); if (!r) return -2; return r.e ? Math.ceil((r.e - now()) / 1000) : -1; },
      keys: (pattern = "*") => { const re = toRe(pattern); return keys().filter((k) => read(k) !== null && re.test(k)); },
      hset: (k, f, v) => { const r = read(k); const h = (r && typeof r.v === "object" && r.v) || {}; h[f] = v; write(k, h, r && r.e); return 1; },
      hget: (k, f) => { const r = read(k); return r && r.v && typeof r.v === "object" ? (r.v[f] ?? null) : null; },
      hgetall: (k) => { const r = read(k); return (r && r.v) || {}; },
      lpush: (k, ...vs) => { const r = read(k); const l = Array.isArray(r && r.v) ? r.v : []; l.unshift(...vs.reverse()); write(k, l, r && r.e); return l.length; },
      lrange: (k, a = 0, b = -1) => { const r = read(k); const l = Array.isArray(r && r.v) ? r.v : []; return l.slice(a, b < 0 ? l.length + b + 1 : b + 1); },
      flushall: () => { keys().forEach((k) => { try { ls.removeItem(P + k); } catch {} }); return "OK"; },
    };
  }

  // ---- Redis: sesiones del visitante (duran sessionTtl minutos desde la última actividad) ----
  if (C.sessions) {
    const K = "depof-session:" + C.spaceId;
    const load = () => { try { const s = JSON.parse(ls.getItem(K)); if (s && now() - s.seen < C.sessionTtl * 60000 && s.t >= C.purgedAt) return s; } catch {} return { id: (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)), data: {}, t: now(), seen: now() }; };
    let s = load();
    const save = () => { s.seen = now(); try { ls.setItem(K, JSON.stringify(s)); } catch {} };
    save();
    depof.session = {
      get id() { return s.id; },
      get: (k) => (k === undefined ? { ...s.data } : (s.data[k] ?? null)),
      set: (k, v) => { s.data[k] = v; save(); },
      del: (k) => { delete s.data[k]; save(); },
      clear: () => { s = { ...load(), id: s.id, data: {} }; save(); },
      touch: save,
    };
    ["click", "keydown"].forEach((ev) => addEventListener(ev, () => { if (now() - s.seen > 30000) save(); }, { passive: true }));
  }

  // ---- Redis: caché de consultas GET repetidas (se invalida al escribir) ----
  if (C.cache && window.fetch) {
    const orig = window.fetch.bind(window);
    const mem = new Map();
    const inflight = new Map();
    const skip = (url) => /\\/realtime\\/|\\/auth\\/v1\\/|\\/storage\\/v1\\/object\\/sign|^blob:|^data:/.test(url);
    const ttl = C.ttl * 1000;
    const cached = async (input, init = {}) => {
      const req = new Request(input, init);
      const url = req.url;
      if (req.method !== "GET" || init.cache === "no-store" || req.headers.get("x-depof-no-cache") || skip(url)) {
        if (req.method !== "GET") { mem.clear(); }
        return orig(input, init);
      }
      const key = url + "|" + (req.headers.get("authorization") || "") + "|" + (req.headers.get("accept-profile") || "") + "|" + (req.headers.get("range") || "");
      const hit = mem.get(key);
      if (hit && now() - hit.at < ttl && hit.at >= C.purgedAt) { stat("hits"); stat("savedBytes", hit.body.byteLength); return new Response(hit.body.slice(0), { status: hit.status, statusText: hit.statusText, headers: hit.headers }); }
      if (inflight.has(key)) {
        try { const r = await inflight.get(key); stat("hits"); return new Response(r.body.slice(0), { status: r.status, statusText: r.statusText, headers: r.headers }); }
        catch { return orig(input, init); }
      }
      const p = orig(input, init).then(async (res) => {
        if (res.status !== 200) { inflight.delete(key); throw { passthrough: res }; }
        const body = await res.clone().arrayBuffer();
        const entry = { body, status: res.status, statusText: res.statusText, headers: [...res.headers.entries()], at: now() };
        if (body.byteLength < 2_000_000) mem.set(key, entry);
        inflight.delete(key);
        return entry;
      });
      inflight.set(key, p);
      stat("misses");
      try { const e = await p; return new Response(e.body.slice(0), { status: e.status, statusText: e.statusText, headers: e.headers }); }
      catch (err) { if (err && err.passthrough) return err.passthrough; inflight.delete(key); throw err; }
    };
    window.fetch = cached;
    depof.cache = {
      fetch: cached,
      clear: () => mem.clear(),
      size: () => mem.size,
      // Memoriza cualquier función async: depof.cache.wrap("productos", () => cargar(), 120)
      wrap: async (name, fn, seconds = C.ttl) => { const k = "fn:" + name; const h = mem.get(k); if (h && now() - h.at < seconds * 1000) { stat("hits"); return h.value; } stat("misses"); const value = await fn(); mem.set(k, { value, at: now(), body: new ArrayBuffer(0) }); return value; },
    };
  }

  const onReady = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn());

  // ---- Cloudflare: DNS prefetch / preconnect a dominios externos ----
  if (C.dnsPrefetch) onReady(() => {
    const hosts = new Set();
    document.querySelectorAll("script[src],link[href],img[src],iframe[src],source[src],video[src],audio[src]").forEach((el) => {
      try { const u = new URL(el.getAttribute("src") || el.getAttribute("href"), location.href); if (u.origin !== location.origin && /^https?:/.test(u.protocol)) hosts.add(u.origin); } catch {}
    });
    [...hosts].slice(0, 12).forEach((origin) => {
      for (const rel of ["dns-prefetch", "preconnect"]) { const l = document.createElement("link"); l.rel = rel; l.href = origin; if (rel === "preconnect") l.crossOrigin = "anonymous"; document.head.appendChild(l); }
    });
  });

  // ---- Cloudflare: distribución de recursos (carga diferida fuera de pantalla) ----
  if (C.distribution) {
    const tune = (root) => {
      const h = innerHeight * 1.2;
      root.querySelectorAll("img:not([loading]),iframe:not([loading])").forEach((el) => {
        const top = el.getBoundingClientRect().top;
        if (top > h) el.setAttribute("loading", "lazy");
        else if (el.tagName === "IMG" && !el.hasAttribute("fetchpriority") && top >= 0) el.setAttribute("fetchpriority", "high");
        if (el.tagName === "IMG" && !el.hasAttribute("decoding")) el.setAttribute("decoding", "async");
      });
    };
    onReady(() => { tune(document); new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && tune(n.parentNode || document)))).observe(document.body, { childList: true, subtree: true }); });
  }

  // ---- Cloudflare: protección ----
  if (C.protection) {
    console.log("%cDetente", "color:#f6821f;font-size:32px;font-weight:bold");
    console.log("%cSi alguien te pidió pegar código aquí, es una estafa para robar tu cuenta. Protegido por Depof.", "font-size:14px");
    const sent = [];
    onReady(() => {
      document.querySelectorAll("form").forEach((f) => {
        if (f.querySelector("[name=_depof_hp]")) return;
        const hp = document.createElement("input");
        hp.type = "text"; hp.name = "_depof_hp"; hp.tabIndex = -1; hp.autocomplete = "off"; hp.setAttribute("aria-hidden", "true");
        hp.style.cssText = "position:absolute!important;left:-9999px!important;width:1px;height:1px;opacity:0";
        f.appendChild(hp);
        f.dataset.depofShownAt = String(now());
      });
    });
    document.addEventListener("submit", (e) => {
      const f = e.target;
      const hp = f.querySelector && f.querySelector("[name=_depof_hp]");
      const shown = Number(f.dataset && f.dataset.depofShownAt) || 0;
      const t = now();
      while (sent.length && t - sent[0] > 60000) sent.shift();
      const reason = hp && hp.value ? "bot" : shown && t - shown < 1200 ? "rápido" : sent.length >= 5 ? "límite" : "";
      if (reason) { e.preventDefault(); e.stopImmediatePropagation(); stat("blocked"); alert(reason === "límite" ? "Demasiados envíos seguidos. Espera un minuto." : "Envío bloqueado por la protección de Depof."); return; }
      sent.push(t);
      if (hp) hp.remove(); // no ensuciar los datos del formulario real
      setTimeout(() => f.isConnected && hp && f.appendChild(hp), 0);
    }, true);
  }
})();
</script>`;
}
