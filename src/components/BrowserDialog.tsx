import { useCallback, useEffect, useRef, useState } from "react";
import { X, ArrowLeft, ArrowRight, RotateCw, Loader2, Chromium, CornerDownLeft, Delete, Send } from "lucide-react";
import { TinyFishIcon } from "@/components/TinyFishIcon";
import { browserAct, browserStart, browserStop, type BrowserOp, type BrowserShot } from "@/lib/tinyfish";

/** Chromium remoto (TinyBrowser de TinyFish): se ve como captura en vivo y se puede tocar, escribir y desplazar. */
export function BrowserDialog({ spaceId, onClose, onAutomate }: { spaceId: string; onClose: () => void; onAutomate?: (url: string) => void }) {
  const [session, setSession] = useState<string | null>(null);
  const [shot, setShot] = useState<BrowserShot | null>(null);
  const [address, setAddress] = useState("https://www.google.com");
  const [typing, setTyping] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [closed, setClosed] = useState(false);
  const sessionRef = useRef<string | null>(null);
  const busyRef = useRef(true);
  const wheelRef = useRef(0);

  const start = useCallback(async () => {
    setBusy(true); busyRef.current = true; setError(""); setClosed(false);
    const r = await browserStart(spaceId, "https://www.google.com").catch(() => ({ error: "Sin conexión." } as const));
    if ("session" in r && r.session) { setSession(r.session); sessionRef.current = r.session; }
    if ("image" in r && r.image) { setShot(r as BrowserShot); setAddress((r as BrowserShot).url); }
    if (r.error) setError(r.error);
    setBusy(false); busyRef.current = false;
  }, [spaceId]);

  useEffect(() => { void start(); return () => { if (sessionRef.current) void browserStop(spaceId, sessionRef.current); }; }, [spaceId, start]);

  const act = async (op: BrowserOp) => {
    if (!session || busyRef.current) return;
    setBusy(true); busyRef.current = true; setError("");
    const r = await browserAct(spaceId, session, op).catch(() => ({ error: "Sin conexión." } as { error: string; closed?: boolean }));
    if ("image" in r && r.image) { setShot(r as BrowserShot); setAddress((r as BrowserShot).url); }
    if (r.error) setError(r.error);
    if (r.closed) { setClosed(true); setSession(null); sessionRef.current = null; }
    setBusy(false); busyRef.current = false;
  };

  const close = () => { if (sessionRef.current) void browserStop(spaceId, sessionRef.current); sessionRef.current = null; onClose(); };
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); });

  const onImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!shot) return; const box = e.currentTarget.getBoundingClientRect();
    void act({ op: "click", x: Math.round(((e.clientX - box.left) / box.width) * shot.width), y: Math.round(((e.clientY - box.top) / box.height) * shot.height) });
  };
  const onWheel = (e: React.WheelEvent) => {
    wheelRef.current += e.deltaY;
    if (busyRef.current) return;
    const dy = Math.max(-1500, Math.min(1500, wheelRef.current)); wheelRef.current = 0;
    if (Math.abs(dy) > 20) void act({ op: "scroll", dy });
  };

  const tool = "rounded-md p-2 hover:bg-muted disabled:opacity-40";
  const ready = !!session && !closed;
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background" role="dialog" aria-modal="true" aria-label="Browser">
      <header className="flex items-center gap-1 border-b px-2 py-2 sm:gap-2 sm:px-3">
        <Chromium className="hidden size-5 text-sky-500 sm:block" aria-hidden="true" />
        <button className={tool} disabled={!ready || busy} onClick={() => void act({ op: "back" })} aria-label="Atrás"><ArrowLeft className="size-4" /></button>
        <button className={tool} disabled={!ready || busy} onClick={() => void act({ op: "forward" })} aria-label="Adelante"><ArrowRight className="size-4" /></button>
        <button className={tool} disabled={!ready || busy} onClick={() => void act({ op: "reload" })} aria-label="Recargar"><RotateCw className={`size-4 ${busy && ready ? "animate-spin" : ""}`} /></button>
        <form className="min-w-0 flex-1" onSubmit={(e) => { e.preventDefault(); if (address.trim()) void act({ op: "goto", url: address.trim() }); }}>
          <input value={address} onChange={(e) => setAddress(e.target.value)} onFocus={(e) => e.currentTarget.select()} disabled={!ready} className="w-full rounded-full border bg-muted px-4 py-1.5 text-sm disabled:opacity-60" aria-label="Dirección" inputMode="url" />
        </form>
        {onAutomate && <button onClick={() => { const url = shot?.url || address; close(); onAutomate(url); }} disabled={!ready} className="flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1.5 text-sm hover:bg-muted disabled:opacity-40" title="Probar esta web con el agente TinyFish"><TinyFishIcon className="size-4" /><span className="hidden sm:inline">Probar con TinyFish</span></button>}
        <button onClick={close} className={tool} aria-label="Cerrar"><X className="size-5" /></button>
      </header>

      <main className="relative flex flex-1 items-start justify-center overflow-auto bg-muted/40 p-2" onWheel={onWheel}>
        {shot && <img src={shot.image} alt={shot.title || "Página"} onClick={onImageClick} className={`w-full max-w-[1280px] cursor-pointer select-none rounded border bg-white shadow ${busy ? "opacity-80" : ""}`} draggable={false} />}
        {!shot && busy && <div className="flex flex-col items-center gap-3 py-24 text-sm text-muted-foreground"><Loader2 className="size-8 animate-spin text-primary" />Abriendo Chromium… (puede tardar hasta 30 segundos)</div>}
        {busy && shot && <Loader2 className="absolute right-4 top-4 size-6 animate-spin text-primary" />}
        {(error || closed) && !busy && (
          <div className="absolute inset-x-0 top-4 mx-auto w-fit max-w-[90%] rounded-md border border-red-500/50 bg-background px-4 py-2 text-sm text-red-600 shadow">
            {error || "El navegador se cerró."} {(!session || closed) && <button onClick={() => void start()} className="ml-2 underline">Abrir otra vez</button>}
          </div>
        )}
      </main>

      <form className="flex items-center gap-2 border-t p-2" onSubmit={(e) => { e.preventDefault(); if (typing) { const t = typing; setTyping(""); void act({ op: "type", text: t }); } }}>
        <input value={typing} onChange={(e) => setTyping(e.target.value)} disabled={!ready} placeholder="Toca un campo de la página y escribe aquí" className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-60" aria-label="Texto para escribir en la página" />
        <button type="submit" disabled={!ready || busy || !typing} className="rounded-md bg-primary p-2 text-primary-foreground disabled:opacity-50" aria-label="Escribir"><Send className="size-4" /></button>
        <button type="button" disabled={!ready || busy} onClick={() => void act({ op: "key", key: "Enter" })} className="rounded-md border p-2 disabled:opacity-40" aria-label="Enter" title="Enter"><CornerDownLeft className="size-4" /></button>
        <button type="button" disabled={!ready || busy} onClick={() => void act({ op: "key", key: "Backspace" })} className="rounded-md border p-2 disabled:opacity-40" aria-label="Borrar" title="Borrar"><Delete className="size-4" /></button>
      </form>
    </div>
  );
}
