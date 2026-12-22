import { useCallback, useEffect, useState } from "react";
import { Check, LoaderCircle, LockOpen, X } from "lucide-react";
import { licensesApi, type LicenseRequest } from "@/lib/licenses";

// Aviso arriba para el dueño: «Alguien te envió un permiso de tu licencia».
export function LicenseRequestBanner() {
  const [name, setName] = useState<string | null>(null);
  const [requests, setRequests] = useState<LicenseRequest[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    // El nombre se lee cada vez: así el aviso funciona aunque el usuario entre o salga sin recargar.
    const current = localStorage.getItem("depof-name");
    setName(current);
    if (!current) { setRequests([]); return; }
    try { setRequests((await licensesApi<{ requests: LicenseRequest[] }>("incoming", { user_name: current })).requests); }
    catch { /* Se vuelve a intentar en la próxima comprobación. */ }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 12_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", onFocus); };
  }, [load]);

  const current = requests[0];
  if (!name || !current) return null;

  const decide = async (accept: boolean) => {
    setBusy(accept ? "accept" : "reject"); setError("");
    try {
      await licensesApi("decide", { user_name: name, request_id: current.id, accept });
      setRequests((list) => list.filter((item) => item.id !== current.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo responder.");
    } finally { setBusy(null); }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex justify-center px-3">
      <div key={current.id} role="alert" className="depof-license-alert pointer-events-auto w-full max-w-lg rounded-2xl border border-primary/30 bg-card p-4 text-card-foreground shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="depof-license-alert__icon flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"><LockOpen className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Alguien te envió un permiso de tu licencia</p>
            <p className="mt-0.5 break-words text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{current.requester_name}</span> quiere ver tu licencia <span className="font-medium text-foreground">{current.license_name}</span>
            </p>
            {requests.length > 1 && <p className="mt-1 text-xs text-muted-foreground">+{requests.length - 1} permiso(s) más esperando</p>}
            {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" disabled={!!busy} onClick={() => void decide(false)} className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-60">
            {busy === "reject" ? <LoaderCircle className="size-4 animate-spin" /> : <X className="size-4" />}Rechazar
          </button>
          <button type="button" disabled={!!busy} onClick={() => void decide(true)} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            {busy === "accept" ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}Aceptar
          </button>
        </div>
      </div>
    </div>
  );
}
