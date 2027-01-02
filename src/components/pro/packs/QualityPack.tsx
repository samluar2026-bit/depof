// Pack Calidad: auditoría de accesibilidad, SEO y enlaces rotos de todas las páginas HTML.
// No necesita servidor: analiza los archivos en el navegador. El historial de puntuaciones
// se guarda en la base de datos Depof (tabla depof_pack_quality) y lo ve todo el equipo.
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Play, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate, isMetaPath } from "@/lib/depofMeta";
import { addQuality, listQuality } from "@/lib/packsDb";
import type { ProContext } from "../types";

type Severity = "alta" | "media" | "baja";
type Issue = { severity: Severity; category: "Accesibilidad" | "SEO" | "Enlaces" | "Buenas prácticas"; text: string };
type PageReport = { path: string; score: number; issues: Issue[] };
type HistoryEntry = { at: string; score: number; issues: number };
const WEIGHT: Record<Severity, number> = { alta: 12, media: 6, baja: 2 };

function resolve(from: string, href: string) {
  const base = from.split("/").slice(0, -1);
  const parts = (href.startsWith("/") ? href.slice(1).split("/") : [...base, ...href.split("/")]);
  const out: string[] = [];
  for (const p of parts) { if (p === "..") out.pop(); else if (p && p !== ".") out.push(p); }
  return out.join("/");
}

export function auditPage(path: string, html: string, paths: Set<string>): PageReport {
  const issues: Issue[] = [];
  const add = (severity: Severity, category: Issue["category"], text: string) => issues.push({ severity, category, text });
  const doc = new DOMParser().parseFromString(html, "text/html");
  if (!doc.documentElement.getAttribute("lang")) add("media", "Accesibilidad", "Falta el idioma: añade lang=\"es\" en <html>.");
  if (!doc.title.trim()) add("alta", "SEO", "La página no tiene <title>.");
  else if (doc.title.length > 60) add("baja", "SEO", `El título tiene ${doc.title.length} caracteres (mejor menos de 60).`);
  const desc = doc.querySelector('meta[name="description"]')?.getAttribute("content")?.trim();
  if (!desc) add("media", "SEO", "Falta <meta name=\"description\">.");
  if (!doc.querySelector('meta[name="viewport"]')) add("alta", "Buenas prácticas", "Falta <meta name=\"viewport\">: se verá mal en móviles.");
  const h1 = doc.querySelectorAll("h1").length;
  if (h1 === 0) add("media", "SEO", "No hay ningún <h1>.");
  if (h1 > 1) add("baja", "SEO", `Hay ${h1} etiquetas <h1>; lo normal es una.`);
  let last = 0;
  doc.querySelectorAll("h1,h2,h3,h4,h5,h6").forEach((h) => { const n = Number(h.tagName[1]); if (last && n > last + 1) add("baja", "Accesibilidad", `Salto de encabezado: <h${last}> a <h${n}> («${(h.textContent ?? "").trim().slice(0, 40)}»).`); last = n; });
  const noAlt = [...doc.querySelectorAll("img")].filter((img) => !img.hasAttribute("alt")).length;
  if (noAlt) add("alta", "Accesibilidad", `${noAlt} imagen(es) sin texto alternativo (alt).`);
  const unlabeled = [...doc.querySelectorAll("input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea")].filter((el) => {
    const id = el.getAttribute("id");
    return !el.getAttribute("aria-label") && !el.getAttribute("aria-labelledby") && !el.closest("label") && !(id && doc.querySelector(`label[for="${CSS.escape(id)}"]`));
  }).length;
  if (unlabeled) add("alta", "Accesibilidad", `${unlabeled} campo(s) de formulario sin etiqueta.`);
  const emptyButtons = [...doc.querySelectorAll("button,a")].filter((el) => !(el.textContent ?? "").trim() && !el.getAttribute("aria-label") && !el.querySelector("img[alt]:not([alt=''])")).length;
  if (emptyButtons) add("media", "Accesibilidad", `${emptyButtons} botón(es) o enlace(s) sin texto ni aria-label.`);
  const broken = new Set<string>();
  doc.querySelectorAll("a[href],img[src],script[src],link[href]").forEach((el) => {
    const raw = (el.getAttribute("href") ?? el.getAttribute("src") ?? "").trim();
    if (!raw || /^(https?:|\/\/|mailto:|tel:|data:|javascript:|#)/i.test(raw) || raw.startsWith("/api/")) return;
    const clean = decodeURIComponent(raw.split(/[?#]/)[0] ?? "");
    if (!clean) return;
    const target = resolve(path, clean);
    if (!paths.has(target) && !paths.has(`${target}/index.html`) && !paths.has(`${target}.html`) && target !== "") broken.add(raw);
  });
  broken.forEach((link) => add("alta", "Enlaces", `Enlace o recurso roto: ${link}`));
  const mixed = (html.match(/(src|href)=["']http:\/\/[^"']+/gi) ?? []).length;
  if (mixed) add("media", "Buenas prácticas", `${mixed} recurso(s) por http:// (inseguro); usa https://.`);
  const blank = [...doc.querySelectorAll('a[target="_blank"]')].filter((a) => !/noopener|noreferrer/.test(a.getAttribute("rel") ?? "")).length;
  if (blank) add("baja", "Buenas prácticas", `${blank} enlace(s) con target="_blank" sin rel="noopener".`);
  const score = Math.max(0, 100 - issues.reduce((t, i) => t + WEIGHT[i.severity], 0));
  return { path, score, issues };
}

const color = (s: number) => (s >= 90 ? "text-green-600" : s >= 60 ? "text-orange-500" : "text-destructive");

export function QualityPack({ ctx }: { ctx: ProContext }) {
  const [reports, setReports] = useState<PageReport[] | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [dbError, setDbError] = useState("");
  useEffect(() => {
    listQuality(ctx.spaceId).then((rows) => setHistory(rows.map((r) => ({ at: r.created_at, score: r.score, issues: r.issues })))).catch((e) => setDbError(e instanceof Error ? e.message : String(e)));
  }, [ctx.spaceId]);
  const [filter, setFilter] = useState<string>("");
  const pages = useMemo(() => ctx.files.filter((f) => !f.is_folder && !isMetaPath(f.path) && /\.html?$/i.test(f.path)), [ctx.files]);
  const run = () => {
    const paths = new Set(ctx.files.filter((f) => !f.is_folder).map((f) => f.path));
    const result = pages.map((p) => auditPage(p.path, p.content, paths));
    setReports(result);
    if (result.length) {
      const entry = { at: new Date().toISOString(), score: Math.round(result.reduce((t, r) => t + r.score, 0) / result.length), issues: result.reduce((t, r) => t + r.issues.length, 0) };
      const next = [...history, entry].slice(-20);
      setHistory(next);
      addQuality({ space_id: ctx.spaceId, score: entry.score, issues: entry.issues, pages: result.length, created_by: ctx.userName }).then(() => setDbError("")).catch((e) => setDbError("No se pudo guardar en la base de datos: " + (e instanceof Error ? e.message : String(e))));
    }
  };
  const total = reports?.length ? Math.round(reports.reduce((t, r) => t + r.score, 0) / reports.length) : null;
  return (
    <div className="space-y-4 text-sm">
      <p className="text-muted-foreground">Revisa accesibilidad, SEO, enlaces rotos y buenas prácticas de las {pages.length} página(s) HTML del espacio.</p>
      <Button onClick={run} disabled={!pages.length}><Play />Analizar ahora</Button>
      {dbError && <p className="rounded border border-destructive/50 bg-destructive/10 p-2 text-destructive">{dbError}</p>}
      {!pages.length && <p className="text-muted-foreground">No hay archivos .html para analizar.</p>}
      {total !== null && reports && (
        <>
          <div className="flex flex-wrap items-center gap-4 rounded-lg border bg-card p-3">
            <span className={`text-4xl font-bold ${color(total)}`}>{total}</span>
            <span>Puntuación media · {reports.reduce((t, r) => t + r.issues.length, 0)} problema(s)</span>
            <select value={filter} onChange={(e) => setFilter(e.target.value)} className="ml-auto rounded border bg-background px-2 py-1" aria-label="Filtrar por categoría">
              <option value="">Todas las categorías</option>{["Accesibilidad", "SEO", "Enlaces", "Buenas prácticas"].map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          {reports.map((r) => {
            const list = r.issues.filter((i) => !filter || i.category === filter);
            return (
              <div key={r.path} className="rounded-lg border p-3">
                <p className="mb-2 flex items-center gap-2 font-semibold"><span className={color(r.score)}>{r.score}</span><code className="truncate">{r.path}</code></p>
                {list.length === 0 ? <p className="flex items-center gap-1 text-green-600"><CheckCircle2 className="size-4" />Sin problemas{filter ? " en esta categoría" : ""}.</p> : (
                  <ul className="space-y-1">{list.map((i, n) => (
                    <li key={n} className="flex gap-2"><TriangleAlert className={`mt-0.5 size-4 shrink-0 ${i.severity === "alta" ? "text-destructive" : i.severity === "media" ? "text-orange-500" : "text-muted-foreground"}`} /><span><b className="text-xs uppercase text-muted-foreground">{i.category} · {i.severity}</b> {i.text}</span></li>
                  ))}</ul>
                )}
              </div>
            );
          })}
        </>
      )}
      {history.length > 0 && (
        <div className="rounded-lg border p-3">
          <b>Historial del espacio</b>
          <div className="mt-2 flex h-20 items-end gap-1" aria-label="Evolución de la puntuación">
            {history.map((h, i) => <div key={i} title={`${formatDate(h.at)}: ${h.score}`} className={`flex-1 rounded-t ${h.score >= 90 ? "bg-green-600" : h.score >= 60 ? "bg-orange-500" : "bg-destructive"}`} style={{ height: `${Math.max(4, h.score)}%` }} />)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Últimos {history.length} análisis. Se guardan en la base de datos Depof y los ve todo el equipo.</p>
        </div>
      )}
    </div>
  );
}
