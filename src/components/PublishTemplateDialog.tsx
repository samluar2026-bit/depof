import { useEffect, useMemo, useState } from "react";
import { LoaderCircle, Rocket, X } from "lucide-react";
import { TemplatesIcon } from "@/components/TemplatesDialog";
import { supabase } from "@/lib/depof-client";

type PublishSpace = { id: string; name: string; owner_name: string; domain?: string | null };
type PublishedTemplate = { id: string; name: string; description: string; owner_name: string; preview_url: string; created_at: string };

function publicUrl(domain?: string | null) {
  const value = (domain ?? "").trim();
  if (!value) return "";
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

export function PublishTemplateDialog({ open, onClose, spaces, userName }: {
  open: boolean; onClose: () => void; spaces: PublishSpace[]; userName: string;
}) {
  const owned = useMemo(() => spaces.filter((s) => s.owner_name.normalize("NFC").trim().toLocaleLowerCase() === userName.normalize("NFC").trim().toLocaleLowerCase()), [spaces, userName]);
  const [spaceId, setSpaceId] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [published, setPublished] = useState<PublishedTemplate[]>([]);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState(false);
  const close = () => { if (busy || closing) return; setClosing(true); window.setTimeout(() => { setClosing(false); onClose(); }, 180); };
  const selected = owned.find((s) => s.id === spaceId) ?? null;
  const previewUrl = publicUrl(selected?.domain);

  useEffect(() => {
    if (!open) return;
    setClosing(false);
    setSpaceId(owned.find((s) => !!s.domain)?.id ?? owned[0]?.id ?? "");
    setTemplateName("");
    setDescription("");
    setError("");
    setLoading(true);
    void (supabase as any).from("depof_templates").select("id, name, description, owner_name, preview_url, created_at").order("created_at", { ascending: false }).limit(100)
      .then(({ data, error: loadError }) => {
        if (loadError) setError("No se pudieron cargar las plantillas: " + loadError.message);
        else setPublished((data ?? []) as PublishedTemplate[]);
      }).finally(() => setLoading(false));
  }, [open, owned]);

  const publish = async () => {
    if (!selected || !previewUrl || !templateName.trim() || !description.trim() || busy) return;
    if (!window.confirm(`¿Publicar «${templateName.trim()}» en Plantillas usando la web publicada de «${selected.name}» como vista previa? Será visible para todos.`)) return;
    setBusy(true); setError("");
    try {
      const { data, error: insertError } = await (supabase as any).from("depof_templates").insert({
        name: templateName.trim(), description: description.trim(), space_id: selected.id,
        owner_name: userName.trim(), preview_url: previewUrl,
      }).select("id, name, description, owner_name, preview_url, created_at").single();
      if (insertError) throw insertError;
      setPublished((current) => [data as PublishedTemplate, ...current]);
      setTemplateName(""); setDescription("");
    } catch (e) {
      setError("No se pudo publicar la plantilla: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); }
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-3" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="depof-publish-template-title" className={`w-full max-w-4xl overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-2xl ${closing ? "animate-out fade-out zoom-out-95 slide-out-to-bottom-3 duration-150" : "animate-in fade-in zoom-in-95 slide-in-from-bottom-3 duration-200"}`}>
        <header className="flex items-center justify-between gap-3 border-b p-4">
          <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><TemplatesIcon className="size-5 text-primary depof-tpl-icon-lg" /></span><div><h2 id="depof-publish-template-title" className="font-bold">Publicar una plantilla</h2><p className="text-xs text-muted-foreground">Comparte la web de tu espacio en Plantillas.</p></div></div>
          <button type="button" onClick={close} disabled={busy || closing} aria-label="Cerrar" className="rounded-md p-2 hover:bg-muted disabled:opacity-50"><X className="size-5" /></button>
        </header>
        <div className="grid max-h-[78vh] gap-4 overflow-y-auto p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="space-y-3">
            <label className="block text-sm font-medium">Nombre de la plantilla<input value={templateName} onChange={(e) => setTemplateName(e.target.value)} maxLength={80} placeholder="Ej. Mi tienda moderna" className="mt-1 w-full rounded-lg border bg-background px-3 py-2" /></label>
            <label className="block text-sm font-medium">Descripción<textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={4} placeholder="Describe qué incluye y para qué sirve..." className="mt-1 w-full resize-y rounded-lg border bg-background px-3 py-2" /></label>
            <label className="block text-sm font-medium">Espacio que se publicará<select value={spaceId} onChange={(e) => setSpaceId(e.target.value)} className="mt-1 w-full rounded-lg border bg-background px-3 py-2"><option value="">Selecciona un espacio</option>{owned.map((s) => <option key={s.id} value={s.id}>{s.name}{s.domain ? " · Publicado" : " · Sin publicar"}</option>)}</select></label>
            {!previewUrl && selected && <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">Este espacio todavía no tiene una web publicada. Publícalo primero para generar su vista previa.</p>}
            <button type="button" disabled={busy || !selected || !previewUrl || !templateName.trim() || !description.trim()} onClick={() => void publish()} className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? <><LoaderCircle className="size-4 animate-spin" />Publicando plantilla...</> : <><Rocket className="size-4" />Publicar plantilla</>}
            </button>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <div className="min-h-64 overflow-hidden rounded-xl border bg-muted/30">
            <div className="border-b px-3 py-2 text-xs font-semibold text-muted-foreground">Vista previa de la web</div>
            {previewUrl ? <iframe key={previewUrl} title={`Vista previa de ${selected?.name ?? "espacio"}`} src={previewUrl} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" className="h-[360px] w-full bg-white" /> : <div className="grid h-[360px] place-items-center p-6 text-center text-sm text-muted-foreground">Selecciona un espacio que tenga una web publicada para ver su vista previa.</div>}
          </div>
          <div className="md:col-span-2">
            <h3 className="mb-2 font-semibold">Plantillas publicadas</h3>
            {loading ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Cargando plantillas...</p> : published.length ? <div className="grid gap-2 sm:grid-cols-2">{published.map((item) => <a key={item.id} href={item.preview_url} target="_blank" rel="noopener noreferrer" className="rounded-lg border p-3 transition hover:border-primary"><p className="font-semibold">{item.name}</p><p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.description}</p><p className="mt-2 text-xs text-muted-foreground">Por {item.owner_name} · Abrir vista previa ↗</p></a>)}</div> : <p className="text-sm text-muted-foreground">Todavía no hay plantillas publicadas.</p>}
          </div>
        </div>
      </section>
    </div>
  );
}
