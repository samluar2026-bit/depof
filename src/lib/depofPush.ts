// «Activar notificaciones novedades»: suscripción push del navegador (Chrome/Google, Android, Edge, Firefox;
// en iPhone hace falta añadir Depof a la pantalla de inicio). Las suscripciones se guardan solo en el servidor.
const PUSH_URL = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-push";
const SW_URL = "/depof-push-sw.js";
const SW_SCOPE = "/depof-push/";
const STORAGE_KEY = "depof:novedades-activadas";

export type PushSupport = "ok" | "unsupported" | "ios-install" | "denied";

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return ios && !standalone ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "ok";
}

function keyToBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration(SW_SCOPE);
  return existing ?? navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE });
}

export async function isPushEnabled(): Promise<boolean> {
  if (pushSupport() !== "ok" || localStorage.getItem(STORAGE_KEY) !== "1") return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
    return !!(await reg?.pushManager.getSubscription());
  } catch { return false; }
}

export async function enablePush(userName: string | null) {
  const support = pushSupport();
  if (support === "ios-install") throw new Error("En iPhone primero añade Depof a la pantalla de inicio (Compartir → Añadir a pantalla de inicio).");
  if (support === "denied") throw new Error("Bloqueaste las notificaciones de Depof. Actívalas en los ajustes del navegador.");
  if (support !== "ok") throw new Error("Este navegador no permite notificaciones.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("No diste permiso para las notificaciones.");
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const keyResponse = await fetch(PUSH_URL, { signal: AbortSignal.timeout(15000) });
  const { publicKey } = await keyResponse.json();
  if (!keyResponse.ok || typeof publicKey !== "string") throw new Error("No se pudo conectar con las notificaciones de Depof.");
  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
  const response = await fetch(PUSH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "subscribe", subscription: subscription.toJSON(), userName }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(typeof data?.error === "string" ? data.error : "No se pudieron activar las notificaciones.");
  }
  localStorage.setItem(STORAGE_KEY, "1");
}

export async function disablePush() {
  localStorage.removeItem(STORAGE_KEY);
  if (pushSupport() === "unsupported") return;
  const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
  const subscription = await reg?.pushManager.getSubscription();
  if (!subscription) return;
  const json = subscription.toJSON();
  await fetch(PUSH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "unsubscribe", endpoint: json.endpoint, auth: json.keys?.["auth"] }),
  }).catch(() => {});
  await subscription.unsubscribe().catch(() => false);
}
