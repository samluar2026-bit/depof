import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { KeyRound, Loader2, Plus, Trash2, Copy, Check } from "lucide-react";
import { deleteEnvVar, listEnvVars, saveEnvVar } from "@/lib/env.functions";
import { envNameError, type EnvVarInfo } from "@/lib/depofEnv";

// Variables del servidor de "Publicar con servidor": nombre + valor guardados en Depof.
// La lista solo enseña el nombre y el ID de Depof; el valor nunca vuelve al navegador.
export function ServerEnvPanel({ spaceId, userName }: { spaceId: string; userName: string }) {
  const list = useServerFn(listEnvVars);
  const save = useServerFn(saveEnvVar);
  const remove = useServerFn(deleteEnvVar);
  const [vars, setVars] = useState<EnvVarInfo[]>([]);
  const [owner, setOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  const refresh = useCallback(async () => {
    const r = await list({ data: { spaceId, userName } });
    setVars(r.vars); setOwner(r.owner); setLoading(false);
    if (r.error) setError(r.error);
  }, [list, spaceId, userName]);
  useEffect(() => { void refresh(); }, [refresh]);

  const cleanName = name.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_");
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    const bad = envNameError(cleanName); if (bad) { setError(bad); return; }
    if (!value) { setError("Escribe el valor."); return; }
    setBusy(true);
    const r = await save({ data: { spaceId, userName, name: cleanName, value } });
    setBusy(false);
    if (r.error) { setError(r.error); return; }
    setName(""); setValue(""); void refresh();
  };
  const del = async (id: string) => {
    setBusy(true); const r = await remove({ data: { spaceId, userName, id } }); setBusy(false);
    if (r.error) setError(r.error); else void refresh();
  };
  const copy = async (id: string) => { await navigator.clipboard.writeText(id); setCopied(id); setTimeout(() => setCopied(""), 1500); };

  return (
    <div className="space-y-2 rounded-md border p-3">
      <p className="flex items-center gap-2 text-sm font-medium"><KeyRound className="size-4" />Variables del servidor</p>
      <p className="text-xs text-muted-foreground">Guarda aquí tus claves (por ejemplo <code>DEPOF_GATEWAY_KEY</code>). Depof las pasa a Vercel al publicar; no hace falta entrar a Vercel. Úsalas en tu servidor con <code>process.env.NOMBRE</code>.</p>
      {owner && (
        <form onSubmit={(e) => void submit(e)} className="space-y-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="NOMBRE" maxLength={64} aria-label="Nombre de la variable" className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" />
          <input value={value} onChange={(e) => setValue(e.target.value)} type="password" autoComplete="off" placeholder="Valor (no se volverá a mostrar)" maxLength={8000} aria-label="Valor de la variable" className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" />
          <Button type="submit" size="sm" className="w-full" disabled={busy || !name || !value}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}Guardar variable</Button>
        </form>
      )}
      {!owner && !loading && !error && <p className="text-xs text-muted-foreground">Eres colaborador: puedes ver las variables, pero solo el dueño del espacio puede crearlas o borrarlas.</p>}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      {loading ? <p className="text-xs text-muted-foreground">Cargando…</p> : vars.length === 0 ? (
        <p className="text-xs text-muted-foreground">Todavía no hay variables.</p>
      ) : (
        <ul className="divide-y rounded-md border text-xs">
          {vars.map((v) => (
            <li key={v.id} className="flex items-center gap-2 p-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono font-semibold">{v.name}</p>
                <p className="truncate font-mono text-muted-foreground">{v.id}</p>
              </div>
              <Button type="button" size="icon" variant="ghost" aria-label="Copiar ID" onClick={() => void copy(v.id)}>{copied === v.id ? <Check className="size-4" /> : <Copy className="size-4" />}</Button>
              {owner && <Button type="button" size="icon" variant="ghost" aria-label={`Borrar ${v.name}`} disabled={busy} onClick={() => void del(v.id)}><Trash2 className="size-4" /></Button>}
            </li>
          ))}
        </ul>
      )}
      {vars.length > 0 && <p className="text-[11px] text-muted-foreground">Si cambias una variable, vuelve a publicar para que Vercel use el valor nuevo.</p>}
    </div>
  );
}
