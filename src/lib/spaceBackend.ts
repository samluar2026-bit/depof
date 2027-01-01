// «Añadir tu propio backend»: enlace de un proyecto Supabase propio para un espacio.
// Se guarda en public.depof_space_backends (base independiente de Depof, con RLS:
// todos leen el enlace; solo el dueño o un colaborador aprobado lo cambia o lo quita).
import { supabase } from "@/integrations/supabase/client";
import { authClient } from "@/integrations/supabase/authClient";
import { saveSpaceBackendSnapshot as saveSnapshotServer } from "@/lib/depofPlan.functions";

export type SpaceBackend = { space_id: string; url: string; host: string; anon_key: string | null; updated_at: string };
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

/** Solo claves públicas: anon (JWT con rol anon) o sb_publishable_. Nunca service_role ni sb_secret_. */
export function checkPublicKey(raw: string): { key: string | null; error?: string } {
  const key = raw.trim();
  if (!key) return { key: null };
  if (/^sb_secret_/.test(key)) return { key: null, error: "Esa es tu clave secreta. Nunca la pongas en una web: usa la «anon public» o la «publishable»." };
  if (/^sb_publishable_[A-Za-z0-9._-]+$/.test(key)) return { key };
  if (/^eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) {
    try {
      const part = key.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/");
      const role = (JSON.parse(atob(part + "=".repeat((4 - (part.length % 4)) % 4))) as { role?: string }).role;
      if (role === "anon") return { key };
      if (role === "service_role") return { key: null, error: "Esa es la clave service_role (secreta). Nunca la pongas en una web: usa la «anon public»." };
    } catch { /* cae abajo */ }
  }
  return { key: null, error: "Esa clave no parece la anon o publishable de Supabase. Cópiala de Project Settings → API Keys." };
}

/** Comprueba que la clave pública pertenece a ese proyecto. */
export async function checkBackendKey(url: string, key: string) {
  const headers: Record<string, string> = { apikey: key };
  if (key.startsWith("eyJ")) headers["Authorization"] = `Bearer ${key}`;
  let res: Response;
  try { res = await fetch(`${url}/auth/v1/settings`, { headers }); } catch { throw new Error("No se pudo conectar con tu Supabase para probar la clave."); }
  if (res.status === 401 || res.status === 403) throw new Error("La clave no es de ese proyecto Supabase (o fue revocada). Cópiala de nuevo de Project Settings → API Keys.");
  if (!res.ok) throw new Error(`Tu Supabase respondió ${res.status} al probar la clave.`);
}

/** Pide filas de una tabla de TU Supabase con la clave pública (respeta tus políticas RLS). */
export async function readBackendRows(backend: { url: string; anon_key: string | null }, table: string, limit = 50) {
  if (!backend.anon_key) throw new Error("Añade primero la anon key.");
  const headers: Record<string, string> = { apikey: backend.anon_key };
  if (backend.anon_key.startsWith("eyJ")) headers["Authorization"] = `Bearer ${backend.anon_key}`;
  const res = await fetch(`${backend.url}/rest/v1/${encodeURIComponent(table)}?select=*&limit=${limit}`, { headers });
  const body = await res.json().catch(() => null) as { message?: string } | Record<string, unknown>[] | null;
  if (!res.ok) throw new Error((body && !Array.isArray(body) && body.message) || `Error ${res.status}`);
  return (Array.isArray(body) ? body : []) as Record<string, unknown>[];
}

export async function getSpaceBackend(spaceId: string): Promise<SpaceBackend | null> {
  const { data, error } = await table().select("space_id, url, host, anon_key, updated_at").eq("space_id", spaceId).maybeSingle();
  if (error) return null;
  return data as SpaceBackend | null;
}

function friendly(message: string) {
  if (/depof_space_backends_public_key/i.test(message)) return "Esa clave no es pública. Usa la «anon public» o la «publishable», nunca la secreta.";
  if (/row-level security|permission denied/i.test(message)) return "Solo el dueño o un colaborador aprobado puede cambiar el backend de este espacio.";
  return message || "No se pudo guardar el enlace.";
}

export async function saveSpaceBackend(spaceId: string, value: { url: string; host: string; anonKey: string | null }) {
  const { data: auth } = await authClient.auth.getUser();
  if (!auth.user) throw new Error("Inicia sesión con tu correo y contraseña de Depof para guardar el enlace.");
  const { data, error } = await table().upsert({ space_id: spaceId, url: value.url, host: value.host, anon_key: value.anonKey, updated_by: auth.user.id, updated_at: new Date().toISOString() }, { onConflict: "space_id" }).select("space_id, url, host, anon_key, updated_at").single();
  if (error) throw new Error(friendly(error.message));
  window.dispatchEvent(new CustomEvent(BACKEND_CHANGED_EVENT, { detail: { spaceId, host: value.host } }));
  return data as SpaceBackend;
}

export async function removeSpaceBackend(spaceId: string) {
  const { error } = await table().delete().eq("space_id", spaceId);
  if (error) throw new Error(friendly(error.message));
  window.dispatchEvent(new CustomEvent(BACKEND_CHANGED_EVENT, { detail: { spaceId, host: null } }));
}


export type SavedSpaceBackend = {
  id: string;
  space_id: string;
  name: string;
  url: string;
  host: string;
  anon_key: string | null;
  created_at: string;
};

const savedTable = () => (supabase as any).from("depof_saved_backends");

export async function listSavedSpaceBackends(spaceId: string): Promise<SavedSpaceBackend[]> {
  const { data, error } = await savedTable()
    .select("id, space_id, name, url, host, anon_key, created_at")
    .eq("space_id", spaceId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(friendly(error.message));
  return (data ?? []) as SavedSpaceBackend[];
}

export async function saveSavedSpaceBackend(spaceId: string, value: { url: string; host: string; anonKey: string | null }, userName: string) {
  const { data: auth } = await authClient.auth.getUser();
  if (!auth.user) throw new Error("Inicia sesión con tu cuenta de Depof para guardar el backend.");
  const { data, error } = await saveSnapshotServer({ data: { spaceId, userName, url: value.url, host: value.host, anonKey: value.anonKey, createdBy: auth.user.id } }).then((data) => ({ data, error: null })).catch((error) => ({ data: null, error }));
  if (error) throw new Error(error instanceof Error ? error.message : "No se pudo guardar el backend.");
  return data as SavedSpaceBackend;
}

export async function deleteSavedSpaceBackend(id: string) {
  const { error } = await savedTable().delete().eq("id", id);
  if (error) throw new Error(friendly(error.message));
}
