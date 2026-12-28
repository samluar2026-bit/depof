import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ROLE_PERMISSIONS, rolesAction, type MemberRole, type RolePermissions } from "@/lib/spaceRoles";

// El dueño pone un nombre de rol (el colaborador debe aceptarlo) y sus permisos.
export function RoleDialog({ open, onClose, spaceId, owner, member, role, onChanged }: {
  open: boolean; onClose: () => void; spaceId: string; owner: string; member: string; role: MemberRole | undefined; onChanged: () => void;
}) {
  const [roleName, setRoleName] = useState("");
  const [perms, setPerms] = useState<RolePermissions>({});
  const [busy, setBusy] = useState<"name" | "perms" | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { if (open) { setRoleName(role?.status === "pending" ? role.proposed_name ?? "" : role?.role_name ?? ""); setPerms(role?.permissions ?? {}); setMsg(""); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const propose = async () => {
    const value = roleName.trim().replace(/\s+/g, " ");
    if (!value) return;
    if (!confirm(`${member} debe aceptar el nombre «${value}». Le llegará un aviso para aceptarlo o rechazarlo. ¿Enviar?`)) return;
    setBusy("name"); setMsg("");
    try { await rolesAction({ action: "propose", spaceId, user: owner, member, roleName: value }); setMsg(`Enviado. Esperando que ${member} acepte «${value}».`); onChanged(); }
    catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  };
  const savePerms = async () => {
    setBusy("perms"); setMsg("");
    try { await rolesAction({ action: "set_permissions", spaceId, user: owner, member, permissions: perms }); setMsg(`Permisos guardados. ${member} recibirá un aviso.`); onChanged(); }
    catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Tag className="size-5 text-primary" />Rol de {member}</DialogTitle>
          <DialogDescription>
            {role?.status === "accepted" && role.role_name ? <>Rol actual: <b>{role.role_name}</b></> : role?.status === "pending" ? <>Esperando que acepte «{role.proposed_name}»</> : role?.status === "rejected" ? "Rechazó el último nombre." : "Todavía no tiene rol."}
          </DialogDescription>
        </DialogHeader>
        <section className="space-y-2">
          <label htmlFor="role-name" className="text-sm font-medium">Nombre del rol</label>
          <div className="flex gap-2">
            <input id="role-name" value={roleName} maxLength={30} onChange={(e) => setRoleName(e.target.value)} placeholder="Ej.: Diseñador, Moderador…" className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm" />
            <Button onClick={() => void propose()} disabled={!roleName.trim() || busy !== null}>{busy === "name" ? <Loader2 className="size-4 animate-spin" /> : null}Enviar</Button>
          </div>
          <p className="flex items-start gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />El colaborador debe aceptar este nombre. Si lo rechaza, te llegará un aviso.</p>
        </section>
        <section className="space-y-2 border-t pt-3">
          <h3 className="text-sm font-medium">Permisos</h3>
          {ROLE_PERMISSIONS.map((p) => (
            <label key={p.key} className="flex cursor-pointer items-start gap-2 rounded-md border p-2 text-sm hover:bg-muted/50">
              <input type="checkbox" className="mt-1" checked={perms[p.key] === true} onChange={(e) => setPerms((c) => ({ ...c, [p.key]: e.target.checked }))} />
              <span><span className="font-medium">{p.label}</span><span className="block text-xs text-muted-foreground">{p.hint}</span></span>
            </label>
          ))}
          <Button variant="secondary" className="w-full" onClick={() => void savePerms()} disabled={busy !== null}>{busy === "perms" ? <Loader2 className="size-4 animate-spin" /> : null}Guardar permisos</Button>
          <p className="text-xs text-muted-foreground">Los permisos se aplican al momento y el colaborador siempre recibe un aviso.</p>
        </section>
        {msg && <p className="text-sm" role="status">{msg}</p>}
      </DialogContent>
    </Dialog>
  );
}
