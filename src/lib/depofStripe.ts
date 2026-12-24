// Depof Pagos con Stripe: cada dueño conecta SU cuenta de Stripe a su espacio y su web cobra de verdad.
// La clave secreta de Stripe solo vive en el servidor (tabla space_secrets, sin acceso público).
// Los productos y precios también se guardan en el servidor: el visitante solo elige qué y cuántos,
// nunca el precio, así nadie puede cambiar lo que cuesta algo desde el navegador.

export type StripeProduct = {
  id: string;          // identificador corto: "cafe-grande"
  name: string;
  price: number;       // en céntimos (1990 = 19,90)
  description?: string;
  image?: string;      // URL https opcional
};
export type StripeConfig = { enabled: boolean; currency: string; products: StripeProduct[] };

export const STRIPE_KEY_NAME = "__stripe_key";
export const STRIPE_CONFIG_NAME = "__stripe_config";
export const STRIPE_CURRENCIES = ["usd", "eur", "mxn", "cop", "pen", "clp", "ars", "brl", "gbp"] as const;
// Monedas sin decimales en Stripe: el precio va en unidades enteras.
export const ZERO_DECIMAL = new Set(["clp", "jpy", "krw", "pyg", "vnd"]);
export const STRIPE_DEFAULTS: StripeConfig = { enabled: false, currency: "usd", products: [] };
/** Dominio desde el que las webs publicadas llaman a los pagos. */
export const DEPOF_ORIGIN = "https://depof.lovable.app";

export function normalizeStripeConfig(value: unknown): StripeConfig {
  const v = (value && typeof value === "object" ? value : {}) as Partial<StripeConfig>;
  const currency = STRIPE_CURRENCIES.includes(String(v.currency) as never) ? String(v.currency) : "usd";
  const seen = new Set<string>();
  const products: StripeProduct[] = [];
  for (const raw of Array.isArray(v.products) ? v.products.slice(0, 50) : []) {
    const p = (raw ?? {}) as Partial<StripeProduct>;
    const id = String(p.id ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9_-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    const name = String(p.name ?? "").trim().slice(0, 120);
    const price = Math.round(Number(p.price));
    if (!id || !name || seen.has(id) || !Number.isFinite(price) || price < 1 || price > 99_999_999) continue;
    seen.add(id);
    const image = typeof p.image === "string" && /^https:\/\/\S+$/i.test(p.image.trim()) ? p.image.trim().slice(0, 500) : undefined;
    const description = typeof p.description === "string" && p.description.trim() ? p.description.trim().slice(0, 300) : undefined;
    products.push({ id, name, price, ...(description ? { description } : {}), ...(image ? { image } : {}) });
  }
  return { enabled: !!v.enabled, currency, products };
}

export function formatMoney(amount: number, currency: string) {
  const value = ZERO_DECIMAL.has(currency) ? amount : amount / 100;
  try { return new Intl.NumberFormat("es", { style: "currency", currency: currency.toUpperCase() }).format(value); }
  catch { return `${value} ${currency.toUpperCase()}`; }
}

/**
 * window.depof.pay dentro de las webs del espacio:
 *   await depof.pay.products()                    → productos y precios del dueño
 *   await depof.pay.checkout("cafe-grande")       → abre el pago real de Stripe
 *   await depof.pay.checkout([{ id: "cafe", quantity: 2 }, "torta"])
 *   await depof.pay.status()                      → tras volver de Stripe: { paid, amount, currency, email }
 *   <button data-depof-buy="cafe-grande">Comprar</button>   (sin escribir JavaScript)
 * Al volver de un pago se dispara el evento "depof:pago" con el resultado.
 */
export function stripeRuntimeScript(spaceId: string) {
  const conf = JSON.stringify({ spaceId, origin: DEPOF_ORIGIN }).replace(/</g, "\\u003c");
  return `<script>
(() => {
  const C = ${conf};
  const here = (() => { try { return location.origin; } catch { return "null"; } })();
  const API = (/^https?:/.test(here) && (/(^|\\.)depof\\.lovable\\.app$/.test(location.hostname) || /^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname)) ? here : C.origin) + "/api/public/stripe";
  const depof = window.depof = window.depof || {};
  const pageUrl = () => { try { const u = new URL(location.href); if (!/^https?:/.test(u.protocol)) return ""; u.searchParams.delete("depof_pago"); u.searchParams.delete("depof_pago_cancelado"); return u.toString(); } catch { return ""; } };
  let productsP = null;
  const call = async (init, qs = "") => {
    const r = await fetch(API + "?space=" + encodeURIComponent(C.spaceId) + qs, init);
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.error) throw new Error(d.error || ("Pagos: HTTP " + r.status));
    return d;
  };
  const go = (url) => {
    let inFrame = false; try { inFrame = window.top !== window.self; } catch { inFrame = true; }
    if (!inFrame) { location.href = url; return; }
    // Vista previa del editor (iframe): el pago se abre en otra pestaña.
    const w = window.open(url, "_blank", "noopener");
    if (!w) alert("Abre la Vista real o tu web publicada para pagar. Enlace de pago: " + url);
  };
  depof.pay = {
    products: () => (productsP = productsP || call({ method: "GET" }).catch((e) => { productsP = null; throw e; })),
    checkout: async (items, opts = {}) => {
      const list = (Array.isArray(items) ? items : [items]).map((it) => typeof it === "string" ? { id: it, quantity: 1 } : { id: String(it && it.id), quantity: Math.max(1, Math.min(99, Math.floor(Number(it && it.quantity) || 1))) });
      const back = pageUrl();
      const d = await call({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ spaceId: C.spaceId, items: list, successUrl: opts.successUrl || back, cancelUrl: opts.cancelUrl || back, email: opts.email }) });
      if (opts.redirect === false) return d;
      go(d.url);
      return d;
    },
    status: async (sessionId) => {
      let id = sessionId; try { id = id || new URL(location.href).searchParams.get("depof_pago"); } catch {}
      if (!id) return null;
      return call({ method: "GET" }, "&session_id=" + encodeURIComponent(id));
    },
  };
  const ready = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn());
  document.addEventListener("click", (e) => {
    const el = e.target && e.target.closest && e.target.closest("[data-depof-buy]");
    if (!el) return;
    e.preventDefault();
    const q = Number(el.getAttribute("data-depof-cantidad")) || 1;
    const old = el.textContent; el.setAttribute("aria-busy", "true"); if (el.tagName === "BUTTON") el.disabled = true;
    depof.pay.checkout({ id: el.getAttribute("data-depof-buy"), quantity: q }).catch((err) => alert(err.message)).finally(() => { el.removeAttribute("aria-busy"); if (el.tagName === "BUTTON") el.disabled = false; if (old !== el.textContent) el.textContent = old; });
  });
  ready(() => {
    let hasPago = false; try { hasPago = new URL(location.href).searchParams.has("depof_pago"); } catch {}
    if (!hasPago) return;
    depof.pay.status().then((r) => window.dispatchEvent(new CustomEvent("depof:pago", { detail: r }))).catch((err) => window.dispatchEvent(new CustomEvent("depof:pago", { detail: { paid: false, error: err.message } })));
  });
})();
</script>`;
}
