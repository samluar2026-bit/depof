import { useEffect, useState } from "react";
import { Check, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { checkBackendKey, checkBackendUrl, checkPublicKey, getSpaceBackend, normalizeBackendUrl, readBackendRows, removeSpaceBackend, saveSpaceBackend, type SpaceBackend } from "@/lib/spaceBackend";

/** Icono de Supabase (rayo), dibujado aquí para no depender de otra librería. */
export function SupabaseIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 109 113" className={className} aria-hidden="true">
      <path d="M63.7 110.3c-2.9 3.6-8.7 1.6-8.8-3l-1-67.5h45.5c8.2 0 12.8 9.5 7.7 15.9z" fill="#249361" />
      <path d="M45.3 2.1c2.9-3.6 8.7-1.6 8.8 3l.4 67.5H9.6c-8.2 0-12.8-9.5-7.7-15.9z" fill="#3ECF8E" />
    </svg>
  );
}

export function OwnBackendPanel({ spaceId, canEdit, onSaved }: { spaceId: string; canEdit: boolean; onSaved: (host: string | null) => void }) {
  const [current, setCurrent] = useState<SpaceBackend | null | undefined>(undefined);
  const [value, setValue] = useState("");
  const [anon, setAnon] = useState("");
  const [state, setState] = useState<"idle" | "checking" | "done">("idle");
  const [error, setError] = useState("");

  useEffect(() => { void getSpaceBackend(spaceId).then((b) => { setCurrent(b); if (b) { setValue(b.url); setAnon(b.anon_key ?? ""); } }); }, [spaceId]);

  const check = async () => {
    setError("");
    const normalized = normalizeBackendUrl(value);
    if (!normalized) { setError("Pon el enlace de tu proyecto Supabase, por ejemplo https://abcdefgh.supabase.co"); return; }
    const pub = checkPublicKey(anon);
    if (pub.error) { setError(pub.error); return; }
    setState("checking");
    try {
      await checkBackendUrl(normalized.url);
      if (pub.key) await checkBackendKey(normalized.url, pub.key);
      const saved = await saveSpaceBackend(spaceId, { ...normalized, anonKey: pub.key });
      setCurrent(saved); setValue(saved.url); setAnon(saved.anon_key ?? ""); setState("done"); onSaved(saved.host);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo comprobar."); setState("idle"); }
  };

  const remove = async () => {
    if (!confirm("¿Quitar tu backend y volver al de Depof?")) return;
    setError("");
    try { await removeSpaceBackend(spaceId); setCurrent(null); setValue(""); setAnon(""); setState("idle"); onSaved(null); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo quitar."); }
  };

  if (current === undefined) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Cargando…</p>;
  const filled = value.trim().length > 0;
  return (
    <div className="mx-auto max-w-lg space-y-4 py-2 text-sm">
      <div className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-emerald-500/10"><SupabaseIcon className="size-7" /></span>
        <p className="text-muted-foreground">Pega el enlace de tu proyecto Supabase. Lo encuentras en Supabase → <b>Project Settings → API → Project URL</b>.</p>
      </div>
      <label className="block font-medium">Enlace de tu Supabase
        <input value={value} onChange={(e) => { setValue(e.target.value); if (state === "done") setState("idle"); }} disabled={!canEdit || state === "checking"}
          placeholder="https://abcdefgh.supabase.co" autoComplete="off" spellCheck={false} inputMode="url"
          className="mt-1 h-10 w-full rounded-md border bg-background px-3 font-mono text-sm outline-none focus:ring-2 focus:ring-primary disabled:opacity-70" />
      </label>
      <label className="block font-medium">Anon key <span className="font-normal text-muted-foreground">(opcional, para que tu web use tu Supabase)</span>
        <input value={anon} onChange={(e) => { setAnon(e.target.value); if (state === "done") setState("idle"); }} disabled={!canEdit || state === "checking"}
          placeholder="eyJhbGciOi… o sb_publishable_…" autoComplete="off" spellCheck={false}
          className="mt-1 h-10 w-full rounded-md border bg-background px-3 font-mono text-sm outline-none focus:ring-2 focus:ring-primary disabled:opacity-70" />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">Supabase → Project Settings → API Keys → <b>anon public</b> o <b>publishable</b>. Es pública: la verán quienes abran tu web, así que protege tus tablas con RLS. Nunca pongas la service_role ni la secret.</span>
      </label>
      <Button className="w-full" onClick={() => void check()} disabled={!canEdit || !filled || state === "checking"}>
        {state === "checking" ? <Loader2 className="animate-spin" /> : state === "done" ? <Check /> : <SupabaseIcon className="size-4" />}
        {state === "checking" ? "Comprobando…" : state === "done" ? "Comprobado" : "Comprobar"}
      </Button>
      {state === "done" && <p role="status" className="rounded-md bg-emerald-500/10 p-2 text-emerald-700 dark:text-emerald-400">Listo. Tu backend quedó guardado en este espacio. Ya puedes salir con la X de arriba a la derecha.</p>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {current && state !== "checking" && (
        <div className="flex items-center gap-2 rounded-md border p-2">
          <span className="min-w-0 flex-1 truncate font-mono text-xs">Ahora: {current.host}</span>
          {canEdit && <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => void remove()}><Trash2 />Quitar</Button>}
        </div>
      )}
      {current?.anon_key && state !== "checking" && <BackendExplorer backend={current} />}
      {!canEdit && <p className="text-xs text-muted-foreground">Solo el dueño o un colaborador aprobado puede cambiarlo.</p>}
    </div>
  );
}

const USAGE = `const { data, error } = await depof.backend.from("productos").select("*");
await depof.backend.from("productos").insert({ nombre: "Polo" });
await depof.backend.from("productos").update({ precio: 30 }).eq("id", 1);
await depof.backend.from("productos").delete().eq("id", 1);
// ¿Prefieres supabase-js? const { url, anonKey } = await depof.backend.config();`;

/** Lee filas de una tabla de tu Supabase y enseña cómo usarla desde la web del espacio. */
function BackendExplorer({ backend }: { backend: SpaceBackend }) {
  const [table, setTable] = useState("");
  const [rows, setRows] = useState<Record<string, unknown>[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = async () => {
    setError(""); setBusy(true);
    try { setRows(await readBackendRows(backend, table.trim())); } catch (e) { setRows(null); setError(e instanceof Error ? e.message : "No se pudo leer."); }
    finally { setBusy(false); }
  };
  const cols = rows ? [...new Set(rows.flatMap((r) => Object.keys(r)))].slice(0, 12) : [];
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <b className="block">Tus tablas de Supabase</b>
      <div className="flex gap-2">
        <input value={table} onChange={(e) => setTable(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && table.trim()) void load(); }} placeholder="nombre de la tabla" spellCheck={false}
          className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 font-mono text-sm outline-none focus:ring-2 focus:ring-primary" />
        <Button size="sm" variant="secondary" onClick={() => void load()} disabled={!table.trim() || busy}>{busy ? <Loader2 className="animate-spin" /> : null}Ver filas</Button>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      {rows && (rows.length === 0
        ? <p className="text-xs text-muted-foreground">Sin filas visibles. Si tu tabla sí tiene datos, revisa sus políticas RLS para el rol anon.</p>
        : <div className="max-h-56 overflow-auto rounded border"><table className="w-full text-xs"><thead className="sticky top-0 bg-muted"><tr>{cols.map((c) => <th key={c} className="px-2 py-1 text-left font-medium">{c}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="border-t">{cols.map((c) => <td key={c} className="max-w-40 truncate px-2 py-1 font-mono">{typeof r[c] === "object" ? JSON.stringify(r[c]) : String(r[c] ?? "")}</td>)}</tr>)}</tbody></table></div>)}
      <p className="text-xs text-muted-foreground">En la web de este espacio ya puedes usar:</p>
      <pre className="overflow-x-auto rounded bg-muted p-2 text-[11px] leading-relaxed">{USAGE}</pre>
    </div>
  );
}
