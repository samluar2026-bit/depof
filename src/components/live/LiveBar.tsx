import { useEffect, useRef, useState } from "react";
import { Radio, Users } from "lucide-react";
import type { LivePeer, RemoteDraft } from "./useLiveCollab";

const initials = (n: string) => n.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";

/** Avatares de quién está en el espacio ahora mismo. */
export function LiveAvatars({ peers, connected }: { peers: LivePeer[]; connected: boolean }) {
  if (!connected && !peers.length) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border bg-muted px-1.5 py-1 text-xs" title={peers.length ? peers.map((p) => `${p.name} · ${p.path || "sin archivo"}${p.typing ? " (escribiendo…)" : ""}`).join("\n") : "Nadie más en este espacio ahora mismo"} aria-label={`${peers.length} personas más en el espacio`}>
      <Users className="size-3.5 text-primary" />
      <span className="flex -space-x-1.5">
        {peers.slice(0, 5).map((p) => (
          <span key={p.key} className={`grid size-5 place-items-center rounded-full border-2 border-background text-[9px] font-bold text-white ${p.typing ? "animate-pulse" : ""}`} style={{ background: p.color }}>{initials(p.name)}</span>
        ))}
      </span>
      {peers.length > 5 && <span>+{peers.length - 5}</span>}
      {!peers.length && <span className="text-muted-foreground">Solo tú</span>}
    </span>
  );
}

/** Aviso encima del editor cuando otra persona tiene abierto el mismo archivo. */
export function LiveFileBanner({ samePath, remote, currentDraft, canEdit, onApply, onDismiss }: {
  samePath: LivePeer[]; remote: RemoteDraft | null; currentDraft: string; canEdit: boolean;
  onApply: (content: string) => void; onDismiss: () => void;
}) {
  const [follow, setFollow] = useState(false);
  const lastLocalEdit = useRef(Date.now());
  const prevDraft = useRef(currentDraft);
  useEffect(() => { if (currentDraft !== prevDraft.current) { prevDraft.current = currentDraft; lastLocalEdit.current = Date.now(); } }, [currentDraft]);
  // Modo «Seguir en vivo»: aplica lo que escribe la otra persona si tú no has tecleado en 1,5 s.
  useEffect(() => {
    if (!follow || !remote || remote.content === currentDraft) return;
    if (Date.now() - lastLocalEdit.current < 1500 && canEdit) return;
    prevDraft.current = remote.content;
    onApply(remote.content);
  }, [follow, remote, currentDraft, canEdit, onApply]);
  if (!samePath.length && !remote) return null;
  const pending = remote && remote.content !== currentDraft;
  const who = samePath.map((p) => p.name).join(", ") || remote?.name;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-primary/5 px-2 py-1.5 text-xs" role="status">
      <Radio className="size-3.5 animate-pulse text-primary" />
      <span className="min-w-0 flex-1">
        <b>{who}</b> {samePath.some((p) => p.typing) ? "está escribiendo en este archivo…" : "también tiene abierto este archivo."}
        {pending && !follow && <span className="text-muted-foreground"> Hay cambios suyos sin traer.</span>}
      </span>
      {pending && !follow && <button type="button" className="rounded border px-2 py-0.5 font-medium hover:bg-muted" onClick={() => { if (!canEdit || window.confirm(`¿Traer la versión de ${remote!.name}? Tu texto sin guardar en este archivo se reemplaza.`)) { onApply(remote!.content); onDismiss(); } }}>Traer sus cambios</button>}
      <label className="inline-flex cursor-pointer items-center gap-1"><input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />Seguir en vivo</label>
    </div>
  );
}
