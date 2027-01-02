import { useEffect, useMemo, useState } from "react";
import { Check, Pause, Play, ShieldCheck, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DEVICES, VIDEO_FOLDER, buildVideoHtml, deviceFromScreen, listVideos, parseVideoHtml, slugName, type VideoDevice } from "@/lib/depofVideo";
import { DeviceBar } from "./GenerateVideoDialog";
import { ManageVideosIcon } from "./VideoIcons";
import { VideoCanvas } from "./VideoCanvas";

type Row = { path: string; is_folder: boolean; content: string | null };
type Op = { action: "create" | "update"; path: string; content: string; is_folder?: boolean } | { action: "delete"; path: string };

const AUTH_NOTE = "¡Ya está tu vídeo! Para importarlo usa Importar en Depof en tu espacio. Ten en cuenta: si tienes archivos de webs se pueden mezclar y probablemente no se muestre el vídeo… o la web.";

/** Pantalla completa del vídeo autorizado, con botones para cambiar a celular, tablet o PC y una X para quitarla. */
function FullscreenVideo({ html, device, onDevice, onClose }: { html: string; device: VideoDevice; onDevice: (d: VideoDevice) => void; onClose: () => void }) {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => { const r = () => setVp({ w: window.innerWidth, h: window.innerHeight }); addEventListener("resize", r); const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; addEventListener("keydown", k); return () => { removeEventListener("resize", r); removeEventListener("keydown", k); }; }, [onClose]);
  const f = DEVICES[device].frame;
  const scale = Math.min(1, (vp.w - 32) / f.w, (vp.h - 150) / f.h);
  return (
    <div className="depof-video-full fixed inset-0 z-[90] flex flex-col items-center bg-black/95 text-white" role="dialog" aria-modal="true" aria-label="Vídeo en pantalla completa">
      <div className="flex w-full items-center gap-2 p-3">
        <DeviceBar value={device} onChange={onDevice} />
        <span className="flex-1" />
        <button type="button" onClick={onClose} aria-label="Cerrar pantalla completa" className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/20"><X className="size-5" /></button>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center">
        <div style={{ width: f.w * scale, height: f.h * scale }} className="overflow-hidden rounded-2xl border border-white/15 shadow-2xl">
          <iframe title="Vídeo de Depof" srcDoc={html} sandbox="allow-scripts" style={{ width: f.w, height: f.h, transform: `scale(${scale})`, transformOrigin: "0 0", border: 0 }} />
        </div>
      </div>
      <p className="max-w-xl px-4 pb-4 pt-2 text-center text-xs text-white/55">{AUTH_NOTE}</p>
    </div>
  );
}

export function ManageVideosDialog({ open, onClose, files, stage }: { open: boolean; onClose: () => void; files: Row[]; stage: (ops: Op[]) => void }) {
  const videos = useMemo(() => listVideos(files), [files]);
  const [sel, setSel] = useState<string | null>(null);
  const [device, setDevice] = useState<VideoDevice>(() => deviceFromScreen());
  const [playing, setPlaying] = useState(false);
  const [name, setName] = useState("");
  const [authorized, setAuthorized] = useState(false);
  const [full, setFull] = useState(false);
  const [msg, setMsg] = useState("");
  const current = videos.find((v) => v.path === sel) ?? videos[0] ?? null;
  const sb = useMemo(() => current ? parseVideoHtml(current.content ?? "") : null, [current]);
  useEffect(() => { setPlaying(false); setAuthorized(false); setMsg(""); setName(current ? (current.path.split("/").pop() ?? "").replace(/\.html$/i, "") : ""); }, [current?.path]); // eslint-disable-line react-hooks/exhaustive-deps

  const rename = () => {
    if (!current || !sb) return;
    const clean = slugName(name);
    const path = `${VIDEO_FOLDER}/${clean}.html`;
    if (path === current.path) { setMsg("Ese ya es su nombre."); return; }
    if (files.some((f) => f.path === path)) { setMsg(`Ya hay un vídeo llamado «${clean}».`); return; }
    stage([{ action: "delete", path: current.path }, { action: "create", path, content: buildVideoHtml({ ...sb, name: clean }) }]);
    setSel(path); setMsg(`Nombre cambiado a «${clean}». Se aplica al pulsar Publish Changes.`);
  };
  const remove = () => {
    if (!current || !confirm(`¿Borrar el vídeo «${current.path.split("/").pop()}»?`)) return;
    stage([{ action: "delete", path: current.path }]);
    setSel(null); setMsg("Vídeo borrado. Se aplica al pulsar Publish Changes.");
  };

  return (
    <>
      <Dialog open={open && !full} onOpenChange={(o) => { if (!o) { setPlaying(false); onClose(); } }}>
        <DialogContent className="depof-templates-dialog flex max-h-[92vh] max-w-4xl flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ManageVideosIcon className="size-7" />Gestionar los vídeos</DialogTitle>
            <DialogDescription>Tus vídeos de «{VIDEO_FOLDER}»: mira, cambia el nombre, borra o autoriza.</DialogDescription>
          </DialogHeader>
          {!videos.length ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Todavía no hay vídeos en «{VIDEO_FOLDER}». Crea uno con <b>Generar Un vídeo</b>.{msg && <span className="mt-2 block">{msg}</span>}</p>
          ) : (
            <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto sm:grid-cols-[200px_1fr]">
              <ul className="space-y-1">
                {videos.map((v) => (
                  <li key={v.path}><button type="button" onClick={() => setSel(v.path)} className={`w-full truncate rounded-md border px-2 py-1.5 text-left text-sm ${current?.path === v.path ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted"}`}>🎬 {v.path.split("/").pop()}</button></li>
                ))}
              </ul>
              {current && sb && (
                <div key={current.path} className="depof-tpl-detail min-w-0 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => setPlaying((p) => !p)}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}{playing ? "Pausar" : "Reproducir"}</Button>
                    <span className="flex-1" />
                    <DeviceBar value={device} onChange={(d) => { setPlaying(false); setDevice(d); }} />
                  </div>
                  <div className="grid max-h-[44vh] place-items-center overflow-hidden rounded-xl border bg-black/50 p-2">
                    <VideoCanvas sb={sb} device={device} playing={playing} sound onEnd={() => setPlaying(false)} className="max-h-[40vh]" />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Nombre del vídeo" className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm" />
                    <Button size="sm" variant="outline" onClick={rename}><Check className="size-4" />Guardar nombre</Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={remove}><Trash2 className="size-4" />Borrar</Button>
                  </div>
                  {msg && <p role="status" className="text-xs text-primary">{msg}</p>}
                  <p className="text-xs text-muted-foreground">{sb.scenes.length} escenas · {sb.scenes.reduce((a, s) => a + s.duration, 0).toFixed(1)} s · música {sb.music.mood}</p>
                  <Button className="w-full" onClick={() => { setPlaying(false); setAuthorized(true); setFull(true); }}><ShieldCheck className="size-4" />Autorizar</Button>
                  {authorized && <p className="depof-video-item text-center text-xs text-muted-foreground">{AUTH_NOTE}</p>}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
      {open && full && current && <FullscreenVideo html={current.content ?? ""} device={device} onDevice={setDevice} onClose={() => setFull(false)} />}
    </>
  );
}
