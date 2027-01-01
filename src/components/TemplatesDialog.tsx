import { useMemo, useState } from "react";
import { ArrowLeft, Check, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DEPOF_TEMPLATES, TEMPLATE_GROUPS, buildTemplate, inlineTemplate, templateThumb, type DepofTemplate, type TemplateFiles } from "@/lib/depofTemplates";

/** Icono propio de Plantillas: cuatro fichas que aparecen una a una y una chispa que gira. */
export function TemplatesIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`depof-tpl-icon ${className}`} aria-hidden="true">
      <rect className="depof-tpl-tile t1" x="3" y="3" width="8" height="10" rx="2" fill="currentColor" />
      <rect className="depof-tpl-tile t2" x="13" y="3" width="8" height="6" rx="2" fill="currentColor" opacity=".75" />
      <rect className="depof-tpl-tile t3" x="13" y="11" width="8" height="10" rx="2" fill="currentColor" opacity=".55" />
      <rect className="depof-tpl-tile t4" x="3" y="15" width="8" height="6" rx="2" fill="currentColor" opacity=".9" />
      <path className="depof-tpl-spark" d="M20 1.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill="#facc15" />
    </svg>
  );
}

export function TemplatesButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" className="depof-tpl-btn group shrink-0" onClick={onClick} title={`Plantillas: ${DEPOF_TEMPLATES.length} plantillas de webs y juegos listas para usar`} aria-label="Plantillas">
      <TemplatesIcon className="size-4 text-primary" /><span className="hidden sm:inline">Plantillas</span><span className="depof-tpl-count inline-flex min-w-6 h-6 items-center justify-center rounded-full border border-emerald-500/35 bg-emerald-500/15 px-1.5 text-[11px] font-bold tabular-nums text-emerald-600 dark:text-emerald-300" aria-label={`${DEPOF_TEMPLATES.length} plantillas`}>{DEPOF_TEMPLATES.length}</span>
    </Button>
  );
}

function Thumb({ t }: { t: DepofTemplate }) {
  const s = t.style;
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-md" style={{ background: s.bg, color: s.text, fontFamily: s.font }} aria-hidden="true">
      <div className="flex items-center justify-between px-2 py-1 text-[9px] font-bold" style={{ borderBottom: `1px solid ${s.muted}33` }}><span>{t.emoji} {t.kind.brand}</span><span style={{ color: s.muted }}>☰</span></div>
      <div className="grid grid-cols-[1.2fr_1fr] gap-1.5 p-2">
        <div><div className="mb-1 h-1.5 w-8 rounded-full" style={{ background: s.primary + "40" }} /><div className="text-[10px] font-extrabold leading-tight" style={{ fontFamily: s.heading }}>{t.kind.tagline}</div><div className="mt-1.5 h-3 w-12" style={{ background: s.primary, borderRadius: s.radius }} /></div>
        <img src={templateThumb(t.kind.id)} alt="" loading="lazy" className="h-full w-full object-cover" style={{ borderRadius: s.radius }} />
      </div>
      <div className="grid grid-cols-3 gap-1 px-2">{[0, 1, 2].map((n) => <div key={n} className="h-5" style={{ background: s.surface, borderRadius: s.radius, border: `1px solid ${s.muted}22` }} />)}</div>
    </div>
  );
}

export function TemplatesDialog({ open, onClose, onApply, canEdit }: { open: boolean; onClose: () => void; onApply: (files: TemplateFiles, template: DepofTemplate) => Promise<void> | void; canEdit: boolean }) {
  const [group, setGroup] = useState("Todas");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<DepofTemplate | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DEPOF_TEMPLATES.filter((t) => (group === "Todas" || t.group === group) && (!q || `${t.name} ${t.group} ${t.kind.brand}`.toLowerCase().includes(q)));
  }, [group, query]);
  const files = useMemo(() => selected ? buildTemplate(selected) : null, [selected]);
  const apply = async () => {
    if (!selected || !files) return;
    if (!confirm(`Se pondrán index.html, style.css y script.js de «${selected.name}» en tu espacio (reemplaza los que tengas con ese nombre). ¿Continuar?`)) return;
    setBusy(true); setMsg("");
    try { await onApply(files, selected); setMsg("¡Listo! Pulsa «Publish Changes» para guardarla."); setTimeout(() => { setSelected(null); onClose(); }, 900); }
    catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setSelected(null); onClose(); } }}>
      <DialogContent className="depof-templates-dialog flex max-h-[90vh] max-w-5xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><TemplatesIcon className="size-6 text-primary depof-tpl-icon-lg" />Plantillas</DialogTitle>
          <DialogDescription>{DEPOF_TEMPLATES.length} plantillas profesionales y funcionales: tiendas, restaurantes, portafolios, reservas, eventos y juegos listos para jugar.</DialogDescription>
        </DialogHeader>
        {selected && files ? (
          <div className="depof-tpl-detail flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setSelected(null)}><ArrowLeft className="size-4" />Volver</Button>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{selected.emoji} {selected.name}</span>
              <Button size="sm" disabled={busy || !canEdit} onClick={() => void apply()}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Usar plantilla</Button>
            </div>
            {!canEdit && <p className="text-xs text-destructive">No tienes permiso para editar este espacio.</p>}
            {msg && <p className="text-sm font-medium text-primary">{msg}</p>}
            <iframe title={`Vista previa de ${selected.name}`} srcDoc={inlineTemplate(files)} sandbox="allow-scripts allow-forms allow-popups allow-modals" className="min-h-[55vh] w-full flex-1 rounded-lg border bg-white" />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="relative flex-1"><Search className="absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar plantilla…" className="w-full rounded-md border bg-background py-2 pl-8 pr-2 text-sm" /></label>
            </div>
            <div className="flex shrink-0 gap-1.5 overflow-x-auto pb-1">
              {TEMPLATE_GROUPS.map((g) => <Button key={g} size="sm" variant={g === group ? "default" : "outline"} className="shrink-0 rounded-full" onClick={() => setGroup(g)}>{g}</Button>)}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="grid grid-cols-2 gap-3 pb-2 sm:grid-cols-3 lg:grid-cols-4">
                {list.map((t, i) => (
                  <button key={t.id} type="button" onClick={() => setSelected(t)} className="depof-card-in group rounded-lg border bg-card p-2 text-left transition hover:-translate-y-0.5 hover:border-primary hover:shadow-lg" style={{ animationDelay: `${Math.min(i, 16) * 25}ms` }}>
                    <Thumb t={t} />
                    <p className="mt-2 truncate text-sm font-semibold">{t.emoji} {t.kind.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{t.style.name} · {t.group}</p>
                  </button>
                ))}
              </div>
              {list.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No hay plantillas con esa búsqueda.</p>}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
