// Tarjeta de imagen generada por Def / Depof AI: animación mientras se genera, vista previa grande,
// pantalla completa al tocarla y botones Descargar / Guardar debajo.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { downloadImage, type AiImage } from "@/lib/depofImages";

type Props = {
  image: AiImage;
  /** Guardar: lo decide quien usa la tarjeta (en un espacio, en Cambios…). */
  onSave?: (image: AiImage) => Promise<string | void>;
  saveLabel?: string;
  dark?: boolean;
};

export function GeneratedImageCard({ image, onSave, saveLabel = "Guardar", dark = true }: Props) {
  const [state, setState] = useState<"loading" | "wait" | "ready" | "error">("loading");
  const [retry, setRetry] = useState(0);
  const [wait, setWait] = useState(0);
  const [blobUrl, setBlobUrl] = useState("");
  const [shown, setShown] = useState(false);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState<"" | "download" | "save">("");
  const [note, setNote] = useState("");

  // Se pide con fetch (no con <img>) para detectar el límite gratis de Pollinations (402/429 + Retry-After)
  // y reintentar solo, en vez de mostrar su imagen de aviso.
  useEffect(() => {
    let alive = true;
    let objectUrl = "";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    const load = async (attempt: number) => {
      setState("loading"); setShown(false);
      try {
        const response = await fetch(image.url, { signal: controller.signal });
        if (!alive) return;
        if ((response.status === 402 || response.status === 429 || response.status === 503) && attempt < 6) {
          let seconds = Math.min(90, Math.max(3, Number(response.headers.get("retry-after")) || 20));
          setState("wait"); setWait(seconds);
          const tick = () => { if (!alive) return; seconds -= 1; setWait(seconds); if (seconds <= 0) void load(attempt + 1); else timer = setTimeout(tick, 1000); };
          timer = setTimeout(tick, 1000);
          return;
        }
        const type = response.headers.get("content-type") || "";
        if (!response.ok || !type.startsWith("image/")) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        if (!alive) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      } catch { if (alive && !controller.signal.aborted) setState("error"); }
    };
    void load(0);
    return () => { alive = false; controller.abort(); if (timer) clearTimeout(timer); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [image.url, retry]);
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);
  const src = blobUrl;

  const run = async (kind: "download" | "save") => {
    setBusy(kind); setNote("");
    try {
      if (kind === "download") { await downloadImage({ ...image, url: src }); setNote("Descargada ✓"); }
      else if (onSave) setNote((await onSave({ ...image, url: src })) || "Guardada ✓");
    } catch (e) { setNote(e instanceof Error ? e.message : "No se pudo completar."); }
    finally { setBusy(""); }
  };

  const muted = dark ? "text-white/55" : "text-muted-foreground";
  const btn = dark
    ? "flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm font-semibold text-white/85 hover:bg-white/10 disabled:opacity-40"
    : "flex-1 rounded-lg border bg-background px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-40";

  const actions = (
    <div className="mt-2 flex gap-2">
      <button type="button" className={btn} disabled={state !== "ready" || !!busy} onClick={() => void run("download")}>
        {busy === "download" ? "Descargando…" : "⬇ Descargar"}
      </button>
      {onSave && <button type="button" className={btn} disabled={state !== "ready" || !!busy} onClick={() => void run("save")}>
        {busy === "save" ? "Guardando…" : `💾 ${saveLabel}`}
      </button>}
    </div>
  );

  return (
    <figure className="dpi-in my-3 w-full max-w-md">
      <button type="button" onClick={() => state === "ready" && setFull(true)} aria-label={state === "ready" ? `Ver ${image.name} en grande` : "Generando imagen"}
        className={`relative block aspect-square w-full overflow-hidden rounded-2xl border ${dark ? "border-white/10 bg-[#12131a]" : "bg-muted"} ${state === "ready" ? "cursor-zoom-in" : "cursor-wait"}`}>
        {state !== "ready" && (
          <span className="absolute inset-0 grid place-items-center" aria-live="polite">
            <span className="dpi-aurora absolute inset-0" />
            <span className="dpi-grid absolute inset-0" />
            <span className="dpi-scan absolute inset-x-0 h-1/3" />
            <span className="relative flex flex-col items-center gap-3 px-6 text-center">
              <span className="dpi-orb grid size-14 place-items-center rounded-full">
                <svg viewBox="0 0 24 24" className="size-7 text-white" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></svg>
              </span>
              {state === "wait"
                ? <><span className="dpi-shimmer text-sm font-semibold">En cola del generador gratis<span className="dpi-dots" /></span>
                    <span className="text-xs text-white/65">Empiezo en {wait} s · 1 imagen gratis cada ~45 s</span></>
                : state === "loading"
                ? <><span className="dpi-shimmer text-sm font-semibold">Generando imagen<span className="dpi-dots" /></span>
                    <span className="line-clamp-2 max-w-[90%] text-xs text-white/60">{image.caption || image.prompt}</span></>
                : <><span className="text-sm font-semibold text-rose-200">No se pudo generar la imagen</span>
                    <span onClick={(e) => { e.stopPropagation(); setRetry((r) => r + 1); }} className="rounded-lg border border-white/20 px-3 py-1 text-xs text-white/85 hover:bg-white/10">Reintentar</span></>}
            </span>
          </span>
        )}
        {src && <img src={src} alt={image.caption || image.prompt} decoding="async"
          onLoad={() => { setState("ready"); requestAnimationFrame(() => setShown(true)); }} onError={() => setState("error")}
          className={`size-full object-cover transition-all duration-1000 ease-out ${shown ? "scale-100 opacity-100 blur-0" : "scale-105 opacity-0 blur-xl"}`} />}
      </button>
      <figcaption className={`mt-2 flex items-center gap-2 text-xs ${muted}`}>
        <span className="min-w-0 flex-1 truncate font-medium">{image.caption || image.name}</span>
        {note && <span className="shrink-0">{note}</span>}
      </figcaption>
      {actions}

      {full && typeof document !== "undefined" && createPortal(
        <div className="dpi-fade fixed inset-0 z-[100] flex flex-col bg-black/90 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-label={image.name} onClick={() => setFull(false)}>
          <div className="flex shrink-0 items-center gap-2 text-white">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{image.caption || image.name}</span>
            <button type="button" onClick={() => setFull(false)} className="rounded-lg border border-white/20 px-3 py-1.5 text-sm hover:bg-white/10" aria-label="Cerrar">✕</button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center py-3">
            <img src={src} alt={image.caption || image.prompt} className="dpi-zoom max-h-full max-w-full rounded-xl object-contain shadow-2xl" onClick={(e) => e.stopPropagation()} />
          </div>
          <div className="mx-auto w-full max-w-md shrink-0" onClick={(e) => e.stopPropagation()}>
            <p className="mb-1 line-clamp-2 text-center text-xs text-white/50">{image.prompt}</p>
            {actions}
            {note && <p className="mt-1 text-center text-xs text-white/60">{note}</p>}
          </div>
        </div>, document.body)}
    </figure>
  );
}
