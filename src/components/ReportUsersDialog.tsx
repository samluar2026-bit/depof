import { useMemo, useState } from "react";
import { AlertTriangle, Flag, ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Member = { user_name: string; status: string };
type Report = { id: string; spaceId: string; reporter: string; reported: string; reason: string; details: string; createdAt: string };
const REASONS = ["Acoso o insultos", "Spam", "Vandalismo", "Suplantación de identidad", "Abuso de permisos", "Contenido inapropiado", "Otro"];

export function ReportUsersDialog({ spaceId, myName, ownerName, members, open, onClose }: {
  spaceId: string; myName: string; ownerName: string; members: Member[]; open: boolean; onClose: () => void;
}) {
  const [selectedUser, setSelectedUser] = useState("");
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState("");
  const [saved, setSaved] = useState(false);
  const users = useMemo(
    () => [...new Set([ownerName, ...members.filter((member) => member.status === "approved").map((member) => member.user_name)])].filter((user) => user && user !== myName),
    [ownerName, members, myName],
  );
  const close = () => { setSelectedUser(""); setReason(REASONS[0]); setDetails(""); setSaved(false); onClose(); };
  const submit = () => {
    if (!selectedUser || !reason) return;
    try {
      const key = `depof:local-reports:${spaceId}`;
      const previous = JSON.parse(localStorage.getItem(key) || "[]");
      const reports: Report[] = Array.isArray(previous) ? previous : [];
      reports.push({ id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, spaceId, reporter: myName, reported: selectedUser, reason, details: details.trim().slice(0, 1500), createdAt: new Date().toISOString() });
      localStorage.setItem(key, JSON.stringify(reports));
      setSaved(true);
    } catch {
      alert("No se pudo guardar el reporte en este dispositivo. Comprueba el almacenamiento del navegador.");
    }
  };
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) close(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Reportar usuarios</DialogTitle><DialogDescription>Selecciona a la persona del espacio que quieres reportar.</DialogDescription></DialogHeader>
        <div className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm" role="alert">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <p><b>Función opcional y provisional.</b> Por ahora la identidad se basa en nombres guardados localmente y los reportes solo se guardan en este dispositivo. Los nombres pueden falsificarse o cambiarse, otras personas no reciben el reporte y todavía no hay revisión, sanciones ni suspensiones reales. No uses este sistema como prueba definitiva.</p>
        </div>
        {saved ? (
          <div className="space-y-3 py-3"><p className="font-medium">Reporte guardado en este dispositivo.</p><p className="text-sm text-muted-foreground">Todavía no se envió a Depof ni fue revisado por un moderador.</p><Button className="w-full" onClick={close}>Cerrar</Button></div>
        ) : selectedUser ? (
          <div className="space-y-3">
            <Button variant="ghost" size="sm" className="-ml-2 w-fit" onClick={() => setSelectedUser("")}><ChevronLeft className="size-4" />Volver a usuarios</Button>
            <p className="text-sm">Vas a reportar a <b>{selectedUser}</b>.</p>
            <label className="block space-y-1 text-sm font-medium">Motivo
              <select className="w-full rounded-md border bg-background px-3 py-2 font-normal" value={reason} onChange={(event) => setReason(event.target.value)}>{REASONS.map((item) => <option key={item} value={item}>{item}</option>)}</select>
            </label>
            <label className="block space-y-1 text-sm font-medium">Detalles o contexto <span className="font-normal text-muted-foreground">(opcional)</span>
              <textarea className="min-h-24 w-full resize-y rounded-md border bg-background px-3 py-2 font-normal" value={details} onChange={(event) => setDetails(event.target.value)} maxLength={1500} placeholder="Describe brevemente lo ocurrido. No incluyas contraseñas ni datos privados." />
            </label>
            <Button className="w-full" onClick={submit}><Flag className="size-4" />Guardar reporte local</Button>
          </div>
        ) : (
          <div className="space-y-2">
            {users.map((user) => <div key={user} className="flex items-center justify-between gap-3 rounded-lg border p-3"><div className="flex min-w-0 items-center gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold">{user.slice(0, 1).toUpperCase()}</span><span className="truncate text-sm font-medium">{user}</span></div><Button size="sm" variant="outline" onClick={() => setSelectedUser(user)}>Reportar</Button></div>)}
            {users.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">No hay otros usuarios aprobados en este espacio.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
