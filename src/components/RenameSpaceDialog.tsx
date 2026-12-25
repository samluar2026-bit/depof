import { useState } from "react";
import { Loader2, PencilLine } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { logActivity } from "@/lib/depofMeta";

export const SPACE_NAME_MAX = 80;

/** Guarda el nuevo nombre del espacio en la base de datos (queda para siempre, hasta que se vuelva a renombrar). */
export async function renameSpace(spaceId: string, newName: string, userName: string) {
  const clean = newName.replace(/\s+/g, " ").trim().slice(0, SPACE_NAME_MAX);
  if (!clean) throw new Error("Escribe un nombre para el espacio.");
  const { data, error } = await supabase.from("spaces").update({ name: clean }).eq("id", spaceId).select("id, name").maybeSingle();
  if (error) throw new Error("No se pudo guardar el nombre: " + error.message);
  if (!data) throw new Error("La base de datos no confirmó el cambio de nombre.");
  void logActivity(spaceId, userName, "renombró el espacio", undefined, clean);
  return data.name as string;
}

type Props = { open: boolean; spaceId: string; currentName: string; userName: string; onClose: () => void; onRenamed: (name: string) => void };

export function RenameSpaceDialog({ open, spaceId, currentName, userName, onClose, onRenamed }: Props) {
  const [value, setValue] = useState(currentName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const clean = value.replace(/\s+/g, " ").trim();
  const unchanged = clean === currentName.trim();

  const save = async () => {
    if (!clean || unchanged || saving) return;
    setSaving(true); setError("");
    try { onRenamed(await renameSpace(spaceId, clean, userName)); onClose(); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo renombrar."); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><PencilLine className="size-5 text-muted-foreground" />Renombrar espacio</DialogTitle>
          <DialogDescription>El nuevo nombre se guarda para siempre y lo verán tú y tus colaboradores. La dirección publicada (/p/…) no cambia.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-3">
          <input autoFocus value={value} maxLength={SPACE_NAME_MAX} onChange={(e) => setValue(e.target.value)} aria-label="Nuevo nombre del espacio"
            className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm outline-none focus:ring-2 focus:ring-ring" />
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>{error && <span className="text-destructive">{error}</span>}</span><span>{clean.length}/{SPACE_NAME_MAX}</span></div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={!clean || unchanged || saving}>{saving ? <><Loader2 className="animate-spin" />Guardando…</> : "Guardar nombre"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
