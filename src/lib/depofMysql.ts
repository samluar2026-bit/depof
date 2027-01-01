// «Base de datos con MySQL» de Depof: mismas tablas, columnas y filas que la Base de datos,
// pero guardadas en un MySQL real (TiDB Cloud) a través de la Edge Function depof-mysql.
// La conexión (usuario y clave) nunca llega al navegador: vive en el secreto TIDB_DATABASE_URL.
import type { DbColumn, DbRow, DbTable } from "@/lib/depofDb";
import { DbSetupError } from "@/lib/depofDb";

export const MYSQL_FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-mysql";
const KEY = "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh";
export const MYSQL_DEFAULT_HOST = "MySQL · TiDB Cloud";

let editor: { spaceId: string; user: string } | null = null;
export const setMysqlEditor = (spaceId: string, user: string) => { editor = { spaceId, user }; };

async function call<T>(payload: Record<string, unknown>): Promise<T> {
  const res = await fetch(MYSQL_FN, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ spaceId: editor?.spaceId, user: editor?.user, ...payload }) });
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.error) {
    if (body?.code === "SETUP") throw new DbSetupError(body.error);
    throw new Error(body?.error || `Error ${res.status}`);
  }
  return body as T;
}

let hostCache: Promise<string> | null = null;
/** Host público del servidor MySQL (sin usuario ni clave), para mostrarlo bajo el botón. */
export function mysqlHost() {
  hostCache ??= fetch(MYSQL_FN, { headers: { apikey: KEY } }).then((r) => r.json()).then((b) => (b?.host ? String(b.host) : MYSQL_DEFAULT_HOST)).catch(() => MYSQL_DEFAULT_HOST);
  return hostCache;
}

export const mysqlApi = {
  setEditor: setMysqlEditor,
  listTables: async (spaceId: string) => (await call<{ tables: DbTable[] }>({ action: "list_tables", spaceId })).tables,
  createTable: async (spaceId: string, name: string, columns: DbColumn[]) => (await call<{ table: DbTable }>({ action: "create_table", spaceId, name, columns })).table,
  updateTableColumns: (tableId: string, columns: DbColumn[]) => call({ action: "update_columns", tableId, columns }),
  deleteTable: (tableId: string) => call({ action: "delete_table", tableId }),
  listRows: async (tableId: string): Promise<DbRow[]> => (await call<{ rows: DbRow[] }>({ action: "list_rows", tableId })).rows,
  saveRows: async (tableId: string, _spaceId: string, removed: string[], changed: { id: string; data: Record<string, unknown> }[], added: Record<string, unknown>[]) => {
    await call({ action: "save_rows", tableId, removed, changed, added });
  },
};

// Mini librería que se inyecta en el preview y en /p/<dominio>:
//   await depof.mysql.list("productos")
//   await depof.mysql.add("productos", { nombre: "Taza" })
//   await depof.mysql.update("productos", id, { nombre: "Taza azul" })
//   await depof.mysql.remove("productos", id)
export function mysqlRuntimeScript(spaceId: string) {
  const cfg = JSON.stringify({ fn: MYSQL_FN, key: KEY, space: spaceId }).replace(/</g, "\\u003c");
  return `<script>
(() => {
  const C = ${cfg};
  const call = async (payload) => {
    const r = await fetch(C.fn, { method: "POST", headers: { apikey: C.key, "Content-Type": "application/json" }, body: JSON.stringify({ spaceId: C.space, ...payload }) });
    const b = await r.json().catch(() => null);
    if (!r.ok || (b && b.error)) throw new Error((b && b.error) || ("Error " + r.status));
    return b;
  };
  const flat = (r) => ({ ...(r.data || {}), id: r.id, created_at: r.created_at });
  const clean = (d) => { const { id: _i, created_at: _c, ...rest } = d || {}; return rest; };
  window.depof = window.depof || {};
  window.depof.mysql = {
    async list(table) { return (await call({ action: "web_list", table })).rows.map(flat); },
    async add(table, data) { return flat((await call({ action: "web_add", table, data: clean(data) })).row); },
    async update(table, id, data) { return flat((await call({ action: "web_update", table, id, data: clean(data) })).row); },
    async remove(table, id) { await call({ action: "web_remove", table, id }); return true; },
  };
})();
</script>`;
}
