// Entrada a Depof: cuentas reales (Google o correo y contraseña) en el Supabase independiente "Depof".
import { authClient } from "@/integrations/supabase/authClient";

// ---- Entrada de personas con Google (autenticación oficial de Depof) ----
export const GOOGLE_PENDING_KEY = "depof-entry-google-pending";

// true si la sesión queda lista aquí mismo; false si el navegador se redirige a Google.
export async function startGoogleEntry(): Promise<boolean> {
  try { sessionStorage.setItem(GOOGLE_PENDING_KEY, "1"); } catch { /* */ }
  const { error } = await authClient.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin + "/" } });
  if (error) {
    try { sessionStorage.removeItem(GOOGLE_PENDING_KEY); } catch { /* */ }
    throw new Error(/provider is not enabled|Unsupported provider/i.test(error.message)
      ? "Google aún no está activado. Entra con tu correo y contraseña."
      : error.message);
  }
  return false; // el navegador se va a Google
}

// ---- Entrada con correo y contraseña ----
export async function emailSignIn(email: string, password: string) {
  const { error } = await authClient.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(/Invalid login/i.test(error.message) ? "Correo o contraseña incorrectos." : /Email not confirmed/i.test(error.message) ? "Confirma tu correo primero (revisa tu bandeja)." : error.message);
}

/** true si la cuenta ya quedó abierta; false si hay que confirmar el correo. */
export async function emailSignUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await authClient.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin + "/" } });
  if (error) throw new Error(/already registered/i.test(error.message) ? "Ese correo ya tiene cuenta. Inicia sesión." : error.message);
  return !!data.session;
}

// Al volver de Google, recuperar la sesión.
export async function finishGoogleEntry(): Promise<boolean> {
  let pending: string | null = null;
  try { pending = sessionStorage.getItem(GOOGLE_PENDING_KEY); } catch { /* */ }
  if (!pending) return false;
  const { data, error } = await authClient.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("No se pudo completar el inicio de sesión con Google. Inténtalo de nuevo.");
  try { sessionStorage.removeItem(GOOGLE_PENDING_KEY); } catch { /* */ }
  if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return true;
}
