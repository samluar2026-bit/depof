import { ENV_PREFIX, ENV_PROJECTS_NAME, newEnvId, type EnvVarInfo } from "./depofEnv";
import { plainSecret } from "./secretValue.server";

// Base OFICIAL de Depof (Lovable Cloud): ahí están spaces, members y space_secrets.
// No usar supabaseAdmin: con DEPOF_SUPABASE_URL apunta a la base secundaria, donde no hay espacios
// y el dueño salía como "sin permiso".
const admin = async () => (await import("./officialDb.server")).getOfficialDb();
const ENV_LIKE = "\\_\\_env:%";

export async function spaceRole(spaceId: string, userName: string): Promise<"owner" | "member" | "none"> {
  const db = await admin();
  const { data: sp } = await db.from("spaces").select("owner_name").eq("id", spaceId).maybeSingle();
  if (!sp) return "none";
  const normalizeName = (value: string | null | undefined) => (value ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  if (normalizeName(sp.owner_name) === normalizeName(userName)) return "owner";
  const { data: ms } = await db.from("members").select("user_name, status").eq("space_id", spaceId);
  return (ms ?? []).some((m) => m.status === "approved" && normalizeName(m.user_name) === normalizeName(userName)) ? "member" : "none";
}

export async function listEnv(spaceId: string): Promise<EnvVarInfo[]> {
  const db = await admin();
  const { data } = await db.from("space_secrets" as never).select("name, token, created_at").eq("space_id", spaceId).like("name", ENV_LIKE).order("name");
  return ((data ?? []) as { name: string; token: string; created_at: string | null }[]).map((r) => ({ id: r.token, name: r.name.slice(ENV_PREFIX.length), created_at: r.created_at }));
}

export async function countEnv(spaceId: string) {
  const db = await admin();
  const { count } = await db.from("space_secrets" as never).select("id", { count: "exact", head: true }).eq("space_id", spaceId).like("name", ENV_LIKE);
  return count ?? 0;
}

export async function saveEnv(spaceId: string, name: string, value: string) {
  const db = await admin();
  const id = newEnvId();
  await db.from("space_secrets" as never).delete().eq("space_id", spaceId).eq("name", ENV_PREFIX + name);
  const { error } = await db.from("space_secrets" as never).insert({ space_id: spaceId, name: ENV_PREFIX + name, value, token: id } as never);
  if (error) throw new Error("No se pudo guardar la variable.");
  return id;
}

export async function deleteEnv(spaceId: string, id: string) {
  const db = await admin();
  await db.from("space_secrets" as never).delete().eq("space_id", spaceId).eq("token", id).like("name", ENV_LIKE);
}

export async function envValues(spaceId: string): Promise<Record<string, string>> {
  const db = await admin();
  const { data } = await db.from("space_secrets" as never).select("name, value").eq("space_id", spaceId).like("name", ENV_LIKE);
  const out: Record<string, string> = {};
  // Los valores están cifrados en la base: se descifran aquí para que Vercel reciba el valor real.
  for (const r of (data ?? []) as { name: string; value: string }[]) out[r.name.slice(ENV_PREFIX.length)] = (await plainSecret(db, r.value)) ?? "";
  return out;
}

// Proyectos de Vercel que pueden recibir las variables de este espacio (los crea "Publicar con servidor").
export async function allowedProjects(spaceId: string): Promise<string[]> {
  const db = await admin();
  const { data } = await db.from("space_secrets" as never).select("value").eq("space_id", spaceId).eq("name", ENV_PROJECTS_NAME).maybeSingle();
  try { const list = JSON.parse((await plainSecret(db, (data as { value?: string } | null)?.value)) ?? "[]"); return Array.isArray(list) ? list.filter((x) => typeof x === "string") : []; }
  catch { return []; }
}

export async function allowProject(spaceId: string, projectId: string) {
  const list = await allowedProjects(spaceId);
  if (list.includes(projectId)) return;
  const next = [projectId, ...list].slice(0, 10);
  const db = await admin();
  await db.from("space_secrets" as never).delete().eq("space_id", spaceId).eq("name", ENV_PROJECTS_NAME);
  await db.from("space_secrets" as never).insert({ space_id: spaceId, name: ENV_PROJECTS_NAME, value: JSON.stringify(next), token: newEnvId() } as never);
}
