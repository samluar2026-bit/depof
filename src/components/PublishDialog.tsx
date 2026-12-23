import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Globe, Loader2, Copy, Check, X, Zap } from "lucide-react";
import { useUserName } from "@/lib/user";
import { cachedPlan } from "@/lib/depofPlan";

export function PublishDialog({ spaceId, currentDomain, initialDomain, autoPublish = false, onPublished, onClose }: { spaceId: string; currentDomain: string; initialDomain?: string; autoPublish?: boolean; onPublished: (d: string) => void; onClose: () => void }) {
  const [domain, setDomain] = useState(initialDomain ?? currentDomain);
  const autoPublishStarted = useRef(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState<"form" | "loading" | "done">("form");
  const { name } = useUserName();
  const isPro = cachedPlan(name) === "pro";
  const publishSeconds = isPro ? 2 : 10;
  const [seconds, setSeconds] = useState(10);
  const [copied, setCopied] = useState(false);
  const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\.[a-z]+$/, "").replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  const link = `${typeof window !== "undefined" ? window.location.origin : ""}/p/${clean}`;
  const publish = async () => {
    setError("");
    const { error: err } = await supabase.from("spaces").update({ domain: clean }).eq("id", spaceId);
    if (err) { setError(err.code === "23505" ? "Ese dominio ya lo usa otro espacio. Prueba otro." : "No se pudo publicar. Intenta de nuevo."); return; }
    onPublished(clean); setSeconds(publishSeconds); setStep("loading");
  };

  useEffect(() => {
    if (!autoPublish || autoPublishStarted.current) return;
    autoPublishStarted.current = true;
    void publish();
  }, [autoPublish]);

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
          <form onSubmit={(e) => { e.preventDefault(); if (clean) void publish(); }} className="space-y-3">
            <h2 className="flex items-center gap-2 font-mono text-lg font-bold"><Globe className="size-5 text-primary" /> Publicar</h2>
            <label className="block text-sm">Dominio personalizado
              <input autoFocus value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="mi-web.com" className="mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" />
            </label>
            {clean && <p className="break-all font-mono text-xs text-muted-foreground">Tu web: /p/{clean}</p>}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={!clean}>Publicar</Button>
          </form>
        )}
        {step === "loading" && (
          <div className="flex flex-col items-center gap-3 py-6">
            <Loader2 className="size-14 animate-spin text-primary" />
            <p className="text-sm">Publicando <b className="font-mono">{clean}</b>…</p>
            <p className="font-mono text-2xl font-bold">{seconds}s</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">{isPro ? <><Zap className="size-3 text-primary" /> Publicación rápida del Plan Pro</> : "Plan Free · con el Plan Pro publicas en 2 s"}</p>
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
