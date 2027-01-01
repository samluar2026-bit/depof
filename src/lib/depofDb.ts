// Base de datos real de Depof: cada espacio crea sus propias tablas.
// Los datos viven en el proyecto Supabase db.gcvxwimitqytrracyjlt.supabase.co
// (tablas depof_db_tables y depof_db_rows, ver supabase-depof-db.sql en la raíz del repo).

export const DEPOF_DB_HOST = "db.gcvxwimitqytrracyjlt.supabase.co";
export const DEPOF_DB_REST = "https://gcvxwimitqytrracyjlt.supabase.co/rest/v1";
// Clave pública (publishable): está pensada para usarse en el navegador.
export const DEPOF_DB_KEY = "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh";

export type DbColumnType = "texto" | "numero" | "si_no" | "fecha";
export type DbColumn = { name: string; type: DbColumnType };
export type DbAccess = "publica" | "lectura" | "privada";
export type DbTable = { id: string; space_id: string; name: string; columns: DbColumn[]; created_at: string; access?: DbAccess };

// Tablas con RLS «lectura» o «privada»: la base bloquea la clave pública, así que el editor
// de Depof las lee y edita a través del servidor (dbEditor), que comprueba dueño/colaborador.
const accessById = new Map<string, DbAccess>();
let editor: { spaceId: string; user: string } | null = null;
export const setDbEditor = (spaceId: string, user: string) => { editor = { spaceId, user }; };
const isProtected = (tableId: string) => (accessById.get(tableId) ?? "publica") !== "publica";
async function viaServer<T = { ok: true }>(payload: Record<string, unknown>): Promise<T> {
  if (!editor?.user) throw new Error("Entra con tu nombre de Depof para editar tablas protegidas.");
  const { dbEditor } = await import("@/lib/dbAccess.functions");
  const res = (await dbEditor({ data: { spaceId: editor.spaceId, user: editor.user, ...payload } as never })) as { error?: string } & T;
  if (res?.error) throw new Error(res.error);
  return res;
}

/** Aplica el RLS de una tabla al momento (solo el dueño). */
export async function setTableAccess(tableId: string, access: DbAccess) {
  await viaServer({ action: "set_access", tableId, access });
  accessById.set(tableId, access);
}
export type DbRow = { id: string; table_id: string; space_id: string; data: Record<string, unknown>; created_at: string; updated_at: string };

export const COLUMN_TYPES: { value: DbColumnType; label: string }[] = [
  { value: "texto", label: "Texto" },
  { value: "numero", label: "Número" },
  { value: "si_no", label: "Sí / No" },
  { value: "fecha", label: "Fecha" },
];

export const NAME_RE = /^[a-z_][a-z0-9_]{0,39}$/;
export const normalizeName = (raw: string) =>
  raw.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);

export class DbSetupError extends Error {}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${DEPOF_DB_REST}/${path}`, {
    ...init,
    headers: { apikey: DEPOF_DB_KEY, "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    if (body?.code === "PGRST205" || body?.code === "42501" || body?.code === "42P01") throw new DbSetupError("La base de datos todavía no tiene las tablas de Depof.");
    if (body?.code === "23505") throw new Error("Ya existe una tabla con ese nombre.");
    throw new Error(body?.message || `Error ${res.status}`);
  }
  return body as T;
}

const enc = encodeURIComponent;

export const listTables = async (spaceId: string) => {
  const tables = await req<DbTable[]>(`depof_db_tables?select=*&space_id=eq.${enc(spaceId)}&order=created_at`);
  for (const t of tables) accessById.set(t.id, t.access ?? "publica");
  return tables;
};

export const createTable = async (spaceId: string, name: string, columns: DbColumn[]) =>
  (await req<DbTable[]>("depof_db_tables", { method: "POST", body: JSON.stringify({ space_id: spaceId, name, columns }) }))[0];

export const updateTableColumns = (tableId: string, columns: DbColumn[]) => isProtected(tableId) ? viaServer({ action: "update_columns", tableId, columns }) :
  req<DbTable[]>(`depof_db_tables?id=eq.${enc(tableId)}`, { method: "PATCH", body: JSON.stringify({ columns }) });

export const deleteTable = (tableId: string) => isProtected(tableId) ? viaServer({ action: "delete_table", tableId }) :
  req<null>(`depof_db_tables?id=eq.${enc(tableId)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });

export const listRows = async (tableId: string): Promise<DbRow[]> => isProtected(tableId) ? (await viaServer<{ rows: DbRow[] }>({ action: "list_rows", tableId })).rows :
  req<DbRow[]>(`depof_db_rows?select=*&table_id=eq.${enc(tableId)}&order=created_at&limit=1000`);

export const insertRows = (tableId: string, spaceId: string, rows: Record<string, unknown>[]) =>
  rows.length ? req<DbRow[]>("depof_db_rows", { method: "POST", body: JSON.stringify(rows.map((data) => ({ table_id: tableId, space_id: spaceId, data }))) }) : Promise.resolve([]);

export const updateRow = (rowId: string, data: Record<string, unknown>) =>
  req<DbRow[]>(`depof_db_rows?id=eq.${enc(rowId)}`, { method: "PATCH", body: JSON.stringify({ data }) });

/** Guarda de una vez lo borrado, cambiado y añadido de una tabla. */
export async function saveRows(tableId: string, spaceId: string, removed: string[], changed: { id: string; data: Record<string, unknown> }[], added: Record<string, unknown>[]) {
  if (isProtected(tableId)) { await viaServer({ action: "save_rows", tableId, removed, changed, added }); return; }
  await deleteRows(removed);
  for (const r of changed) await updateRow(r.id, r.data);
  await insertRows(tableId, spaceId, added);
}

export const deleteRows = (ids: string[]) =>
  ids.length ? req<null>(`depof_db_rows?id=in.(${ids.map(enc).join(",")})`, { method: "DELETE", headers: { Prefer: "return=minimal" } }) : Promise.resolve(null);

// Bytes que ocupan todos los datos del espacio, con paginación para no omitir filas.
async function reqAll<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await req<T[]>(`${path}&limit=500&offset=${offset}`);
    out.push(...page);
    if (page.length < 500) break;
  }
  return out;
}

export async function spaceDbBytes(spaceId: string) {
  try {
    const [tables, rows] = await Promise.all([
      reqAll<{ columns: unknown; name: string }>(`depof_db_tables?select=name,columns&space_id=eq.${enc(spaceId)}&order=id`),
      reqAll<{ data: unknown }>(`depof_db_rows?select=data&space_id=eq.${enc(spaceId)}&order=id`),
    ]);
    const te = new TextEncoder();
    return [...tables, ...rows].reduce((t, r) => t + te.encode(JSON.stringify(r)).length, 0);
  } catch {
    return 0;
  }
}

export function sizeOf(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value ?? null)).length;
}

export function coerce(type: DbColumnType, raw: unknown): unknown {
  if (raw === "" || raw === null || raw === undefined) return null;
  if (type === "numero") { const n = Number(raw); return Number.isFinite(n) ? n : null; }
  if (type === "si_no") return raw === true || raw === "true";
  return String(raw);
}

// Mini librería que se inyecta en el preview y en /p/<dominio>:
//   await depof.db.list("mensajes")
//   await depof.db.add("mensajes", { texto: "hola" })
//   await depof.db.update("mensajes", id, { texto: "editado" })
//   await depof.db.remove("mensajes", id)
export function dbRuntimeScript(spaceId: string) {
  const cfg = JSON.stringify({ rest: DEPOF_DB_REST, key: DEPOF_DB_KEY, space: spaceId });
  return `<script>
(() => {
  const C = ${cfg.replace(/</g, "\\u003c")};
  const ids = {};
  const call = async (path, init = {}) => {
    const r = await fetch(C.rest + "/" + path, { ...init, headers: { apikey: C.key, "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers || {}) } });
    const t = await r.text(); const b = t ? JSON.parse(t) : null;
    if (!r.ok) throw new Error((b && b.message) || ("Error " + r.status));
    return b;
  };
  const tableId = async (name) => {
    if (ids[name]) return ids[name];
    const t = await call("depof_db_tables?select=*&space_id=eq." + encodeURIComponent(C.space) + "&name=eq." + encodeURIComponent(name));
    if (!t || !t[0]) throw new Error('No existe la tabla "' + name + '". Créala en Base de datos.');
    access[name] = t[0].access || "publica";
    return (ids[name] = t[0].id);
  };
  const access = {};
  const need = async (name, write) => {
    const id = await tableId(name);
    if (access[name] === "privada") throw new Error('La tabla "' + name + '" es privada (RLS): la web no puede leerla.');
    if (write && access[name] === "lectura") throw new Error('La tabla "' + name + '" es de solo lectura (RLS): la web no puede cambiarla.');
    return id;
  };
  const flat = (r) => ({ ...(r.data || {}), id: r.id, created_at: r.created_at });
  window.depof = window.depof || {};
  // depof.backend: TU Supabase («Añadir tu propio backend»), con tu anon key y tus políticas RLS.
  let be;
  const backend = () => be || (be = call("depof_space_backends?select=url,anon_key&space_id=eq." + encodeURIComponent(C.space)).then((r) => {
    if (!r || !r[0] || !r[0].anon_key) throw new Error("Este espacio no tiene backend propio con anon key. Añádelo en Base de datos → Añadir tu propio backend.");
    return { url: r[0].url, anonKey: r[0].anon_key };
  }).catch((e) => { be = null; throw e; }));
  const query = (table) => {
    const q = { method: "GET", select: "*", filters: [], order: null, limit: null, body: undefined, single: false };
    const run = async () => {
      try {
        const b = await backend();
        const params = [];
        if (q.method === "GET" || q.body !== undefined) params.push("select=" + encodeURIComponent(q.select));
        q.filters.forEach((f) => params.push(f));
        if (q.order) params.push("order=" + q.order);
        if (q.limit != null) params.push("limit=" + q.limit);
        const h = { apikey: b.anonKey, "Content-Type": "application/json", Prefer: "return=representation" };
        if (b.anonKey.startsWith("eyJ")) h.Authorization = "Bearer " + b.anonKey;
        const r = await fetch(b.url + "/rest/v1/" + encodeURIComponent(table) + (params.length ? "?" + params.join("&") : ""), { method: q.method, headers: h, body: q.body === undefined ? undefined : JSON.stringify(q.body) });
        const t = await r.text(); const d = t ? JSON.parse(t) : null;
        if (!r.ok) return { data: null, error: { message: (d && d.message) || ("Error " + r.status), status: r.status } };
        return { data: q.single ? (Array.isArray(d) ? d[0] ?? null : d) : d, error: null };
      } catch (e) { return { data: null, error: { message: e && e.message ? e.message : String(e) } }; }
    };
    const api = {
      select(cols) { q.select = cols || "*"; return api; },
      insert(v) { q.method = "POST"; q.body = v; return api; },
      update(v) { q.method = "PATCH"; q.body = v; return api; },
      delete() { q.method = "DELETE"; return api; },
      eq(c, v) { q.filters.push(encodeURIComponent(c) + "=eq." + encodeURIComponent(v)); return api; },
      neq(c, v) { q.filters.push(encodeURIComponent(c) + "=neq." + encodeURIComponent(v)); return api; },
      order(c, o) { q.order = encodeURIComponent(c) + (o && o.ascending === false ? ".desc" : ".asc"); return api; },
      limit(n) { q.limit = Number(n) || 0; return api; },
      single() { q.single = true; return api; },
      then(ok, bad) { return run().then(ok, bad); },
    };
    return api;
  };
  window.depof = window.depof || {};
  window.depof.backend = { from: query, config: backend };
  window.depof.db = {
    async list(name) { const id = await need(name, false); return (await call("depof_db_rows?select=*&table_id=eq." + id + "&order=created_at&limit=1000")).map(flat); },
    async add(name, data) { const id = await need(name, true); const { id: _i, created_at: _c, ...clean } = data || {}; return flat((await call("depof_db_rows", { method: "POST", body: JSON.stringify({ table_id: id, space_id: C.space, data: clean }) }))[0]); },
    async update(name, rowId, data) { await need(name, true); const cur = await call("depof_db_rows?select=data&id=eq." + encodeURIComponent(rowId)); if (!cur[0]) throw new Error("Fila no encontrada"); const { id: _i, created_at: _c, ...clean } = data || {}; return flat((await call("depof_db_rows?id=eq." + encodeURIComponent(rowId), { method: "PATCH", body: JSON.stringify({ data: { ...cur[0].data, ...clean } }) }))[0]); },
    async remove(name, rowId) { await need(name, true); await call("depof_db_rows?id=eq." + encodeURIComponent(rowId), { method: "DELETE", headers: { Prefer: "return=minimal" } }); return true; },
  };
})();
</script>`;
}
