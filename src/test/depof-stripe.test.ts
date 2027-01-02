import { describe, expect, it } from "vitest";
import { normalizeStripeConfig, stripeRuntimeScript, formatMoney } from "@/lib/depofStripe";
import { stripeForm } from "@/lib/stripe.server";

describe("Depof Stripe", () => {
  it("limpia productos y nunca acepta precios inválidos", () => {
    const c = normalizeStripeConfig({ enabled: true, currency: "eur", products: [
      { id: "Café Grande", name: "Café", price: 450, image: "http://x.com/a.png" },
      { id: "cafe-grande", name: "Repetido", price: 100 },
      { id: "gratis", name: "Gratis", price: 0 },
      { id: "torta", name: "Torta", price: 1299.6, image: "https://x.com/t.png" },
    ] });
    expect(c.currency).toBe("eur");
    expect(c.products.map((p) => p.id)).toEqual(["cafe-grande", "torta"]);
    expect(c.products.find((p) => p.id === "gratis")).toBeUndefined();
    expect(c.products.find((p) => p.id === "torta")).toMatchObject({ price: 1300, image: "https://x.com/t.png" });
    expect(c.products[0]?.image).toBeUndefined();
    expect(normalizeStripeConfig({ currency: "xxx" }).currency).toBe("usd");
  });
  it("codifica el formulario como Stripe espera", () => {
    const f = stripeForm({ mode: "payment", line_items: [{ quantity: 2, price_data: { currency: "usd", unit_amount: 450, product_data: { name: "Café", images: ["https://a/b.png"] } } }], metadata: { depof_space: "s" }, customer_email: undefined });
    expect(f.get("line_items[0][price_data][unit_amount]")).toBe("450");
    expect(f.get("line_items[0][price_data][product_data][images][0]")).toBe("https://a/b.png");
    expect(f.get("metadata[depof_space]")).toBe("s");
    expect(f.has("customer_email")).toBe(false);
  });
  it("el script de las webs es JavaScript válido", () => {
    const html = stripeRuntimeScript("1f2e48d0-9cab-41ea-90b9-7f35e930b433");
    const js = html.replace(/^<script>/, "").replace(/<\/script>$/, "");
    expect(() => new Function(js)).not.toThrow();
    expect(formatMoney(1990, "usd")).toMatch(/19,90/);
    expect(formatMoney(1500, "clp")).toMatch(/1\.?500/);
  });
});
