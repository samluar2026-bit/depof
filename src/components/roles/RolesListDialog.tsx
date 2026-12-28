import { Tag, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { MemberRole } from "@/lib/spaceRoles";

/** Botón «Roles» siempre visible para el dueño: lista a los colaboradores y abre su rol y permisos. */
export function RolesListDialog({ open, onClose, collaborators, roleOf, onPick }: {
  open: boolean; onClose: () => void; collaborators: { id: string; user_name: string }[];
  roleOf: (user: string) => MemberRole | undefined; onPick: (user: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Tag className="size-5 text-primary" />Roles del espacio</DialogTitle>
          <DialogDescription>Ponle a cada colaborador un nombre de rol (lo debe aceptar) y elige sus permisos.</DialogDescription>
        </DialogHeader>
        {collaborators.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted-foreground"><Users className="size-8" />Aún no tienes colaboradores. Invita a alguien y aquí podrás darle un rol.</div>
        ) : (
          <ul className="grid gap-2">
            {collaborators.map((m) => {
              const role = roleOf(m.user_name);
              return (
                <li key={m.id} className="flex items-center gap-2 rounded-md border p-2">
                  <span className="min-w-0 flex-1 truncate font-medium">{m.user_name}</span>
                  {role?.role_name && <span className="rounded-full bg-primary/15 px-2 text-xs font-semibold text-primary">{role.role_name}</span>}
                  {role?.status === "pending" && <span className="text-xs text-muted-foreground">(pendiente)</span>}
                  <Button size="sm" variant="outline" onClick={() => { onClose(); onPick(m.user_name); }}><Tag className="size-3" />Rol</Button>
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
