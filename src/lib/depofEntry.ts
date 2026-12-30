// Entrada a Depof: Google se autentica mediante el servicio oficial de Depof/Lovable.
// Los navegadores automatizados (bots / IA) además pueden entrar con un nombre
// que no pertenezca a ninguna cuenta.
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";

const BOT_UA = /HeadlessChrome|Headless|Playwright|Puppeteer|PhantomJS|Selenium|WebDriver|Cypress|Lighthouse|bot\b|crawler|spider|slurp/i;

// true si parece un navegador controlado por un bot o una IA.
export function isAutomatedClient(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { webdriver?: boolean; userAgentData?: { platform?: string } };
  const w = window as unknown as Record<string, unknown>;
  if (nav.webdriver) return true;
  const ua = nav.userAgent || "";
  if (BOT_UA.test(ua)) return true;
  if (["__playwright__binding__", "__pwInitScripts", "_phantom", "callPhantom", "domAutomation", "domAutomationController", "_selenium", "__nightmare", "Cypress"].some((k) => k in w)) return true;
  // Linux de escritorio (no Android ni Chromebook): típico de sandbox, nube y navegadores de IA.
  const platform = `${nav.userAgentData?.platform ?? ""} ${nav.platform ?? ""} ${ua}`;
  if (/Linux/i.test(platform) && !/Android|CrOS/i.test(ua)) return true;
  return false;
}

const norm = (s: string) => s.trim().toLocaleLowerCase();

export async function takenNames(): Promise<Set<string>> {
  const [spaces, members] = await Promise.all([
    supabase.from("spaces").select("owner_name"),
    supabase.from("members").select("user_name"),
  ]);
  if (spaces.error || members.error) throw new Error("No se pudo comprobar el nombre. Inténtalo de nuevo.");
  return new Set([
    ...(spaces.data ?? []).map((r) => norm(r.owner_name ?? "")),
    ...(members.data ?? []).map((r) => norm(r.user_name ?? "")),
  ]);
}


// ---- Entrada de personas con Google (autenticación oficial de Depof) ----
// El proveedor oficial valida Google y entrega la sesión para el Supabase independiente.
// El nombre de Depof lo decide el servidor (base independiente: ver depofIdentityDb.ts).
export const GOOGLE_PENDING_KEY = "depof-entry-google-pending";

// true si la sesión queda lista aquí mismo; false si el navegador se redirige a Google.
export async function startGoogleEntry(): Promise<boolean> {
  try { sessionStorage.setItem(GOOGLE_PENDING_KEY, "1"); } catch { /* */ }
  const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/" });
  if (result.redirected) return false;
  try { sessionStorage.removeItem(GOOGLE_PENDING_KEY); } catch { /* */ }
  if (result.error) throw result.error;
  return true;
}

// Al volver de Google: limpia la URL. true si había una entrada pendiente.
export async function finishGoogleEntry(): Promise<boolean> {
  let pending: string | null = null;
  try { pending = sessionStorage.getItem(GOOGLE_PENDING_KEY); } catch { /* */ }
  if (!pending) return false;
  // Recuperar la sesión ANTES de limpiar el fragmento: puede contener los tokens OAuth.
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("No se pudo completar el inicio de sesión con Google. Inténtalo de nuevo.");
  try { sessionStorage.removeItem(GOOGLE_PENDING_KEY); } catch { /* */ }
  if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return true;
}
