import { useEffect, useRef, useState } from "react";
import { EyeOff, MonitorPlay, X } from "lucide-react";
import { metaPath, writeMeta } from "@/lib/depofMeta";

export const PREVIEW_OCULTA_META = "preview-oculta";
export const PREVIEW_OCULTA_PATH = metaPath(PREVIEW_OCULTA_META);

export function ocultaRemovedForOthers(files: { path: string; content: string | null }[]): boolean {
  const row = files.find((f) => f.path === PREVIEW_OCULTA_PATH);
  if (!row?.content) return false;
  try { return (JSON.parse(row.content) as { quitado_para_otros?: unknown }).quitado_para_otros === true; } catch { return false; }
}

export async function removeOcultaForOthers(spaceId: string, owner: string | null) {
  await writeMeta(spaceId, PREVIEW_OCULTA_META, { quitado_para_otros: true, por: owner, at: new Date().toISOString() });
}

type Props = {
  spaceId: string;
  hidden: boolean;
  onToggle: () => void;
  canUse: boolean;
  showRemove: boolean;
  onRemove: () => void;
  removing?: boolean;
};

export function PreviewHideToggle({ spaceId, hidden, onToggle, canUse, showRemove, onRemove, removing }: Props) {
  const key = `depof:preview-oculta-position:${spaceId}`;
  const [position, setPosition] = useState({ x: 6, y: 6 });
  const [dismissed, setDismissed] = useState(false);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const positionRef = useRef(position);
  const moved = useRef(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
          const next = { x: parsed.x, y: parsed.y };
          positionRef.current = next;
          setPosition(next);
        }
      }
    } catch { /* posición predeterminada */ }
  }, [key]);
  useEffect(() => {
    const move = (event: PointerEvent) => {
      const start = drag.current;
      if (!start) return;
      const deltaX = event.clientX - start.x;
      const deltaY = event.clientY - start.y;
      if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) moved.current = true;
      const next = {
        x: Math.max(0, Math.min(window.innerWidth - 52, start.left + deltaX)),
        y: Math.max(0, Math.min(window.innerHeight - 42, start.top + deltaY)),
      };
      positionRef.current = next;
      setPosition(next);
    };
    const end = () => {
      if (!drag.current) return;
      drag.current = null;
      try { localStorage.setItem(key, JSON.stringify(positionRef.current)); } catch { /* */ }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, [key]);
  if ((!canUse && !showRemove) || dismissed) return null;
  return (
    <div className="pointer-events-none absolute z-30 flex items-center gap-1" style={{ left: position.x, top: position.y }}>
      {canUse && (
        <div className="pointer-events-auto flex items-center rounded-md border border-border bg-background/90 shadow-md backdrop-blur">
          <button
            type="button"
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              moved.current = false;
              drag.current = { x: event.clientX, y: event.clientY, left: position.x, top: position.y };
            }}
            onClick={() => { if (!moved.current) onToggle(); }}
            aria-pressed={hidden}
            title="Arrastra para mover. Toca para ocultar o mostrar los controles de la vista previa."
            aria-label="Oculta: arrastrar para mover"
            className={`inline-flex size-7 touch-none items-center justify-center rounded-l-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${hidden ? "bg-zinc-500/35 text-zinc-400 opacity-60 hover:opacity-100" : "text-foreground hover:bg-muted"}`}
          >
            <EyeOff className="size-4" />
          </button>
          <button type="button" onClick={() => setDismissed(true)} aria-label="Cerrar botón Oculta" title="Cerrar" className="inline-flex size-4 items-center justify-center rounded-r-md text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="size-3" />
          </button>
        </div>
      )}
      {showRemove && !hidden && (
        <button type="button" onClick={onRemove} disabled={removing} title="Quitar Oculta de la vista previa para tus colaboradores y los demás (para siempre)" aria-label="Quitar Oculta de la vista previa" className="pointer-events-auto inline-flex h-6 items-center gap-1 rounded-md border border-border bg-background/85 px-1.5 text-[11px] font-medium text-foreground shadow-sm backdrop-blur hover:bg-muted disabled:opacity-50">
          <MonitorPlay className="depof-zoom-breathe size-3.5" />
          <span className="hidden sm:inline">Quitar Oculta</span>
        </button>
      )}
    </div>
  );
}
