// depof-identity: nombre de Depof ligado a un login real.
// 1) Verifica el token de la sesión (Google o correo) con el Auth de este mismo Supabase "Depof".
// 2) Lee/escribe la tabla public.depof_identities de esta base independiente con service role (RLS cerrada al público).
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const clean = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ").slice(0, 60);
const key = (s: string) => clean(s).toLocaleLowerCase();

type OfficialUser = { id: string; email?: string; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> };

async function verify(token: unknown): Promise<OfficialUser> {
  if (typeof token !== "string" || token.length < 20 || token.length > 8000) throw new Error("Tu sesión no es válida. Vuelve a iniciar sesión.");
  const { data, error } = await db.auth.getUser(token);
  const u = data?.user as OfficialUser | undefined;
  if (error || !u?.id) throw new Error("Tu sesión no es válida. Vuelve a iniciar sesión.");
  return u;
}

async function ownerOf(name: string): Promise<string | null> {
  const { data, error } = await db.from("depof_identities").select("user_id").eq("name_key", key(name)).maybeSingle();
  if (error) throw new Error("No se pudo comprobar el nombre.");
  return data?.user_id ?? null;
}

async function officialNamesInUse(): Promise<Set<string>> {
  const out = new Set<string>();
  for (const [table, col] of [["spaces", "owner_name"], ["members", "user_name"]]) {
    const { data, error } = await db.from(table).select(col);
    if (error || !data) continue;
    for (const row of data as Record<string, string | null>[]) if (row[col]) out.add(key(row[col]!));
  }
  return out;
}

async function me(user: OfficialUser, preferred: unknown) {
  const { data: row, error } = await db.from("depof_identities").select("depof_name").eq("user_id", user.id).maybeSingle();
  if (error) throw new Error("No se pudo abrir tu cuenta.");
  if (row) {
    await db.from("depof_identities").update({ last_login_at: new Date().toISOString() }).eq("user_id", user.id);
    return row.depof_name;
  }
  const free = async (n: string) => !!n && (await ownerOf(n)) === null;
  let name = "";
  const legacy = typeof user.app_metadata?.["depof_name"] === "string" ? clean(user.app_metadata["depof_name"] as string) : "";
  const pref = typeof preferred === "string" ? clean(preferred) : "";
  if (legacy && await free(legacy)) name = legacy;            // nombre que ya tenía esta cuenta
  else if (pref && await free(pref)) name = pref;             // nombre (y espacios) que usaba en este navegador
  else {
    const meta = user.user_metadata ?? {};
    const base = clean(String(meta["full_name"] || meta["name"] || (user.email ?? "").split("@")[0] || "Usuario")) || "Usuario";
    const used = await officialNamesInUse();
    name = base;
    for (let i = 2; used.has(key(name)) || !(await free(name)); i++) name = `${base} ${i}`;
  }
  const provider = String(user.app_metadata?.["provider"] ?? "email");
  const base = name;
  for (let i = 2; i < 50; i++) {
    const { error: insErr } = await db.from("depof_identities").insert({ user_id: user.id, depof_name: name, name_key: key(name), provider });
    if (!insErr) return name;
    // Otra pestaña/llamada ya creó la cuenta al mismo tiempo: usamos esa.
    const { data: again } = await db.from("depof_identities").select("depof_name").eq("user_id", user.id).maybeSingle();
    if (again) return again.depof_name;
    if (insErr.code !== "23505") { console.error("depof-identity insert", insErr); break; }
    name = `${base} ${i}`; // el nombre lo tomó otra cuenta justo ahora
  }
  throw new Error("No se pudo guardar tu nombre de Depof. Inténtalo de nuevo.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  try {
    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    if (body.action === "claimed") {
      const n = typeof body.name === "string" ? clean(body.name) : "";
      if (!n) return json({ error: "Falta el nombre." }, 400);
      return json({ claimed: (await ownerOf(n)) !== null });
    }
    const user = await verify(body.accessToken);
    if (body.action === "me") return json({ name: await me(user, body.preferred) });
    if (body.action === "rename") {
      const n = typeof body.name === "string" ? clean(body.name) : "";
      if (!n) return json({ error: "Escribe un nombre." }, 400);
      const owner = await ownerOf(n);
      if (owner && owner !== user.id) return json({ error: "Ese nombre pertenece a otra cuenta. Elige otro." }, 409);
      const { data: before } = await db.from("depof_identities").select("depof_name").eq("user_id", user.id).maybeSingle();
      const { error } = await db.from("depof_identities").upsert({ user_id: user.id, depof_name: n, name_key: key(n) }, { onConflict: "user_id" });
      if (error) return json({ error: "No se pudo guardar tu nombre de Depof." }, 500);
      // Con RLS solo el dueño edita sus espacios: el cambio de nombre mueve aquí (con la clave de servicio) sus espacios y membresías.
      const previous = before?.depof_name ? clean(before.depof_name) : "";
      if (previous && key(previous) !== key(n)) {
        const esc = previous.replace(/[\\%_]/g, (c) => "\\" + c);
        await db.from("spaces").update({ owner_name: n }).ilike("owner_name", esc);
        await db.from("members").update({ user_name: n }).ilike("user_name", esc);
      }
      return json({ name: n });
    }
    return json({ error: "Acción desconocida." }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Error" }, 401);
  }
});
