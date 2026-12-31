// depof-push: notificaciones «Activar notificaciones novedades» de Depof.
// GET            → clave pública VAPID (para suscribirse desde Chrome/Google, Android, Edge, Firefox o iPhone con la app instalada).
// POST subscribe → guarda la suscripción del navegador (solo servicios push conocidos).
// POST unsubscribe → la borra (hay que demostrar que es tuya con su clave «auth»).
// POST dispatch  → solo lo llama la base de datos (token interno) al crear una novedad o publicar una web.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

// Solo servicios push oficiales: evita que alguien use Depof para mandar peticiones a otras webs.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /^web\.push\.apple\.com$/];
const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;

function safeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

async function config() {
  const { data, error } = await db.from("depof_push_config").select("vapid_public, vapid_private, dispatch_token").eq("id", 1).single();
  if (error || !data) throw new Error("Configuración no disponible");
  if (data.vapid_public && data.vapid_private) return data;
  // Primera vez: genera las claves VAPID aquí mismo, nunca salen del servidor.
  const keys = webpush.generateVAPIDKeys();
  const { data: saved, error: saveError } = await db.from("depof_push_config")
    .update({ vapid_public: keys.publicKey, vapid_private: keys.privateKey, updated_at: new Date().toISOString() })
    .eq("id", 1).is("vapid_public", null).select("vapid_public, vapid_private, dispatch_token").maybeSingle();
  if (saveError) throw new Error("No se pudieron guardar las claves");
  if (saved) return saved;
  const { data: again } = await db.from("depof_push_config").select("vapid_public, vapid_private, dispatch_token").eq("id", 1).single();
  return again!;
}

const hits = new Map<string, { n: number; at: number }>();
function limited(key: string, max = 20) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || now - h.at > 60_000) { hits.set(key, { n: 1, at: now }); return false; }
  h.n++;
  return h.n > max;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const cfg = await config();
    if (req.method === "GET") return json({ publicKey: cfg.vapid_public });
    if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    if (action === "dispatch") {
      if (!safeEqual(req.headers.get("x-depof-dispatch") ?? "", cfg.dispatch_token)) return json({ error: "No autorizado" }, 401);
      const { data: news } = await db.from("depof_news").select("id, title, body, url, sent_at").eq("id", body.newsId).maybeSingle();
      if (!news || news.sent_at) return json({ sent: 0 });
      await db.from("depof_news").update({ sent_at: new Date().toISOString() }).eq("id", news.id);
      webpush.setVapidDetails("mailto:soporte@depof.app", cfg.vapid_public!, cfg.vapid_private!);
      const payload = JSON.stringify({ title: news.title, body: news.body, url: news.url || "https://depof.lovable.app/", tag: `depof-news-${news.id}` });
      let sent = 0;
      for (let from = 0; ; from += 500) {
        const { data: subs } = await db.from("depof_push_subscriptions").select("id, endpoint, p256dh, auth, fail_count").range(from, from + 499);
        if (!subs?.length) break;
        await Promise.all(subs.map(async (s) => {
          try {
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "normal" });
            sent++;
            if (s.fail_count) await db.from("depof_push_subscriptions").update({ fail_count: 0 }).eq("id", s.id);
          } catch (e) {
            const code = (e as { statusCode?: number }).statusCode;
            if (code === 404 || code === 410 || s.fail_count >= 4) await db.from("depof_push_subscriptions").delete().eq("id", s.id);
            else await db.from("depof_push_subscriptions").update({ fail_count: s.fail_count + 1 }).eq("id", s.id);
          }
        }));
        if (subs.length < 500) break;
      }
      await db.from("depof_news").update({ sent_count: sent }).eq("id", news.id);
      return json({ sent });
    }

    if (limited(ip)) return json({ error: "Demasiadas solicitudes, espera un minuto." }, 429);
    const sub = body?.subscription;
    const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint : typeof body?.endpoint === "string" ? body.endpoint : "";
    let host = "";
    try { const u = new URL(endpoint); if (u.protocol === "https:") host = u.hostname; } catch { /* inválido */ }
    if (!host || endpoint.length > 1000 || !PUSH_HOSTS.some((re) => re.test(host))) return json({ error: "Suscripción no válida" }, 400);

    if (action === "subscribe") {
      const p256dh = sub?.keys?.p256dh, auth = sub?.keys?.auth;
      if (typeof p256dh !== "string" || typeof auth !== "string" || !B64URL.test(p256dh) || !B64URL.test(auth) || p256dh.length < 80 || p256dh.length > 100 || auth.length < 16 || auth.length > 32)
        return json({ error: "Suscripción no válida" }, 400);
      const userName = typeof body.userName === "string" ? body.userName.trim().slice(0, 60) || null : null;
      const userAgent = (req.headers.get("user-agent") ?? "").slice(0, 200);
      const { data: existing } = await db.from("depof_push_subscriptions").select("id, auth").eq("endpoint", endpoint).maybeSingle();
      if (existing && !safeEqual(existing.auth, auth)) return json({ error: "Suscripción no válida" }, 400);
      const row = { endpoint, p256dh, auth, user_name: userName, user_agent: userAgent, fail_count: 0, updated_at: new Date().toISOString() };
      const { error } = existing
        ? await db.from("depof_push_subscriptions").update(row).eq("id", existing.id)
        : await db.from("depof_push_subscriptions").insert(row);
      if (error) return json({ error: "No se pudo guardar" }, 500);
      return json({ ok: true });
    }

    if (action === "unsubscribe") {
      const auth = typeof body?.auth === "string" ? body.auth : "";
      const { data: existing } = await db.from("depof_push_subscriptions").select("id, auth").eq("endpoint", endpoint).maybeSingle();
      if (existing && safeEqual(existing.auth, auth)) await db.from("depof_push_subscriptions").delete().eq("id", existing.id);
      return json({ ok: true });
    }

    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    console.error("depof-push", e);
    return json({ error: "Error interno" }, 500);
  }
});
