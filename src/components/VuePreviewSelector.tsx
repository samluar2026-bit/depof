import { useEffect, useRef, useState } from "react";
import { ChevronDown, Grip, SlidersHorizontal } from "lucide-react";
import { DepofLogo } from "@/components/DepofLogo";

type VueVersion = "3.5.48" | "3.6.0-rc.21";

type Props = {
  spaceId: string;
  version: VueVersion;
  onVersionChange: (version: VueVersion) => void;
};

type Position = { x: number; y: number };

export function VuePreviewSelector({ spaceId, version, onVersionChange }: Props) {
  const positionKey = `depof:vue-preview-selector-position:${spaceId}`;
  const opacityKey = `depof:vue-preview-selector-opacity:${spaceId}`;
  const openKey = `depof:vue-preview-selector-open:${spaceId}`;
  const [open, setOpen] = useState(() => {
    try { return typeof window === "undefined" ? true : localStorage.getItem(openKey) !== "0"; } catch { return true; }
  });
  const [closing, setClosing] = useState(false);
  const [position, setPosition] = useState<Position>(() => {
    try {
      const saved = typeof window !== "undefined" ? localStorage.getItem(positionKey) : null;
      const parsed = saved ? JSON.parse(saved) : null;
      return Number.isFinite(parsed?.x) && Number.isFinite(parsed?.y) ? { x: parsed.x, y: parsed.y } : { x: 0, y: 0 };
    } catch { return { x: 0, y: 0 }; }
  });
  const [opacity, setOpacity] = useState(() => {
    try {
      const saved = typeof window !== "undefined" ? Number(localStorage.getItem(opacityKey)) : 88;
      return Number.isFinite(saved) && saved >= 45 && saved <= 100 ? saved : 88;
    } catch { return 88; }
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerX: number; pointerY: number; x: number; y: number } | null>(null);
  const movedRef = useRef(false);
  const closeTimer = useRef<number | null>(null);

  useEffect(() => {
    try { localStorage.setItem(positionKey, JSON.stringify(position)); } catch { /* posición local opcional */ }
  }, [position, positionKey]);

  useEffect(() => {
    try { localStorage.setItem(openKey, open ? "1" : "0"); } catch { /* preferencia local opcional */ }
  }, [open, openKey]);

  useEffect(() => {
    try { localStorage.setItem(opacityKey, String(opacity)); } catch { /* preferencia local opcional */ }
  }, [opacity, opacityKey]);

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const start = dragRef.current;
      const root = rootRef.current;
      const panel = panelRef.current;
      if (!start || !root || !panel) return;
      const dx = event.clientX - start.pointerX;
      const dy = event.clientY - start.pointerY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) movedRef.current = true;
      const maxX = Math.max(-12, root.clientWidth - panel.offsetWidth - 24);
      const minY = -Math.max(0, root.clientHeight - panel.offsetHeight - 24);
      setPosition({
        x: Math.max(-12, Math.min(maxX, start.x + dx)),
        y: Math.max(minY, Math.min(0, start.y + dy)),
      });
    };
    const end = () => { dragRef.current = null; };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, []);

  const minimize = () => {
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, 180);
  };

  const restore = () => {
    setOpen(true);
    setClosing(false);
  };

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0 z-40 overflow-hidden" aria-live="polite">
      {open ? (
        <section
          ref={panelRef}
          role="dialog"
          aria-label="Motor de Vue para la vista previa"
          className={`depof-vue-selector pointer-events-auto absolute bottom-3 left-3 w-[min(21rem,calc(100%_-_1.5rem))] overflow-hidden rounded-xl border border-border/80 bg-background/85 text-foreground shadow-xl backdrop-blur-xl ${closing ? "depof-vue-selector-out" : "depof-vue-selector-in"}`}
          style={{ opacity: opacity / 100, transform: `translate(${position.x}px, ${position.y}px)` }}
        >
          <header
            className="flex cursor-grab touch-none items-center gap-2 border-b border-border/70 px-3 py-2 active:cursor-grabbing"
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              movedRef.current = false;
              dragRef.current = { pointerX: event.clientX, pointerY: event.clientY, x: position.x, y: position.y };
            }}
          >
            <Grip className="size-4 shrink-0 text-muted-foreground" />
            <span className="depof-vue-selector-logo"><DepofLogo className="text-sm tracking-tight" /></span>
            <span className="min-w-0 flex-1 text-xs font-semibold">Vista previa Vue</span>
            <button type="button" onClick={minimize} className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Minimizar selector de Vue" title="Minimizar">
              <ChevronDown className="size-4" />
            </button>
          </header>
          <div className="grid gap-3 p-3">
            <label className="grid gap-1.5 text-xs font-medium">
              Motor de ejecución
              <select
                value={version}
                onChange={(event) => onVersionChange(event.target.value as VueVersion)}
                className="h-9 w-full rounded-md border border-input bg-background/80 px-2 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="3.5.48">Vue 3.5.48 · Estable</option>
                <option value="3.6.0-rc.21">Vue 3.6.0 RC.21 · Experimental</option>
              </select>
            </label>
            {version === "3.6.0-rc.21" && (
              <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                Versión preliminar. Si la vista previa falla, vuelve a Vue 3.5.48. Los archivos del proyecto no se modifican.
              </p>
            )}
            <label className="grid gap-1.5 text-xs font-medium">
              <span className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5"><SlidersHorizontal className="size-3.5" />Transparencia</span>
                <span className="tabular-nums text-muted-foreground">{100 - opacity}%</span>
              </span>
              <input
                aria-label="Transparencia del selector"
                type="range"
                min="45"
                max="100"
                step="5"
                value={opacity}
                onChange={(event) => setOpacity(Number(event.target.value))}
                className="w-full accent-primary"
              />
            </label>
            <p className="text-[10px] text-muted-foreground">Arrastra la barra superior para mover este panel. Al minimizarlo, el icono de Depof permanece abajo.</p>
          </div>
        </section>
      ) : (
        <button
          type="button"
          onClick={restore}
          className="depof-vue-selector-trigger pointer-events-auto absolute bottom-3 left-3 inline-flex size-10 items-center justify-center rounded-full border border-border/80 bg-background/75 text-foreground shadow-lg backdrop-blur-xl transition hover:scale-105 hover:bg-background"
          style={{ opacity: 0.9, transform: `translate(${position.x}px, ${position.y}px)` }}
          aria-label="Abrir selector de Vue"
          title="Abrir selector de Vue"
        >
          <DepofLogo className="text-[11px]" />
        </button>
      )}
    </div>
  );
}
