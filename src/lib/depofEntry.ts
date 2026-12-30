// Entrada a Depof: cuentas reales (Google o correo y contraseña) en el Supabase independiente "Depof".
import { authClient } from "@/integrations/supabase/authClient";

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
