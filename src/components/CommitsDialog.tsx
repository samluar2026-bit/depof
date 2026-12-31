import { useEffect, useState, useSyncExternalStore } from "react";
import { GitCommit, RefreshCw, Clock3, Sparkles, Hourglass, CheckCircle2, Zap, Ban } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { chooseMode, clearFresh, getCommitState, loadCommits, resetModeOnOpen, subscribeCommits, type PublicSpace } from "@/lib/commitRenameStore";

export function CommitsDialog({ open, onClose, spaces }: { open: boolean; onClose: () => void; spaces: PublicSpace[] }) {
  const s = useSyncExternalStore(subscribeCommits, getCommitState, getCommitState);
  const [asking, setAsking] = useState(false);

  // Mientras «Commits de Depof» está abierto, revisa cada 5 segundos si hay commits nuevos.
  // El renombrado de la IA sigue en segundo plano aunque cierres el apartado.
  useEffect(() => {
    if (!open) return;
    resetModeOnOpen();
    void loadCommits(spaces);
    const timer = window.setInterval(() => void loadCommits(spaces, true), 5000);
    return () => window.clearInterval(timer);
  }, [open, spaces]);

  useEffect(() => {
    if (!s.fresh.size) return;
    const timer = window.setTimeout(clearFresh, 6000);
    return () => window.clearTimeout(timer);
  }, [s.fresh]);

  const waiting = s.mode === "wait" && (s.renaming || (!s.loaded && s.loading));
  const statusText = s.status === "checking" ? "IA renombradora: comprobando disponibilidad…" : s.status === "available" ? "IA renombradora disponible" : "IA renombradora no disponible";
  const progress = s.pendingTotal ? Math.min(100, Math.round((s.renamedNow / s.pendingTotal) * 100)) : 0;

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) { setAsking(false); onClose(); } }}>
      <DialogContent className="depof-commits-dialog max-h-[85dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><GitCommit className="size-5 text-primary depof-commit-icon" />Commits de Depof</DialogTitle>
          <DialogDescription>Actividad registrada en espacios públicos. Se actualiza sola cada 5 segundos y la IA renombra en segundo plano aunque salgas de aquí. Los espacios privados y los cambios marcados como privados nunca se muestran.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={`inline-flex items-center gap-2 text-xs ${s.status === "available" ? "text-emerald-600" : s.status === "unavailable" ? "text-destructive" : "text-muted-foreground"}`}>
            <Sparkles className="size-4" />{statusText}
          </p>
          <div className="flex items-center gap-2">
            {s.renaming && !waiting && s.mode === "live" && <span className="inline-flex items-center gap-1.5 text-xs text-primary"><Sparkles className="size-3.5 animate-pulse" />Renombrando en tiempo real… {progress}%</span>}
            {s.justFinished && !s.renaming && <span className="depof-pop-in-inline inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-300"><CheckCircle2 className="size-3.5" />¡Listo!</span>}
            <button type="button" onClick={() => void loadCommits(spaces)} disabled={s.loading} className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50">
              <RefreshCw className={`size-4 ${s.loading ? "animate-spin" : ""}`} />Actualizar
            </button>
          </div>
        </div>
        {s.error && <p role="alert" className="rounded-md border border-destructive/30 p-3 text-sm text-destructive">{s.error}</p>}

        {waiting ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center" role="status" aria-live="polite">
            <Sparkles className="size-8 animate-pulse text-primary" />
            <p className="text-sm font-medium">{s.renaming ? "La IA está renombrando los commits…" : "Cargando actividad…"}</p>
            {s.renaming && <div className="h-1.5 w-48 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${Math.max(progress, 6)}%` }} /></div>}
            <p className="text-xs text-muted-foreground">Puedes cerrar este apartado: la IA sigue trabajando en segundo plano.</p>
          </div>
        ) : (
          <>
            {!s.loading && !s.error && s.items.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground"><Clock3 className="mx-auto mb-2 size-6" />Todavía no hay actividad registrada en espacios públicos.</p>}
            <ol className="space-y-2">
              {s.items.map((entry, index) => {
                const title = entry.customTitle || (!entry.noRename && entry.aiAction ? entry.aiAction : entry.action);
                const isNew = s.fresh.has(entry.id);
                return (
                  <li key={entry.id ?? `${entry.at}-${index}`} className={`rounded-lg border bg-card p-3 text-sm transition-colors ${isNew ? "animate-in fade-in slide-in-from-top-2 border-primary/50 bg-primary/5 duration-500" : ""}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-semibold">{entry.user || "Usuario"}{isNew && <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground">Nuevo</span>}</span>
                      <time className="text-xs text-muted-foreground">{new Date(entry.at).toLocaleString("es-PE")}</time>
                    </div>
                    <p key={title} className="mt-1 animate-in fade-in duration-300">{title || "Realizó un cambio"}{entry.path ? <> · <code className="break-all text-primary">{entry.path}</code></> : null}</p>
                    {entry.customDescription
                      ? <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">{entry.customDescription}</p>
                      : entry.detail && <p className="mt-1 text-xs text-muted-foreground">{entry.detail}</p>}
                    <p className="mt-2 text-xs text-muted-foreground">Espacio: {entry.spaceName}</p>
                  </li>
                );
              })}
            </ol>
          </>
        )}

        {/* Abajo: cargar de todas formas, sin esperar a la IA. */}
        {waiting && (
          <div className="sticky bottom-0 -mx-6 -mb-6 border-t bg-background/95 px-6 py-3 backdrop-blur">
            {!asking ? (
              <button type="button" onClick={() => setAsking(true)} className="group mx-auto flex items-center gap-2 rounded-md border border-primary/40 px-4 py-2 text-sm font-medium text-primary transition hover:bg-primary/10">
                <Hourglass className="size-4 depof-hourglass" aria-hidden="true" />Cargar de todas formas
              </button>
            ) : (
              <div className="depof-card-in space-y-2" role="dialog" aria-label="¿Cómo quieres cargar los commits?">
                <p className="text-center text-sm font-semibold">¿Cómo quieres cargar los commits?</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button type="button" onClick={() => { chooseMode("raw"); setAsking(false); }} className="flex items-start gap-2 rounded-lg border p-3 text-left text-sm transition hover:border-primary/50 hover:bg-muted">
                    <Ban className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span><span className="block font-semibold">1 · No renombrar</span><span className="text-xs text-muted-foreground">La IA se detiene y cada commit se queda como estaba.</span></span>
                  </button>
                  <button type="button" onClick={() => { chooseMode("live"); setAsking(false); }} className="flex items-start gap-2 rounded-lg border border-primary/40 p-3 text-left text-sm transition hover:bg-primary/10">
                    <Zap className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span><span className="block font-semibold">2 · En tiempo real</span><span className="text-xs text-muted-foreground">Carga todo ya y la IA renombra mientras miras. Al terminar verás «¡Listo!».</span></span>
                  </button>
                </div>
                <button type="button" onClick={() => setAsking(false)} className="mx-auto block text-xs text-muted-foreground underline-offset-2 hover:underline">Seguir esperando</button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
