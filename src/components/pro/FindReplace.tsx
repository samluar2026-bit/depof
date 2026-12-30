// Buscar y reemplazar en todo el espacio: con vista previa de cada coincidencia antes de cambiar nada.
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { isMetaPath } from "@/lib/depofMeta";
import type { ProContext } from "./types";

type Hit = { line: number; text: string; from: number; to: number };

function makeRegex(query: string, regex: boolean, caseSensitive: boolean, word: boolean): RegExp | string {
  if (!query) return "";
  try {
    let source = regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (word) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
    return new RegExp(source, `gu${caseSensitive ? "" : "i"}`);
  } catch (error) { return error instanceof Error ? error.message : "Expresión no válida"; }
}

export function FindReplace({ ctx }: { ctx: ProContext }) {
  const [query, setQuery] = useState("");
  const [replace, setReplace] = useState("");
  const [regex, setRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [word, setWord] = useState(false);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [done, setDone] = useState("");
  const pattern = useMemo(() => makeRegex(query, regex, caseSensitive, word), [query, regex, caseSensitive, word]);
  const results = useMemo(() => {
    if (!(pattern instanceof RegExp)) return [];
    return ctx.files.filter((f) => !f.is_folder && !isMetaPath(f.path) && !f.content.startsWith("data:")).flatMap((file) => {
      const hits: Hit[] = [];
      file.content.split("\n").forEach((text, line) => {
        for (const m of text.matchAll(new RegExp(pattern.source, pattern.flags))) {
          if (!m[0]) break;
          if (hits.length < 200) hits.push({ line, text, from: m.index ?? 0, to: (m.index ?? 0) + m[0].length });
        }
      });
      return hits.length ? [{ file, hits }] : [];
    });
  }, [ctx.files, pattern]);
  const total = results.reduce((n, r) => n + r.hits.length, 0);
  const chosen = results.filter((r) => !skipped.has(r.file.path));
  const apply = () => {
    if (!(pattern instanceof RegExp) || !chosen.length) return;
    if (!window.confirm(`¿Reemplazar en ${chosen.length} archivo(s)? Se añaden como cambios pendientes para revisar en Publish Changes.`)) return;
    ctx.stageChanges(chosen.map(({ file }) => ({ action: "update" as const, path: file.path, content: file.content.replace(new RegExp(pattern.source, pattern.flags), regex ? replace : replace.replace(/\$/g, "$$$$")) })));
    setDone(`✅ ${chosen.length} archivo(s) listos en Cambios pendientes.`);
  };
  const Toggle = ({ on, set, label, title }: { on: boolean; set: (v: boolean) => void; label: string; title: string }) => (
    <button type="button" title={title} aria-pressed={on} onClick={() => set(!on)} className={`h-8 rounded-md border px-2 font-mono text-xs transition ${on ? "border-primary bg-primary/15 text-primary" : "hover:bg-muted"}`}>{label}</button>
  );
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="grid gap-2 rounded-xl border bg-card p-3">
        <div className="flex gap-2">
          <input autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setDone(""); setSkipped(new Set()); }} placeholder="Buscar en todos los archivos…" className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm" />
          <Toggle on={caseSensitive} set={setCaseSensitive} label="Aa" title="Distinguir mayúsculas" />
          <Toggle on={word} set={setWord} label="ab" title="Palabra completa" />
          <Toggle on={regex} set={setRegex} label=".*" title="Expresión regular" />
        </div>
        <div className="flex gap-2">
          <input value={replace} onChange={(e) => setReplace(e.target.value)} placeholder="Reemplazar por…" className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm" disabled={!ctx.canEdit} />
          <Button disabled={!ctx.canEdit || !chosen.length} onClick={apply}>Reemplazar ({chosen.length})</Button>
        </div>
        <p className="text-xs text-muted-foreground">{typeof pattern === "string" && pattern ? `⚠️ ${pattern}` : query ? `${total} coincidencias en ${results.length} archivos` : "Escribe para buscar. Nada cambia hasta que confirmes."}</p>
        {done && <p className="depof-card-in text-sm text-emerald-600 dark:text-emerald-400">{done}</p>}
      </div>
      {results.map(({ file, hits }, i) => (
        <div key={file.path} className="depof-card-in overflow-hidden rounded-xl border bg-card" style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}>
          <label className="flex cursor-pointer items-center gap-2 border-b bg-muted/40 px-3 py-2 font-mono text-xs">
            <input type="checkbox" checked={!skipped.has(file.path)} onChange={() => setSkipped((s) => { const n = new Set(s); if (n.has(file.path)) n.delete(file.path); else n.add(file.path); return n; })} />
            <b className="min-w-0 flex-1 truncate">{file.path}</b><span className="text-muted-foreground">{hits.length}</span>
          </label>
          {hits.slice(0, 30).map((h, k) => (
            <div key={k} className="flex gap-3 px-3 py-1 font-mono text-xs hover:bg-muted/50">
              <span className="w-8 shrink-0 text-right text-muted-foreground">{h.line + 1}</span>
              <span className="min-w-0 truncate whitespace-pre">{h.text.slice(Math.max(0, h.from - 40), h.from)}<mark className="rounded bg-amber-300/60 px-0.5 text-foreground">{h.text.slice(h.from, h.to)}</mark>{h.text.slice(h.to, h.to + 60)}</span>
            </div>
          ))}
          {hits.length > 30 && <p className="px-3 py-1 text-xs text-muted-foreground">…y {hits.length - 30} más</p>}
        </div>
      ))}
    </div>
  );
}
