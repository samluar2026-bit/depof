// API pública de pagos de las webs de Depof (la usa window.depof.pay).
//   GET  ?space=ID                     → productos y moneda (nunca la clave)
//   GET  ?space=ID&session_id=cs_…     → estado de un pago tras volver de Stripe
//   POST { spaceId, items:[{id,quantity}], successUrl, cancelUrl, email? } → { url } de Stripe Checkout
// El precio sale siempre de la configuración guardada en el servidor, nunca del navegador.
import { createFileRoute } from "@tanstack/react-router";
import { formatMoney } from "@/lib/depofStripe";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Límite sencillo por IP para no abusar de la cuenta de Stripe del dueño.
const hits = new Map<string, number[]>();
function limited(req: Request, max = 20) {
  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "?";
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > max;
}

async function spaceExists(spaceId: string) {
  const supabaseAdmin = (await import("@/lib/officialDb.server")).getOfficialDb();
  const { data } = await supabaseAdmin.from("spaces").select("id, domain").eq("id", spaceId).maybeSingle();
  return data as { id: string; domain: string | null } | null;
}

function safeReturn(raw: unknown, fallback: string) {
  try {
    const u = new URL(String(raw ?? ""));
    if (u.protocol !== "https:" && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) return fallback;
    u.hash = "";
    return u.toString();
  } catch { return fallback; }
}

async function handleGet(request: Request) {
  const url = new URL(request.url);
  const spaceId = url.searchParams.get("space") ?? "";
  if (!UUID.test(spaceId)) return json({ error: "Falta el espacio" }, 400);
  const s = await import("@/lib/stripe.server");
  const sessionId = url.searchParams.get("session_id");
  if (sessionId) {
    if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) return json({ error: "Pago no válido" }, 400);
    if (limited(request, 60)) return json({ error: "Demasiadas consultas, espera un minuto." }, 429);
    const key = await s.readStripeKey(spaceId);
    if (!key) return json({ error: "Esta web no tiene Stripe conectado." }, 404);
    try {
      const cs = await s.stripeCall<{ id: string; payment_status: string; status: string; amount_total: number | null; currency: string; customer_details?: { email?: string | null; name?: string | null }; metadata?: Record<string, string> }>(key, `/checkout/sessions/${sessionId}`);
      if (cs.metadata?.["depof_space"] !== spaceId) return json({ error: "Este pago no es de esta web." }, 404);
      return json({ id: cs.id, paid: cs.payment_status === "paid", status: cs.status, amount: cs.amount_total ?? 0, currency: cs.currency, formatted: formatMoney(cs.amount_total ?? 0, cs.currency), email: cs.customer_details?.email ?? null, name: cs.customer_details?.name ?? null, items: cs.metadata?.["depof_items"] ?? "" });
    } catch (e) { return json({ error: (e as Error).message }, 502); }
  }
  const [key, config] = await Promise.all([s.readStripeKey(spaceId), s.readStripeConfig(spaceId)]);
  const ready = !!key && config.enabled && config.products.length > 0;
  return json({
    ready, mode: key ? s.keyMode(key) : null, currency: config.currency,
    products: ready ? config.products.map((p) => ({ ...p, formatted: formatMoney(p.price, config.currency) })) : [],
  });
}

async function handlePost(request: Request) {
  if (limited(request)) return json({ error: "Demasiados intentos de pago, espera un minuto." }, 429);
  let body: { spaceId?: string; items?: { id?: string; quantity?: number }[]; successUrl?: string; cancelUrl?: string; email?: string } = {};
  try { body = await request.json(); } catch { return json({ error: "JSON inválido" }, 400); }
  const spaceId = String(body.spaceId ?? new URL(request.url).searchParams.get("space") ?? "");
  if (!UUID.test(spaceId)) return json({ error: "Falta el espacio" }, 400);
  const space = await spaceExists(spaceId);
  if (!space) return json({ error: "El espacio no existe" }, 404);
  const s = await import("@/lib/stripe.server");
  const [key, config] = await Promise.all([s.readStripeKey(spaceId), s.readStripeConfig(spaceId)]);
  if (!key) return json({ error: "El dueño de esta web todavía no conectó Stripe." }, 409);
  if (!config.enabled) return json({ error: "Los pagos de esta web están desactivados." }, 409);
  const items = Array.isArray(body.items) ? body.items.slice(0, 20) : [];
  const lines: { product: (typeof config.products)[number]; quantity: number }[] = [];
  for (const it of items) {
    const product = config.products.find((p) => p.id === String(it?.id ?? ""));
    if (!product) return json({ error: `El producto "${String(it?.id ?? "")}" no existe en esta web.` }, 400);
    const quantity = Math.max(1, Math.min(99, Math.floor(Number(it?.quantity) || 1)));
    const same = lines.find((l) => l.product.id === product.id);
    if (same) same.quantity = Math.min(99, same.quantity + quantity); else lines.push({ product, quantity });
  }
  if (!lines.length) return json({ error: "Elige al menos un producto." }, 400);
  const fallback = `https://depof.lovable.app/p/${space.domain ?? ""}`;
  const withParam = (u: string, k: string, v: string) => u + (u.includes("?") ? "&" : "?") + k + "=" + v;
  const success = withParam(safeReturn(body.successUrl, fallback), "depof_pago", "{CHECKOUT_SESSION_ID}");
  const cancel = withParam(safeReturn(body.cancelUrl, fallback), "depof_pago_cancelado", "1");
  const email = typeof body.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) ? body.email.slice(0, 200) : undefined;
  try {
    const cs = await s.stripeCall<{ id: string; url: string }>(key, "/checkout/sessions", {
      method: "POST",
      body: {
        mode: "payment",
        success_url: success,
        cancel_url: cancel,
        customer_email: email,
        line_items: lines.map(({ product, quantity }) => ({
          quantity,
          price_data: {
            currency: config.currency,
            unit_amount: product.price,
            product_data: { name: product.name, description: product.description, images: product.image ? [product.image] : undefined },
          },
        })),
        metadata: { depof_space: spaceId, depof_items: lines.map((l) => `${l.product.id}x${l.quantity}`).join(",").slice(0, 490) },
      },
    });
    return json({ id: cs.id, url: cs.url, mode: s.keyMode(key) });
  } catch (e) { return json({ error: "Stripe: " + (e as Error).message }, 502); }
}

export const Route = createFileRoute("/api/public/stripe")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: cors }),
      GET: ({ request }) => handleGet(request),
      POST: ({ request }) => handlePost(request),
    },
  },
});
