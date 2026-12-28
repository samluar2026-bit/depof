import { useState } from "react";
import { Check, Copy, ExternalLink, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Enlace propio para compartir un espacio: https://<dominio>/s/<id del espacio>. Abre la web guardada. */
export function shareLinkFor(spaceId: string) {
  const origin = typeof window === "undefined" ? "https://depof.lovable.app" : window.location.origin;
  return `${origin}/s/${spaceId}`;
}

export function ShareButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" className="group shrink-0" onClick={onClick} title="Compartir este espacio con un enlace" aria-label="Compartir">
      <Share2 className="size-4 text-primary depof-share-icon" /><span className="hidden sm:inline">Compartir</span>
    </Button>
  );
}

export function ShareSpaceDialog({ open, onClose, spaceId, spaceName, isPrivate }: { open: boolean; onClose: () => void; spaceId: string; spaceName: string; isPrivate: boolean }) {
  const [copied, setCopied] = useState(false);
  const link = shareLinkFor(spaceId);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); }
    catch {
      const area = document.createElement("textarea"); area.value = link; document.body.appendChild(area); area.select();
      document.execCommand("copy"); area.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 1800);
  };
  const nativeShare = async () => {
    try { await navigator.share({ title: spaceName, text: `Mira mi web «${spaceName}» hecha en Depof`, url: link }); } catch { /* cancelado */ }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Share2 className="size-5 text-primary depof-share-icon" />Compartir espacio</DialogTitle>
          <DialogDescription>Tu enlace propio. Quien lo abra verá la versión guardada de <b>{spaceName}</b>.</DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">Depof · {spaceId}</p>
          <div className="flex items-center gap-2">
            <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-md border bg-background px-2 py-2 font-mono text-xs" aria-label="Enlace para compartir" />
            <Button size="sm" onClick={() => void copy()} className={copied ? "bg-green-600 text-white hover:bg-green-700" : ""} aria-label="Copiar enlace">
              {copied ? <Check className="size-4 depof-card-in" /> : <Copy className="size-4" />}{copied ? "¡Copiado!" : "Copiar"}
            </Button>
          </div>
        </div>
        {isPrivate && <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-400">Este espacio es privado: puede que otras personas no puedan ver la web hasta que lo hagas público.</p>}
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm"><a href={link} target="_blank" rel="noopener"><ExternalLink className="size-4" />Abrir enlace</a></Button>
          {typeof navigator !== "undefined" && "share" in navigator && <Button variant="outline" size="sm" onClick={() => void nativeShare()}><Share2 className="size-4" />Enviar…</Button>}
          <Button asChild variant="outline" size="sm"><a href={`https://wa.me/?text=${encodeURIComponent(`Mira mi web «${spaceName}»: ${link}`)}`} target="_blank" rel="noopener">WhatsApp</a></Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
