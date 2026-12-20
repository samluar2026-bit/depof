// Visitas, contraseña de la web publicada y comentarios de Soporte.
// Vive en tu Supabase "Depof" (tablas depof_site_visits, depof_site_passwords y depof_feedback).
import { createClient } from "@supabase/supabase-js";
import { DEPOF_DB_KEY } from "@/lib/depofDb";

const siteDb = createClient("https://gcvxwimitqytrracyjlt.supabase.co", DEPOF_DB_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, storageKey: "depof-site-db" },
});

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await (siteDb as any).rpc(fn, args);
  if (error) throw new Error(error.message || "No se pudo conectar con Depof");
  return data as T;
}

// ---- Visitas ----
export type VisitStats = { total: number; today: number };

// Cuenta una visita por navegador y por día (recargar no suma más).
export async function trackVisit(spaceId: string) {
  const key = `depof-visit:${spaceId}`;
  const today = new Date().toISOString().slice(0, 10);
  try { if (localStorage.getItem(key) === today) return; } catch { /* sin almacenamiento */ }
  await rpc("depof_track_visit", { p_space_id: spaceId }).catch(() => {});
  try { localStorage.setItem(key, today); } catch { /* */ }
}

export const getVisitStats = (spaceId: string) =>
  rpc<VisitStats>("depof_visit_stats", { p_space_id: spaceId }).then((s) => ({ total: Number(s?.total) || 0, today: Number(s?.today) || 0 }));

// ---- Contraseña de la web ----
const passKey = (spaceId: string) => `depof-site-pass:${spaceId}`;

export const sitePasswordEnabled = (spaceId: string) => rpc<boolean>("depof_site_password_enabled", { p_space_id: spaceId });

// newPassword vacío = quitar la contraseña. Si ya existe una, hay que dar la actual.
export const setSitePassword = (spaceId: string, current: string, newPassword: string) =>
  rpc<boolean>("depof_site_set_password", { p_space_id: spaceId, p_current: current, p_new_password: newPassword });

export async function unlockSite(spaceId: string, password: string) {
  const token = await rpc<string>("depof_site_unlock", { p_space_id: spaceId, p_password: password });
  try { localStorage.setItem(passKey(spaceId), token); } catch { /* */ }
}

// ¿Este navegador ya puso la contraseña correcta antes?
export async function siteUnlocked(spaceId: string) {
  let token = "";
  try { token = localStorage.getItem(passKey(spaceId)) ?? ""; } catch { /* */ }
  return rpc<boolean>("depof_site_check_token", { p_space_id: spaceId, p_token: token }).catch(() => false);
}

// ---- Comentarios de Soporte ----
export const sendFeedback = (name: string | null, topic: string, message: string) =>
  rpc<boolean>("depof_send_feedback", { p_name: name ?? "", p_topic: topic, p_message: message, p_page: typeof window !== "undefined" ? window.location.pathname : "" });
