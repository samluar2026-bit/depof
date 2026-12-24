// Entrada a Depof: los navegadores automatizados (bots / IA en Linux, sandbox, Playwright,
// Chromium headless, nube) ponen su propio nombre; las personas entran con Google
// mediante el Google gestionado de Lovable Cloud (sin claves ni credenciales propias).
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";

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

const pendingKey = "depof-entry-google-pending";

// Con la sesión de Google ya abierta: devuelve el nombre de Depof de esa cuenta.
// La primera vez usa su nombre de Google (con número si ya existe) y lo recuerda en la cuenta.
async function nameFromGoogleSession(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) throw new Error("No se completó el inicio de sesión con Google. Inténtalo de nuevo.");
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const saved = typeof meta.depof_name === "string" ? meta.depof_name.trim() : "";
  if (saved) return saved;
  const raw = String(meta.full_name || meta.name || (user.email ?? "").split("@")[0] || "Usuario").trim().slice(0, 60);
  const taken = await takenNames();
  let candidate = raw;
  for (let i = 2; taken.has(norm(candidate)); i++) candidate = `${raw} ${i}`;
  await supabase.auth.updateUser({ data: { depof_name: candidate } });
  return candidate;
}

async function finish(): Promise<string> {
  try { return await nameFromGoogleSession(); }
  finally { await supabase.auth.signOut({ scope: "local" }).catch(() => {}); }
}

// Devuelve el nombre si Google responde aquí mismo, o null si la página se va a Google.
export async function startGoogleEntry(): Promise<string | null> {
  try { sessionStorage.setItem(pendingKey, "1"); } catch { /* */ }
  const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/" });
  if (result.redirected) return null;
  try { sessionStorage.removeItem(pendingKey); } catch { /* */ }
  if (result.error) throw result.error;
  return finish();
}

// Al volver de Google: termina la entrada. null si no había una entrada pendiente.
export async function finishGoogleEntry(): Promise<string | null> {
  let pending: string | null = null;
  try { pending = sessionStorage.getItem(pendingKey); } catch { /* */ }
  if (!pending) return null;
  try { sessionStorage.removeItem(pendingKey); } catch { /* */ }
  if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return finish();
}
