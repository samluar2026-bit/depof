// depof-mysql: «Base de datos con MySQL» de los espacios de Depof, sobre TiDB Cloud (MySQL real).
// La conexión vive SOLO aquí, en el secreto TIDB_DATABASE_URL (mysql://usuario:clave@host:4000/base).
// Cada tabla de un espacio es una tabla MySQL de verdad (nombre interno t_<id>), con id y created_at automáticos.
// GET  → estado y host público (sin usuario ni clave).
// POST → { action, spaceId, user?, ... }. Leer y la mini librería depof.mysql de las webs son públicas (igual que
//        las tablas «publica» de la Base de datos); crear/editar/borrar desde el editor exige dueño o colaborador.
import { connect } from "npm:@tidbcloud/serverless@0.3.0";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

type ColType = "texto" | "numero" | "si_no" | "fecha";
type Col = { name: string; type: ColType };
const SQL_TYPE: Record<ColType, string> = { texto: "TEXT", numero: "DOUBLE", si_no: "BOOLEAN", fecha: "DATE" };
const NAME_RE = /^[a-z_][a-z0-9_]{0,39}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESERVED = new Set(["id", "created_at", "updated_at"]);

function dbUrl() {
  const url = Deno.env.get("TIDB_DATABASE_URL");
  if (!url) return null;
  try { const u = new URL(url); return /^mysqls?:$/.test(u.protocol) ? { url, host: u.hostname, database: u.pathname.replace(/^\//, "") } : null; } catch { return null; }
}
let conn: ReturnType<typeof connect> | null = null;
let ready = false;
async function sql<T = Record<string, unknown>>(q: string, params: unknown[] = []): Promise<T[]> {
  const cfg = dbUrl();
  if (!cfg) throw new Error("MYSQL_NOT_CONFIGURED");
  conn ??= connect({ url: cfg.url });
  if (!ready) {
    await conn.execute("CREATE TABLE IF NOT EXISTS depof_mysql_tables (id CHAR(36) PRIMARY KEY, space_id CHAR(36) NOT NULL, name VARCHAR(40) NOT NULL, columns JSON NOT NULL, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), UNIQUE KEY uq_space_name (space_id, name))");
    ready = true;
  }
  return (await conn.execute(q, params)) as T[];
}
const phys = (tableId: string) => "`t_" + tableId.replace(/-/g, "") + "`";
const q = (name: string) => "`" + name + "`";

const norm = (v: unknown) => String(v ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
async function roleOf(spaceId: string, user: string) {
  const [{ data: space }, { data: members }] = await Promise.all([
    db.from("spaces").select("owner_name").eq("id", spaceId).maybeSingle(),
    db.from("members").select("user_name, status").eq("space_id", spaceId),
  ]);
  if (!space) return null;
  if (norm(space.owner_name) === norm(user)) return "owner";
  return (members ?? []).some((m) => m.status === "approved" && norm(m.user_name) === norm(user)) ? "editor" : null;
}

function cleanCols(raw: unknown): Col[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 30) throw new Error("Entre 1 y 30 columnas.");
  const cols = raw.map((c) => ({ name: String(c?.name ?? ""), type: String(c?.type ?? "") as ColType }));
  for (const c of cols) {
    if (!NAME_RE.test(c.name)) throw new Error(`Nombre de columna no válido: ${c.name}`);
    if (RESERVED.has(c.name)) throw new Error('"id" y "created_at" ya los pone Depof automáticamente.');
    if (!SQL_TYPE[c.type]) throw new Error(`Tipo no válido: ${c.type}`);
  }
  if (new Set(cols.map((c) => c.name)).size !== cols.length) throw new Error("Hay columnas con el mismo nombre.");
  return cols;
}
function value(type: ColType, v: unknown) {
  if (v === "" || v === null || v === undefined) return null;
  if (type === "numero") { const n = Number(v); return Number.isFinite(n) ? n : null; }
  if (type === "si_no") return v === true || v === "true" || v === 1 ? 1 : 0;
  if (type === "fecha") { const s = String(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null; }
  return String(v).slice(0, 65000);
}
type Meta = { id: string; space_id: string; name: string; columns: Col[]; created_at: string };
const parseMeta = (r: Record<string, unknown>): Meta => ({ id: String(r.id), space_id: String(r.space_id), name: String(r.name), columns: typeof r.columns === "string" ? JSON.parse(r.columns) : r.columns as Col[], created_at: String(r.created_at) });
async function tableById(spaceId: string, id: string) {
  if (!UUID_RE.test(id)) throw new Error("Tabla no válida.");
  const [r] = await sql("SELECT * FROM depof_mysql_tables WHERE id = ? AND space_id = ?", [id, spaceId]);
  if (!r) throw new Error("Esa tabla no es de este espacio.");
  return parseMeta(r);
}
async function tableByName(spaceId: string, name: string) {
  const [r] = await sql("SELECT * FROM depof_mysql_tables WHERE space_id = ? AND name = ?", [spaceId, String(name)]);
  if (!r) throw new Error(`No existe la tabla "${name}". Créala en Base de datos con MySQL.`);
  return parseMeta(r);
}
function toRow(t: Meta, r: Record<string, unknown>) {
  const data: Record<string, unknown> = {};
  for (const c of t.columns) {
    let v = r[c.name];
    if (v !== null && v !== undefined) {
      if (c.type === "si_no") v = v === 1 || v === "1" || v === true;
      else if (c.type === "numero") v = Number(v);
      else if (c.type === "fecha") v = String(v).slice(0, 10);
    }
    data[c.name] = v ?? null;
  }
  return { id: String(r.id), table_id: t.id, space_id: t.space_id, data, created_at: String(r.created_at), updated_at: String(r.updated_at) };
}
const listRows = async (t: Meta) => (await sql(`SELECT * FROM ${phys(t.id)} ORDER BY created_at LIMIT 1000`)).map((r) => toRow(t, r));
async function insert(t: Meta, data: Record<string, unknown>) {
  const id = crypto.randomUUID();
  const cols = t.columns.filter((c) => c.name in (data ?? {}));
  await sql(`INSERT INTO ${phys(t.id)} (id${cols.map((c) => ", " + q(c.name)).join("")}) VALUES (?${cols.map(() => ", ?").join("")})`, [id, ...cols.map((c) => value(c.type, data[c.name]))]);
  return id;
}
async function update(t: Meta, id: string, data: Record<string, unknown>) {
  if (!UUID_RE.test(id)) throw new Error("Fila no válida.");
  const cols = t.columns.filter((c) => c.name in (data ?? {}));
  if (!cols.length) return;
  await sql(`UPDATE ${phys(t.id)} SET ${cols.map((c) => q(c.name) + " = ?").join(", ")} WHERE id = ?`, [...cols.map((c) => value(c.type, data[c.name])), id]);
}

const rate = new Map<string, { at: number; n: number }>();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const cfg = dbUrl();
  if (req.method === "GET") return json({ configured: !!cfg, host: cfg?.host ?? null, database: cfg?.database ?? null, engine: "MySQL (TiDB Cloud)" });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  if (!cfg) return json({ error: "Falta conectar TiDB Cloud: guarda el secreto TIDB_DATABASE_URL en las Edge Functions de Supabase.", code: "SETUP" }, 503);

  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "?";
  const now = Date.now(); const b = rate.get(ip);
  if (!b || now - b.at > 60_000) rate.set(ip, { at: now, n: 1 });
  else if (++b.n > 240) return json({ error: "Demasiadas peticiones, espera un minuto." }, 429);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "JSON no válido" }, 400); }
  const { action, spaceId } = body ?? {};
  if (!UUID_RE.test(String(spaceId))) return json({ error: "Espacio no válido" }, 400);

  try {
    // Lectura pública (editor y webs publicadas).
    if (action === "list_tables") {
      const rows = await sql("SELECT * FROM depof_mysql_tables WHERE space_id = ? ORDER BY created_at", [spaceId]);
      return json({ tables: rows.map(parseMeta) });
    }
    if (action === "list_rows") return json({ rows: await listRows(await tableById(spaceId, String(body.tableId))) });
    // Mini librería depof.mysql de las webs (como las tablas «publica»).
    if (action === "web_list") { const t = await tableByName(spaceId, body.table); return json({ rows: await listRows(t) }); }
    if (action === "web_add") { const t = await tableByName(spaceId, body.table); const id = await insert(t, body.data ?? {}); const [r] = await sql(`SELECT * FROM ${phys(t.id)} WHERE id = ?`, [id]); return json({ row: toRow(t, r) }); }
    if (action === "web_update") { const t = await tableByName(spaceId, body.table); await update(t, String(body.id), body.data ?? {}); const [r] = await sql(`SELECT * FROM ${phys(t.id)} WHERE id = ?`, [String(body.id)]); if (!r) throw new Error("Fila no encontrada"); return json({ row: toRow(t, r) }); }
    if (action === "web_remove") { const t = await tableByName(spaceId, body.table); if (!UUID_RE.test(String(body.id))) throw new Error("Fila no válida."); await sql(`DELETE FROM ${phys(t.id)} WHERE id = ?`, [String(body.id)]); return json({ ok: true }); }

    // Editor de Depof: solo dueño o colaborador aprobado.
    const user = String(body.user ?? "").slice(0, 100);
    if (!user || !(await roleOf(spaceId, user))) return json({ error: "Solo el dueño y los colaboradores del espacio pueden hacer esto." }, 403);

    if (action === "create_table") {
      const name = String(body.name ?? "");
      if (!NAME_RE.test(name)) throw new Error("Nombre de tabla no válido.");
      const cols = cleanCols(body.columns);
      const [{ n }] = await sql<{ n: number }>("SELECT COUNT(*) AS n FROM depof_mysql_tables WHERE space_id = ?", [spaceId]);
      if (Number(n) >= 50) throw new Error("Máximo 50 tablas MySQL por espacio.");
      const [dup] = await sql("SELECT id FROM depof_mysql_tables WHERE space_id = ? AND name = ?", [spaceId, name]);
      if (dup) throw new Error("Ya existe una tabla con ese nombre.");
      const id = crypto.randomUUID();
      await sql(`CREATE TABLE ${phys(id)} (id CHAR(36) PRIMARY KEY, ${cols.map((c) => `${q(c.name)} ${SQL_TYPE[c.type]} NULL`).join(", ")}, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3))`);
      try { await sql("INSERT INTO depof_mysql_tables (id, space_id, name, columns) VALUES (?, ?, ?, ?)", [id, spaceId, name, JSON.stringify(cols)]); }
      catch (e) { await sql(`DROP TABLE IF EXISTS ${phys(id)}`).catch(() => {}); throw e; }
      return json({ table: await tableById(spaceId, id) });
    }
    const t = await tableById(spaceId, String(body.tableId));
    if (action === "update_columns") {
      const cols = cleanCols(body.columns);
      const [{ existing }] = [{ existing: (await sql<{ Field: string; Type: string }>(`SHOW COLUMNS FROM ${phys(t.id)}`)) }];
      const have = new Map(existing.map((c) => [c.Field, c.Type.toLowerCase()]));
      for (const c of cols) {
        if (!have.has(c.name)) await sql(`ALTER TABLE ${phys(t.id)} ADD COLUMN ${q(c.name)} ${SQL_TYPE[c.type]} NULL`);
        else if (!have.get(c.name)!.startsWith(SQL_TYPE[c.type].toLowerCase().replace("boolean", "tinyint"))) await sql(`ALTER TABLE ${phys(t.id)} MODIFY COLUMN ${q(c.name)} ${SQL_TYPE[c.type]} NULL`);
      }
      // Quitar una columna no borra sus datos: solo deja de mostrarse (igual que la Base de datos de Depof).
      await sql("UPDATE depof_mysql_tables SET columns = ? WHERE id = ?", [JSON.stringify(cols), t.id]);
      return json({ ok: true });
    }
    if (action === "save_rows") {
      const removed: string[] = Array.isArray(body.removed) ? body.removed.slice(0, 1000).map(String) : [];
      const changed: { id: string; data: Record<string, unknown> }[] = Array.isArray(body.changed) ? body.changed.slice(0, 1000) : [];
      const added: Record<string, unknown>[] = Array.isArray(body.added) ? body.added.slice(0, 1000) : [];
      if (removed.some((id) => !UUID_RE.test(id))) throw new Error("Fila no válida.");
      if (removed.length) await sql(`DELETE FROM ${phys(t.id)} WHERE id IN (${removed.map(() => "?").join(",")})`, removed);
      for (const r of changed) await update(t, String(r.id), r.data ?? {});
      for (const d of added) await insert(t, d ?? {});
      return json({ ok: true });
    }
    if (action === "delete_table") {
      await sql(`DROP TABLE IF EXISTS ${phys(t.id)}`);
      await sql("DELETE FROM depof_mysql_tables WHERE id = ?", [t.id]);
      return json({ ok: true });
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg === "MYSQL_NOT_CONFIGURED") return json({ error: "Falta conectar TiDB Cloud.", code: "SETUP" }, 503);
    return json({ error: msg.replace(/mysql:\/\/[^@\s]+@/g, "mysql://***@").slice(0, 400) }, 400);
  }
});
