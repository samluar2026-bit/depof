import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Check, Eye, Globe, Loader2, Lock, ShieldCheck, ShieldAlert } from "lucide-react";
import { setTableAccess, type DbAccess, type DbTable } from "@/lib/depofDb";

const MODES: { value: DbAccess; label: string; icon: typeof Globe; description: string }[] = [
  { value: "publica", label: "Pública", icon: Globe, description: "Tu web puede leer y escribir (depof.db.list/add/update/remove)." },
  { value: "lectura", label: "Solo lectura", icon: Eye, description: "Tu web puede leer, pero no cambiar nada. Solo tú y tus colaboradores editan desde aquí." },
  { value: "privada", label: "Privada", icon: Lock, description: "Tu web no puede leer ni escribir. Solo tú y tus colaboradores la ven desde aquí." },
];

/** RLS automático: el dueño elige el acceso de cada tabla y se aplica en la base al momento. */
export function DatabaseRlsPanel({ tables, isOwner, onApplied }: { tables: DbTable[]; isOwner: boolean; onApplied: () => void }) {
  const [choice, setChoice] = useState<Record<string, DbAccess>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { setChoice(Object.fromEntries(tables.map((t) => [t.id, t.access ?? "publica"]))); }, [tables]);

  const apply = async (t: DbTable) => {
    const access = choice[t.id] ?? "publica";
    setBusy(t.id); setErr(""); setDone(null);
    try { await setTableAccess(t.id, access); setDone(t.id); onApplied(); }
    catch (e) { setErr(`${t.name}: ${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(null); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
        <div><b>RLS automático</b><p className="mt-1 text-muted-foreground">Elige quién puede usar cada tabla y toca <b>Aplicar</b>: la base de datos lo hace cumplir al momento. No tienes que copiar ni ejecutar SQL.</p></div>
      </div>
      {!isOwner && <p className="flex items-center gap-2 rounded-md bg-muted p-3 text-sm text-muted-foreground"><ShieldAlert className="size-4" />Solo el dueño del espacio puede cambiar el RLS.</p>}
      {tables.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay tablas. Crea una primero.</p>}
      {tables.map((t) => {
        const current = t.access ?? "publica";
        const picked = choice[t.id] ?? current;
        return (
          <section key={t.id} className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center justify-between gap-2">
              <code className="truncate text-sm font-semibold">{t.name}</code>
              <span className="text-xs text-muted-foreground">Ahora: {MODES.find((m) => m.value === current)?.label}</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={`Acceso de ${t.name}`}>
              {MODES.map((m) => (
                <button key={m.value} type="button" role="radio" aria-checked={picked === m.value} disabled={!isOwner || !!busy}
                  onClick={() => setChoice((c) => ({ ...c, [t.id]: m.value }))}
                  className={`rounded-md border p-2 text-left text-sm transition-colors disabled:opacity-60 ${picked === m.value ? "border-primary bg-primary/10" : "hover:bg-muted"}`}>
                  <span className="flex items-center gap-1.5 font-medium"><m.icon className="size-4" />{m.label}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{m.description}</span>
                </button>
              ))}
            </div>
            {isOwner && (
              <Button size="sm" className="w-full" onClick={() => void apply(t)} disabled={!!busy || picked === current}>
                {busy === t.id ? <><Loader2 className="animate-spin" />Aplicando…</> : done === t.id && picked === current ? <><Check />Aplicado</> : "Aplicar"}
              </Button>
            )}
          </section>
        );
      })}
      {err && <p className="text-sm text-destructive">{err}</p>}
      <p className="text-xs text-muted-foreground">El editor de Depof comprueba dueño y colaboradores por su nombre de Depof, igual que el resto de la app.</p>
    </div>
  );
}
