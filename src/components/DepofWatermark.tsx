// Depof · Marca de agua en la vista previa del espacio y su panel para crearla o quitarla (Plan Pro).
import { useCallback, useEffect, useRef, useState } from "react";
import { Crown, ImagePlus, Loader2, RotateCcw, Stamp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { defaultWatermark, defaultWatermarkText, WATERMARK_TEXT_MAX, type Watermark } from "@/lib/depofWatermark";

async function readWatermark(spaceId: string): Promise<Watermark> {
  const res = await fetch(`/api/public/watermark?space_id=${encodeURIComponent(spaceId)}`, { cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || "No se pudo leer la marca de agua.");
  return body as Watermark;
}

/** Marca de agua actual del espacio (la que ven todos). */
export function useWatermark(spaceId: string, owner: string | undefined) {
  const [wm, setWm] = useState<Watermark | null>(null);
  const refresh = useCallback(async () => {
    try { setWm(await readWatermark(spaceId)); } catch { setWm((cur) => cur ?? (owner ? defaultWatermark(owner) : null)); }
  }, [spaceId, owner]);
  useEffect(() => { void refresh(); }, [refresh]);
  // Si un colaborador la cambia, los demás la ven al volver a la pestaña.
  useEffect(() => {
    const onFocus = () => { void refresh(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);
  return { wm, setWm, refresh };
}

/** Marca de agua discreta abajo a la derecha de la vista previa. Tocar el icono abre el panel. */
export function WatermarkBadge({ wm, onOpen }: { wm: Watermark | null; onOpen: () => void }) {
  const [dismissed, setDismissed] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  if (!wm?.show || dismissed) return null;
  return (
    <div
      className="pointer-events-none absolute bottom-2.5 right-5 z-10 flex max-w-[calc(100%-66px)]"
      style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest("button")) return;
        drag.current = { x: event.clientX, y: event.clientY, startX: offset.x, startY: offset.y };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        setOffset({
          x: drag.current.startX + event.clientX - drag.current.x,
          y: drag.current.startY + event.clientY - drag.current.y,
        });
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    >
      <div className="pointer-events-auto flex min-w-0 touch-none select-none cursor-grab items-center gap-1.5 rounded-full border border-white/10 bg-[rgba(9,12,16,.78)] py-1 pl-1 pr-1.5 text-[11px] font-medium leading-tight text-[#e8fff4] opacity-85 shadow-md backdrop-blur transition-opacity hover:opacity-100">
        <button type="button" onClick={onOpen} className="shrink-0 rounded-[5px] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary" title="Marca de agua" aria-label="Cambiar la marca de agua">
          <img src={wm.icon} alt="" className="size-[18px] rounded-[5px] object-cover" />
        </button>
        <span className="truncate" title={wm.text}>{wm.text}</span>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="ml-0.5 flex size-7 shrink-0 touch-manipulation items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-white/80 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/50"
          title="Cerrar marca de agua"
          aria-label="Cerrar marca de agua"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}

/** Reduce la imagen a 96 px para que la marca de agua cargue al instante. */
function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\//.test(file.type)) { reject(new Error("Elige una imagen.")); return; }
    if (file.size > 8 * 1024 * 1024) { reject(new Error("La imagen pesa demasiado (máx. 8 MB).")); return; }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.onload = () => {
      const src = String(reader.result);
      if (file.type === "image/svg+xml") { if (src.length > 200_000) reject(new Error("El SVG es demasiado grande.")); else resolve(src); return; }
      const img = new Image();
      img.onerror = () => reject(new Error("No se pudo abrir la imagen."));
      img.onload = () => {
        const size = 96;
        const canvas = document.createElement("canvas");
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) { reject(new Error("Tu navegador no pudo preparar la imagen.")); return; }
        const s = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function WatermarkDialog({ spaceId, userName, ownerName, canEdit, wm, onSaved, onClose }: {
  spaceId: string; userName: string | null; ownerName: string; canEdit: boolean; wm: Watermark | null;
  onSaved: (wm: Watermark) => void; onClose: () => void;
}) {
  const current = wm ?? defaultWatermark(ownerName);
  const [text, setText] = useState(current.custom ? current.text : "");
  const [icon, setIcon] = useState<string | null>(current.custom && current.icon.startsWith("data:") ? current.icon : null);
  const [hidden, setHidden] = useState(!current.show);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose]);

  const pro = current.pro;
  const editable = canEdit && pro && !!userName;
  const previewText = text.trim() || defaultWatermarkText(ownerName);
  const previewIcon = icon ?? defaultWatermark(ownerName).icon;

  const send = async (body: Record<string, unknown>) => {
    setBusy(true); setError(""); setSaved(false);
    try {
      const res = await fetch("/api/public/watermark", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ space_id: spaceId, user_name: userName, ...body }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out?.error || "No se pudo guardar la marca de agua.");
      onSaved(out as Watermark);
      setSaved(true);
      return out as Watermark;
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar."); return null; }
    finally { setBusy(false); }
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    try { setIcon(await shrinkImage(file)); } catch (e) { setError(e instanceof Error ? e.message : "No se pudo usar la imagen."); }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3" role="dialog" aria-modal="true" aria-label="Marca de agua">
      <div className="relative flex max-h-[90dvh] w-full max-w-md flex-col overflow-y-auto rounded-lg border bg-background shadow-lg">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <Stamp className="size-5 text-primary" />
          <h2 className="font-semibold">Marca de agua</h2>
          {pro && <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-primary"><Crown className="size-3" />Pro</span>}
          <button type="button" onClick={onClose} className="ml-auto rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
        </div>
        <div className="space-y-4 p-4">
          <div className="rounded-md border bg-muted/40 p-3">
            <p className="mb-2 text-xs text-muted-foreground">Así se ve abajo a la derecha de tu web:</p>
            {hidden && editable
              ? <p className="text-sm text-muted-foreground">Sin marca de agua.</p>
              : <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/10 bg-[rgba(9,12,16,.78)] py-1 pl-1 pr-2.5 text-[11px] font-medium text-[#e8fff4]">
                  <img src={editable ? previewIcon : current.icon} alt="" className="size-[18px] shrink-0 rounded-[5px] object-cover" />
                  <span className="truncate">{editable ? previewText : current.text}</span>
                </div>}
          </div>

          {!pro && (
            <div className="space-y-2 text-sm">
              <p>En el Plan Free todas las webs llevan la marca «Creado por {ownerName} · desarrollado por Depof», en la vista previa, al publicar y al publicar con servidor.</p>
              <p className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/10 p-3 text-primary"><Crown className="mt-0.5 size-4 shrink-0" />Con el Plan Pro desbloquearás crear tu propia marca de agua (texto e icono) y quitarla de la vista previa y de tus webs publicadas.</p>
              <p className="text-xs text-muted-foreground">Consigue el Plan Pro en Planes, desde el inicio de Depof. Lo necesita el creador del espacio.</p>
            </div>
          )}

          {pro && !canEdit && <p className="text-sm text-muted-foreground">Solo el creador y los colaboradores aprobados pueden cambiar la marca de agua de este espacio.</p>}

          {editable && (
            <>
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Texto</span>
                <input value={text} maxLength={WATERMARK_TEXT_MAX} onChange={(e) => setText(e.target.value)} placeholder={defaultWatermarkText(ownerName)} disabled={hidden} className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary disabled:opacity-50" />
                <span className="block text-right text-xs text-muted-foreground">{text.length}/{WATERMARK_TEXT_MAX}</span>
              </label>
              <div className="space-y-1 text-sm">
                <span className="font-medium">Icono</span>
                <div className="flex flex-wrap items-center gap-2">
                  <img src={previewIcon} alt="" className="size-9 rounded-md border object-cover" />
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
                  <Button type="button" variant="outline" size="sm" disabled={hidden} onClick={() => fileRef.current?.click()}><ImagePlus />Adjuntar icono</Button>
                  {icon && <Button type="button" variant="ghost" size="sm" disabled={hidden} onClick={() => setIcon(null)}>Usar el de Depof</Button>}
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} className="size-4 accent-[hsl(var(--primary))]" />
                Quitar la marca de agua de la vista previa y de la web publicada
              </label>
              <div className="flex gap-2">
                <Button className="flex-1" disabled={busy} onClick={() => void send({ text, icon: icon ?? "", hidden })}>{busy ? <><Loader2 className="animate-spin" />Guardando…</> : "Guardar"}</Button>
                <Button variant="outline" disabled={busy} onClick={async () => { const out = await send({ reset: true }); if (out) { setText(""); setIcon(null); setHidden(false); } }} title="Volver a la marca de Depof"><RotateCcw />Restablecer</Button>
              </div>
              {saved && <p role="status" className="text-sm text-green-600">Guardada para siempre. Ya se ve en la vista previa, en tu web publicada y en las publicadas con servidor.</p>}
            </>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
      </div>
    </div>
  );
}
