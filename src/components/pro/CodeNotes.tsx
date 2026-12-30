// Notas del código: reúne todos los comentarios de colores (// TODO, // !, // ?, // @…) de todo el espacio.
import { useMemo, useState } from "react";
import { COMMENT_TAGS, TAG_STYLE, scanComments, type CommentTag } from "@/lib/codeComments";
import { isMetaPath } from "@/lib/depofMeta";
import type { ProContext } from "./types";

export function CodeNotes({ ctx }: { ctx: ProContext }) {
  const [filter, setFilter] = useState<CommentTag | "todas">("todas");
  const notes = useMemo(() => ctx.files.filter((f) => !f.is_folder && !isMetaPath(f.path) && !f.content.startsWith("data:")).flatMap((file) => {
    const ext = (file.path.match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();
    const lines = file.content.split("\n");
    return scanComments(lines, ext).flatMap((ranges, line) => ranges.filter((r) => r.tag !== "normal" && r.tag !== "tachado").map((r) => ({ path: file.path, line, tag: r.tag, text: lines[line]!.slice(r.from, r.to).trim() })));
  }), [ctx.files]);
  const counts = useMemo(() => notes.reduce<Record<string, number>>((acc, n) => ({ ...acc, [n.tag]: (acc[n.tag] ?? 0) + 1 }), {}), [notes]);
  const shown = filter === "todas" ? notes : notes.filter((n) => n.tag === filter);
  const tags = COMMENT_TAGS.filter((t) => t.tag !== "normal" && t.tag !== "tachado");
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setFilter("todas")} className={`rounded-full border px-3 py-1 text-xs transition ${filter === "todas" ? "border-primary bg-primary/15 text-primary" : "hover:bg-muted"}`}>Todas ({notes.length})</button>
        {tags.map((t) => (
          <button key={t.tag} type="button" onClick={() => setFilter(t.tag)} className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${filter === t.tag ? "border-primary bg-primary/15" : "hover:bg-muted"}`}>
            <span className={`h-2 w-2 rounded-full ${t.dot}`} />{t.label} ({counts[t.tag] ?? 0})
          </button>
        ))}
      </div>
      {!shown.length ? (
        <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          <p>📝 No hay notas {filter === "todas" ? "" : `de tipo «${TAG_STYLE[filter].label}»`} todavía.</p>
          <p className="mt-2 font-mono text-xs">{tags.map((t) => <span key={t.tag} className={`mr-3 inline-block ${t.text}`}>{t.example}</span>)}</p>
        </div>
      ) : (
        <ul className="space-y-1.5">
          {shown.slice(0, 400).map((n, i) => (
            <li key={`${n.path}:${n.line}:${i}`} className="depof-card-in flex items-start gap-3 rounded-lg border bg-card px-3 py-2" style={{ animationDelay: `${Math.min(i, 14) * 30}ms` }}>
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TAG_STYLE[n.tag].dot}`} />
              <span className="min-w-0 flex-1">
                <code className={`block truncate font-mono text-xs ${TAG_STYLE[n.tag].text}`}>{n.text}</code>
                <span className="font-mono text-[11px] text-muted-foreground">{n.path}:{n.line + 1}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
