// depof-roles: roles de colaboradores de un espacio.
// - propose: el dueño propone un nombre de rol → el colaborador lo acepta o rechaza.
// - respond: el colaborador acepta/rechaza; si rechaza, el dueño recibe un aviso.
// - set_permissions: el dueño cambia permisos → el colaborador recibe un aviso.
// - ack_perms / ack_owner: marcan los avisos como vistos.
// Dueño y colaboradores se leen de este Supabase "Depof".
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const norm = (v: unknown) => String(v ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PERMS = ["block_web", "block_server", "block_publish", "block_edit", "block_ai", "block_export"] as const;

// Lee de este mismo Supabase "Depof" (antes leía la base de Lovable Cloud).
async function official(path: string) {
  const [table, query] = path.split("?");
  const p = new URLSearchParams(query);
  let q: any = db.from(table).select(p.get("select") ?? "*");
  for (const [k, v] of p.entries()) {
    if (k === "select") continue;
    if (k === "limit") { q = q.limit(Number(v)); continue; }
    if (v.startsWith("eq.")) q = q.eq(k, v.slice(3));
  }
  const { data, error } = await q;
  if (error) throw new Error("No se pudo leer la base de Depof.");
  return data ?? [];
}
async function spaceInfo(spaceId: string) {
  const spaces = await official(`spaces?select=owner_name&id=eq.${spaceId}&limit=1`);
  if (!spaces.length) throw new Error("El espacio no existe.");
  const members: { user_name: string }[] = await official(`members?select=user_name&space_id=eq.${spaceId}&status=eq.approved`);
  return { owner: String(spaces[0].owner_name ?? ""), collaborators: members.map((m) => m.user_name) };
}
async function getRow(spaceId: string, key: string) {
  const { data, error } = await db.from("space_member_roles").select("*").eq("space_id", spaceId).eq("member_key", key).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}
async function upsert(spaceId: string, member: string, patch: Record<string, unknown>) {
  const key = norm(member);
  const row = await getRow(spaceId, key);
  const values = { ...patch, updated_at: new Date().toISOString() };
  const q = row
    ? db.from("space_member_roles").update(values).eq("id", row.id)
    : db.from("space_member_roles").insert({ space_id: spaceId, member_name: member.trim(), member_key: key, ...values });
  const { error } = await q;
  if (error) throw new Error(error.message);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "JSON no válido." }, 400); }
  const action = String(b.action ?? "");
  const spaceId = String(b.spaceId ?? "");
  const user = String(b.user ?? "").trim();
  const member = String(b.member ?? user).trim();
  if (!UUID.test(spaceId) || !user || !member || user.length > 100 || member.length > 100) return json({ error: "Datos incompletos." }, 400);
  try {
    const info = await spaceInfo(spaceId);
    const isOwner = norm(info.owner) === norm(user);
    const collaborator = info.collaborators.find((c) => norm(c) === norm(member));
    if (["propose", "set_permissions", "ack_owner"].includes(action)) {
      if (!isOwner) return json({ error: "Solo el propietario puede gestionar roles." }, 403);
      if (!collaborator && action !== "ack_owner") return json({ error: "Esa persona no es colaborador aprobado de este espacio." }, 400);
    } else if (["respond", "ack_perms"].includes(action)) {
      if (norm(user) !== norm(member) || !collaborator) return json({ error: "Solo el propio colaborador puede responder." }, 403);
    } else return json({ error: "Acción no válida." }, 400);

    if (action === "propose") {
      const roleName = String(b.roleName ?? "").trim().replace(/\s+/g, " ");
      if (roleName.length < 1 || roleName.length > 30) return json({ error: "El nombre del rol debe tener entre 1 y 30 caracteres." }, 400);
      await upsert(spaceId, collaborator!, { proposed_name: roleName, status: "pending", owner_notice: null });
    } else if (action === "set_permissions") {
      const raw = (b.permissions ?? {}) as Record<string, unknown>;
      const permissions = Object.fromEntries(PERMS.map((p) => [p, raw[p] === true]));
      await upsert(spaceId, collaborator!, { permissions, perms_notice: true });
    } else if (action === "respond") {
      const row = await getRow(spaceId, norm(member));
      if (!row || row.status !== "pending" || !row.proposed_name) return json({ error: "No hay ningún nombre pendiente." }, 409);
      const accept = b.accept === true;
      const patch = accept
        ? { role_name: row.proposed_name, proposed_name: null, status: "accepted", owner_notice: null }
        : { status: "rejected", owner_notice: "rejected" };
      const { error } = await db.from("space_member_roles").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", row.id);
      if (error) throw new Error(error.message);
    } else if (action === "ack_perms") {
      const { error } = await db.from("space_member_roles").update({ perms_notice: false }).eq("space_id", spaceId).eq("member_key", norm(member));
      if (error) throw new Error(error.message);
    } else if (action === "ack_owner") {
      const { error } = await db.from("space_member_roles").update({ owner_notice: null, proposed_name: null }).eq("space_id", spaceId).eq("member_key", norm(member));
      if (error) throw new Error(error.message);
    }
    return json({ ok: true });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Error" }, 400);
  }
});
