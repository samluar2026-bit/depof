import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ExternalLink, Loader2, Radar, X } from "lucide-react";

type IndexRequest = { id: string; url: string; requested_by: string; status: "pendiente" | "enviada" | "indexada" | "rechazada"; note?: string; created_at: string; updated_at: string };
type IndexState = { published: boolean; url: string | null; request: IndexRequest | null; already?: boolean };

const STATUS_TEXT: Record<IndexRequest["status"], string> = {
  pendiente: "Pendiente: ya está en la fila para pedírsela a Google.",
  enviada: "Enviada a Google: ahora falta que Google la revise.",
  indexada: "¡Lista! Google ya tiene tu web indexada.",
  rechazada: "Google no la aceptó esta vez.",
};

async function call(action: "status" | "request", spaceId: string, userName: string): Promise<IndexState> {
  const res = await fetch("/api/public/indexea", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, space_id: spaceId, user_name: userName }) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || "No se pudo conectar con Indexea.");
  return body as IndexState;
}

export function IndexDialog({ spaceId, userName, onClose }: { spaceId: string; userName: string; onClose: () => void }) {
  const [state, setState] = useState<IndexState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [justSent, setJustSent] = useState(false);

  const load = () => { setError(null); void call("status", spaceId, userName).then(setState).catch((e) => setError(e instanceof Error ? e.message : "No se pudo cargar.")); };
  useEffect(load, [spaceId, userName]);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose]);

  const request = async () => {
    setBusy(true); setError(null);
    try { setState(await call("request", spaceId, userName)); setJustSent(true); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo enviar la solicitud."); }
    finally { setBusy(false); }
  };

  const req = state?.request ?? null;
  const open = req && (req.status === "pendiente" || req.status === "enviada") && req.url === state?.url;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3" role="dialog" aria-modal="true" aria-label="Indexea">
      <div className="relative flex w-full max-w-md flex-col rounded-lg border bg-background shadow-lg">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <Radar className="size-5 text-primary" />
          <h2 className="font-semibold">Indexea</h2>
          <button type="button" onClick={onClose} className="ml-auto rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
        </div>
        <div className="space-y-4 p-4">
          {state === null && !error ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Cargando…</p> : null}
          {state && !state.published && <p className="text-sm text-muted-foreground">Primero publica tu web con el botón <strong>Publicar</strong> y luego vuelve aquí para indexarla.</p>}
          {state?.url && (
            <a href={state.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 truncate text-sm text-primary underline-offset-2 hover:underline"><ExternalLink className="size-4 shrink-0" /><span className="truncate">{state.url}</span></a>
          )}
          {req && (
            <div className="rounded-md border bg-muted/40 p-3 text-sm">
              <p className="font-medium">{justSent && state?.already ? "Ya habías pedido la indexación." : justSent ? "¡Solicitud enviada!" : "Última solicitud"}</p>
              <p className="mt-1">{STATUS_TEXT[req.status]}</p>
              {req.note && <p className="mt-1 text-muted-foreground">{req.note}</p>}
              <p className="mt-1 text-xs text-muted-foreground">Pedida por {req.requested_by} · {new Date(req.created_at).toLocaleString()}</p>
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error} <button className="underline" onClick={load}>Reintentar</button></p>}
          <Button className="w-full" disabled={busy || !state?.published || !!open} onClick={() => void request()}>
            {busy ? <><Loader2 className="animate-spin" /> Enviando…</> : <><Radar /> {open ? "Indexación solicitada" : "Indexea"}</>}
          </Button>
          <p className="text-xs text-muted-foreground">Ten en cuenta que lo gestiona Lovable y puede tardar mucho tiempo dependiendo de cómo llegue.</p>
        </div>
      </div>
    </div>
  );
}
