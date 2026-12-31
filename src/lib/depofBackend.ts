// Backend propio de Depof: una API de servidor por espacio para las webs de «Publicar con servidor».
// Tus rutas api/*.ts (o app/api/**/route.ts) usan la base de datos del espacio (también tablas privadas),
// depof.auth y un almacén clave-valor, con una clave del espacio que nunca llega al navegador.
// Es opcional: se activa con «Conectar Backend de Depof» en Publicar con servidor.

export const BACKEND_ENDPOINT = "https://depof.lovable.app/api/public/backend";
export const BACKEND_KEY_ENV = "DEPOF_BACKEND_KEY";
export const BACKEND_URL_ENV = "DEPOF_BACKEND_URL";
export const BACKEND_SPACE_ENV = "DEPOF_SPACE_ID";
export const BACKEND_ENV_NAMES = [BACKEND_KEY_ENV, BACKEND_URL_ENV, BACKEND_SPACE_ENV] as const;
export const BACKEND_HASH_NAME = "__backend_key_hash";
export const BACKEND_KV_TABLE = "_kv";
export const BACKEND_HELPER_PATH = "depof-backend.mjs";

export const BACKEND_ACTIONS = [
  "ping",
  "db.tables", "db.list", "db.get", "db.add", "db.update", "db.remove",
  "auth.sign_up", "auth.sign_in", "auth.me", "auth.sign_out",
  "kv.get", "kv.set", "kv.delete", "kv.list",
] as const;
export type BackendAction = (typeof BACKEND_ACTIONS)[number];

/** Acciones que el navegador puede pedir por el proxy /api/depof (las demás, solo tu servidor). */
export const BROWSER_ACTIONS: BackendAction[] = ["ping", "db.tables", "db.list", "db.get", "db.add", "db.update", "db.remove", "auth.sign_up", "auth.sign_in", "auth.me", "auth.sign_out"];

export const newBackendKey = () => "dbk_" + crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
export const BACKEND_KEY_RE = /^dbk_[a-f0-9]{64}$/;

export async function sha256Hex(text: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

// ───────────── Archivos que se añaden a la web publicada (solo con el backend conectado) ─────────────

/** Cliente de servidor (Node 18+, sin dependencias). Lee la clave de process.env. */
export function backendHelperFile(spaceId: string) {
  return `// Backend propio de Depof · SOLO servidor (rutas api/, Server Actions, getServerSideProps…).
// La clave DEPOF_BACKEND_KEY llega sola desde Depof al compilar: no la pegues en el código.
//   import depof from "@/depof-backend.mjs"   (o "../depof-backend.mjs")
//   await depof.db.list("productos")           await depof.db.add("pedidos", { total: 20 })
//   await depof.auth.signIn(email, password)   await depof.kv.set("visitas", 1)
const ENDPOINT = process.env.${BACKEND_URL_ENV} || ${JSON.stringify(BACKEND_ENDPOINT)};
const SPACE = process.env.${BACKEND_SPACE_ENV} || ${JSON.stringify(spaceId)};

export async function call(action, params = {}, options = {}) {
  const key = process.env.${BACKEND_KEY_ENV};
  if (!key) throw new Error("Falta ${BACKEND_KEY_ENV}: activa «Conectar Backend de Depof» y vuelve a publicar.");
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key, "x-depof-space": SPACE, ...(options.browser ? { "x-depof-from": "browser" } : {}) },
    body: JSON.stringify({ ...params, action }),
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) { const err = new Error(body.error || "Backend de Depof: HTTP " + res.status); err.status = res.status; throw err; }
  return body.data;
}

export const depof = {
  call,
  ping: () => call("ping"),
  db: {
    tables: () => call("db.tables"),
    list: (table, opts = {}) => call("db.list", { table, ...opts }),
    get: (table, id) => call("db.get", { table, id }),
    add: (table, data) => call("db.add", { table, data }),
    update: (table, id, data) => call("db.update", { table, id, data }),
    remove: (table, id) => call("db.remove", { table, id }),
  },
  auth: {
    signUp: (email, password, name = "") => call("auth.sign_up", { email, password, name }),
    signIn: (email, password) => call("auth.sign_in", { email, password }),
    me: (token) => call("auth.me", { token }),
    signOut: (token) => call("auth.sign_out", { token }),
  },
  kv: {
    get: (key) => call("kv.get", { key }),
    set: (key, value) => call("kv.set", { key, value }),
    delete: (key) => call("kv.delete", { key }),
    list: () => call("kv.list"),
  },
};
export default depof;
`;
}

const PROXY_DOC = `// Proxy del Backend de Depof para el navegador: fetch("/api/depof", { method: "POST", body: JSON.stringify({ action: "db.list", table: "productos" }) })
// Desde el navegador solo se permiten tablas públicas (escribir) o de lectura (leer) y depof.auth; la clave no sale del servidor.`;

export function nextAppProxyRoute(helperImport: string) {
  return `${PROXY_DOC}
import { call } from ${JSON.stringify(helperImport)};

export const dynamic = "force-dynamic";
const ALLOWED = ${JSON.stringify(BROWSER_ACTIONS)};

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const { action, ...params } = body || {};
  if (!ALLOWED.includes(action)) return Response.json({ error: "Acción no permitida desde el navegador." }, { status: 403 });
  try { return Response.json({ data: await call(action, params, { browser: true }) }); }
  catch (error) { return Response.json({ error: error.message }, { status: error.status || 500 }); }
}
`;
}

export function nextPagesProxyRoute(helperImport: string) {
  return `${PROXY_DOC}
import { call } from ${JSON.stringify(helperImport)};

const ALLOWED = ${JSON.stringify(BROWSER_ACTIONS)};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST." });
  const { action, ...params } = req.body || {};
  if (!ALLOWED.includes(action)) return res.status(403).json({ error: "Acción no permitida desde el navegador." });
  try { res.status(200).json({ data: await call(action, params, { browser: true }) }); }
  catch (error) { res.status(error.status || 500).json({ error: error.message }); }
}
`;
}

type File = { path: string; content: string };

/** Añade el cliente y el proxy al proyecto publicado sin pisar archivos que ya existan. */
export function withBackendFiles<T extends File>(files: T[], spaceId: string): (T | File)[] {
  const has = (p: string) => files.some((f) => f.path === p);
  const out: (T | File)[] = [...files];
  if (!has(BACKEND_HELPER_PATH)) out.push({ path: BACKEND_HELPER_PATH, content: backendHelperFile(spaceId) });
  const isNext = files.some((f) => f.path === "package.json" && /"next"\s*:/.test(f.content));
  if (!isNext) return out;
  const appDir = files.some((f) => /^(src\/)?app\//.test(f.path)) ? (files.some((f) => f.path.startsWith("src/app/")) ? "src/app" : "app") : null;
  if (appDir) {
    const route = `${appDir}/api/depof/route.js`;
    const exists = files.some((f) => new RegExp(`^${appDir}/api/depof/route\\.[jt]sx?$`).test(f.path));
    const depth = appDir.split("/").length + 2; // app/api/depof → ../../../
    if (!exists) out.push({ path: route, content: nextAppProxyRoute("../".repeat(depth) + BACKEND_HELPER_PATH) });
  } else if (files.some((f) => /^(src\/)?pages\//.test(f.path))) {
    const pagesDir = files.some((f) => f.path.startsWith("src/pages/")) ? "src/pages" : "pages";
    const exists = files.some((f) => new RegExp(`^${pagesDir}/api/depof(?:/index)?\\.[jt]sx?$`).test(f.path));
    const depth = pagesDir.split("/").length + 1;
    if (!exists) out.push({ path: `${pagesDir}/api/depof.js`, content: nextPagesProxyRoute("../".repeat(depth) + BACKEND_HELPER_PATH) });
  }
  return out;
}
