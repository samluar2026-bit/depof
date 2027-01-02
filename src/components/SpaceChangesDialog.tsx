import { useEffect, useState } from "react";
import { Check, RefreshCw, Trash2, Clock3, GitPullRequest, Sparkles } from "lucide-react";
import { listSpaceChanges, reviewSpaceChange, type ChangeRequest } from "@/lib/spaceChanges";
import { isAutoApproveOn } from "@/lib/autoApprove";
import { Button } from "@/components/ui/button";
import { logActivity, readMeta, writeMeta } from "@/lib/depofMeta";
import { supabase } from "@/integrations/supabase/client";
import { getCommitRenamerStatus, renameCommitBatch } from "@/lib/depofCommitRenamer";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { readChangeInfo, saveChangeInfo, type ChangeInfoMap } from "@/lib/changeInfo";

// Iconos propios (no Lucide), grises, solo icono.
function TitleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 6V4.5h11V6" /><path d="M9.5 4.5V15" /><path d="M7.5 15h4" />
      <path d="M14.5 19.5l1-3.2 4.6-4.6a1.5 1.5 0 0 1 2.1 2.1l-4.6 4.6z" />
    </svg>
  );
}
function DescriptionIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 6h12" /><path d="M3.5 10.5h12" /><path d="M3.5 15h6" />
      <path d="M13 20l1-3.2 4.6-4.6a1.5 1.5 0 0 1 2.1 2.1l-4.6 4.6z" />
    </svg>
  );
}
function PrivateIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
      <path d={active ? "M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" : "M8.5 10.5V8a3.5 3.5 0 0 1 6.6-1.6"} />
      <circle cx="12" cy="15.2" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  );
}
const iconBtn = "inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50";

type Props = {
  open: boolean;
  onClose: () => void;
  spaceId: string;
  userName: string;
  isOwner: boolean;
  canApprove: boolean;
  refreshKey?: number;
  onChanged?: () => void;
  onApproved?: (title: string) => void;
  isPrivate?: boolean;
};

export function SpaceChangesDialog({ open, onClose, spaceId, userName, isOwner, canApprove, refreshKey = 0, onChanged, onApproved, isPrivate = false }: Props) {
  const [items, setItems] = useState<ChangeRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [aiTitles, setAiTitles] = useState<Record<string, string>>({});
  const [noAiRename, setNoAiRename] = useState(isPrivate);
  const [info, setInfo] = useState<ChangeInfoMap>({});
  const [editing, setEditing] = useState<{ id: string; field: "title" | "description"; value: string } | null>(null);
  const canEditInfo = isOwner || canApprove;

  const load = async () => {
    setLoading(true);
    try {
      const loaded = await listSpaceChanges(spaceId);
      setItems(loaded);
      setInfo(await readChangeInfo(spaceId).catch(() => ({})));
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

      const currentInfo = await readChangeInfo(spaceId).catch(() => ({} as ChangeInfoMap));
      // Los cambios con título propio o privados no se envían a la IA renombradora.
      const pending = loaded.filter((item) => !savedTitles?.[item.id] && !currentInfo[item.id]?.title && !currentInfo[item.id]?.private).slice(0, 80);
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
    // Con «Quitar confirmaciones» activado, el dueño autoriza sin la ventanita de confirmar.
    const skipConfirm = action === "approve" && isOwner && isAutoApproveOn(userName);
    if (!skipConfirm && !window.confirm(message)) return;
    setBusy(item.id);
    try {
      await reviewSpaceChange(item.id, userName, action);
      if (action === "approve") {
        if (isOwner) onApproved?.(info[item.id]?.title || aiTitles[item.id] || item.summary);
        const own = info[item.id] ?? {};
        for (const operation of item.operations) {
          const actionLabel = operation.action === "create" ? (operation.is_folder ? "creó una carpeta" : "creó un archivo") : operation.action === "update" ? "editó un archivo" : operation.is_folder ? "eliminó una carpeta" : "eliminó un archivo";
          await logActivity(
            spaceId,
            item.author_name,
            actionLabel,
            operation.path,
            `Autorizado por ${userName}. Propuesta: ${item.summary}`,
            { changeId: item.id, customTitle: own.title, customDescription: own.description, private: own.private },
          );
        }
      }
    } catch (error) { alert(error instanceof Error ? error.message : String(error)); }
    await load(); onChanged?.();
    setBusy(null);
  };

  const saveEdit = async (item: ChangeRequest) => {
    if (!editing) return;
    setBusy(item.id);
    try {
      const saved = await saveChangeInfo(spaceId, item, { [editing.field]: editing.value.trim().slice(0, editing.field === "title" ? 120 : 600) });
      setInfo((current) => ({ ...current, [item.id]: saved }));
      setEditing(null);
    } catch (error) { alert(error instanceof Error ? error.message : String(error)); }
    setBusy(null);
  };

  const togglePrivate = async (item: ChangeRequest) => {
    const nowPrivate = !info[item.id]?.private;
    const message = nowPrivate
      ? (item.status === "approved"
        ? "¿Hacer privado este cambio? Ya estuvo en Commits de Depof: se quitará de ahí y no volverá a salir."
        : "¿Hacer privado este cambio? Cuando se autorice no saldrá en Commits de Depof.")
      : "¿Quitar el modo privado? Este cambio volverá a salir en Commits de Depof.";
    if (!window.confirm(message)) return;
    setBusy(item.id);
    try {
      const saved = await saveChangeInfo(spaceId, item, { private: nowPrivate });
      setInfo((current) => ({ ...current, [item.id]: saved }));
    } catch (error) { alert(error instanceof Error ? error.message : String(error)); }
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
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-medium">
                    {!info[item.id]?.title && !isPrivate && !noAiRename && aiTitles[item.id] && <Sparkles className="size-3.5 shrink-0 text-primary" />}
                    <span className="break-words">{info[item.id]?.title || (!isPrivate && !noAiRename ? aiTitles[item.id] || item.summary : item.summary)}</span>
                  </p>
                  {info[item.id]?.description && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{info[item.id]?.description}</p>}
                  <p className="text-xs text-muted-foreground">Por {item.author_name} · {new Date(item.created_at).toLocaleString("es-PE")}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {info[item.id]?.private && <span className="rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground">Privado</span>}
                  <span className="rounded-full bg-muted px-2 py-1 text-xs">{item.status === "pending" ? "Pendiente" : item.status === "applying" ? "Aplicando…" : "Autorizado"}</span>
                </div>
              </div>
              {canEditInfo && (
                <div className="flex items-center gap-1 border-t pt-2">
                  <button type="button" className={iconBtn} disabled={busy === item.id} aria-label="Editar título" title="Editar título" onClick={() => setEditing({ id: item.id, field: "title", value: info[item.id]?.title || aiTitles[item.id] || item.summary })}><TitleIcon /></button>
                  <button type="button" className={iconBtn} disabled={busy === item.id} aria-label="Editar descripción" title="Editar descripción" onClick={() => setEditing({ id: item.id, field: "description", value: info[item.id]?.description || "" })}><DescriptionIcon /></button>
                  {isOwner && <button type="button" className={`${iconBtn} ${info[item.id]?.private ? "bg-muted text-foreground" : ""}`} disabled={busy === item.id} aria-label={info[item.id]?.private ? "Quitar privado" : "Hacer privado"} aria-pressed={!!info[item.id]?.private} title={info[item.id]?.private ? "Privado: no sale en Commits de Depof" : "Hacer privado"} onClick={() => void togglePrivate(item)}><PrivateIcon active={!!info[item.id]?.private} /></button>}
                </div>
              )}
              {editing?.id === item.id && (
                <form className="space-y-2 rounded-md border bg-muted/30 p-3" onSubmit={(event) => { event.preventDefault(); void saveEdit(item); }}>
                  <p className="text-sm font-medium">{editing.field === "title" ? "Editar título" : "Editar descripción"}</p>
                  {editing.field === "title"
                    ? <Input autoFocus maxLength={120} value={editing.value} onChange={(event) => setEditing({ ...editing, value: event.target.value })} placeholder="Título del cambio" />
                    : <Textarea autoFocus maxLength={600} rows={4} value={editing.value} onChange={(event) => setEditing({ ...editing, value: event.target.value })} placeholder="Describe qué hace este cambio" />}
                  <p className="text-xs text-muted-foreground">{editing.field === "title" ? "Si lo dejas vacío vuelve el título original." : "Si la dejas vacía se quita la descripción."} También se actualiza en Commits de Depof.</p>
                  <div className="flex justify-end gap-2">
                    <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
                    <Button type="submit" size="sm" disabled={busy === item.id}>Guardar</Button>
                  </div>
                </form>
              )}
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
