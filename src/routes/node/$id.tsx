// Publicar con servidor → Node.js: ejecuta el proyecto del espacio con Node.js real (WebContainer)
// en el navegador del visitante. Next.js con API routes, Express, Vite, etc.
// src/server.ts añade COOP/COEP a /node/* para que WebContainer pueda arrancar.
// Con depof.auth activado se pide iniciar sesión aquí y también dentro de la web (window.depof.auth.user).
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, ExternalLink, Loader2, RotateCw, Server, SquareTerminal, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isBlocked } from "@/lib/spaceRoles";
import { Blocked404 } from "@/components/roles/SadRobot404";
import { bootWebContainer, detectCommand, stripAnsi, toFileTree, type NodeFile } from "@/lib/webcontainer";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { currentUser, getAuthEnabled, signOut, type DepofAuthUser } from "@/lib/depofAuth";
import { withAuthGate } from "@/lib/depofAuthGate";
import { DepofAuthScreen } from "@/components/DepofAuthScreen";
import { autoNodeFiles } from "@/lib/nodeAuto";
import { DepofResumer } from "@/components/DepofResumer";
import type { Watermark } from "@/lib/depofWatermark";

type Search = { full?: boolean | undefined };

export const Route = createFileRoute("/node/$id")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const full = search["full"];
    return { full: full === true || full === 1 || full === "1" || full === "true" ? true : undefined };
  },
  head: () => ({ meta: [{ title: "Node.js — publicado con servidor en depof" }, { name: "robots", content: "noindex" }] }),
  component: NodeRunnerPage,
});

const STEPS = ["Leyendo los archivos", "Arrancando Node.js", "Instalando dependencias", "Iniciando el servidor"] as const;

function NodeRunnerPage() {
  const { id } = Route.useParams();
  const { full } = Route.useSearch();
  const [name, setName] = useState("");
  const [step, setStep] = useState(0);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [log, setLog] = useState("");
  const [showLog, setShowLog] = useState(false);
  const [run, setRun] = useState(0);
  const [denied, setDenied] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authToken, setAuthToken] = useState("");
  const [watermark, setWatermark] = useState<Watermark | null>(null);
  const [watermarkDismissed, setWatermarkDismissed] = useState(false);
  const [resumerEnabled, setResumerEnabled] = useState(false);
  const [resumerFiles, setResumerFiles] = useState<NodeFile[]>([]);
  const logRef = useRef<HTMLPreElement>(null);

  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [log, showLog]);

  useEffect(() => {
    try { setWatermarkDismissed(localStorage.getItem(`depof-watermark-dismissed:${id}`) === "1"); } catch { /* */ }
  }, [id]);

  // Mensajes de depof.auth desde la web: cerrar sesión o pedir Google (se hace en esta página).
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data?.depofAuth === "signout") { void signOut(id).finally(() => { setAuthToken(""); setNeedLogin(true); }); }
      if (e.data?.depofAuth === "google") googleSignIn();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [id]);

  const tokenKey = `depof-auth:${id}`;
  const googleSignIn = () => {
    // El puente /auth/google no tiene COOP/COEP, así que Google funciona y vuelve aquí con la sesión.
    const back = window.location.origin + window.location.pathname;
    window.location.href = `/auth/google?space=${encodeURIComponent(id)}&return=${encodeURIComponent(back)}`;
  };

  useEffect(() => {
    // Si se llegó aquí sin recargar la página, faltan las cabeceras COOP/COEP: se recarga una vez.
    if (!window.crossOriginIsolated && !sessionStorage.getItem("depof-node-reload")) {
      sessionStorage.setItem("depof-node-reload", "1");
      window.location.reload();
      return;
    }
    sessionStorage.removeItem("depof-node-reload");

    let cancelled = false;
    let kill: (() => void) | null = null;
    let startupTimer: number | null = null;
    const append = (text: string) => setLog((prev) => (prev + stripAnsi(text)).slice(-60000));

    void (async () => {
      try {
        setError(""); setUrl(""); setStep(0); setLog("");
        const [space, filesRes, watermarkResult, resumerResult] = await Promise.all([
          supabase.from("spaces").select("name, owner_name").eq("id", id).maybeSingle(),
          fetchAllRows((from, to) => supabase.from("files").select("path, content, is_folder").eq("space_id", id).not("path", "like", ".depof/%").order("path").range(from, to)),
          fetch(`/api/public/watermark?space_id=${encodeURIComponent(id)}`, { cache: "no-store" }).then((r) => r.ok ? r.json() as Promise<Watermark> : null).catch(() => null),
          supabase.from("files").select("content").eq("space_id", id).eq("path", ".depof/resumer.json").maybeSingle(),
        ]);
        if (cancelled) return;
        if (space.error || !space.data) throw new Error("No encontramos este espacio.");
        // Rol del colaborador: si el dueño le bloqueó «Publicar con servidor», ve el 404 del robot.
        if (await isBlocked(id, "block_server")) { if (!cancelled) setDenied(true); return; }
        if (cancelled) return;
        setName(space.data.name ?? "");
        setWatermark(watermarkResult);
        try { setResumerEnabled(JSON.parse(resumerResult.data?.content ?? "{}").enabled === true); } catch { setResumerEnabled(false); }
        // depof.auth: no se rechaza el proyecto Node.js; se pide la cuenta y se añade a la web.
        const authOn = await getAuthEnabled(id).catch(() => false);
        if (cancelled) return;
        let token = "";
        if (authOn) {
          const hash = window.location.hash;
          const tokenMatch = hash.match(/depof_auth_token=([^&]+)/);
          const errorMatch = hash.match(/depof_auth_error=([^&]+)/);
          if (tokenMatch || errorMatch) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
          if (tokenMatch?.[1]) { try { localStorage.setItem(tokenKey, decodeURIComponent(tokenMatch[1])); } catch { /* */ } }
          if (errorMatch?.[1]) setAuthError(decodeURIComponent(errorMatch[1]));
          const found: DepofAuthUser | null = await currentUser(id);
          if (cancelled) return;
          if (!found) { setNeedLogin(true); return; }
          try { token = localStorage.getItem(tokenKey) ?? ""; } catch { /* */ }
        }
        setNeedLogin(false);
        setAuthToken(token);
        const rawFiles = (filesRes.data ?? []) as NodeFile[];
        setResumerFiles(rawFiles.filter((file) => !file.path.startsWith(".depof/")));
        const files: NodeFile[] = authOn
          ? withAuthGate(rawFiles.filter((f) => !f.is_folder).map((f) => ({ path: f.path, content: f.content ?? "" })), id)
          : rawFiles;
        // Sin package.json (HTML, React, Solid, Vue, Vercel AI SDK…): Depof genera un servidor Node que
        // sirve la web compilada y ejecuta las rutas api/*.ts con Node real.
        const auto = !files.some((f) => f.path === "package.json" && !f.is_folder);
        const runFiles: NodeFile[] = auto ? autoNodeFiles(files, id) : files;
        if (auto) append("Depof: este espacio no tiene package.json; generé un servidor Node para tu web" + (runFiles.some((f) => f.path === "depof-server.mjs" && /"file": "/.test(f.content ?? "")) ? " y sus rutas api/." : ".") + "\n");
        const command = detectCommand(runFiles);
        if (!command) throw new Error("El package.json no tiene un script «dev» o «start», ni hay un server.js / index.js para arrancar.");

        setStep(1);
        const wc = await bootWebContainer();
        if (cancelled) return;
        await wc.mount(toFileTree(runFiles));

        setStep(2);
        append("$ npm install\n");
        const install = await wc.spawn("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"]);
        kill = () => install.kill();
        void install.output.pipeTo(new WritableStream({ write: append }));
        const code = await install.exit;
        if (cancelled) return;
        if (code !== 0) throw new Error(`npm install falló (código ${code}). Mira la terminal para ver qué dependencia dio error.`);

        setStep(3);
        append(`\n$ ${command.label}\n`);
        const offReady = wc.on("server-ready", (_port, serverUrl) => { if (!cancelled) { if (startupTimer !== null) window.clearTimeout(startupTimer); setUrl(serverUrl); setError(""); setStep(4); } });
        startupTimer = window.setTimeout(() => { if (!cancelled) { setError("Node.js no inició una página después de 90 segundos. Abre la terminal para revisar el error."); setShowLog(true); } }, 90_000);
        const proc = await wc.spawn(command.cmd, command.args, { env: { NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1", PORT: "3000", HOST: "0.0.0.0" } });
        kill = () => { offReady(); proc.kill(); };
        void proc.output.pipeTo(new WritableStream({ write: append }));
        void proc.exit.then((exit) => { if (!cancelled && exit !== 0) setError(`El servidor se detuvo (código ${exit}). Revisa la terminal.`); });
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "No se pudo iniciar Node.js.");
      }
    })();
    return () => { cancelled = true; if (startupTimer !== null) window.clearTimeout(startupTimer); kill?.(); };
  }, [id, run]);

  const ready = !!url && !error && !needLogin;
  const loading = !url && !error && !needLogin;
  const frameUrl = url && authToken ? `${url}#depof_auth_token=${encodeURIComponent(authToken)}` : url;

  if (denied) return <Blocked404 />;
  return (
    <div className="fixed inset-0 flex flex-col bg-background text-foreground">
      {(!full || !ready) && (
        <header className="flex shrink-0 items-center gap-2 border-b bg-card px-3 py-2">
          <Server className="size-4 shrink-0 text-primary" />
          <p className="min-w-0 flex-1 truncate text-sm font-medium">{name || "Espacio"} <span className="text-muted-foreground">· Node.js en depof</span></p>
          {ready && <span className="hidden items-center gap-1 rounded-full bg-green-500/10 px-2 py-0.5 text-xs font-medium text-green-600 sm:inline-flex"><Check className="size-3" />En línea</span>}
          <button type="button" onClick={() => setShowLog((v) => !v)} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted" aria-pressed={showLog}><SquareTerminal className="size-3.5" /><span className="hidden sm:inline">Terminal</span></button>
          <button type="button" onClick={() => setRun((n) => n + 1)} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted" title="Reiniciar"><RotateCw className="size-3.5" /><span className="hidden sm:inline">Reiniciar</span></button>
          {ready && <a href={url} target="_blank" rel="noopener" className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted" title="Abrir el servidor en otra pestaña"><ExternalLink className="size-3.5" /></a>}
        </header>
      )}

      <div className="relative flex min-h-0 flex-1">
        {loading && (
          <div className="flex flex-1 flex-col items-center justify-center gap-5 p-6 text-center" aria-live="polite">
            <Loader2 className="size-12 animate-spin text-primary" />
            <ol className="space-y-1.5 text-left text-sm">
              {STEPS.map((label, index) => (
                <li key={label} className={`flex items-center gap-2 ${index > step ? "text-muted-foreground/60" : ""}`}>
                  {index < step ? <Check className="size-4 text-green-600" /> : index === step ? <Loader2 className="size-4 animate-spin text-primary" /> : <span className="size-4 rounded-full border" />}
                  {label}{index === 2 && step === 2 ? "… (la primera vez puede tardar un minuto)" : ""}
                </li>
              ))}
            </ol>
          </div>
        )}
        {error && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <AlertCircle className="size-10 text-destructive" />
            <p className="max-w-md text-sm">{error}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setRun((n) => n + 1)} className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground">Reintentar</button>
              {!showLog && log && <button type="button" onClick={() => setShowLog(true)} className="rounded-md border px-3 py-1.5 text-sm">Ver terminal</button>}
            </div>
          </div>
        )}
        {needLogin && <DepofAuthScreen title={name || "Espacio"} spaceId={id} initialError={authError} onGoogle={googleSignIn} onDone={() => { setAuthError(""); setNeedLogin(false); setRun((n) => n + 1); }} />}
        {url && !needLogin && <iframe title={name || "Web con Node.js"} src={frameUrl} className={`min-h-0 flex-1 border-0 bg-white ${error ? "hidden" : ""}`} allow="cross-origin-isolated; clipboard-write" onError={() => { setError("La web Node.js no pudo cargar. Revisa la terminal y reinicia el servidor."); setShowLog(true); }} />}
        {url && !needLogin && resumerEnabled && <DepofResumer spaceId={id} spaceName={name || "Web publicada"} files={resumerFiles} enabled={resumerEnabled} />}
        {url && !needLogin && watermark?.show && !watermarkDismissed && (
          <div className="pointer-events-none absolute bottom-2.5 right-5 z-20 flex max-w-[calc(100%-66px)]">
            <div className="pointer-events-auto flex min-w-0 items-center gap-1.5 rounded-full border border-white/10 bg-[rgba(9,12,16,.78)] py-1 pl-1 pr-1.5 text-[11px] font-medium leading-tight text-[#e8fff4] opacity-85 shadow-md backdrop-blur">
              <img src={watermark.icon} alt="" className="size-[18px] shrink-0 rounded-[5px] object-cover" />
              <span className="truncate">{watermark.text}</span>
              <button type="button" onClick={() => { try { localStorage.setItem(`depof-watermark-dismissed:${id}`, "1"); } catch { /* */ } setWatermarkDismissed(true); }} className="ml-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-white/55 hover:bg-white/10" title="Cerrar marca de agua" aria-label="Cerrar marca de agua"><X className="size-4" /></button>
            </div>
          </div>
        )}

        {showLog && (
          <div className="absolute inset-x-0 bottom-0 z-10 flex h-1/2 flex-col border-t bg-zinc-950 text-zinc-100 shadow-2xl">
            <div className="flex items-center justify-between px-3 py-1.5 text-xs text-zinc-400"><span>Terminal · Node.js (WebContainer)</span><button type="button" onClick={() => setShowLog(false)} aria-label="Cerrar terminal"><X className="size-4" /></button></div>
            <pre ref={logRef} className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap px-3 pb-3 font-mono text-[11px] leading-relaxed">{log || "Sin salida todavía…"}</pre>
          </div>
        )}
      </div>
    </div>
  );
}
