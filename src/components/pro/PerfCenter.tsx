// Centro de rendimiento: mide velocidad, accesibilidad, SEO y rendimiento de cada página en una sola pasada.
// Reúne el Monitor de rendimiento y el Pack Calidad de Depof (mismo motor, sin duplicar reglas).
import { useRef, useState } from "react";
import { Gauge, Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildPreview } from "@/lib/preview";
import { isMetaPath } from "@/lib/depofMeta";
import { auditPage } from "./packs/QualityPack";
import { scoreOf, staticIssues, withProbe, type Run } from "./Performance";
import type { ProContext } from "./types";

type Row = { path: string; speed: number; a11y: number; seo: number; perf: number; load: number | null; tips: string[] };
const tone = (s: number) => (s >= 90 ? "#16a34a" : s >= 60 ? "#f97316" : "#dc2626");

function Ring({ value, label }: { value: number; label: string }) {
  const r = 26, c = 2 * Math.PI * r;
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg viewBox="0 0 64 64" className="size-20" role="img" aria-label={`${label}: ${value} de 100`}>
        <circle cx="32" cy="32" r={r} fill="none" stroke="currentColor" strokeOpacity=".12" strokeWidth="6" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={tone(value)} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} transform="rotate(-90 32 32)" style={{ transition: "stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)" }} />
        <text x="32" y="37" textAnchor="middle" fontSize="16" fontWeight="700" fill={tone(value)}>{value}</text>
      </svg>
      <figcaption className="text-xs font-medium">{label}</figcaption>
    </figure>
  );
}

export function PerfCenter({ ctx }: { ctx: ProContext }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState("");
  const holder = useRef<HTMLDivElement>(null);
  const pages = ctx.files.filter((f) => !f.is_folder && /\.html?$/i.test(f.path) && !isMetaPath(f.path));
  const list = ctx.files.filter((f) => !f.is_folder).map((f) => ({ path: f.path, content: f.content }));
  const paths = new Set(ctx.files.map((f) => f.path));

  const measure = (html: string) => new Promise<Run | null>((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.style.cssText = "position:absolute;width:1280px;height:800px;left:-99999px;top:0;border:0";
    const timer = window.setTimeout(() => done(null), 15000);
    function done(run: Run | null) { window.clearTimeout(timer); window.removeEventListener("message", onMsg); frame.remove(); resolve(run); }
    function onMsg(e: MessageEvent) { const d = e.data as (Run & { depofPerf?: boolean }) | null; if (e.source === frame.contentWindow && d?.depofPerf) done(d); }
    window.addEventListener("message", onMsg);
    frame.srcdoc = withProbe(html);
    (holder.current ?? document.body).appendChild(frame);
  });

  const runAll = async () => {
    const out: Row[] = []; setRows([]);
    for (const page of pages) {
      setRunning(page.path);
      const run = await measure(buildPreview(list, { path: page.path, content: page.content }, { spaceId: ctx.spaceId }));
      const issues = staticIssues(page.content, ctx.files);
      const audit = auditPage(page.path, page.content, paths);
      const cat = (names: string[]) => Math.max(0, 100 - audit.issues.filter((i) => names.includes(i.category)).reduce((t, i) => t + (i.severity === "alta" ? 15 : i.severity === "media" ? 8 : 3), 0));
      const speed = run ? Math.max(0, Math.round(100 - Math.max(0, run.load - 600) / 45 - run.longTasks * 6)) : 0;
      out.push({ path: page.path, speed: Math.min(100, speed), a11y: cat(["Accesibilidad"]), seo: cat(["SEO", "Enlaces"]), perf: scoreOf(run, issues), load: run?.load ?? null, tips: [...audit.issues.filter((i) => i.severity !== "baja").map((i) => `${i.category}: ${i.text}`), ...issues].slice(0, 8) });
      setRows([...out]);
    }
    setRunning("");
  };
  const avg = (k: "speed" | "a11y" | "seo" | "perf") => rows.length ? Math.round(rows.reduce((t, r) => t + r[k], 0) / rows.length) : 0;

  return (
    <div className="space-y-4 text-sm">
      <div ref={holder} aria-hidden="true" />
      <div className="flex flex-wrap items-center gap-2"><Gauge className="size-5 text-primary" /><b>{pages.length} página(s)</b>
        <Button size="sm" className="ml-auto" disabled={!!running || !pages.length} onClick={() => void runAll()}>{running ? <Loader2 className="animate-spin" /> : <Play />}{running ? `Midiendo ${running}…` : "Medir todo"}</Button></div>
      {rows.length > 0 && <div className="flex flex-wrap justify-around gap-3 rounded-lg border bg-card p-3">
        <Ring value={avg("speed")} label="Velocidad" /><Ring value={avg("a11y")} label="Accesibilidad" /><Ring value={avg("seo")} label="SEO" /><Ring value={avg("perf")} label="Rendimiento" />
      </div>}
      {rows.map((r) => (
        <details key={r.path} className="rounded-lg border p-3">
          <summary className="flex cursor-pointer flex-wrap items-center gap-3"><b className="min-w-0 flex-1 truncate font-mono">{r.path}</b>
            {([["Vel.", r.speed], ["A11y", r.a11y], ["SEO", r.seo], ["Rend.", r.perf]] as const).map(([k, v]) => <span key={k} className="text-xs tabular-nums" style={{ color: tone(v) }}>{k} <b>{v}</b></span>)}
            <span className="text-xs text-muted-foreground">{r.load !== null ? `${(r.load / 1000).toFixed(2)} s` : "no cargó"}</span></summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">{r.tips.length ? r.tips.map((t, i) => <li key={i}>{t}</li>) : <li>¡Todo bien en esta página!</li>}</ul>
        </details>
      ))}
      {!rows.length && !running && <p className="text-muted-foreground">Pulsa «Medir todo»: cargamos cada página en segundo plano y revisamos velocidad, accesibilidad, SEO y rendimiento.</p>}
      <p className="text-xs text-muted-foreground">La velocidad se mide en este navegador con la vista previa; la web publicada puede ir más rápida o más lenta según la red.</p>
    </div>
  );
}
