import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, ChevronRight, Download, FolderOpen, Loader2, LogOut, Monitor, RefreshCw, Smartphone, Tablet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DEFAULT_GENERATE_CONFIG, loadServerGenerateConfig, testGenerate } from "@/lib/generateDepofai";
import {
  DEVICES, VIDEO_FOLDER, buildVideoHtml, colorHints, deviceFromScreen, engineSteps, fallbackStoryboard, findVideoSetup,
  normalizeStoryboard, parseAiJson, recordVideo, rulesMarkdown, slugName, storyboardPrompt, type Storyboard, type VideoDevice,
} from "@/lib/depofVideo";
import { DepofVideoIcon } from "./VideoIcons";
import { VideoCanvas } from "./VideoCanvas";

type Row = { path: string; is_folder: boolean; content: string | null };
type Op = { action: "create" | "update"; path: string; content: string; is_folder?: boolean } | { action: "delete"; path: string };
type Step = "intro" | "carpetas" | "motores" | "archivos" | "ai" | "render";

export const DEVICE_ICONS = { celular: Smartphone, tablet: Tablet, pc: Monitor } as const;
export function DeviceBar({ value, onChange, disabled }: { value: VideoDevice; onChange: (d: VideoDevice) => void; disabled?: boolean }) {
  return (
    <div className="inline-flex rounded-lg border bg-muted p-0.5" role="group" aria-label="Pantalla">
      {(Object.keys(DEVICES) as VideoDevice[]).map((d) => { const I = DEVICE_ICONS[d]; return (
        <button key={d} type="button" disabled={disabled} onClick={() => onChange(d)} aria-pressed={value === d} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${value === d ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground"}`}><I className="size-3.5" />{DEVICES[d].label}</button>
      ); })}
    </div>
  );
}

const Need = ({ ok, label, hint }: { ok: boolean; label: string; hint: string }) => (
  <li className={`depof-video-item flex items-center gap-3 rounded-lg border p-3 ${ok ? "border-primary/50 bg-primary/10" : "bg-muted/40"}`}>
    <span className={`grid size-7 shrink-0 place-items-center rounded-full ${ok ? "bg-primary text-primary-foreground" : "border border-dashed text-muted-foreground"}`}>{ok ? <Check className="size-4" /> : <FolderOpen className="size-4" />}</span>
    <span className="min-w-0"><b className="font-mono text-sm">{label}</b><span className="block text-xs text-muted-foreground">{hint}</span></span>
  </li>
);

export function GenerateVideoDialog({ open, onClose, spaceId, spaceName, files, stage, onSaved }: {
  open: boolean; onClose: () => void; spaceId: string; spaceName: string; files: Row[]; stage: (ops: Op[]) => void; onSaved: (path: string) => void;
}) {
  const flowKey = `depof:video-flow:${spaceId}`;
  const setup = useMemo(() => findVideoSetup(files), [files]);
  const [step, setStep] = useState<Step>("intro");
  const [engines, setEngines] = useState<{ id: string; name: string; desc: string; icon: string; ms: number; ok: boolean; detail: string; required: boolean }[]>([]);
  const [enginesDone, setEnginesDone] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [sb, setSb] = useState<Storyboard | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const [device, setDevice] = useState<VideoDevice>(() => deviceFromScreen());
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const [video, setVideo] = useState<{ url: string; blob: Blob; ext: string; device: VideoDevice } | null>(null);
  const [name, setName] = useState("");
  const [saved, setSaved] = useState("");
  const [err, setErr] = useState("");
  const recCanvas = useRef<HTMLCanvasElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const started = localStorage.getItem(flowKey);
    setStep(started ? "carpetas" : "intro");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => () => { if (video) URL.revokeObjectURL(video.url); }, [video]);

  const close = () => { abortRef.current?.abort(); onClose(); };
  const mdName = setup.md ?? "DepofAI.md";

  // Paso 2: instala (carga y prueba) cada motor, uno por uno, en tiempo real.
  useEffect(() => {
    if (step !== "motores" || enginesDone) return;
    let alive = true;
    setEngines([]);
    void (async () => {
      for (const e of engineSteps()) {
        const t0 = performance.now();
        let ok = true; let detail = "";
        try { detail = await e.run(); } catch (x) { ok = false; detail = x instanceof Error ? x.message : String(x); }
        if (!alive) return;
        setEngines((list) => [...list, { id: e.id, name: e.name, desc: e.desc, icon: e.icon, required: e.required, ok, detail, ms: Math.round(performance.now() - t0) }]);
        await new Promise((r) => setTimeout(r, 220));
      }
      if (alive) setEnginesDone(true);
    })();
    return () => { alive = false; };
  }, [step, enginesDone]);
  const enginesBlocked = engines.some((e) => e.required && !e.ok);

  // Paso 4: Depof AI mira Reel + Estilos + DepofAI.md, escribe las reglas y arma el guion.
  const runAi = async () => {
    setAiBusy(true); setAiError(""); setLog([]); setSb(null);
    const add = (l: string) => setLog((x) => [...x, l]);
    try {
      const hints = colorHints(setup.estiloFiles.map((f) => f.content ?? "").join("\n"));
      add(`Leí ${setup.reelFiles.length} archivo(s) de «${setup.reel}»${setup.reelFiles.length ? ": " + setup.reelFiles.slice(0, 4).map((f) => f.path.split("/").pop()).join(", ") : ""}.`);
      add(`Miré «${setup.estilos}»: ${setup.estiloFiles.length} archivo(s)${hints.length ? `, colores ${hints.slice(0, 5).join(" ")}` : ", sin colores"}.`);
      add(`Leí las reglas de «${mdName}»${setup.mdContent.trim() ? "" : " (estaba vacío: Depof AI pondrá las reglas)"}.`);
      let board: Storyboard;
      try {
        const cfg = await loadServerGenerateConfig().catch(() => DEFAULT_GENERATE_CONFIG);
        const text = await testGenerate({ ...cfg, formato: "json", maxTokens: 1800, temperatura: 0.8, sistema: "Eres Depof AI, director creativo de reels." }, storyboardPrompt({
          spaceName, device, rules: setup.mdContent, hints,
          reel: setup.reelFiles.map((f) => ({ path: f.path, content: f.content ?? "" })),
          estilos: setup.estiloFiles.map((f) => ({ path: f.path, content: f.content ?? "" })),
        }));
        board = normalizeStoryboard(parseAiJson(text), { device, hints, fallbackTitle: spaceName });
        add(`Depof AI armó el guion: ${board.scenes.length} escenas, ${board.scenes.reduce((a, s) => a + s.duration, 0).toFixed(1)} s.`);
      } catch (e) {
        board = fallbackStoryboard(setup.reelFiles, device, hints, spaceName);
        add(`Depof AI no respondió (${e instanceof Error ? e.message : String(e)}). Armé el guion con los títulos de Reel.`);
      }
      const md = rulesMarkdown(setup.mdContent, board, mdName);
      stage([{ action: setup.md ? "update" : "create", path: mdName, content: md }]);
      add(`Puse las reglas del reel en «${mdName}» (colores, letra, ritmo, música y voz).`);
      add(`Audio: música «${board.music.mood}» a ${board.music.bpm} bpm, hecha con código del navegador (Web Audio).`);
      add(`Voz: ${board.scenes.filter((s) => s.narration).length} frases con la voz del navegador (${board.voice.lang}).`);
      add(`Subtítulos propios palabra por palabra: ${board.scenes.reduce((a, s) => a + Math.ceil((s.narration || s.text || s.heading).split(/\s+/).length / 4), 0)} frases.`);
      add(`Estilo: fondo ${board.palette.bg1} → ${board.palette.bg2}, acento ${board.palette.accent}.`);
      setSb(board); setName(board.name);
    } catch (e) { setAiError(e instanceof Error ? e.message : String(e)); }
    finally { setAiBusy(false); }
  };
  useEffect(() => { if (step === "ai" && !sb && !aiBusy && !aiError) void runAi(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const render = async (dev = device) => {
    if (!sb || !recCanvas.current) return;
    setErr(""); setRecording(true); setProgress(0); setSaved("");
    if (video) { URL.revokeObjectURL(video.url); setVideo(null); }
    const ctrl = new AbortController(); abortRef.current = ctrl;
    try {
      const out = await recordVideo({ ...sb, device: dev }, recCanvas.current, setProgress, ctrl.signal);
      setVideo({ url: URL.createObjectURL(out.blob), blob: out.blob, ext: out.ext, device: dev });
    } catch (e) { if (!ctrl.signal.aborted) setErr(e instanceof Error ? e.message : String(e)); }
    finally { setRecording(false); }
  };
  const changeDevice = (d: VideoDevice) => { setDevice(d); if (step === "render" && sb && !recording) void render(d); };

  const save = () => {
    if (!sb) return;
    const fileName = slugName(name || sb.name);
    const path = `${VIDEO_FOLDER}/${fileName}.html`;
    const ops: Op[] = [];
    if (!files.some((f) => f.is_folder && f.path === VIDEO_FOLDER)) ops.push({ action: "create", path: VIDEO_FOLDER, content: "", is_folder: true });
    ops.push({ action: files.some((f) => f.path === path) ? "update" : "create", path, content: buildVideoHtml({ ...sb, name: fileName, device: video?.device ?? device }) });
    stage(ops);
    localStorage.setItem(flowKey, "hecho");
    setSaved(path); onSaved(path);
  };

  const Header = ({ title, back }: { title: string; back?: Step }) => (
    <div className="flex items-center gap-2">
      {back && <Button variant="ghost" size="sm" onClick={() => setStep(back)}>← Atrás</Button>}
      <h3 className="flex-1 text-base font-semibold">{title}</h3>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="depof-templates-dialog flex max-h-[92vh] max-w-3xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><DepofVideoIcon className="size-7 depof-video-icon-lg" />Generar Un vídeo</DialogTitle>
          <DialogDescription>Depof AI hace tu reel con código del navegador: voz, música, subtítulos y vídeo.</DialogDescription>
        </DialogHeader>
        <div key={step} className="depof-tpl-detail min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {step === "intro" && (
            <div className="space-y-4 py-2 text-center">
              <div className="depof-video-hero mx-auto grid size-24 place-items-center rounded-3xl border border-primary/40 bg-primary/10"><DepofVideoIcon className="size-14" /></div>
              <h3 className="text-xl font-bold">Pasos para tu Vídeo</h3>
              <ol className="mx-auto max-w-md space-y-1 text-left text-sm text-muted-foreground">
                {["Crear las carpetas necesarias", "Instalar los motores de vídeo", "Mirar los archivos", "Depof AI hace los pasos", "Renderizar y guardar"].map((t, i) => <li key={t} className="depof-video-item flex gap-2" style={{ animationDelay: `${i * 70}ms` }}><span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary">{i + 1}</span>{t}</li>)}
              </ol>
              <Button size="lg" onClick={() => { localStorage.setItem(flowKey, "empezado"); setStep("carpetas"); }}>Empezar <ChevronRight className="size-4" /></Button>
            </div>
          )}

          {step === "carpetas" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <h3 className="flex-1 text-base font-semibold">1. Primero crea las carpetas necesarias en el espacio</h3>
                <Button variant="outline" size="sm" onClick={close}><LogOut className="size-4" />Salir</Button>
              </div>
              <ul className="space-y-2">
                <Need ok={!!setup.estilos} label="Estilos/" hint="Carpeta «Estilos» o «estilo»: tus CSS y colores." />
                <Need ok={!!setup.reel} label="Reel/" hint="Carpeta «Reel» o «reel»: el código o guion de tu vídeo." />
                <Need ok={!!setup.md} label="DepofAI.md" hint="Archivo «DepofAI.md» o «depofai.md»: las reglas del reel." />
              </ul>
              {setup.ready ? (
                <div className="depof-video-item flex flex-wrap items-center gap-3 rounded-lg border border-primary/50 bg-primary/10 p-3 text-sm">
                  <Check className="size-5 text-primary" /><span className="flex-1"><b>¡Paso desbloqueado!</b> Ya tienes todo lo necesario.</span>
                  <Button onClick={() => setStep("motores")}>Siguiente <ChevronRight className="size-4" /></Button>
                </div>
              ) : (
                <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">Pulsa <b>Salir</b>, crea lo que falta en tu espacio y vuelve a abrir <b>Generar Un vídeo</b>: el paso se desbloqueará solo.</p>
              )}
            </div>
          )}

          {step === "motores" && (
            <div className="space-y-3">
              <Header title="2. Instalando motores de vídeo necesarios" back="carpetas" />
              <ul className="space-y-2">
                {engines.map((e) => (
                  <li key={e.id} className={`depof-video-item flex items-center gap-3 rounded-lg border p-3 ${e.ok ? "" : e.required ? "border-destructive/60 bg-destructive/10" : "border-orange-500/40 bg-orange-500/5"}`}>
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-lg" aria-hidden>{e.icon}</span>
                    <span className="min-w-0 flex-1"><b className="text-sm">{e.name}</b><span className="block text-xs text-muted-foreground">{e.desc}</span><span className={`block text-xs ${e.ok ? "text-primary" : e.required ? "text-destructive" : "text-orange-600"}`}>{e.detail}</span></span>
                    <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">{e.ok ? <Check className="ml-auto size-4 text-primary" /> : <X className="ml-auto size-4" />}{e.ms} ms</span>
                  </li>
                ))}
                {!enginesDone && <li className="flex items-center gap-2 p-3 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Instalando…</li>}
              </ul>
              {enginesDone && (enginesBlocked
                ? <p className="rounded-lg border border-destructive/60 bg-destructive/10 p-3 text-sm">Tu navegador no tiene un motor obligatorio. Prueba con Chrome, Edge o Firefox actualizados.</p>
                : <div className="flex justify-end"><Button className="depof-video-item" onClick={() => setStep("archivos")}>Siguiente <ChevronRight className="size-4" /></Button></div>)}
            </div>
          )}

          {step === "archivos" && (
            <div className="space-y-3">
              <Header title="3. Mirando los archivos" back="motores" />
              {!setup.ready ? (
                <div role="alert" className="depof-video-item rounded-xl border-2 border-destructive/60 bg-destructive/10 p-4">
                  <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-5 text-destructive" />Departamento de archivos: falta algo</p>
                  <ul className="mt-2 list-disc pl-6 text-sm">
                    {!setup.estilos && <li>No encuentro la carpeta <b>Estilos</b> (o «estilo»).</li>}
                    {!setup.reel && <li>No encuentro la carpeta <b>Reel</b> (o «reel»).</li>}
                    {!setup.md && <li>No encuentro el archivo <b>DepofAI.md</b> (o «depofai.md»).</li>}
                  </ul>
                  <p className="mt-2 text-xs text-muted-foreground">Créalo en la raíz del espacio y vuelve a mirar.</p>
                </div>
              ) : (
                <>
                  <ul className="grid gap-2 sm:grid-cols-3">
                    {[{ t: setup.estilos + "/", n: setup.estiloFiles.length }, { t: setup.reel + "/", n: setup.reelFiles.length }, { t: mdName, n: setup.mdContent.trim() ? 1 : 0 }].map((x, i) => (
                      <li key={x.t} className="depof-video-item rounded-lg border border-primary/40 bg-primary/5 p-3" style={{ animationDelay: `${i * 90}ms` }}><Check className="mb-1 size-4 text-primary" /><b className="block truncate font-mono text-sm">{x.t}</b><span className="text-xs text-muted-foreground">{i === 2 ? (x.n ? "Tiene reglas" : "Vacío: Depof AI pondrá las reglas") : `${x.n} archivo(s)`}</span></li>
                    ))}
                  </ul>
                  {!setup.reelFiles.length && <p role="alert" className="depof-video-item flex gap-2 rounded-lg border border-orange-500/50 bg-orange-500/10 p-3 text-sm"><AlertTriangle className="size-4 shrink-0 text-orange-600" />La carpeta <b>{setup.reel}</b> está vacía. Depof AI hará el vídeo solo con tus reglas; para un reel tuyo, pon ahí el código o el guion del vídeo.</p>}
                </>
              )}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setStep("archivos")}><RefreshCw className="size-4" />Volver a mirar</Button>
                {setup.ready && <Button onClick={() => { setSb(null); setAiError(""); setStep("ai"); }}>Siguiente <ChevronRight className="size-4" /></Button>}
              </div>
            </div>
          )}

          {step === "ai" && (
            <div className="space-y-3">
              <Header title="4. Haciendo los pasos con Depof AI" back="archivos" />
              <div className="grid gap-3 sm:grid-cols-[1fr_minmax(0,220px)]">
                <ol className="space-y-1.5 text-sm">
                  {log.map((l, i) => <li key={i} className="depof-video-item flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{l}</li>)}
                  {aiBusy && <li className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" />Depof AI está trabajando…</li>}
                </ol>
                <div className="grid max-h-72 place-items-center rounded-lg border bg-black/40 p-2">
                  {sb ? <VideoCanvas sb={sb} device={device} playing loop /> : <Loader2 className="size-6 animate-spin text-primary" />}
                </div>
              </div>
              {aiError && <p className="rounded-lg border border-destructive/60 bg-destructive/10 p-3 text-sm">{aiError} <button type="button" className="underline" onClick={() => void runAi()}>Reintentar</button></p>}
              {sb && !aiBusy && <div className="flex justify-end"><Button className="depof-video-item" onClick={() => { setStep("render"); setTimeout(() => void render(), 60); }}>Renderizar <ChevronRight className="size-4" /></Button></div>}
            </div>
          )}

          {step === "render" && sb && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="flex-1 text-base font-semibold">5. Renderizar</h3>
                <DeviceBar value={device} onChange={changeDevice} disabled={recording} />
              </div>
              <div className="grid min-h-48 place-items-center rounded-xl border bg-black/50 p-3">
                <canvas ref={recCanvas} className={`max-h-[46vh] w-auto max-w-full rounded-lg ${recording ? "block" : "hidden"}`} />
                {video && !recording && <video key={video.url} src={video.url} controls autoPlay playsInline className="depof-video-reveal max-h-[46vh] w-auto max-w-full rounded-lg shadow-2xl" />}
              </div>
              {recording && (
                <div className="space-y-1">
                  <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
                  <p className="text-xs text-muted-foreground">Grabando en tiempo real ({Math.round(progress * 100)}%). No cambies de pestaña hasta que termine.</p>
                </div>
              )}
              {err && <p className="rounded-lg border border-destructive/60 bg-destructive/10 p-3 text-sm">{err} <button type="button" className="underline" onClick={() => void render()}>Reintentar</button></p>}
              {video && !recording && (
                <div className="depof-video-item space-y-3 rounded-xl border p-3">
                  <label className="block text-sm font-medium">Nombre del vídeo
                    <div className="mt-1 flex items-center gap-1"><span className="text-xs text-muted-foreground">{VIDEO_FOLDER}/</span><input value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm" placeholder={sb.name} /><span className="text-xs text-muted-foreground">.html</span></div>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={save}><Check className="size-4" />Guardar</Button>
                    <Button variant="outline" asChild><a href={video.url} download={`${slugName(name || sb.name)}.${video.ext}`}><Download className="size-4" />Descargar .{video.ext}</a></Button>
                    <Button variant="ghost" onClick={() => void render()}><RefreshCw className="size-4" />Renderizar de nuevo</Button>
                  </div>
                  {saved && <p role="status" className="depof-video-item rounded-lg border border-primary/50 bg-primary/10 p-3 text-sm"><Check className="mr-1 inline size-4 text-primary" />Guardado en <b className="font-mono">{saved}</b>. Se aplica al pulsar <b>Publish Changes</b>. Ya puedes usar <b>Gestionar los vídeos</b>.</p>}
                  <p className="text-xs text-muted-foreground">El archivo de «{VIDEO_FOLDER}» es tu vídeo hecho código (se reproduce con voz, música y subtítulos). El .{video.ext} descargado trae imagen y música; la voz del navegador no se puede grabar en el archivo.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
