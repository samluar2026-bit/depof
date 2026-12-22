import { useCallback, useEffect, useState } from "react";
import { Check, Copy, ImagePlus, List, LoaderCircle, LockOpen, ScrollText, Send, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { licensesApi, resizeLogo, type PublicLicense } from "@/lib/licenses";

type Props = { open: boolean; userName: string; onClose: () => void };

function LicenseLogo({ license }: { license: PublicLicense }) {
  if (license.logo) return <img src={license.logo} alt={`Logo de ${license.name}`} className="size-11 shrink-0 rounded-lg border object-cover" />;
  return <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border bg-muted text-primary"><ScrollText className="size-5" /></div>;
}

function LicenseCard({ license, userName, onChanged }: { license: PublicLicense; userName: string; onChanged: () => void }) {
  const [content, setContent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const canSee = license.access === "owner" || license.access === "accepted";

  const reveal = async () => {
    setBusy(true); setError("");
    try { setContent((await licensesApi<{ content: string }>("reveal", { user_name: userName, license_id: license.id })).content); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo abrir la licencia."); }
    finally { setBusy(false); }
  };
  const ask = async () => {
    setBusy(true); setError("");
    try { await licensesApi("request", { user_name: userName, license_id: license.id }); onChanged(); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo enviar el permiso."); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    if (content === null) return;
    try { await navigator.clipboard.writeText(content); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { setError("No se pudo copiar. Selecciona el texto y cópialo."); }
  };

  return (
    <li className="rounded-xl border bg-card p-4">
      <div className="flex items-center gap-3">
        <LicenseLogo license={license} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{license.name}</p>
          <p className="truncate text-xs text-muted-foreground">de {license.owner_name}{license.access === "owner" ? " (tú)" : ""}</p>
        </div>
      </div>
      {content !== null ? (
        <pre className="mt-3 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/50 p-3 font-mono text-xs">{content}</pre>
      ) : (
        <p className="mt-3 select-none overflow-hidden rounded-lg border bg-muted/50 p-3 font-mono text-sm tracking-widest text-muted-foreground" aria-label="Contenido oculto">
          {"•".repeat(Math.min(Math.max(license.length, 8), 48))}
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {canSee ? (
          content === null ? (
            <Button size="sm" onClick={() => void reveal()} disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" /> : <LockOpen />}Ver completo
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => void copy()}>
              {copied ? <Check /> : <Copy />}{copied ? "Copiado" : "Copiar"}
            </Button>
          )
        ) : license.access === "pending" ? (
          <span className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs text-muted-foreground"><LoaderCircle className="size-3.5 animate-spin" />Permiso enviado, esperando respuesta</span>
        ) : (
          <>
            <Button size="sm" onClick={() => void ask()} disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" /> : <LockOpen />}Enviar permiso
            </Button>
            {license.access === "rejected" && <span className="text-xs text-destructive">Tu permiso fue rechazado.</span>}
          </>
        )}
      </div>
    </li>
  );
}

export function LicensesDialog({ open, userName, onClose }: Props) {
  const [tab, setTab] = useState("publicar");
  const [licenses, setLicenses] = useState<PublicLicense[] | null>(null);
  const [listError, setListError] = useState("");
  const [name, setName] = useState("");
  const [content, setContent] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    try { setLicenses((await licensesApi<{ licenses: PublicLicense[] }>("list", { user_name: userName })).licenses); setListError(""); }
    catch (e) { setListError(e instanceof Error ? e.message : "No se pudieron cargar las licencias."); }
  }, [userName]);

  useEffect(() => {
    if (!open) return;
    void load();
    const timer = window.setInterval(() => void load(), 10_000);
    return () => window.clearInterval(timer);
  }, [open, load]);

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    setFormError("");
    try { setLogo(await resizeLogo(file)); } catch (e) { setFormError(e instanceof Error ? e.message : "No se pudo usar esa imagen."); }
  };

  const publish = async () => {
    if (!name.trim() || !content.trim() || publishing) return;
    setPublishing(true); setFormError("");
    try {
      await licensesApi("publish", { user_name: userName, name: name.trim(), content, logo });
      setPublished(true);
      setName(""); setContent(""); setLogo(null);
      await load();
      window.setTimeout(() => { setPublished(false); setTab("publicadas"); }, 1200);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "No se pudo publicar la licencia.");
    } finally { setPublishing(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ScrollText className="size-5 text-primary" />Licencias</DialogTitle>
          <DialogDescription>Publica licencias para todos. Su contenido se ve oculto hasta que el dueño te dé permiso.</DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="publicar"><Send className="size-4" />Publicar una licencia</TabsTrigger>
            <TabsTrigger value="publicadas"><List className="size-4" />Licencias publicadas</TabsTrigger>
          </TabsList>

          <TabsContent value="publicar" className="mt-4 space-y-3">
            <div className="flex items-center gap-3">
              <label className="flex size-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed bg-muted/50 text-muted-foreground hover:border-primary" title="Subir logo">
                {logo ? <img src={logo} alt="Logo de la licencia" className="size-full object-cover" /> : <ImagePlus className="size-5" />}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => { void pickLogo(e.target.files?.[0]); e.target.value = ""; }} aria-label="Logo de la licencia" />
              </label>
              <div className="min-w-0 flex-1 space-y-1">
                <label htmlFor="license-name" className="text-sm font-medium">Nombre de la licencia</label>
                <Input id="license-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Ejemplo: Licencia A" />
              </div>
            </div>
            {logo && <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setLogo(null)}>Quitar logo</button>}
            <div className="space-y-1">
              <label htmlFor="license-content" className="text-sm font-medium">Contenido</label>
              <Textarea id="license-content" value={content} maxLength={20000} onChange={(e) => setContent(e.target.value)} rows={7} placeholder="Ejemplo: un proxy de Groq gratis con permiso" className="font-mono text-sm" />
            </div>
            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <Button className="w-full" onClick={() => void publish()} disabled={publishing || published || !name.trim() || !content.trim()}>
              {publishing ? <LoaderCircle className="animate-spin" /> : published ? <Check /> : <Send />}
              {publishing ? "Publicando…" : published ? "Publicada" : "Publicar para todos"}
            </Button>
          </TabsContent>

          <TabsContent value="publicadas" className="mt-4">
            {listError && <p role="alert" className="mb-3 text-sm text-destructive">{listError}</p>}
            {licenses === null && !listError ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Cargando licencias…</div>
            ) : licenses && licenses.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                <X className="mx-auto mb-2 size-5" />Aún no hay licencias publicadas.
              </div>
            ) : (
              <ul className="space-y-3">
                {licenses?.map((license) => <LicenseCard key={license.id} license={license} userName={userName} onChanged={() => void load()} />)}
              </ul>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
