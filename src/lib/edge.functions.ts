// Edge Functions y Edge Secrets por espacio. Solo dueño y colaboradores aprobados.
// Se ejecutan en la función depof-edge-run (sandbox QuickJS) del Supabase secundario.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const EDGE_RUN_BASE = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-edge-run";
export type EdgeFnStatus = "desplegada" | "pendiente" | "no_actualizada";
export type EdgeFn = { id: string; name: string; code: string; status: EdgeFnStatus; deployed_at: string | null; updated_at: string; updated_by: string | null };
export type EdgeSecret = { id: string; name: string; preview: string; updated_at: string };
const MAX_FNS = 20, MAX_SECRETS = 30;
export const LOVABLE_KEY = "LOVABLE_API_KEY";
/** El nombre es LOVABLE_API_KEY (también en minúsculas): no necesita valor. */
export const isLovableKeyName = (n: string) => /^lovable_api_key$/i.test(n.trim());

export const maskSecret = (v: string) => (v.length <= 4 ? "••••••••" : v.slice(0, Math.min(4, Math.floor(v.length / 4))) + "••••••••");

export function checkEdgeCode(code: string): string | null {
  if (!code.trim()) return "La función está vacía.";
  if (/^\s*import\s/m.test(code)) return "No se admite import: usa fetch() para llamar a otras APIs.";
  if (!/export\s+default\s+/.test(code)) return "Falta «export default async (req, env) => { … }».";
  return null;
}

const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({ action: z.literal("save_function"), id: z.string().uuid().optional(), name: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, "Nombre: minúsculas, números y guiones (ej.: enviar-correo)"), code: z.string().max(100_000) }),
  z.object({ action: z.literal("deploy"), id: z.string().uuid() }),
  z.object({ action: z.literal("delete_function"), id: z.string().uuid() }),
  // LOVABLE_API_KEY se acepta también en minúsculas y sin valor: Depof pone la clave al llamar a Lovable AI.
  z.object({ action: z.literal("set_secret"), name: z.string().trim().transform((n) => (/^lovable_api_key$/i.test(n) ? LOVABLE_KEY : n)).pipe(z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/, "Nombre: MAYÚSCULAS, números y _ (ej.: RESEND_API_KEY)")), value: z.string().max(8192) }),
  z.object({ action: z.literal("delete_secret"), id: z.string().uuid() }),
]);
export type EdgeOp = z.infer<typeof input>;
const wrapper = z.object({ spaceId: z.string().uuid(), user: z.string().trim().min(1).max(100), accessToken: z.string().min(20).max(8000), op: input });

type Out = { error: string } | { functions: EdgeFn[]; secrets: EdgeSecret[] } | { ok: true; id?: string };

export const edgeAdmin = createServerFn({ method: "POST" })
  .inputValidator((d) => wrapper.parse(d))
  .handler(async ({ data }): Promise<Out> => {
    try {
      const official = (await import("@/lib/officialDb.server")).getOfficialDb();
      const { data: authData, error: authError } = await official.auth.getUser(data.accessToken);
      if (authError || !authData?.user) return { error: "Tu sesión no es válida. Vuelve a iniciar sesión." };
      const { data: identity } = await (official as any).from("depof_identities").select("depof_name").eq("user_id", authData.user.id).maybeSingle();
      if (!identity?.depof_name || identity.depof_name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase() !== data.user.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase()) {
        return { error: "La identidad de tu sesión no coincide con este usuario." };
      }
      const { roleOf, secondaryDb } = await import("@/lib/spaceRole.server");
      const role = await roleOf(data.spaceId, identity.depof_name);
      if (!role) return { error: "Solo el dueño y los colaboradores aprobados del espacio pueden usar Edge." };
      const db = secondaryDb();
      const sp = data.spaceId, op = data.op;
      const own = async (table: string, id: string) => {
        const { data: row } = await db.from(table).select("id, space_id").eq("id", id).maybeSingle();
        return row && row.space_id === sp;
      };
      if (op.action === "list") {
        const [{ data: fns, error: e1 }, { data: secs, error: e2 }] = await Promise.all([
          db.from("depof_edge_functions").select("id, name, code, deployed_code, deployed_at, updated_at, updated_by").eq("space_id", sp).order("name"),
          db.from("depof_edge_secrets").select("id, name, value, updated_at").eq("space_id", sp).order("name"),
        ]);
        if (e1 || e2) return { error: (e1 ?? e2)!.message };
        return {
          functions: (fns ?? []).map((f) => ({ id: f.id, name: f.name, code: f.code, deployed_at: f.deployed_at, updated_at: f.updated_at, updated_by: f.updated_by,
            status: f.deployed_code == null ? "pendiente" : f.deployed_code === f.code ? "desplegada" : "no_actualizada" })),
          secrets: await Promise.all((secs ?? []).map(async (s) => {
            const { data: plain, error } = await (db as any).rpc("depof_decrypt_secret", { p_value: s.value });
            const value = error ? "" : String(plain ?? "");
            return { id: s.id, name: s.name, preview: s.name === LOVABLE_KEY && !error && !value ? "automática · la pone Depof" : maskSecret(value), updated_at: s.updated_at };
          })),
        };
      }
      if (op.action === "save_function") {
        const now = new Date().toISOString();
        if (op.id) {
          if (!(await own("depof_edge_functions", op.id))) return { error: "Esa función no es de este espacio." };
          const { error } = await db.from("depof_edge_functions").update({ name: op.name, code: op.code, updated_at: now, updated_by: data.user }).eq("id", op.id);
          return error ? { error: error.code === "23505" ? "Ya existe una función con ese nombre." : error.message } : { ok: true, id: op.id };
        }
        const { count } = await db.from("depof_edge_functions").select("id", { count: "exact", head: true }).eq("space_id", sp);
        if ((count ?? 0) >= MAX_FNS) return { error: `Máximo ${MAX_FNS} funciones por espacio.` };
        const { data: row, error } = await db.from("depof_edge_functions").insert({ space_id: sp, name: op.name, code: op.code, updated_by: data.user }).select("id").single();
        return error ? { error: error.code === "23505" ? "Ya existe una función con ese nombre." : error.message } : { ok: true, id: row.id };
      }
      if (op.action === "deploy") {
        const { data: row } = await db.from("depof_edge_functions").select("space_id, code").eq("id", op.id).maybeSingle();
        if (!row || row.space_id !== sp) return { error: "Esa función no es de este espacio." };
        const bad = checkEdgeCode(row.code);
        if (bad) return { error: bad };
        const { error } = await db.from("depof_edge_functions").update({ deployed_code: row.code, deployed_at: new Date().toISOString(), updated_by: data.user }).eq("id", op.id);
        return error ? { error: error.message } : { ok: true };
      }
      if (op.action === "delete_function") {
        if (!(await own("depof_edge_functions", op.id))) return { error: "Esa función no es de este espacio." };
        const { error } = await db.from("depof_edge_functions").delete().eq("id", op.id);
        return error ? { error: error.message } : { ok: true };
      }
      if (op.action === "set_secret") {
        if (!op.value && op.name !== LOVABLE_KEY) return { error: "Escribe el valor del secreto." };
        const { data: existing } = await db.from("depof_edge_secrets").select("id").eq("space_id", sp).eq("name", op.name).maybeSingle();
        if (!existing) {
          const { count } = await db.from("depof_edge_secrets").select("id", { count: "exact", head: true }).eq("space_id", sp);
          if ((count ?? 0) >= MAX_SECRETS) return { error: `Máximo ${MAX_SECRETS} secretos por espacio.` };
        }
        const { error } = await db.from("depof_edge_secrets").upsert({ space_id: sp, name: op.name, value: op.value, created_by: data.user, updated_at: new Date().toISOString() }, { onConflict: "space_id,name" });
        return error ? { error: error.message } : { ok: true };
      }
      if (!(await own("depof_edge_secrets", op.id))) return { error: "Ese secreto no es de este espacio." };
      const { error } = await db.from("depof_edge_secrets").delete().eq("id", op.id);
      return error ? { error: error.message } : { ok: true };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  });
