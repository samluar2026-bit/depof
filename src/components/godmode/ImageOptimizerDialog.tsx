import { useMemo, useState } from "react";
import { ImageDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GodShell, isMeta, type GodFile } from "./Shell";

type Row = { file: GodFile; mime: string; before: number; after?: number; status?: string };
const bytesOf = (dataUrl: string) => Math.round((dataUrl.length - dataUrl.indexOf(",") - 1) * 0.75);
const fmt = (n: number) => n > 1048576 ? `${(n / 1048576).toFixed(2)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

function load(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error("No se pudo leer la imagen")); img.src = src; });
}

// Reduce tamaño y peso manteniendo el mismo formato (así ninguna ruta ni enlace se rompe).
async function optimize(dataUrl: string, mime: string, maxSide: number, quality: number) {
  const img = await load(dataUrl);
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(mime, quality);
}

export function ImageOptimizerDialog({ spaceId, files, onClose, onDone, onStageChanges }: { spaceId: string; files: GodFile[]; onClose: () => void; onDone: () => void; onStageChanges: (operations: { action: "update"; path: string; content: string }[]) => void }) {
  const initial = useMemo<Row[]>(() => files.flatMap((file) => {
    const m = /^data:(image\/(png|jpeg|jpg|webp));base64,/i.exec(file.content ?? "");
    if (file.is_folder || isMeta(file.path) || !m) return [];
    return [{ file, mime: (m[1] ?? "image/png").toLowerCase().replace("jpg", "jpeg"), before: bytesOf(file.content) }];
  }), [files]);
  const [rows, setRows] = useState<Row[]>(initial);
  const [maxSide, setMaxSide] = useState(1920);
  const [quality, setQuality] = useState(0.82);
  const [busy, setBusy] = useState(false);
  const total = rows.reduce((s, r) => s + r.before, 0);
  const saved = rows.reduce((s, r) => s + (r.after !== undefined ? r.before - r.after : 0), 0);

  const run = async () => {
    setBusy(true);
    let changed = false;
    const next = rows.slice();
    for (let i = 0; i < next.length; i++) {
      const r = next[i];
      if (!r) continue;
      try {
        const out = await optimize(r.file.content, r.mime, maxSide, quality);
        const after = bytesOf(out);
        if (after < r.before * 0.95) {
          onStageChanges([{ action: "update", path: r.file.path, content: out }]);
          next[i] = { ...r, after, status: "✅ optimizada" }; changed = true;
        } else next[i] = { ...r, after: r.before, status: "👌 ya estaba bien" };
      } catch (e) { next[i] = { ...r, status: `⚠️ ${e instanceof Error ? e.message : "error"}` }; }
      setRows(next.slice());
    }
    setBusy(false);
    if (changed) onDone();
  };

  return (
    <GodShell title="Optimizador de imágenes" icon={<ImageDown className="size-5 text-sky-500" />} onClose={onClose}>
      {initial.length === 0 ? <p className="text-sm text-muted-foreground">Este espacio no tiene imágenes PNG, JPG o WebP subidas.</p> : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{initial.length} imágenes · {fmt(total)}. Se reducen de tamaño y peso con el mismo formato y nombre, así tu web carga más rápido sin romper nada. Se guarda la versión anterior en el historial.</p>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="space-y-1"><span className="font-medium">Lado máximo</span>
              <select value={maxSide} onChange={(e) => setMaxSide(Number(e.target.value))} className="w-full rounded-md border bg-background px-2 py-1.5" disabled={busy}>{[1280, 1600, 1920, 2560].map((n) => <option key={n} value={n}>{n}px</option>)}</select></label>
            <label className="space-y-1"><span className="font-medium">Calidad {Math.round(quality * 100)}%</span>
              <input type="range" min={0.5} max={0.95} step={0.01} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full" disabled={busy} /></label>
          </div>
          <Button className="w-full" onClick={() => void run()} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <ImageDown className="size-4" />}Optimizar todas</Button>
          {saved > 0 && <p className="rounded-md bg-emerald-500/10 p-2 text-center text-sm font-semibold text-emerald-600">🚀 Ahorraste {fmt(saved)}</p>}
          <ul className="space-y-1 text-xs">
            {rows.map((r) => <li key={r.file.id} className="flex items-center gap-2 rounded border px-2 py-1.5"><span className="min-w-0 flex-1 truncate font-mono">{r.file.path}</span><span className="tabular-nums text-muted-foreground">{fmt(r.before)}{r.after !== undefined && r.after !== r.before ? ` → ${fmt(r.after)}` : ""}</span>{r.status && <span>{r.status}</span>}</li>)}
          </ul>
        </div>
      )}
    </GodShell>
  );
}
