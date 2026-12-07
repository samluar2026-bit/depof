import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Globe, Loader2, Copy, Check, X } from "lucide-react";

export function PublishDialog({ spaceId, onClose }: { spaceId: string; onClose: () => void }) {
  const [domain, setDomain] = useState("");
  const [step, setStep] = useState<"form" | "loading" | "done">("form");
  const [seconds, setSeconds] = useState(10);
  const [copied, setCopied] = useState(false);
  const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[^a-z0-9.-]/g, "");
  const link = `${typeof window !== "undefined" ? window.location.origin : ""}/space/${spaceId}?dominio=${encodeURIComponent(clean)}`;

  useEffect(() => {
    if (step !== "loading") return;
    if (seconds <= 0) { setStep("done"); return; }
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [step, seconds]);

  const copy = async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-label="Publicar">
      <div className="relative w-full max-w-sm rounded-lg border bg-background p-5 shadow-lg">
        {step !== "loading" && <button onClick={onClose} className="absolute right-3 top-3 text-muted-foreground" aria-label="Cerrar"><X className="size-4" /></button>}
        {step === "form" && (
          <form onSubmit={(e) => { e.preventDefault(); if (clean) { setSeconds(10); setStep("loading"); } }} className="space-y-3">
            <h2 className="flex items-center gap-2 font-mono text-lg font-bold"><Globe className="size-5 text-primary" /> Publicar</h2>
            <label className="block text-sm">Dominio personalizado
              <input autoFocus value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="mi-web.com" className="mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" />
            </label>
            <Button type="submit" className="w-full" disabled={!clean}>Publicar</Button>
          </form>
        )}
        {step === "loading" && (
          <div className="flex flex-col items-center gap-3 py-6">
            <Loader2 className="size-14 animate-spin text-primary" />
            <p className="text-sm">Publicando <b className="font-mono">{clean}</b>…</p>
            <p className="font-mono text-2xl font-bold">{seconds}s</p>
          </div>
        )}
        {step === "done" && (
          <div className="space-y-3">
            <h2 className="font-mono text-lg font-bold">✅ ¡Publicado!</h2>
            <p className="text-sm text-muted-foreground">Tu web <b className="font-mono">{clean}</b> ya está lista. Copia el enlace:</p>
            <div className="break-all rounded-md border bg-muted p-2 font-mono text-xs">{link}</div>
            <Button onClick={copy} className="w-full">{copied ? <><Check /> ¡Copiado!</> : <><Copy /> Copiar enlace</>}</Button>
          </div>
        )}
      </div>
    </div>
  );
}
