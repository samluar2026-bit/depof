import { useEffect, useState } from "react";
import { Check, LoaderCircle, ScrollText } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { licensesApi, type PublicLicense } from "@/lib/licenses";

type Props = { open: boolean; spaceId: string; spaceName: string; userName: string; onClose: () => void };

export function SpaceLicenseDialog({ open, spaceId, spaceName, userName, onClose }: Props) {
  const [licenses, setLicenses] = useState<PublicLicense[]>([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true); setError(""); setSelected("");
    licensesApi<{ licenses: PublicLicense[] }>("list", { user_name: userName })
      .then(({ licenses: rows }) => { if (active) setLicenses(rows.filter((item) => item.access === "owner" || item.access === "accepted")); })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : "No se pudieron cargar las licencias."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, userName]);

  const apply = async () => {
    if (!selected || saving) return;
    setSaving(true); setError("");
    try {
      await licensesApi("apply", { user_name: userName, space_id: spaceId, license_id: selected });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo verificar ni aplicar la licencia.");
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value && !saving) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95 data-[state=open]:slide-in-from-bottom-3 data-[state=open]:duration-200 data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=closed]:zoom-out-95 data-[state=closed]:slide-out-to-bottom-2 data-[state=closed]:duration-150 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="group flex items-center gap-2"><ScrollText className="size-5 transition-transform duration-200 ease-out group-hover:rotate-6" />Poner licencia</DialogTitle>
          <DialogDescription>Elige una licencia disponible para el espacio «{spaceName}». Solo aparecen licencias propias o con permiso aceptado.</DialogDescription>
        </DialogHeader>
        {loading ? <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Cargando licencias…</div> : licenses.length ? (
          <div className="space-y-2">
            {licenses.map((license) => (
              <label key={license.id} className={`group flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-all duration-150 ease-out hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.99] motion-reduce:transform-none motion-reduce:transition-none ${selected === license.id ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}>
                <input type="radio" name="space-license" value={license.id} checked={selected === license.id} onChange={() => setSelected(license.id)} />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{license.name}</span><span className="block text-xs text-muted-foreground">de {license.owner_name}</span></span>
                {selected === license.id && <Check className="size-4 text-primary transition-transform duration-150 group-hover:scale-110" />}
              </label>
            ))}
          </div>
        ) : <p className="py-6 text-center text-sm text-muted-foreground">No tienes licencias disponibles. Publica una o solicita permiso y espera a que el dueño lo acepte.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter><Button variant="outline" className="transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none" onClick={onClose} disabled={saving}>Cancelar</Button><Button className="group transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none" onClick={() => void apply()} disabled={!selected || saving || loading}>{saving ? <LoaderCircle className="animate-spin" /> : <Check className="transition-transform duration-150 group-hover:scale-110" />}Listo</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
