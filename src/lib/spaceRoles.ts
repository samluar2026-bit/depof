// Roles de colaboradores. Se guardan en el Supabase independiente de Depof (tabla space_member_roles)
// y solo se modifican desde la Edge Function depof-roles, que comprueba dueño y colaboradores.
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { DEPOF_DB_KEY } from "@/lib/depofDb";

const URL_ = "https://gcvxwimitqytrracyjlt.supabase.co";
const ROLES_FN = `${URL_}/functions/v1/depof-roles`;
const rolesDb = createClient(URL_, DEPOF_DB_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "depof-roles" } });

export const ROLE_PERMISSIONS = [
  { key: "block_web", label: "No ver la web publicada", hint: "Al abrir /p/<dominio> verá un error 404." },
  { key: "block_server", label: "No ver «Publicar con servidor»", hint: "Al abrir /node/<espacio> verá un error 404." },
  { key: "block_publish", label: "No publicar", hint: "Sin Publicar, Publicar con servidor, Netlify ni App." },
  { key: "block_edit", label: "Solo ver archivos", hint: "No puede crear, editar ni proponer cambios." },
  { key: "block_ai", label: "No usar el Agente", hint: "Oculta el agente de IA del espacio." },
  { key: "block_export", label: "No exportar", hint: "Sin Exportar ZIP ni Exportar GitHub." },
] as const;
export type RolePermission = (typeof ROLE_PERMISSIONS)[number]["key"];
export type RolePermissions = Partial<Record<RolePermission, boolean>>;
export type MemberRole = {
  id: string; space_id: string; member_name: string; member_key: string;
  role_name: string | null; proposed_name: string | null;
  status: "none" | "pending" | "accepted" | "rejected";
  permissions: RolePermissions; perms_notice: boolean; owner_notice: string | null; updated_at: string;
};

export const roleKey = (v: string | null | undefined) => (v ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();

export async function listRoles(spaceId: string): Promise<MemberRole[]> {
  const { data, error } = await rolesDb.from("space_member_roles").select("*").eq("space_id", spaceId);
  if (error) throw new Error(error.message);
  return (data ?? []) as MemberRole[];
}

export async function getMyRole(spaceId: string, user: string | null): Promise<MemberRole | null> {
  if (!user) return null;
  const { data } = await rolesDb.from("space_member_roles").select("*").eq("space_id", spaceId).eq("member_key", roleKey(user)).maybeSingle();
  return (data as MemberRole | null) ?? null;
}

export async function rolesAction(body: { action: "propose" | "set_permissions" | "respond" | "ack_perms" | "ack_owner"; spaceId: string; user: string; member?: string; roleName?: string; permissions?: RolePermissions; accept?: boolean }) {
  let res: Response;
  try { res = await fetch(ROLES_FN, { method: "POST", headers: { "Content-Type": "application/json", apikey: DEPOF_DB_KEY }, body: JSON.stringify(body) }); }
  catch { throw new Error("No se pudo conectar con el servidor de roles."); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) throw new Error(data?.error || `Error ${res.status}`);
}

/** Roles del espacio, refrescados cada 4 s. */
export function useSpaceRoles(spaceId: string) {
  const [roles, setRoles] = useState<MemberRole[]>([]);
  const refresh = useCallback(async () => { try { setRoles(await listRoles(spaceId)); } catch { /* sin conexión: se mantiene lo último */ } }, [spaceId]);
  useEffect(() => { void refresh(); const t = setInterval(() => void refresh(), 4000); return () => clearInterval(t); }, [refresh]);
  return { roles, refresh };
}

/** Comprueba si el usuario guardado en este navegador tiene bloqueado un permiso en el espacio. */
export async function isBlocked(spaceId: string, permission: RolePermission): Promise<boolean> {
  let user: string | null = null;
  try { user = localStorage.getItem("depof-name"); } catch { /* */ }
  if (!user) return false;
  try { const role = await getMyRole(spaceId, user); return role?.permissions?.[permission] === true; } catch { return false; }
}
