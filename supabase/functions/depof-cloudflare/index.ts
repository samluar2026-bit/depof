// Depof Cloudflare: conecta la cuenta de Cloudflare del dueño de Depof (un único token para todo Depof).
// El token vive solo en los secretos de este servidor (CLOUDFLARE_API_TOKEN) y nunca se envía al navegador.
// Acciones: status (zona, ajustes y analítica de 24 h) y purge (purgar la caché de un espacio, con límite).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CF = "https://api.cloudflare.com/client/v4";
// Base de datos pública de la app Depof (clave publicable: es pública por diseño, la usa el navegador).
const APP_URL = "https://c--afdc45a6-7300-4b4e-8003-17af3331f7d3-prod.lovable.cloud";
const APP_KEY = "sb_publishable_5oUm4kow-0LZM92HJguiuw_5zBBpwHh";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });

const token = () => Deno.env.get("CLOUDFLARE_API_TOKEN")?.trim() ?? "";
async function cf(path: string, init: RequestInit = {}) {
  const res = await fetch(CF + path, { ...init, headers: { Authorization: "Bearer " + token(), "Content-Type": "application/json", ...(init.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.success === false) {
    const msg = body?.errors?.map((e: { code?: number; message?: string }) => (e.code ? e.code + ": " : "") + e.message).join("; ") || "HTTP " + res.status;
    throw new Error(msg);
  }
  return body;
}

let zoneCache: { at: number; zone: Record<string, unknown> } | null = null;
async function zone() {
  if (zoneCache && Date.now() - zoneCache.at < 300_000) return zoneCache.zone;
  const id = Deno.env.get("CLOUDFLARE_ZONE_ID")?.trim();
  const z = id ? (await cf("/zones/" + id)).result : (await cf("/zones?per_page=1&order=name")).result?.[0];
  if (!z) throw new Error("El token no tiene acceso a ninguna zona (dominio) de Cloudflare.");
  zoneCache = { at: Date.now(), zone: z };
  return z;
}

async function canUse(spaceId: string, userName: string) {
  const q = (table: string, filter: string) => fetch(APP_URL + "/rest/v1/" + table + "?" + filter, { headers: { apikey: APP_KEY, Authorization: "Bearer " + APP_KEY } }).then((r) => r.ok ? r.json() : []);
  const name = userName.trim().toLocaleLowerCase();
  const [space] = await q("spaces", "select=id,owner_name,domain&id=eq." + encodeURIComponent(spaceId));
  if (!space) return null;
  if ((space.owner_name ?? "").trim().toLocaleLowerCase() === name) return space;
  const members = await q("members", "select=user_name,status&space_id=eq." + encodeURIComponent(spaceId));
  return members.some((m: { user_name?: string; status?: string }) => (m.user_name ?? "").trim().toLocaleLowerCase() === name && m.status === "approved") ? space : null;
}

const SETTINGS = ["security_level", "development_mode", "always_use_https", "ssl", "http3", "min_tls_version", "0rtt", "early_hints", "browser_cache_ttl"];
const purges = new Map<string, number>();
let globalPurges: number[] = [];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Usa POST" }, 405);
  let input: { action?: string; spaceId?: string; userName?: string; host?: string; paths?: string[] } = {};
  try { input = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }
  if (!token()) return json({ connected: false, error: "Falta el secreto CLOUDFLARE_API_TOKEN en el servidor de Depof." });
  const spaceId = String(input.spaceId ?? "");
  const userName = String(input.userName ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(spaceId) || !userName.trim()) return json({ error: "Faltan spaceId o userName" }, 400);
  const space = await canUse(spaceId, userName).catch(() => null);
  if (!space) return json({ error: "Solo el dueño o los colaboradores aprobados del espacio pueden usar Cloudflare." }, 403);

  try {
    const z = await zone();
    const zoneId = String(z.id);
    if (input.action === "status") {
      const settings: Record<string, unknown> = {};
      try {
        const all = (await cf("/zones/" + zoneId + "/settings")).result as { id: string; value: unknown }[];
        for (const s of all) if (SETTINGS.includes(s.id)) settings[s.id] = s.value;
      } catch (e) { settings.error = (e as Error).message; }
      let analytics: Record<string, number> | null = null;
      try {
        const since = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
        const gql = await cf("/graphql", { method: "POST", body: JSON.stringify({
          query: "query($z:String!,$d:Date!){viewer{zones(filter:{zoneTag:$z}){httpRequests1dGroups(limit:2,filter:{date_geq:$d}){sum{requests cachedRequests bytes cachedBytes threats pageViews}uniq{uniques}}}}}",
          variables: { z: zoneId, d: since },
        }) });
        const groups = gql?.data?.viewer?.zones?.[0]?.httpRequests1dGroups ?? [];
        analytics = groups.reduce((acc: Record<string, number>, g: { sum: Record<string, number>; uniq: { uniques: number } }) => {
          for (const [k, v] of Object.entries(g.sum)) acc[k] = (acc[k] ?? 0) + v;
          acc.uniques = (acc.uniques ?? 0) + (g.uniq?.uniques ?? 0);
          return acc;
        }, {});
      } catch { analytics = null; }
      return json({
        connected: true,
        zone: { name: z.name, status: z.status, plan: (z.plan as { name?: string })?.name, paused: z.paused, nameServers: z.name_servers },
        settings, analytics,
      });
    }
    if (input.action === "purge") {
      const now = Date.now();
      if (now - (purges.get(spaceId) ?? 0) < 60_000) return json({ error: "Espera un minuto entre purgas de este espacio." }, 429);
      globalPurges = globalPurges.filter((t) => now - t < 60_000);
      if (globalPurges.length >= 20) return json({ error: "Demasiadas purgas en Depof ahora mismo; prueba en un minuto." }, 429);
      purges.set(spaceId, now); globalPurges.push(now);
      const zoneName = String(z.name).toLowerCase();
      const host = String(input.host ?? "").toLowerCase().replace(/[^a-z0-9.-]/g, "");
      const onZone = host && (host === zoneName || host.endsWith("." + zoneName));
      const domain = String(space.domain ?? "").replace(/[^a-z0-9-]/gi, "");
      // Solo se purga lo del espacio: /p/<dominio> en el host de Depof si está en esta zona.
      const prefixes = onZone && domain ? [host + "/p/" + domain] : [];
      if (!prefixes.length) return json({ purged: false, reason: "El dominio de esta web no pasa por tu zona de Cloudflare (" + zoneName + "); no hay caché de Cloudflare que purgar." });
      await cf("/zones/" + zoneId + "/purge_cache", { method: "POST", body: JSON.stringify({ prefixes }) });
      return json({ purged: true, prefixes });
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    return json({ connected: true, error: "Cloudflare: " + (e as Error).message }, 502);
  }
});
