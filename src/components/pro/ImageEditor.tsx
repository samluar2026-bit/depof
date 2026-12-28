import { useEffect, useRef, useState } from "react";
import { Circle, Eraser, FlipHorizontal, ImagePlus, Minus, Pencil, RotateCw, Save, Square, Type, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isImageFile, logActivity, saveProjectFile } from "@/lib/depofMeta";
import type { ProContext } from "./types";

type Tool = "lapiz" | "borrador" | "linea" | "rect" | "circulo" | "texto";
const TOOLS: { id: Tool; label: string; icon: typeof Pencil }[] = [
  { id: "lapiz", label: "Lápiz", icon: Pencil }, { id: "borrador", label: "Borrador", icon: Eraser }, { id: "linea", label: "Línea", icon: Minus },
  { id: "rect", label: "Rectángulo", icon: Square }, { id: "circulo", label: "Círculo", icon: Circle }, { id: "texto", label: "Texto", icon: Type },
];
const FILTERS: { id: string; label: string; css: string }[] = [
  { id: "gris", label: "Blanco y negro", css: "grayscale(1)" }, { id: "sepia", label: "Sepia", css: "sepia(1)" },
  { id: "brillo", label: "+ Brillo", css: "brightness(1.15)" }, { id: "contraste", label: "+ Contraste", css: "contrast(1.2)" },
  { id: "saturar", label: "+ Color", css: "saturate(1.4)" }, { id: "desenfocar", label: "Desenfocar", css: "blur(2px)" }, { id: "invertir", label: "Invertir", css: "invert(1)" },
];

export function ImageEditor({ ctx }: { ctx: ProContext }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const history = useRef<ImageData[]>([]);
  const drag = useRef<{ x: number; y: number; snap: ImageData } | null>(null);
  const [tool, setTool] = useState<Tool>("lapiz");
  const [color, setColor] = useState("#22c55e");
  const [size, setSize] = useState(6);
  const [fill, setFill] = useState(false);
  const [dims, setDims] = useState({ w: 800, h: 500 });
  const [name, setName] = useState("imagen.png");
  const [status, setStatus] = useState("");
  const images = ctx.files.filter((f) => isImageFile(f) && !f.content.startsWith("data:image/svg"));

  const context = () => canvasRef.current?.getContext("2d", { willReadFrequently: true }) ?? null;
  const pushHistory = () => {
    const c = canvasRef.current; const g = context();
    if (!c || !g) return;
    history.current = [...history.current.slice(-19), g.getImageData(0, 0, c.width, c.height)];
  };
  const blank = (w = dims.w, h = dims.h, bg = "#ffffff") => {
    const c = canvasRef.current; const g = context();
    if (!c || !g) return;
    c.width = w; c.height = h; setDims({ w, h });
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    history.current = [];
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { blank(); }, []);

  const loadSrc = (src: string, fileName?: string) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
      const c = canvasRef.current; const g = context();
      if (!c || !g) return;
      c.width = w; c.height = h; setDims({ w, h });
      g.clearRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
      history.current = [];
      if (fileName) setName(fileName.replace(/\.[^.]+$/, "") + ".png");
    };
    img.onerror = () => setStatus("No se pudo abrir la imagen.");
    img.src = src;
  };
  const openDevice = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setStatus("Elige un archivo de imagen."); return; }
    const reader = new FileReader();
    reader.onload = () => loadSrc(String(reader.result), file.name);
    reader.readAsDataURL(file);
  };

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current as HTMLCanvasElement;
    const rect = c.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * c.width, y: ((event.clientY - rect.top) / rect.height) * c.height };
  };
  const style = (g: CanvasRenderingContext2D) => {
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = size; g.lineCap = "round"; g.lineJoin = "round";
    g.globalCompositeOperation = "source-over";
  };
  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const g = context(); const c = canvasRef.current;
    if (!g || !c) return;
    const p = point(event);
    pushHistory();
    if (tool === "texto") {
      const text = prompt("Texto");
      if (text) { style(g); g.font = `bold ${Math.max(12, size * 4)}px system-ui, sans-serif`; g.fillText(text, p.x, p.y); }
      return;
    }
    c.setPointerCapture(event.pointerId);
    drag.current = { x: p.x, y: p.y, snap: g.getImageData(0, 0, c.width, c.height) };
    if (tool === "lapiz" || tool === "borrador") { style(g); if (tool === "borrador") g.strokeStyle = "#ffffff"; g.beginPath(); g.moveTo(p.x, p.y); }
  };
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const g = context(); const d = drag.current;
    if (!g || !d) return;
    const p = point(event);
    if (tool === "lapiz" || tool === "borrador") { g.lineTo(p.x, p.y); g.stroke(); return; }
    g.putImageData(d.snap, 0, 0); style(g); g.beginPath();
    if (tool === "linea") { g.moveTo(d.x, d.y); g.lineTo(p.x, p.y); g.stroke(); }
    if (tool === "rect") { if (fill) g.fillRect(d.x, d.y, p.x - d.x, p.y - d.y); else g.strokeRect(d.x, d.y, p.x - d.x, p.y - d.y); }
    if (tool === "circulo") { g.ellipse((d.x + p.x) / 2, (d.y + p.y) / 2, Math.abs(p.x - d.x) / 2, Math.abs(p.y - d.y) / 2, 0, 0, Math.PI * 2); if (fill) g.fill(); else g.stroke(); }
  };
  const up = () => { drag.current = null; };
  const undo = () => { const g = context(); const last = history.current.pop(); const c = canvasRef.current; if (g && last && c) { c.width = last.width; c.height = last.height; setDims({ w: last.width, h: last.height }); g.putImageData(last, 0, 0); } };

  const transform = (draw: (g: CanvasRenderingContext2D, src: HTMLCanvasElement, w: number, h: number) => void, w?: number, h?: number) => {
    const c = canvasRef.current; const g = context();
    if (!c || !g) return;
    pushHistory();
    const copy = document.createElement("canvas"); copy.width = c.width; copy.height = c.height;
    copy.getContext("2d")?.drawImage(c, 0, 0);
    const nw = w ?? c.width, nh = h ?? c.height;
    c.width = nw; c.height = nh; setDims({ w: nw, h: nh });
    draw(g, copy, nw, nh);
  };
  const applyFilter = (css: string) => transform((g, src) => { g.filter = css; g.drawImage(src, 0, 0); g.filter = "none"; });
  const rotate = () => transform((g, src, w, h) => { g.translate(w, 0); g.rotate(Math.PI / 2); g.drawImage(src, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); void h; }, canvasRef.current?.height, canvasRef.current?.width);
  const flip = () => transform((g, src, w) => { g.translate(w, 0); g.scale(-1, 1); g.drawImage(src, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); });
  const resize = () => {
    const value = prompt("Nuevo tamaño (ancho x alto)", `${dims.w}x${dims.h}`);
    const m = value?.match(/^(\d{2,4})\s*[x×]\s*(\d{2,4})$/);
    if (!m) return;
    const w = Math.min(4000, Number(m[1])), h = Math.min(4000, Number(m[2]));
    transform((g, src) => g.drawImage(src, 0, 0, w, h), w, h);
  };

  const save = async () => {
    const c = canvasRef.current;
    if (!c || !ctx.canEdit) return;
    const clean = name.trim().replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/\.[^.]+$/, "") || "imagen";
    const path = `public/assets/${clean}.png`;
    const data = c.toDataURL("image/png");
    if (data.length > 7_000_000) { setStatus("La imagen es demasiado grande. Redúcela antes de guardar."); return; }
    try {
      await saveProjectFile(ctx.spaceId, ctx.files, path, data, ctx.stageChanges);
      void logActivity(ctx.spaceId, ctx.userName, "guardó una imagen editada", path);
      await ctx.reload();
      setStatus(`🟢 Guardada en ${path}. Úsala con <img src="/assets/${clean}.png">`);
    } catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo guardar."); }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1">
        <Button size="sm" variant="outline" onClick={() => { const v = prompt("Tamaño del lienzo nuevo (ancho x alto)", "800x500"); const m = v?.match(/^(\d{2,4})\s*[x×]\s*(\d{2,4})$/); if (m) blank(Math.min(4000, Number(m[1])), Math.min(4000, Number(m[2]))); }}>Nuevo</Button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { openDevice(e.target.files?.[0]); e.target.value = ""; }} />
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}><ImagePlus />Abrir del dispositivo</Button>
        {images.length > 0 && (
          <select onChange={(e) => { const f = images.find((i) => i.path === e.target.value); if (f) loadSrc(f.content, f.path.split("/").pop()); e.target.value = ""; }} defaultValue="" className="rounded border bg-background px-2 py-1 text-sm">
            <option value="" disabled>Abrir imagen del espacio…</option>
            {images.map((f) => <option key={f.path} value={f.path}>{f.path}</option>)}
          </select>
        )}
        <span className="text-xs tabular-nums text-muted-foreground">{dims.w}×{dims.h}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {TOOLS.map((t) => { const Icon = t.icon; return <Button key={t.id} size="icon" variant={tool === t.id ? "default" : "outline"} className="size-8" onClick={() => setTool(t.id)} title={t.label} aria-label={t.label}><Icon /></Button>; })}
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-10 cursor-pointer rounded border bg-transparent" aria-label="Color" />
        <input type="range" min={1} max={40} value={size} onChange={(e) => setSize(Number(e.target.value))} aria-label="Grosor" className="w-24" />
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={fill} onChange={(e) => setFill(e.target.checked)} />Relleno</label>
        <Button size="icon" variant="outline" className="size-8" onClick={undo} title="Deshacer" aria-label="Deshacer"><Undo2 /></Button>
        <Button size="icon" variant="outline" className="size-8" onClick={rotate} title="Girar 90°" aria-label="Girar"><RotateCw /></Button>
        <Button size="icon" variant="outline" className="size-8" onClick={flip} title="Voltear" aria-label="Voltear"><FlipHorizontal /></Button>
        <Button size="sm" variant="outline" onClick={resize}>Redimensionar</Button>
      </div>
      <div className="flex flex-wrap gap-1">{FILTERS.map((f) => <Button key={f.id} size="sm" variant="secondary" className="h-7 text-xs" onClick={() => applyFilter(f.css)}>{f.label}</Button>)}</div>
      <div className="overflow-auto rounded-lg border bg-[repeating-conic-gradient(#8882_0_25%,transparent_0_50%)] bg-[length:20px_20px] p-2">
        <canvas ref={canvasRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="mx-auto block max-h-[55vh] max-w-full touch-none cursor-crosshair bg-white shadow" />
      </div>
      {ctx.canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} className="rounded border bg-background px-2 py-1 text-sm" aria-label="Nombre de la imagen" />
          <Button size="sm" onClick={() => void save()}><Save />Guardar en public/assets/</Button>
        </div>
      ) : <p className="text-xs text-muted-foreground">Puedes dibujar, pero solo el dueño y los colaboradores pueden guardar en el espacio.</p>}
      {status && <p className="text-sm">{status}</p>}
    </div>
  );
}
