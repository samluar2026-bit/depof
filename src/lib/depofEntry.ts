// Entrada a Depof: las personas entran con Google (Google gestionado de Lovable Cloud, Supabase Auth)
// y su sesión es real. Los navegadores automatizados (bots / IA) además pueden entrar con un nombre
// que no pertenezca a ninguna cuenta.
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

