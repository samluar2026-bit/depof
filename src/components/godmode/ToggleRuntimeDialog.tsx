import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GodShell, type GodFile } from "./Shell";
import { deleteSpaceFile, writeTextFile } from "./files";

// Activa o quita un script de Depof dentro del espacio (accesibilidad, buscador…).
export function ToggleRuntimeDialog({ title, icon, path, build, description, extra, spaceId, files, onClose, onDone, refreshLabel }: {
  title: string; icon: ReactNode; path: string; build: () => string; description: ReactNode; extra?: ReactNode; refreshLabel?: string;
  spaceId: string; files: GodFile[]; onClose: () => void; onDone: () => void;
}) {
  const on = files.some((f) => f.path === path);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const act = async (enable: boolean) => {
    setBusy(true); setMsg("");
    try {
      if (enable) await writeTextFile(spaceId, path, build()); else await deleteSpaceFile(spaceId, path);
      setMsg(enable ? "✅ Listo. Ya está en tu web (vista previa y al publicar)." : "Quitado de tu web.");
      onDone();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Error"); } finally { setBusy(false); }
  };
  return (
    <GodShell title={title} icon={icon} onClose={onClose}>
      <div className="space-y-4">
        <div className={`rounded-md border p-3 text-sm ${on ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}><b>{on ? "🟢 Activado" : "⚪ Desactivado"}</b><span className="ml-2 font-mono text-xs text-muted-foreground">{path}</span></div>
        <div className="text-sm text-muted-foreground">{description}</div>
        {extra}
        {msg && <p className="text-sm">{msg}</p>}
        <div className="flex gap-2">
          <Button className="flex-1" disabled={busy} onClick={() => void act(true)}>{busy && <Loader2 className="size-4 animate-spin" />}{on ? (refreshLabel ?? "Actualizar") : "Activar"}</Button>
          {on && <Button variant="outline" disabled={busy} onClick={() => void act(false)}>Quitar</Button>}
        </div>
      </div>
    </GodShell>
  );
}
