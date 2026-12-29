import { useEffect, useState } from "react";
import { Check, RefreshCw, Trash2, Clock3, GitPullRequest, Sparkles } from "lucide-react";
import { listSpaceChanges, reviewSpaceChange, type ChangeRequest } from "@/lib/spaceChanges";
import { Button } from "@/components/ui/button";
import { logActivity, readMeta, writeMeta } from "@/lib/depofMeta";
import { supabase } from "@/integrations/supabase/client";
import { getCommitRenamerStatus, renameCommitBatch } from "@/lib/depofCommitRenamer";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Props = {
  open: boolean;
  onClose: () => void;
  spaceId: string;
  userName: string;
  isOwner: boolean;
  canApprove: boolean;
  refreshKey?: number;
  onChanged?: () => void;
  isPrivate?: boolean;
};

export function SpaceChangesDialog({ open, onClose, spaceId, userName, isOwner, canApprove, refreshKey = 0, onChanged, isPrivate = false }: Props) {
  const [items, setItems] = useState<ChangeRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [aiTitles, setAiTitles] = useState<Record<string, string>>({});
  const [noAiRename, setNoAiRename] = useState(isPrivate);

  const load = async () => {
    setLoading(true);
    try {
      const loaded = await listSpaceChanges(spaceId);
      setItems(loaded);
      if (isPrivate) {
        setNoAiRename(true);
        setAiTitles({});
        return;
      }

      const setting = await readMeta<{ noRename?: boolean }>(spaceId, "renombrador", { noRename: false });
      const disabled = setting.noRename === true;
      setNoAiRename(disabled);
      const savedTitles = await readMeta<Record<string, string>>(spaceId, "renombrador-cambios", {});
      setAiTitles(savedTitles && typeof savedTitles === "object" ? savedTitles : {});
      if (disabled || !loaded.length || !await getCommitRenamerStatus()) return;

      const pending = loaded.filter((item) => !savedTitles?.[item.id]).slice(0, 80);
      if (!pending.length) return;
      const { data: fileRows, error: filesError } = await supabase.from("files")
        .select("path, content, is_folder")
        .eq("space_id", spaceId)
        .eq("is_folder", false)
        .order("path", { ascending: true })
        .limit(80);
      if (filesError) return;

      const renameEntries = pending.map((item) => ({
        id: item.id,
        at: item.created_at,
        user: item.author_name,
        action: item.summary,
        path: item.operations[0]?.path ?? "",
        detail: item.operations.slice(0, 20).map((op) => `${op.action}: ${op.path}`).join("; "),
      }));
      const renamed = await renameCommitBatch(spaceId, "Cambios del espacio", renameEntries, fileRows ?? []);
      if (renamed.size) {
        const next = { ...(savedTitles ?? {}) };
        for (const [id, title] of renamed) next[id] = title;
        await writeMeta(spaceId, "renombrador-cambios", next);
        setAiTitles(next);
      }
    } catch (error) {
      // Si la cuota se agota, se conserva el resumen original y se reintentará al actualizar.
      if (error instanceof Error && !/cuota|límite|Groq|renombrador|HTTP 429|HTTP 413/i.test(error.message)) {
        alert("No se pudieron cargar los cambios: " + error.message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void load();
    const timer = window.setInterval(() => void load(), 300000);
    return () => window.clearInterval(timer);
  }, [open, spaceId, refreshKey, isPrivate]);

  const review = async (item: ChangeRequest, action: "approve" | "delete") => {
    const message = action === "approve"
      ? `¿Autorizar los cambios de ${item.author_name}? Se aplicarán a los archivos del espacio.`
      : "¿Eliminar permanentemente este registro de cambios? No se puede deshacer.";
    if (!window.confirm(message)) return;
    setBusy(item.id);
    try {
      await reviewSpaceChange(item.id, userName, action);
      if (action === "approve") {
        for (const operation of item.operations) {
          const actionLabel = operation.action === "create" ? (operation.is_folder ? "creó una carpeta" : "creó un archivo") : operation.action === "update" ? "editó un archivo" : operation.is_folder ? "eliminó una carpeta" : "eliminó un archivo";
          await logActivity(
            spaceId,
            item.author_name,
            actionLabel,
            operation.path,
            `Autorizado por ${userName}. Propuesta: ${item.summary}`,
          );
        }
      }
    } catch (error) { alert(error instanceof Error ? error.message : String(error)); }
    await load(); onChanged?.();
    setBusy(null);
  };

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
      <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><GitPullRequest className="size-5" />Cambios</DialogTitle>
          <DialogDescription>Revisa las propuestas enviadas con «Publish Changes». Los cambios pendientes todavía no modifican los archivos.</DialogDescription>
          {isPrivate ? (
            <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">La IA renombradora no se ejecuta en espacios privados. Estos cambios no se enviarán a Commits de Depof.</p>
          ) : (
            <p className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">Los cambios aprobados, incluidos los preparados por el agente de este espacio, podrán recibir un nombre descriptivo de la IA en Commits de Depof.</p>
          )}
        </DialogHeader>
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className={`mr-2 size-4 ${loading ? "animate-spin" : ""}`} />Actualizar</Button>
        </div>
        <div className="space-y-3">
          {items.map((item) => (
            <article key={item.id} className="space-y-3 rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-medium">{!isPrivate && !noAiRename && aiTitles[item.id] && <Sparkles className="size-3.5 shrink-0 text-primary" />}{!isPrivate && !noAiRename ? aiTitles[item.id] || item.summary : item.summary}</p>
                  <p className="text-xs text-muted-foreground">Por {item.author_name} · {new Date(item.created_at).toLocaleString("es-PE")}</p>
                </div>
                <span className="rounded-full bg-muted px-2 py-1 text-xs">{item.status === "pending" ? "Pendiente" : item.status === "applying" ? "Aplicando…" : "Autorizado"}</span>
              </div>
              <ul className="space-y-1 text-sm text-muted-foreground">
                {item.operations.map((op, index) => <li key={index}>• {op.action === "create" ? "Crear" : op.action === "update" ? "Editar" : "Eliminar"}: <span className="break-all font-mono">{op.path}</span></li>)}
              </ul>
              {item.reviewed_by && <p className="text-xs text-muted-foreground">Autorizado por {item.reviewed_by}{item.reviewed_at ? " · " + new Date(item.reviewed_at).toLocaleString("es-PE") : ""}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                {canApprove && item.status === "pending" && <Button size="sm" disabled={busy === item.id} onClick={() => void review(item, "approve")}><Check className="mr-1 size-4" />Autorizar</Button>}
                {isOwner && <Button size="sm" variant="destructive" disabled={busy === item.id} onClick={() => void review(item, "delete")}><Trash2 className="mr-1 size-4" />Eliminar</Button>}
              </div>
            </article>
          ))}
          {!loading && items.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground"><Clock3 className="mx-auto mb-2 size-6" />Todavía no hay cambios publicados para revisión.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
