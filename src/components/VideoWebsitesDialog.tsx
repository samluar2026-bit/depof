import { useEffect, useRef, useState } from "react";
import { Video, Upload, Image as ImageIcon, ThumbsUp, Heart, MessageCircle, Trash2, LoaderCircle, RefreshCw, Send, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Vídeos públicos de webs. Todo pasa por la función depof-videos (service role en el servidor);
// el navegador solo usa la clave pública para subir al enlace firmado de un solo uso.
const FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-videos";
const PUBLIC_KEY = "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh";
const MAX_BYTES = 50 * 1024 * 1024;
const TYPES = ["video/mp4", "video/webm", "video/quicktime", "image/jpeg", "image/png", "image/webp", "image/gif"];

type VideoItem = { id: string; author: string; title: string; url: string; mime: string; created_at: string; likes: number; hearts: number; comments: number; liked: boolean; hearted: boolean; mine: boolean };
type Comment = { id: string; author: string; body: string; created_at: string };

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch(FN, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
  return data as T;
}

function putWithProgress(url: string, file: File, onProgress: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.setRequestHeader("apikey", PUBLIC_KEY);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error("No se pudo subir el vídeo (" + xhr.status + ").")));
    xhr.onerror = () => reject(new Error("Se cortó la conexión al subir el vídeo."));
    xhr.send(file);
  });
}

const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "ahora";
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  return new Date(iso).toLocaleDateString();
};

export function VideoWebsitesDialog({ open, onClose, userName }: { open: boolean; onClose: () => void; userName: string | null }) {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setLoading(true); setError("");
    try {
      const q = new URLSearchParams({ action: "list" });
      if (userName) q.set("user", userName);
      const res = await fetch(`${FN}?${q}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
      setVideos(data.videos ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudieron cargar los vídeos."); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (open) void load(); }, [open, userName]);

  const pick = (f: File | undefined | null) => {
    setUploadError("");
    if (!f) return;
    if (f.type.startsWith("audio/")) { setUploadError("Eso es un audio. Sube un vídeo o una imagen."); return; }
    if (!TYPES.includes(f.type)) { setUploadError("Formatos permitidos: MP4, WebM, MOV, JPG, PNG, WebP o GIF."); return; }
    if (f.size > MAX_BYTES) { setUploadError("El archivo pesa más de 50 MB."); return; }
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, "").slice(0, 120));
  };

  const upload = async () => {
    if (!file || !userName) return;
    setUploadError(""); setProgress(0);
    try {
      const { id, uploadUrl } = await call<{ id: string; uploadUrl: string }>({ action: "upload_url", user: userName, title, mime: file.type, size: file.size });
      await putWithProgress(uploadUrl, file, setProgress);
      await call({ action: "confirm", user: userName, id });
      setFile(null); setTitle(""); if (inputRef.current) inputRef.current.value = "";
      await load();
    } catch (e) { setUploadError(e instanceof Error ? e.message : "No se pudo subir el vídeo."); }
    finally { setProgress(null); }
  };

  const patch = (id: string, change: Partial<VideoItem>) => setVideos((list) => list.map((v) => (v.id === id ? { ...v, ...change } : v)));
  const remove = async (v: VideoItem) => {
    if (!userName || !confirm("¿Borrar este vídeo para todos?")) return;
    try { await call({ action: "delete", user: userName, id: v.id }); setVideos((l) => l.filter((x) => x.id !== v.id)); }
    catch (e) { alert(e instanceof Error ? e.message : "No se pudo borrar."); }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="flex h-[92dvh] max-w-4xl flex-col gap-4 overflow-hidden p-0 sm:rounded-2xl">
        <div className="border-b px-5 pb-4 pt-5 sm:px-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl"><Video className="size-6 text-primary" />Vídeo websites</DialogTitle>
            <DialogDescription>Comparte vídeos e imágenes de tu web para que la comunidad de Depof pueda descubrirlos, reaccionar y comentar.</DialogDescription>
          </DialogHeader>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-6 sm:px-6">
          <div className="relative mb-4 overflow-hidden rounded-2xl border border-sky-400/40 bg-slate-950 px-4 py-4 text-white shadow-[0_0_18px_rgba(59,130,246,0.28),0_0_30px_rgba(239,68,68,0.16)]">
            <div className="pointer-events-none absolute inset-0 opacity-70" style={{ background: "radial-gradient(ellipse at 0% 50%, rgba(37,99,235,.35), transparent 48%), radial-gradient(ellipse at 100% 50%, rgba(239,68,68,.28), transparent 48%)" }} />
            <div className="relative flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-sky-300/40 bg-sky-500/15 shadow-[0_0_14px_rgba(59,130,246,0.55)]"><Video className="size-5 text-sky-300" /></div>
              <div className="min-w-0"><p className="font-semibold">¡Dale visibilidad a tu web!</p><p className="text-sm text-slate-200">Sube tu vídeo o imagen para que la gente la descubra y pueda indexarla.</p></div>
              <span className="ml-auto hidden size-2 shrink-0 animate-pulse rounded-full bg-red-400 shadow-[0_0_12px_4px_rgba(239,68,68,0.65)] sm:block" />
            </div>
          </div>
          <section className="rounded-2xl border border-primary/30 bg-primary/5 p-4">
            {!userName ? (
              <p className="text-sm text-muted-foreground">Entra con tu nombre de Depof para subir vídeos.</p>
            ) : (
              <>
                <div
                  role="button" tabIndex={0}
                  onClick={() => inputRef.current?.click()}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") inputRef.current?.click(); }}
                  onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${dragging ? "border-primary bg-primary/10" : "border-primary/40 hover:bg-primary/10"}`}
                >
                  <Upload className="size-8 text-primary" />
                  <p className="font-semibold">{file ? file.name : "Toca o arrastra un vídeo o una imagen de tu web"}</p>
                  <p className="text-xs text-muted-foreground">{file ? `${(file.size / 1048576).toFixed(1)} MB` : "MP4, WebM, MOV, JPG, PNG, WebP o GIF · máximo 50 MB · 5 archivos al día"}</p>
                  <input ref={inputRef} type="file" accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp,image/gif,.mp4,.webm,.mov,.jpg,.jpeg,.png,.webp,.gif" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
                </div>
                {file && (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} placeholder="Título del vídeo (opcional)" className="flex-1 rounded-md border bg-background px-3 py-2 text-sm" />
                    <div className="flex gap-2">
                      <button type="button" onClick={() => { setFile(null); setTitle(""); if (inputRef.current) inputRef.current.value = ""; }} disabled={progress !== null} className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-sm disabled:opacity-50"><X className="size-4" />Quitar</button>
                      <button type="button" onClick={() => void upload()} disabled={progress !== null} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">
                        {progress !== null ? <LoaderCircle className="size-4 animate-spin" /> : <Upload className="size-4" />}
                        {progress !== null ? `Subiendo ${Math.round(progress * 100)}%` : "Publicar archivo"}
                      </button>
                    </div>
                  </div>
                )}
                {progress !== null && <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${Math.round(progress * 100)}%` }} /></div>}
              </>
            )}
            {uploadError && <p className="mt-2 text-sm text-destructive">{uploadError}</p>}
          </section>

          <div className="mt-6 flex items-center justify-between">
            <h3 className="font-semibold">Vídeos de la comunidad</h3>
            <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50"><RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />Actualizar</button>
          </div>
          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
          {loading && !videos.length && <div className="mt-8 flex justify-center"><LoaderCircle className="size-6 animate-spin text-primary" /></div>}
          {!loading && !error && !videos.length && <p className="mt-8 text-center text-sm text-muted-foreground">Todavía no hay vídeos. ¡Sube el primero! 🎬</p>}
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {videos.map((v) => <VideoCard key={v.id} v={v} userName={userName} onPatch={(c) => patch(v.id, c)} onDelete={() => void remove(v)} />)}
          </div>
          <p className="mt-8 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-center text-sm font-semibold text-primary">⛄ La gente busca Año Nuevo de webs ⛄</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function VideoCard({ v, userName, onPatch, onDelete }: { v: VideoItem; userName: string | null; onPatch: (c: Partial<VideoItem>) => void; onDelete: () => void }) {
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const react = async (kind: "like" | "heart") => {
    if (!userName) { setErr("Entra con tu nombre para reaccionar."); return; }
    const was = kind === "like" ? v.liked : v.hearted;
    const count = kind === "like" ? v.likes : v.hearts;
    onPatch(kind === "like" ? { liked: !was, likes: count + (was ? -1 : 1) } : { hearted: !was, hearts: count + (was ? -1 : 1) });
    try {
      const r = await call<{ active: boolean; count: number }>({ action: "react", user: userName, id: v.id, kind });
      onPatch(kind === "like" ? { liked: r.active, likes: r.count } : { hearted: r.active, hearts: r.count });
    } catch (e) {
      onPatch(kind === "like" ? { liked: was, likes: count } : { hearted: was, hearts: count });
      setErr(e instanceof Error ? e.message : "No se pudo reaccionar.");
    }
  };

  const loadComments = async () => {
    try {
      const res = await fetch(`${FN}?action=comments&id=${v.id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error);
      setComments(data.comments ?? []);
    } catch { setErr("No se pudieron cargar los comentarios."); }
  };
  const toggleComments = () => { const next = !showComments; setShowComments(next); if (next && comments === null) void loadComments(); };

  const send = async () => {
    if (!userName || !text.trim()) return;
    setBusy(true); setErr("");
    try {
      const { comment } = await call<{ comment: Comment }>({ action: "comment", user: userName, id: v.id, body: text });
      setComments((c) => [...(c ?? []), comment]); setText(""); onPatch({ comments: v.comments + 1 });
    } catch (e) { setErr(e instanceof Error ? e.message : "No se pudo comentar."); }
    finally { setBusy(false); }
  };

  return (
    <article className="overflow-hidden rounded-xl border bg-card">
      {v.mime?.startsWith("image/") ? <img src={v.url} alt={v.title || `Imagen compartida por ${v.author}`} loading="lazy" className="aspect-video w-full bg-black object-contain" /> : <video src={v.url} controls playsInline preload="metadata" className="aspect-video w-full bg-black" />}
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {v.title && <p className="truncate font-semibold">{v.title}</p>}
            <p className="text-xs text-muted-foreground">{v.author} · {ago(v.created_at)}</p>
          </div>
          {v.mine && <button type="button" onClick={onDelete} title="Borrar vídeo" aria-label="Borrar vídeo" className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="size-4" /></button>}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button type="button" onClick={() => void react("like")} aria-pressed={v.liked} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition ${v.liked ? "border-primary bg-primary/15 text-primary" : "hover:bg-muted"}`}><ThumbsUp className={`size-4 ${v.liked ? "fill-current" : ""}`} />{v.likes}</button>
          <button type="button" onClick={() => void react("heart")} aria-pressed={v.hearted} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition ${v.hearted ? "border-pink-500/60 bg-pink-500/15 text-pink-400" : "hover:bg-muted"}`}><Heart className={`size-4 ${v.hearted ? "fill-current" : ""}`} />{v.hearts}</button>
          <button type="button" onClick={toggleComments} aria-expanded={showComments} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm hover:bg-muted"><MessageCircle className="size-4" />{v.comments}</button>
        </div>
        {err && <p className="mt-2 text-xs text-destructive">{err}</p>}
        {showComments && (
          <div className="mt-3 border-t pt-3">
            {comments === null ? <LoaderCircle className="mx-auto size-4 animate-spin text-primary" /> : !comments.length ? <p className="text-xs text-muted-foreground">Sin comentarios todavía.</p> : (
              <ul className="max-h-48 space-y-2 overflow-y-auto">
                {comments.map((c) => <li key={c.id} className="text-sm"><span className="font-semibold">{c.author}</span> <span className="break-words">{c.body}</span><span className="ml-1 text-xs text-muted-foreground">{ago(c.created_at)}</span></li>)}
              </ul>
            )}
            {userName ? (
              <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
                <input value={text} onChange={(e) => setText(e.target.value.slice(0, 500))} placeholder="Escribe un comentario…" className="min-w-0 flex-1 rounded-md border bg-background px-3 py-1.5 text-sm" />
                <button type="submit" disabled={busy || !text.trim()} aria-label="Enviar comentario" className="rounded-md bg-primary px-3 text-primary-foreground disabled:opacity-50">{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4" />}</button>
              </form>
            ) : <p className="mt-2 text-xs text-muted-foreground">Entra con tu nombre para comentar.</p>}
          </div>
        )}
      </div>
    </article>
  );
}
