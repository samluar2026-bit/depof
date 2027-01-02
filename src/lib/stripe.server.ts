// Solo servidor: habla con la API de Stripe usando la clave del dueño de cada espacio.
import { normalizeStripeConfig, STRIPE_CONFIG_NAME, STRIPE_KEY_NAME, type StripeConfig } from "@/lib/depofStripe";

const API = "https://api.stripe.com/v1";

// Base OFICIAL de Depof (Lovable Cloud): ahí están spaces y space_secrets.
// supabaseAdmin apunta a la base secundaria cuando existe DEPOF_SUPABASE_URL y allí no hay espacios.
async function admin() {
  return (await import("./officialDb.server")).getOfficialDb();
}

/** application/x-www-form-urlencoded con la notación de corchetes de Stripe. */
export function stripeForm(obj: Record<string, unknown>, prefix = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === "") continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((item, i) => (typeof item === "object" ? stripeForm(item as Record<string, unknown>, `${key}[${i}]`, out) : out.append(`${key}[${i}]`, String(item))));
    else if (typeof v === "object") stripeForm(v as Record<string, unknown>, key, out);
    else out.append(key, String(v));
  }
  return out;
}

export async function stripeCall<T = Record<string, unknown>>(key: string, path: string, init: { method?: string; body?: Record<string, unknown>; query?: Record<string, string> } = {}) {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(init.query ?? {})) url.searchParams.append(k, v);
  const res = await fetch(url, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${key}`, ...(init.body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}), "Stripe-Version": "2024-06-20" },
    ...(init.body ? { body: stripeForm(init.body).toString() } : {}),
    signal: AbortSignal.timeout(15000),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw Object.assign(new Error(data?.error?.message || `Stripe respondió ${res.status}`), { status: res.status });
  return data as T;
}

export const keyMode = (key: string) => (/^(sk|rk)_live_/.test(key) ? "live" : "test") as "live" | "test";

async function readRow(spaceId: string, name: string) {
  const db = await admin();
  const { data } = await db.from("space_secrets" as never).select("value").eq("space_id", spaceId).eq("name", name).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return (await import("./secretValue.server")).plainSecret(db, (data as { value?: string } | null)?.value);
}

export async function writeRow(spaceId: string, name: string, value: string) {
  const db = await admin();
  await db.from("space_secrets" as never).delete().eq("space_id", spaceId).eq("name", name);
  const token = "depof_" + crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const { error } = await db.from("space_secrets" as never).insert({ space_id: spaceId, name, value, token } as never);
  if (error) throw new Error("No se pudo guardar en el servidor de Depof");
}

export async function deleteRows(spaceId: string) {
  const db = await admin();
  await db.from("space_secrets" as never).delete().eq("space_id", spaceId).in("name", [STRIPE_KEY_NAME, STRIPE_CONFIG_NAME]);
}

export const readStripeKey = (spaceId: string) => readRow(spaceId, STRIPE_KEY_NAME);
export async function readStripeConfig(spaceId: string): Promise<StripeConfig> {
  const raw = await readRow(spaceId, STRIPE_CONFIG_NAME);
  try { return normalizeStripeConfig(raw ? JSON.parse(raw) : {}); } catch { return normalizeStripeConfig({}); }
}

const norm = (s: string | null | undefined) => (s ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
export async function spaceOwnerMatches(spaceId: string, owner: string) {
  const db = await admin();
  const { data } = await db.from("spaces").select("owner_name, domain").eq("id", spaceId).maybeSingle();
  if (!data || !owner.trim() || norm(data.owner_name) !== norm(owner)) return null;
  return data as { owner_name: string; domain: string | null };
}

/** Comprueba la clave contra Stripe y devuelve el nombre de la cuenta. */
export async function verifyStripeKey(key: string) {
  try {
    const acc = await stripeCall<{ id: string; settings?: { dashboard?: { display_name?: string } }; business_profile?: { name?: string }; email?: string; charges_enabled?: boolean }>(key, "/account");
    return { name: acc.settings?.dashboard?.display_name || acc.business_profile?.name || acc.email || acc.id, chargesEnabled: acc.charges_enabled !== false };
  } catch (e) {
    // Las claves restringidas pueden no leer la cuenta: basta con que puedan usar Checkout.
    if ((e as { status?: number }).status !== 403 && (e as { status?: number }).status !== 401) throw e;
    if ((e as { status?: number }).status === 401) throw new Error("Stripe no reconoce esta clave secreta.");
    await stripeCall(key, "/checkout/sessions", { query: { limit: "1" } });
    return { name: "Cuenta de Stripe (clave restringida)", chargesEnabled: true };
  }
}
