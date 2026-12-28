import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, ShieldAlert, Tag, X } from "lucide-react";
import { ROLE_PERMISSIONS, roleKey, rolesAction, type MemberRole } from "@/lib/spaceRoles";

const STYLE = `
@keyframes depof-role-drop { from { transform: translate(-50%, -120%); opacity: 0 } to { transform: translate(-50%, 0); opacity: 1 } }
@keyframes depof-police { 0%,49% { box-shadow: 0 0 22px 4px rgba(239,68,68,.85), inset 0 0 0 2px rgba(239,68,68,.9) } 50%,100% { box-shadow: 0 0 22px 4px rgba(59,130,246,.85), inset 0 0 0 2px rgba(59,130,246,.9) } }
@keyframes depof-police-bar { 0%,49% { background: #ef4444 } 50%,100% { background: #3b82f6 } }
@keyframes depof-shrink { from { transform: scaleX(1) } to { transform: scaleX(0) } }
.depof-role-drop { animation: depof-role-drop .45s cubic-bezier(.2,.9,.3,1.2) both }
.depof-police { animation: depof-police .5s linear infinite }
.depof-police-bar { animation: depof-police-bar .5s linear infinite }
@media (prefers-reduced-motion: reduce) { .depof-role-drop, .depof-police, .depof-police-bar { animation: none } }
`;

// Avisos de roles: el colaborador acepta/rechaza su nombre y ve cambios de permisos;
// el dueño recibe un aviso rojo/azul (5 s) cuando alguien rechaza el nombre.
export function RoleNotices({ spaceId, me, isOwner, roles, onChanged }: { spaceId: string; me: string | null; isOwner: boolean; roles: MemberRole[]; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [alarm, setAlarm] = useState<MemberRole | null>(null);
  const shown = useRef(new Set<string>());
  const mine = me ? roles.find((r) => r.member_key === roleKey(me)) : undefined;

  useEffect(() => {
    if (!isOwner || !me || alarm) return;
    const seen = (k: string) => { try { return shown.current.has(k) || sessionStorage.getItem(`depof-role-alarm:${k}`) === "1"; } catch { return shown.current.has(k); } };
    const next = roles.find((r) => r.owner_notice === "rejected" && !seen(r.id + r.updated_at));
    if (!next) return;
    const k = next.id + next.updated_at;
    shown.current.add(k);
    try { sessionStorage.setItem(`depof-role-alarm:${k}`, "1"); } catch { /* */ }
    setAlarm(next);
    // Se marca como visto al momento: aunque se recargue la página no vuelve a salir.
    void rolesAction({ action: "ack_owner", spaceId, user: me, member: next.member_name }).then(onChanged).catch(() => undefined);
  }, [roles, isOwner, me, alarm]); // eslint-disable-line react-hooks/exhaustive-deps
  // El aviso rojo/azul se va solo a los 5 segundos.
  useEffect(() => {
    if (!alarm) return;
    const t = window.setTimeout(() => setAlarm(null), 5000);
    return () => window.clearTimeout(t);
  }, [alarm]);

  const respond = async (accept: boolean) => {
    if (!me) return;
    setBusy(true); setError("");
    try { await rolesAction({ action: "respond", spaceId, user: me, accept }); onChanged(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const ackPerms = async () => {
    if (!me) return;
    setBusy(true);
    try { await rolesAction({ action: "ack_perms", spaceId, user: me }); onChanged(); } catch { /* */ } finally { setBusy(false); }
  };

  const blocked = mine ? ROLE_PERMISSIONS.filter((p) => mine.permissions?.[p.key]) : [];
  return (
    <>
      <style>{STYLE}</style>
      {!isOwner && mine?.status === "pending" && mine.proposed_name && (
        <div role="alertdialog" aria-label="Nombre de rol propuesto" className="depof-role-drop fixed left-1/2 top-3 z-[70] w-[min(28rem,calc(100%-1.5rem))] rounded-xl border border-primary/40 bg-background p-4 shadow-2xl">
          <p className="flex items-center gap-2 text-sm font-semibold"><Tag className="size-4 text-primary" />Alguien quiere ponerte este nombre</p>
          <p className="mt-1 text-lg font-bold text-primary">«{mine.proposed_name}»</p>
          <p className="text-xs text-muted-foreground">Lo propuso el propietario del espacio.</p>
          {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => void respond(false)} className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50"><X className="size-4" />Rechazar</button>
            <button type="button" disabled={busy} onClick={() => void respond(true)} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"><Check className="size-4" />Aceptar</button>
          </div>
        </div>
      )}
      {!isOwner && mine?.perms_notice && mine.status !== "pending" && (
        <div role="status" className="depof-role-drop fixed left-1/2 top-3 z-[70] w-[min(28rem,calc(100%-1.5rem))] rounded-xl border bg-background p-4 shadow-2xl">
          <p className="flex items-center gap-2 text-sm font-semibold"><ShieldAlert className="size-4 text-amber-500" />El propietario cambió tus permisos</p>
          <p className="mt-1 text-xs text-muted-foreground">{blocked.length ? `Ahora tienes bloqueado: ${blocked.map((p) => p.label.replace(/^No /, "").toLowerCase()).join(", ")}.` : "Ya no tienes ninguna restricción."}</p>
          <div className="mt-3 flex justify-end"><button type="button" disabled={busy} onClick={() => void ackPerms()} className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">Entendido</button></div>
        </div>
      )}
      {alarm && (
        <div role="alert" className="depof-role-drop depof-police fixed left-1/2 top-3 z-[80] w-[min(26rem,calc(100%-1.5rem))] overflow-hidden rounded-xl bg-red-950 p-4 text-white">
          <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide"><AlertTriangle className="size-5 text-red-400" />Nombre rechazado</p>
          <p className="mt-1 text-sm"><b>{alarm.member_name}</b> rechazó el nombre «{alarm.proposed_name}».</p>
          <span className="absolute bottom-0 left-0 h-1 w-full origin-left">
            <span className="depof-police-bar block h-full w-full" style={{ animation: "depof-police-bar .5s linear infinite, depof-shrink 5s linear forwards", transformOrigin: "left" }} />
          </span>
        </div>
      )}
    </>
  );
}
