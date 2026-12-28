// RLS automático de la Base de datos de Depof.
// Cada tabla del espacio tiene un acceso: "publica" (la web lee y escribe), "lectura" (la web solo lee)
// o "privada" (la web no puede ni leer). Lo hace cumplir la propia base (políticas RLS en
// depof_db_tables / depof_db_rows, migración 20261228030000_depof_db_access.sql).
// Las tablas protegidas solo se editan desde aquí, en el servidor, comprobando dueño/colaborador.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";

export type DbAccess = "publica" | "lectura" | "privada";
const norm = (v: string | null | undefined) => (v ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();

function secondaryDb() {
  const url = process.env["DEPOF_SUPABASE_URL"];
  const key = process.env["DEPOF_SERVICE_ROLE_KEY"];
  if (!url || !key) throw new Error("Falta configurar DEPOF_SUPABASE_URL y DEPOF_SERVICE_ROLE_KEY en el servidor de Depof.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function roleOf(spaceId: string, user: string): Promise<"owner" | "editor" | null> {
  const official = (await import("@/lib/officialDb.server")).getOfficialDb();
  const [{ data: space }, { data: members }] = await Promise.all([
    official.from("spaces").select("owner_name").eq("id", spaceId).maybeSingle(),
    official.from("members").select("user_name, status").eq("space_id", spaceId),
  ]);
  if (!space) return null;
  if (norm(space.owner_name) === norm(user)) return "owner";
  return (members ?? []).some((m) => m.status === "approved" && norm(m.user_name) === norm(user)) ? "editor" : null;
}

const json = z.record(z.string(), z.unknown());
const input = z.object({
  spaceId: z.string().uuid(),
  user: z.string().trim().min(1).max(100),
  tableId: z.string().uuid(),
  action: z.enum(["set_access", "list_rows", "save_rows", "update_columns", "delete_table"]),
  access: z.enum(["publica", "lectura", "privada"]).optional(),
  removed: z.array(z.string().uuid()).max(1000).optional(),
  changed: z.array(z.object({ id: z.string().uuid(), data: json })).max(1000).optional(),
  added: z.array(json).max(1000).optional(),
  columns: z.array(z.object({ name: z.string().regex(/^[a-z_][a-z0-9_]{0,39}$/), type: z.enum(["texto", "numero", "si_no", "fecha"]) })).max(50).optional(),
});

export const dbEditor = createServerFn({ method: "POST" })
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data }) => {
    try {
      const role = await roleOf(data.spaceId, data.user);
      if (!role) return { error: "Solo el dueño y los colaboradores del espacio pueden hacer esto." };
      if (data.action === "set_access" && role !== "owner") return { error: "Solo el dueño del espacio puede cambiar el RLS." };
      const db = secondaryDb();
      const { data: table } = await db.from("depof_db_tables").select("id, space_id, access").eq("id", data.tableId).maybeSingle();
      if (!table || table.space_id !== data.spaceId) return { error: "Esa tabla no es de este espacio." };
      const t = data.tableId;
      if (data.action === "set_access") {
        const { error } = await db.from("depof_db_tables").update({ access: data.access ?? "publica" }).eq("id", t);
        return error ? { error: "No se pudo aplicar el RLS: " + error.message } : { ok: true, access: data.access ?? "publica" };
      }
      if (data.action === "list_rows") {
        const { data: rows, error } = await db.from("depof_db_rows").select("*").eq("table_id", t).order("created_at").limit(1000);
        return error ? { error: error.message } : { rows: rows ?? [] };
      }
      if (data.action === "save_rows") {
        if (data.removed?.length) { const { error } = await db.from("depof_db_rows").delete().eq("table_id", t).in("id", data.removed); if (error) return { error: error.message }; }
        for (const r of data.changed ?? []) { const { error } = await db.from("depof_db_rows").update({ data: r.data }).eq("table_id", t).eq("id", r.id); if (error) return { error: error.message }; }
        if (data.added?.length) { const { error } = await db.from("depof_db_rows").insert(data.added.map((d) => ({ table_id: t, space_id: data.spaceId, data: d }))); if (error) return { error: error.message }; }
        return { ok: true };
      }
      if (data.action === "update_columns") {
        const { error } = await db.from("depof_db_tables").update({ columns: data.columns ?? [] }).eq("id", t);
        return error ? { error: error.message } : { ok: true };
      }
      const { error } = await db.from("depof_db_tables").delete().eq("id", t);
      return error ? { error: error.message } : { ok: true };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  });
