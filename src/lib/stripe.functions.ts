// Funciones de servidor del panel "Pagos con Stripe" (solo el dueño del espacio).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { normalizeStripeConfig, STRIPE_CONFIG_NAME, STRIPE_KEY_NAME } from "@/lib/depofStripe";

const base = z.object({ spaceId: z.string().uuid(), owner: z.string().trim().min(1).max(100) });

export const getStripeSetup = createServerFn({ method: "POST" })
  .inputValidator((d) => base.parse(d))
  .handler(async ({ data }) => {
    const s = await import("@/lib/stripe.server");
    if (!(await s.spaceOwnerMatches(data.spaceId, data.owner))) return { error: "Solo el dueño del espacio puede ver los pagos.", connected: false as const };
    const [key, config] = await Promise.all([s.readStripeKey(data.spaceId), s.readStripeConfig(data.spaceId)]);
    if (!key) return { error: null, connected: false as const, config };
    let account: { name: string; chargesEnabled: boolean } | null = null;
    let accountError: string | null = null;
    try { account = await s.verifyStripeKey(key); } catch (e) { accountError = (e as Error).message; }
    return { error: null, connected: true as const, mode: s.keyMode(key), last4: key.slice(-4), account, accountError, config };
  });

export const connectStripe = createServerFn({ method: "POST" })
  .inputValidator((d) => base.extend({ key: z.string().trim().min(20).max(300) }).parse(d))
  .handler(async ({ data }) => {
    const s = await import("@/lib/stripe.server");
    if (!(await s.spaceOwnerMatches(data.spaceId, data.owner))) return { error: "Solo el dueño del espacio puede conectar Stripe." };
    if (/^pk_/.test(data.key)) return { error: "Esa es la clave publicable (pk_). Pega la clave secreta (sk_…) o una restringida (rk_…)." };
    if (!/^(sk|rk)_(live|test)_[A-Za-z0-9]+$/.test(data.key)) return { error: "La clave debe empezar por sk_live_, sk_test_, rk_live_ o rk_test_." };
    try { await s.verifyStripeKey(data.key); } catch (e) { return { error: (e as Error).message }; }
    await s.writeRow(data.spaceId, STRIPE_KEY_NAME, data.key);
    return { error: null };
  });

export const disconnectStripe = createServerFn({ method: "POST" })
  .inputValidator((d) => base.parse(d))
  .handler(async ({ data }) => {
    const s = await import("@/lib/stripe.server");
    if (!(await s.spaceOwnerMatches(data.spaceId, data.owner))) return { error: "Solo el dueño del espacio puede desconectar Stripe." };
    await s.deleteRows(data.spaceId);
    return { error: null };
  });

export const saveStripeConfig = createServerFn({ method: "POST" })
  .inputValidator((d) => base.extend({ config: z.unknown() }).parse(d))
  .handler(async ({ data }) => {
    const s = await import("@/lib/stripe.server");
    if (!(await s.spaceOwnerMatches(data.spaceId, data.owner))) return { error: "Solo el dueño del espacio puede cambiar los productos.", config: null };
    const config = normalizeStripeConfig(data.config);
    await s.writeRow(data.spaceId, STRIPE_CONFIG_NAME, JSON.stringify(config));
    return { error: null, config };
  });

export type StripePayment = { id: string; created: number; amount: number; currency: string; email: string | null; paid: boolean; status: string; items: string };

export const listStripePayments = createServerFn({ method: "POST" })
  .inputValidator((d) => base.parse(d))
  .handler(async ({ data }) => {
    const s = await import("@/lib/stripe.server");
    if (!(await s.spaceOwnerMatches(data.spaceId, data.owner))) return { error: "Solo el dueño del espacio puede ver los pagos.", payments: [] as StripePayment[] };
    const key = await s.readStripeKey(data.spaceId);
    if (!key) return { error: null, payments: [] as StripePayment[] };
    try {
      const list = await s.stripeCall<{ data: { id: string; created: number; amount_total: number | null; currency: string; payment_status: string; status: string; customer_details?: { email?: string | null }; metadata?: Record<string, string> }[] }>(key, "/checkout/sessions", { query: { limit: "100" } });
      const payments = list.data.filter((x) => x.metadata?.["depof_space"] === data.spaceId).slice(0, 25).map((x) => ({
        id: x.id, created: x.created, amount: x.amount_total ?? 0, currency: x.currency, email: x.customer_details?.email ?? null,
        paid: x.payment_status === "paid", status: x.status, items: x.metadata?.["depof_items"] ?? "",
      }));
      return { error: null, payments };
    } catch (e) { return { error: (e as Error).message, payments: [] as StripePayment[] }; }
  });


/** Crea un Payment Link alojado por Stripe para un producto guardado en el espacio. */
export const createStripePaymentLink = createServerFn({ method: "POST" })
  .inputValidator((d) => base.extend({ productId: z.string().trim().min(1).max(40) }).parse(d))
  .handler(async ({ data }) => {
    const s = await import("@/lib/stripe.server");
    if (!(await s.spaceOwnerMatches(data.spaceId, data.owner))) return { error: "Solo el dueño del espacio puede crear enlaces de pago.", url: null };
    const [key, config] = await Promise.all([s.readStripeKey(data.spaceId), s.readStripeConfig(data.spaceId)]);
    if (!key) return { error: "Conecta Stripe primero.", url: null };
    if (!config.enabled) return { error: "Activa los cobros antes de crear enlaces.", url: null };
    const product = config.products.find((p) => p.id === data.productId);
    if (!product) return { error: "No se encontró el producto guardado. Guarda los productos e inténtalo de nuevo.", url: null };
    try {
      const stripeProduct = await s.stripeCall<{ id: string }>(key, "/products", {
        method: "POST",
        body: { name: product.name, description: product.description, images: product.image ? [product.image] : undefined, metadata: { depof_space: data.spaceId, depof_product: product.id } },
      });
      const price = await s.stripeCall<{ id: string }>(key, "/prices", {
        method: "POST",
        body: { product: stripeProduct.id, currency: config.currency, unit_amount: product.price },
      });
      const link = await s.stripeCall<{ id: string; url: string }>(key, "/payment_links", {
        method: "POST",
        body: { line_items: [{ price: price.id, quantity: 1 }], metadata: { depof_space: data.spaceId, depof_product: product.id } },
      });
      return { error: null, url: link.url };
    } catch (e) { return { error: "Stripe: " + (e as Error).message, url: null }; }
  });
