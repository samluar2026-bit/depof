// Autenticación de visitantes para webs publicadas. Cada espacio conserva su proveedor elegido.
import { createClient } from "@supabase/supabase-js";
import { createLovableAuth } from "@lovable.dev/cloud-auth-js";
import { DEPOF_DB_KEY } from "@/lib/depofDb";
import { supabase } from "@/integrations/supabase/client";

const DB_URL = "https://gcvxwimitqytrracyjlt.supabase.co";
const authDb = createClient(DB_URL, DEPOF_DB_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "depof-auth-db" } });
export type DepofAuthUser = { id: string; email: string; name: string | null; created_at: string };
export type Session = { token: string; user: DepofAuthUser };
type Provider = "depof" | "supabase";
const tokenKey = (spaceId: string) => `depof-auth:${spaceId}`;
const providerClients = new Map<string, ReturnType<typeof createClient>>();

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await (authDb as any).rpc(fn, args);
  if (error) throw new Error(error.message || "No se pudo conectar con depof.auth");
  return data as T;
}
export async function getAuthProvider(spaceId: string): Promise<Provider> {
  const { data, error } = await (authDb as any).from("depof_auth_settings").select("auth_provider").eq("space_id", spaceId).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.auth_provider === "supabase" ? "supabase" : "depof";
}
function supa(spaceId: string) {
  let client = providerClients.get(spaceId);
  if (!client) {
    client = createClient(DB_URL, DEPOF_DB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: `depof-supabase-auth:${spaceId}` } });
    providerClients.set(spaceId, client);
  }
  return client;
}
function asUser(u: any): DepofAuthUser {
  return { id: u.id, email: u.email ?? "", name: u.user_metadata?.name ?? u.user_metadata?.full_name ?? null, created_at: u.created_at ?? new Date().toISOString() };
}
function keep(spaceId: string, s: Session) {
  try { localStorage.setItem(tokenKey(spaceId), s.token); } catch { /* */ }
  return s.user;
}
export async function getAuthEnabled(spaceId: string) {
  const { data } = await (authDb as any).from("depof_auth_settings").select("enabled").eq("space_id", spaceId).maybeSingle();
  return !!data?.enabled;
}
export const setAuthEnabled = (spaceId: string, enabled: boolean) => rpc<boolean>("depof_auth_set_enabled", { p_space_id: spaceId, p_enabled: enabled });

export async function signUp(spaceId: string, email: string, password: string, name: string) {
  if (await getAuthProvider(spaceId) === "supabase") {
    const { data, error } = await supa(spaceId).auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: window.location.href.split("#")[0] } });
    if (error) throw error;
    if (!data.session) throw new Error("Te enviamos un correo de confirmación de Supabase. Confirma tu dirección de email y después inicia sesión.");
    return asUser(data.user);
  }
  return keep(spaceId, await rpc<Session>("depof_auth_sign_up", { p_space_id: spaceId, p_email: email, p_password: password, p_name: name }));
}
export async function signIn(spaceId: string, email: string, password: string) {
  if (await getAuthProvider(spaceId) === "supabase") {
    const { data, error } = await supa(spaceId).auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error("No se pudo iniciar sesión.");
    return asUser(data.user);
  }
  return keep(spaceId, await rpc<Session>("depof_auth_sign_in", { p_space_id: spaceId, p_email: email, p_password: password }));
}
const GOOGLE_FN = DB_URL + "/functions/v1/depof-auth-google";
const googlePendingKey = "depof-auth-google-pending";
export async function exchangeGoogleSession(spaceId: string, accessToken: string): Promise<Session> {
  const res = await fetch(GOOGLE_FN, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ space_id: spaceId, access_token: accessToken }) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "No se pudo iniciar sesión con Google");
  return data as Session;
}
async function exchangeGoogle(spaceId: string, accessToken: string) { return keep(spaceId, await exchangeGoogleSession(spaceId, accessToken)); }
export async function dropCloudSession() {
  try { if (localStorage.getItem("depof-account-session") === "1") return; } catch { /* */ }
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
}
export async function startGoogleSignIn(spaceId: string): Promise<DepofAuthUser | null> {
  if (await getAuthProvider(spaceId) === "supabase") {
    try { sessionStorage.setItem(googlePendingKey, spaceId); } catch { /* */ }
    const { data, error } = await supa(spaceId).auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin + window.location.pathname + window.location.search } });
    if (error) throw error;
    if (data.url) { window.location.assign(data.url); return null; }
    return null;
  }
  try { sessionStorage.setItem(googlePendingKey, spaceId); } catch { /* */ }
  const result = await createLovableAuth().signInWithOAuth("google", { redirect_uri: window.location.origin + window.location.pathname + window.location.search });
  if (result.redirected) return null;
  try { sessionStorage.removeItem(googlePendingKey); } catch { /* */ }
  if (result.error) throw result.error;
  try { return await exchangeGoogle(spaceId, result.tokens.access_token); } finally { await dropCloudSession(); }
}
export async function finishGoogleSignIn(spaceId: string): Promise<DepofAuthUser | null> {
  let pending: string | null = null;
  try { pending = sessionStorage.getItem(googlePendingKey); } catch { /* */ }
  if (pending !== spaceId) return null;
  try { sessionStorage.removeItem(googlePendingKey); } catch { /* */ }
  if (await getAuthProvider(spaceId) === "supabase") {
    const { data, error } = await supa(spaceId).auth.getUser();
    if (error) throw error;
    return data.user ? asUser(data.user) : null;
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  if (!token) throw new Error("No se completó el inicio de sesión con Google. Inténtalo de nuevo.");
  try { return await exchangeGoogle(spaceId, token); } finally { await dropCloudSession(); }
}
export async function currentUser(spaceId: string): Promise<DepofAuthUser | null> {
  if (await getAuthProvider(spaceId) === "supabase") {
    const { data, error } = await supa(spaceId).auth.getUser();
    if (error || !data.user) return null;
    return asUser(data.user);
  }
  let token: string | null = null;
  try { token = localStorage.getItem(tokenKey(spaceId)); } catch { /* */ }
  if (!token) return null;
  const user = await rpc<DepofAuthUser | null>("depof_auth_get_user", { p_space_id: spaceId, p_token: token }).catch(() => null);
  if (!user) { try { localStorage.removeItem(tokenKey(spaceId)); } catch { /* */ } }
  return user;
}
export async function signOut(spaceId: string) {
  if (await getAuthProvider(spaceId) === "supabase") {
    try { localStorage.removeItem(tokenKey(spaceId)); } catch { /* */ }
    await supa(spaceId).auth.signOut({ scope: "local" });
    return;
  }
  let token: string | null = null;
  try { token = localStorage.getItem(tokenKey(spaceId)); localStorage.removeItem(tokenKey(spaceId)); } catch { /* */ }
  if (token) await rpc("depof_auth_sign_out", { p_token: token }).catch(() => {});
}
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
