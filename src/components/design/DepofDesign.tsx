// Depof Design: pantalla completa tipo tablet. Arriba la pista previa vertical donde se
// colocan, mueven, agrandan, editan, dibujan y eliminan objetos; abajo la biblioteca con
// más de 900.000 secciones, temas, interfaces, bloques, iconos, textos, números y letras.
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ArrowDownToLine, ArrowUpToLine, Copy, Crown, Loader2, Maximize2, Minimize2, MousePointer2, Palette, PenLine, Search, Trash2, Type, Undo2, Upload, X, Check, Eraser, RotateCcw, RotateCw, Hand, Link2 } from "lucide-react";
import { ApartadosBar } from "@/components/ApartadosBar";
import { apartadoId, apartadoName, type Apartado } from "@/lib/apartados";
import { supabase } from "@/integrations/supabase/client";
import { useDepofPlan } from "@/lib/depofPlan";
import { PlansScreen } from "@/components/plans/PlansScreen";
import { logActivity } from "@/lib/depofMeta";
import { CATEGORIES, DESIGN_CSS, PRO_COUNT, TOTAL_ITEMS, iterate, type CategoryId, type DesignItem } from "@/lib/depofDesign/catalog";

type El = { id: string; name: string; html: string; x: number; y: number; w: number; h: number; bw: number; bh: number; rotation?: number; kind: "item" | "text" | "draw"; link?: string };
type FileLite = { id: string; path: string; is_folder: boolean; content: string | null };

const PAGE_W = 768;
const PAGE_H = 1024;
const PAGE_SIZE = 36;
const PEN_COLORS = ["#111827", "#ffffff", "#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6", "#a855f7"];
const nf = new Intl.NumberFormat("es-PE");
const uid = () => Math.random().toString(36).slice(2, 10);
const storeKey = (spaceId: string) => `depof:design:${spaceId}`;

export default function DepofDesign({ spaceId, userName, files, fitsInStorage, onStageChanges, onClose, onSaved }: {
  spaceId: string; userName: string; files: FileLite[]; fitsInStorage: (bytes: number) => boolean; onStageChanges: (operations: { action: "create" | "update"; path: string; content: string; is_folder?: boolean }[]) => void; onClose: () => void; onSaved: (path: string) => void | Promise<void>;
}) {
  const plan = useDepofPlan(userName);
  const [els, setEls] = useState<El[]>(() => { try { return JSON.parse(localStorage.getItem(storeKey(spaceId)) || "[]") as El[]; } catch { return []; } });
  const history = useRef<El[][]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [tool, setTool] = useState<"select" | "draw" | "play">("select");
  const [activeAp, setActiveAp] = useState<string | null>(null);
  const [pen, setPen] = useState({ color: "#3b82f6", size: 6 });
  const [stroke, setStroke] = useState<{ x: number; y: number }[] | null>(null);
  const [category, setCategory] = useState<CategoryId>("sections");
  const [query, setQuery] = useState("");
  const [text, setText] = useState("");
  const [items, setItems] = useState<DesignItem[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [proNotice, setProNotice] = useState<string | null>(null);
  const [plansOpen, setPlansOpen] = useState(false);
  const [saving, setSaving] = useState<"idle" | "saving" | "done">("idle");
  const [saveError, setSaveError] = useState("");
  const [frame, setFrame] = useState({ w: 480, h: 640 });
  const topRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const libRef = useRef<HTMLDivElement>(null);
  const gen = useRef<Generator<DesignItem> | null>(null);

  // Guarda la pista previa en este dispositivo para que siga ahí al volver.
  useEffect(() => { try { localStorage.setItem(storeKey(spaceId), JSON.stringify(els)); } catch { /* sin espacio local */ } }, [els, spaceId]);

  // Tamaño del marco de tablet vertical (3:4) dentro de la zona de arriba.
  useEffect(() => {
    const el = topRef.current; if (!el) return;
    const fit = () => { const r = el.getBoundingClientRect(); const h = Math.max(260, r.height - 24); const w = Math.min(r.width - 24, h * 0.75); setFrame({ w, h: w / 0.75 }); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, []);
  const scale = frame.w / PAGE_W;
  const pageH = Math.max(PAGE_H, ...els.map((e) => e.y + e.h + 120));

  // Apartados: cada sección ancha de la pista previa, con nombre propio de Depof e ID.
  const apartados = useMemo(() => {
    const used = new Set<string>();
    return els.filter((e) => e.kind !== "draw" && e.w >= PAGE_W - 60).sort((a, b) => a.y - b.y).map((e, i): Apartado & { elId: string } => {
      const heading = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(e.html)?.[1]?.replace(/<[^>]+>/g, "").trim();
      return { id: apartadoId(`dd:${e.id}`), name: apartadoName([e.name, heading], i, used), kind: "section", target: e.id, elId: e.id };
    });
  }, [els]);
  const apOf = (elId: string) => apartados.find((a) => a.elId === elId);
  const goTo = (apId: string) => {
    const a = apartados.find((x) => x.id === apId); const el = a && els.find((e) => e.id === a.elId);
    if (!a || !el) return;
    setActiveAp(a.id);
    scrollRef.current?.scrollTo({ top: Math.max(0, el.y * scale - 8), behavior: "smooth" });
  };
  const onPreviewScroll = () => {
    const sc = scrollRef.current; if (!sc) return;
    const line = (sc.scrollTop + sc.clientHeight * 0.35) / scale; let current: string | null = null;
    for (const a of apartados) { const el = els.find((e) => e.id === a.elId); if (el && el.y <= line) current = a.id; }
    if (current) setActiveAp(current);
  };

  const commit = useCallback((next: El[] | ((prev: El[]) => El[])) => {
    setEls((prev) => { history.current = [...history.current.slice(-49), prev]; return typeof next === "function" ? next(prev) : next; });
  }, []);
  const undo = () => { const prev = history.current.pop(); if (prev) { setEls(prev); setSelected(null); setEditing(null); } };

  // Biblioteca con scroll infinito.
  const loadMore = useCallback(() => {
    if (!gen.current) return;
    const batch: DesignItem[] = [];
    for (let i = 0; i < PAGE_SIZE; i++) { const n = gen.current.next(); if (n.done) { setHasMore(false); break; } batch.push(n.value); }
    setItems((list) => [...list, ...batch]);
  }, []);
  useEffect(() => {
    const t = window.setTimeout(() => { gen.current = iterate(category, query); setItems([]); setHasMore(true); libRef.current?.scrollTo({ top: 0 }); loadMore(); }, query ? 250 : 0);
    return () => window.clearTimeout(t);
  }, [category, query, loadMore]);
  useEffect(() => {
    const el = sentinel.current; if (!el) return;
    const io = new IntersectionObserver((entries) => { if (entries[0]?.isIntersecting && hasMore) loadMore(); }, { rootMargin: "400px" });
    io.observe(el); return () => io.disconnect();
  }, [hasMore, loadMore, items.length]);

  const visibleCenterY = () => { const s = scrollRef.current; return s ? (s.scrollTop + s.clientHeight / 2) / scale : PAGE_H / 2; };

  const addItem = (item: DesignItem) => {
    if (item.pro && !plan.isPro) { setProNotice(item.name); return; }
    const html = renderToStaticMarkup(<>{item.render(text.trim())}</>);
    const wide = item.w >= PAGE_W - 60;
    const bottom = els.filter((e) => e.w >= PAGE_W - 60).reduce((m, e) => Math.max(m, e.y + e.h), 0);
    const w = Math.min(item.w, PAGE_W), h = item.h * (w / item.w);
    const y = wide ? bottom : Math.max(0, visibleCenterY() - h / 2);
    const el: El = { id: uid(), name: item.name.split(" · ")[0] ?? item.name, html, x: wide ? 0 : (PAGE_W - w) / 2, y, w, h, bw: item.w, bh: item.h, kind: item.category === "text" ? "text" : "item" };
    commit((prev) => [...prev, el]);
    setSelected(el.id); setTool("select");
    if (wide && scrollRef.current) window.setTimeout(() => scrollRef.current?.scrollTo({ top: Math.max(0, y * scale - 40), behavior: "smooth" }), 50);
  };

  const addText = () => {
    const value = text.trim() || "Write your text";
    const safe = value.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
    const html = `<div style="width:100%;height:100%;display:flex;align-items:center;font-family:Inter,system-ui,sans-serif;font-size:36px;font-weight:700;color:#111827">${safe}</div>`;
    const el: El = { id: uid(), name: "Text", html, x: 134, y: Math.max(0, visibleCenterY() - 40), w: 500, h: 80, bw: 500, bh: 80, kind: "text" };
    commit((prev) => [...prev, el]); setSelected(el.id); setTool("select");
  };

  const update = (id: string, patch: Partial<El>) => setEls((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const sel = els.find((e) => e.id === selected) ?? null;
  const removeSelected = () => { if (!selected) return; commit((prev) => prev.filter((e) => e.id !== selected)); setSelected(null); setEditing(null); };
  const duplicate = () => { if (!sel) return; const copy = { ...sel, id: uid(), x: Math.min(PAGE_W - 40, sel.x + 24), y: sel.y + 24 }; commit((prev) => [...prev, copy]); setSelected(copy.id); };
  const resizeBy = (f: number) => { if (!sel) return; commit((prev) => prev.map((e) => (e.id === sel.id ? { ...e, w: Math.max(20, e.w * f), h: Math.max(12, e.h * f), x: e.x - (e.w * f - e.w) / 2, y: Math.max(0, e.y - (e.h * f - e.h) / 2) } : e))); };
  const rotateBy = (degrees: number) => { if (!sel) return; commit((prev) => prev.map((e) => (e.id === sel.id ? { ...e, rotation: (e.rotation ?? 0) + degrees } : e))); };
  const layer = (front: boolean) => { if (!sel) return; commit((prev) => { const rest = prev.filter((e) => e.id !== sel.id); return front ? [...rest, sel] : [sel, ...rest]; }); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editing || (e.target instanceof HTMLElement && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
      if ((e.key === "Delete" || e.key === "Backspace") && selected) { e.preventDefault(); removeSelected(); }
      else if (e.key === "Escape") { if (plansOpen) setPlansOpen(false); else if (selected) setSelected(null); else onClose(); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); }
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  });

  // Coordenadas de la página a partir del puntero.
  const toPage = (e: { clientX: number; clientY: number }) => { const r = pageRef.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }; };

  const startMove = (e: ReactPointerEvent, el: El, mode: "move" | "resize") => {
    if (tool !== "select" || editing === el.id) return;
    e.stopPropagation(); e.preventDefault();
    setSelected(el.id);
    const start = toPage(e); const orig = { ...el };
    history.current = [...history.current.slice(-49), els];
    const move = (ev: PointerEvent) => {
      const p = toPage(ev); const dx = p.x - start.x, dy = p.y - start.y;
      if (mode === "move") update(el.id, { x: Math.round(orig.x + dx), y: Math.max(0, Math.round(orig.y + dy)) });
      else {
        let w = Math.max(20, orig.w + dx), h = Math.max(12, orig.h + dy);
        // Mantiene la proporción; con Mayús se estira libremente.
        if (!ev.shiftKey) { const k = Math.max(w / orig.w, h / orig.h); w = Math.max(20, orig.w * k); h = Math.max(12, orig.h * k); }
        update(el.id, { w: Math.round(w), h: Math.round(h) });
      }
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };

  const startDraw = (e: ReactPointerEvent) => {
    if (tool !== "draw") { setSelected(null); setEditing(null); return; }
    e.preventDefault();
    const pts = [toPage(e)]; setStroke([...pts]);
    const move = (ev: PointerEvent) => { pts.push(toPage(ev)); setStroke([...pts]); };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      setStroke(null);
      if (pts.length < 2) return;
      const pad = pen.size;
      const minX = Math.min(...pts.map((p) => p.x)) - pad, minY = Math.min(...pts.map((p) => p.y)) - pad;
      const w = Math.max(...pts.map((p) => p.x)) + pad - minX, h = Math.max(...pts.map((p) => p.y)) + pad - minY;
      const d = pts.map((p, i) => `${i ? "L" : "M"}${(p.x - minX).toFixed(1)} ${(p.y - minY).toFixed(1)}`).join(" ");
      const html = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" preserveAspectRatio="none" style="display:block;overflow:visible"><path d="${d}" fill="none" stroke="${pen.color}" stroke-width="${pen.size}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
      commit((prev) => [...prev, { id: uid(), name: "Drawing", html, x: minX, y: minY, w, h, bw: w, bh: h, kind: "draw" }]);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };

  const finishEdit = (id: string, node: HTMLDivElement | null) => { if (node) { const html = node.innerHTML; commit((prev) => prev.map((e) => (e.id === id ? { ...e, html } : e))); } setEditing(null); };

  // Carga la pista previa a la web del espacio.
  const buildHtml = () => {
    const body = els.map((e) => `<div${apOf(e.id) ? ` id="${apOf(e.id)!.id}" data-apartado="${apOf(e.id)!.name.replace(/"/g, "&quot;")}"` : ""}${e.link ? ` data-dpd-go="${e.link}"` : ""} style="${e.link ? "cursor:pointer;" : ""}position:absolute;left:${e.x}px;top:${e.y}px;width:${e.w}px;height:${e.h}px;overflow:visible"><div style="width:100%;height:100%;transform:rotate(${e.rotation ?? 0}deg);transform-origin:center center"><div style="width:${e.bw}px;height:${e.bh}px;transform:scale(${e.w / e.bw},${e.h / e.bh});transform-origin:0 0">${e.html}</div></div></div>`).join("\n");
    return `<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Depof Design</title>\n<style>${DESIGN_CSS}\nhtml,body{margin:0;padding:0;background:#ffffff}\n.dpd-page{position:relative;width:${PAGE_W}px;height:${pageH}px;margin:0 auto;transform-origin:0 0;overflow:hidden}\n</style>\n</head>\n<body>\n<div class="dpd-page" id="dpd-page">\n${body}\n</div>\n<script>(function(){var p=document.getElementById("dpd-page");function fit(){var s=Math.min(1,window.innerWidth/${PAGE_W});p.style.transform=s<1?"scale("+s+")":"none";p.style.marginLeft=s<1?"0":"auto";document.body.style.height=(${pageH}*s)+"px"}window.addEventListener("resize",fit);fit();document.addEventListener("click",function(e){var t=e.target.closest&&e.target.closest("[data-dpd-go]");if(!t)return;var d=document.getElementById(t.getAttribute("data-dpd-go"));if(d){e.preventDefault();d.scrollIntoView({behavior:"smooth",block:"start"})}})})();</script>\n</body>\n</html>\n`;
  };
  const saveToWeb = async () => {
    if (!els.length) { setSaveError("Pon algo en la pista previa primero."); return; }
    setSaveError(""); setSaving("saving");
    try {
      const html = buildHtml();
      const index = files.find((f) => f.path === "index.html" && !f.is_folder);
      const replace = !index || confirm("¿Reemplazar tu index.html con este diseño?\n\nAceptar: se reemplaza (la versión actual queda en el historial).\nCancelar: se guarda en depof-design.html.");
      const path = replace ? "index.html" : "depof-design.html";
      const existing = files.find((f) => f.path === path && !f.is_folder);
      const bytes = new Blob([html]).size - new Blob([existing?.content ?? ""]).size;
      if (!fitsInStorage(bytes)) { setSaving("idle"); return; }
      onStageChanges([{ action: existing ? "update" : "create", path, content: html, is_folder: false }]);
      void logActivity(spaceId, userName, "cargó un diseño de Depof Design en", path);
      await onSaved(path);
      setSaving("done"); window.setTimeout(() => setSaving("idle"), 2500);
    } catch (err) {
      setSaveError(`No se pudo cargar en la web: ${err instanceof Error ? err.message : "error desconocido"}`); setSaving("idle");
    }
  };

  const catTotal = useMemo(() => CATEGORIES.find((c) => c.id === category)?.total ?? 0, [category]);
  const strokePath = stroke && stroke.length > 1 ? stroke.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ") : "";
  const toolBtn = "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="depof-screen fixed inset-0 z-[70] flex flex-col bg-zinc-950 text-zinc-100" role="dialog" aria-modal="true" aria-label="Depof Design">
      <style>{DESIGN_CSS}</style>

      {/* Barra de herramientas */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-zinc-900 px-3 py-2">
        <span className="mr-2 flex shrink-0 items-center gap-2 font-bold"><Palette className="size-5 text-primary" />Depof Design</span>
        <button className={`${toolBtn} ${tool === "select" ? "border-primary bg-primary/20 text-primary" : "border-white/15 hover:bg-white/10"}`} onClick={() => setTool("select")} title="Seleccionar y mover" aria-pressed={tool === "select"}><MousePointer2 className="size-4" /><span className="hidden md:inline">Mover</span></button>
        <button className={`${toolBtn} ${tool === "draw" ? "border-primary bg-primary/20 text-primary" : "border-white/15 hover:bg-white/10"}`} onClick={() => { setTool("draw"); setSelected(null); }} title="Dibujar en la pista previa" aria-pressed={tool === "draw"}><PenLine className="size-4" /><span className="hidden md:inline">Dibujar</span></button>
        <button className={`${toolBtn} ${tool === "play" ? "border-emerald-400 bg-emerald-400/20 text-emerald-300" : "border-white/15 hover:bg-white/10"}`} onClick={() => { setTool("play"); setSelected(null); setEditing(null); }} title="Probar: toca botones, escribe y salta entre apartados" aria-pressed={tool === "play"}><Hand className="size-4" /><span className="hidden md:inline">Probar</span></button>
        {tool === "draw" && <div className="flex shrink-0 items-center gap-1 rounded-lg border border-white/15 px-2 py-1">
          {PEN_COLORS.map((c) => <button key={c} onClick={() => setPen((p) => ({ ...p, color: c }))} className={`size-5 rounded-full border ${pen.color === c ? "ring-2 ring-primary ring-offset-1 ring-offset-zinc-900" : "border-white/30"}`} style={{ background: c }} aria-label={`Color ${c}`} />)}
          <input type="range" min={2} max={30} value={pen.size} onChange={(e) => setPen((p) => ({ ...p, size: Number(e.target.value) }))} className="ml-1 w-20 accent-primary" aria-label="Grosor del lápiz" />
        </div>}
        <button className={`${toolBtn} border-white/15 hover:bg-white/10`} onClick={addText} title="Añadir el texto escrito abajo"><Type className="size-4" /><span className="hidden md:inline">Texto</span></button>
        <span className="mx-1 h-6 w-px shrink-0 bg-white/15" />
        <button className={`${toolBtn} border-red-500/40 text-red-400 hover:bg-red-500/15`} disabled={!selected} onClick={removeSelected} title={selected ? "Eliminar lo seleccionado" : "Selecciona algo en la pista previa para eliminarlo"} aria-label="Eliminar"><Trash2 className="size-4" /><span className="hidden md:inline">Eliminar</span></button>
        <button className={`${toolBtn} border-white/15 hover:bg-white/10`} disabled={!selected} onClick={duplicate} title="Duplicar"><Copy className="size-4" /></button>
        <button className={`${toolBtn} border-white/15 hover:bg-white/10`} disabled={!selected} onClick={() => resizeBy(1.15)} title="Hacer más grande"><Maximize2 className="size-4" /></button>
        <button className={`${toolBtn} border-white/15 hover:bg-white/10`} disabled={!selected} onClick={() => resizeBy(1 / 1.15)} title="Hacer más pequeño"><Minimize2 className="size-4" /></button>
        <button className={`${toolBtn} border-white/15 hover:bg-white/10`} disabled={!selected} onClick={() => rotateBy(-15)} title="Rotar 15° a la izquierda"><RotateCcw className="size-4" /></button>
        <button className={`${toolBtn} border-white/15 hover:bg-white/10`} disabled={!selected} onClick={() => rotateBy(15)} title="Rotar 15° a la derecha"><RotateCw className="size-4" /></button>
        <button className={`${toolBtn} border-white/15 hover:bg-white/10`} disabled={!selected} onClick={() => layer(true)} title="Traer al frente"><ArrowUpToLine className="size-4" /></button>
        <button className={`${toolBtn} border-white/15 hover:bg-white/10`} disabled={!selected} onClick={() => layer(false)} title="Enviar atrás"><ArrowDownToLine className="size-4" /></button>
        {sel && tool === "select" && (
          <label className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-white/15 px-2 text-sm" title="Al tocar este objeto, la web te manda a un apartado">
            <Link2 className="size-4 text-primary" />
            <select value={sel.link ?? ""} onChange={(e) => { const v = e.target.value; commit((prev) => prev.map((x): El => { if (x.id !== sel.id) return x; const { link: _old, ...rest } = x; return v ? { ...rest, link: v } : rest; })); }} className="h-8 max-w-[160px] bg-transparent text-sm outline-none" aria-label="Te manda al apartado">
              <option value="" className="bg-zinc-900">Sin enlace</option>
              {apartados.filter((a) => a.elId !== sel.id).map((a) => <option key={a.id} value={a.id} className="bg-zinc-900">Ir a {a.name} ({a.id})</option>)}
            </select>
          </label>
        )}
        <button className={`${toolBtn} border-white/15 hover:bg-white/10`} disabled={!history.current.length} onClick={undo} title="Deshacer (Ctrl+Z)"><Undo2 className="size-4" /></button>
        <button className={`${toolBtn} border-white/15 hover:bg-white/10`} disabled={!els.length} onClick={() => { if (confirm("¿Vaciar toda la pista previa?")) { commit([]); setSelected(null); } }} title="Vaciar la pista previa"><Eraser className="size-4" /></button>
        <div className="ml-auto flex shrink-0 items-center gap-1.5 pl-2">
          <button className={`${toolBtn} border-primary bg-primary text-primary-foreground hover:opacity-90`} disabled={saving === "saving"} onClick={() => void saveToWeb()} title="Carga toda la pista previa en tu web">
            {saving === "saving" ? <Loader2 className="size-4 animate-spin" /> : saving === "done" ? <Check className="size-4" /> : <Upload className="size-4" />}
            <span>{saving === "done" ? "Cargado" : "Cargar en la web"}</span>
          </button>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-lg border border-white/15 hover:bg-white/10" aria-label="Cerrar Depof Design"><X className="size-4" /></button>
        </div>
      </div>
      {saveError && <p role="alert" className="shrink-0 bg-red-500/15 px-3 py-1.5 text-center text-sm text-red-300">{saveError}</p>}

      {/* Aviso Pro */}
      {proNotice && (
        <div className="pointer-events-none absolute inset-x-0 top-14 z-30 flex justify-center px-3">
          <div className="pointer-events-auto flex max-w-xl items-start gap-3 rounded-2xl border border-amber-400/50 bg-zinc-900/95 p-4 shadow-2xl backdrop-blur" style={{ animation: "depof-license-drop .55s cubic-bezier(.2,.8,.2,1) both" }} role="alert">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-600 text-zinc-950"><Crown className="size-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">Esto es Pro</p>
              <p className="text-sm text-zinc-300">«{proNotice.split(" · ")[0]}» es un objeto Pro. Consíguelo en los planes: en el Pro desbloquearás {PRO_COUNT} objetos en Depof Design.</p>
              <div className="mt-2 flex gap-2">
                <button onClick={() => { setPlansOpen(true); setProNotice(null); }} className="rounded-lg bg-amber-400 px-3 py-1.5 text-sm font-bold text-zinc-950 hover:bg-amber-300">Ver planes</button>
                <button onClick={() => setProNotice(null)} className="rounded-lg border border-white/15 px-3 py-1.5 text-sm hover:bg-white/10">Ahora no</button>
              </div>
            </div>
            <button onClick={() => setProNotice(null)} className="text-zinc-400 hover:text-white" aria-label="Cerrar aviso"><X className="size-4" /></button>
          </div>
        </div>
      )}

      {/* Pista previa vertical (tablet) */}
      <div ref={topRef} className="relative flex min-h-0 flex-[1.35] items-center justify-center bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,.07),transparent_60%)]">
        <div className="relative rounded-[28px] border-[10px] border-zinc-800 bg-zinc-800 shadow-2xl" style={{ width: frame.w + 20, height: frame.h + 20 }}>
          <div ref={scrollRef} onScroll={onPreviewScroll} className="h-full w-full overflow-y-auto overflow-x-hidden rounded-[18px] bg-white" style={{ scrollbarWidth: "thin" }}>
            <div style={{ width: frame.w, height: pageH * scale, position: "relative" }}>
              <div ref={pageRef} onPointerDown={startDraw} className="absolute left-0 top-0 origin-top-left bg-white" style={{ width: PAGE_W, height: pageH, transform: `scale(${scale})`, cursor: tool === "draw" ? "crosshair" : "default", touchAction: tool === "draw" ? "none" : "pan-y" }}>
                {els.length === 0 && !stroke && <div className="pointer-events-none absolute inset-x-0 top-[35%] text-center text-zinc-400"><p className="text-3xl font-bold">Tu pista previa</p><p className="mt-2 text-xl">Toca cualquier objeto de abajo para ponerlo aquí</p></div>}
                {els.map((el) => {
                  const isSel = el.id === selected;
                  return (
                    <div key={el.id} onPointerDown={(e) => startMove(e, el, "move")} onClick={() => { if (tool === "play" && el.link) goTo(el.link); }} onDoubleClick={() => { if (tool === "select") { setSelected(el.id); setEditing(el.id); } }}
                      className="absolute" style={{ left: el.x, top: el.y, width: el.w, height: el.h, cursor: tool === "select" ? (editing === el.id ? "text" : "move") : tool === "play" ? (el.link ? "pointer" : "auto") : "crosshair", touchAction: tool === "play" ? "auto" : "none", outline: isSel ? `${2 / scale}px solid #6366f1` : undefined, outlineOffset: 0 }}>
                      <div className="overflow-visible" style={{ width: "100%", height: "100%", transform: `rotate(${el.rotation ?? 0}deg)`, transformOrigin: "center center" }}>
                        <div ref={editing === el.id ? (n) => { if (n && document.activeElement !== n) { n.focus(); } } : undefined}
                          contentEditable={editing === el.id} suppressContentEditableWarning spellCheck={false}
                          onBlur={editing === el.id ? (e) => finishEdit(el.id, e.currentTarget) : undefined}
                          style={{ width: el.bw, height: el.bh, transform: `scale(${el.w / el.bw}, ${el.h / el.bh})`, transformOrigin: "0 0", pointerEvents: editing === el.id || tool === "play" ? "auto" : "none", outline: "none" }}
                          dangerouslySetInnerHTML={{ __html: el.html }} />
                      </div>
                      {apOf(el.id) && tool !== "draw" && <span className="pointer-events-none absolute right-0 whitespace-nowrap rounded-bl bg-black/60 font-sans text-white" style={{ top: 0, fontSize: 11 / scale, padding: `${1 / scale}px ${5 / scale}px` }}>{apOf(el.id)!.name} · {apOf(el.id)!.id}</span>}
                      {isSel && tool === "select" && <>
                        <span className="pointer-events-none absolute left-0 whitespace-nowrap rounded bg-indigo-500 px-1.5 font-sans font-semibold text-white" style={{ top: -22 / scale, fontSize: 12 / scale, padding: `${1 / scale}px ${5 / scale}px` }}>{el.name}{editing === el.id ? " · editando" : ""}</span>
                        <span onPointerDown={(e) => startMove(e, el, "resize")} className="absolute rounded-full border-white bg-indigo-500" style={{ right: -9 / scale, bottom: -9 / scale, width: 18 / scale, height: 18 / scale, borderWidth: 2 / scale, cursor: "nwse-resize", touchAction: "none" }} aria-label="Cambiar tamaño" />
                      </>}
                    </div>
                  );
                })}
                {strokePath && <svg className="pointer-events-none absolute left-0 top-0" width={PAGE_W} height={pageH}><path d={strokePath} fill="none" stroke={pen.color} strokeWidth={pen.size} strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </div>
            </div>
          </div>
        </div>
      </div>

      <ApartadosBar apartados={apartados} active={activeAp} onPick={(a) => goTo(a.id)} empty="Pon una sección ancha de la biblioteca (Sections) y aparecerá aquí como apartado con su nombre e ID." />

      {/* Biblioteca */}
      <div className="flex min-h-0 flex-1 flex-col border-t border-white/10 bg-zinc-900">
        <div className="flex shrink-0 flex-wrap items-center gap-2 px-3 pt-2">
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {CATEGORIES.map((c) => (
              <button key={c.id} onClick={() => setCategory(c.id)} className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold transition ${category === c.id ? (c.id === "pro" ? "bg-amber-400 text-zinc-950" : "bg-primary text-primary-foreground") : "bg-white/5 text-zinc-300 hover:bg-white/10"}`} title={c.label}>
                {c.id === "pro" && <Crown className="mr-1 inline size-3.5" />}{c.english}
              </button>
            ))}
          </div>
          <span className="shrink-0 text-xs tabular-nums text-zinc-400">{nf.format(TOTAL_ITEMS)} objetos en total</span>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 px-3 py-2">
          <label className="flex min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-white/10 bg-zinc-950 px-3">
            <Search className="size-4 text-zinc-500" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Busca en inglés: hero, pricing, car, ocean…" className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-zinc-500" />
          </label>
          <label className="flex min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-white/10 bg-zinc-950 px-3">
            <Type className="size-4 text-zinc-500" />
            <input value={text} onChange={(e) => setText(e.target.value.slice(0, 160))} placeholder="Escribe tu texto (se usa en textos y títulos)" className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-zinc-500" />
          </label>
        </div>
        <p className="shrink-0 px-3 pb-1 text-xs text-zinc-500"><span className="hidden lg:inline">Toca para seleccionar · arrastra para mover · punto azul para cambiar tamaño (Mayús: libre) · doble toque para escribir · </span>{CATEGORIES.find((c) => c.id === category)?.label}: {nf.format(catTotal)} {category === "pro" ? `objetos Pro extremadamente profesionales${plan.isPro ? " · desbloqueados" : ""}` : "objetos (Simple, Professional y Enterprise)"}</p>
        <div ref={libRef} className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {items.map((item) => <LibraryCard key={item.key} item={item} text={text.trim()} locked={item.pro && !plan.isPro} onPick={() => addItem(item)} />)}
          </div>
          {items.length === 0 && !hasMore && <p className="py-8 text-center text-sm text-zinc-500">No encontramos nada con «{query}». Prueba otra palabra en inglés.</p>}
          {hasMore && <div ref={sentinel} className="flex justify-center py-6"><Loader2 className="size-5 animate-spin text-zinc-500" /></div>}
        </div>
      </div>

      {plansOpen && <PlansScreen plan={plan} onClose={() => setPlansOpen(false)} onOpenTop={() => setPlansOpen(false)} />}
    </div>
  );
}

function LibraryCard({ item, text, locked, onPick }: { item: DesignItem; text: string; locked: boolean; onPick: () => void }) {
  const W = 150, H = 104;
  const s = Math.min(W / item.w, H / item.h);
  const [title, variant] = [item.name.split(" · ")[0], item.name.split(" · ").slice(1).join(" · ")];
  return (
    <button onClick={onPick} className={`group flex flex-col overflow-hidden rounded-xl border text-left transition hover:-translate-y-0.5 ${item.pro ? "border-amber-400/40 bg-amber-400/5 hover:border-amber-400" : "border-white/10 bg-zinc-950 hover:border-primary"}`} title={item.name}>
      <div className="px-2 pt-2">
        <p className="truncate text-xs font-semibold text-zinc-100">{title}</p>
        <p className="truncate text-[10px] text-zinc-500">{variant || item.level}</p>
      </div>
      <div className="relative m-2 grid h-[104px] place-items-center overflow-hidden rounded-lg bg-[repeating-conic-gradient(#f4f4f5_0_25%,#e4e4e7_0_50%)] bg-[length:16px_16px]">
        <div style={{ width: item.w * s, height: item.h * s, overflow: "hidden", position: "relative" }}>
          <div style={{ width: item.w, height: item.h, transform: `scale(${s})`, transformOrigin: "0 0", pointerEvents: "none" }}>{item.render(text)}</div>
        </div>
        {item.pro && <span className={`absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${locked ? "bg-amber-400 text-zinc-950" : "bg-emerald-400 text-zinc-950"}`}><Crown className="size-3" />PRO</span>}
      </div>
      <span className="px-2 pb-2 text-[10px] uppercase tracking-wider text-zinc-500">{item.level}</span>
    </button>
  );
}
