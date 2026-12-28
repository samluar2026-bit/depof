// Pack Fragmentos: tu biblioteca personal de código reutilizable para todos tus espacios.
// Se guarda en la base de datos Depof (depof_pack_snippets) a tu nombre; también se puede exportar e importar en JSON.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, Download, FileCode2, Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isMetaPath, saveProjectFile } from "@/lib/depofMeta";
import { addSnippets, deleteSnippet, listSnippets, setSnippetUses, type Snippet } from "@/lib/packsDb";
import type { ProContext } from "../types";

const LANGS = ["html", "css", "js", "ts", "json", "otro"];
type Starter = Pick<Snippet, "id" | "title" | "language" | "tags" | "code" | "uses"> & { createdAt: string };
const STARTERS: Starter[] = [
  { id: "s-boton", title: "Botón con degradado", language: "css", tags: ["botón", "estilo"], uses: 0, createdAt: "", code: ".btn{padding:.7rem 1.4rem;border:0;border-radius:999px;color:#fff;background:linear-gradient(135deg,#6366f1,#ec4899);cursor:pointer;transition:transform .15s}\n.btn:hover{transform:translateY(-2px)}" },
  { id: "s-modo-oscuro", title: "Interruptor modo oscuro", language: "js", tags: ["tema"], uses: 0, createdAt: "", code: "const t=localStorage.getItem('tema');if(t)document.documentElement.dataset.tema=t;\nfunction alternarTema(){const n=document.documentElement.dataset.tema==='oscuro'?'claro':'oscuro';document.documentElement.dataset.tema=n;localStorage.setItem('tema',n)}" },
  { id: "s-tarjeta", title: "Tarjeta de producto", language: "html", tags: ["tarjeta", "tienda"], uses: 0, createdAt: "", code: "<article style=\"border:1px solid #ddd;border-radius:12px;padding:16px;max-width:280px\">\n  <img src=\"https://placehold.co/280x180\" alt=\"Producto\" style=\"width:100%;border-radius:8px\">\n  <h3>Nombre del producto</h3>\n  <p>Descripción breve.</p>\n  <b>S/ 49.90</b>\n</article>" },
];

export function SnippetsPack({ ctx }: { ctx: ProContext }) {
  const [items, setItems] = useState<Snippet[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState({ title: "", language: "html", tags: "", code: "" });
  const [target, setTarget] = useState("");
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const fail = (e: unknown) => setMsg(`⚠️ ${e instanceof Error ? e.message : String(e)}`);
  const refresh = useCallback(async () => {
    try { setItems(await listSnippets(ctx.userName)); } catch (e) { fail(e); } finally { setLoaded(true); }
  }, [ctx.userName]);
  useEffect(() => { void refresh(); }, [refresh]);
  // Si aún no tienes fragmentos, se muestran ejemplos; al usarlos se copian a tu biblioteca.
  const shown: Snippet[] = loaded && items.length === 0 ? STARTERS.map((x) => ({ ...x, owner_name: ctx.userName, created_at: "" })) : items;
  const isStarter = (s: Snippet) => s.id.startsWith("s-");
  const files = useMemo(() => ctx.files.filter((f) => !f.is_folder && !isMetaPath(f.path) && !f.content.startsWith("data:")), [ctx.files]);
  const visible = shown.filter((s) => { const q = query.trim().toLowerCase(); return !q || s.title.toLowerCase().includes(q) || s.tags.some((t) => t.toLowerCase().includes(q)) || s.language === q; });
  const add = async () => {
    if (!draft.title.trim() || !draft.code.trim()) return;
    try {
      await addSnippets([{ owner_name: ctx.userName, title: draft.title.trim().slice(0, 100), language: draft.language, tags: draft.tags.split(",").map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 8), code: draft.code.slice(0, 50000), uses: 0 }]);
      setDraft({ title: "", language: draft.language, tags: "", code: "" }); setMsg("✓ Fragmento guardado en la base de datos Depof."); await refresh();
    } catch (e) { fail(e); }
  };
  const used = async (s: Snippet) => {
    try {
      if (isStarter(s)) { await addSnippets([{ owner_name: ctx.userName, title: s.title, language: s.language, tags: s.tags, code: s.code, uses: 1 }]); await refresh(); return; }
      await setSnippetUses(s.id, s.uses + 1); setItems((list) => list.map((x) => (x.id === s.id ? { ...x, uses: x.uses + 1 } : x)));
    } catch (e) { fail(e); }
  };
  const insert = async (s: Snippet) => {
    const file = files.find((f) => f.path === target);
    if (!file) { setMsg("Elige primero el archivo donde insertarlo."); return; }
    const isHtml = /\.html?$/i.test(file.path);
    const code = isHtml && s.language === "css" ? `<style>\n${s.code}\n</style>` : isHtml && (s.language === "js" || s.language === "ts") ? `<script>\n${s.code}\n</script>` : s.code;
    const content = isHtml && /<\/body>/i.test(file.content) ? file.content.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${code}\n</body>`) : `${file.content}\n${code}\n`;
    try { await saveProjectFile(ctx.spaceId, ctx.files, file.path, content, ctx.stageChanges); await used(s); await ctx.reload(); setMsg(`✓ «${s.title}» insertado al final de ${file.path}.`); }
    catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  };
  const exportAll = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(items.map(({ title, language, tags, code, uses }) => ({ title, language, tags, code, uses })), null, 2)], { type: "application/json" })); a.download = "depof-fragmentos.json"; a.click(); URL.revokeObjectURL(a.href); };
  const importFile = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data)) throw new Error();
      const known = new Set(items.map((s) => `${s.title}\u0000${s.code}`));
      const fresh = data
        .filter((s): s is Snippet => s && typeof s.title === "string" && typeof s.code === "string" && s.title.trim() && s.code.trim() && !known.has(`${s.title}\u0000${s.code}`))
        .slice(0, 200)
        .map((s) => ({ owner_name: ctx.userName, title: s.title.trim().slice(0, 100), code: s.code.slice(0, 50000), tags: Array.isArray(s.tags) ? s.tags.map(String).slice(0, 8) : [], uses: Math.max(0, Number(s.uses) || 0), language: LANGS.includes(s.language) ? s.language : "otro" }));
      await addSnippets(fresh); await refresh(); setMsg(`✓ ${fresh.length} fragmento(s) importados.`);
    } catch (e) { setMsg(e instanceof SyntaxError || (e instanceof Error && !e.message) ? "Ese archivo no es una exportación de fragmentos de depof." : `⚠️ ${e instanceof Error ? e.message : String(e)}`); }
  };
  return (
    <div className="space-y-4 text-sm">
      <p className="text-muted-foreground">Tu biblioteca se guarda en la base de datos Depof a tu nombre (<b>{ctx.userName}</b>): la tienes en todos tus espacios y en cualquier dispositivo.</p>
      {msg && <p className="rounded border bg-muted p-2">{msg}</p>}
      <div className="grid gap-2 rounded-lg border bg-card p-3">
        <b>Nuevo fragmento</b>
        <div className="flex flex-wrap gap-2">
          <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Título" className="min-w-40 flex-1 rounded border bg-background px-2 py-1" />
          <select value={draft.language} onChange={(e) => setDraft({ ...draft, language: e.target.value })} className="rounded border bg-background px-2 py-1" aria-label="Lenguaje">{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
          <input value={draft.tags} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} placeholder="Etiquetas, separadas por coma" className="min-w-40 flex-1 rounded border bg-background px-2 py-1" />
        </div>
        <textarea value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} placeholder="Pega aquí tu código" rows={5} className="rounded border bg-background p-2 font-mono text-xs" />
        <div><Button size="sm" onClick={() => void add()} disabled={!draft.title.trim() || !draft.code.trim()}><Plus />Guardar fragmento</Button></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por título, etiqueta o lenguaje" className="min-w-48 flex-1 rounded border bg-background px-2 py-1" />
        {ctx.canEdit && (
          <select value={target} onChange={(e) => setTarget(e.target.value)} className="max-w-56 rounded border bg-background px-2 py-1" aria-label="Archivo donde insertar">
            <option value="">Insertar en…</option>{files.map((f) => <option key={f.id} value={f.path}>{f.path}</option>)}
          </select>
        )}
        <Button size="sm" variant="outline" onClick={exportAll}><Download />Exportar</Button>
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}><Upload />Importar</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ""; }} />
      </div>
      {visible.length === 0 ? <p className="text-muted-foreground">No hay fragmentos{query ? " que coincidan" : ""}.</p> : (
        <div className="grid gap-2 md:grid-cols-2">
          {visible.map((s) => (
            <div key={s.id} className="flex min-w-0 flex-col rounded-lg border p-3">
              <div className="flex items-start gap-2"><FileCode2 className="mt-0.5 size-4 shrink-0 text-primary" /><b className="min-w-0 flex-1 break-words">{s.title}</b><span className="rounded bg-muted px-1.5 text-xs">{s.language}</span></div>
              {s.tags.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{s.tags.map((t) => `#${t}`).join(" ")}</p>}
              <pre className="mt-2 max-h-40 flex-1 overflow-auto rounded bg-muted p-2 text-xs">{s.code}</pre>
              <div className="mt-2 flex flex-wrap items-center gap-1">
                <Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(s.code).then(() => { void used(s); setMsg(`✓ «${s.title}» copiado.`); })}><Copy />Copiar</Button>
                {ctx.canEdit && <Button size="sm" variant="outline" onClick={() => void insert(s)} disabled={!target}>Insertar</Button>}
                <span className="ml-auto text-xs text-muted-foreground">Usado {s.uses} {s.uses === 1 ? "vez" : "veces"}</span>
                {!isStarter(s) && <button onClick={() => { if (confirm(`¿Borrar «${s.title}»?`)) void deleteSnippet(s.id).then(refresh).catch(fail); }} className="text-muted-foreground hover:text-destructive" aria-label="Borrar fragmento"><Trash2 className="size-4" /></button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
