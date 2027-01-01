// Centro de servidores: estado de las webs publicadas con servidor, registros, errores, reinicios y recursos.
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Activity, ExternalLink, Loader2, RefreshCw, RotateCcw, Server, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { loadLocalPublishSnapshot, useVercelCompile } from "@/components/PublishGithubDialog";
import { getVercelDeploymentStatus } from "@/lib/publish-github.functions";
import { listServers, recordServer, type ServerProject } from "@/lib/serverCenter";
import { formatDate } from "@/lib/depofMeta";
import type { ProContext } from "./types";

const STATE: Record<string, { label: string; cls: string }> = {
  READY: { label: "En línea", cls: "bg-green-600/15 text-green-600" },
  BUILDING: { label: "Compilando", cls: "bg-sky-500/15 text-sky-600" },
  QUEUED: { label: "En cola", cls: "bg-sky-500/15 text-sky-600" },
  PUBLISHING: { label: "Publicando", cls: "bg-sky-500/15 text-sky-600" },
  ERROR: { label: "Con error", cls: "bg-destructive/15 text-destructive" },
  CANCELED: { label: "Cancelado", cls: "bg-muted text-muted-foreground" },
};
const kb = (n?: number) => (n ? (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`) : "—");

export function ServerCenter({ ctx }: { ctx: ProContext }) {
  const [servers, setServers] = useState<ServerProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [ping, setPing] = useState<Record<string, { ms: number; ok: boolean; at: number }>>({});
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const check = useServerFn(getVercelDeploymentStatus);
  const compile = useVercelCompile(ctx.spaceId, ctx.userName);

  const load = async () => { setServers(await listServers(ctx.spaceId).catch(() => [])); setLoading(false); };
  useEffect(() => { void load(); const t = setInterval(() => void load(), 10000); return () => clearInterval(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const measure = async (p: ServerProject) => {
    if (!p.url) return;
    const t0 = performance.now();
    try { await fetch(p.url, { mode: "no-cors", cache: "no-store" }); setPing((m) => ({ ...m, [p.projectName]: { ms: Math.round(performance.now() - t0), ok: true, at: Date.now() } })); }
    catch { setPing((m) => ({ ...m, [p.projectName]: { ms: 0, ok: false, at: Date.now() } })); }
  };
  const refresh = async (p: ServerProject) => {
    if (!p.projectId) { void measure(p); return; }
    setBusy(p.projectName);
    try {
      const snapshot = await loadLocalPublishSnapshot(ctx.spaceId);
      const res = await check({ data: { spaceId: ctx.spaceId, userName: ctx.userName, projectId: p.projectId, startedAt: p.startedAt, snapshot } });
      if ("error" in res) await recordServer(ctx.spaceId, p.projectName, { log: { at: new Date().toISOString(), level: "error", text: `Consulta de estado: ${res.error}` } });
      else await recordServer(ctx.spaceId, p.projectName, { state: (res.state as ServerProject["state"]) || p.state, ...(res.url ? { url: res.url.startsWith("http") ? res.url : `https://${res.url}` } : {}), log: { at: new Date().toISOString(), level: res.state === "ERROR" ? "error" : "info", text: `Estado en Vercel: ${res.state}${res.errorMessage ? ` · ${res.errorMessage}` : ""}` } });
      await load(); void measure(p);
    } catch (e) { setStatus(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(""); }
  };
  const restart = async (p: ServerProject) => {
    if (!confirm(`¿Reiniciar «${p.projectName}»? Se vuelve a publicar con los archivos actuales de main.`)) return;
    setBusy(p.projectName); setStatus("");
    try { const url = await compile(p.projectName, (t) => setStatus(t)); setStatus(`✓ Reiniciado: ${url}`); }
    catch (e) { setStatus(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(""); await load(); }
  };

  const errors = servers.flatMap((p) => p.logs.filter((l) => l.level === "error").map((l) => ({ ...l, project: p.projectName }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-center gap-2"><Server className="size-5 text-primary" /><b>Servidores de este espacio</b><Button size="sm" variant="ghost" className="ml-auto" onClick={() => void load()}><RefreshCw />Actualizar</Button></div>
      {status && <p className="rounded border bg-muted/40 p-2">{status}</p>}
      {loading ? <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" />Cargando…</p> :
        !servers.length ? <p className="rounded border p-3 text-muted-foreground">Todavía no hay webs publicadas con servidor. Usa «Publicar con servidor» y aparecerán aquí con su estado y registros.</p> :
        <div className="grid gap-3 md:grid-cols-2">
          {servers.map((p) => { const st = STATE[p.state] ?? STATE["QUEUED"]!; const pg = ping[p.projectName]; return (
            <div key={p.projectName} className="space-y-2 rounded-lg border bg-card p-3">
              <div className="flex items-center gap-2"><span className={`relative flex size-2.5 ${p.state === "READY" ? "" : "opacity-60"}`}><span className={`absolute inline-flex size-full rounded-full ${p.state === "READY" ? "animate-ping bg-green-500/60" : ""}`} /><span className={`relative inline-flex size-2.5 rounded-full ${p.state === "READY" ? "bg-green-500" : p.state === "ERROR" ? "bg-destructive" : "bg-sky-500"}`} /></span>
                <b className="min-w-0 flex-1 truncate font-mono">{p.projectName}</b><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${st.cls}`}>{st.label}</span></div>
              {p.url && <a href={p.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 truncate text-xs text-primary hover:underline"><ExternalLink className="size-3" />{p.url}</a>}
              <dl className="grid grid-cols-3 gap-2 text-xs">
                <div><dt className="text-muted-foreground">Respuesta</dt><dd className="font-semibold tabular-nums">{pg ? (pg.ok ? `${pg.ms} ms` : "sin respuesta") : "—"}</dd></div>
                <div><dt className="text-muted-foreground">Tamaño</dt><dd className="font-semibold tabular-nums">{kb(p.bytes)}</dd></div>
                <div><dt className="text-muted-foreground">Archivos</dt><dd className="font-semibold tabular-nums">{p.files ?? "—"}</dd></div>
                <div><dt className="text-muted-foreground">Despliegues</dt><dd className="font-semibold tabular-nums">{p.deploys}</dd></div>
                <div className="col-span-2"><dt className="text-muted-foreground">Último</dt><dd>{formatDate(p.lastDeployAt)} · {p.user}</dd></div>
              </dl>
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void refresh(p)}>{busy === p.projectName ? <Loader2 className="animate-spin" /> : <Activity />}Comprobar</Button>
                {ctx.canEdit && <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void restart(p)}><RotateCcw />Reiniciar</Button>}
                <Button size="sm" variant="ghost" onClick={() => setOpen(open === p.projectName ? null : p.projectName)}>Registros ({p.logs.length})</Button>
              </div>
              {open === p.projectName && <ol className="max-h-52 space-y-1 overflow-auto rounded bg-muted/50 p-2 font-mono text-[11px]">{[...p.logs].reverse().map((l, i) => <li key={i} className={l.level === "error" ? "text-destructive" : ""}><span className="text-muted-foreground">{new Date(l.at).toLocaleString()}</span> {l.text}</li>)}</ol>}
            </div>
          ); })}
        </div>}
      {errors.length > 0 && <div className="rounded-lg border border-destructive/40 p-3"><p className="mb-1 flex items-center gap-1 font-semibold text-destructive"><TriangleAlert className="size-4" />Errores recientes</p>
        <ul className="space-y-1 text-xs">{errors.map((e, i) => <li key={i}><b className="font-mono">{e.project}</b> · {formatDate(e.at)} — {e.text}</li>)}</ul></div>}
      <p className="text-xs text-muted-foreground">CPU y memoria de Vercel no se muestran: Depof no tiene acceso a esas métricas. Aquí ves estado real, tiempo de respuesta, tamaño publicado, registros y errores de cada publicación.</p>
    </div>
  );
}
