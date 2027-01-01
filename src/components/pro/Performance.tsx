import { useRef, useState } from "react";
import { Gauge, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildPreview } from "@/lib/preview";
import { isMetaPath } from "@/lib/depofMeta";
import type { ProContext } from "./types";

type Resource = { name: string; duration: number; size: number; type: string };
export type Run = { load: number; dcl: number; nodes: number; longTasks: number; errors: string[]; resources: Resource[] };
type PageResult = { path: string; run: Run | null; issues: string[]; size: number; score: number };

const PROBE = `<script>(function(){var lt=0,errs=[];try{new PerformanceObserver(function(l){lt+=l.getEntries().length}).observe({type:"longtask",buffered:true})}catch(e){}
addEventListener("error",function(e){errs.push(String(e.message||"Error al cargar un recurso"))},true);
function send(){var n=performance.getEntriesByType("navigation")[0]||{};var res=performance.getEntriesByType("resource").map(function(r){return{name:r.name,duration:Math.round(r.duration),size:r.transferSize||r.encodedBodySize||0,type:r.initiatorType}});
parent.postMessage({depofPerf:true,load:Math.round(performance.now()),dcl:Math.round(n.domContentLoadedEventEnd||0),nodes:document.getElementsByTagName("*").length,longTasks:lt,errors:errs.slice(0,10),resources:res},"*")}
addEventListener("load",function(){setTimeout(send,300)});})();</script>`;

export function withProbe(html: string) {
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => `${m}${PROBE}`) : `${PROBE}${html}`;
}

const bytes = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

export function staticIssues(html: string, files: ProContext["files"]) {
  const issues: string[] = [];
  const headScripts = (html.match(/<head[\s\S]*?<\/head>/i)?.[0].match(/<script(?![^>]*\b(defer|async|type=["']module)\b)[^>]*src=/gi) ?? []).length;
  if (headScripts) issues.push(`${headScripts} script(s) en <head> sin defer/async bloquean la carga.`);
  const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
  const lazy = imgs.filter((tag) => !/loading=["']lazy/i.test(tag)).length;
  if (imgs.length > 3 && lazy > 3) issues.push(`${lazy} imágenes sin loading="lazy".`);
  const noSize = imgs.filter((tag) => !/width=|height=/i.test(tag)).length;
  if (noSize > 2) issues.push(`${noSize} imágenes sin width/height (la página salta al cargar).`);
  for (const file of files) {
    if (file.is_folder || isMetaPath(file.path)) continue;
    const size = new TextEncoder().encode(file.content).length;
    if (file.content.startsWith("data:image/") && size > 400 * 1024) issues.push(`Imagen pesada: ${file.path} (${bytes(size)}). Comprímela o usa WebP.`);
    else if (!file.content.startsWith("data:") && size > 300 * 1024) issues.push(`Archivo grande: ${file.path} (${bytes(size)}).`);
  }
  const externals = (html.match(/<(script|link)[^>]+(src|href)=["']https?:/gi) ?? []).length;
  if (externals > 8) issues.push(`${externals} recursos externos: cada uno añade una petición.`);
  return issues;
}

export function scoreOf(run: Run | null, issues: string[]) {
  if (!run) return 0;
  let score = 100;
  score -= Math.min(40, Math.max(0, run.load - 800) / 60);
  score -= Math.min(20, run.longTasks * 5);
  score -= Math.min(15, Math.max(0, run.nodes - 1500) / 100);
  score -= Math.min(20, issues.length * 4);
  score -= Math.min(10, run.errors.length * 5);
  return Math.max(0, Math.round(score));
}

export function Performance({ ctx }: { ctx: ProContext }) {
  const [results, setResults] = useState<PageResult[]>([]);
  const [running, setRunning] = useState("");
  const [published, setPublished] = useState<{ ms: number; ok: boolean } | null>(null);
  const holder = useRef<HTMLDivElement>(null);
  const pages = ctx.files.filter((f) => !f.is_folder && /\.html?$/i.test(f.path) && !isMetaPath(f.path));
  const list = ctx.files.filter((f) => !f.is_folder).map((f) => ({ path: f.path, content: f.content }));

  const measure = (html: string) => new Promise<Run | null>((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.style.cssText = "position:absolute;width:1280px;height:800px;left:-99999px;top:0;border:0";
    const timer = window.setTimeout(() => finish(null), 15000);
    function finish(run: Run | null) { window.clearTimeout(timer); window.removeEventListener("message", onMessage); frame.remove(); resolve(run); }
    function onMessage(event: MessageEvent) {
      const data = event.data as (Run & { depofPerf?: boolean }) | null;
      if (event.source === frame.contentWindow && data?.depofPerf) finish(data);
    }
    window.addEventListener("message", onMessage);
    frame.srcdoc = withProbe(html);
    (holder.current ?? document.body).appendChild(frame);
  });

  const runAll = async () => {
    setResults([]);
    const out: PageResult[] = [];
    for (const page of pages) {
      setRunning(page.path);
      const html = buildPreview(list, { path: page.path, content: page.content }, { spaceId: ctx.spaceId });
      const run = await measure(html);
      const issues = staticIssues(page.content, ctx.files);
      if (!run) issues.unshift("La página no terminó de cargar en 15 segundos.");
      else if (run.load > 3000) issues.unshift(`Carga lenta: ${(run.load / 1000).toFixed(1)} s.`);
      if (run?.longTasks) issues.push(`${run.longTasks} tareas largas de JavaScript bloquearon la pantalla.`);
      for (const r of run?.resources ?? []) if (r.duration > 1500) issues.push(`Recurso lento (${(r.duration / 1000).toFixed(1)} s): ${r.name.slice(0, 90)}`);
      for (const e of run?.errors ?? []) issues.push(`Error durante la carga: ${e.slice(0, 120)}`);
      out.push({ path: page.path, run, issues, size: new TextEncoder().encode(html).length, score: scoreOf(run, issues) });
      setResults([...out]);
    }
    if (ctx.domain) {
      setRunning(`/p/${ctx.domain}`);
      const t0 = performance.now();
      try { const r = await fetch(`/p/${ctx.domain}`, { cache: "no-store" }); await r.text(); setPublished({ ms: Math.round(performance.now() - t0), ok: r.ok }); }
      catch { setPublished({ ms: 0, ok: false }); }
    }
    setRunning("");
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={!!running || !pages.length} onClick={() => void runAll()}><Play />{running ? `Midiendo ${running}…` : `Analizar ${pages.length} página(s)`}</Button>
        <span className="text-xs text-muted-foreground">Carga cada página en segundo plano y mide tiempo, recursos y bloqueos.</span>
      </div>
      {!pages.length && <p className="text-sm text-muted-foreground">No hay páginas .html para analizar.</p>}
      {published && <p className="rounded border bg-card p-2 text-sm">🌐 Web publicada /p/{ctx.domain}: {published.ok ? `responde en ${published.ms} ms ${published.ms > 1500 ? "🔴" : published.ms > 700 ? "🟠" : "🟢"}` : "🔴 no respondió"}</p>}
      {results.map((r) => (
        <div key={r.path} className="rounded-lg border bg-card p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Gauge className={`size-5 ${r.score >= 80 ? "text-green-500" : r.score >= 50 ? "text-orange-500" : "text-red-500"}`} />
            <b className="font-mono">{r.path}</b>
            <span className={`rounded px-1.5 text-xs font-bold ${r.score >= 80 ? "bg-green-600/20 text-green-500" : r.score >= 50 ? "bg-orange-500/20 text-orange-400" : "bg-red-600/20 text-red-400"}`}>{r.score}/100</span>
            {r.run && <span className="text-xs text-muted-foreground">carga {r.run.load} ms · DOM listo {r.run.dcl} ms · {r.run.nodes} elementos · {r.run.resources.length} recursos · {bytes(r.size)}</span>}
          </div>
          {r.issues.length ? <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs">{r.issues.map((i) => <li key={i}>{i}</li>)}</ul> : <p className="mt-2 text-xs text-green-500">🟢 Sin problemas de carga detectados.</p>}
        </div>
      ))}
      <div ref={holder} aria-hidden="true" />
    </div>
  );
}
