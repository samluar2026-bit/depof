import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Save, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildPreview } from "@/lib/preview";
import { DEPOF_DB_KEY } from "@/lib/depofDb";
import { isMetaPath, logActivity, saveProjectFile } from "@/lib/depofMeta";
import { teamNames, type ProContext } from "./types";

type Kind = "archivo" | "vista" | "chat";
type Pane = { kind: Kind; path: string };
const chatDb = createClient("https://gcvxwimitqytrracyjlt.supabase.co", DEPOF_DB_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "depof-chat-multi" } });

function FilePane({ ctx, path }: { ctx: ProContext; path: string }) {
  const file = ctx.files.find((f) => f.path === path);
  const [draft, setDraft] = useState(file?.content ?? "");
  const [status, setStatus] = useState("");
  const original = useRef(file?.content ?? "");
  useEffect(() => { setDraft(file?.content ?? ""); original.current = file?.content ?? ""; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [path]);
  if (!file) return <p className="p-3 text-sm text-muted-foreground">Elige un archivo.</p>;
  const dirty = draft !== original.current;
  const save = async () => {
    try { await saveProjectFile(ctx.spaceId, ctx.files, path, draft, ctx.stageChanges); original.current = draft; void logActivity(ctx.spaceId, ctx.userName, "editó", path, "desde multiventana"); await ctx.reload(); setStatus("Guardado"); }
    catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo guardar."); }
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <textarea value={draft} readOnly={!ctx.canEdit || file.content.startsWith("data:")} onChange={(e) => { setDraft(e.target.value); setStatus(""); }} spellCheck={false} className="min-h-0 flex-1 resize-none bg-background p-2 font-mono text-xs outline-none" />
      {ctx.canEdit && <div className="flex items-center gap-2 border-t px-2 py-1"><Button size="sm" className="h-7" disabled={!dirty} onClick={() => void save()}><Save />Guardar</Button><span className="text-xs text-muted-foreground">{dirty ? "Cambios sin guardar" : status}</span></div>}
    </div>
  );
}

function ChatPane({ ctx }: { ctx: ProContext }) {
  const others = teamNames(ctx).filter((n) => n !== ctx.userName);
  const [to, setTo] = useState(others[0] ?? "");
  const [messages, setMessages] = useState<{ id: string; sender_name: string; body: string }[]>([]);
  const [text, setText] = useState("");
  useEffect(() => {
    if (!to) return;
    const load = async () => {
      const { data } = await chatDb.from("collab_messages").select("id, sender_name, recipient_name, body").eq("space_id", ctx.spaceId)
        .in("sender_name", [ctx.userName, to]).in("recipient_name", [ctx.userName, to]).order("created_at", { ascending: true }).limit(100);
      setMessages((data as { id: string; sender_name: string; body: string }[] | null) ?? []);
    };
    void load();
    const t = setInterval(() => void load(), 3000);
    return () => clearInterval(t);
  }, [to, ctx.spaceId, ctx.userName]);
  const send = async () => {
    if (!text.trim() || !to) return;
    await chatDb.from("collab_messages").insert({ space_id: ctx.spaceId, sender_name: ctx.userName, recipient_name: to, body: text.trim().slice(0, 2000) });
    setText("");
  };
  if (!others.length) return <p className="p-3 text-sm text-muted-foreground">No hay otras personas en este espacio para chatear.</p>;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <select value={to} onChange={(e) => setTo(e.target.value)} className="border-b bg-background px-2 py-1 text-xs">{others.map((n) => <option key={n}>{n}</option>)}</select>
      <div className="min-h-0 flex-1 space-y-1 overflow-auto p-2 text-sm">
        {messages.map((m) => <p key={m.id} className={m.sender_name === ctx.userName ? "text-right" : ""}><span className={`inline-block rounded-lg px-2 py-1 ${m.sender_name === ctx.userName ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{m.body}</span></p>)}
      </div>
      <div className="flex gap-1 border-t p-1"><input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void send(); }} placeholder={`Mensaje a ${to}`} className="min-w-0 flex-1 rounded border bg-background px-2 text-sm" /><Button size="icon" className="size-8" onClick={() => void send()} aria-label="Enviar"><Send /></Button></div>
    </div>
  );
}

function PreviewPane({ ctx, path }: { ctx: ProContext; path: string }) {
  const html = useMemo(() => {
    const list = ctx.files.filter((f) => !f.is_folder).map((f) => ({ path: f.path, content: f.content }));
    return buildPreview(list, list.find((f) => f.path === path) ?? list.find((f) => f.path === "index.html") ?? list[0], { spaceId: ctx.spaceId });
  }, [ctx.files, ctx.spaceId, path]);
  return <iframe title={`Vista previa ${path}`} srcDoc={html} sandbox="allow-scripts allow-forms allow-modals allow-popups" className="min-h-0 w-full flex-1 border-0 bg-white" />;
}

export function MultiWindow({ ctx }: { ctx: ProContext }) {
  const editable = ctx.files.filter((f) => !f.is_folder && !isMetaPath(f.path));
  const pages = editable.filter((f) => /\.html?$/i.test(f.path));
  const first = editable.find((f) => f.path === "index.html")?.path ?? editable[0]?.path ?? "";
  const [count, setCount] = useState(3);
  const [panes, setPanes] = useState<Pane[]>([
    { kind: "archivo", path: first },
    { kind: "vista", path: pages[0]?.path ?? first },
    { kind: "archivo", path: editable.find((f) => f.path !== first && /\.(css|js|ts|tsx|jsx)$/.test(f.path))?.path ?? first },
    { kind: "chat", path: "" },
  ]);
  const setPane = (index: number, change: Partial<Pane>) => setPanes((list) => list.map((p, i) => (i === index ? { ...p, ...change } : p)));
  const cols = count === 1 ? "grid-cols-1" : count === 2 ? "md:grid-cols-2" : count === 3 ? "md:grid-cols-3" : "md:grid-cols-2";
  return (
    <div className="flex h-[75vh] min-h-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1 text-sm">
        <span>Ventanas:</span>
        {[1, 2, 3, 4].map((n) => <Button key={n} size="sm" variant={count === n ? "default" : "outline"} className="h-7 w-8" onClick={() => setCount(n)}>{n}</Button>)}
      </div>
      <div className={`grid min-h-0 flex-1 gap-2 ${cols} ${count === 4 ? "md:grid-rows-2" : ""}`}>
        {panes.slice(0, count).map((pane, index) => (
          <div key={index} className="flex min-h-[260px] min-w-0 flex-col overflow-hidden rounded-lg border bg-card">
            <div className="flex shrink-0 gap-1 border-b p-1">
              <select value={pane.kind} onChange={(e) => setPane(index, { kind: e.target.value as Kind })} className="rounded border bg-background px-1 text-xs">
                <option value="archivo">📄 Archivo</option><option value="vista">👁 Vista previa</option><option value="chat">💬 Chat</option>
              </select>
              {pane.kind !== "chat" && (
                <select value={pane.path} onChange={(e) => setPane(index, { path: e.target.value })} className="min-w-0 flex-1 rounded border bg-background px-1 font-mono text-xs">
                  {(pane.kind === "vista" ? pages : editable).map((f) => <option key={f.path} value={f.path}>{f.path}</option>)}
                </select>
              )}
            </div>
            {pane.kind === "archivo" ? <FilePane key={pane.path} ctx={ctx} path={pane.path} /> : pane.kind === "vista" ? <PreviewPane ctx={ctx} path={pane.path} /> : <ChatPane ctx={ctx} />}
          </div>
        ))}
      </div>
    </div>
  );
}
