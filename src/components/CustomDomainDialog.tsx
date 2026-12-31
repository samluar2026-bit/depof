import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { publishSpaceToGithubPages, githubPagesDomain } from "@/lib/publish-github.functions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Globe2, Loader2, Check, Copy, ExternalLink, RefreshCw, ShieldCheck, Trash2, CircleAlert, CircleCheck, Clock } from "lucide-react";

type Saved = { domain: string; owner: string; repo: string };
type Status = { domain?: string | null; https?: boolean; certificate?: string | null; checked?: boolean; dnsOk?: boolean | null; dnsResolves?: boolean | null; httpsReady?: boolean | null; url?: string };

// Dominios de segundo nivel comunes: «miweb.com.pe» es la raíz, no un subdominio.
const SECOND_LEVEL = /\.(com|org|net|gob|edu|nom|mil|co|ac|gov|ltd|plc|me|biz|info|web)\.[a-z]{2}$/;
export function splitDomain(domain: string) {
  const labels = domain.split(".");
  const rootLen = SECOND_LEVEL.test(domain) ? 3 : 2;
  const isApex = labels.length <= rootLen;
  return { isApex, host: isApex ? "@" : labels.slice(0, labels.length - rootLen).join("."), root: labels.slice(-rootLen).join(".") };
}
const APEX_A = ["185.199.108.153", "185.199.109.153", "185.199.110.153", "185.199.111.153"];
const APEX_AAAA = ["2606:50c0:8000::153", "2606:50c0:8001::153", "2606:50c0:8002::153", "2606:50c0:8003::153"];
export function dnsRecords(domain: string, owner: string) {
  const { isApex, host } = splitDomain(domain);
  const target = `${owner.toLowerCase()}.github.io`;
  if (!isApex) return [{ type: "CNAME", name: host, value: target }];
  return [
    ...APEX_A.map((value) => ({ type: "A", name: "@", value })),
    ...APEX_AAAA.map((value) => ({ type: "AAAA", name: "@", value })),
    { type: "CNAME", name: "www", value: target },
  ];
}
const cleanDomain = (v: string) => v.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/\.$/, "");
const VALID = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/;
const storeKey = (spaceId: string) => `depof-custom-domain:${spaceId}`;

export function CustomDomainDialog({ spaceId, spaceName, userName, onClose }: { spaceId: string; spaceName: string; userName: string; onClose: () => void }) {
  const clean = spaceName.toLowerCase().trim().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 55) || "depof-site";
  const repoName = `depof-${clean}-${spaceId.slice(0, 8)}`;
  const [saved, setSaved] = useState<Saved | null>(() => { try { return JSON.parse(localStorage.getItem(storeKey(spaceId)) || "null"); } catch { return null; } });
  const [input, setInput] = useState(saved?.domain ?? "");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState<Status | null>(null);
  const [copied, setCopied] = useState("");
  const publish = useServerFn(publishSpaceToGithubPages);
  const domainFn = useServerFn(githubPagesDomain);
  const domain = cleanDomain(input);
  const valid = VALID.test(domain);

  const snapshot = async (withFiles: boolean) => {
    const [space, members, files] = await Promise.all([
      supabase.from("spaces").select("id,name,owner_name").eq("id", spaceId).single(),
      supabase.from("members").select("user_name,status").eq("space_id", spaceId),
      withFiles ? fetchAllRows((from, to) => supabase.from("files").select("path,is_folder,content").eq("space_id", spaceId).order("path").range(from, to)) : Promise.resolve({ data: [], error: null }),
    ]);
    if (space.error || !space.data || members.error || files.error) throw new Error("No se pudieron leer los datos del espacio.");
    return { space: space.data, members: members.data ?? [], files: files.data ?? [] };
  };

  const check = async (s: Saved | null = saved) => {
    if (!s) return;
    setBusy("check"); setError("");
    try {
      const { space, members } = await snapshot(false);
      const r = await domainFn({ data: { spaceId, userName, owner: s.owner, repo: s.repo, action: "domain_status", snapshot: { space, members } } });
      if ("error" in r && r.error) throw new Error(r.error);
      setStatus(r as Status);
      // HTTPS gratis: en cuanto GitHub emite el certificado se activa solo.
      if ((r as Status).domain && !(r as Status).https && ((r as Status).certificate === "approved" || (r as Status).httpsReady)) {
        const h = await domainFn({ data: { spaceId, userName, owner: s.owner, repo: s.repo, action: "domain_https", snapshot: { space, members } } });
        if (!("error" in h && h.error)) setStatus({ ...(r as Status), https: true, url: `https://${(r as Status).domain}/` });
      }
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo comprobar el dominio."); }
    finally { setBusy(""); }
  };
  useEffect(() => { if (saved) void check(saved); }, []);

  const connect = async () => {
    if (!valid) return;
    setBusy("connect"); setError("");
    try {
      const snap = await snapshot(true);
      const pub = await publish({ data: { spaceId, userName, repoName, snapshot: snap } });
      if ("error" in pub) throw new Error(pub.error);
      const r = await domainFn({ data: { spaceId, userName, owner: pub.owner, repo: pub.repository, action: "domain", domain, snapshot: { space: snap.space, members: snap.members } } });
      if ("error" in r && r.error) throw new Error(r.error);
      const next = { domain, owner: pub.owner, repo: pub.repository };
      localStorage.setItem(storeKey(spaceId), JSON.stringify(next));
      setSaved(next); setStatus({ domain, checked: false });
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo conectar el dominio."); }
    finally { setBusy(""); }
  };

  const remove = async () => {
    if (!saved || !window.confirm(`¿Quitar ${saved.domain} de esta web?`)) return;
    setBusy("remove"); setError("");
    try {
      const { space, members } = await snapshot(false);
      const r = await domainFn({ data: { spaceId, userName, owner: saved.owner, repo: saved.repo, action: "domain", domain: null, snapshot: { space, members } } });
      if ("error" in r && r.error) throw new Error(r.error);
      localStorage.removeItem(storeKey(spaceId)); setSaved(null); setStatus(null);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo quitar el dominio."); }
    finally { setBusy(""); }
  };

  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); } catch { /* */ } setCopied(text); setTimeout(() => setCopied((c) => c === text ? "" : c), 1500); };
  const records = saved ? dnsRecords(saved.domain, saved.owner) : [];
  const parts = saved ? splitDomain(saved.domain) : null;
  const step = (ok: boolean | null | undefined, label: string, wait: string) => (
    <li className="flex items-center gap-2 text-sm">
      {ok ? <CircleCheck className="size-4 text-emerald-600" /> : ok === false ? <CircleAlert className="size-4 text-amber-500" /> : <Clock className="size-4 text-muted-foreground" />}
      <span className={ok ? "" : "text-muted-foreground"}>{ok ? label : wait}</span>
    </li>
  );

  return <Dialog open onOpenChange={(open) => { if (!open && busy !== "connect") onClose(); }}>
    <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><Globe2 className="size-5 text-primary" />Dominio personalizado <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">GRATIS</span></DialogTitle>
        <DialogDescription>Conecta tu propio dominio (ej. miweb.com) a esta web. Depof la publica gratis y te da los registros DNS para poner donde compraste el dominio. HTTPS incluido.</DialogDescription>
      </DialogHeader>

      {!saved && <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void connect(); }}>
        <label className="block text-sm">Tu dominio
          <input autoFocus value={input} onChange={(e) => setInput(e.target.value)} placeholder="miweb.com o www.miweb.com" className="mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" disabled={!!busy} />
        </label>
        {input && !valid && <p className="text-xs text-destructive">Escribe un dominio válido, sin «https://». Ejemplo: miweb.com</p>}
        <p className="text-xs text-muted-foreground">El dominio lo compras tú (GoDaddy, Namecheap, Cloudflare, Punto.pe…). Depof no cobra nada por conectarlo. Funciona con webs estáticas (HTML, CSS, JS).</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={!valid || !!busy}>{busy === "connect" ? <><Loader2 className="size-4 animate-spin" />Publicando y conectando…</> : <><Globe2 className="size-4" />Conectar dominio</>}</Button>
      </form>}

      {saved && <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 p-3">
          <div className="min-w-0"><p className="text-xs text-muted-foreground">Tu dominio</p><p className="truncate font-mono font-semibold">{saved.domain}</p></div>
          {status?.https && <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-700"><ShieldCheck className="size-3.5" />HTTPS</span>}
        </div>

        <div>
          <h3 className="mb-1 text-sm font-semibold">1. Pon estos registros en tu DNS</h3>
          <p className="mb-2 text-xs text-muted-foreground">Entra al panel donde compraste <b>{parts?.root}</b> → DNS, borra otros registros {parts?.isApex ? "A/AAAA de «@»" : `de «${parts?.host}»`} y agrega:</p>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/60"><tr><th className="px-2 py-1.5">Tipo</th><th className="px-2 py-1.5">Nombre</th><th className="px-2 py-1.5">Valor</th><th className="w-8" /></tr></thead>
              <tbody>{records.map((r) => <tr key={r.type + r.value + r.name} className="border-t">
                <td className="px-2 py-1.5 font-mono font-semibold">{r.type}</td>
                <td className="px-2 py-1.5 font-mono">{r.name}</td>
                <td className="break-all px-2 py-1.5 font-mono">{r.value}</td>
                <td className="px-1"><Button type="button" size="icon" variant="ghost" className="size-7" aria-label={`Copiar ${r.value}`} onClick={() => void copy(r.value)}>{copied === r.value ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}</Button></td>
              </tr>)}</tbody>
            </table>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">Si usas Cloudflare, deja la nube en gris (solo DNS). Los cambios de DNS tardan de minutos a 24 h.</p>
        </div>

        <div>
          <h3 className="mb-1 text-sm font-semibold">2. Estado</h3>
          <ul className="space-y-1">
            {step(true, "Web publicada y dominio guardado", "")}
            {step(status?.checked ? status.dnsOk : null, "DNS apuntando a tu web", status?.checked ? "El DNS todavía no apunta aquí" : "Esperando revisar el DNS…")}
            {step(status?.https ? true : status?.certificate === "errored" ? false : null, "HTTPS activo", status?.certificate === "errored" ? "El certificado falló: revisa el DNS y vuelve a comprobar" : status?.dnsOk ? "Generando el certificado HTTPS gratis (hasta 1 h)…" : "HTTPS se activa solo cuando el DNS está listo")}
          </ul>
        </div>

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button className="flex-1" onClick={() => void check()} disabled={!!busy}>{busy === "check" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}Comprobar DNS</Button>
          <Button variant="secondary" className="flex-1" onClick={() => window.open(status?.url || `http://${saved.domain}/`, "_blank", "noopener")}><ExternalLink className="size-4" />Abrir</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="flex-1" onClick={() => { setInput(saved.domain); void connect(); }} disabled={!!busy}>{busy === "connect" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}Actualizar web</Button>
          <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => void remove()} disabled={!!busy}>{busy === "remove" ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}Quitar</Button>
        </div>
      </div>}
    </DialogContent>
  </Dialog>;
}
