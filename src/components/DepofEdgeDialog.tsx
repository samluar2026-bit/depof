import { useEffect, useState, type ReactNode } from "react";
import { Database, Gauge, Globe, HardDrive, KeyRound, Network, RefreshCw, Rocket, Search, ShieldCheck, Timer, Trash2, Zap } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { DNS_TYPES, EDGE_DEFAULTS, dnsLookup, readEdge, readEdgeStats, resetEdgeStats, saveEdge, type DnsAnswer, type EdgeConfig, type EdgeStats } from "@/lib/depofEdge";

// Nube naranja estilo Cloudflare.
export function CloudflareIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 32" className={className} aria-hidden="true">
      <path fill="#F6821F" d="M43.6 29.5H11.2a.9.9 0 0 1-.9-.8 7.6 7.6 0 0 1 7.3-8.6h.4a12 12 0 0 1 22.8-3.4h.8a7.3 7.3 0 0 1 7 5.2l-4.1 7a1.3 1.3 0 0 1-.9.6Z" />
      <path fill="#FBAD41" d="M50.5 15.6h-.7a.5.5 0 0 0-.4.3l-1 3.3a2.6 2.6 0 0 0 .3 2.4 2.9 2.9 0 0 0 2.2 1.1l3.6.2a.5.5 0 0 1 .4.2.5.5 0 0 1 .1.5.7.7 0 0 1-.6.4l-3.8.2a7.6 7.6 0 0 0-5.7 4.3l-.3.8a.3.3 0 0 0 .3.4h13a.5.5 0 0 0 .5-.4 9.6 9.6 0 0 0 .3-2.4 9.3 9.3 0 0 0-8.2-11.3Z" />
    </svg>
  );
}

const fmtBytes = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n > 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`);

function Row({ icon, title, desc, checked, onChange, disabled, children }: { icon: ReactNode; title: string; desc: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children?: ReactNode }) {
  return (
    <div className={`rounded-lg border p-3 transition-colors ${checked ? "border-[#F6821F]/50 bg-[#F6821F]/5" : "bg-card"}`}>
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-md ${checked ? "bg-[#F6821F] text-white" : "bg-muted text-muted-foreground"}`}>{icon}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">{title}</p>
            <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={title} className="data-[state=checked]:bg-[#F6821F]" />
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>
          {checked && children && <div className="mt-2">{children}</div>}
        </div>
      </div>
    </div>
  );
}

const select = "rounded-md border bg-background px-2 py-1 text-xs";

// Cuenta de Cloudflare del dueño de Depof (un token para todo Depof, guardado en el servidor).
const CF_FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-cloudflare";
type CfStatus = {
  connected: boolean; error?: string;
  zone?: { name: string; status: string; plan?: string; paused?: boolean; nameServers?: string[] };
  settings?: Record<string, unknown>;
  analytics?: { requests?: number; cachedRequests?: number; bytes?: number; cachedBytes?: number; threats?: number; pageViews?: number; uniques?: number } | null;
};
async function callCloudflare(body: Record<string, unknown>) {
  const res = await fetch(CF_FN, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  return data as CfStatus & { purged?: boolean; reason?: string };
}
const SETTING_LABELS: Record<string, string> = {
  security_level: "Nivel de seguridad", development_mode: "Modo desarrollo", always_use_https: "Siempre HTTPS", ssl: "SSL",
  http3: "HTTP/3", min_tls_version: "TLS mínimo", "0rtt": "0-RTT", early_hints: "Early Hints", browser_cache_ttl: "Caché del navegador",
};

export function DepofEdgeDialog({ open, onClose, spaceId, userName, canEdit, domain }: { open: boolean; onClose: () => void; spaceId: string; userName: string; canEdit: boolean; domain: string | null }) {
  const [cfg, setCfg] = useState<EdgeConfig>(EDGE_DEFAULTS);
  const [saved, setSaved] = useState<EdgeConfig>(EDGE_DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [stats, setStats] = useState<EdgeStats>(readEdgeStats(spaceId));
  const [dnsName, setDnsName] = useState("");
  const [dnsType, setDnsType] = useState("A");
  const [dns, setDns] = useState<{ status: number; answers: DnsAnswer[] } | null>(null);
  const [dnsBusy, setDnsBusy] = useState(false);
  const [dnsError, setDnsError] = useState("");
  const [cf, setCf] = useState<CfStatus | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true); setMsg(""); setStats(readEdgeStats(spaceId));
    setDnsName((n) => n || (typeof window !== "undefined" ? window.location.hostname : ""));
    setCf(null);
    void callCloudflare({ action: "status", spaceId, userName }).then(setCf).catch((e: Error) => setCf({ connected: false, error: e.message }));
    void readEdge(spaceId).then((c) => { setCfg(c); setSaved(c); }).catch((e: Error) => setMsg(`No se pudo leer la configuración: ${e.message}`)).finally(() => setLoading(false));
  }, [open, spaceId, userName]);

  const set = <K extends keyof EdgeConfig>(k: K, v: EdgeConfig[K]) => setCfg((c) => ({ ...c, [k]: v }));
  const dirty = JSON.stringify({ ...cfg, updatedAt: 0, updatedBy: 0 }) !== JSON.stringify({ ...saved, updatedAt: 0, updatedBy: 0 });

  const persist = async (next: EdgeConfig, ok: string) => {
    setBusy(true); setMsg("");
    try { await saveEdge(spaceId, next, userName); setCfg(next); setSaved(next); setMsg(ok); }
    catch (e) { setMsg(`No se pudo guardar: ${(e as Error).message}`); }
    finally { setBusy(false); }
  };
  const purge = async () => {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith("depof-edge-site:")).forEach((k) => localStorage.removeItem(k));
      navigator.serviceWorker?.getRegistrations?.().then((rs) => rs.forEach((r) => r.active?.postMessage("depof-cdn-purge"))).catch(() => {});
    } catch { /* */ }
    let extra = "";
    if (cf?.connected) {
      const r = await callCloudflare({ action: "purge", spaceId, userName, host: window.location.hostname }).catch((e: Error) => ({ error: e.message }) as CfStatus);
      extra = "purged" in r && r.purged ? " También se purgó en Cloudflare." : r.error ? ` Cloudflare: ${r.error}` : "reason" in r && r.reason ? ` ${r.reason}` : "";
    }
    await persist({ ...cfg, purgedAt: Date.now() }, "Caché purgada: los visitantes recibirán la versión nueva en su próxima visita." + extra);
  };
  const lookup = async () => {
    if (!dnsName.trim()) return;
    setDnsBusy(true); setDnsError(""); setDns(null);
    try { setDns(await dnsLookup(dnsName, dnsType)); }
    catch (e) { setDnsError((e as Error).message); }
    finally { setDnsBusy(false); }
  };

  const ro = !canEdit || loading || busy;
  const total = stats.hits + stats.misses;
  const publicUrl = domain && typeof window !== "undefined" ? `${window.location.origin}/p/${domain}` : null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CloudflareIcon className="h-5 w-10" />Depof Cloudflare y Redis</DialogTitle>
          <DialogDescription>Acelera y protege la web de este espacio. Los cambios se aplican en la vista previa, en la web publicada y en «Publicar con servidor».</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg border p-2"><p className="text-lg font-bold tabular-nums">{total ? Math.round((stats.hits / total) * 100) : 0}%</p><p className="text-[11px] text-muted-foreground">Aciertos de caché</p></div>
          <div className="rounded-lg border p-2"><p className="text-lg font-bold tabular-nums">{stats.hits}</p><p className="text-[11px] text-muted-foreground">Consultas ahorradas · {fmtBytes(stats.savedBytes)}</p></div>
          <div className="rounded-lg border p-2"><p className="text-lg font-bold tabular-nums">{stats.blocked}</p><p className="text-[11px] text-muted-foreground">Envíos bloqueados</p></div>
        </div>
        <p className="-mt-1 text-[11px] text-muted-foreground">Estadísticas de este navegador. <button type="button" className="underline" onClick={() => { resetEdgeStats(spaceId); setStats(readEdgeStats(spaceId)); }}>Reiniciar</button></p>

        <section className="space-y-2">
          <h3 className="flex items-center gap-2 text-sm font-bold"><Database className="size-4 text-red-500" />Redis · caché, sesiones y almacenamiento</h3>
          <p className="text-xs text-muted-foreground">Para reducir consultas repetidas.</p>
          <Row icon={<Zap className="size-4" />} title="Caché" desc="Guarda la web y las respuestas GET repetidas (por ejemplo, listas de productos). Se renueva sola y se invalida al guardar datos." checked={cfg.cache} onChange={(v) => set("cache", v)} disabled={ro}>
            <label className="flex items-center gap-2 text-xs"><Timer className="size-3.5" />Duración
              <select className={select} value={cfg.cacheTtl} onChange={(e) => set("cacheTtl", Number(e.target.value))} disabled={ro}>
                {[[15, "15 s"], [30, "30 s"], [60, "1 min"], [300, "5 min"], [900, "15 min"], [3600, "1 h"], [86400, "1 día"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></label>
          </Row>
          <Row icon={<KeyRound className="size-4" />} title="Sesiones" desc="Recuerda al visitante: contraseña de la web y cuenta de depof.auth sin volver a comprobarlas, y window.depof.session para tus datos." checked={cfg.sessions} onChange={(v) => set("sessions", v)} disabled={ro}>
            <label className="flex items-center gap-2 text-xs"><Timer className="size-3.5" />Caduca tras
              <select className={select} value={cfg.sessionTtl} onChange={(e) => set("sessionTtl", Number(e.target.value))} disabled={ro}>
                {[[15, "15 min"], [60, "1 h"], [240, "4 h"], [1440, "1 día"], [10080, "7 días"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select> sin actividad</label>
          </Row>
          <Row icon={<HardDrive className="size-4" />} title="Almacenamiento" desc="Clave-valor estilo Redis en la web: depof.kv.set, get, incr, expire, ttl, keys, hset, lpush… con caducidad." checked={cfg.storage} onChange={(v) => set("storage", v)} disabled={ro}>
            <pre className="overflow-x-auto rounded-md bg-muted p-2 text-[11px]">{`depof.kv.set("visitas", 0)
depof.kv.incr("visitas")          // 1
depof.kv.set("oferta", "50%", { ex: 3600 })
depof.kv.ttl("oferta")            // 3600`}</pre>
          </Row>
        </section>

        <section className="space-y-2">
          <h3 className="flex items-center gap-2 text-sm font-bold"><CloudflareIcon className="h-4 w-8" />Cloudflare · CDN, protección, DNS y distribución de recursos</h3>
          <div className={`rounded-lg border p-3 ${cf?.connected && !cf.error ? "border-[#F6821F]/50 bg-[#F6821F]/5" : ""}`}>
            <p className="flex items-center gap-2 text-sm font-semibold"><CloudflareIcon className="h-4 w-8" />Cuenta de Cloudflare
              <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold ${!cf ? "bg-muted text-muted-foreground" : cf.connected && !cf.error ? "bg-green-500/15 text-green-700 dark:text-green-400" : "bg-muted text-muted-foreground"}`}>
                {!cf ? "Comprobando…" : cf.connected && !cf.error ? "Conectada" : "Sin conectar"}</span></p>
            {cf?.connected && cf.zone ? (
              <div className="mt-2 space-y-2 text-xs">
                <p><b>{cf.zone.name}</b> · {cf.zone.status === "active" ? "activa" : cf.zone.status}{cf.zone.plan ? ` · ${cf.zone.plan}` : ""}{cf.zone.paused ? " · en pausa" : ""}</p>
                {cf.analytics && (
                  <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                    <div className="rounded-md border bg-background p-1.5"><p className="font-bold tabular-nums">{(cf.analytics.requests ?? 0).toLocaleString()}</p><p className="text-[10px] text-muted-foreground">Peticiones 24 h</p></div>
                    <div className="rounded-md border bg-background p-1.5"><p className="font-bold tabular-nums">{cf.analytics.requests ? Math.round(((cf.analytics.cachedRequests ?? 0) / cf.analytics.requests) * 100) : 0}%</p><p className="text-[10px] text-muted-foreground">Servido desde caché</p></div>
                    <div className="rounded-md border bg-background p-1.5"><p className="font-bold tabular-nums">{fmtBytes(cf.analytics.cachedBytes ?? 0)}</p><p className="text-[10px] text-muted-foreground">Datos ahorrados</p></div>
                    <div className="rounded-md border bg-background p-1.5"><p className="font-bold tabular-nums">{(cf.analytics.threats ?? 0).toLocaleString()}</p><p className="text-[10px] text-muted-foreground">Amenazas frenadas</p></div>
                  </div>
                )}
                {cf.settings && (
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(cf.settings).filter(([k]) => k in SETTING_LABELS).map(([k, v]) => (
                      <span key={k} className="rounded-md border bg-background px-1.5 py-0.5 text-[10px]">{SETTING_LABELS[k]}: <b>{String(v)}</b></span>
                    ))}
                  </div>
                )}
                <p className="text-[11px] text-muted-foreground">«Purgar caché» también limpia la caché de Cloudflare de esta web cuando su dominio pasa por esta zona.</p>
              </div>
            ) : cf ? (
              <p className="mt-1 text-xs text-muted-foreground">{cf.error ?? "Cloudflare todavía no está conectado en Depof."} Mientras tanto, CDN, protección, DNS y distribución funcionan igual desde Depof.</p>
            ) : null}
          </div>
          <Row icon={<Rocket className="size-4" />} title="CDN" desc="Imágenes, fuentes, CSS y JS se sirven al instante desde la caché del dispositivo y se actualizan en segundo plano." checked={cfg.cdn} onChange={(v) => set("cdn", v)} disabled={ro} />
          <Row icon={<ShieldCheck className="size-4" />} title="Protección" desc="Escudo de formularios (trampa para bots, envíos demasiado rápidos y límite de 5 por minuto) y aviso anti-estafa en la consola." checked={cfg.protection} onChange={(v) => set("protection", v)} disabled={ro}>
            <label className="flex items-center justify-between gap-2 rounded-md border bg-background p-2 text-xs">
              <span><b>Verificar navegador</b> — pantalla «Comprobando tu navegador» una vez por sesión en la web publicada.</span>
              <Switch checked={cfg.challenge} onCheckedChange={(v) => set("challenge", v)} disabled={ro} className="data-[state=checked]:bg-[#F6821F]" />
            </label>
          </Row>
          <Row icon={<Network className="size-4" />} title="DNS" desc="Prefetch DNS y preconexión a los dominios externos que usa tu web, para que carguen antes." checked={cfg.dnsPrefetch} onChange={(v) => set("dnsPrefetch", v)} disabled={ro} />
          <Row icon={<Gauge className="size-4" />} title="Distribución de recursos" desc="Carga diferida de imágenes e iframes fuera de pantalla, prioridad alta a lo visible y decodificación asíncrona." checked={cfg.distribution} onChange={(v) => set("distribution", v)} disabled={ro} />

          <div className="rounded-lg border p-3">
            <p className="flex items-center gap-2 text-sm font-semibold"><Globe className="size-4" />Consulta DNS</p>
            <p className="mb-2 text-xs text-muted-foreground">Busca los registros reales de un dominio con el DNS 1.1.1.1 de Cloudflare.{publicUrl && <> Tu web: <a href={publicUrl} target="_blank" rel="noopener" className="text-primary underline">{publicUrl}</a></>}</p>
            <div className="flex gap-2">
              <input value={dnsName} onChange={(e) => setDnsName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void lookup()} placeholder="midominio.com" className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm" />
              <select className={select} value={dnsType} onChange={(e) => setDnsType(e.target.value)}>{["A", "AAAA", "CNAME", "NS", "MX", "TXT"].map((t) => <option key={t}>{t}</option>)}</select>
              <Button size="sm" variant="outline" onClick={() => void lookup()} disabled={dnsBusy}><Search className="size-4" />{dnsBusy ? "…" : "Buscar"}</Button>
            </div>
            {dnsError && <p className="mt-2 text-xs text-destructive">{dnsError}</p>}
            {dns && (dns.answers.length ? (
              <table className="mt-2 w-full text-left text-xs"><thead className="text-muted-foreground"><tr><th className="py-1">Tipo</th><th>Valor</th><th className="text-right">TTL</th></tr></thead>
                <tbody>{dns.answers.map((a, i) => <tr key={i} className="border-t"><td className="py-1 font-mono">{DNS_TYPES[a.type] ?? a.type}</td><td className="break-all font-mono">{a.data}</td><td className="text-right tabular-nums">{a.TTL}s</td></tr>)}</tbody></table>
            ) : <p className="mt-2 text-xs text-muted-foreground">{dns.status === 3 ? "Ese dominio no existe." : "Sin registros de ese tipo."}</p>)}
          </div>
        </section>

        {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
        {!canEdit && <p className="text-xs text-muted-foreground">Solo el dueño y los colaboradores aprobados pueden cambiar estos ajustes.</p>}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <Button variant="outline" size="sm" onClick={() => void purge()} disabled={ro} title="Descarta todo lo guardado en caché y CDN"><Trash2 className="size-4" />Purgar caché</Button>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setCfg(saved)} disabled={!dirty || busy}><RefreshCw className="size-4" />Deshacer</Button>
            <Button size="sm" className="bg-[#F6821F] text-white hover:bg-[#e0731a]" onClick={() => void persist(cfg, "Guardado. Se aplica en la vista previa y en la web publicada.")} disabled={ro || !dirty}>{busy ? "Guardando…" : "Guardar"}</Button>
          </div>
        </div>
        {saved.updatedBy && <p className="text-[11px] text-muted-foreground">Último cambio por {saved.updatedBy}{saved.updatedAt ? ` · ${new Date(saved.updatedAt).toLocaleString()}` : ""}</p>}
      </DialogContent>
    </Dialog>
  );
}
