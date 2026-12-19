import { useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { AlertTriangle, Flag, ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DEPOF_DB_KEY } from "@/lib/depofDb";

const reportsDb = createClient("https://gcvxwimitqytrracyjlt.supabase.co", DEPOF_DB_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, storageKey: "depof-reports" },
});

type Member = { user_name: string; status: string };
const REASONS = ["Acoso o insultos", "Spam", "Vandalismo", "Suplantación de identidad", "Abuso de permisos", "Contenido inapropiado", "Otro"];

export function ReportUsersDialog({ spaceId, myName, ownerName, members, open, onClose }: {
  spaceId: string; myName: string; ownerName: string; members: Member[]; open: boolean; onClose: () => void;
}) {
  const [selectedUser, setSelectedUser] = useState("");
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState("");
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const users = useMemo(
    () => [...new Set([ownerName, ...members.filter((member) => member.status === "approved").map((member) => member.user_name)])].filter((user) => user && user !== myName),
    [ownerName, members, myName],
  );
  const close = () => { setSelectedUser(""); setReason(REASONS[0]); setDetails(""); setSaved(false); setSubmitting(false); setError(""); onClose(); };
  const submit = async () => {
    if (!selectedUser || !reason || submitting) return;
    setSubmitting(true);
    setError("");
    const { error: insertError } = await reportsDb.from("moderation_reports").insert({
      space_id: spaceId,
      reporter_name: myName.trim().slice(0, 40),
      reported_name: selectedUser.trim().slice(0, 40),
      reason,
      details: details.trim().slice(0, 1500),
    });
    setSubmitting(false);
    if (insertError) {
      setError("No se pudo enviar el reporte a Depof. Inténtalo más tarde.");
      return;
    }
    setSaved(true);
  };
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) close(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Reportar usuarios</DialogTitle><DialogDescription>Selecciona a la persona del espacio que quieres reportar.</DialogDescription></DialogHeader>
        <div className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm" role="alert">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <p><b>Función opcional y provisional.</b> El reporte se envía a una tabla privada de Depof. La identidad todavía se basa en nombres locales, que pueden falsificarse o cambiarse. Aún no hay revisión de moderadores ni sanciones automáticas; no uses los nombres como prueba definitiva.</p>
        </div>
        {saved ? (
          <div className="space-y-3 py-3"><p className="font-medium">Reporte enviado a Depof.</p><p className="text-sm text-muted-foreground">Se guardó de forma privada. Todavía no hay un panel de moderación para revisarlo.</p><Button className="w-full" onClick={close}>Cerrar</Button></div>
        ) : selectedUser ? (
          <div className="space-y-3">
            <Button variant="ghost" size="sm" className="-ml-2 w-fit" onClick={() => { setSelectedUser(""); setError(""); }}><ChevronLeft className="size-4" />Volver a usuarios</Button>
            <p className="text-sm">Vas a reportar a <b>{selectedUser}</b>.</p>
            <label className="block space-y-1 text-sm font-medium">Motivo
              <select className="w-full rounded-md border bg-background px-3 py-2 font-normal" value={reason} onChange={(event) => setReason(event.target.value)}>{REASONS.map((item) => <option key={item} value={item}>{item}</option>)}</select>
            </label>
            <label className="block space-y-1 text-sm font-medium">Detalles o contexto <span className="font-normal text-muted-foreground">(opcional)</span>
              <textarea className="min-h-24 w-full resize-y rounded-md border bg-background px-3 py-2 font-normal" value={details} onChange={(event) => setDetails(event.target.value)} maxLength={1500} placeholder="Describe brevemente lo ocurrido. No incluyas contraseñas ni datos privados." />
            </label>
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <Button className="w-full" onClick={() => void submit()} disabled={submitting}><Flag className="size-4" />{submitting ? "Enviando..." : "Enviar reporte"}</Button>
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
