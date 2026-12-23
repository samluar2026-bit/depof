import { useEffect, useState } from "react";
import { Copy, Check, Network, LoaderCircle, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type GatewayStatus = {
  name?: string;
  models?: { id: string; name: string; configured: boolean }[];
};

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const GATEWAY_URL = \`\${(SUPABASE_URL || "https://yesbhfkbzawkjirgrtzx.supabase.co").replace(/\\/+$/, "")}/functions/v1/depof-gateway\`;

export function DepofGatewayDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [status, setStatus] = useState<GatewayStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError("");
    void supabase.functions.invoke("depof-gateway", { method: "GET" })
      .then(({ data, error: invokeError }) => {
        if (!active) return;
        if (invokeError) throw invokeError;
        setStatus(data as GatewayStatus);
      })
      .catch(() => {
        if (active) setError("No se pudo consultar el estado. El endpoint debe estar desplegado en Supabase.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [open]);

  const copyEndpoint = async () => {
    try {
      await navigator.clipboard.writeText(GATEWAY_URL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("No se pudo copiar automáticamente. Selecciona y copia la dirección.");
    }
  };

  const groqConfigured = status?.models?.some((model) => model.id === "groq" && model.configured) ?? false;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="fixed inset-0 left-0 top-0 z-50 h-[100dvh] w-full max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-none border-0 bg-[#080d18] p-0 text-white sm:rounded-none">
        <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col px-5 py-6 sm:px-10 sm:py-9">
          <DialogHeader className="pr-10 text-left">
            <div className="mb-4 flex size-12 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300">
              <Network className="size-6" />
            </div>
            <DialogTitle className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Depof Gateway</DialogTitle>
            <DialogDescription className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Conecta con los modelos configurados en los secretos de Supabase. No necesita un Space ID.
            </DialogDescription>
          </DialogHeader>

          <section className="mt-10">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-white">Modelos ya configurados</h2>
              <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-400">Gateway API</span>
            </div>
            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/70 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-2">
                    <img src="https://groq.com/favicon.ico" alt="Groq" className="size-10 object-contain" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xl font-semibold text-white">Groq</h3>
                    <p className="mt-1 text-sm text-slate-400">Secreto del servidor: GROQ_API_KEY</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  {loading ? (
                    <>
                      <LoaderCircle className="size-4 animate-spin text-slate-400" />
                      <span className="text-slate-400">Comprobando…</span>
                    </>
                  ) : groqConfigured ? (
                    <>
                      <span className="size-2 rounded-full bg-emerald-400" />
                      <span className="text-emerald-300">Disponible</span>
                    </>
                  ) : status ? (
                    <>
                      <span className="size-2 rounded-full bg-amber-400" />
                      <span className="text-amber-300">No configurado</span>
                    </>
                  ) : (
                    <span className="text-slate-500">Estado desconocido</span>
                  )}
                </div>
              </div>
              <p className="mt-5 text-sm leading-6 text-slate-400">
                La clave se lee directamente desde los secretos de Supabase. Nunca se devuelve ni se muestra en el navegador.
              </p>
            </div>
          </section>

          <section className="mt-8">
            <h2 className="text-lg font-semibold text-white">Endpoint del Gateway</h2>
            <p className="mt-1 text-sm text-slate-400">Compatible con Chat Completions de OpenAI.</p>
            <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-700 bg-slate-950 p-4 sm:flex-row sm:items-center">
              <code className="min-w-0 flex-1 break-all text-sm leading-6 text-emerald-200">{GATEWAY_URL}</code>
              <button onClick={() => void copyEndpoint()} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300">
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied ? "Copiado" : "Copiar"}
              </button>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              POST · /functions/v1/depof-gateway · Proveedor: Groq
            </p>
          </section>

          {error && (
            <div role="alert" className="mt-6 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              {error}
            </div>
          )}

          <div className="mt-auto pt-12 text-xs text-slate-500">
            Depof Gateway · Las credenciales permanecen en Supabase.
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
