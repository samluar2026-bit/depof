import { useEffect, useRef, useState } from "react";
import { Download, FileText, Loader2, Minus, Plus } from "lucide-react";

// Vista previa de PDF con pdf.js: dibuja cada página en el espacio (funciona también en tablets Android,
// donde el navegador no abre PDFs dentro de la página).
export function isPdfFile(path: string) {
  return /\.pdf$/i.test(path);
}

const MAX_PAGES = 100;

function pdfBytes(content: string) {
  const match = content.trim().match(/^data:[^;,]*;base64,([\s\S]+)$/i);
  if (!match) throw new Error("Este PDF se guardó como texto y no se puede abrir. Vuelve a subirlo desde tu dispositivo.");
  const binary = atob(match[1]!);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function PdfPreview({ path, content }: { path: string; content: string }) {
  const pagesRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1);
  const name = path.split("/").pop() ?? "documento.pdf";

  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    const host = pagesRef.current;
    setLoading(true); setError(""); setPages(0);
    if (host) host.replaceChildren();
    void (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
        pdfjs.GlobalWorkerOptions.workerSrc = worker;
        const task = pdfjs.getDocument({ data: pdfBytes(content) });
        destroy = () => { void task.destroy(); };
        const doc = await task.promise;
        if (cancelled || !host) return;
        setPages(doc.numPages);
        const width = Math.max(280, host.clientWidth - 24);
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
          const page = await doc.getPage(n);
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (width / base.width) * zoom });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width * ratio);
          canvas.height = Math.floor(viewport.height * ratio);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.className = "mx-auto mb-3 block bg-white shadow-md";
          canvas.setAttribute("aria-label", `Página ${n}`);
          host.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined }).promise;
          if (n === 1 && !cancelled) setLoading(false);
        }
        if (!cancelled) setLoading(false);
      } catch (cause) {
        if (!cancelled) { setError(cause instanceof Error ? cause.message : "No se pudo abrir el PDF."); setLoading(false); }
      }
    })();
    return () => { cancelled = true; destroy?.(); };
  }, [content, zoom]);

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-background">
      <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2 text-sm">
        <FileText className="size-4 shrink-0 text-primary" />
        <strong className="min-w-0 flex-1 truncate">{name}</strong>
        {pages > 0 && <span className="text-xs text-muted-foreground">{pages} página{pages === 1 ? "" : "s"}</span>}
        <button type="button" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))} className="rounded p-1 hover:bg-muted" aria-label="Alejar"><Minus className="size-4" /></button>
        <span className="w-10 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))} className="rounded p-1 hover:bg-muted" aria-label="Acercar"><Plus className="size-4" /></button>
        {content.startsWith("data:") && <a href={content} download={name} className="rounded p-1 hover:bg-muted" aria-label="Descargar PDF" title="Descargar PDF"><Download className="size-4" /></a>}
      </div>
      <div className="relative min-h-0 flex-1 overflow-auto bg-muted/60 p-3">
        {loading && !error && <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground"><span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Abriendo PDF…</span></div>}
        {error && <div role="alert" className="p-4 text-sm text-destructive">{error}</div>}
        <div ref={pagesRef} />
        {pages > MAX_PAGES && <p className="p-2 text-center text-xs text-muted-foreground">Se muestran las primeras {MAX_PAGES} páginas de {pages}.</p>}
      </div>
    </div>
  );
}
