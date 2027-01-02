import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Copy, CreditCard, ExternalLink, KeyRound, Link2, Loader2, Plus, RefreshCw, Trash2, Unplug } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { connectStripe, disconnectStripe, getStripeSetup, listStripePayments, saveStripeConfig, createStripePaymentLink, type StripePayment } from "@/lib/stripe.functions";
import { formatMoney, STRIPE_CURRENCIES, ZERO_DECIMAL, type StripeConfig, type StripeProduct } from "@/lib/depofStripe";

const STRIPE = "#635BFF";
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
type Row = { id: string; name: string; price: string; description: string; image: string };
const toRow = (p: StripeProduct, cur: string): Row => ({ id: p.id, name: p.name, price: String(ZERO_DECIMAL.has(cur) ? p.price : (p.price / 100).toFixed(2)), description: p.description ?? "", image: p.image ?? "" });

export function StripeDialog({ open, onClose, spaceId, owner, domain }: { open: boolean; onClose: () => void; spaceId: string; owner: string; domain: string | null }) {
  const getSetup = useServerFn(getStripeSetup);
  const connect = useServerFn(connectStripe);
  const disconnect = useServerFn(disconnectStripe);
  const save = useServerFn(saveStripeConfig);
  const listPayments = useServerFn(listStripePayments);
  const createPaymentLink = useServerFn(createStripePaymentLink);
  const [loading, setLoading] = useState(true);
  const [setup, setSetup] = useState<Awaited<ReturnType<typeof getStripeSetup>> | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [currency, setCurrency] = useState("usd");
  const [rows, setRows] = useState<Row[]>([]);
  const [payments, setPayments] = useState<StripePayment[] | null>(null);
  const [linkBusy, setLinkBusy] = useState<string | null>(null);
  const [paymentLinks, setPaymentLinks] = useState<Record<string, string>>({});
  const [linkError, setLinkError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true); setError(null);
    try {
      const r = await getSetup({ data: { spaceId, owner } });
      setSetup(r);
      if (r.error) setError(r.error);
      const cfg: StripeConfig | undefined = "config" in r ? r.config : undefined;
      if (cfg) { setEnabled(cfg.enabled); setCurrency(cfg.currency); setRows(cfg.products.map((p) => toRow(p, cfg.currency))); }
      if (r.connected) void listPayments({ data: { spaceId, owner } }).then((p) => setPayments(p.payments)).catch(() => setPayments([]));
    } catch { setError("No se pudo cargar Stripe. Prueba otra vez."); }
    setLoading(false);
  };
  useEffect(() => { if (open) void load(); }, [open, spaceId, owner]);

  const doConnect = async () => {
    setBusy(true); setError(null);
    try { const r = await connect({ data: { spaceId, owner, key: key.trim() } }); if (r.error) setError(r.error); else { setKey(""); await load(); } }
    catch { setError("No se pudo conectar. Revisa la clave."); }
    setBusy(false);
  };
  const doDisconnect = async () => {
    if (!confirm("¿Desconectar Stripe? La web dejará de cobrar hasta que vuelvas a conectarlo.")) return;
    setBusy(true); await disconnect({ data: { spaceId, owner } }).catch(() => null); setBusy(false); setRows([]); setEnabled(false); await load();
  };
  const doSave = async () => {
    setBusy(true); setError(null); setSaved(false);
    const products = rows.filter((r) => r.name.trim()).map((r) => {
      const n = Number(r.price.replace(",", "."));
      return { id: r.id || slug(r.name), name: r.name, price: ZERO_DECIMAL.has(currency) ? Math.round(n) : Math.round(n * 100), description: r.description, image: r.image };
    });
    const bad = products.find((p) => !Number.isFinite(p.price) || p.price < 1);
    if (bad) { setError(`Pon un precio válido para "${bad.name}".`); setBusy(false); return; }
    try {
      const r = await save({ data: { spaceId, owner, config: { enabled, currency, products } } });
      if (r.error || !r.config) setError(r.error ?? "No se pudo guardar");
      else { setRows(r.config.products.map((p) => toRow(p, r.config!.currency))); setSaved(true); setTimeout(() => setSaved(false), 2500); }
    } catch { setError("No se pudo guardar."); }
    setBusy(false);
  };
  const doCreatePaymentLink = async (productId: string) => {
    setLinkBusy(productId); setLinkError(null);
    try {
      const r = await createPaymentLink({ data: { spaceId, owner, productId } });
      if (r.error || !r.url) setLinkError(r.error ?? "No se pudo crear el enlace.");
      else setPaymentLinks((old) => ({ ...old, [productId]: r.url! }));
    } catch { setLinkError("No se pudo crear el enlace de pago."); }
    setLinkBusy(null);
  };
  const setRow = (i: number, patch: Partial<Row>) => setRows((list) => list.map((r, j) => (j === i ? { ...r, ...patch, ...(patch.name !== undefined && !r.id ? {} : {}) } : r)));
  const firstId = rows[0]?.id || (rows[0]?.name ? slug(rows[0].name) : "mi-producto");
  const snippet = `<button data-depof-buy="${firstId}">Comprar</button>\n\n<script>\n  // O desde JavaScript:\n  // const { products } = await depof.pay.products();\n  // depof.pay.checkout([{ id: "${firstId}", quantity: 2 }]);\n  window.addEventListener("depof:pago", (e) => {\n    if (e.detail?.paid) alert("¡Gracias por tu compra! " + e.detail.formatted);\n  });\n</script>`;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CreditCard className="size-5" style={{ color: STRIPE }} /> Pagos con Stripe</DialogTitle>
          <DialogDescription>Conecta tu cuenta de Stripe y tu web cobrará de verdad. El dinero llega directo a tu Stripe.</DialogDescription>
        </DialogHeader>
        {loading ? <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Cargando…</div> : (
          <div className="space-y-4">
            {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
            {setup && !setup.connected && !setup.error && (
              <div className="space-y-3 rounded-lg border p-4">
                <p className="text-sm font-semibold">1. Copia tu clave secreta de Stripe</p>
                <p className="text-xs text-muted-foreground">En Stripe ve a <b>Desarrolladores → Claves de API</b> y copia la <b>clave secreta</b> (sk_test_… para probar, sk_live_… para cobrar de verdad). También sirve una clave restringida (rk_…) con permiso de escritura en <b>Checkout Sessions</b>.</p>
                <a className="inline-flex items-center gap-1 text-xs font-medium underline" style={{ color: STRIPE }} href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noopener noreferrer">Abrir claves de Stripe <ExternalLink className="size-3" /></a>
                <p className="text-sm font-semibold">2. Pégala aquí</p>
                <div className="flex gap-2">
                  <Input type="password" autoComplete="off" spellCheck={false} placeholder="sk_live_…" value={key} onChange={(e) => setKey(e.target.value)} aria-label="Clave secreta de Stripe" />
                  <Button onClick={() => void doConnect()} disabled={busy || key.trim().length < 20} style={{ background: STRIPE }} className="text-white hover:opacity-90">{busy ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />} Conectar</Button>
                </div>
                <p className="text-[11px] text-muted-foreground">La clave se guarda solo en el servidor de Depof: no se ve en tus archivos ni la reciben los visitantes.</p>
              </div>
            )}
            {setup?.connected && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3" style={{ borderColor: STRIPE + "66", background: STRIPE + "0d" }}>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-sm font-semibold"><CheckCircle2 className="size-4 text-green-500" /> {setup.account?.name ?? "Stripe conectado"}</p>
                    <p className="text-xs text-muted-foreground">Clave …{setup.last4} · <span className={setup.mode === "live" ? "font-semibold text-green-500" : "font-semibold text-amber-500"}>{setup.mode === "live" ? "Cobros reales" : "Modo de prueba (tarjeta 4242 4242 4242 4242)"}</span></p>
                    {setup.accountError && <p className="text-xs text-destructive">Stripe: {setup.accountError}</p>}
                    {setup.account && !setup.account.chargesEnabled && <p className="text-xs text-amber-500">Stripe todavía no activó los cobros de tu cuenta: termina el registro en Stripe.</p>}
                  </div>
                  <Button variant="outline" size="sm" onClick={() => void doDisconnect()} disabled={busy}><Unplug className="size-4" /> Desconectar</Button>
                </div>

                <div className="space-y-3 rounded-lg border p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div><p className="text-sm font-semibold">Cobros activados</p><p className="text-xs text-muted-foreground">Apágalo para pausar las compras sin desconectar Stripe.</p></div>
                    <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Cobros activados" style={enabled ? { background: STRIPE } : undefined} />
                  </div>
                  <label className="flex items-center justify-between gap-3 text-sm">Moneda
                    <select className="rounded-md border bg-background px-2 py-1 text-sm" value={currency} onChange={(e) => setCurrency(e.target.value)}>{STRIPE_CURRENCIES.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}</select>
                  </label>
                  <div className="space-y-2">
                    <p className="text-sm font-semibold">Productos</p>
                    {rows.length === 0 && <p className="text-xs text-muted-foreground">Todavía no hay productos. Añade lo que vende tu web.</p>}
                    {rows.map((r, i) => (
                      <div key={i} className="space-y-2 rounded-md border bg-card p-2">
                        <div className="flex gap-2">
                          <Input placeholder="Nombre (ej. Café grande)" value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} aria-label="Nombre del producto" />
                          <Input className="w-28" inputMode="decimal" placeholder={ZERO_DECIMAL.has(currency) ? "1500" : "4.50"} value={r.price} onChange={(e) => setRow(i, { price: e.target.value })} aria-label="Precio" />
                          <Button variant="ghost" size="icon" onClick={() => setRows((l) => l.filter((_, j) => j !== i))} aria-label="Quitar producto"><Trash2 className="size-4" /></Button>
                        </div>
                        <Input placeholder="Descripción (opcional)" value={r.description} onChange={(e) => setRow(i, { description: e.target.value })} aria-label="Descripción" />
                        <Input placeholder="URL https de la imagen (opcional)" value={r.image} onChange={(e) => setRow(i, { image: e.target.value })} aria-label="Imagen" />
                        <p className="font-mono text-[11px] text-muted-foreground">id: {r.id || slug(r.name) || "—"}{r.price && Number.isFinite(Number(r.price.replace(",", "."))) ? " · " + formatMoney(ZERO_DECIMAL.has(currency) ? Number(r.price) : Math.round(Number(r.price.replace(",", ".")) * 100), currency) : ""}</p>
                        {r.id && <div className="flex flex-wrap items-center gap-2">
                          <Button type="button" size="sm" variant="outline" disabled={busy || linkBusy === r.id || !enabled} onClick={() => void doCreatePaymentLink(r.id)}>
                            {linkBusy === r.id ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />} Payment Link
                          </Button>
                          {paymentLinks[r.id] && <><a className="max-w-full break-all text-xs underline" href={paymentLinks[r.id]} target="_blank" rel="noopener noreferrer">Abrir enlace de pago</a><Button type="button" size="icon" variant="ghost" aria-label="Copiar Payment Link" onClick={() => { const link = paymentLinks[r.id]; if (link) void navigator.clipboard.writeText(link); }}><Copy className="size-4" /></Button></>}
                        </div>}
                      </div>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => setRows((l) => [...l, { id: "", name: "", price: "", description: "", image: "" }])}><Plus className="size-4" /> Añadir producto</Button>
                      <Button size="sm" onClick={() => void doSave()} disabled={busy} style={{ background: STRIPE }} className="text-white hover:opacity-90">{busy ? <Loader2 className="size-4 animate-spin" /> : null}{saved ? "Guardado ✓" : "Guardar"}</Button>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border p-4">
                  <p className="text-sm font-semibold">Ponlo en tu web</p>
                  <p className="text-xs text-muted-foreground">Cualquier botón con <code>data-depof-buy</code> abre el pago de Stripe. Funciona en tu web publicada{domain ? <> (<a className="underline" href={`/p/${domain}`} target="_blank" rel="noopener">/p/{domain}</a>)</> : null}, en la Vista real y al publicar con servidor.</p>
                  <pre className="overflow-x-auto rounded-md bg-muted p-3 text-[11px] leading-relaxed"><code>{snippet}</code></pre>
                </div>

                <div className="space-y-2 rounded-lg border p-4">
                  <div className="flex items-center justify-between"><p className="text-sm font-semibold">Pagos recientes</p><Button variant="ghost" size="sm" onClick={() => { setPayments(null); void listPayments({ data: { spaceId, owner } }).then((p) => setPayments(p.payments)).catch(() => setPayments([])); }}><RefreshCw className="size-4" /></Button></div>
                  {payments === null ? <p className="text-xs text-muted-foreground">Cargando…</p> : payments.length === 0 ? <p className="text-xs text-muted-foreground">Aún no hay compras desde esta web.</p> : (
                    <ul className="divide-y text-sm">
                      {payments.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
                          <span className="min-w-0 truncate">{p.email ?? "Cliente"} <span className="text-xs text-muted-foreground">· {new Date(p.created * 1000).toLocaleString("es")}</span></span>
                          <span className={p.paid ? "font-semibold text-green-500" : "text-xs text-muted-foreground"}>{p.paid ? formatMoney(p.amount, p.currency) : p.status === "expired" ? "Caducado" : "Sin pagar"}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
