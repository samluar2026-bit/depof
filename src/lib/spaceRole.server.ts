// SOLO servidor: rol de un usuario en un espacio (base oficial) y cliente admin del Supabase secundario.
import { createClient } from "@supabase/supabase-js";

const norm = (v: string | null | undefined) => (v ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();

export function secondaryDb() {
  const url = process.env["DEPOF_SUPABASE_URL"];
  const key = process.env["DEPOF_SERVICE_ROLE_KEY"];
  if (!url || !key) throw new Error("Falta configurar DEPOF_SUPABASE_URL y DEPOF_SERVICE_ROLE_KEY en el servidor de Depof.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function roleOf(spaceId: string, user: string): Promise<"owner" | "editor" | null> {
  const official = (await import("@/lib/officialDb.server")).getOfficialDb();
  const [{ data: space }, { data: members }] = await Promise.all([
    official.from("spaces").select("owner_name").eq("id", spaceId).maybeSingle(),
    official.from("members").select("user_name, status").eq("space_id", spaceId),
  ]);
  if (!space) return null;
  if (norm(space.owner_name) === norm(user)) return "owner";
  return (members ?? []).some((m) => m.status === "approved" && norm(m.user_name) === norm(user)) ? "editor" : null;
}

