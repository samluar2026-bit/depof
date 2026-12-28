import { useEffect, useState } from "react";
import { Check, RefreshCw, Trash2, Clock3, GitPullRequest } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type ChangeRequest = {
  id: string;
  author_name: string;
  summary: string;
  operations: { action: string; path: string; content?: string; is_folder?: boolean }[];
  status: "pending" | "approved";
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  spaceId: string;
  userName: string;
  isOwner: boolean;
  canEdit: boolean;
  refreshKey?: number;
  onChanged?: () => void;
};

export function SpaceChangesDialog({ open, onClose, spaceId, userName, isOwner, canEdit, refreshKey = 0, onChanged }: Props) {
  const [items, setItems] = useState<ChangeRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const table = () => (supabase.from("space_change_requests" as never) as any);

  const load = async () => {
    setLoading(true);
    const { data, error } = await table().select("*").eq("space_id", spaceId).order("created_at", { ascending: false }).limit(100);
    if (error) { alert("No se pudieron cargar los cambios: " + error.message); }
    else setItems((data ?? []) as ChangeRequest[]);
    setLoading(false);
  };

  useEffect(() => { if (open) void load(); }, [open, spaceId, refreshKey]);

  const review = async (item: ChangeRequest, action: "approve" | "delete") => {
    const message = action === "approve"
      ? `¿Autorizar los cambios de ${item.author_name}? Se aplicarán a los archivos del espacio.`
      : "¿Eliminar permanentemente este registro de cambios? No se puede deshacer.";
    if (!window.confirm(message)) return;
    setBusy(item.id);
    const { error } = await supabase.rpc("review_space_change" as never, {
      p_request_id: item.id,
      p_reviewer: userName,
      p_action: action,
    } as never);
    if (error) alert(error.message);
    else { await load(); onChanged?.(); }
    setBusy(null);
  };

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
      <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><GitPullRequest className="size-5" />Cambios</DialogTitle>
          <DialogDescription>Revisa las propuestas enviadas con «Publish Changes». Los cambios pendientes todavía no modifican los archivos.</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className={`mr-2 size-4 ${loading ? "animate-spin" : ""}`} />Actualizar</Button>
        </div>
        <div className="space-y-3">
          {items.map((item) => (
            <article key={item.id} className="space-y-3 rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">{item.summary}</p>
                  <p className="text-xs text-muted-foreground">Por {item.author_name} · {new Date(item.created_at).toLocaleString("es-PE")}</p>
                </div>
                <span className="rounded-full bg-muted px-2 py-1 text-xs">{item.status === "pending" ? "Pendiente" : "Autorizado"}</span>
              </div>
              <ul className="space-y-1 text-sm text-muted-foreground">
                {item.operations.map((op, index) => <li key={index}>• {op.action === "create" ? "Crear" : op.action === "update" ? "Editar" : "Eliminar"}: <span className="break-all font-mono">{op.path}</span></li>)}
              </ul>
              {item.reviewed_by && <p className="text-xs text-muted-foreground">Autorizado por {item.reviewed_by}{item.reviewed_at ? " · " + new Date(item.reviewed_at).toLocaleString("es-PE") : ""}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                {isOwner && item.status === "pending" && <Button size="sm" disabled={busy === item.id} onClick={() => void review(item, "approve")}><Check className="mr-1 size-4" />Autorizar</Button>}
                {canEdit && <Button size="sm" variant="destructive" disabled={busy === item.id} onClick={() => void review(item, "delete")}><Trash2 className="mr-1 size-4" />Eliminar</Button>}
              </div>
            </article>
          ))}
          {!loading && items.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground"><Clock3 className="mx-auto mb-2 size-6" />Todavía no hay cambios publicados para revisión.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
