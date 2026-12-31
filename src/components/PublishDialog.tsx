import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Globe, Loader2, Copy, Check, X, Zap, History, RotateCcw, LogIn, Share2, Trash2, Github, Globe2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useUserName } from "@/lib/user";
import { cachedPlan } from "@/lib/depofPlan";
import { buildPublishRestoreOperations, deletePublishHistoryEntry, listPublishHistory, savePublishSnapshot, type PublishEntry } from "@/lib/publishHistory";

const formatBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const formatDate = (iso: string) => { try { return new Date(iso).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" }); } catch { return iso; } };

export function PublishDialog({ spaceId, currentDomain, initialDomain, autoPublish = false, canRestore = false, storageLeftBytes = Infinity, onPublished, onRestored, onStageChanges, onGithubPages, onCustomDomain, onClose }: { spaceId: string; currentDomain: string; initialDomain?: string; autoPublish?: boolean; canRestore?: boolean; storageLeftBytes?: number; onPublished: (d: string) => void; onRestored?: () => void; onGithubPages: () => void; onCustomDomain?: () => void; onStageChanges: (ops: ({ action: "create" | "update"; path: string; content: string; is_folder?: boolean } | { action: "delete"; path: string })[]) => void; onClose: () => void }) {
  const [domain, setDomain] = useState(initialDomain ?? currentDomain);
  const autoPublishStarted = useRef(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState<"form" | "loading" | "done">("form");
  const { name } = useUserName();
  const isPro = cachedPlan(name) === "pro";
  const publishSeconds = isPro ? 2 : 10;
  const [seconds, setSeconds] = useState(10);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<PublishEntry[] | null>(null);
  const [historyError, setHistoryError] = useState("");
  const [confirmEntry, setConfirmEntry] = useState<PublishEntry | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoredAt, setRestoredAt] = useState("");
  const [snapshotNote, setSnapshotNote] = useState("");
  const [copiedEntryId, setCopiedEntryId] = useState("");
  const [shareEntry, setShareEntry] = useState<PublishEntry | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [deletingEntryId, setDeletingEntryId] = useState("");
  const [closing, setClosing] = useState(false);
  const closeDialog = () => { if (closing) return; setClosing(true); setTimeout(onClose, 300); };
  const loadHistory = () => { setHistoryError(""); listPublishHistory(spaceId).then(setHistory).catch(() => { setHistory([]); setHistoryError("No se pudo cargar el historial."); }); };
  useEffect(() => { loadHistory(); }, [spaceId]);
  const restore = async (entry: PublishEntry) => {
    setRestoring(true); setHistoryError("");
    try {
      await savePublishSnapshot(spaceId, currentDomain, `${name || "Alguien"} (antes de restaurar)`, storageLeftBytes, "backup");
      const operations = await buildPublishRestoreOperations(spaceId, entry);
      if (!operations.length) { setHistoryError("La publicación seleccionada ya coincide con los archivos actuales."); return; }
      onStageChanges(operations);
      setRestoredAt(entry.at); setConfirmEntry(null); loadHistory();
    } catch (e) { setHistoryError(e instanceof Error ? e.message : "No se pudo restaurar."); }
    finally { setRestoring(false); }
  };
  const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\.[a-z]+$/, "").replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  const link = `${typeof window !== "undefined" ? window.location.origin : ""}/p/${clean}`;
  const publish = async () => {
    setError("");
    const { error: err } = await supabase.from("spaces").update({ domain: clean }).eq("id", spaceId);
    if (err) { setError(err.code === "23505" ? "Ese dominio ya lo usa otro espacio. Prueba otro." : "No se pudo publicar. Intenta de nuevo."); return; }
    onPublished(clean); setSeconds(publishSeconds); setStep("loading");
    // Guarda una copia de esta publicación para poder restaurarla más tarde.
    savePublishSnapshot(spaceId, clean, name || "Alguien", storageLeftBytes)
      .then((entry) => { if (!entry) setSnapshotNote("No se guardó copia de esta publicación porque no cabe en tu espacio."); loadHistory(); })
      .catch(() => setSnapshotNote("No se pudo guardar la copia de esta publicación."));
  };

  useEffect(() => {
    if (!autoPublish || autoPublishStarted.current) return;
    autoPublishStarted.current = true;
    void publish();
  }, [autoPublish]);

  useEffect(() => {
    if (step !== "loading") return;
    if (seconds <= 0) { setStep("done"); return; }
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [step, seconds]);

  const copy = async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const copyEntry = async (entry: PublishEntry) => { const url = `${window.location.origin}/p/${entry.domain}`; await navigator.clipboard.writeText(url); setCopiedEntryId(entry.id); setTimeout(() => setCopiedEntryId((id) => id === entry.id ? "" : id), 1800); };
  const shareUrl = shareEntry ? `${window.location.origin}/p/${shareEntry.domain}` : "";
  const copyShareUrl = async () => { if (!shareUrl) return; try { await navigator.clipboard.writeText(shareUrl); } catch { const area = document.createElement("textarea"); area.value = shareUrl; document.body.appendChild(area); area.select(); document.execCommand("copy"); area.remove(); } setShareCopied(true); setTimeout(() => setShareCopied(false), 1800); };
  const nativeShareEntry = async () => { if (!shareEntry || !("share" in navigator)) return; try { await navigator.share({ title: shareEntry.domain, text: `Mira mi web publicada en Depof: ${shareEntry.domain}`, url: shareUrl }); } catch { /* El usuario puede cerrar el selector sin compartir. */ } };
  const deleteEntry = async (entry: PublishEntry) => { if (!window.confirm(`¿Eliminar la publicación anterior del ${formatDate(entry.at)}? Esta acción también elimina su copia de respaldo.`)) return; setDeletingEntryId(entry.id); setHistoryError(""); try { await deletePublishHistoryEntry(spaceId, entry); loadHistory(); } catch (e) { setHistoryError(e instanceof Error ? e.message : "No se pudo eliminar la publicación."); } finally { setDeletingEntryId(""); } };

  return (
    <div className={`depof-publish-dialog fixed inset-0 z-50 grid place-items-center bg-black/60 p-4${closing ? " is-closing" : ""}`} role="dialog" aria-label="Publicar">
      <div className="relative max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-lg border bg-background p-5 shadow-lg">
        {step !== "loading" && !restoring && <button onClick={closeDialog} className="absolute right-3 top-3 text-muted-foreground" aria-label="Cerrar"><X className="size-4" /></button>}
        {step === "form" && (
          <form onSubmit={(e) => { e.preventDefault(); if (clean) void publish(); }} className="space-y-3">
            <h2 className="flex items-center gap-2 font-mono text-lg font-bold"><Globe className="size-5 text-primary" /> Publicar</h2>
            <label className="block text-sm">Dominio personalizado
              <input autoFocus value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="mi-web.com" className="mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" />
            </label>
            {clean && <p className="break-all font-mono text-xs text-muted-foreground">Tu web: /p/{clean}</p>}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={!clean}>Publicar</Button>
            <Button type="button" variant="outline" className="w-full justify-center gap-2 group" onClick={onGithubPages}><Github className="size-4 depof-github-pages-icon" />Publicar con GitHub Pages<span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">DEPOF</span></Button>
            {onCustomDomain && <Button type="button" variant="outline" className="w-full justify-center gap-2" onClick={onCustomDomain}><Globe2 className="size-4 text-primary" />Dominio personalizado especial<span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">GRATIS</span></Button>}
            <div className="border-t pt-3">
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><History className="size-4 text-primary" /> Publicaciones anteriores</h3>
              {restoredAt && <p className="mb-2 rounded-md bg-green-600/10 p-2 text-xs text-green-700 dark:text-green-400">✅ Restaurada la publicación del {formatDate(restoredAt)}. La restauración está preparada y espera autorización en «Cambios».</p>}
              {historyError && <p className="mb-2 text-xs text-destructive">{historyError}</p>}
              {history === null ? (
                <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3 animate-spin" /> Cargando…</p>
              ) : history.length === 0 ? (
                <p className="text-xs text-muted-foreground">Todavía no hay publicaciones anteriores. Cada vez que publiques se guardará una copia aquí para poder restaurarla.</p>
              ) : (
                <ul className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {history.map((entry) => (
                    <li key={entry.id} className="rounded-md border p-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium">{formatDate(entry.at)}{entry.kind === "backup" && <span className="ml-1 rounded bg-muted px-1 text-[10px] text-muted-foreground">copia antes de restaurar</span>}</p>
                          <p className="truncate font-mono text-muted-foreground">/p/{entry.domain} · {entry.files} archivos · {formatBytes(entry.bytes)}</p>
                          <p className="truncate text-muted-foreground">por {entry.user}</p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                          <Button type="button" size="icon" variant="ghost" className="size-7" title="Entrar a la publicación" aria-label="Entrar a la publicación" onClick={() => window.open(`/p/${entry.domain}`, "_blank", "noopener,noreferrer")}><LogIn className="size-3.5" /></Button>
                          <Button type="button" size="icon" variant="ghost" className="size-7" title="Compartir publicación" aria-label="Compartir publicación" onClick={() => { setShareEntry(entry); setShareCopied(false); }}><Share2 className="size-3.5 text-primary depof-share-icon" /></Button>
                          <Button type="button" size="icon" variant="ghost" className="size-7" title="Copiar enlace" aria-label="Copiar enlace" onClick={() => void copyEntry(entry)}>{copiedEntryId === entry.id ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}</Button>
                          {canRestore && <Button type="button" size="sm" variant="outline" className="h-7 px-2" disabled={restoring} onClick={() => setConfirmEntry(entry)}><RotateCcw className="size-3" />Restaurar</Button>}
                          <Button type="button" size="icon" variant="ghost" className="size-7 text-destructive hover:text-destructive" title="Eliminar publicación anterior" aria-label="Eliminar publicación anterior" disabled={deletingEntryId === entry.id} onClick={() => void deleteEntry(entry)}>{deletingEntryId === entry.id ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}</Button>
                        </div>
                      </div>
                      {confirmEntry?.id === entry.id && (
                        <div className="mt-2 space-y-2 rounded-md bg-muted p-2">
                          <p>Los archivos de tu web se cambiarán por los de esta publicación. Antes guardaremos una copia de cómo está ahora, por si quieres volver.</p>
                          <div className="flex gap-2">
                            <Button type="button" size="sm" className="h-7 flex-1" disabled={restoring} onClick={() => void restore(entry)}>{restoring ? <><Loader2 className="size-3 animate-spin" /> Restaurando…</> : "Sí, restaurar"}</Button>
                            <Button type="button" size="sm" variant="ghost" className="h-7" disabled={restoring} onClick={() => setConfirmEntry(null)}>Cancelar</Button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </form>
        )}
        {step === "loading" && (
          <div className="flex flex-col items-center gap-3 py-6">
            <Loader2 className="size-14 animate-spin text-primary" />
            <p className="text-sm">Publicando <b className="font-mono">{clean}</b>…</p>
            <p className="font-mono text-2xl font-bold">{seconds}s</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">{isPro ? <><Zap className="size-3 text-primary" /> Publicación rápida del Plan Pro</> : "Plan Free · con el Plan Pro publicas en 2 s"}</p>
          </div>
        )}
        {step === "done" && (
          <div className="space-y-3">
            <h2 className="font-mono text-lg font-bold">✅ ¡Publicado!</h2>
            <p className="text-sm text-muted-foreground">Tu web <b className="font-mono">{clean}</b> ya está lista. Copia el enlace:</p>
            <div className="break-all rounded-md border bg-muted p-2 font-mono text-xs">{link}</div>
            <p className="text-xs text-muted-foreground">{snapshotNote || "Guardamos una copia de esta publicación. La encontrarás en Publicar › Publicaciones anteriores."}</p>
            <Button onClick={copy} className="w-full">{copied ? <><Check /> ¡Copiado!</> : <><Copy /> Copiar enlace</>}</Button>
          </div>
        )}
      </div>
      <Dialog open={!!shareEntry} onOpenChange={(open) => { if (!open) setShareEntry(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Share2 className="size-5 text-primary depof-share-icon" />Compartir publicación</DialogTitle>
            <DialogDescription>Comparte el enlace de esta versión publicada en Depof.</DialogDescription>
          </DialogHeader>
          {shareEntry && <>
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">Depof · Publicación</p>
              <div className="flex items-center gap-2">
                <input readOnly value={shareUrl} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-md border bg-background px-2 py-2 font-mono text-xs" aria-label="Enlace de publicación" />
                <Button size="sm" onClick={() => void copyShareUrl()}>{shareCopied ? <><Check className="size-4" />¡Copiado!</> : <><Copy className="size-4" />Copiar</>}</Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {typeof navigator !== "undefined" && "share" in navigator && <Button type="button" variant="outline" size="sm" onClick={() => void nativeShareEntry()}><Share2 className="size-4 depof-share-icon" />Otras aplicaciones…</Button>}
              <Button asChild variant="outline" size="sm"><a href={`https://wa.me/?text=${encodeURIComponent(`Mira mi web publicada en Depof: ${shareUrl}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></Button>
            </div>
          </>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
