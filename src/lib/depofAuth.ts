// depof.auth: cuentas de visitantes para las webs publicadas de cada espacio.
// Vive en tu Supabase "Depof" (tablas depof_auth_*, ver supabase-depof-auth.sql).
// No se aplica a la vista previa del editor, solo a /p/<dominio>.
import { createClient } from "@supabase/supabase-js";
import { createLovableAuth } from "@lovable.dev/cloud-auth-js";
import { DEPOF_DB_KEY } from "@/lib/depofDb";
import { supabase } from "@/integrations/supabase/client";

const authDb = createClient("https://gcvxwimitqytrracyjlt.supabase.co", DEPOF_DB_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, storageKey: "depof-auth-db" },
});

export type DepofAuthUser = { id: string; email: string; name: string | null; created_at: string };
export type Session = { token: string; user: DepofAuthUser };

const tokenKey = (spaceId: string) => `depof-auth:${spaceId}`;

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await (authDb as any).rpc(fn, args);
  if (error) throw new Error(error.message || "No se pudo conectar con depof.auth");
  return data as T;
}

export async function getAuthEnabled(spaceId: string) {
  const { data } = await (authDb as any).from("depof_auth_settings").select("enabled").eq("space_id", spaceId).maybeSingle();
  return !!data?.enabled;
}

export const setAuthEnabled = (spaceId: string, enabled: boolean) =>
  rpc<boolean>("depof_auth_set_enabled", { p_space_id: spaceId, p_enabled: enabled });

function keep(spaceId: string, s: Session) {
  try { localStorage.setItem(tokenKey(spaceId), s.token); } catch { /* sin almacenamiento */ }
  return s.user;
}

export async function signUp(spaceId: string, email: string, password: string, name: string) {
  return keep(spaceId, await rpc<Session>("depof_auth_sign_up", { p_space_id: spaceId, p_email: email, p_password: password, p_name: name }));
}

export async function signIn(spaceId: string, email: string, password: string) {
  return keep(spaceId, await rpc<Session>("depof_auth_sign_in", { p_space_id: spaceId, p_email: email, p_password: password }));
}

// ---- Continuar con Google ----
// Google real mediante Lovable Cloud de depof. La función depof-auth-google (Supabase "Depof")
// verifica la sesión de Google en el servidor y abre o crea la cuenta del visitante en depof.auth.
const GOOGLE_FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-auth-google";
const googlePendingKey = "depof-auth-google-pending";

// Canjea la sesión real de Google por una sesión depof.auth del espacio (sin guardarla aquí).
export async function exchangeGoogleSession(spaceId: string, accessToken: string): Promise<Session> {
  const res = await fetch(GOOGLE_FN, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ space_id: spaceId, access_token: accessToken }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "No se pudo iniciar sesión con Google");
  return data as Session;
}

async function exchangeGoogle(spaceId: string, accessToken: string) {
  return keep(spaceId, await exchangeGoogleSession(spaceId, accessToken));
}

// La sesión de Google solo sirve para entrar a depof.auth: no se queda guardada en depof.
export async function dropCloudSession() {
  // Si esta persona tiene abierta su cuenta de Depof en este navegador, no la cerramos.
  try { if (localStorage.getItem("depof-account-session") === "1") return; } catch { /* */ }
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
}

// Devuelve el usuario si Google responde en esta misma página, o null si la página se redirige a Google.
export async function startGoogleSignIn(spaceId: string): Promise<DepofAuthUser | null> {
  try { sessionStorage.setItem(googlePendingKey, spaceId); } catch { /* sin almacenamiento */ }
  const result = await createLovableAuth().signInWithOAuth("google", {
    redirect_uri: window.location.origin + window.location.pathname + window.location.search,
  });
  if (result.redirected) return null;
  try { sessionStorage.removeItem(googlePendingKey); } catch { /* */ }
  if (result.error) throw result.error;
  try { return await exchangeGoogle(spaceId, result.tokens.access_token); }
  finally { await dropCloudSession(); }
}

// Al volver de Google: completa la entrada a depof.auth con la sesión recibida.
export async function finishGoogleSignIn(spaceId: string): Promise<DepofAuthUser | null> {
  let pending: string | null = null;
  try { pending = sessionStorage.getItem(googlePendingKey); } catch { /* */ }
  if (pending !== spaceId) return null;
  try { sessionStorage.removeItem(googlePendingKey); } catch { /* */ }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  if (!token) throw new Error("No se completó el inicio de sesión con Google. Inténtalo de nuevo.");
  try { return await exchangeGoogle(spaceId, token); }
  finally { await dropCloudSession(); }
}

export async function currentUser(spaceId: string): Promise<DepofAuthUser | null> {
  let token: string | null = null;
  try { token = localStorage.getItem(tokenKey(spaceId)); } catch { /* sin almacenamiento */ }
  if (!token) return null;
  const user = await rpc<DepofAuthUser | null>("depof_auth_get_user", { p_space_id: spaceId, p_token: token }).catch(() => null);
  if (!user) { try { localStorage.removeItem(tokenKey(spaceId)); } catch { /* */ } }
  return user;
}

export async function signOut(spaceId: string) {
  let token: string | null = null;
  try { token = localStorage.getItem(tokenKey(spaceId)); localStorage.removeItem(tokenKey(spaceId)); } catch { /* */ }
  if (token) await rpc("depof_auth_sign_out", { p_token: token }).catch(() => {});
}

// Script que se inyecta en la web publicada: window.depof.auth.user y depof.auth.signOut().
export function authRuntimeScript(user: DepofAuthUser) {
  const json = JSON.stringify(user).replace(/</g, "\\u003c");
  return `<script>(function(){var d=window.depof=window.depof||{};d.auth={enabled:true,user:${json},getUser:function(){return Promise.resolve(this.user)},signOut:function(){if(typeof window.__depofAuthSignOut==="function")return window.__depofAuthSignOut();parent.postMessage({depofAuth:"signout"},"*")}};})();</script>`;
}

export function injectAuth(html: string, user: DepofAuthUser) {
  const script = authRuntimeScript(user);
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + script);
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (m) => m + script);
  return script + html;
}
