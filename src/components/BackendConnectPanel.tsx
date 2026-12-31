import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Database, Loader2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { backendStatus, setBackendConnection } from "@/lib/backend.functions";

// «Conectar Backend de Depof» (opcional) en Publicar con servidor → GitHub + Vercel.
// Al activarlo, Depof crea la clave del espacio y la pasa a Vercel como DEPOF_BACKEND_KEY (no se muestra nunca).
export function BackendConnectPanel({ spaceId, userName, onChange }: { spaceId: string; userName: string; onChange?: () => void }) {
  const status = useServerFn(backendStatus);
  const setConnection = useServerFn(setBackendConnection);
  const [connected, setConnected] = useState(false);
  const [owner, setOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const r = await status({ data: { spaceId, userName } });
    setConnected(r.connected); setOwner(r.owner); setLoading(false);
    setError(r.error ?? "");
  }, [status, spaceId, userName]);
  useEffect(() => { void refresh(); }, [refresh]);

  const toggle = async (next: boolean) => {
    if (!next && !window.confirm("¿Quitar el Backend de Depof? Se borra la clave y las webs ya publicadas dejarán de poder usarlo.")) return;
    setBusy(true); setError("");
    const r = await setConnection({ data: { spaceId, userName, connect: next } });
    setBusy(false);
    if (r.error) { setError(r.error); return; }
    setConnected(r.connected); onChange?.();
  };

  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="flex items-center gap-2">
        <Database className="size-4 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Backend de Depof <span className="ml-1 rounded-full border px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">Opcional</span></p>
          <p className="text-xs text-muted-foreground">{connected ? "Conectado: tu servidor puede usar la base de datos, depof.auth y clave-valor del espacio." : "Desconectado: tu web se publica igual, sin backend."}</p>
        </div>
        {loading || busy ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : (
          <Switch checked={connected} disabled={!owner} onCheckedChange={(v) => void toggle(v)} aria-label="Conectar Backend de Depof" />
        )}
      </div>
      {connected && (
        <div className="space-y-1 rounded-md bg-muted/50 p-2 text-[11px] text-muted-foreground">
          <p>Al publicar se añaden <code>depof-backend.mjs</code> y, en Next.js, el proxy <code>/api/depof</code>.</p>
          <pre className="overflow-x-auto rounded bg-background p-2 font-mono text-[11px] text-foreground">{`// api/productos.ts (servidor)
import depof from "../depof-backend.mjs";
export async function GET() {
  return Response.json(await depof.db.list("productos"));
}`}</pre>
          <p>Desde el navegador: <code>{`fetch("/api/depof", { method: "POST", body: JSON.stringify({ action: "db.list", table: "productos" }) })`}</code> (solo tablas públicas o de lectura y depof.auth).</p>
        </div>
      )}
      {!owner && !loading && !error && <p className="text-xs text-muted-foreground">Solo el dueño del espacio puede conectarlo.</p>}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
