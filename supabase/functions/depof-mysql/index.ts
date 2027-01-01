// depof-mysql: «Base de datos con MySQL» de los espacios de Depof, SIN cuentas ni login externos.
// Las tablas viven en la base independiente de Depof (depof_mysql_tables + depof_mysql_rows) con tipos
// estilo MySQL (TEXT, DOUBLE, BOOLEAN, DATE). No hace falta TiDB ni ningún secreto extra.
// GET  → estado y host.
// POST → { action, spaceId, user?, ... }. Leer y la mini librería depof.mysql de las webs son públicas (igual que
//        las tablas «publica» de la Base de datos); crear/editar/borrar desde el editor exige dueño o colaborador.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const HOST = "MySQL · Depof (sin login)";

type ColType = "texto" | "numero" | "si_no" | "fecha";
type Col = { name: string; type: ColType };
const TYPES = new Set<ColType>(["texto", "numero", "si_no", "fecha"]);
const NAME_RE = /^[a-z_][a-z0-9_]{0,39}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESERVED = new Set(["id", "created_at", "updated_at"]);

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
const must = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };

function cleanCols(raw: unknown): Col[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 30) throw new Error("Entre 1 y 30 columnas.");
  const cols = raw.map((c) => ({ name: String(c?.name ?? ""), type: String(c?.type ?? "") as ColType }));
  for (const c of cols) {
    if (!NAME_RE.test(c.name)) throw new Error(`Nombre de columna no válido: ${c.name}`);
    if (RESERVED.has(c.name)) throw new Error('"id" y "created_at" ya los pone Depof automáticamente.');
    if (!TYPES.has(c.type)) throw new Error(`Tipo no válido: ${c.type}`);
  }
  if (new Set(cols.map((c) => c.name)).size !== cols.length) throw new Error("Hay columnas con el mismo nombre.");
  return cols;
}
function value(type: ColType, v: unknown) {
  if (v === "" || v === null || v === undefined) return null;
  if (type === "numero") { const n = Number(v); return Number.isFinite(n) ? n : null; }
  if (type === "si_no") return v === true || v === "true" || v === 1 || v === "1";
  if (type === "fecha") { const s = String(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null; }
  return String(v).slice(0, 65000);
}
type Meta = { id: string; space_id: string; name: string; columns: Col[]; created_at: string };
function cleanData(t: Meta, data: Record<string, unknown>, base: Record<string, unknown> = {}) {
  const out: Record<string, unknown> = { ...base };
  for (const c of t.columns) if (data && c.name in data) out[c.name] = value(c.type, data[c.name]);
  return out;
}
async function tableById(spaceId: string, id: string): Promise<Meta> {
  if (!UUID_RE.test(id)) throw new Error("Tabla no válida.");
  const r = must(await db.from("depof_mysql_tables").select("*").eq("id", id).eq("space_id", spaceId).maybeSingle());
  if (!r) throw new Error("Esa tabla no es de este espacio.");
  return r as Meta;
}
async function tableByName(spaceId: string, name: string): Promise<Meta> {
  const r = must(await db.from("depof_mysql_tables").select("*").eq("space_id", spaceId).eq("name", String(name)).maybeSingle());
  if (!r) throw new Error(`No existe la tabla "${name}". Créala en Base de datos con MySQL.`);
  return r as Meta;
}
type Row = { id: string; table_id: string; space_id: string; data: Record<string, unknown>; created_at: string; updated_at: string };
function toRow(t: Meta, r: Row) {
  const data: Record<string, unknown> = {};
  for (const c of t.columns) data[c.name] = r.data?.[c.name] ?? null;
  return { ...r, data };
}
const listRows = async (t: Meta) => (must(await db.from("depof_mysql_rows").select("*").eq("table_id", t.id).order("created_at").limit(1000)) as Row[]).map((r) => toRow(t, r));
async function insert(t: Meta, data: Record<string, unknown>) {
  const { count } = await db.from("depof_mysql_rows").select("id", { count: "exact", head: true }).eq("table_id", t.id);
  if ((count ?? 0) >= 5000) throw new Error("Máximo 5000 filas por tabla.");
  return must(await db.from("depof_mysql_rows").insert({ table_id: t.id, space_id: t.space_id, data: cleanData(t, data) }).select("*").single()) as Row;
}
async function update(t: Meta, id: string, data: Record<string, unknown>) {
  if (!UUID_RE.test(id)) throw new Error("Fila no válida.");
  const cur = must(await db.from("depof_mysql_rows").select("*").eq("id", id).eq("table_id", t.id).maybeSingle()) as Row | null;
  if (!cur) throw new Error("Fila no encontrada");
  return must(await db.from("depof_mysql_rows").update({ data: cleanData(t, data, cur.data), updated_at: new Date().toISOString() }).eq("id", id).select("*").single()) as Row;
}

const rate = new Map<string, { at: number; n: number }>();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method === "GET") return json({ configured: true, host: HOST, database: "depof", engine: "MySQL (Depof, sin login)" });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "?";
  const now = Date.now(); const b = rate.get(ip);
  if (!b || now - b.at > 60_000) rate.set(ip, { at: now, n: 1 });
  else if (++b.n > 240) return json({ error: "Demasiadas peticiones, espera un minuto." }, 429);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "JSON no válido" }, 400); }
  const { action, spaceId } = body ?? {};
  if (!UUID_RE.test(String(spaceId))) return json({ error: "Espacio no válido" }, 400);

  try {
    if (action === "list_tables") return json({ tables: must(await db.from("depof_mysql_tables").select("*").eq("space_id", spaceId).order("created_at")) });
    if (action === "list_rows") return json({ rows: await listRows(await tableById(spaceId, String(body.tableId))) });
    if (action === "web_list") return json({ rows: await listRows(await tableByName(spaceId, body.table)) });
    if (action === "web_add") { const t = await tableByName(spaceId, body.table); return json({ row: toRow(t, await insert(t, body.data ?? {})) }); }
    if (action === "web_update") { const t = await tableByName(spaceId, body.table); return json({ row: toRow(t, await update(t, String(body.id), body.data ?? {})) }); }
    if (action === "web_remove") { const t = await tableByName(spaceId, body.table); if (!UUID_RE.test(String(body.id))) throw new Error("Fila no válida."); must(await db.from("depof_mysql_rows").delete().eq("id", String(body.id)).eq("table_id", t.id)); return json({ ok: true }); }

    const user = String(body.user ?? "").slice(0, 100);
    if (!user || !(await roleOf(spaceId, user))) return json({ error: "Solo el dueño y los colaboradores del espacio pueden hacer esto." }, 403);

    if (action === "create_table") {
      const name = String(body.name ?? "");
      if (!NAME_RE.test(name)) throw new Error("Nombre de tabla no válido.");
      const columns = cleanCols(body.columns);
      const { count } = await db.from("depof_mysql_tables").select("id", { count: "exact", head: true }).eq("space_id", spaceId);
      if ((count ?? 0) >= 50) throw new Error("Máximo 50 tablas MySQL por espacio.");
      const r = await db.from("depof_mysql_tables").insert({ space_id: spaceId, name, columns }).select("*").single();
      if (r.error) throw new Error(r.error.code === "23505" ? "Ya existe una tabla con ese nombre." : r.error.message);
      return json({ table: r.data });
    }
    const t = await tableById(spaceId, String(body.tableId));
    if (action === "update_columns") {
      // Quitar una columna no borra sus datos: solo deja de mostrarse (igual que la Base de datos de Depof).
      must(await db.from("depof_mysql_tables").update({ columns: cleanCols(body.columns) }).eq("id", t.id));
      return json({ ok: true });
    }
    if (action === "save_rows") {
      const removed: string[] = Array.isArray(body.removed) ? body.removed.slice(0, 1000).map(String) : [];
      const changed: { id: string; data: Record<string, unknown> }[] = Array.isArray(body.changed) ? body.changed.slice(0, 1000) : [];
      const added: Record<string, unknown>[] = Array.isArray(body.added) ? body.added.slice(0, 1000) : [];
      if (removed.some((id) => !UUID_RE.test(id))) throw new Error("Fila no válida.");
      if (removed.length) must(await db.from("depof_mysql_rows").delete().in("id", removed).eq("table_id", t.id));
      for (const r of changed) await update(t, String(r.id), r.data ?? {});
      for (const d of added) await insert(t, d ?? {});
      return json({ ok: true });
    }
    if (action === "delete_table") { must(await db.from("depof_mysql_tables").delete().eq("id", t.id)); return json({ ok: true }); }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    return json({ error: (e instanceof Error ? e.message : String(e)).slice(0, 400) }, 400);
  }
});
