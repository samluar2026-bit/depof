import { createFileRoute, Link } from "@tanstack/react-router";
import { submitSpaceChangeResult } from "@/lib/spaceChanges";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Monitor, Tablet, Smartphone, Undo2, Redo2, Save, MousePointer2, Hand, Play, Plus, Trash2, Code2, ShieldCheck, RefreshCw, X, SlidersHorizontal, Move, Eraser, Globe, Cpu, PenTool } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useUserName } from "@/lib/user";
import { buildPreview } from "@/lib/preview";
import { NextPreview } from "@/components/NextPreview";
import { WebflowIcon } from "@/components/WebflowIcon";
import { currentUser, getAuthEnabled, injectAuth, type DepofAuthUser } from "@/lib/depofAuth";
import { logActivity } from "@/lib/depofMeta";
import {
  ANIMATION_PRESETS, BREAKPOINTS, DESIGNER_CSS, DESIGNER_JSON, cleanValue, declarationsText, emptyDesigner, generateCss,
  isNextProject, nextImportChange, parseDeclarations, parseDesigner, ruleKey, selectorFor, validName,
  type Breakpoint, type DesignerData, type StyleProps,
} from "@/lib/designer";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { ApartadosBar } from "@/components/ApartadosBar";
import { findSectionApartados, pageApartados, type Apartado } from "@/lib/apartados";

export const Route = createFileRoute("/advanced-designer")({
  validateSearch: (search: Record<string, unknown>) => ({ space: typeof search["space"] === "string" ? search["space"] : "" }),
  head: () => ({ meta: [
    { title: "Advanced Designer — Depof" },
    { name: "description", content: "Diseña tu web de Depof visualmente: posiciones, tamaños, Flexbox, Grid, animaciones y estilos para móvil, tablet y PC." },
  ] }),
  component: AdvancedDesigner,
});

type FileRow = { id: string; path: string; content: string; is_folder: boolean };
type Space = { id: string; name: string; owner_name: string; domain: string | null };
type Member = { user_name: string; status: string };
type Selection = { selector: string; tag: string; label: string; crumbs: { label: string; selector: string }[] };
type Box = { x: number; y: number; w: number; h: number } | null;
type View = "design" | "next" | "deployed";
type Field = { prop: string; label: string; options?: string[]; color?: boolean };

const BP_ICON: Record<Breakpoint, typeof Monitor> = { pc: Monitor, tablet: Tablet, mobile: Smartphone };
const PREVIEW_USER: DepofAuthUser = { id: "00000000-0000-4000-8000-00000000d351", email: "vista-previa@depof.app", name: "Vista previa", created_at: new Date(0).toISOString() };
const SIZE_UNITS = ["auto", "100%", "50%", "100vw", "100vh", "fit-content", "max-content"];
const READ_PROPS = ["display", "position", "top", "right", "bottom", "left", "z-index", "width", "height", "min-width", "max-width", "min-height", "max-height", "overflow", "margin-top", "margin-right", "margin-bottom", "margin-left", "padding-top", "padding-right", "padding-bottom", "padding-left", "flex-direction", "justify-content", "align-items", "flex-wrap", "gap", "grid-template-columns", "grid-template-rows", "grid-auto-flow", "flex-grow", "flex-shrink", "flex-basis", "align-self", "grid-column", "grid-row", "font-size", "font-weight", "line-height", "letter-spacing", "color", "text-align", "background-color", "border-radius", "border", "opacity", "box-shadow", "transform", "transition", "animation-name", "animation-duration", "animation-delay", "animation-timing-function", "animation-iteration-count", "animation-direction", "animation-fill-mode"];

const SECTIONS: { id: string; title: string; fields: Field[]; when?: (display: string) => boolean }[] = [
  { id: "layout", title: "Layout", fields: [{ prop: "display", label: "Display", options: ["block", "flex", "grid", "inline-flex", "inline-grid", "inline-block", "inline", "none"] }] },
  { id: "flex", title: "Flexbox", when: (d) => d.includes("flex"), fields: [
    { prop: "flex-direction", label: "Dirección", options: ["row", "column", "row-reverse", "column-reverse"] },
    { prop: "justify-content", label: "Justificar", options: ["flex-start", "center", "flex-end", "space-between", "space-around", "space-evenly"] },
    { prop: "align-items", label: "Alinear", options: ["stretch", "flex-start", "center", "flex-end", "baseline"] },
    { prop: "flex-wrap", label: "Envolver", options: ["nowrap", "wrap", "wrap-reverse"] },
    { prop: "gap", label: "Espacio (gap)", options: ["0", "8px", "16px", "24px", "32px", "1rem", "2rem"] },
  ] },
  { id: "grid", title: "CSS Grid", when: (d) => d.includes("grid"), fields: [
    { prop: "grid-template-columns", label: "Columnas", options: ["1fr", "repeat(2, 1fr)", "repeat(3, 1fr)", "repeat(4, 1fr)", "repeat(auto-fit, minmax(220px, 1fr))", "200px 1fr"] },
    { prop: "grid-template-rows", label: "Filas", options: ["auto", "repeat(2, auto)", "repeat(3, 1fr)", "auto 1fr auto"] },
    { prop: "grid-auto-flow", label: "Flujo", options: ["row", "column", "dense", "row dense"] },
    { prop: "gap", label: "Espacio (gap)", options: ["0", "8px", "16px", "24px", "32px"] },
    { prop: "justify-items", label: "Justificar celdas", options: ["stretch", "start", "center", "end"] },
    { prop: "align-items", label: "Alinear celdas", options: ["stretch", "start", "center", "end"] },
  ] },
  { id: "child", title: "Como hijo (Flex / Grid)", fields: [
    { prop: "flex-grow", label: "Crecer", options: ["0", "1", "2"] },
    { prop: "flex-shrink", label: "Encoger", options: ["0", "1"] },
    { prop: "flex-basis", label: "Base", options: ["auto", "0", "50%", "200px"] },
    { prop: "align-self", label: "Alinearse", options: ["auto", "flex-start", "center", "flex-end", "stretch"] },
    { prop: "grid-column", label: "Columna grid", options: ["auto", "span 2", "span 3", "1 / -1"] },
    { prop: "grid-row", label: "Fila grid", options: ["auto", "span 2", "1 / -1"] },
    { prop: "order", label: "Orden", options: ["-1", "0", "1", "2"] },
  ] },
  { id: "spacing", title: "Espaciado", fields: [
    { prop: "margin-top", label: "Margen ↑" }, { prop: "margin-right", label: "Margen →" }, { prop: "margin-bottom", label: "Margen ↓" }, { prop: "margin-left", label: "Margen ←" },
    { prop: "padding-top", label: "Relleno ↑" }, { prop: "padding-right", label: "Relleno →" }, { prop: "padding-bottom", label: "Relleno ↓" }, { prop: "padding-left", label: "Relleno ←" },
  ] },
  { id: "size", title: "Tamaño", fields: [
    { prop: "width", label: "Ancho", options: SIZE_UNITS }, { prop: "height", label: "Alto", options: SIZE_UNITS },
    { prop: "min-width", label: "Ancho mín." }, { prop: "max-width", label: "Ancho máx.", options: ["none", "100%", "640px", "960px", "1200px"] },
    { prop: "min-height", label: "Alto mín.", options: ["0", "100vh", "50vh"] }, { prop: "max-height", label: "Alto máx." },
    { prop: "overflow", label: "Desborde", options: ["visible", "hidden", "auto", "scroll"] },
    { prop: "box-sizing", label: "Box sizing", options: ["content-box", "border-box"] },
  ] },
  { id: "position", title: "Posición", fields: [
    { prop: "position", label: "Posición", options: ["static", "relative", "absolute", "fixed", "sticky"] },
    { prop: "top", label: "Arriba" }, { prop: "right", label: "Derecha" }, { prop: "bottom", label: "Abajo" }, { prop: "left", label: "Izquierda" },
    { prop: "z-index", label: "Capa (z-index)", options: ["auto", "0", "1", "10", "100", "999"] },
  ] },
  { id: "type", title: "Tipografía", fields: [
    { prop: "font-size", label: "Tamaño", options: ["12px", "14px", "16px", "20px", "24px", "32px", "48px", "64px"] },
    { prop: "font-weight", label: "Grosor", options: ["300", "400", "500", "600", "700", "800", "900"] },
    { prop: "line-height", label: "Interlineado", options: ["1", "1.2", "1.5", "1.8"] },
    { prop: "letter-spacing", label: "Espaciado letras", options: ["normal", "-0.02em", "0.05em", "0.1em"] },
    { prop: "color", label: "Color", color: true },
    { prop: "text-align", label: "Alinear texto", options: ["left", "center", "right", "justify"] },
    { prop: "font-family", label: "Fuente", options: ["inherit", "system-ui, sans-serif", "Georgia, serif", "ui-monospace, monospace"] },
  ] },
  { id: "bg", title: "Fondo y bordes", fields: [
    { prop: "background-color", label: "Color de fondo", color: true },
    { prop: "background-image", label: "Imagen / degradado", options: ["none", "linear-gradient(135deg, #146ef5, #8b5cf6)", "radial-gradient(circle, #fff, #e5e7eb)"] },
    { prop: "border-radius", label: "Redondeo", options: ["0", "4px", "8px", "16px", "24px", "9999px"] },
    { prop: "border", label: "Borde", options: ["none", "1px solid #e5e7eb", "2px solid #146ef5"] },
  ] },
  { id: "effects", title: "Efectos", fields: [
    { prop: "opacity", label: "Opacidad", options: ["1", "0.8", "0.5", "0"] },
    { prop: "box-shadow", label: "Sombra", options: ["none", "0 4px 12px rgba(0,0,0,.12)", "0 20px 40px rgba(0,0,0,.2)"] },
    { prop: "transform", label: "Transformar", options: ["none", "scale(1.05)", "rotate(3deg)", "translateY(-4px)", "perspective(600px) rotateY(10deg)"] },
    { prop: "transition", label: "Transición", options: ["all 0.3s ease", "transform 0.2s ease-out", "opacity 0.5s ease"] },
    { prop: "filter", label: "Filtro", options: ["none", "blur(4px)", "grayscale(1)", "brightness(1.2)", "drop-shadow(0 4px 8px rgba(0,0,0,.3))"] },
    { prop: "cursor", label: "Cursor", options: ["auto", "pointer", "grab", "default"] },
  ] },
];

const ANIM_FIELDS: Field[] = [
  { prop: "animation-duration", label: "Duración", options: ["0.3s", "0.6s", "1s", "2s", "4s"] },
  { prop: "animation-delay", label: "Retraso", options: ["0s", "0.2s", "0.5s", "1s"] },
  { prop: "animation-timing-function", label: "Curva", options: ["ease", "ease-in", "ease-out", "ease-in-out", "linear", "cubic-bezier(0.34, 1.56, 0.64, 1)", "steps(4)"] },
  { prop: "animation-iteration-count", label: "Repeticiones", options: ["1", "2", "3", "infinite"] },
  { prop: "animation-direction", label: "Dirección", options: ["normal", "reverse", "alternate", "alternate-reverse"] },
  { prop: "animation-fill-mode", label: "Relleno", options: ["none", "forwards", "backwards", "both"] },
];

function labelFor(el: Element) {
  const tag = el.tagName.toLowerCase();
  const id = el.getAttribute("id");
  const cls = (el.getAttribute("class") ?? "").trim().split(/\s+/).filter(Boolean)[0];
  return id ? `${tag}#${id}` : cls ? `${tag}.${cls}` : tag;
}

function safeQuery(doc: Document, selector: string) {
  try { return doc.querySelector(selector); } catch { return null; }
}

function AdvancedDesigner() {
  const { space: spaceId } = Route.useSearch();
  const { name, ready } = useUserName();
  const [space, setSpace] = useState<Space | null>(null);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [data, setData] = useState<DesignerData>(emptyDesigner);
  const dataRef = useRef<DesignerData>(data);
  const [past, setPast] = useState<DesignerData[]>([]);
  const [future, setFuture] = useState<DesignerData[]>([]);
  const [dirty, setDirty] = useState(false);
  const [pendingChanges, setPendingChanges] = useState<{ action: "create" | "update"; path: string; content: string; is_folder: false }[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [bp, setBp] = useState<Breakpoint>("pc");
  const [hoverState, setHoverState] = useState<"" | ":hover">("");
  const [mode, setMode] = useState<"select" | "interact">("select");
  const modeRef = useRef(mode);
  const [view, setView] = useState<View>("design");
  const [selected, setSelected] = useState<Selection | null>(null);
  const selectedRef = useRef<Selection | null>(null);
  const [box, setBox] = useState<Box>(null);
  const [hoverBox, setHoverBox] = useState<Box>(null);
  const hoverElRef = useRef<Element | null>(null);
  const [computed, setComputed] = useState<StyleProps>({});
  const [authOn, setAuthOn] = useState(false);
  const [authUser, setAuthUser] = useState<DepofAuthUser | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [showCss, setShowCss] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const [nextFiles, setNextFiles] = useState<FileRow[] | null>(null);
  const [deployedUrl, setDeployedUrl] = useState("");
  const [size, setSize] = useState({ w: 800, h: 600 });
  const containerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [page, setPage] = useState("index.html");
  const [sections, setSections] = useState<Apartado[]>([]);
  const [activeAp, setActiveAp] = useState<string | null>(null);
  const sectionsRef = useRef<Apartado[]>([]);

  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { selectedRef.current = selected; }, [selected]);

  // Carga el espacio, sus archivos, colaboradores, el diseño guardado y depof.auth.
  const load = useCallback(async () => {
    if (!spaceId) { setLoading(false); return; }
    const [s, f, m] = await Promise.all([
      supabase.from("spaces").select("id,name,owner_name,domain").eq("id", spaceId).maybeSingle(),
      fetchAllRows((from, to) => supabase.from("files").select("id,path,content,is_folder").eq("space_id", spaceId).not("path", "like", ".depof/publicaciones/%").order("path").range(from, to)),
      supabase.from("members").select("user_name,status").eq("space_id", spaceId),
    ]);
    if (s.error || f.error) { setLoadError("No se pudo cargar el espacio. Revisa tu conexión."); setLoading(false); return; }
    if (!s.data) { setLoadError("Este espacio no existe."); setLoading(false); return; }
    setSpace(s.data as Space);
    const list = (f.data ?? []) as FileRow[];
    setFiles(list);
    setMembers((m.data ?? []) as Member[]);
    return list;
  }, [spaceId]);

  useEffect(() => {
    void (async () => {
      const list = await load();
      if (!list) return;
      const saved = parseDesigner(list.find((file) => file.path === DESIGNER_JSON)?.content);
      dataRef.current = saved; setData(saved);
      if (isNextProject(list)) { setView("next"); setNextFiles(list); }
      try { setDeployedUrl(localStorage.getItem(`depof:deployed-url:${spaceId}`) ?? ""); } catch { /* sin almacenamiento */ }
      setLoading(false);
      const enabled = await getAuthEnabled(spaceId).catch(() => false);
      setAuthOn(enabled);
      if (enabled) setAuthUser(await currentUser(spaceId).catch(() => null));
    })();
  }, [load, spaceId]);

  const isOwner = !!space && !!name && space.owner_name === name;
  const canEdit = isOwner || members.some((m) => m.user_name === name && m.status === "approved");
  const nextProject = useMemo(() => isNextProject(files), [files]);
  const css = useMemo(() => generateCss(data), [data]);

  // Vista previa del diseño: la misma que la web publicada, con depof.auth y sin el CSS guardado (se aplica en vivo).
  const srcDoc = useMemo(() => {
    const list = files.filter((file) => file.path !== DESIGNER_CSS);
    if (!list.length) return "<p style='font-family:system-ui;padding:24px'>Este espacio todavía no tiene archivos.</p>";
    const html = buildPreview(list, list.find((file) => file.path === page && !file.is_folder) ?? list.find((file) => file.path === "index.html") ?? list.find((file) => !file.is_folder), { spaceId });
    return authOn ? injectAuth(html, authUser ?? PREVIEW_USER) : html;
  }, [files, spaceId, authOn, authUser, page]);
  const pages = useMemo(() => pageApartados(files.filter((file) => !file.is_folder).map((file) => file.path)), [files]);
  const apartados = useMemo(() => [...(pages.length > 1 ? pages : []), ...sections], [pages, sections]);

  // Archivos para Next.js compilado: incluye el CSS actual y su import en _app/layout.
  const buildNextFiles = useCallback(() => {
    let list = files.filter((file) => file.path !== DESIGNER_CSS).map((file) => ({ ...file }));
    list.push({ id: "designer-css", path: DESIGNER_CSS, content: css, is_folder: false });
    const change = nextImportChange(list);
    if (change) {
      const existing = list.find((file) => file.path === change.path);
      if (existing) existing.content = change.content; else list = [...list, { id: "designer-app", path: change.path, content: change.content, is_folder: false }];
    }
    return list;
  }, [files, css]);

  const applyLiveCss = useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc?.documentElement) return;
    let style = doc.getElementById("depof-designer-live") as HTMLStyleElement | null;
    if (!style) { style = doc.createElement("style"); style.id = "depof-designer-live"; }
    style.textContent = css;
    // Al final del documento (fuera del body) para no cambiar los selectores de los elementos.
    if (style.parentNode !== doc.documentElement || doc.documentElement.lastElementChild !== style) doc.documentElement.appendChild(style);
  }, [css]);

  useEffect(() => { applyLiveCss(); }, [applyLiveCss]);

  const selectElement = useCallback((el: Element) => {
    if (el.tagName === "HTML" || el.tagName === "HEAD") return;
    const crumbs: Selection["crumbs"] = [];
    let node: Element | null = el;
    while (node && node.tagName !== "HTML") { crumbs.unshift({ label: labelFor(node), selector: selectorFor(node) }); if (node.tagName === "BODY") break; node = node.parentElement; }
    setSelected({ selector: selectorFor(el), tag: el.tagName.toLowerCase(), label: labelFor(el), crumbs });
    setPanelOpen(true);
  }, []);

  const onFrameLoad = useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc) return;
    applyLiveCss();
    const block = (event: Event) => { if (modeRef.current === "select") { event.preventDefault(); event.stopPropagation(); } };
    doc.addEventListener("click", (event) => {
      if (modeRef.current !== "select") return;
      event.preventDefault(); event.stopPropagation();
      const target = event.target as Element | null;
      if (target && target.nodeType === 1) selectElement(target);
    }, true);
    doc.addEventListener("submit", block, true);
    // Apartados: secciones grandes de esta página, con nombre e ID de Depof.
    const scan = () => { const found = findSectionApartados(doc, selectorFor); sectionsRef.current = found; setSections(found); };
    scan(); window.setTimeout(scan, 600); window.setTimeout(scan, 1800);
    const win = frameRef.current?.contentWindow;
    win?.addEventListener("scroll", () => {
      const list = sectionsRef.current; let current: string | null = null;
      for (const a of list) { const el = safeQuery(doc, a.target); if (el && el.getBoundingClientRect().top <= (win.innerHeight || 600) * 0.35) current = a.id; }
      if (current) setActiveAp(current);
    }, { passive: true });
    // Modo «Usar»: un botón o enlace a otra página .html del espacio te lleva a ese apartado.
    doc.addEventListener("click", (event) => {
      if (modeRef.current !== "interact") return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      const href = link?.getAttribute("href") ?? "";
      if (!href || /^(https?:|mailto:|tel:|#)/i.test(href)) return;
      const path = href.replace(/^\.?\//, "").split(/[?#]/)[0] || "index.html";
      const target = pages.find((pg) => pg.target === path || pg.target === `${path}.html` || pg.target === `${path}/index.html`);
      if (target) { event.preventDefault(); setPage(target.target); setActiveAp(target.id); }
    });
    doc.addEventListener("mouseover", (event) => { hoverElRef.current = modeRef.current === "select" ? (event.target as Element) : null; }, true);
    doc.addEventListener("mouseleave", () => { hoverElRef.current = null; });
  }, [applyLiveCss, selectElement, pages]);

  // Recuadros de selección y de hover sobre el lienzo.
  useEffect(() => {
    let raf = 0;
    const same = (a: Box, b: Box) => (!a && !b) || (!!a && !!b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5);
    const measure = (el: Element | null): Box => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    const tick = () => {
      const doc = view === "design" ? frameRef.current?.contentDocument : null;
      const sel = selectedRef.current;
      const next = doc && sel ? measure(safeQuery(doc, sel.selector)) : null;
      setBox((prev) => (same(prev, next) ? prev : next));
      const hov = doc && hoverElRef.current && hoverElRef.current.isConnected ? measure(hoverElRef.current) : null;
      setHoverBox((prev) => (same(prev, hov) ? prev : hov));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view]);

  // Valores reales calculados del elemento seleccionado (se muestran como pista en cada campo).
  useEffect(() => {
    if (!selected || view !== "design") { setComputed({}); return; }
    const t = window.setTimeout(() => {
      const doc = frameRef.current?.contentDocument;
      const el = doc ? safeQuery(doc, selected.selector) : null;
      const win = frameRef.current?.contentWindow;
      if (!el || !win) { setComputed({}); return; }
      const cs = win.getComputedStyle(el);
      const out: StyleProps = {};
      for (const prop of READ_PROPS) out[prop] = cs.getPropertyValue(prop);
      setComputed(out);
    }, 80);
    return () => window.clearTimeout(t);
  }, [selected, css, bp, view, frameKey, box?.w, box?.h]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => { if (entry) setSize({ w: entry.contentRect.width, h: entry.contentRect.height }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ---- Edición ----
  const commit = useCallback((next: DesignerData, record: boolean) => {
    if (record) { setPast((p) => [...p.slice(-59), dataRef.current]); setFuture([]); }
    dataRef.current = next; setData(next); setDirty(true);
  }, []);
  const snapshot = useCallback(() => { setPast((p) => [...p.slice(-59), dataRef.current]); setFuture([]); }, []);

  const key = selected ? ruleKey(selected.selector, hoverState) : "";
  const props = (key && data.rules[key]?.[bp]) || {};

  const applyProps = useCallback((patch: StyleProps, record: boolean) => {
    const sel = selectedRef.current;
    if (!sel || !canEdit) return;
    const k = ruleKey(sel.selector, hoverState);
    const prev = dataRef.current;
    const rule = { ...(prev.rules[k] ?? {}) };
    const current = { ...(rule[bp] ?? {}) };
    for (const [p, v] of Object.entries(patch)) { const c = cleanValue(v); if (c) current[p] = c; else delete current[p]; }
    if (Object.keys(current).length) rule[bp] = current; else delete rule[bp];
    const rules = { ...prev.rules };
    if (Object.keys(rule).length) rules[k] = rule; else delete rules[k];
    commit({ ...prev, rules }, record);
  }, [bp, hoverState, canEdit, commit]);

  const undo = () => { const prev = past.at(-1); if (!prev) return; setPast(past.slice(0, -1)); setFuture((f) => [dataRef.current, ...f]); dataRef.current = prev; setData(prev); setDirty(true); };
  const redo = () => { const [next, ...rest] = future; if (!next) return; setFuture(rest); setPast((p) => [...p, dataRef.current]); dataRef.current = next; setData(next); setDirty(true); };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); void save(); }
      if (event.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const W = BREAKPOINTS.find((b) => b.id === bp)!.width;
  const scale = Math.min(1, Math.max(0.1, (size.w - 16) / W));

  // Arrastrar para mover y redimensionar el elemento seleccionado.
  const startDrag = (kind: "move" | "resize-x" | "resize-y" | "resize", event: React.PointerEvent) => {
    if (!canEdit || !selected) return;
    event.preventDefault(); event.stopPropagation();
    const doc = frameRef.current?.contentDocument;
    const win = frameRef.current?.contentWindow;
    const el = doc ? safeQuery(doc, selected.selector) : null;
    if (!el || !win) return;
    const cs = win.getComputedStyle(el);
    const startX = event.clientX, startY = event.clientY;
    const num = (v: string) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 0);
    const start = { left: num(cs.left), top: num(cs.top), w: num(cs.width), h: num(cs.height), static: cs.position === "static" };
    snapshot();
    const move = (e: PointerEvent) => {
      const dx = (e.clientX - startX) / scale, dy = (e.clientY - startY) / scale;
      if (kind === "move") applyProps({ ...(start.static ? { position: "relative" } : {}), left: `${Math.round(start.left + dx)}px`, top: `${Math.round(start.top + dy)}px` }, false);
      else applyProps({
        ...(kind !== "resize-y" ? { width: `${Math.max(1, Math.round(start.w + dx))}px` } : {}),
        ...(kind !== "resize-x" ? { height: `${Math.max(1, Math.round(start.h + dy))}px` } : {}),
      }, false);
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const playAnimation = () => {
    const doc = frameRef.current?.contentDocument;
    const el = selected && doc ? (safeQuery(doc, selected.selector) as HTMLElement | null) : null;
    if (!el) return;
    el.style.animation = "none"; void el.offsetHeight; el.style.animation = "";
  };

  const usePreset = (name: string) => {
    if (!name || !ANIMATION_PRESETS[name]) return;
    const prev = dataRef.current;
    const withKf = prev.keyframes[name] ? prev : { ...prev, keyframes: { ...prev.keyframes, [name]: ANIMATION_PRESETS[name] } };
    snapshot();
    dataRef.current = withKf;
    applyProps({
      "animation-name": name,
      "animation-duration": props["animation-duration"] || "0.8s",
      "animation-timing-function": props["animation-timing-function"] || "ease-out",
      "animation-fill-mode": props["animation-fill-mode"] || "both",
    }, false);
    window.setTimeout(playAnimation, 60);
  };

  // ---- Guardar en los archivos del espacio ----
  const save = async () => {
    if (!canEdit || !spaceId || saving) return;
    setSaving(true); setNotice("");
    try {
      const changes = [
        { path: DESIGNER_JSON, content: JSON.stringify(dataRef.current, null, 2) },
        { path: DESIGNER_CSS, content: generateCss(dataRef.current) },
      ];
      const nextChange = nextImportChange(files);
      if (nextChange) changes.push(nextChange);
      const staged = changes.flatMap((change) => {
        const existing = files.find((file) => file.path === change.path && !file.is_folder);
        if (existing?.content === change.content) return [];
        return [{ action: existing ? "update" as const : "create" as const, path: change.path, content: change.content, is_folder: false as const }];
      });
      setPendingChanges((current) => {
        const next = [...current];
        for (const operation of staged) {
          const index = next.findIndex((item) => item.path === operation.path);
          if (index >= 0) next[index] = operation; else next.push(operation);
        }
        return next;
      });
      setDirty(false);
      setNotice("Cambios preparados. Pulsa «Publish Changes» para enviarlos a revisión.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo guardar el diseño.");
    } finally {
      setSaving(false);
    }
  };

  const publishChanges = async () => {
    if (!canEdit || !spaceId || !name || !pendingChanges.length) return;
    setSaving(true);
    const summary = `Advanced Designer: ${pendingChanges.length} archivos preparados: ${pendingChanges.slice(0, 3).map((item) => item.path).join(", ")}${pendingChanges.length > 3 ? " y más" : ""}.`;
    const { error } = await submitSpaceChangeResult(spaceId, name, summary, pendingChanges as never);
    if (error) setNotice(error.message);
    else { setPendingChanges([]); setNotice("Cambios enviados a la sección «Cambios» del espacio. Todavía esperan autorización."); }
    setSaving(false);
  };

  const pickApartado = (a: Apartado) => {
    setActiveAp(a.id);
    if (a.kind === "page") { if (a.target !== page) { setPage(a.target); setSections([]); setSelected(null); } return; }
    const doc = frameRef.current?.contentDocument;
    const el = doc ? (safeQuery(doc, a.target) as HTMLElement | null) : null;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    const before = el.style.outline; el.style.outline = "3px solid #6366f1";
    window.setTimeout(() => { el.style.outline = before; }, 1200);
  };

  // ---- Pantallas especiales ----
  if (!spaceId) return <CenterMessage title="Abre el Advanced Designer desde un espacio" text="Entra a tu espacio y toca el botón Advanced Designer." />;
  if (loading || !ready) return <CenterMessage title="Cargando Advanced Designer…" />;
  if (loadError || !space) return <CenterMessage title={loadError || "No se pudo abrir el espacio"} />;

  const display = computed["display"] || props["display"] || "block";
  const deployedSrc = deployedUrl || (space.domain ? `/p/${space.domain}` : "");
  const keyframeNames = Object.keys(data.keyframes);

  const panel = selected ? (
    <div className="space-y-3 p-3 text-xs">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate font-mono text-sm font-semibold text-primary">{selected.label}</p>
          <button type="button" onClick={() => setSelected(null)} className="rounded p-1 text-white/60 hover:bg-white/10" aria-label="Quitar selección"><X className="size-4" /></button>
        </div>
        <div className="flex flex-wrap gap-1">
          {selected.crumbs.slice(-5).map((crumb, index, all) => (
            <button key={crumb.selector} type="button" onClick={() => setSelected({ ...selected, selector: crumb.selector, label: crumb.label, crumbs: selected.crumbs.slice(0, selected.crumbs.length - (all.length - 1 - index)) })} className={`rounded px-1.5 py-0.5 font-mono ${index === all.length - 1 ? "bg-primary text-white" : "bg-white/10 text-white/70 hover:bg-white/20"}`}>{crumb.label}</button>
          ))}
        </div>
        <div className="flex items-center gap-1 pt-1">
          <span className="text-white/50">Estado:</span>
          {(["", ":hover"] as const).map((s) => (
            <button key={s || "normal"} type="button" onClick={() => setHoverState(s)} className={`rounded px-2 py-0.5 ${hoverState === s ? "bg-white text-black" : "bg-white/10 text-white/80"}`}>{s ? "Hover" : "Normal"}</button>
          ))}
          <button type="button" disabled={!canEdit || !Object.keys(props).length} onClick={() => { snapshot(); applyProps(Object.fromEntries(Object.keys(props).map((p) => [p, ""])), false); }} className="ml-auto inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-white/80 hover:bg-white/20 disabled:opacity-40" title={`Borrar estilos de este elemento en ${BREAKPOINTS.find((b) => b.id === bp)!.label}`}><Eraser className="size-3" />Limpiar</button>
        </div>
        <p className="text-[11px] text-white/45">Editando en <b className="text-white/80">{BREAKPOINTS.find((b) => b.id === bp)!.label}</b>{bp !== "pc" ? " (solo cambia esta pantalla y las más pequeñas)" : " (base: aplica a todas las pantallas)"}.</p>
      </div>

      {SECTIONS.filter((section) => !section.when || section.when(display)).map((section) => (
        <Section key={section.id} title={section.title} defaultOpen={["layout", "flex", "grid", "size", "position"].includes(section.id)}>
          <div className="grid grid-cols-2 gap-2">
            {section.fields.map((field) => (
              <PropField key={field.prop} field={field} value={props[field.prop] ?? ""} hint={hoverState ? "" : computed[field.prop] ?? ""} disabled={!canEdit} onFocus={snapshot} onChange={(v) => applyProps({ [field.prop]: v }, false)} />
            ))}
          </div>
          {section.id === "layout" && (
            <div className="mt-2 flex flex-wrap gap-1">
              {[["Fila flex", { display: "flex", "flex-direction": "row", "align-items": "center", gap: "16px" }], ["Columna flex", { display: "flex", "flex-direction": "column", gap: "16px" }], ["Centrar todo", { display: "flex", "justify-content": "center", "align-items": "center" }], ["Grid 3 col.", { display: "grid", "grid-template-columns": "repeat(3, 1fr)", gap: "24px" }], ["Grid adaptable", { display: "grid", "grid-template-columns": "repeat(auto-fit, minmax(220px, 1fr))", gap: "24px" }]].map(([label, patch]) => (
                <button key={label as string} type="button" disabled={!canEdit} onClick={() => applyProps(patch as StyleProps, true)} className="rounded bg-white/10 px-2 py-1 text-white/80 hover:bg-primary hover:text-white disabled:opacity-40">{label as string}</button>
              ))}
            </div>
          )}
        </Section>
      ))}

      <Section title="Animaciones" defaultOpen>
        <div className="grid grid-cols-2 gap-2">
          <label className="col-span-2 space-y-1"><span className="text-white/60">Preset</span>
            <select disabled={!canEdit} value="" onChange={(e) => usePreset(e.target.value)} className="h-8 w-full rounded border border-white/15 bg-card px-2 text-white">
              <option value="">Añadir animación…</option>
              {Object.keys(ANIMATION_PRESETS).map((n) => <option key={n} value={n}>{n.replace("dp-", "")}</option>)}
            </select>
          </label>
          <PropField field={{ prop: "animation-name", label: "Keyframes (separa con comas)", options: ["none", ...keyframeNames] }} value={props["animation-name"] ?? ""} hint={hoverState ? "" : computed["animation-name"] ?? ""} disabled={!canEdit} onFocus={snapshot} onChange={(v) => applyProps({ "animation-name": v }, false)} wide />
          {ANIM_FIELDS.map((field) => (
            <PropField key={field.prop} field={field} value={props[field.prop] ?? ""} hint={hoverState ? "" : computed[field.prop] ?? ""} disabled={!canEdit} onFocus={snapshot} onChange={(v) => applyProps({ [field.prop]: v }, false)} />
          ))}
        </div>
        <button type="button" onClick={playAnimation} className="mt-2 inline-flex items-center gap-1 rounded bg-primary px-2.5 py-1 font-medium text-white hover:bg-primary/90"><Play className="size-3" />Reproducir</button>
        <KeyframesEditor data={data} disabled={!canEdit} onChange={(keyframes) => commit({ ...dataRef.current, keyframes }, true)} />
      </Section>
    </div>
  ) : (
    <div className="space-y-3 p-4 text-sm text-white/70">
      <p className="font-semibold text-white">Selecciona un elemento</p>
      <p>Toca cualquier parte de la web en el lienzo para editar su posición, tamaño, Flexbox, Grid y animaciones.</p>
      <ul className="list-disc space-y-1 pl-4 text-xs text-white/55">
        <li>Arrastra el cuadro azul para moverlo y las esquinas para cambiar su tamaño.</li>
        <li>Cambia entre PC, Tablet y Móvil: cada pantalla tiene sus propios estilos.</li>
        <li>Usa el modo mano para usar la web normal (botones, login de depof.auth).</li>
      </ul>
      {view !== "design" && <p className="rounded bg-white/10 p-2 text-xs">Para seleccionar elementos cambia a la vista <b>Diseño</b>.</p>}
    </div>
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-white">
      {/* Barra superior */}
      <header className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-card px-2 py-1.5">
        <Link to="/space/$id" params={{ id: spaceId }} onClick={(e) => { if (dirty && !confirm("Tienes cambios sin guardar. ¿Salir igualmente?")) e.preventDefault(); }} className="inline-flex size-8 shrink-0 items-center justify-center rounded hover:bg-white/10" aria-label="Volver al espacio"><ArrowLeft className="size-4" /></Link>
        <WebflowIcon className="size-5 shrink-0" />
        <div className="mr-1 min-w-0 shrink">
          <p className="truncate text-sm font-semibold leading-tight">Advanced Designer</p>
          <p className="truncate text-[11px] leading-tight text-white/50">{space.name}{!canEdit && " · solo lectura"}</p>
        </div>
        <div className="mx-auto flex shrink-0 items-center rounded-md bg-black/30 p-0.5">
          {BREAKPOINTS.map((b) => { const Icon = BP_ICON[b.id]; return (
            <button key={b.id} type="button" onClick={() => setBp(b.id)} className={`inline-flex h-7 items-center gap-1 rounded px-2 text-xs transition-colors ${bp === b.id ? "bg-primary text-white" : "text-white/70 hover:bg-white/10"}`} title={`${b.label} (${b.width}px)`} aria-pressed={bp === b.id}><Icon className="size-4" /><span className="hidden md:inline">{b.label}</span></button>
          ); })}
        </div>
        <button type="button" onClick={undo} disabled={!past.length} className="inline-flex size-8 shrink-0 items-center justify-center rounded hover:bg-white/10 disabled:opacity-30" aria-label="Deshacer" title="Deshacer (Ctrl+Z)"><Undo2 className="size-4" /></button>
        <button type="button" onClick={redo} disabled={!future.length} className="inline-flex size-8 shrink-0 items-center justify-center rounded hover:bg-white/10 disabled:opacity-30" aria-label="Rehacer" title="Rehacer (Ctrl+Shift+Z)"><Redo2 className="size-4" /></button>
        <button type="button" onClick={() => setShowCss((v) => !v)} className={`inline-flex size-8 shrink-0 items-center justify-center rounded hover:bg-white/10 ${showCss ? "bg-white/15" : ""}`} aria-label="Ver CSS generado" title="Ver CSS generado"><Code2 className="size-4" /></button>
        {canEdit && <button type="button" onClick={() => void save()} disabled={saving || !dirty} className="inline-flex h-8 shrink-0 items-center gap-1 rounded bg-primary px-3 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"><Save className="size-4" />{saving ? "Guardando…" : dirty ? "Guardar" : "Guardado"}</button>}
        {canEdit && pendingChanges.length > 0 && <button type="button" onClick={() => void publishChanges()} disabled={saving} className="inline-flex h-8 shrink-0 items-center gap-1 rounded border border-primary px-3 text-sm font-medium text-primary disabled:opacity-50">Publish Changes ({pendingChanges.length})</button>}
      </header>

      {/* Barra de vista */}
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-white/10 bg-muted px-2 py-1 text-xs">
        <ViewTab active={view === "design"} onClick={() => setView("design")} icon={<PenTool className="size-3.5" />} label="Diseño" />
        {nextProject && <ViewTab active={view === "next"} onClick={() => { setView("next"); setNextFiles(buildNextFiles()); }} icon={<Cpu className="size-3.5" />} label="Next.js compilado" />}
        <ViewTab active={view === "deployed"} onClick={() => setView("deployed")} icon={<Globe className="size-3.5" />} label="Desplegada" />
        <span className="mx-1 h-4 w-px bg-white/15" />
        {view === "design" && <>
          <button type="button" onClick={() => setMode("select")} className={`inline-flex h-7 items-center gap-1 rounded px-2 ${mode === "select" ? "bg-white text-black" : "text-white/70 hover:bg-white/10"}`} title="Seleccionar elementos"><MousePointer2 className="size-3.5" />Seleccionar</button>
          <button type="button" onClick={() => { setMode("interact"); hoverElRef.current = null; }} className={`inline-flex h-7 items-center gap-1 rounded px-2 ${mode === "interact" ? "bg-white text-black" : "text-white/70 hover:bg-white/10"}`} title="Usar la web normalmente"><Hand className="size-3.5" />Usar</button>
          <button type="button" onClick={() => setFrameKey((k) => k + 1)} className="inline-flex h-7 items-center gap-1 rounded px-2 text-white/70 hover:bg-white/10" title="Recargar la vista previa"><RefreshCw className="size-3.5" /></button>
        </>}
        {view === "next" && <button type="button" onClick={() => setNextFiles(buildNextFiles())} className="inline-flex h-7 items-center gap-1 rounded px-2 text-white/70 hover:bg-white/10" title="Volver a compilar con los cambios actuales"><RefreshCw className="size-3.5" />Recompilar con cambios</button>}
        {view === "deployed" && (
          <input value={deployedUrl} onChange={(e) => { const v = e.target.value.trim(); setDeployedUrl(v); try { localStorage.setItem(`depof:deployed-url:${spaceId}`, v); } catch { /* sin almacenamiento */ } }} placeholder={space.domain ? `/p/${space.domain} o https://mi-web.vercel.app` : "https://mi-web.vercel.app"} className="h-7 min-w-[220px] flex-1 rounded border border-white/15 bg-black/30 px-2 text-white placeholder:text-white/35" aria-label="URL desplegada" />
        )}
        {authOn && <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded bg-green-600/25 px-2 py-0.5 text-green-300" title={authUser ? `Sesión de depof.auth: ${authUser.email}` : "depof.auth activo con un usuario de vista previa"}><ShieldCheck className="size-3.5" />depof.auth {authUser ? authUser.email : "(usuario de prueba)"}</span>}
        {canEdit && view === "design" && <button type="button" onClick={() => setPanelOpen((v) => !v)} className="ml-auto inline-flex h-7 shrink-0 items-center gap-1 rounded px-2 text-white/80 hover:bg-white/10 lg:hidden"><SlidersHorizontal className="size-3.5" />Estilos</button>}
      </div>

      {notice && <div className="flex shrink-0 items-center gap-2 bg-primary/20 px-3 py-1.5 text-xs text-primary-foreground"><span className="flex-1">{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Cerrar aviso"><X className="size-3.5" /></button></div>}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-h-0 flex-1 flex-col">
        {/* Lienzo */}
        <div ref={containerRef} className="relative min-h-0 flex-1 overflow-hidden bg-background p-2">
          <div className="relative mx-auto h-full" style={{ width: W * scale }}>
            <div className="absolute left-0 top-0 overflow-hidden bg-white shadow-2xl" style={{ width: W, height: (size.h - 16) / scale, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
              {view === "design" && <>
                <iframe key={`${frameKey}-${srcDoc.length}`} ref={frameRef} title="Lienzo del Advanced Designer" srcDoc={srcDoc} onLoad={onFrameLoad} className="block h-full w-full border-0" />
                <div className="pointer-events-none absolute inset-0">
                  {mode === "select" && hoverBox && <div className="absolute border border-dashed border-primary/70" style={{ left: hoverBox.x, top: hoverBox.y, width: hoverBox.w, height: hoverBox.h }} />}
                  {box && (
                    <div className="absolute border-2 border-primary" style={{ left: box.x, top: box.y, width: box.w, height: box.h, borderWidth: 2 / scale }}>
                      <span className="absolute left-0 whitespace-nowrap bg-primary px-1 font-mono text-white" style={{ top: -18 / scale, fontSize: 11 / scale, lineHeight: `${16 / scale}px` }}>{selected?.label} {Math.round(box.w)}×{Math.round(box.h)}</span>
                      {canEdit && <>
                        <button type="button" onPointerDown={(e) => startDrag("move", e)} className="pointer-events-auto absolute flex cursor-move touch-none items-center justify-center rounded-full bg-primary text-white shadow" style={{ left: -12 / scale, top: -12 / scale, width: 24 / scale, height: 24 / scale }} aria-label="Mover"><Move style={{ width: 14 / scale, height: 14 / scale }} /></button>
                        <span onPointerDown={(e) => startDrag("resize-x", e)} className="pointer-events-auto absolute top-1/2 cursor-ew-resize touch-none rounded-sm border border-primary bg-white" style={{ right: -6 / scale, width: 12 / scale, height: 12 / scale, marginTop: -6 / scale }} />
                        <span onPointerDown={(e) => startDrag("resize-y", e)} className="pointer-events-auto absolute left-1/2 cursor-ns-resize touch-none rounded-sm border border-primary bg-white" style={{ bottom: -6 / scale, width: 12 / scale, height: 12 / scale, marginLeft: -6 / scale }} />
                        <span onPointerDown={(e) => startDrag("resize", e)} className="pointer-events-auto absolute cursor-nwse-resize touch-none rounded-sm border border-primary bg-white" style={{ right: -7 / scale, bottom: -7 / scale, width: 14 / scale, height: 14 / scale }} />
                      </>}
                    </div>
                  )}
                </div>
              </>}
              {view === "next" && nextFiles && <NextPreview files={nextFiles} fallback={srcDoc} title="Next.js compilado" className="h-full w-full border-0" />}
              {view === "deployed" && (deployedSrc
                ? <iframe key={deployedSrc} title="Web desplegada" src={deployedSrc} className="block h-full w-full border-0" />
                : <div className="grid h-full place-items-center p-6 text-center font-sans text-gray-600"><div><p className="text-lg font-semibold">Todavía no está desplegada</p><p className="text-sm">Publica el espacio o pega arriba la URL de Vercel para verla aquí.</p></div></div>)}
            </div>
          </div>
          {showCss && (
            <div className="absolute inset-x-2 bottom-2 max-h-[45%] overflow-auto rounded-lg border border-white/15 bg-black/90 p-3 font-mono text-[11px] text-green-300 shadow-xl">
              <div className="mb-2 flex items-center justify-between font-sans text-xs text-white/70"><span>{DESIGNER_CSS} (generado)</span><button type="button" onClick={() => setShowCss(false)} aria-label="Cerrar CSS"><X className="size-4" /></button></div>
              <pre className="whitespace-pre-wrap">{css}</pre>
            </div>
          )}
        </div>
        {view === "design" && <ApartadosBar apartados={apartados} active={activeAp} onPick={pickApartado} empty="Esta página todavía no tiene secciones grandes. Añade secciones (header, section, footer) y aparecerán aquí." />}
        </div>

        {/* Panel de estilos: lateral en PC, hoja inferior en móvil */}
        <aside className={`${panelOpen ? "flex" : "hidden"} max-h-[48vh] min-h-0 shrink-0 flex-col overflow-y-auto border-t border-white/10 bg-card lg:flex lg:max-h-none lg:w-80 lg:border-l lg:border-t-0`}>
          {panel}
        </aside>
      </div>
    </div>
  );
}

function CenterMessage({ title, text }: { title: string; text?: string }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6 text-center text-white">
      <div className="space-y-3">
        <WebflowIcon className="mx-auto size-10" />
        <h1 className="text-xl font-semibold">{title}</h1>
        {text && <p className="text-sm text-white/60">{text}</p>}
        <Link to="/" className="inline-block text-sm text-primary underline">Ir a Depof</Link>
      </div>
    </main>
  );
}

function ViewTab({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return <button type="button" onClick={onClick} className={`inline-flex h-7 shrink-0 items-center gap-1 rounded px-2 transition-colors ${active ? "bg-primary text-white" : "text-white/70 hover:bg-white/10"}`}>{icon}{label}</button>;
}

function Section({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group rounded-md border border-white/10 bg-black/15">
      <summary className="cursor-pointer select-none list-none px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-white/70 group-open:border-b group-open:border-white/10">{title}</summary>
      <div className="p-2.5">{children}</div>
    </details>
  );
}

function PropField({ field, value, hint, disabled, onChange, onFocus, wide }: { field: Field; value: string; hint: string; disabled: boolean; onChange: (v: string) => void; onFocus: () => void; wide?: boolean }) {
  const listId = field.options ? `dl-${field.prop}` : undefined;
  const colorValue = /^#[0-9a-f]{6}$/i.test(value) ? value : rgbToHex(hint) ?? "#000000";
  return (
    <label className={`min-w-0 space-y-1 ${wide ? "col-span-2" : ""}`}>
      <span className={`block truncate ${value ? "text-primary" : "text-white/55"}`} title={field.prop}>{field.label}</span>
      <span className="flex gap-1">
        {field.color && <input type="color" disabled={disabled} value={colorValue} onFocus={onFocus} onChange={(e) => onChange(e.target.value)} className="h-8 w-8 shrink-0 cursor-pointer rounded border border-white/15 bg-transparent p-0.5" aria-label={`${field.label} (selector de color)`} />}
        <input
          value={value}
          disabled={disabled}
          list={listId}
          placeholder={hint && hint !== "none" && hint.length < 40 ? hint : hint ? hint.slice(0, 38) + "…" : ""}
          onFocus={onFocus}
          onChange={(e) => onChange(e.target.value)}
          className={`h-8 w-full min-w-0 rounded border bg-background px-2 font-mono text-[11px] text-white placeholder:text-white/30 focus:border-primary focus:outline-none disabled:opacity-60 ${value ? "border-primary/60" : "border-white/15"}`}
        />
      </span>
      {listId && <datalist id={listId}>{field.options!.map((o) => <option key={o} value={o} />)}</datalist>}
    </label>
  );
}

function rgbToHex(value: string) {
  const m = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return null;
  return "#" + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("");
}

// Editor de keyframes con varios pasos para animaciones complejas.
function KeyframesEditor({ data, disabled, onChange }: { data: DesignerData; disabled: boolean; onChange: (k: DesignerData["keyframes"]) => void }) {
  const names = Object.keys(data.keyframes);
  const [active, setActive] = useState(names[0] ?? "");
  const [newName, setNewName] = useState("");
  const steps = data.keyframes[active] ?? [];
  useEffect(() => { if (active && !data.keyframes[active]) setActive(Object.keys(data.keyframes)[0] ?? ""); }, [data.keyframes, active]);
  const update = (next: typeof steps) => onChange({ ...data.keyframes, [active]: next });
  const create = () => {
    const n = newName.trim();
    if (!validName(n) || data.keyframes[n]) return;
    onChange({ ...data.keyframes, [n]: [{ offset: 0, props: { opacity: "0", transform: "translateY(20px)" } }, { offset: 100, props: { opacity: "1", transform: "translateY(0)" } }] });
    setActive(n); setNewName("");
  };
  return (
    <details className="mt-3 rounded border border-white/10">
      <summary className="cursor-pointer px-2 py-1.5 text-white/70">Keyframes avanzados ({names.length})</summary>
      <div className="space-y-2 p-2">
        <div className="flex gap-1">
          <input value={newName} disabled={disabled} onChange={(e) => setNewName(e.target.value.replace(/\s+/g, "-"))} placeholder="nombre-animacion" className="h-7 min-w-0 flex-1 rounded border border-white/15 bg-background px-2 font-mono text-white" />
          <button type="button" disabled={disabled || !validName(newName.trim())} onClick={create} className="inline-flex items-center gap-1 rounded bg-white/10 px-2 hover:bg-white/20 disabled:opacity-40"><Plus className="size-3" />Crear</button>
        </div>
        {names.length > 0 && (
          <div className="flex gap-1">
            <select value={active} onChange={(e) => setActive(e.target.value)} className="h-7 min-w-0 flex-1 rounded border border-white/15 bg-card px-2 text-white">{names.map((n) => <option key={n} value={n}>{n}</option>)}</select>
            <button type="button" disabled={disabled || !active} onClick={() => { const { [active]: _removed, ...rest } = data.keyframes; onChange(rest); }} className="rounded bg-white/10 px-2 text-red-300 hover:bg-red-500/20 disabled:opacity-40" aria-label="Borrar keyframes"><Trash2 className="size-3.5" /></button>
          </div>
        )}
        {active && steps.map((step, index) => (
          <StepEditor key={`${active}-${index}`} step={step} disabled={disabled}
            onChange={(next) => update(steps.map((s, i) => (i === index ? next : s)))}
            onRemove={() => update(steps.filter((_, i) => i !== index))} />
        ))}
        {active && <button type="button" disabled={disabled} onClick={() => update([...steps, { offset: 50, props: { transform: "scale(1.1)" } }])} className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 hover:bg-white/20 disabled:opacity-40"><Plus className="size-3" />Añadir paso</button>}
        {active && <p className="text-[11px] text-white/45">Usa <code className="text-white/70">{active}</code> en «Keyframes». Puedes combinar varias: <code className="text-white/70">dp-subir, dp-flotar</code> con duraciones <code className="text-white/70">0.8s, 3s</code>.</p>}
      </div>
    </details>
  );
}

function StepEditor({ step, disabled, onChange, onRemove }: { step: { offset: number; props: StyleProps }; disabled: boolean; onChange: (s: { offset: number; props: StyleProps }) => void; onRemove: () => void }) {
  const [text, setText] = useState(declarationsText(step.props));
  return (
    <div className="space-y-1 rounded bg-black/25 p-1.5">
      <div className="flex items-center gap-1">
        <input type="number" min={0} max={100} disabled={disabled} value={step.offset} onChange={(e) => onChange({ ...step, offset: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} className="h-7 w-16 rounded border border-white/15 bg-background px-2 font-mono text-white" aria-label="Porcentaje del paso" />
        <span className="text-white/50">%</span>
        <button type="button" disabled={disabled} onClick={onRemove} className="ml-auto rounded p-1 text-red-300 hover:bg-red-500/20 disabled:opacity-40" aria-label="Quitar paso"><Trash2 className="size-3.5" /></button>
      </div>
      <textarea value={text} disabled={disabled} rows={2} onChange={(e) => setText(e.target.value)} onBlur={() => onChange({ ...step, props: parseDeclarations(text) })} placeholder="transform: rotate(10deg); opacity: 0.5" className="w-full rounded border border-white/15 bg-background px-2 py-1 font-mono text-[11px] text-white" />
    </div>
  );
}
