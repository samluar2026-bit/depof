import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useUserName } from "@/lib/user";
import { useDepofPlan } from "@/lib/depofPlan";
import { TokenPicker, useAgentTokens } from "@/components/plans/TokenPicker";
import { DefIcon } from "@/lib/def/icons";
import { DefHolidayLogo } from "@/components/DefHolidayLogo";
import { getModelStatus, parseReset, runDef, type DefLimits, type DefStep } from "@/lib/def/agent";
import type { AuthRequest } from "@/lib/def/tools";
import { GeneratedImageCard } from "@/components/ai/GeneratedImageCard";
import { TypingPlaceholder } from "@/components/ai/TypingPlaceholder";
import { imageDataUrl, imageFileName, type AiImage } from "@/lib/depofImages";
import { supabase } from "@/integrations/supabase/client";
import { submitSpaceChangeResult } from "@/lib/spaceChanges";

export const Route = createFileRoute("/def")({
  head: () => ({ meta: [
    { title: "Def — tu agente de Depof" },
    { name: "description", content: "Def revisa, crea, edita y publica tus espacios de Depof contigo." },
    { property: "og:title", content: "Def — tu agente de Depof" },
    { property: "og:description", content: "Def revisa, crea, edita y publica tus espacios de Depof contigo." },
  ] }),
  component: DefPage,
});

type DefMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  steps?: DefStep[];
  status?: "working" | "done" | "paused" | "error";
  startedAt?: number;
  seconds?: number;
  tokens?: number;
  images?: AiImage[];
};

type DefChat = { id: string; title: string; messages: DefMessage[]; updatedAt: number };
const uid = () => Math.random().toString(36).slice(2, 10);
const SUGGESTIONS = [
  "Lista mis espacios",
  "Revisa los archivos de mi espacio y dime si hay errores",
  "Crea un espacio nuevo llamado Mi portafolio",
  "Ponle un buen SEO a mi web",
  "Genérame una imagen de un perro astronauta",
];
const TYPING_IDEAS = [
  "Créame un espacio para mi tienda de ropa…",
  "Lista mis proyectos para mis hermanos…",
  "Genérame una imagen de mi perro con gafas…",
  "Lista mis archivos de mi portafolio…",
  "Revisa si mi web tiene errores…",
  "Genérame un logo para mi panadería…",
  "Ponle SEO a mi web de recetas…",
];
const KIND_LABEL: Record<AuthRequest["kind"], string> = { acceso_espacio: "Ver y editar archivos", eliminar: "Eliminar archivos", eliminar_espacio: "Eliminar espacio", crear_espacio: "Crear espacio", publicar: "Publicar la web", renombrar: "Renombrar el espacio" };

function Rich({ text }: { text: string }) {
  const parts = text.split(/```[a-zA-Z0-9]*\n?([\s\S]*?)```/g);
  return (
    <div className="space-y-2 text-[15px] leading-7 text-white/90">
      {parts.map((part, i) => i % 2 === 1
        ? <pre key={i} className="overflow-x-auto rounded-xl border border-white/10 bg-black/50 p-3 font-mono text-xs leading-5 text-white/85">{part.trim()}</pre>
        : <RichText key={i} text={part.trim()} />)}
    </div>
  );
}

function RichText({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  const cells = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
  const isTableRow = (line: string) => line.includes("|");
  const isSeparator = (line: string) => cells(line).length > 0 && cells(line).every((cell) => /^:?-{3,}:?$/.test(cell));
  let i = 0;
  while (i < lines.length) {
    if (i + 1 < lines.length && isTableRow((lines[i] ?? "")) && isTableRow((lines[i + 1] ?? "")) && isSeparator((lines[i + 1] ?? ""))) {
      const headers = cells((lines[i] ?? ""));
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow((lines[i] ?? "")) && (lines[i] ?? "").trim()) {
        rows.push(cells((lines[i] ?? "")));
        i++;
      }
      blocks.push(
        <div key={blocks.length} className="my-3 max-w-full overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-max border-collapse text-left text-sm">
            <thead className="bg-white/[0.07]">
              <tr>{headers.map((cell, j) => <th key={j} className="border-b border-white/10 px-3 py-2 font-semibold text-white">{inline(cell)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, j) => <tr key={j} className="even:bg-white/[0.035]">
                {headers.map((_, k) => <td key={k} className="border-b border-white/5 px-3 py-2 align-top text-white/80">{inline(row[k] ?? "")}</td>)}
              </tr>)}
            </tbody>
          </table>
        </div>
      );
      continue;
    }
    if (!(lines[i] ?? "").trim()) { i++; continue; }
    const paragraph: string[] = [];
    while (i < lines.length && (lines[i] ?? "").trim() && !(i + 1 < lines.length && isTableRow((lines[i] ?? "")) && isTableRow((lines[i + 1] ?? "")) && isSeparator((lines[i + 1] ?? "")))) {
      paragraph.push((lines[i] ?? ""));
      i++;
    }
    blocks.push(<p key={blocks.length} className="whitespace-pre-wrap break-words">{inline(paragraph.join("\n"))}</p>);
  }
  return <>{blocks}</>;
}
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((t, i) =>
    t.startsWith("**") && t.endsWith("**") ? <strong key={i} className="font-semibold text-white">{t.slice(2, -2)}</strong>
    : t.startsWith("`") && t.endsWith("`") ? <code key={i} className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[13px] text-yellow-200">{t.slice(1, -1)}</code>
    : t);
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!active) return; const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [active]);
  return now;
}

function StatusDot({ status }: { status: DefStep["status"] }) {
  if (status === "running") return <span className="def-spin size-4 rounded-full border-2 border-yellow-300/30 border-t-yellow-300" aria-label="En curso" />;
  if (status === "done") return <svg viewBox="0 0 24 24" className="size-4 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-label="Hecho"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
  if (status === "paused") return <svg viewBox="0 0 24 24" className="size-4 text-sky-300" fill="currentColor" aria-label="Pausado"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>;
  return <svg viewBox="0 0 24 24" className="size-4 text-rose-400" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-label={status === "denied" ? "Rechazado" : "Error"}><path d="M6 6l12 12M18 6 6 18" /></svg>;
}

function StepRow({ step }: { step: DefStep }) {
  const [open, setOpen] = useState(false);
  const thinking = step.kind === "thinking";
  if (step.kind === "note") {
    return (
      <li className="def-step-in flex gap-3 py-1.5">
        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-white/5"><DefIcon name={step.icon} size={16} /></span>
        <p className={`whitespace-pre-wrap text-sm leading-6 ${step.status === "paused" ? "font-semibold text-sky-300" : "text-white/70"}`}>{inline(step.title)}</p>
      </li>
    );
  }
  return (
    <li className={`def-step-in rounded-xl ${step.kind === "auth" ? "border border-yellow-300/25 bg-yellow-300/[0.06]" : ""}`}>
      <button type="button" disabled={!thinking} onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-start gap-3 rounded-xl px-1 py-2 text-left ${thinking ? "cursor-pointer hover:bg-white/[0.04]" : "cursor-default"}`}>
        <span className={`grid size-7 shrink-0 place-items-center rounded-lg bg-white/5 ${step.status === "running" ? "def-icon-pulse" : ""}`}><DefIcon name={step.icon} size={17} /></span>
        <span className="min-w-0 flex-1">
          <span className={`block text-sm font-medium ${step.status === "running" ? "def-shimmer" : "text-white/90"}`}>{step.title}</span>
          {step.detail && <span className="mt-0.5 block break-words text-xs text-white/50">{step.detail}</span>}
          {thinking && !open && <span className="mt-0.5 block truncate text-xs text-white/40">{step.text?.slice(0, 140)}</span>}
        </span>
        {thinking
          ? <svg viewBox="0 0 24 24" className={`mt-1 size-4 shrink-0 text-white/40 transition-transform duration-300 ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6" /></svg>
          : <span className="mt-1.5 shrink-0"><StatusDot status={step.status} /></span>}
      </button>
      {thinking && (
        <div className={`grid transition-all duration-300 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
          <div className="overflow-hidden">
            <p className="mx-1 mb-2 max-h-80 overflow-y-auto whitespace-pre-wrap rounded-lg border border-fuchsia-300/15 bg-fuchsia-300/[0.05] p-3 font-mono text-xs leading-5 text-white/65">{step.text}</p>
          </div>
        </div>
      )}
    </li>
  );
}

function WorkIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`size-4 ${spinning ? "def-gear" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

function AssistantMessage({ msg, now, onSave }: { msg: DefMessage; now: number; onSave: (image: AiImage) => Promise<string | void> }) {
  const working = msg.status === "working";
  const [open, setOpen] = useState(working);
  useEffect(() => { setOpen(working); }, [working]);
  const steps = msg.steps ?? [];
  const seconds = working ? Math.max(0, Math.floor((now - (msg.startedAt ?? now)) / 1000)) : msg.seconds ?? 0;
  const toolCount = steps.filter((s) => s.kind === "tool" || s.kind === "auth").length;
  return (
    <div className="def-msg-in flex gap-3">
      <DefHolidayLogo aria-hidden="true" className={`mt-0.5 size-8 shrink-0 ${working ? "def-avatar-work" : ""}`} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-yellow-300">Def</div>
        {(steps.length > 0 || working) && (
          <div className="mt-2 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
            <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-white/70 hover:bg-white/[0.03]">
              <span className={working ? "text-yellow-300" : "text-white/50"}><WorkIcon spinning={working} /></span>
              <span className={working ? "def-shimmer font-medium" : ""}>{working ? `Trabajando ${seconds}s` : `${msg.status === "paused" ? "Se pausó a los" : "Trabajó"} ${seconds}s`}</span>
              <span className="text-white/35">· {toolCount} paso{toolCount === 1 ? "" : "s"}{msg.tokens ? ` · ${msg.tokens.toLocaleString("es")} tokens` : ""}</span>
              <svg viewBox="0 0 24 24" className={`ml-auto size-4 text-white/40 transition-transform duration-300 ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            <div className={`grid transition-all duration-500 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
              <div className="overflow-hidden">
                <ol className="space-y-0.5 border-t border-white/5 px-3 py-2">
                  {steps.map((s) => <StepRow key={s.id} step={s} />)}
                  {working && steps.length === 0 && <li className="def-shimmer px-1 py-2 text-sm">Pensando por dónde empezar…</li>}
                </ol>
              </div>
            </div>
          </div>
        )}
        {(msg.images ?? []).map((image) => <GeneratedImageCard key={image.id} image={image} onSave={onSave} saveLabel="Guardar en un espacio" />)}
        {msg.text && <div className="def-fade-in mt-3"><Rich text={msg.text} /></div>}
        {msg.status === "error" && <p className="mt-2 text-xs text-rose-300/80">No se completó el trabajo.</p>}
      </div>
    </div>
  );
}

function QuotaBar({ limits }: { limits: DefLimits | null }) {
  if (!limits) return <p className="text-xs text-white/40">La cuota real del modelo aparece después de tu primer mensaje.</p>;
  const bar = (label: string, rem: number | null, lim: number | null, reset: string | null) => {
    if (rem === null || !lim) return null;
    const pct = Math.max(0, Math.min(100, (rem / lim) * 100));
    const r = parseReset(reset);
    return (
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-2 text-[11px] text-white/55"><span>{label}</span><span className="font-mono">{rem.toLocaleString("es")} / {lim.toLocaleString("es")}</span></div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full transition-all duration-700 ${pct < 20 ? "bg-rose-400" : pct < 50 ? "bg-amber-300" : "bg-emerald-400"}`} style={{ width: `${pct}%` }} /></div>
        {r !== null && <div className="mt-0.5 text-[10px] text-white/35">se renueva en {r < 90 ? `${Math.ceil(r)} s` : `${Math.ceil(r / 60)} min`}</div>}
      </div>
    );
  };
  return (
    <div className="flex gap-4">
      {bar("Tokens por minuto", limits.remainingTokens, limits.limitTokens, limits.resetTokens)}
      {bar("Peticiones por día", limits.remainingRequests, limits.limitRequests, limits.resetRequests)}
    </div>
  );
}

function DefPage() {
  const { name, ready } = useUserName();
  const { isPro } = useDepofPlan(name);
  const defTokens = useAgentTokens("def", isPro, 4096);
  const storageKey = name ? `depof:def:chat:${name}` : "";
  const chatsKey = storageKey ? storageKey + ":history" : "";
  const [messages, setMessages] = useState<DefMessage[]>([]);
  const [chats, setChats] = useState<DefChat[]>([]);
  const [activeChatId, setActiveChatId] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [input, setInput] = useState("");
  const [working, setWorking] = useState(false);
  const [auth, setAuth] = useState<{ req: AuthRequest; resolve: (ok: boolean) => void } | null>(null);
  const [authText, setAuthText] = useState("");
  const [limits, setLimits] = useState<DefLimits | null>(null);
  const [model, setModel] = useState<{ ok: boolean; text: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const grantsRef = useRef(new Set<string>());
  const endRef = useRef<HTMLDivElement>(null);
  const now = useNow(working);
  const [saving, setSaving] = useState<{ image: AiImage; resolve: (note: string) => void; reject: (e: Error) => void } | null>(null);

  useEffect(() => {
    if (!storageKey) return;
    setHistoryReady(false);
    try {
      const stored = JSON.parse(localStorage.getItem(chatsKey) || "[]");
      let normalized: DefChat[] = Array.isArray(stored) ? stored.map((chat: DefChat) => ({
        ...chat,
        messages: Array.isArray(chat.messages) ? chat.messages.map((m) => m.status === "working" ? { ...m, status: "paused" as const } : m) : [],
      })) : [];
      if (!normalized.length) {
        const legacy = JSON.parse(localStorage.getItem(storageKey) || "[]");
        if (Array.isArray(legacy) && legacy.length) {
          const recovered = legacy.map((m: DefMessage) => m.status === "working" ? { ...m, status: "paused" as const } : m);
          const first = recovered.find((m: DefMessage) => m.role === "user")?.text || "Conversación anterior";
          normalized = [{ id: uid(), title: first.slice(0, 48), messages: recovered, updatedAt: Date.now() }];
        }
      }
      const selectedId = localStorage.getItem(chatsKey + ":active");
      const selected = normalized.find((chat) => chat.id === selectedId) ?? normalized[0];
      setChats(normalized);
      setActiveChatId(selected?.id ?? "");
      setMessages(selected?.messages ?? []);
      const l = JSON.parse(localStorage.getItem("depof:def:limits") || "null");
      if (l) setLimits(l);
    } catch { setChats([]); setActiveChatId(""); setMessages([]); }
    setHistoryReady(true);
  }, [storageKey, chatsKey]);
  useEffect(() => {
    if (!historyReady || !chatsKey) return;
    try {
      localStorage.setItem(chatsKey, JSON.stringify(chats.slice(-50)));
      if (activeChatId) localStorage.setItem(chatsKey + ":active", activeChatId);
      else localStorage.removeItem(chatsKey + ":active");
      if (!working) localStorage.setItem(storageKey, JSON.stringify(messages.slice(-60)));
    } catch { /* sin espacio */ }
  }, [chats, activeChatId, messages, chatsKey, storageKey, working, historyReady]);
  useEffect(() => {
    if (!historyReady || !activeChatId) return;
    setChats((list) => list.map((chat) => chat.id === activeChatId
      ? { ...chat, messages: messages.slice(-60), updatedAt: Date.now(),
          title: chat.title === "Nueva conversación" ? (messages.find((m) => m.role === "user")?.text || chat.title).slice(0, 48) : chat.title }
      : chat));
  }, [messages, activeChatId, historyReady]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, auth]);
  useEffect(() => {
    void getModelStatus().then((s) => setModel(s.configured && s.keyValid !== false && s.available !== false ? { ok: true, text: s.model } : { ok: false, text: !s.configured ? "Falta GROQ_API_KEY" : "El modelo Qwen no está disponible" })).catch(() => setModel({ ok: false, text: "Sin conexión con Def" }));
  }, []);

  const history = useMemo(() => messages.filter((m) => m.text && m.status !== "error").map((m) => ({ role: m.role, content: m.text })), [messages]);

  const send = async (text: string) => {
    const prompt = text.trim();
    if (!prompt || working || !name) return;
    setInput("");
    const startedAt = Date.now();
    const aid = uid();
    if (!activeChatId) {
      const newId = uid();
      setActiveChatId(newId);
      setChats((list) => [{ id: newId, title: prompt.slice(0, 48), messages: [], updatedAt: Date.now() }, ...list]);
    } else {
      setChats((list) => list.map((chat) => chat.id === activeChatId
        ? { ...chat, title: chat.title === "Nueva conversación" ? prompt.slice(0, 48) : chat.title, updatedAt: Date.now() }
        : chat));
    }
    setMessages((list) => [...list, { id: uid(), role: "user", text: prompt }, { id: aid, role: "assistant", text: "", steps: [], status: "working", startedAt }]);
    setWorking(true);
    const controller = new AbortController();
    abortRef.current = controller;
    const patch = (fn: (m: DefMessage) => DefMessage) => setMessages((list) => list.map((m) => (m.id === aid ? fn(m) : m)));
    const result = await runDef({
      userName: name, history, prompt, grants: grantsRef.current, startedAt, signal: controller.signal, baseTokens: defTokens.tokens,
      on: {
        step: (step) => patch((m) => { const steps = m.steps ?? []; const i = steps.findIndex((s) => s.id === step.id); return { ...m, steps: i >= 0 ? steps.map((s) => (s.id === step.id ? step : s)) : [...steps, step] }; }),
        limits: (l) => { setLimits(l); try { localStorage.setItem("depof:def:limits", JSON.stringify(l)); } catch { /* */ } },
        tokens: (t) => patch((m) => ({ ...m, tokens: t })),
        image: (image) => patch((m) => ({ ...m, images: [...(m.images ?? []), image] })),
      },
      authorize: (req) => new Promise<boolean>((resolve) => {
        const onAbort = () => { setAuth(null); resolve(false); };
        controller.signal.addEventListener("abort", onAbort, { once: true });
        setAuth({ req, resolve: (ok) => { controller.signal.removeEventListener("abort", onAbort); setAuth(null); resolve(ok); } });
      }),
    });
    const seconds = Math.round((Date.now() - startedAt) / 1000);
    patch((m) => ({
      ...m,
      text: result.error ? `Uy, algo falló (>_<) ${result.error}` : result.text,
      status: result.error ? "error" : result.paused ? "paused" : "done",
      seconds, tokens: result.tokens,
    }));
    setAuth(null);
    setWorking(false);
    abortRef.current = null;
  };

  const stop = () => abortRef.current?.abort();
  const reset = () => {
    if (working) return;
    const id = uid();
    setChats((list) => [{ id, title: "Nueva conversación", messages: [], updatedAt: Date.now() }, ...list]);
    setActiveChatId(id);
    setMessages([]);
    setHistoryOpen(false);
    grantsRef.current.clear();
  };
  const openChat = (chat: DefChat) => {
    if (working) return;
    setActiveChatId(chat.id);
    setMessages(chat.messages);
    setHistoryOpen(false);
    grantsRef.current.clear();
  };

  if (!ready) return <div className="min-h-screen bg-[#0b0c10]" />;
  const saveModal = saving && name ? <SaveImageDialog userName={name} image={saving.image}
    onClose={() => { saving.reject(new Error("Guardado cancelado.")); setSaving(null); }}
    onDone={(note) => { saving.resolve(note); setSaving(null); }} /> : null;
  if (!name) return (
    <div className="grid min-h-screen place-items-center bg-[#0b0c10] p-6 text-center text-white">
      <div className="def-fade-in">
        <DefHolidayLogo />
        <h1 className="mt-4 text-2xl font-bold">Primero entra en Depof</h1>
        <p className="mt-2 text-white/60">Def trabaja con tu nombre de Depof para saber cuáles son tus espacios.</p>
        <Link to="/" className="mt-5 inline-flex rounded-xl bg-yellow-400 px-5 py-2.5 font-bold text-black">Ir al inicio</Link>
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh flex-col bg-[#0b0c10] text-white">
      <header className="shrink-0 border-b border-white/10 bg-[#0b0c10]/90 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <Link to="/" className="rounded-lg p-1.5 text-white/60 hover:bg-white/5 hover:text-white" aria-label="Volver al inicio">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
          </Link>
          <DefHolidayLogo aria-hidden="true" className="size-9 shrink-0" />
          <div className="min-w-0">
            <div className="font-bold leading-tight">Def</div>
            <div className="flex items-center gap-1.5 text-xs text-white/50">
              <span className={`size-1.5 rounded-full ${model?.ok ? "bg-emerald-400" : model ? "bg-rose-400" : "bg-white/30"}`} />
              <span className="truncate">{model ? (model.ok ? `Agente de Depof · ${model.text}` : model.text) : "Conectando…"}</span>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={() => setHistoryOpen((v) => !v)} disabled={working} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/70 hover:bg-white/5 disabled:opacity-40">Historial ({chats.length})</button>
            <button type="button" onClick={reset} disabled={working} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/70 hover:bg-white/5 disabled:opacity-40">Nuevo chat</button>
          </div>
        </div>
        <div className="mx-auto mt-3 max-w-3xl"><QuotaBar limits={limits} /></div>
        {historyOpen && (
          <div className="mx-auto mt-3 max-w-3xl rounded-xl border border-white/10 bg-[#14151b] p-2">
            {chats.length ? chats.map((chat) => (
              <button key={chat.id} type="button" onClick={() => openChat(chat)} className={"block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-white/5 " + (chat.id === activeChatId ? "bg-white/[0.07] text-yellow-200" : "text-white/75")}>
                <span className="block truncate">{chat.title || "Conversación"}</span>
                <span className="text-[11px] text-white/35">{new Date(chat.updatedAt).toLocaleString("es-PE")}</span>
              </button>
            )) : <p className="px-3 py-2 text-sm text-white/45">Todavía no hay conversaciones guardadas.</p>}
          </div>
        )}
      </header>

      <main className="flex-1 overflow-y-auto px-4 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-7 py-6">
          {messages.length === 0 && (
            <div className="def-fade-in pt-10 text-center">
              <DefHolidayLogo className="mx-auto size-24 def-float drop-shadow-[0_12px_40px_rgba(250,204,21,0.35)]" />
              <h1 className="mt-5 text-3xl font-bold text-white">¿Qué construimos hoy, {name}?</h1>
              <p className="mx-auto mt-2 max-w-md text-white/55">Soy Def. Reviso tus espacios, creo espacios nuevos, edito, renombro y publico tus archivos. Antes de tocar algo importante te pido permiso (¬‿¬)</p>
              <div className="mx-auto mt-6 flex max-w-xl flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => <button key={s} type="button" onClick={() => void send(s)} className="rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-2 text-sm text-white/75 transition hover:-translate-y-0.5 hover:border-yellow-300/40 hover:text-white">{s}</button>)}
              </div>
            </div>
          )}
          {messages.map((m) => m.role === "user"
            ? <div key={m.id} className="def-msg-in flex justify-end"><p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-white/10 px-4 py-2.5 text-[15px] leading-7 text-white">{m.text}</p></div>
            : <AssistantMessage key={m.id} msg={m} now={now} onSave={(image) => new Promise((resolve, reject) => setSaving({ image, resolve, reject }))} />)}
          <div ref={endRef} />
        </div>
      </main>

      <footer className="shrink-0 px-4 pb-4 sm:px-6">
        <div className="mx-auto max-w-3xl">
          {auth ? (
            <div key={`auth-${auth.req.kind}-${auth.req.spaceId}`} className="def-card-in rounded-2xl border border-yellow-300/30 bg-gradient-to-b from-yellow-300/[0.10] to-white/[0.02] p-4 shadow-[0_10px_40px_rgba(250,204,21,0.12)]">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-yellow-300/15"><DefIcon name={auth.req.icon} size={26} /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-yellow-300/80">Def te pide autorización · {KIND_LABEL[auth.req.kind]}</div>
                  <h2 className="mt-0.5 font-bold text-white">{auth.req.title}</h2>
                  {auth.req.message && <p className="mt-1 text-sm leading-6 text-white/70">{auth.req.message}</p>}
                  <p className="mt-1 text-xs text-white/45">Espacio: <span className="font-mono text-white/70">{auth.req.spaceName}</span>{auth.req.requireText && auth.req.ownerName ? <> · de <span className="font-mono text-white/70">{auth.req.ownerName}</span></> : null}</p>
                </div>
              </div>
              {auth.req.requireText && (
                <label className="mt-3 block">
                  <span className="text-xs leading-5 text-yellow-200/85">Este espacio público no es tuyo. Para autorizar por escrito, escribe <b className="font-mono">{auth.req.requireText}</b>:</span>
                  <input value={authText} onChange={(e) => setAuthText(e.target.value)} autoFocus aria-label={`Escribe ${auth.req.requireText} para autorizar`} placeholder={auth.req.requireText}
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 font-mono text-sm text-white outline-none placeholder:text-white/25 focus:border-yellow-300/50" />
                </label>
              )}
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => { setAuthText(""); auth.resolve(false); }} className="flex-1 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-white/80 hover:bg-white/5">Rechazar</button>
                <button type="button" disabled={!!auth.req.requireText && authText.trim().toUpperCase() !== auth.req.requireText} onClick={() => { setAuthText(""); auth.resolve(true); }} className="flex-1 rounded-xl bg-yellow-400 px-4 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-40">Autorizar</button>
              </div>
              <button type="button" onClick={stop} className="mx-auto mt-2 flex items-center gap-1.5 text-xs text-white/45 hover:text-white/80">
                <svg viewBox="0 0 24 24" className="size-3" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="2.5" /></svg>Detener el trabajo
              </button>
            </div>
          ) : working ? (
            <div key="working" className="def-card-in flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5">
              <DefHolidayLogo aria-hidden="true" className="def-avatar-work size-8 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="def-shimmer text-sm font-semibold">Def está trabajando<span className="def-dots" /></div>
                <div className="text-xs text-white/45">El chat se desbloquea cuando termine.</div>
              </div>
              <button type="button" onClick={stop} className="flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-white/85 hover:bg-white/5">
                <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="2.5" /></svg>Detener
              </button>
            </div>
          ) : (
            <form key="composer" onSubmit={(e) => { e.preventDefault(); void send(input); }} className="def-card-in flex items-end gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-2 focus-within:border-yellow-300/40">
              <div className="relative min-w-0 flex-1">
              <TypingPlaceholder show={!input} phrases={TYPING_IDEAS} className="left-3 right-3 top-2.5 text-[15px] leading-6 text-white/70" />
              <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={1} aria-label="Mensaje para Def"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(input); } }}
                className="relative max-h-40 min-h-11 w-full resize-none bg-transparent px-3 py-2.5 text-[15px] text-white outline-none placeholder:text-white/35" />
              </div>
              <button type="submit" disabled={!input.trim()} aria-label="Enviar" className="grid size-11 shrink-0 place-items-center rounded-xl bg-yellow-400 text-black transition hover:bg-yellow-300 disabled:opacity-30">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
              </button>
            </form>
          )}
          <div className="mt-2 flex justify-center"><TokenPicker dark isPro={isPro} value={defTokens.tokens} onChange={defTokens.choose} /></div>
          <p className="mt-2 text-center text-[11px] text-white/30">Def usa Qwen 3.8 de Groq. Puede equivocarse: revisa los cambios importantes.</p>
        </div>
      </footer>
      {saveModal}
    </div>
  );
}

/** Guardar una imagen de Def en un espacio: se envía a Cambios como assets/<nombre>.jpg. */
function SaveImageDialog({ userName, image, onClose, onDone }: { userName: string; image: AiImage; onClose: () => void; onDone: (note: string) => void }) {
  const [spaces, setSpaces] = useState<{ id: string; name: string }[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [{ data: own }, { data: mem }] = await Promise.all([
        supabase.from("spaces").select("id,name").eq("owner_name", userName).order("created_at", { ascending: false }).limit(100),
        supabase.from("members").select("space_id").eq("user_name", userName).eq("status", "approved"),
      ]);
      let list = (own ?? []).map((s) => ({ id: s.id as string, name: s.name as string }));
      const ids = (mem ?? []).map((m) => m.space_id as string).filter((id) => !list.some((s) => s.id === id));
      if (ids.length) {
        const { data } = await supabase.from("spaces").select("id,name").in("id", ids.slice(0, 100));
        list = [...list, ...(data ?? []).map((s) => ({ id: s.id as string, name: s.name as string }))];
      }
      if (alive) setSpaces(list);
    })().catch(() => alive && setSpaces([]));
    return () => { alive = false; };
  }, [userName]);
  const save = async (space: { id: string; name: string }) => {
    setBusy(space.id); setError("");
    try {
      const path = `assets/${imageFileName(image.name)}`;
      const content = await imageDataUrl(image.url);
      const { error } = await submitSpaceChangeResult(space.id, userName, `Def guarda la imagen ${path}`, [{ action: "create", path, content }] as never);
      if (error) throw new Error(error.message);
      onDone(`Enviada a Cambios de «${space.name}» ✓`);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar."); setBusy(""); }
  };
  return (
    <div className="dpi-fade fixed inset-0 z-[110] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Guardar imagen en un espacio" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#14151b] p-4 text-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3">
          <img src={image.url} alt="" className="size-14 rounded-xl object-cover" />
          <div className="min-w-0"><h2 className="font-bold">Guardar en un espacio</h2><p className="truncate text-xs text-white/50">assets/{imageFileName(image.name)}</p></div>
        </div>
        <div className="mt-3 max-h-72 space-y-1 overflow-y-auto">
          {spaces === null ? <p className="def-shimmer py-3 text-sm">Buscando tus espacios…</p>
            : spaces.length ? spaces.map((s) => <button key={s.id} type="button" disabled={!!busy} onClick={() => void save(s)}
                className="block w-full truncate rounded-lg px-3 py-2 text-left text-sm text-white/80 hover:bg-white/5 disabled:opacity-50">{busy === s.id ? "Guardando…" : s.name}</button>)
            : <p className="py-3 text-sm text-white/50">No tienes espacios donde puedas editar.</p>}
        </div>
        {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}
        <p className="mt-2 text-[11px] text-white/35">La imagen llega a Cambios del espacio para que la apruebes.</p>
        <button type="button" onClick={onClose} className="mt-3 w-full rounded-xl border border-white/15 py-2 text-sm text-white/75 hover:bg-white/5">Cancelar</button>
      </div>
    </div>
  );
}
