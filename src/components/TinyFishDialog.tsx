import { useEffect, useRef, useState } from "react";
import { X, Send, Square, Loader2, CheckCircle2, Circle } from "lucide-react";
import { TinyFishIcon } from "@/components/TinyFishIcon";
import { createClient } from "@supabase/supabase-js";
import { DEPOF_DB_KEY } from "@/lib/depofDb";
import { runTinyFishAgent, tinyfishStatus, type AgentEvent } from "@/lib/tinyfish";

type Turn =
  | { role: "user"; text: string }
  | { role: "agent"; steps: string[]; live?: string; running: boolean; reply?: string; result?: Extract<AgentEvent, { type: "result" }>; error?: string | undefined };


function renderInline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index} className="rounded bg-black/10 px-1 py-0.5">{part.slice(1, -1)}</code>;
    return part;
  });
}

function AnimatedReply({ text, animate }: { text: string; animate: boolean }) {
  const [visibleLength, setVisibleLength] = useState(animate ? 0 : text.length);
  useEffect(() => {
    if (!animate) { setVisibleLength(text.length); return; }
    setVisibleLength(0);
    const timer = window.setInterval(() => {
      setVisibleLength((length) => {
        const next = Math.min(text.length, length + 3);
        if (next >= text.length) window.clearInterval(timer);
        return next;
      });
    }, 18);
    return () => window.clearInterval(timer);
  }, [text, animate]);
  return <FormattedReply text={animate ? text.slice(0, visibleLength) : text} />;
}

function FormattedReply({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: React.ReactNode[] = [];
  let list: string[] = [];
  const flushList = () => {
    if (!list.length) return;
    blocks.push(<ul key={blocks.length} className="my-2 list-disc space-y-1 pl-5">{list.map((item, i) => <li key={i}>{renderInline(item)}</li>)}</ul>);
    list = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || /^---+$/.test(line)) { flushList(); continue; }
    const heading = line.match(/^#{1,3}\s+(.+)$/);
    const bullet = line.match(/^(?:[-*•])\s+(.+)$/);
    const numbered = line.match(/^\d+[.)]\s+(.+)$/);
    const listItem = (bullet ?? numbered)?.[1];
    if (listItem !== undefined) { list.push(listItem); continue; }
    flushList();
    if (heading?.[1]) blocks.push(<h3 key={blocks.length} className="mb-1 mt-3 font-semibold">{renderInline(heading[1])}</h3>);
    else blocks.push(<p key={blocks.length} className="my-1.5">{renderInline(line.replace(/^\*\*(.+)\*\*$/, "$1"))}</p>);
  }
  flushList();
  return <div className="space-y-1">{blocks}</div>;
}

const EXAMPLES = ["Ve a la URL mi-web.com y pruébalo", "Prueba https://depof.lovable.app"];
const historyDb = createClient("https://gcvxwimitqytrracyjlt.supabase.co", DEPOF_DB_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "depof-tinyfish-history" } });
type SavedChat = { id: string; title: string; messages: Turn[]; status: "idle" | "running" | "interrupted" | "error"; created_at: string; updated_at: string };

/** Panel de TinyFish: responde preguntas normales y ejecuta pruebas web cuando se solicitan. */
export function TinyFishDialog({ spaceId, initialMessage, onClose }: { spaceId: string; initialMessage?: string; onClose: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [animatedReplyIndexes, setAnimatedReplyIndexes] = useState<Set<number>>(() => new Set());
  const turnsRef = useRef<Turn[]>([]);
  const [history, setHistory] = useState<SavedChat[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const chatIdRef = useRef<string | null>(null);
  const [historyError, setHistoryError] = useState("");
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const [input, setInput] = useState(initialMessage ?? "");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const running = turns.some((t) => t.role === "agent" && t.running);

  useEffect(() => { void tinyfishStatus().then((s) => setConfigured(s.configured)).catch(() => setConfigured(false)); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [turns]);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !running) onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose, running]);

  const persistTurns = async (id: string, messages: Turn[], status: SavedChat["status"]) => {
    const title = messages.find((m): m is Extract<Turn, { role: "user" }> => m.role === "user")?.text.slice(0, 72) || "Nueva conversación";
    const now = new Date().toISOString();
    saveQueueRef.current = saveQueueRef.current.then(async () => {
      const { error } = await historyDb.from("tinyfish_conversations").upsert({ id, space_id: spaceId, title, messages, status, updated_at: now }, { onConflict: "id" });
      if (error) { setHistoryError("No se pudo guardar el historial: " + error.message); return; }
      setHistoryError("");
      setHistory((items) => [{ id, title, messages, status, created_at: items.find((x) => x.id === id)?.created_at ?? now, updated_at: now }, ...items.filter((x) => x.id !== id)].sort((a, b) => b.updated_at.localeCompare(a.updated_at)));
    }).catch((error) => setHistoryError("No se pudo guardar el historial: " + String(error)));
    await saveQueueRef.current;
  };
  const updateTurns = (updater: (all: Turn[]) => Turn[], status?: SavedChat["status"]) => {
    const next = updater(turnsRef.current);
    turnsRef.current = next; setTurns(next);
    const id = chatIdRef.current;
    if (id) void persistTurns(id, next, status ?? (next.some((t) => t.role === "agent" && t.running) ? "running" : next.some((t) => t.role === "agent" && t.error) ? "error" : "idle"));
  };

  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data, error } = await historyDb.from("tinyfish_conversations").select("id,title,messages,status,created_at,updated_at").eq("space_id", spaceId).order("updated_at", { ascending: false }).limit(50);
      if (!alive) return;
      if (error) { setHistoryError("No se pudo cargar el historial: " + error.message); setHistoryLoaded(true); return; }
      const chats = (data ?? []) as SavedChat[]; setHistory(chats); setHistoryLoaded(true);
      const latest = chats[0];
      if (latest) {
        chatIdRef.current = latest.id; setChatId(latest.id);
        let messages = latest.messages ?? [];
        let status = latest.status;
        if (status === "running" && Date.now() - new Date(latest.updated_at).getTime() > 360000) {
          messages = messages.map((m) => m.role === "agent" && m.running ? { ...m, running: false, error: "La tarea se interrumpió al salir del chat. El historial se conservó; puedes volver a enviar el mensaje." } : m);
          status = "interrupted"; void persistTurns(latest.id, messages, status);
        }
        turnsRef.current = messages; setTurns(messages);
      }
    })();
    return () => { alive = false; };
  }, [spaceId]);

  useEffect(() => {
    if (!chatId) return;
    let alive = true;
    const refresh = async () => {
      const { data } = await historyDb.from("tinyfish_conversations").select("messages,status,updated_at").eq("id", chatId).eq("space_id", spaceId).maybeSingle();
      if (!alive || !data) return;
      let messages = (data.messages ?? []) as Turn[];
      let status = data.status as SavedChat["status"];
      if (status === "running" && Date.now() - new Date(data.updated_at).getTime() > 360000) {
        messages = messages.map((m) => m.role === "agent" && m.running ? { ...m, running: false, error: "La tarea se interrumpió al salir del chat. El historial se conservó; puedes volver a enviar el mensaje." } : m);
        status = "interrupted"; void persistTurns(chatId, messages, status);
      }
      setHistory((items) => items.map((item) => item.id === chatId ? { ...item, messages, status, updated_at: data.updated_at } : item).sort((a, b) => b.updated_at.localeCompare(a.updated_at)));
      if (JSON.stringify(messages) !== JSON.stringify(turnsRef.current)) { turnsRef.current = messages; setTurns(messages); }
    };
    const timer = window.setInterval(() => void refresh(), 1800);
    return () => { alive = false; window.clearInterval(timer); };
  }, [chatId, spaceId]);

  const updateLast = (fn: (t: Extract<Turn, { role: "agent" }>) => Extract<Turn, { role: "agent" }>) =>
    updateTurns((all) => { const copy = [...all]; const last = copy[copy.length - 1]; if (last?.role === "agent") copy[copy.length - 1] = fn(last); return copy; });

  const send = async (raw: string) => {
    const text = raw.trim(); if (!text || running || !historyLoaded) return;
    setInput("");
    const id = chatIdRef.current ?? crypto.randomUUID();
    chatIdRef.current = id; setChatId(id);
    updateTurns((all) => [...all, { role: "user", text }, { role: "agent", steps: [], running: true }], "running");
    const ctrl = new AbortController(); abortRef.current = ctrl;
    try {
      await runTinyFishAgent(spaceId, text, (e) => {
        if (e.type === "step") updateLast((t) => ({ ...t, steps: [...t.steps, e.text] }));
        else if (e.type === "live") updateLast((t) => ({ ...t, live: e.url }));
        else if (e.type === "reply") { setAnimatedReplyIndexes((current) => new Set(current).add(turnsRef.current.length - 1)); updateLast((t) => ({ ...t, reply: e.message, running: false })); }
        else if (e.type === "result") updateLast((t) => ({ ...t, result: e, running: false }));
      }, ctrl.signal);
      updateLast((t) => (t.running ? { ...t, running: false, error: t.result || t.reply ? undefined : "La prueba se cortó sin resultado." } : t));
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
        <select aria-label="Historial de conversaciones" value={chatId ?? ""} onChange={(e) => { const selected = history.find((item) => item.id === e.target.value); if (selected) { setAnimatedReplyIndexes(new Set()); chatIdRef.current = selected.id; setChatId(selected.id); turnsRef.current = selected.messages ?? []; setTurns(selected.messages ?? []); } }} disabled={running} className="max-w-[42%] rounded-md border bg-background px-2 py-1 text-xs disabled:opacity-50"><option value="" disabled>Historial</option>{history.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
        <button onClick={() => { setAnimatedReplyIndexes(new Set()); chatIdRef.current = null; setChatId(null); turnsRef.current = []; setTurns([]); setInput(""); }} disabled={running} className="rounded-md border px-2 py-1 text-xs disabled:opacity-50">Nuevo chat</button>
        <button onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-muted" aria-label="Cerrar"><X className="size-5" /></button>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-4 p-4">
          {historyError && <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{historyError}</p>}
          {configured === false && <p className="rounded-md border border-orange-400/50 bg-orange-400/10 p-3 text-sm text-orange-600 dark:text-orange-300">TinyFish aún no está activado en Depof. Puedes escribir, pero las pruebas no se harán hasta que se active.</p>}
          {turns.length === 0 && (
            <div className="flex flex-col items-center gap-4 py-12 text-center">
              <TinyFishIcon className="size-20" />
              <p className="max-w-md text-sm text-muted-foreground">Dime qué necesitas. Puedo responder preguntas con Groq y probar una web cuando me compartas su dirección y me pidas revisarla.</p>
              <div className="flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((ex) => <button key={ex} onClick={() => void send(ex)} className="rounded-full border px-3 py-1.5 text-sm hover:bg-muted">{ex}</button>)}
              </div>
            </div>
          )}
          {turns.map((t, i) => t.role === "user" ? (
            <div key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-black px-4 py-2 text-sm text-white">{t.text}</div>
          ) : (
            <div key={i} className="flex gap-2">
              <TinyFishIcon className="mt-1 size-7" />
              <div className="min-w-0 flex-1 space-y-3">
                {t.reply && <div className="mr-3 max-w-full rounded-2xl rounded-bl-sm bg-primary px-4 py-3 text-sm text-primary-foreground"><AnimatedReply text={t.reply} animate={animatedReplyIndexes.has(i)} /></div>}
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
                  <div className="mr-3 max-w-full rounded-2xl rounded-bl-sm bg-primary px-4 py-3 text-sm text-primary-foreground">
                    {t.result.summary && <p className="whitespace-pre-wrap">{t.result.summary}</p>}
                    {t.result.errors.length > 0 && (
                      <div className="mt-3">
                        <p className="font-semibold text-red-900">Errores encontrados</p>
                        <ul className="mt-1 list-disc space-y-1 pl-5">{t.result.errors.map((e, k) => <li key={k}>{e}</li>)}</ul>
                      </div>
                    )}
                  </div>
                )}
                {t.error && <div className="mr-3 max-w-full rounded-2xl rounded-bl-sm bg-primary px-4 py-3 text-sm text-primary-foreground"><p>{t.error}</p></div>}
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>
      </main>

      <form className="border-t p-3" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
        <div className="mx-auto flex w-full max-w-3xl gap-2">
          <input value={input} onChange={(e) => setInput(e.target.value)} disabled={running || !historyLoaded} maxLength={600} placeholder="Ej.: ve a la URL mi-web.com y pruébalo" className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-60" aria-label="Mensaje para TinyFish" />
          {running
            ? <button type="button" onClick={() => abortRef.current?.abort()} className="flex items-center gap-1.5 rounded-md border px-3 text-sm" aria-label="Detener"><Square className="size-4" />Detener</button>
            : <button type="submit" disabled={!input.trim() || !historyLoaded} className="flex items-center gap-1.5 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50" aria-label="Enviar"><Send className="size-4" /></button>}
        </div>
      </form>
    </div>
  );
}
