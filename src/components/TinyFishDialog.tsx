import { useEffect, useRef, useState } from "react";
import { X, Send, Square, Loader2, CheckCircle2, XCircle, Circle } from "lucide-react";
import { TinyFishIcon } from "@/components/TinyFishIcon";
import { runTinyFishAgent, tinyfishStatus, type AgentEvent } from "@/lib/tinyfish";

type Turn =
  | { role: "user"; text: string }
  | { role: "agent"; steps: string[]; live?: string; running: boolean; refuse?: string; result?: Extract<AgentEvent, { type: "result" }>; error?: string | undefined };

const EXAMPLES = ["Ve a la URL mi-web.com y pruébalo", "Prueba https://depof.lovable.app"];

/** Panel completo para pedirle al agente TinyFish que pruebe webs. Solo prueba webs: lo demás no lo responde. */
export function TinyFishDialog({ spaceId, initialMessage, onClose }: { spaceId: string; initialMessage?: string; onClose: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState(initialMessage ?? "");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const running = turns.some((t) => t.role === "agent" && t.running);

  useEffect(() => { void tinyfishStatus().then((s) => setConfigured(s.configured)).catch(() => setConfigured(false)); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [turns]);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !running) onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose, running]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const updateLast = (fn: (t: Extract<Turn, { role: "agent" }>) => Extract<Turn, { role: "agent" }>) =>
    setTurns((all) => { const copy = [...all]; const last = copy[copy.length - 1]; if (last?.role === "agent") copy[copy.length - 1] = fn(last); return copy; });

  const send = async (raw: string) => {
    const text = raw.trim(); if (!text || running) return;
    setInput("");
    setTurns((t) => [...t, { role: "user", text }, { role: "agent", steps: [], running: true }]);
    const ctrl = new AbortController(); abortRef.current = ctrl;
    try {
      await runTinyFishAgent(spaceId, text, (e) => {
        if (e.type === "step") updateLast((t) => ({ ...t, steps: [...t.steps, e.text] }));
        else if (e.type === "live") updateLast((t) => ({ ...t, live: e.url }));
        else if (e.type === "refuse") updateLast((t) => ({ ...t, refuse: e.message, running: false }));
        else if (e.type === "result") updateLast((t) => ({ ...t, result: e, running: false }));
      }, ctrl.signal);
      updateLast((t) => (t.running ? { ...t, running: false, error: t.result || t.refuse ? undefined : "La prueba se cortó sin resultado." } : t));
    } catch (e) {
      updateLast((t) => ({ ...t, running: false, error: ctrl.signal.aborted ? "Prueba detenida." : e instanceof Error ? e.message : "Sin conexión." }));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background" role="dialog" aria-modal="true" aria-label="TinyFish">
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <TinyFishIcon className="size-8" />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold leading-tight">TinyFish</h2>
          <p className="truncate text-xs text-muted-foreground">Agente que prueba tus webs en Chromium de verdad</p>
        </div>
        <button onClick={onClose} disabled={running} className="rounded-md p-1 text-muted-foreground hover:bg-muted disabled:opacity-40" aria-label="Cerrar"><X className="size-5" /></button>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-4 p-4">
          {configured === false && <p className="rounded-md border border-orange-400/50 bg-orange-400/10 p-3 text-sm text-orange-600 dark:text-orange-300">TinyFish aún no está activado en Depof. Puedes escribir, pero las pruebas no se harán hasta que se active.</p>}
          {turns.length === 0 && (
            <div className="flex flex-col items-center gap-4 py-12 text-center">
              <TinyFishIcon className="size-20" />
              <p className="max-w-md text-sm text-muted-foreground">Dime qué web quieres probar. TinyFish la abre en Chromium, la recorre como un visitante y te dice <b className="text-green-600">OK</b> si funciona o <b className="text-red-600">NO</b> con los errores que encuentre.</p>
              <div className="flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((ex) => <button key={ex} onClick={() => void send(ex)} className="rounded-full border px-3 py-1.5 text-sm hover:bg-muted">{ex}</button>)}
              </div>
            </div>
          )}
          {turns.map((t, i) => t.role === "user" ? (
            <div key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-sm text-primary-foreground">{t.text}</div>
          ) : (
            <div key={i} className="flex gap-2">
              <TinyFishIcon className="mt-1 size-7" />
              <div className="min-w-0 flex-1 space-y-3">
                {t.refuse && <div className="w-fit rounded-2xl rounded-bl-sm bg-muted px-4 py-2 text-sm">{t.refuse}</div>}
                {t.steps.length > 0 && (
                  <ol className="space-y-1.5 rounded-lg border p-3 text-sm">
                    {t.steps.map((s, j) => {
                      const current = t.running && j === t.steps.length - 1;
                      return <li key={j} className="flex items-start gap-2">{current ? <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-600" />}<span className={current ? "" : "text-muted-foreground"}>{s}</span></li>;
                    })}
                  </ol>
                )}
                {t.running && t.steps.length === 0 && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Circle className="size-3 animate-pulse fill-current" /> Pensando…</p>}
                {t.live && t.running && (
                  <div className="overflow-hidden rounded-lg border">
                    <p className="border-b bg-muted px-3 py-1.5 text-xs text-muted-foreground">Chromium en vivo</p>
                    <iframe src={t.live} title="Chromium en vivo de TinyFish" className="aspect-video w-full bg-white" sandbox="allow-scripts allow-same-origin" />
                  </div>
                )}
                {t.result && (
                  <div className={`rounded-lg border-2 p-4 ${t.result.ok ? "border-green-600 bg-green-600/10" : "border-red-600 bg-red-600/10"}`}>
                    <div className="flex items-center gap-3">
                      {t.result.ok ? <CheckCircle2 className="size-9 text-green-600" /> : <XCircle className="size-9 text-red-600" />}
                      <div className="min-w-0">
                        <p className={`text-3xl font-black leading-none ${t.result.ok ? "text-green-600" : "text-red-600"}`}>{t.result.ok ? "OK" : "NO"}</p>
                        <p className="mt-1 truncate text-xs text-muted-foreground">{t.result.url}</p>
                      </div>
                    </div>
                    {t.result.summary && <p className="mt-3 text-sm">{t.result.summary}</p>}
                    {t.result.errors.length > 0 && (
                      <div className="mt-3">
                        <p className="text-sm font-semibold text-red-600">Errores</p>
                        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{t.result.errors.map((e, k) => <li key={k}>{e}</li>)}</ul>
                      </div>
                    )}
                  </div>
                )}
                {t.error && <p className="text-sm text-red-600">{t.error}</p>}
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>
      </main>

      <form className="border-t p-3" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
        <div className="mx-auto flex w-full max-w-3xl gap-2">
          <input value={input} onChange={(e) => setInput(e.target.value)} disabled={running} maxLength={600} placeholder="Ej.: ve a la URL mi-web.com y pruébalo" className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-60" aria-label="Mensaje para TinyFish" />
          {running
            ? <button type="button" onClick={() => abortRef.current?.abort()} className="flex items-center gap-1.5 rounded-md border px-3 text-sm" aria-label="Detener"><Square className="size-4" />Detener</button>
            : <button type="submit" disabled={!input.trim()} className="flex items-center gap-1.5 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50" aria-label="Enviar"><Send className="size-4" /></button>}
        </div>
      </form>
    </div>
  );
}
