import { useEffect, useRef, useState } from "react";
import { Github, Loader2, ExternalLink, Lock, Globe, Check } from "lucide-react";
import { useVercelCompile } from "@/components/PublishGithubDialog";
import { Button } from "@/components/ui/button";
import { GodShell, isMeta, type GodFile } from "./Shell";
import { friendlyError } from "@/lib/friendlyError";

const FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-github-export";
const call = async (body: unknown) => {
  const res = await fetch(FN, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  return data as { ready?: boolean; clientId?: string | null; ok?: boolean; url?: string; owner?: string; repo?: string; files?: number; error?: string };
};
const slug = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90) || "mi-web-depof";

// Archivos del espacio listos para GitHub: texto tal cual, imágenes/binarios guardados como data URL → base64.
function toGithubFiles(files: GodFile[]) {
  return files.filter((f) => !f.is_folder && !isMeta(f.path) && f.path).map((f) => {
    const content = f.content ?? "";
    const m = /^data:[^;,]+;base64,/i.exec(content);
    return m ? { path: f.path, content: content.slice(m[0].length), encoding: "base64" as const } : { path: f.path, content, encoding: "utf-8" as const };
  });
}

// Logo de Vercel (triángulo), dibujado a mano para no depender de librerías de iconos.
function VercelIcon({ className = "size-4" }: { className?: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor"><path d="M12 2 23 21H1z" /></svg>;
}

// Opcional: compila este espacio en Vercel con el mismo flujo de «Publicar con servidor».
function VercelCompile({ spaceId, userName, projectName, canCompile }: { spaceId: string; userName: string; projectName: string; canCompile: boolean }) {
  const compile = useVercelCompile(spaceId, userName);
  const [phase, setPhase] = useState<"idle" | "busy" | "done">("idle");
  const [status, setStatus] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const run = async () => {
    setError(""); setPhase("busy"); setStatus("Preparando…");
    try { setUrl(await compile(projectName, setStatus)); setPhase("done"); }
    catch (e) { setError(friendlyError(e, "No se pudo compilar con Vercel.")); setPhase("idle"); }
  };
  return (
    <div className="space-y-2 rounded-md border border-dashed p-3">
      <p className="text-xs text-muted-foreground"><b>Opcional:</b> compila y publica este proyecto en Vercel sin salir de Depof (usa «Publicar con servidor»).</p>
      {!canCompile ? <p className="text-xs text-muted-foreground">No tienes permiso para publicar en este espacio.</p> : (
        <Button type="button" className="w-full bg-black text-white hover:bg-neutral-800" disabled={phase !== "idle"} onClick={() => void run()} aria-busy={phase === "busy"}>
          {phase === "busy" ? <><Loader2 className="size-4 animate-spin" />{status}</> : phase === "done" ? <><Check className="size-4" />Compilado con Vercel</> : <><VercelIcon />Compilar con Vercel</>}
        </Button>
      )}
      {phase === "done" && url && <Button asChild variant="outline" size="sm" className="w-full"><a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />{url.replace(/^https?:\/\//, "")}</a></Button>}
      {error && <p role="alert" className="rounded-md bg-destructive/10 p-2 text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function ExportGithubDialog({ spaceId, userName, canCompile, spaceName, files, onClose }: { spaceId: string; userName: string; canCompile: boolean; spaceName: string; files: GodFile[]; onClose: () => void }) {
  const [config, setConfig] = useState<{ ready: boolean; clientId: string | null } | null>(null);
  const [repoName, setRepoName] = useState(slug(spaceName));
  const [isPrivate, setIsPrivate] = useState(false);
  const [step, setStep] = useState<"form" | "auth" | "upload" | "done">("form");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ url: string; owner: string; repo: string; files: number } | null>(null);
  const stateRef = useRef("");
  const count = toGithubFiles(files).length;

  useEffect(() => { void call({ action: "config" }).then((c) => setConfig({ ready: !!c.ready, clientId: c.clientId ?? null })).catch(() => setConfig({ ready: false, clientId: null })); }, []);

  useEffect(() => {
    const handle = async (data: { type?: string; code?: string; state?: string; error?: string } | null | undefined) => {
      if (data?.type !== "depof-github-code") return;
      if (!stateRef.current) return; // ya procesado por otra vía o sin exportación en curso
      if (data.state !== stateRef.current) { setError("La autorización no coincide. Vuelve a intentarlo."); setStep("form"); stateRef.current = ""; return; }
      stateRef.current = "";
      try { localStorage.removeItem("depof-github-code"); } catch { /* sin almacenamiento */ }
      if (data.error) { setError("Cancelaste o GitHub rechazó la autorización."); setStep("form"); return; }
      setStep("upload");
      const res = await call({ action: "export", code: data.code, redirectUri: `${window.location.origin}/github/callback`, repoName, private: isPrivate, description: `${spaceName} — creado con Depof`, files: toGithubFiles(files) }).catch((e: Error) => ({ error: e.message } as Awaited<ReturnType<typeof call>>));
      if (res.ok && res.url) { setResult({ url: res.url, owner: res.owner ?? "", repo: res.repo ?? repoName, files: res.files ?? 0 }); setStep("done"); }
      else { setError(res.error ?? "No se pudo exportar."); setStep("form"); }
    };
    // GitHub corta window.opener (COOP), así que también escuchamos BroadcastChannel y localStorage.
    const onMessage = (event: MessageEvent) => { if (event.origin === window.location.origin) void handle(event.data); };
    const onStorage = (event: StorageEvent) => { if (event.key === "depof-github-code" && event.newValue) { try { void handle(JSON.parse(event.newValue)); } catch { /* valor no válido */ } } };
    const checkStored = () => { try { const raw = localStorage.getItem("depof-github-code"); if (raw) { const d = JSON.parse(raw); if (Date.now() - (d.at ?? 0) < 10 * 60_000) void handle(d); } } catch { /* sin almacenamiento */ } };
    const onVisible = () => { if (document.visibilityState === "visible") checkStored(); };
    let bc: BroadcastChannel | null = null;
    try { bc = new BroadcastChannel("depof-github"); bc.onmessage = (event) => void handle(event.data); } catch { bc = null; }
    window.addEventListener("message", onMessage);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", checkStored);
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.removeEventListener("message", onMessage); window.removeEventListener("storage", onStorage); window.removeEventListener("focus", checkStored); document.removeEventListener("visibilitychange", onVisible); bc?.close(); };
  }, [files, isPrivate, repoName, spaceName]);

  const start = () => {
    if (!config?.clientId) return;
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(repoName)) { setError("El nombre solo puede tener letras, números, punto, guion y guion bajo."); return; }
    if (!count) { setError("Este espacio no tiene archivos para exportar."); return; }
    setError("");
    const state = crypto.randomUUID();
    try { localStorage.removeItem("depof-github-code"); } catch { /* sin almacenamiento */ }
    stateRef.current = state;
    const params = new URLSearchParams({ client_id: config.clientId, redirect_uri: `${window.location.origin}/github/callback`, scope: isPrivate ? "repo" : "public_repo", state, allow_signup: "true" });
    const popup = window.open(`https://github.com/login/oauth/authorize?${params}`, "depof-github", "width=620,height=760");
    if (!popup) { setError("Tu navegador bloqueó la ventana. Permite ventanas emergentes para Depof."); stateRef.current = ""; return; }
    setStep("auth");
  };

  return (
    <GodShell title="Exportar a GitHub" icon={<Github className="size-5" />} onClose={onClose}>
      {!config ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Preparando…</p>
      : !config.ready ? (
        <div className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <p className="font-semibold">La app de GitHub de Depof todavía no está activa 🛠️</p>
          <p className="text-muted-foreground">El dueño de Depof debe terminar de configurarla. Mientras tanto puedes usar <b>Exportar ZIP</b>.</p>
        </div>
      ) : step === "done" && result ? (
        <div className="space-y-3 text-center">
          <p className="text-4xl">🎉</p>
          <p className="font-semibold">¡Repositorio creado en tu cuenta!</p>
          <p className="font-mono text-sm">{result.owner}/{result.repo} · {result.files} archivos</p>
          <Button asChild className="w-full"><a href={result.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />Abrir en GitHub</a></Button>
          <VercelCompile spaceId={spaceId} userName={userName} projectName={result.repo} canCompile={canCompile} />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-center gap-3 py-2">
            <img src="/pwa-icon-192.png" alt="Depof" className="size-12 rounded-xl shadow" />
            <span className="text-2xl text-muted-foreground">⇄</span>
            <span className="grid size-12 place-items-center rounded-xl bg-[#24292f] text-white shadow"><Github className="size-7" /></span>
          </div>
          <p className="text-center text-sm text-muted-foreground">Conecta tu cuenta de GitHub, permite el acceso a la app <b>Depof</b> y se creará un repositorio en tu cuenta con los {count} archivos y todo el código de este espacio.</p>
          <label className="block space-y-1 text-sm"><span className="font-medium">Nombre del repositorio</span>
            <input value={repoName} onChange={(e) => setRepoName(e.target.value.replace(/\s+/g, "-"))} className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" maxLength={100} disabled={step !== "form"} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={step !== "form"} onClick={() => setIsPrivate(false)} className={`flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm ${!isPrivate ? "border-primary bg-primary/10 font-semibold" : ""}`}><Globe className="size-4" />Público</button>
            <button type="button" disabled={step !== "form"} onClick={() => setIsPrivate(true)} className={`flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm ${isPrivate ? "border-primary bg-primary/10 font-semibold" : ""}`}><Lock className="size-4" />Privado</button>
          </div>
          <VercelCompile spaceId={spaceId} userName={userName} projectName={repoName} canCompile={canCompile} />
          {error && <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}
          <Button className="w-full bg-[#24292f] text-white hover:bg-[#32383f]" disabled={step !== "form"} onClick={start}>
            {step === "auth" ? <><Loader2 className="size-4 animate-spin" />Esperando tu permiso en GitHub…</> : step === "upload" ? <><Loader2 className="size-4 animate-spin" />Creando repositorio y subiendo archivos…</> : <><Github className="size-4" />Conectar GitHub y exportar</>}
          </Button>
          {step === "auth" && <button type="button" className="w-full text-xs text-muted-foreground underline" onClick={() => { stateRef.current = ""; setStep("form"); }}>Cancelar</button>}
          <p className="text-xs text-muted-foreground">🔒 Depof usa el permiso solo para esta exportación y lo revoca al terminar. No guarda tu cuenta ni tu token.</p>
        </div>
      )}
    </GodShell>
  );
}
