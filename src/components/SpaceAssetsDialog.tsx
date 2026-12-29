import { useEffect, useMemo, useState } from "react";
import { Check, Copy, FileAudio, FileVideo, ImagePlus, Images, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Archivo de public/assets que se muestra en «Assets». pending = preparado, falta «Publish Changes». */
export type SpaceAsset = { path: string; content: string; pending: boolean };

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|avif|svg)$/i;
const AUDIO_EXT = /\.(mp3|wav|ogg|m4a)$/i;
const VIDEO_EXT = /\.(mp4|webm|ogv|mov)$/i;
const MAX_IMAGE = 5 * 1024 * 1024;

const webPath = (path: string) => path.replace(/^public\//, "/");
const fileName = (path: string) => path.split("/").pop() ?? path;
const formatSize = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const dataSize = (content: string) => {
  const i = content.indexOf(";base64,");
  return i < 0 ? content.length : Math.floor((content.length - i - 8) * 0.75);
};
export const snippetFor = (path: string) => {
  const src = webPath(path);
  if (AUDIO_EXT.test(path)) return `<audio controls src="${src}"></audio>`;
  if (VIDEO_EXT.test(path)) return `<video controls playsinline src="${src}"></video>`;
  return `<img src="${src}" alt="${fileName(path).replace(/\.[^.]+$/, "").replace(/"/g, "")}">`;
};

async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const area = document.createElement("textarea"); area.value = text; document.body.appendChild(area); area.select();
    document.execCommand("copy"); area.remove();
  }
}

/** Botón «Subir imagen»: icono blanco, abre la galería del dispositivo. */
export function UploadImageButton({ onClick, busy }: { onClick: () => void; busy?: boolean }) {
  return (
    <Button size="sm" disabled={busy} className="group shrink-0 border border-white/15 bg-zinc-900 text-white hover:bg-zinc-800" onClick={onClick} title="Sube una imagen de tu galería a este espacio" aria-label="Subir imagen">
      <ImagePlus className="size-4 text-white depof-upload-icon" /><span className="hidden sm:inline">{busy ? "Subiendo…" : "Subir imagen"}</span>
    </Button>
  );
}

/** Botón «Assets»: abre los archivos de public/assets del espacio. */
export function AssetsButton({ onClick, count }: { onClick: () => void; count: number }) {
  return (
    <Button variant="outline" size="sm" className="group shrink-0" onClick={onClick} title="Assets: imágenes, audios y vídeos de este espacio" aria-label="Assets">
      <Images className="size-4 text-primary depof-assets-icon" /><span className="hidden sm:inline">Assets</span>
      {count > 0 && <span className="rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold tabular-nums text-primary">{count}</span>}
    </Button>
  );
}

/** Apartado de confirmación: muestra la imagen elegida, deja cambiar el nombre y confirma la subida. */
export function UploadImageConfirmDialog({ file, existing, onCancel, onConfirm }: {
  file: File | null;
  existing: string[];
  onCancel: () => void;
  onConfirm: (file: File) => void;
}) {
  const [name, setName] = useState("");
  const url = useMemo(() => (file ? URL.createObjectURL(file) : ""), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => {
    if (!file) return;
    const clean = file.name.normalize("NFKC").replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^\.+/, "").slice(0, 140);
    setName(clean || "imagen.png");
  }, [file]);
  if (!file) return null;
  const ext = (file.name.match(/\.[a-z0-9]+$/i)?.[0] ?? ".png").toLowerCase();
  const finalName = (name.trim().replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^\.+/, "") || "imagen").replace(/\.[a-z0-9]+$/i, "") + ext;
  const tooBig = file.size > MAX_IMAGE;
  const notImage = !file.type.startsWith("image/") && !IMAGE_EXT.test(file.name);
  const replaces = existing.includes(`public/assets/${finalName}`);
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onCancel(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ImagePlus className="size-5 text-primary depof-upload-icon" />Subir imagen</DialogTitle>
          <DialogDescription>Revisa tu imagen antes de guardarla en el espacio.</DialogDescription>
        </DialogHeader>
        <div className="depof-card-in overflow-hidden rounded-lg border bg-[repeating-conic-gradient(#8881_0_25%,transparent_0_50%)] bg-[length:16px_16px]">
          <img src={url} alt="Imagen elegida" className="mx-auto max-h-64 w-auto object-contain" />
        </div>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Nombre del archivo</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className="rounded-md border bg-background px-2 py-2 font-mono text-xs" aria-label="Nombre del archivo" />
        </label>
        <div className="grid gap-1 rounded-md border bg-muted/40 p-2 text-xs">
          <p><b>Se guarda en:</b> <span className="font-mono">public/assets/{finalName}</span>{replaces && " (ya existe: se guardará como copia)"}</p>
          <p><b>Tamaño:</b> {formatSize(file.size)}</p>
          <p><b>Úsala en tu web:</b> <span className="break-all font-mono">{snippetFor(`public/assets/${finalName}`)}</span></p>
          <p className="text-muted-foreground">Funciona en la vista previa, en «Publicar» y en «Publicar con servidor» después de pulsar «Publish Changes».</p>
        </div>
        {notImage && <p className="text-xs text-destructive">Ese archivo no es una imagen. Usa PNG, JPG, WebP, GIF, AVIF o SVG.</p>}
        {tooBig && <p className="text-xs text-destructive">La imagen pesa {formatSize(file.size)}. El máximo es 5 MB.</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel}>Cancelar</Button>
          <Button disabled={tooBig || notImage} onClick={() => onConfirm(finalName === file.name ? file : new File([file], finalName, { type: file.type }))}><Upload className="size-4" />Confirmar y subir</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** «Assets»: lo que hay en public/assets, con código para usarlo, enlace público y borrar. */
export function SpaceAssetsDialog({ open, onClose, assets, spaceId, canEdit, onUpload, onDelete, highlight }: {
  open: boolean;
  onClose: () => void;
  assets: SpaceAsset[];
  spaceId: string;
  canEdit: boolean;
  onUpload: () => void;
  onDelete: (path: string) => void;
  highlight?: string | null;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const origin = typeof window === "undefined" ? "https://depof.lovable.app" : window.location.origin;
  const copy = async (key: string, text: string) => { await copyText(text); setCopied(key); setTimeout(() => setCopied(null), 1600); };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="flex max-h-[88dvh] max-w-3xl flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Images className="size-5 text-primary depof-assets-icon" />Assets del espacio</DialogTitle>
          <DialogDescription>Imágenes, audios y vídeos de <span className="font-mono">public/assets/</span>. Se ven en la web publicada y en la web publicada con servidor.</DialogDescription>
        </DialogHeader>
        {canEdit && <div><UploadImageButton onClick={onUpload} /></div>}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {!assets.length ? (
            <div className="grid place-items-center gap-2 rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
              <Images className="size-8 opacity-60" />Todavía no hay assets. Sube una imagen para empezar.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {assets.map((asset, index) => {
                const isImage = IMAGE_EXT.test(asset.path) || asset.content.startsWith("data:image/");
                const publicUrl = `${origin}/api/public/preview/${spaceId}${webPath(asset.path)}`;
                return (
                  <div key={asset.path} style={{ animationDelay: `${Math.min(index, 12) * 30}ms` }} className={`depof-card-in flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card ${highlight === asset.path ? "ring-2 ring-primary" : ""}`}>
                    <div className="grid aspect-[4/3] place-items-center bg-muted/50">
                      {isImage ? <img src={asset.content} alt="" loading="lazy" className="h-full w-full object-cover" />
                        : AUDIO_EXT.test(asset.path) ? <FileAudio className="size-10 text-muted-foreground" /> : <FileVideo className="size-10 text-muted-foreground" />}
                    </div>
                    <div className="grid gap-1.5 p-2">
                      <p className="truncate font-mono text-xs" title={asset.path}>{fileName(asset.path)}</p>
                      <p className="text-[11px] text-muted-foreground">{formatSize(dataSize(asset.content))}{asset.pending && <span className="ml-1 rounded bg-amber-500/15 px-1 text-amber-600 dark:text-amber-400">falta Publish Changes</span>}</p>
                      <div className="flex flex-wrap gap-1">
                        <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => void copy(asset.path + ":code", snippetFor(asset.path))} title={snippetFor(asset.path)}>
                          {copied === asset.path + ":code" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}Código
                        </Button>
                        {!asset.pending && <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => void copy(asset.path + ":url", publicUrl)} title={publicUrl}>
                          {copied === asset.path + ":url" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}Enlace
                        </Button>}
                        {canEdit && <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-destructive" onClick={() => { if (confirm(`¿Borrar ${fileName(asset.path)}? Se aplicará al pulsar «Publish Changes».`)) onDelete(asset.path); }} aria-label={`Borrar ${fileName(asset.path)}`}>
                          <Trash2 className="size-3.5" />
                        </Button>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
