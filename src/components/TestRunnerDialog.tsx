import { useEffect, useMemo, useRef, useState } from "react";
import { CircleCheck, CircleX, FlaskConical, Monitor, Play, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  bundleUserTest, compileCheck, connectorsInCode, loadEsbuild, prependHtml, probeScript, referenceCheck, requestsByHost,
  runtimeIssues, userTestFiles, userTestPage, wheelSeconds, type RuntimeEvent, type TestFile, type TestIssue,
} from "@/lib/depofTests";

// Icono propio de «Ejecutar pruebas»: un matraz con un check.
export function TestsIcon({ className = "size-4" }: { className?: string }) {
  return <FlaskConical className={className} aria-hidden="true" />;
}

export function TestRunnerButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" className="group h-8 shrink-0 gap-1.5 px-2 font-sans" onClick={onClick} title="Ejecutar pruebas reales de tu web" aria-label="Ejecutar pruebas">
      <TestsIcon className="size-4 text-emerald-600 transition-transform group-hover:rotate-12" /><span className="hidden sm:inline">Ejecutar pruebas</span>
    </Button>
  );
}

const FRAMES = [
  { id: "PC", width: 1280, height: 800, icon: Monitor },
  { id: "Móvil", width: 390, height: 760, icon: Smartphone },
] as const;
type Step = { name: string; state: "wait" | "run" | "ok" | "fail" };
type Phase = "idle" | "running" | "done";
const PASS_EXTRAS = ["💜", "🤙", "♥️"];
const FAIL_EXTRAS = ["💔"];
const maybe = (list: string[]) => (Math.random() < 0.5 ? list[Math.floor(Math.random() * list.length)] ?? "" : "");

/** Vista previa escalada para que la web de PC (1280 px) quepa en el panel. */
function ScaledFrame({ srcDoc, width, height, title }: { srcDoc: string; width: number; height: number; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(el.clientWidth / width, el.clientHeight / height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);
  return (
    <div ref={box} className="relative h-full w-full overflow-hidden bg-white">
      <iframe title={title} srcDoc={srcDoc} sandbox="allow-scripts allow-forms allow-modals allow-popups" className="absolute left-1/2 top-0 origin-top border-0" style={{ width, height, transform: `translateX(-50%) scale(${scale})` }} />
    </div>
  );
}

export function TestRunnerDialog({ open, onClose, onPassed, files, preview, buildYml }: {
  open: boolean; onClose: () => void; onPassed?: () => void; files: TestFile[]; preview: string; buildYml?: string | null;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [token, setToken] = useState(() => crypto.randomUUID());
  const [events, setEvents] = useState<RuntimeEvent[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [issues, setIssues] = useState<TestIssue[]>([]);
  const [passedTests, setPassedTests] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [extra, setExtra] = useState("");
  const runId = useRef(0);
  const bytes = useMemo(() => files.reduce((s, f) => s + f.content.length, 0), [files]);
  const seconds = wheelSeconds(bytes);
  const connectors = useMemo(() => connectorsInCode(files), [files]);
  const requests = useMemo(() => requestsByHost(events), [events]);

  // Mensajes de las vistas previas (errores, peticiones, carga) y de las pruebas del usuario.
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const eventsRef = useRef<RuntimeEvent[]>([]);
  const userResults = useRef<Map<string, { ok: boolean; name: string; msg?: string }[] | string>>(new Map());
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { depofTest?: string; frame?: string; kind?: string; msg?: string; file?: string; results?: { ok: boolean; name: string; msg?: string }[] };
      if (!d || d.depofTest !== tokenRef.current) return;
      if (d.file) { if (d.kind === "done") userResults.current.set(d.file, d.results ?? []); else if (d.kind === "crash" && !userResults.current.has(d.file)) userResults.current.set(d.file, d.msg ?? "Error"); return; }
      if (eventsRef.current.length > 500) return;
      eventsRef.current = [...eventsRef.current, { kind: d.kind as RuntimeEvent["kind"], msg: d.msg ?? "", frame: d.frame ?? "" }];
      setEvents(eventsRef.current);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => { if (!open) { runId.current++; eventsRef.current = []; setPhase("idle"); setIssues([]); setSteps([]); setEvents([]); } }, [open]);

  const frameDocs = useMemo(() => FRAMES.map((f) => prependHtml(probeScript(token, f.id), preview)), [preview, token]);
  const [userFrames, setUserFrames] = useState<{ file: string; doc: string }[]>([]);

  const run = async () => {
    const id = ++runId.current;
    const t = crypto.randomUUID();
    tokenRef.current = t;
    userResults.current = new Map();
    eventsRef.current = [];
    setToken(t); setEvents([]); setIssues([]); setPassedTests(0); setUserFrames([]); setExtra(""); setPhase("running");
    const tests = userTestFiles(files);
    const list: Step[] = [
      { name: "Preparar (esbuild de Vite)", state: "run" }, { name: "Compilar", state: "wait" }, { name: "Referencias", state: "wait" },
      { name: "Ejecutar web en PC y móvil", state: "run" }, ...(tests.length ? [{ name: `Tus pruebas (${tests.length})`, state: "wait" as const }] : []),
    ];
    setSteps(list);
    const mark = (i: number, state: Step["state"]) => setSteps((s) => s.map((x, n) => (n === i ? { ...x, state } : x)));
    const start = performance.now();
    const timer = window.setInterval(() => setElapsed((performance.now() - start) / 1000), 100);
    const found: TestIssue[] = [];
    let passed = 0;
    try {
      let esbuild: Awaited<ReturnType<typeof loadEsbuild>> | null = null;
      try { esbuild = await loadEsbuild(); mark(0, "ok"); }
      catch { mark(0, "fail"); found.push({ test: "Preparar", file: "—", error: "No se pudo cargar esbuild (revisa tu conexión)." }); }
      if (esbuild) {
        mark(1, "run");
        const compile = await compileCheck(files, esbuild);
        found.push(...compile); mark(1, compile.length ? "fail" : "ok");
      } else mark(1, "fail");
      mark(2, "run");
      const refs = referenceCheck(files);
      found.push(...refs); mark(2, refs.length ? "fail" : "ok");
      if (tests.length) {
        const i = list.length - 1;
        mark(i, "run");
        const docs: { file: string; doc: string }[] = [];
        for (const file of tests) {
          if (!esbuild) break;
          try { docs.push({ file: file.path, doc: userTestPage(t, file.path, await bundleUserTest(file, files, esbuild)) }); }
          catch (e) { userResults.current.set(file.path, (e as { errors?: { text: string }[] }).errors?.[0]?.text ?? String(e)); }
        }
        if (id !== runId.current) return;
        setUserFrames(docs);
      }
      // La rueda gira el tiempo natural de la web (según su peso) mientras la web se ejecuta.
      const wait = Math.max(0, seconds * 1000 - (performance.now() - start));
      await new Promise((r) => setTimeout(r, wait));
      if (tests.length) {
        const until = performance.now() + 12_000;
        while (performance.now() < until && tests.some((f) => !userResults.current.has(f.path))) await new Promise((r) => setTimeout(r, 200));
        for (const f of tests) {
          const r = userResults.current.get(f.path);
          if (r === undefined) found.push({ test: "Tus pruebas", file: f.path, error: "Las pruebas no terminaron a tiempo." });
          else if (typeof r === "string") found.push({ test: "Tus pruebas", file: f.path, error: r });
          else if (!r.length) found.push({ test: "Tus pruebas", file: f.path, error: "No hay ninguna prueba (usa test() o it())." });
          else for (const x of r) { if (x.ok) passed++; else found.push({ test: x.name, file: f.path, error: x.msg ?? "Falló" }); }
        }
        mark(list.length - 1, found.some((x) => tests.some((f) => f.path === x.file)) ? "fail" : "ok");
      }
      if (id !== runId.current) return;
      const rt = runtimeIssues(eventsRef.current, FRAMES.map((f) => f.id));
      found.push(...rt);
      mark(3, rt.length ? "fail" : "ok");
      setIssues(found); setPassedTests(passed);
      setExtra(maybe(found.length ? FAIL_EXTRAS : PASS_EXTRAS));
      setPhase("done");
      if (found.length === 0) onPassed?.();
    } finally { window.clearInterval(timer); }
  };

  const ok = phase === "done" && issues.length === 0;
  const max = Math.max(1, ...connectors.map((c) => Math.max(...c.perFile.map((x) => x.count))));
  const maxReq = Math.max(1, ...requests.map((r) => r.ok + r.fail));

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="flex max-h-[94vh] w-[96vw] max-w-5xl flex-col gap-3 overflow-hidden p-4 sm:p-5 [&>button:last-child]:hidden data-[state=open]:zoom-in-90 data-[state=closed]:zoom-out-90 data-[state=open]:slide-in-from-bottom-4 duration-300">
        <div className="flex items-center gap-2">
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
          <DialogTitle className="flex items-center gap-2 text-lg"><TestsIcon className="size-5 text-emerald-600" />Ejecutar pruebas</DialogTitle>
          <span className="ml-auto rounded-md border bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground" title="Pasos que sigue Depof, como un build.yml">{buildYml ?? "build.yml"}</span>
        </div>
        <DialogDescription className="sr-only">Pruebas reales de tu web: compila con esbuild (como Vite), revisa referencias y la ejecuta en PC y móvil.</DialogDescription>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {/* Dos paneles con la vista previa, uno al lado del otro. */}
          <div className="grid grid-cols-[1.9fr_1fr] gap-2">
            {FRAMES.map((f, i) => {
              const errs = events.filter((e) => e.frame === f.id && e.kind !== "fetch" && e.kind !== "loaded").length;
              const loaded = events.some((e) => e.frame === f.id && e.kind === "loaded");
              const Icon = f.icon;
              return (
                <div key={f.id} className="overflow-hidden rounded-lg border bg-muted/40">
                  <div className="flex items-center gap-1.5 border-b bg-background px-2 py-1 text-xs">
                    <span className="size-2 rounded-full bg-red-400" /><span className="size-2 rounded-full bg-amber-400" /><span className="size-2 rounded-full bg-green-500" />
                    <Icon className="ml-1 size-3.5 text-muted-foreground" /><b>{f.id}</b><span className="text-muted-foreground">{f.width}px</span>
                    <span className={`ml-auto rounded px-1.5 text-[10px] ${errs ? "bg-red-500/15 text-red-600" : loaded ? "bg-emerald-500/15 text-emerald-700" : "text-muted-foreground"}`}>{errs ? `${errs} error${errs > 1 ? "es" : ""}` : loaded ? "cargó" : "cargando…"}</span>
                  </div>
                  <div className="h-40 sm:h-56">
                    <ScaledFrame key={token + f.id} srcDoc={frameDocs[i] ?? ""} width={f.width} height={f.height} title={`Vista previa ${f.id}`} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Gráficos de los conectores conectados. */}
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-lg border p-2.5">
              <p className="mb-2 text-xs font-semibold">Conectores en tu código</p>
              {connectors.length === 0 ? <p className="text-xs text-muted-foreground">Tu web no usa conectores (base de datos, IA, APIs…).</p> : (
                <div className="space-y-1.5">
                  {connectors.map((c) => (
                    <div key={c.name} className="flex items-center gap-2 text-[11px]">
                      <span className="w-28 shrink-0 truncate">{c.name}</span>
                      <div className="flex h-6 flex-1 items-end gap-0.5" title={c.perFile.map((x) => `${x.path}: ${x.count}`).join("\n")}>
                        {c.perFile.slice(0, 14).map((x) => <span key={x.path} className="depof-test-bar w-2 rounded-t" style={{ height: `${Math.max(15, (x.count / max) * 100)}%`, background: c.color }} />)}
                      </div>
                      <span className="w-6 text-right tabular-nums text-muted-foreground">{c.total}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="rounded-lg border p-2.5">
              <p className="mb-2 text-xs font-semibold">Peticiones de la web durante la prueba</p>
              {requests.length === 0 ? <p className="text-xs text-muted-foreground">{phase === "idle" ? "Ejecuta las pruebas para ver a qué servidores se conecta." : "La web no hizo peticiones con fetch."}</p> : (
                <div className="space-y-1.5">
                  {requests.slice(0, 6).map((r) => (
                    <div key={r.host} className="flex items-center gap-2 text-[11px]">
                      <span className="w-28 shrink-0 truncate font-mono" title={r.host}>{r.host}</span>
                      <div className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <span className="depof-test-bar-x bg-emerald-500" style={{ width: `${(r.ok / maxReq) * 100}%` }} />
                        <span className="depof-test-bar-x bg-red-500" style={{ width: `${(r.fail / maxReq) * 100}%` }} />
                      </div>
                      <span className="w-10 text-right tabular-nums text-muted-foreground">{r.ok}✓ {r.fail ? `${r.fail}✗` : ""}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {steps.length > 0 && (
            <ol className="flex flex-wrap gap-1.5 text-[11px]">
              {steps.map((s) => (
                <li key={s.name} className={`flex items-center gap-1 rounded-full border px-2 py-0.5 ${s.state === "ok" ? "border-emerald-500/40 text-emerald-700" : s.state === "fail" ? "border-red-500/40 text-red-600" : s.state === "run" ? "border-primary/40 text-primary" : "text-muted-foreground"}`}>
                  {s.state === "ok" ? "✓" : s.state === "fail" ? "✗" : s.state === "run" ? "●" : "○"} {s.name}
                </li>
              ))}
            </ol>
          )}

          {phase === "running" && (
            <div className="depof-test-pop flex flex-col items-center gap-2 py-4" role="status" aria-live="polite">
              <span className="depof-test-wheel select-none text-6xl" aria-hidden="true">🛞</span>
              <p className="text-sm font-semibold">Ejecutando pruebas…</p>
              <p className="font-mono text-xs tabular-nums text-muted-foreground">{elapsed.toFixed(1)} s · ≈ {seconds} s para {(bytes / 1024).toFixed(0)} KB</p>
              <div className="h-1.5 w-56 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-emerald-500 transition-[width] duration-100" style={{ width: `${Math.min(100, (elapsed / seconds) * 100)}%` }} /></div>
            </div>
          )}

          {phase === "done" && (
            <div className="depof-test-result space-y-3" role="status" aria-live="polite">
              {ok ? (
                <p className="flex items-center justify-center gap-2 py-2 text-xl font-bold text-emerald-600">
                  <CircleCheck className="depof-test-icon size-7" />Las pruebas pasan ✓{extra && <span className="depof-test-emoji">{extra}</span>}
                </p>
              ) : (
                <p className="flex items-center justify-center gap-2 py-2 text-xl font-bold text-red-600">
                  <CircleX className="depof-test-icon size-7" />Las pruebas no pasaron{extra && <span className="depof-test-emoji">{extra}</span>}<X className="size-6" aria-label="no pasan" />
                </p>
              )}
              {ok && passedTests > 0 && <p className="text-center text-xs text-muted-foreground">{passedTests} prueba{passedTests > 1 ? "s" : ""} tuya{passedTests > 1 ? "s" : ""} pasaron.</p>}
              {!ok && (
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full border-collapse font-mono text-[11px]">
                    <thead><tr className="bg-muted"><th className="border-b px-2 py-1 text-left">| Prueba</th><th className="border-b px-2 py-1 text-left">| Archivo</th><th className="border-b px-2 py-1 text-left">| Error |</th></tr></thead>
                    <tbody>
                      {issues.slice(0, 30).map((x, i) => (
                        <tr key={i} className="depof-test-row align-top odd:bg-background even:bg-muted/30" style={{ animationDelay: `${i * 60}ms` }}>
                          <td className="border-b px-2 py-1">{x.test}</td><td className="border-b px-2 py-1 break-all">{x.file}</td><td className="border-b px-2 py-1 text-red-600 break-words">{x.error}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {issues.length > 30 && <p className="px-2 py-1 text-[11px] text-muted-foreground">…y {issues.length - 30} más.</p>}
                </div>
              )}
            </div>
          )}
        </div>

        <Button className="w-full shrink-0 bg-emerald-600 text-white hover:bg-emerald-700" disabled={phase === "running"} onClick={() => void run()}>
          <Play />{phase === "running" ? "Ejecutando…" : phase === "done" ? "Ejecutar pruebas otra vez" : "Ejecutar pruebas ahora"}
        </Button>
        {userFrames.map((u) => <iframe key={token + u.file} title={`Prueba ${u.file}`} srcDoc={u.doc} sandbox="allow-scripts" className="hidden" />)}
      </DialogContent>
    </Dialog>
  );
}
