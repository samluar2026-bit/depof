// depof-changes: guarda y revisa las solicitudes de «Publish Changes».
// - Las solicitudes viven en ESTE proyecto (Supabase independiente de Depof).
// - Dueño y colaboradores también se leen de aquí.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STALE_MS = 5 * 60 * 1000;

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
async function role(spaceId: string, name: string): Promise<"owner" | "collaborator" | null> {
  const spaces = await official(`spaces?select=owner_name&id=eq.${spaceId}&limit=1`);
  if (!spaces.length) throw new Error("El espacio no existe.");
  if (norm(spaces[0].owner_name) === norm(name)) return "owner";
  const members = await official(`members?select=user_name&space_id=eq.${spaceId}&status=eq.approved`);
  return members.some((m: { user_name: string }) => norm(m.user_name) === norm(name)) ? "collaborator" : null;
}

async function authenticatedName(req: Request): Promise<string> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.replace(/^Bearer\\s+/i, "");
  if (!token || token.length > 8000) throw new Error("Inicia sesión en Depof para continuar.");
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user?.id) throw new Error("La sesión de Depof no es válida.");
  const { data: identity, error: identityError } = await db
    .from("depof_identities")
    .select("depof_name")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (identityError || !identity?.depof_name) throw new Error("La cuenta todavía no tiene una identidad de Depof.");
  return identity.depof_name;
}
function validOps(ops: unknown) {
  if (!Array.isArray(ops) || ops.length < 1 || ops.length > 4000) return false;
  return ops.every((o) => o && typeof o === "object" && ["create", "update", "delete"].includes(o.action) && typeof o.path === "string" && o.path.trim() && !o.path.includes("..") && !o.path.startsWith("/"));
}
async function getRequest(id: string) {
  const { data, error } = await db.from("space_change_requests").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("La solicitud ya no existe.");
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "JSON no válido." }, 400); }
  const action = String(b.action ?? "");
  let actor: string;
  try { actor = await authenticatedName(req); }
  catch (e) { return json({ error: e instanceof Error ? e.message : "Sesión no válida." }, 401); }
  try {
    if (action === "submit") {
      const spaceId = String(b.spaceId ?? ""), author = actor, summary = String(b.summary ?? "").trim();
      if (!UUID.test(spaceId) || author.length < 1 || author.length > 40 || summary.length < 1) return json({ error: "Datos incompletos." }, 400);
      if (!validOps(b.operations)) return json({ error: "Lista de cambios no válida." }, 400);
      if (!(await role(spaceId, author))) return json({ error: "Solo el propietario y los colaboradores autorizados pueden publicar cambios." }, 403);
      const { data, error } = await db.from("space_change_requests").insert({ space_id: spaceId, author_name: author, summary: summary.slice(0, 240), operations: b.operations }).select("id").single();
      if (error) throw new Error(error.message);
      return json({ id: data.id });
    }
    const requestId = String(b.requestId ?? ""), reviewer = actor;
    if (!UUID.test(requestId) || !reviewer) return json({ error: "Datos incompletos." }, 400);
    const item = await getRequest(requestId);
    const r = await role(item.space_id, reviewer);
    if (action === "delete") {
      if (r !== "owner") return json({ error: "Solo el propietario puede eliminar este cambio." }, 403);
      const { error } = await db.from("space_change_requests").delete().eq("id", requestId);
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }
    if (!r) return json({ error: "Solo el propietario y los colaboradores aprobados pueden autorizar cambios." }, 403);
    if (action === "claim") {
      const stale = item.status === "applying" && (!item.claimed_at || Date.now() - new Date(item.claimed_at).getTime() > STALE_MS);
      if (item.status !== "pending" && !stale) return json({ error: item.status === "approved" ? "Este cambio ya fue revisado." : "Este cambio se está aplicando ahora mismo." }, 409);
      const { data, error } = await db.from("space_change_requests").update({ status: "applying", claimed_at: new Date().toISOString() }).eq("id", requestId).eq("status", item.status).select("id");
      if (error) throw new Error(error.message);
      if (!data?.length) return json({ error: "Otro revisor tomó este cambio." }, 409);
      return json({ spaceId: item.space_id, operations: item.operations });
    }
    if (action === "complete" || action === "release") {
      if (item.status !== "applying") return json({ error: "Este cambio no se está aplicando." }, 409);
      const patch = action === "complete" ? { status: "approved", reviewed_by: reviewer, reviewed_at: new Date().toISOString() } : { status: "pending", claimed_at: null };
      const { error } = await db.from("space_change_requests").update(patch).eq("id", requestId);
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }
    return json({ error: "Acción no válida." }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Error" }, 400);
  }
});
