// Analytics integrado: visitas, páginas populares, dispositivos y actividad de quienes visitan la web publicada.
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BarChart3, Loader2, Monitor, RefreshCw, Smartphone, Tablet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { analyticsReport } from "@/lib/analytics.functions";
import type { AnalyticsReport } from "@/lib/depofAnalytics";
import type { ProContext } from "./types";

const sum = (list: Record<string, number>[]) => list.reduce<Record<string, number>>((acc, m) => { for (const [k, v] of Object.entries(m ?? {})) acc[k] = (acc[k] ?? 0) + v; return acc; }, {});
const top = (m: Record<string, number>, n = 8) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n);
const ago = (iso: string) => { const m = (Date.now() - new Date(iso).getTime()) / 60000; return m < 1 ? "ahora" : m < 60 ? `hace ${Math.floor(m)} min` : m < 1440 ? `hace ${Math.floor(m / 60)} h` : `hace ${Math.floor(m / 1440)} d`; };
const DEVICE_ICON = { "móvil": Smartphone, tablet: Tablet, computadora: Monitor } as Record<string, typeof Monitor>;

function Bars({ data }: { data: [string, number][] }) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  return <ul className="space-y-1.5">{data.map(([k, v]) => (
    <li key={k} className="text-xs"><div className="flex justify-between gap-2"><span className="truncate font-mono">{k}</span><b className="tabular-nums">{v}</b></div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${(v / max) * 100}%` }} /></div></li>
  ))}{!data.length && <li className="text-xs text-muted-foreground">Sin datos todavía.</li>}</ul>;
}

export function Analytics({ ctx }: { ctx: ProContext }) {
  const fetchReport = useServerFn(analyticsReport);
  const [days, setDays] = useState(7);
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = async () => {
    setLoading(true);
    const res = await fetchReport({ data: { spaceId: ctx.spaceId, userName: ctx.userName, days } }).catch((e: unknown) => ({ error: e instanceof Error ? e.message : String(e), report: null }));
    setError(res.error ?? ""); setReport(res.report); setLoading(false);
  };
  useEffect(() => { void load(); const t = setInterval(() => void load(), 30000); return () => clearInterval(t); }, [days]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = useMemo(() => {
    const d = report?.days ?? [];
    return { views: d.reduce((t, x) => t + x.views, 0), visitors: d.reduce((t, x) => t + x.visitors, 0), pages: sum(d.map((x) => x.pages)), devices: sum(d.map((x) => x.devices)), refs: sum(d.map((x) => x.referrers)), hours: sum(d.map((x) => x.hours)) };
  }, [report]);
  const series = useMemo(() => {
    const out: { day: string; views: number }[] = [];
    for (let i = days - 1; i >= 0; i--) { const day = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10); out.push({ day, views: report?.days.find((x) => x.day === day)?.views ?? 0 }); }
    return out;
  }, [report, days]);
  const maxV = Math.max(1, ...series.map((x) => x.views));
  const totalDev = Object.values(s.devices).reduce((t, v) => t + v, 0) || 1;

  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <BarChart3 className="size-5 text-primary" /><b>Visitas de {ctx.domain ? `/p/${ctx.domain}` : "tu web publicada"}</b>
        <span className="ml-auto flex gap-1">{[7, 30, 90].map((n) => <Button key={n} size="sm" variant={days === n ? "default" : "outline"} onClick={() => setDays(n)}>{n} días</Button>)}</span>
        <Button size="sm" variant="ghost" onClick={() => void load()} aria-label="Actualizar">{loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}</Button>
      </div>
      {error && <p className="rounded border border-destructive/50 bg-destructive/10 p-2 text-destructive">{error}</p>}
      {!ctx.domain && <p className="rounded border p-2 text-muted-foreground">Publica el espacio para empezar a contar visitas. Se cuentan solo en la web publicada, sin IP ni cookies.</p>}
      <div className="grid gap-2 sm:grid-cols-3">
        {[["Vistas de página", s.views], ["Visitantes (por día)", s.visitors], ["Páginas distintas", Object.keys(s.pages).length]].map(([k, v]) => (
          <div key={k as string} className="rounded-lg border bg-card p-3"><p className="text-xs text-muted-foreground">{k}</p><p className="text-2xl font-bold tabular-nums">{v}</p></div>
        ))}
      </div>
      <div className="rounded-lg border p-3">
        <p className="mb-2 text-xs font-semibold text-muted-foreground">Vistas por día</p>
        <div className="flex h-32 items-end gap-0.5" role="img" aria-label="Gráfico de vistas por día">
          {series.map((x) => <div key={x.day} title={`${x.day}: ${x.views}`} className="flex-1 rounded-t bg-primary/80 transition-[height] duration-500 hover:bg-primary" style={{ height: `${Math.max(2, (x.views / maxV) * 100)}%` }} />)}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-muted-foreground"><span>{series[0]?.day}</span><span>hoy</span></div>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-lg border p-3"><p className="mb-2 text-xs font-semibold text-muted-foreground">Páginas populares</p><Bars data={top(s.pages)} /></div>
        <div className="rounded-lg border p-3"><p className="mb-2 text-xs font-semibold text-muted-foreground">Dispositivos</p>
          <ul className="space-y-2">{["móvil", "tablet", "computadora"].map((d) => { const Icon = DEVICE_ICON[d]!; const v = s.devices[d] ?? 0; return (
            <li key={d} className="flex items-center gap-2 text-xs"><Icon className="size-4 text-primary" /><span className="flex-1 capitalize">{d}</span><b className="tabular-nums">{Math.round((v / totalDev) * 100)}%</b><span className="text-muted-foreground tabular-nums">({v})</span></li>
          ); })}</ul>
          <p className="mb-2 mt-4 text-xs font-semibold text-muted-foreground">De dónde llegan</p><Bars data={top(s.refs, 5)} />
        </div>
        <div className="rounded-lg border p-3"><p className="mb-2 text-xs font-semibold text-muted-foreground">Actividad reciente</p>
          <ul className="max-h-64 space-y-1.5 overflow-auto">{(report?.recent ?? []).map((v, i) => (
            <li key={i} className="flex items-center gap-2 text-xs">{(() => { const Icon = DEVICE_ICON[v.device] ?? Monitor; return <Icon className="size-3.5 shrink-0 text-muted-foreground" />; })()}<span className="min-w-0 flex-1 truncate font-mono">{v.path}</span><span className="shrink-0 text-muted-foreground">{ago(v.at)}</span></li>
          ))}{!report?.recent.length && <li className="text-xs text-muted-foreground">Aún nadie ha visitado la web.</li>}</ul>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Horas con más visitas (UTC): {top(s.hours, 3).map(([h, v]) => `${h}:00 (${v})`).join(" · ") || "—"}. Se actualiza cada 30 s.</p>
    </div>
  );
}
