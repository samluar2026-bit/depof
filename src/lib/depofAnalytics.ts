// Analytics integrado de Depof: tipos y el script que cuenta visitas en las webs publicadas.
export type DayStats = {
  day: string; views: number; visitors: number;
  pages: Record<string, number>; devices: Record<string, number>; referrers: Record<string, number>; hours: Record<string, number>;
};
export type RecentVisit = { at: string; path: string; device: string; ref: string };
export type AnalyticsReport = { days: DayStats[]; recent: RecentVisit[] };
export const ANALYTICS_TABLE = "_analytics";

export function deviceOf(ua: string, width: number): "móvil" | "tablet" | "computadora" {
  if (/ipad|tablet/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) return "tablet";
  if (/mobi|iphone|android/i.test(ua) || width < 640) return "móvil";
  return width < 1024 ? "tablet" : "computadora";
}

/** Manda una visita de página (una vez por carga). No guarda IP ni datos personales. */
export function sendPageView(spaceId: string, path: string) {
  try {
    const dayKey = `depof-an:${spaceId}`;
    const today = new Date().toISOString().slice(0, 10);
    let isNew = false;
    try { isNew = localStorage.getItem(dayKey) !== today; localStorage.setItem(dayKey, today); } catch { /* sin almacenamiento */ }
    let ref = "";
    try { ref = document.referrer ? new URL(document.referrer).hostname : ""; } catch { /* */ }
    if (ref === location.hostname) ref = "";
    const body = JSON.stringify({ space: spaceId, path: path.slice(0, 160) || "/", device: deviceOf(navigator.userAgent, innerWidth), ref: ref.slice(0, 80), isNew });
    const url = "/api/public/analytics";
    if (navigator.sendBeacon) navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
    else void fetch(url, { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
  } catch { /* el analytics nunca rompe la web */ }
}
