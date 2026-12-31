// SOLO servidor: el Backend propio de Depof. Lo usan /api/public/backend y las Server Functions del panel.
// Todo vive en la base independiente de Depof (la misma de spaces, files y depof_db_*):
//  · Clave del espacio: solo su hash SHA-256 en space_secrets (__backend_key_hash). La clave real va
//    a Vercel como variable del servidor DEPOF_BACKEND_KEY y no se muestra nunca.
//  · Base de datos: depof_db_tables / depof_db_rows del espacio (desde el servidor, también tablas privadas).
//  · depof.auth: las mismas funciones depof_auth_* de las webs publicadas.
//  · Clave-valor: tabla privada "_kv" del propio espacio (se crea sola).
import {
  BACKEND_ENDPOINT, BACKEND_ENV_NAMES, BACKEND_HASH_NAME, BACKEND_KEY_ENV, BACKEND_KEY_RE, BACKEND_KV_TABLE,
  BACKEND_SPACE_ENV, BACKEND_URL_ENV, BROWSER_ACTIONS, newBackendKey, sha256Hex, type BackendAction,
} from "./depofBackend";
import { plainSecret } from "./secretValue.server";

const db = async () => (await import("./officialDb.server")).getOfficialDb() as any;

export class BackendError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

// ───────────── Clave del espacio ─────────────

export async function backendConnected(spaceId: string) {
  const d = await db();
  const { count } = await d.from("space_secrets").select("id", { count: "exact", head: true }).eq("space_id", spaceId).eq("name", BACKEND_HASH_NAME);
  return (count ?? 0) > 0;
}

/** Crea (o rota) la clave y deja las 3 variables del servidor listas para Publicar con servidor. */
export async function connectBackend(spaceId: string) {
  const { saveEnv } = await import("./env.server");
  const d = await db();
  const key = newBackendKey();
  await d.from("space_secrets").delete().eq("space_id", spaceId).eq("name", BACKEND_HASH_NAME);
  const { error } = await d.from("space_secrets").insert({ space_id: spaceId, name: BACKEND_HASH_NAME, value: await sha256Hex(key), token: "dbkh_" + crypto.randomUUID().replace(/-/g, "") });
  if (error) throw new BackendError("No se pudo crear la clave del backend.", 500);
  await saveEnv(spaceId, BACKEND_KEY_ENV, key);
  await saveEnv(spaceId, BACKEND_URL_ENV, BACKEND_ENDPOINT);
  await saveEnv(spaceId, BACKEND_SPACE_ENV, spaceId);
}

export async function disconnectBackend(spaceId: string) {
  const d = await db();
  await d.from("space_secrets").delete().eq("space_id", spaceId).eq("name", BACKEND_HASH_NAME);
  await d.from("space_secrets").delete().eq("space_id", spaceId).in("name", BACKEND_ENV_NAMES.map((n) => "__env:" + n));
}

function sameHex(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyBackendKey(spaceId: string, key: string) {
  if (!/^[0-9a-f-]{36}$/i.test(spaceId)) throw new BackendError("Falta el espacio (cabecera x-depof-space).", 400);
  if (!BACKEND_KEY_RE.test(key)) throw new BackendError("Clave del backend no válida.", 401);
  const d = await db();
  const { data } = await d.from("space_secrets").select("value").eq("space_id", spaceId).eq("name", BACKEND_HASH_NAME).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const stored = await plainSecret(d, data?.value);
  if (!stored || !sameHex(stored, await sha256Hex(key))) throw new BackendError("Clave del backend no válida o desconectada.", 401);
}

// ───────────── Acciones ─────────────

type Params = Record<string, unknown>;
type Table = { id: string; name: string; columns: { name: string; type: string }[]; access: "publica" | "lectura" | "privada" };
const str = (v: unknown, name: string, max = 500) => {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new BackendError(`Falta «${name}».`);
  return v;
};
const obj = (v: unknown) => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new BackendError("«data» debe ser un objeto.");
  if (JSON.stringify(v).length > 100_000) throw new BackendError("«data» es demasiado grande (máx. 100 KB).");
  return v as Record<string, unknown>;
};
const uuid = (v: unknown) => {
  if (typeof v !== "string" || !/^[0-9a-f-]{36}$/i.test(v)) throw new BackendError("«id» no es válido.");
  return v;
};

async function findTable(spaceId: string, name: unknown): Promise<Table> {
  const d = await db();
  const { data } = await d.from("depof_db_tables").select("id, name, columns, access").eq("space_id", spaceId).eq("name", str(name, "table", 40)).maybeSingle();
  if (!data) throw new BackendError(`La tabla «${String(name)}» no existe en este espacio.`, 404);
  return { ...data, access: data.access ?? "publica" } as Table;
}

function guard(table: Table, write: boolean, browser: boolean) {
  if (!browser) return;
  if (table.access === "privada") throw new BackendError(`La tabla «${table.name}» es privada: úsala solo desde tu servidor.`, 403);
  if (write && table.access !== "publica") throw new BackendError(`La tabla «${table.name}» es de solo lectura para el navegador.`, 403);
}

async function kvTable(spaceId: string) {
  const d = await db();
  const { data } = await d.from("depof_db_tables").select("id").eq("space_id", spaceId).eq("name", BACKEND_KV_TABLE).maybeSingle();
  if (data) return data.id as string;
  const { data: made, error } = await d.from("depof_db_tables").insert({ space_id: spaceId, name: BACKEND_KV_TABLE, columns: [{ name: "key", type: "texto" }, { name: "value", type: "texto" }], access: "privada" }).select("id").single();
  if (error || !made) {
    const { data: again } = await d.from("depof_db_tables").select("id").eq("space_id", spaceId).eq("name", BACKEND_KV_TABLE).maybeSingle();
    if (again) return again.id as string;
    throw new BackendError("No se pudo crear el almacén clave-valor.", 500);
  }
  return made.id as string;
}

async function authRpc(fn: string, args: Params) {
  const d = await db();
  const { data, error } = await d.rpc(fn, args);
  if (error) throw new BackendError(error.message || "depof.auth no respondió.", 400);
  return data;
}

export async function runBackend(spaceId: string, action: BackendAction, p: Params, browser: boolean): Promise<unknown> {
  if (browser && !BROWSER_ACTIONS.includes(action)) throw new BackendError("Esa acción solo se puede usar desde tu servidor.", 403);
  const d = await db();
  switch (action) {
    case "ping": {
      const { data } = await d.from("spaces").select("name").eq("id", spaceId).maybeSingle();
      return { ok: true, space: spaceId, name: data?.name ?? null, time: new Date().toISOString() };
    }
    case "db.tables": {
      const { data, error } = await d.from("depof_db_tables").select("name, columns, access, created_at").eq("space_id", spaceId).neq("name", BACKEND_KV_TABLE).order("created_at");
      if (error) throw new BackendError(error.message, 500);
      return (data ?? []).filter((t: Table) => !browser || t.access !== "privada");
    }
    case "db.list": {
      const t = await findTable(spaceId, p["table"]); guard(t, false, browser);
      const limit = Math.min(1000, Math.max(1, Number(p["limit"]) || 100));
      const offset = Math.max(0, Number(p["offset"]) || 0);
      const { data, error } = await d.from("depof_db_rows").select("id, data, created_at, updated_at").eq("table_id", t.id).order("created_at").range(offset, offset + limit - 1);
      if (error) throw new BackendError(error.message, 500);
      return (data ?? []).map((r: { id: string; data: Params; created_at: string; updated_at: string }) => ({ id: r.id, ...r.data, created_at: r.created_at, updated_at: r.updated_at }));
    }
    case "db.get": {
      const t = await findTable(spaceId, p["table"]); guard(t, false, browser);
      const { data } = await d.from("depof_db_rows").select("id, data, created_at, updated_at").eq("table_id", t.id).eq("id", uuid(p["id"])).maybeSingle();
      return data ? { id: data.id, ...data.data, created_at: data.created_at, updated_at: data.updated_at } : null;
    }
    case "db.add": {
      const t = await findTable(spaceId, p["table"]); guard(t, true, browser);
      const { data, error } = await d.from("depof_db_rows").insert({ table_id: t.id, space_id: spaceId, data: obj(p["data"]) }).select("id, data, created_at").single();
      if (error) throw new BackendError(error.message, 500);
      return { id: data.id, ...data.data, created_at: data.created_at };
    }
    case "db.update": {
      const t = await findTable(spaceId, p["table"]); guard(t, true, browser);
      const id = uuid(p["id"]);
      const { data: row } = await d.from("depof_db_rows").select("data").eq("table_id", t.id).eq("id", id).maybeSingle();
      if (!row) throw new BackendError("Esa fila no existe.", 404);
      const merged = { ...(row.data ?? {}), ...obj(p["data"]) };
      const { error } = await d.from("depof_db_rows").update({ data: merged }).eq("table_id", t.id).eq("id", id);
      if (error) throw new BackendError(error.message, 500);
      return { id, ...merged };
    }
    case "db.remove": {
      const t = await findTable(spaceId, p["table"]); guard(t, true, browser);
      const { error } = await d.from("depof_db_rows").delete().eq("table_id", t.id).eq("id", uuid(p["id"]));
      if (error) throw new BackendError(error.message, 500);
      return { ok: true };
    }
    case "auth.sign_up":
      return authRpc("depof_auth_sign_up", { p_space_id: spaceId, p_email: str(p["email"], "email", 200), p_password: str(p["password"], "password", 200), p_name: typeof p["name"] === "string" ? p["name"].slice(0, 100) : "" });
    case "auth.sign_in":
      return authRpc("depof_auth_sign_in", { p_space_id: spaceId, p_email: str(p["email"], "email", 200), p_password: str(p["password"], "password", 200) });
    case "auth.me":
      return authRpc("depof_auth_get_user", { p_space_id: spaceId, p_token: str(p["token"], "token", 500) });
    case "auth.sign_out":
      await authRpc("depof_auth_sign_out", { p_token: str(p["token"], "token", 500) });
      return { ok: true };
    case "kv.get": case "kv.set": case "kv.delete": case "kv.list": {
      const tableId = await kvTable(spaceId);
      if (action === "kv.list") {
        const { data } = await d.from("depof_db_rows").select("data").eq("table_id", tableId).order("created_at").limit(1000);
        return (data ?? []).map((r: { data: { key: string } }) => r.data.key);
      }
      const key = str(p["key"], "key", 200);
      const { data: row } = await d.from("depof_db_rows").select("id, data").eq("table_id", tableId).eq("data->>key", key).maybeSingle();
      if (action === "kv.get") { if (!row) return null; try { return JSON.parse(row.data.value); } catch { return row.data.value; } }
      if (action === "kv.delete") { if (row) await d.from("depof_db_rows").delete().eq("id", row.id); return { ok: true }; }
      const value = JSON.stringify(p["value"] ?? null);
      if (value.length > 100_000) throw new BackendError("El valor es demasiado grande (máx. 100 KB).");
      const res = row
        ? await d.from("depof_db_rows").update({ data: { key, value } }).eq("id", row.id)
        : await d.from("depof_db_rows").insert({ table_id: tableId, space_id: spaceId, data: { key, value } });
      if (res.error) throw new BackendError(res.error.message, 500);
      return { ok: true };
    }
  }
  throw new BackendError("Acción desconocida.", 400);
}
