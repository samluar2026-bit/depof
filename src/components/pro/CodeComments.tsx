import { useMemo, useState } from "react";
import { Check, MessageSquarePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate, isCodeFile, newId } from "@/lib/depofMeta";
import type { ProContext } from "./types";
import { useMeta } from "./useMeta";

type Comment = { id: string; path: string; line: number; text: string; author: string; at: string; resolved: boolean; snippet: string };

export function CodeComments({ ctx }: { ctx: ProContext }) {
  const { value, error, update } = useMeta<Comment[]>(ctx.spaceId, "comentarios", []);
  const comments = Array.isArray(value) ? value : [];
  const codeFiles = ctx.files.filter(isCodeFile);
  const [path, setPath] = useState(codeFiles.find((f) => f.path === "index.html")?.path ?? codeFiles[0]?.path ?? "");
  const [line, setLine] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [showResolved, setShowResolved] = useState(false);
  const file = codeFiles.find((f) => f.path === path);
  const lines = useMemo(() => (file?.content ?? "").split("\n"), [file]);
  const byLine = useMemo(() => {
    const map = new Map<number, Comment[]>();
    for (const c of comments.filter((c) => c.path === path && (showResolved || !c.resolved))) map.set(c.line, [...(map.get(c.line) ?? []), c]);
    return map;
  }, [comments, path, showResolved]);
  const add = async () => {
    if (!line || !text.trim()) return;
    const comment: Comment = { id: newId(), path, line, text: text.trim().slice(0, 2000), author: ctx.userName, at: new Date().toISOString(), resolved: false, snippet: (lines[line - 1] ?? "").trim().slice(0, 160) };
    await update((list) => [...(Array.isArray(list) ? list : []), comment]);
    setText(""); setLine(null);
  };
  const patch = (id: string, change: Partial<Comment>) => update((list) => (Array.isArray(list) ? list : []).map((c) => (c.id === id ? { ...c, ...change } : c)));
  const remove = (id: string) => update((list) => (Array.isArray(list) ? list : []).filter((c) => c.id !== id));
  const open = comments.filter((c) => !c.resolved);
  return (
    <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select value={path} onChange={(e) => { setPath(e.target.value); setLine(null); }} className="min-w-0 max-w-full rounded border bg-background px-2 py-1 font-mono">
            {codeFiles.map((f) => <option key={f.path} value={f.path}>{f.path} {comments.some((c) => c.path === f.path && !c.resolved) ? "💬" : ""}</option>)}
          </select>
          <label className="flex items-center gap-1"><input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />Ver resueltos</label>
          <span className="text-muted-foreground">Toca un número de línea para comentar.</span>
        </div>
        <div className="max-h-[60vh] overflow-auto rounded-lg border bg-card font-mono text-xs">
          {lines.map((content, index) => {
            const n = index + 1;
            const here = byLine.get(n);
            return (
              <div key={n}>
                <div className={`flex ${line === n ? "bg-primary/15" : here ? "bg-yellow-500/10" : ""}`}>
                  <button onClick={() => ctx.canEdit && setLine(n)} className="w-12 shrink-0 select-none border-r px-2 text-right text-muted-foreground hover:text-primary" title={ctx.canEdit ? `Comentar línea ${n}` : undefined}>{n}</button>
                  <pre className="min-w-0 flex-1 whitespace-pre-wrap break-all px-2">{content || " "}</pre>
                </div>
                {here?.map((c) => (
                  <div key={c.id} className={`ml-12 border-l-2 px-3 py-1.5 font-sans ${c.resolved ? "border-green-600 opacity-60" : "border-yellow-500"}`}>
                    <b>{c.author}</b> <span className="text-muted-foreground">{formatDate(c.at)}</span>
                    <p className="whitespace-pre-wrap">{c.text}</p>
                  </div>
                ))}
                {line === n && (
                  <div className="ml-12 flex gap-2 border-l-2 border-primary p-2 font-sans">
                    <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={`Comentario para la línea ${n}`} className="min-h-16 flex-1 rounded border bg-background p-2 text-sm" />
                    <div className="flex flex-col gap-1"><Button size="sm" onClick={() => void add()} disabled={!text.trim()}><MessageSquarePlus />Comentar</Button><Button size="sm" variant="ghost" onClick={() => setLine(null)}>Cancelar</Button></div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
      <aside className="space-y-2">
        <p className="text-sm font-semibold">Comentarios abiertos ({open.length})</p>
        {!open.length && <p className="text-sm text-muted-foreground">No hay observaciones pendientes.</p>}
        {open.map((c) => (
          <div key={c.id} className="rounded-lg border bg-card p-2 text-sm">
            <button className="font-mono text-xs text-primary hover:underline" onClick={() => { setPath(c.path); setLine(null); }}>{c.path}:{c.line}</button>
            {c.snippet && <pre className="mt-1 truncate rounded bg-muted px-1 text-[11px]">{c.snippet}</pre>}
            <p className="mt-1 whitespace-pre-wrap">{c.text}</p>
            <p className="text-[11px] text-muted-foreground">{c.author} · {formatDate(c.at)}</p>
            {ctx.canEdit && <div className="mt-1 flex gap-1">
              <Button size="sm" variant="outline" className="h-7" onClick={() => void patch(c.id, { resolved: true })}><Check />Resolver</Button>
              {(c.author === ctx.userName || ctx.isOwner) && <Button size="sm" variant="ghost" className="h-7" onClick={() => void remove(c.id)} aria-label="Borrar comentario"><Trash2 /></Button>}
            </div>}
          </div>
        ))}
      </aside>
    </div>
  );
}
