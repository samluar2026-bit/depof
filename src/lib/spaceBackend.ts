// «Añadir tu propio backend»: enlace de un proyecto Supabase propio para un espacio.
// Se guarda en public.depof_space_backends (base independiente de Depof, con RLS:
// todos leen el enlace; solo el dueño o un colaborador aprobado lo cambia o lo quita).
import { supabase } from "@/integrations/supabase/client";
import { authClient } from "@/integrations/supabase/authClient";

export type SpaceBackend = { space_id: string; url: string; host: string; updated_at: string };
export const BACKEND_CHANGED_EVENT = "depof-backend-changed";
const table = () => (supabase as any).from("depof_space_backends");

/**
 * Acepta «https://abc.supabase.co», «abc.supabase.co», el enlace del panel
 * «https://supabase.com/dashboard/project/abc» o un dominio propio https.
 */
export function normalizeBackendUrl(input: string): { url: string; host: string } | null {
  const raw = input.trim();
  if (!raw) return null;
  const dashboard = raw.match(/supabase\.com\/dashboard\/project\/([a-z0-9]{10,40})/i);
  if (dashboard) { const ref = dashboard[1]!.toLowerCase(); return { url: `https://${ref}.supabase.co`, host: `db.${ref}.supabase.co` }; }
  let parsed: URL;
  try { parsed = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { return null; }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const hostname = parsed.hostname.toLowerCase().replace(/^db\./, "");
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(hostname)) return null;
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(hostname) || /^\d+(\.\d+){3}$/.test(hostname)) return null;
  const ref = hostname.match(/^([a-z0-9]+)\.supabase\.co$/)?.[1];
  return { url: `https://${hostname}`, host: ref ? `db.${ref}.supabase.co` : hostname };
}

/** Comprueba que el enlace responde como un proyecto Supabase (pide su apikey). */
export async function checkBackendUrl(url: string) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${url}/auth/v1/health`, { signal: controller.signal });
    const body = await res.text().catch(() => "");
    const looksSupabase = (res.status === 401 && /api ?key/i.test(body)) || (res.ok && /gotrue|"version"|"name"/i.test(body));
    if (!looksSupabase) throw new Error("Ese enlace respondió, pero no parece un proyecto Supabase. Copia la URL del proyecto (Project Settings → API).");
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("Ese enlace")) throw e;
    throw new Error("No se pudo conectar con ese enlace. Revisa que esté bien escrito y que el proyecto Supabase esté activo (no pausado).");
  } finally { window.clearTimeout(timer); }
}

export async function getSpaceBackend(spaceId: string): Promise<SpaceBackend | null> {
  const { data, error } = await table().select("space_id, url, host, updated_at").eq("space_id", spaceId).maybeSingle();
  if (error) return null;
  return data as SpaceBackend | null;
}

function friendly(message: string) {
  if (/row-level security|permission denied/i.test(message)) return "Solo el dueño o un colaborador aprobado puede cambiar el backend de este espacio.";
  return message || "No se pudo guardar el enlace.";
}

export async function saveSpaceBackend(spaceId: string, value: { url: string; host: string }) {
  const { data: auth } = await authClient.auth.getUser();
  if (!auth.user) throw new Error("Inicia sesión con tu correo y contraseña de Depof para guardar el enlace.");
  const { data, error } = await table().upsert({ space_id: spaceId, url: value.url, host: value.host, updated_by: auth.user.id, updated_at: new Date().toISOString() }, { onConflict: "space_id" }).select("space_id, url, host, updated_at").single();
  if (error) throw new Error(friendly(error.message));
  window.dispatchEvent(new CustomEvent(BACKEND_CHANGED_EVENT, { detail: { spaceId, host: value.host } }));
  return data as SpaceBackend;
}

export async function removeSpaceBackend(spaceId: string) {
  const { error } = await table().delete().eq("space_id", spaceId);
  if (error) throw new Error(friendly(error.message));
  window.dispatchEvent(new CustomEvent(BACKEND_CHANGED_EVENT, { detail: { spaceId, host: null } }));
}
