import { useEffect, useRef, useState } from "react";
import { Check, Globe, ImagePlus, Loader2, Lock, Send, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { DepofBrowserIcon } from "@/components/browser/DepofBrowserIcon";
import {
  alternateDomain, BROWSER_DESCRIPTION_MAX, BROWSER_TITLE_MAX, domainTaken, getBrowserSiteForSpace,
  normalizeBrowserDomain, prepareBrowserLogo, publishBrowserSite, removeBrowserSite, type BrowserSite,
} from "@/lib/depofBrowser";

/** Publicar el espacio en Depof Browser: dominio .depof / .depof.app, logo, título y descripción SEO, privado o público. */
export function PublishBrowserDialog({ spaceId, spaceName, userName, onClose, onOpenBrowser }: { spaceId: string; spaceName: string; userName: string; onClose: () => void; onOpenBrowser?: (domain: string) => void }) {
  const [existing, setExisting] = useState<BrowserSite | null | undefined>(undefined);
  const [domainInput, setDomainInput] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [isPrivate, setIsPrivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<BrowserSite | null>(null);
  const [error, setError] = useState("");
  const [preparing, setPreparing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    void getBrowserSiteForSpace(spaceId).then((site) => {
      if (!alive) return;
      setExisting(site);
      if (site) { setDomainInput(site.domain); setTitle(site.title); setDescription(site.description); setLogo(site.logo); setIsPrivate(site.is_private); }
      else { setDomainInput(""); setTitle(spaceName.slice(0, BROWSER_TITLE_MAX)); }
    }).catch(() => { if (alive) setExisting(null); });
    return () => { alive = false; };
  }, [spaceId, spaceName]);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose, busy]);

  const typedSuffix = /\.depof(\.app)?$/i.test(domainInput.trim());
  const preview = normalizeBrowserDomain(domainInput || spaceName);

  const pickLogo = async (files: FileList | null) => {
    const f = files?.[0]; if (!f) return;
    setPreparing(true); setError("");
    try { setLogo(await prepareBrowserLogo(f)); } catch (e) { setError(e instanceof Error ? e.message : "No se pudo usar la imagen."); }
    finally { setPreparing(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const publish = async () => {
    setError("");
    let domain = normalizeBrowserDomain(domainInput || spaceName);
    if (!domain) { setError("El dominio solo puede tener letras, números y guiones (por ejemplo: hola, hola.depof o hola.depof.app)."); return; }
    if (!title.trim()) { setError("Ponle un título SEO a tu web."); return; }
    setBusy(true);
    try {
      if (await domainTaken(domain, spaceId)) {
        // Solo el nombre: si «nombre.depof.app» está ocupado, a veces queda en «nombre.depof».
        const alt = !typedSuffix ? alternateDomain(domain) : null;
        if (alt && !(await domainTaken(alt, spaceId))) domain = alt;
        else throw new Error(`«${domain}» ya lo tiene otra web. Prueba con otro nombre.`);
      }
      const site = await publishBrowserSite({ spaceId, domain, title, description, logo, isPrivate, publisherName: userName });
      setExisting(site); setDomainInput(site.domain); setDone(site);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo publicar."); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    if (!existing || !confirm(`¿Quitar «${existing.domain}» de Depof Browser? La web dejará de salir en las búsquedas.`)) return;
    setBusy(true); setError("");
    try { await removeBrowserSite(existing.id); setExisting(null); setDone(null); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo quitar."); }
    finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3" role="dialog" aria-modal="true" aria-label="Publicar a Depof Browser">
      <div className="depof-browser-pop relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-lg border bg-background shadow-lg">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <DepofBrowserIcon className="size-5 text-primary" />
          <h2 className="font-semibold">Publicar a Depof Browser</h2>
          <button type="button" disabled={busy} onClick={onClose} className="ml-auto rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
        </div>
        {existing === undefined ? <div className="grid place-items-center p-10 text-muted-foreground"><Loader2 className="size-5 animate-spin" /></div> : (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <label className="block text-sm font-medium">Dominio
            <div className="mt-1 flex items-center gap-2 rounded-md border bg-background px-3 py-2 focus-within:ring-2 focus-within:ring-ring">
              <Globe className="size-4 shrink-0 text-muted-foreground" />
              <input value={domainInput} onChange={(e) => setDomainInput(e.target.value)} placeholder="hola.depof" autoComplete="off" spellCheck={false} className="min-w-0 flex-1 bg-transparent font-mono text-sm outline-none" />
            </div>
            <span className="mt-1 block text-xs font-normal text-muted-foreground">
              {preview ? <>Tu web será <b className="font-mono text-foreground">{preview}</b>{!typedSuffix && " (si solo pones el nombre, Depof le pone .depof.app, o .depof si ya está ocupado)"}</> : "Solo letras, números y guiones. Puedes terminar en .depof o .depof.app."}
            </span>
          </label>

          <div className="flex items-center gap-3">
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void pickLogo(e.target.files)} />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={preparing} className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed text-muted-foreground hover:border-primary hover:text-primary" aria-label="Poner logo">
              {preparing ? <Loader2 className="size-5 animate-spin" /> : logo ? <img src={logo} alt="Logo" className="size-full object-cover" /> : <ImagePlus className="size-5" />}
            </button>
            <div className="min-w-0 text-sm"><p className="font-medium">Logo</p><p className="text-xs text-muted-foreground">Sale en los resultados y arriba de tu web. Se recorta cuadrado.</p>{logo && <button type="button" className="mt-1 text-xs text-destructive underline" onClick={() => setLogo(null)}>Quitar logo</button>}</div>
          </div>

          <label className="block text-sm font-medium">Título SEO
            <input value={title} maxLength={BROWSER_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="Ej: Hola — la mejor pastelería" className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" />
            <span className="mt-0.5 block text-right text-xs text-muted-foreground">{title.length}/{BROWSER_TITLE_MAX}</span>
          </label>
          <label className="block text-sm font-medium">Descripción SEO
            <textarea value={description} maxLength={BROWSER_DESCRIPTION_MAX} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Cuenta en pocas palabras de qué trata tu web" className="mt-1 w-full resize-none rounded-md border bg-background px-3 py-2 text-sm" />
            <span className="mt-0.5 block text-right text-xs text-muted-foreground">{description.length}/{BROWSER_DESCRIPTION_MAX}</span>
          </label>

          <div className="flex items-center gap-3 rounded-md border p-3">
            <Lock className="size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1 text-sm"><p className="font-medium">Privado</p><p className="text-xs text-muted-foreground">{isPrivate ? "Solo tú la ves en Depof Browser." : "Pública: cualquiera la encuentra en Depof Browser."}</p></div>
            <Switch checked={isPrivate} onCheckedChange={setIsPrivate} aria-label="Privado" />
          </div>

          {/* Así se verá en los resultados */}
          <div className="rounded-md border bg-muted/30 p-3">
            <p className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground">Así saldrá en Depof Browser</p>
            <div className="flex items-center gap-2">
              <span className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-full border bg-background">{logo ? <img src={logo} alt="" className="size-full object-cover" /> : <Globe className="size-3.5 text-muted-foreground" />}</span>
              <div className="min-w-0 leading-tight"><p className="truncate text-xs">{title || "Tu web"}</p><p className="truncate font-mono text-[11px] text-muted-foreground">https://{preview ?? "tu-web.depof.app"}</p></div>
            </div>
            <p className="mt-1 truncate text-base text-[#1a0dab] dark:text-[#8ab4f8]">{title || "Título de tu web"}</p>
            <p className="line-clamp-2 text-xs text-muted-foreground">{description || "Aquí sale la descripción SEO de tu web."}</p>
          </div>

          {done && <p role="status" className="flex items-center gap-2 rounded-md bg-emerald-500/10 p-2 text-sm text-emerald-700 dark:text-emerald-400"><Check className="size-4" /> ¡Publicada en Depof Browser como <b className="font-mono">{done.domain}</b>!{onOpenBrowser && <button type="button" className="ml-auto underline" onClick={() => onOpenBrowser(done.domain)}>Verla</button>}</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>)}
        <div className="flex gap-2 border-t p-3">
          {existing && <Button type="button" variant="outline" disabled={busy} onClick={() => void remove()} aria-label="Quitar de Depof Browser"><Trash2 className="size-4" /></Button>}
          <Button className="flex-1" disabled={busy || preparing || existing === undefined || !title.trim()} onClick={() => void publish()}>
            {busy ? <><Loader2 className="animate-spin" /> Publicando…</> : <><Send /> {existing ? "Actualizar" : "Publicar"}</>}
          </Button>
        </div>
      </div>
    </div>
  );
}
