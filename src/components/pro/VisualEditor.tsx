// Editor visual sincronizado: edita textos, imágenes, colores y secciones directamente sobre la vista previa.
// Cada cambio se refleja en el código de la página (y si el código cambia, el editor se actualiza solo).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Copy, CornerLeftUp, MousePointerClick, RotateCcw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildPreview } from "@/lib/preview";
import { isMetaPath } from "@/lib/depofMeta";
import type { ProContext } from "./types";

type Selected = { id: string; tag: string; src: string; href: string; text: string | null; color: string; bg: string };

const EDITOR = `<script>(function(){var sel=null;var st=document.createElement('style');st.textContent='[data-dve]:hover{outline:2px dashed #a855f7!important;outline-offset:2px;cursor:pointer}.dve-sel{outline:2px solid #a855f7!important;outline-offset:2px}[contenteditable=true]{outline:2px solid #22c55e!important;cursor:text}';document.head.appendChild(st);
function pick(el){if(sel)sel.classList.remove('dve-sel');sel=el;el.classList.add('dve-sel');var cs=getComputedStyle(el);parent.postMessage({dve:'select',id:el.getAttribute('data-dve'),tag:el.tagName.toLowerCase(),src:el.getAttribute('src')||'',href:el.getAttribute('href')||'',text:el.children.length?null:el.textContent,color:cs.color,bg:cs.backgroundColor},'*')}
document.addEventListener('click',function(e){var el=e.target.closest&&e.target.closest('[data-dve]');if(!el||el.isContentEditable)return;e.preventDefault();e.stopPropagation();pick(el)},true);
document.addEventListener('dblclick',function(e){var el=e.target.closest&&e.target.closest('[data-dve]');if(!el||el.tagName==='IMG')return;e.preventDefault();el.contentEditable='true';el.focus();el.addEventListener('blur',function h(){el.removeEventListener('blur',h);el.removeAttribute('contenteditable');el.classList.remove('dve-sel');parent.postMessage({dve:'text',id:el.getAttribute('data-dve'),html:el.innerHTML},'*');el.classList.add('dve-sel')})},true);
document.addEventListener('submit',function(e){e.preventDefault()},true);
addEventListener('message',function(e){var d=e.data||{};var el=d.id&&document.querySelector('[data-dve="'+d.id+'"]');if(!el)return;if(d.dve==='style')el.style[d.prop]=d.value;if(d.dve==='attr')el.setAttribute(d.name,d.value);if(d.dve==='pick')pick(el)});})();</script>`;

const rgbToHex = (c: string) => {
  const m = c.match(/\d+/g);
  if (!m || m.length < 3) return "#000000";
  return "#" + m.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
};
const clean = (html: string) => html.replace(/\sclass="dve-sel"/g, "").replace(/\s?dve-sel/g, "");

function annotate(doc: Document) {
  let n = 0;
  doc.body?.querySelectorAll("*").forEach((el) => { if (!/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(el.tagName)) el.setAttribute("data-dve", String(n++)); });
}
function serialize(doc: Document, keepIds: boolean) {
  const copy = doc.cloneNode(true) as Document;
  if (!keepIds) copy.querySelectorAll("[data-dve]").forEach((el) => el.removeAttribute("data-dve"));
  const doctype = doc.doctype ? `<!DOCTYPE ${doc.doctype.name}>\n` : "<!DOCTYPE html>\n";
  return doctype + copy.documentElement.outerHTML;
}

export function VisualEditor({ ctx }: { ctx: ProContext }) {
  const pages = useMemo(() => ctx.files.filter((f) => !f.is_folder && /\.html?$/i.test(f.path) && !isMetaPath(f.path)), [ctx.files]);
  const [path, setPath] = useState(() => pages.find((p) => p.path === "index.html")?.path ?? pages[0]?.path ?? "");
  const page = pages.find((p) => p.path === path);
  const docRef = useRef<Document | null>(null);
  const baseRef = useRef("");
  const frame = useRef<HTMLIFrameElement>(null);
  const [srcdoc, setSrcdoc] = useState("");
  const [sel, setSel] = useState<Selected | null>(null);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState("");

  const render = useCallback(() => {
    const doc = docRef.current;
    if (!doc || !page) return;
    const list = ctx.files.filter((f) => !f.is_folder).map((f) => ({ path: f.path, content: f.path === page.path ? serialize(doc, true) : f.content }));
    const html = buildPreview(list, { path: page.path, content: serialize(doc, true) }, { spaceId: ctx.spaceId });
    setSrcdoc(/<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${EDITOR}</body>`) : html + EDITOR);
  }, [ctx.files, ctx.spaceId, page]);

  // Sincronizado: si el código de la página cambia (tú u otro colaborador) y no hay cambios sin guardar, se recarga.
  useEffect(() => {
    if (!page || (dirty && baseRef.current)) return;
    if (baseRef.current === page.content && docRef.current) return;
    const doc = new DOMParser().parseFromString(page.content, "text/html");
    annotate(doc);
    docRef.current = doc; baseRef.current = page.content; setSel(null); render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page?.path, page?.content]);

  const el = (id: string) => docRef.current?.querySelector(`[data-dve="${CSS.escape(id)}"]`) as HTMLElement | null;
  const send = (data: Record<string, unknown>) => frame.current?.contentWindow?.postMessage(data, "*");
  const touch = () => { setDirty(true); setMsg(""); };

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const d = e.data as { dve?: string; id?: string; html?: string } & Selected;
      if (d?.dve === "select") setSel({ id: d.id, tag: d.tag, src: d.src, href: d.href, text: d.text, color: d.color, bg: d.bg });
      if (d?.dve === "text" && d.id) { const t = el(d.id); if (t && typeof d.html === "string") { t.innerHTML = clean(d.html); touch(); } }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const setStyle = (prop: "color" | "backgroundColor", value: string) => {
    if (!sel) return; const t = el(sel.id); if (!t) return;
    t.style[prop] = value; send({ dve: "style", id: sel.id, prop, value });
    setSel({ ...sel, [prop === "color" ? "color" : "bg"]: value }); touch();
  };
  const setAttr = (name: "src" | "href", value: string) => {
    if (!sel) return; const t = el(sel.id); if (!t) return;
    t.setAttribute(name, value); send({ dve: "attr", id: sel.id, name, value }); setSel({ ...sel, [name]: value }); touch();
  };
  const structural = (action: "up" | "down" | "dup" | "del" | "parent") => {
    if (!sel || !docRef.current) return; const t = el(sel.id); if (!t) return;
    if (action === "parent") { const p = t.parentElement?.closest("[data-dve]") as HTMLElement | null; if (p) send({ dve: "pick", id: p.getAttribute("data-dve") }); return; }
    if (action === "up" && t.previousElementSibling) t.parentElement!.insertBefore(t, t.previousElementSibling);
    else if (action === "down" && t.nextElementSibling) t.parentElement!.insertBefore(t.nextElementSibling, t);
    else if (action === "dup") t.after(t.cloneNode(true));
    else if (action === "del") { if (!confirm(`¿Quitar este <${sel.tag}> de la página?`)) return; t.remove(); setSel(null); }
    else return;
    if (action === "dup") { docRef.current.querySelectorAll("[data-dve]").forEach((x) => x.removeAttribute("data-dve")); annotate(docRef.current); setSel(null); }
    touch(); render();
  };
  const save = () => {
    if (!docRef.current || !page) return;
    const html = serialize(docRef.current, false);
    ctx.stageChanges([{ action: "update", path: page.path, content: html }]);
    baseRef.current = ""; setDirty(false);
    setMsg(`✓ Código de ${page.path} actualizado. Pulsa «Publish Changes» para guardarlo${ctx.branchName ? ` en la rama ${ctx.branchName}` : ""}.`);
  };
  const discard = () => { baseRef.current = ""; setDirty(false); setSel(null); const p = page; if (p) { const doc = new DOMParser().parseFromString(p.content, "text/html"); annotate(doc); docRef.current = doc; baseRef.current = p.content; render(); } };
  const images = ctx.files.filter((f) => !f.is_folder && /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(f.path) && !isMetaPath(f.path));

  if (!pages.length) return <p className="text-sm text-muted-foreground">Este espacio no tiene páginas HTML todavía. Crea un index.html para usar el editor visual.</p>;
  return (
    <div className="grid gap-3 text-sm lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <select value={path} onChange={(e) => { if (dirty && !confirm("Hay cambios sin aplicar. ¿Cambiar de página?")) return; baseRef.current = ""; setDirty(false); setPath(e.target.value); }} className="rounded border bg-background px-2 py-1" aria-label="Página">
            {pages.map((p) => <option key={p.path} value={p.path}>{p.path}</option>)}
          </select>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><MousePointerClick className="size-3.5" />Clic para elegir · doble clic para escribir</span>
          <span className="ml-auto flex gap-2">
            {dirty && <Button size="sm" variant="ghost" onClick={discard}><RotateCcw />Descartar</Button>}
            <Button size="sm" disabled={!dirty || !ctx.canEdit} onClick={save}><Save />Aplicar al código</Button>
          </span>
        </div>
        {msg && <p className="rounded border border-green-600/40 bg-green-600/10 p-2">{msg}</p>}
        <iframe ref={frame} title="Editor visual" sandbox="allow-scripts" srcDoc={srcdoc} className="h-[65vh] w-full rounded-lg border bg-white" />
      </div>
      <aside className="space-y-3 rounded-lg border bg-card p-3">
        {!sel ? <p className="text-muted-foreground">Toca cualquier parte de la página para editarla: textos, imágenes, colores o secciones enteras.</p> : <>
          <p className="font-mono text-xs"><b className="text-primary">&lt;{sel.tag}&gt;</b> seleccionado</p>
          {sel.text !== null && <label className="block space-y-1"><span className="text-xs text-muted-foreground">Texto</span>
            <textarea value={sel.text} rows={3} onChange={(e) => { const t = el(sel.id); if (!t) return; t.textContent = e.target.value; setSel({ ...sel, text: e.target.value }); touch(); render(); }} className="w-full rounded border bg-background p-2" /></label>}
          {sel.tag === "img" && <label className="block space-y-1"><span className="text-xs text-muted-foreground">Imagen (URL o archivo)</span>
            <input value={sel.src} onChange={(e) => setAttr("src", e.target.value)} className="w-full rounded border bg-background px-2 py-1" />
            {images.length > 0 && <select value="" onChange={(e) => e.target.value && setAttr("src", e.target.value)} className="w-full rounded border bg-background px-2 py-1"><option value="">Elegir del proyecto…</option>{images.map((i) => <option key={i.path} value={i.path}>{i.path}</option>)}</select>}
          </label>}
          {sel.tag === "a" && <label className="block space-y-1"><span className="text-xs text-muted-foreground">Enlace</span><input value={sel.href} onChange={(e) => setAttr("href", e.target.value)} className="w-full rounded border bg-background px-2 py-1" /></label>}
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1"><span className="block text-xs text-muted-foreground">Color del texto</span><input type="color" value={rgbToHex(sel.color)} onChange={(e) => setStyle("color", e.target.value)} className="h-9 w-full cursor-pointer rounded border" /></label>
            <label className="space-y-1"><span className="block text-xs text-muted-foreground">Fondo</span><input type="color" value={rgbToHex(sel.bg)} onChange={(e) => setStyle("backgroundColor", e.target.value)} className="h-9 w-full cursor-pointer rounded border" /></label>
          </div>
          <div>
            <span className="mb-1 block text-xs text-muted-foreground">Sección</span>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="outline" onClick={() => structural("parent")} title="Elegir el contenedor"><CornerLeftUp />Padre</Button>
              <Button size="sm" variant="outline" onClick={() => structural("up")} aria-label="Subir"><ArrowUp /></Button>
              <Button size="sm" variant="outline" onClick={() => structural("down")} aria-label="Bajar"><ArrowDown /></Button>
              <Button size="sm" variant="outline" onClick={() => structural("dup")} aria-label="Duplicar"><Copy /></Button>
              <Button size="sm" variant="outline" className="text-destructive" onClick={() => structural("del")} aria-label="Quitar"><Trash2 /></Button>
            </div>
          </div>
        </>}
        <p className="border-t pt-2 text-xs text-muted-foreground">Funciona con páginas HTML. Las partes que crea JavaScript al cargar no se guardan en el código.</p>
      </aside>
    </div>
  );
}
