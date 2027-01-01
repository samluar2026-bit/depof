import { useEffect, useState } from "react";
import { Check, Loader2, Save, Trash2, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDepofPlan } from "@/lib/depofPlan";
import { checkBackendKey, checkBackendUrl, checkPublicKey, deleteSavedSpaceBackend, getSpaceBackend, listSavedSpaceBackends, normalizeBackendUrl, readBackendRows, removeSpaceBackend, saveSavedSpaceBackend, saveSpaceBackend, type SavedSpaceBackend, type SpaceBackend } from "@/lib/spaceBackend";

/** Icono de Supabase (rayo), dibujado aquí para no depender de otra librería. */
export function SupabaseIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 109 113" className={className} aria-hidden="true">
      <path d="M63.7 110.3c-2.9 3.6-8.7 1.6-8.8-3l-1-67.5h45.5c8.2 0 12.8 9.5 7.7 15.9z" fill="#249361" />
      <path d="M45.3 2.1c2.9-3.6 8.7-1.6 8.8 3l.4 67.5H9.6c-8.2 0-12.8-9.5-7.7-15.9z" fill="#3ECF8E" />
    </svg>
  );
}

export function OwnBackendPanel({ spaceId, userName, canEdit, onSaved }: { spaceId: string; userName: string; canEdit: boolean; onSaved: (host: string | null) => void }) {
  const plan = useDepofPlan(userName);
  const maxSavedBackends = plan.isPro ? 20 : 10;
  const [current, setCurrent] = useState<SpaceBackend | null | undefined>(undefined);
  const [value, setValue] = useState("");
  const [anon, setAnon] = useState("");
  const [state, setState] = useState<"idle" | "checking" | "done">("idle");
  const [error, setError] = useState("");
  const [savedBackends, setSavedBackends] = useState<SavedSpaceBackend[]>([]);
  const [savingSaved, setSavingSaved] = useState(false);
  const [activating, setActivating] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all([getSpaceBackend(spaceId), listSavedSpaceBackends(spaceId)])
      .then(([active, saved]) => {
        if (!alive) return;
        setCurrent(active);
        if (active) { setValue(active.url); setAnon(active.anon_key ?? ""); }
        setSavedBackends(saved);
      })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : "No se pudieron cargar los backends guardados."); });
    return () => { alive = false; };
  }, [spaceId]);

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

  const saveSnapshot = async () => {
    setError("");
    const normalized = normalizeBackendUrl(value);
    if (!normalized) { setError("Pon el enlace de tu proyecto Supabase."); return; }
    const pub = checkPublicKey(anon);
    if (pub.error) { setError(pub.error); return; }
    setSavingSaved(true);
    try {
      await checkBackendUrl(normalized.url);
      if (pub.key) await checkBackendKey(normalized.url, pub.key);
      const saved = await saveSavedSpaceBackend(spaceId, { ...normalized, anonKey: pub.key }, userName);
      setSavedBackends((items) => [saved, ...items.filter((item) => item.id !== saved.id)]);
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar el backend."); }
    finally { setSavingSaved(false); }
  };

  const activateSaved = async (saved: SavedSpaceBackend) => {
    setError("");
    setActivating(saved.id);
    try {
      await checkBackendUrl(saved.url);
      if (saved.anon_key) await checkBackendKey(saved.url, saved.anon_key);
      const active = await saveSpaceBackend(spaceId, { url: saved.url, host: saved.host, anonKey: saved.anon_key });
      setCurrent(active); setValue(active.url); setAnon(active.anon_key ?? ""); setState("done");
      onSaved(active.host);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo activar el backend."); }
    finally { setActivating(null); }
  };

  const removeSaved = async (saved: SavedSpaceBackend) => {
    if (!confirm(`¿Eliminar ${saved.name} de los backends guardados? El backend que está activo no se desconectará.`)) return;
    setError("");
    try {
      await deleteSavedSpaceBackend(saved.id);
      setSavedBackends((items) => items.filter((item) => item.id !== saved.id));
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo eliminar el backend guardado."); }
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
      <div className="space-y-3 rounded-lg border p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <b className="block">Backends guardados</b>
            <p className="text-xs text-muted-foreground">Guarda varias conexiones y elige cuál queda activa para la web. {savedBackends.length}/{maxSavedBackends} guardados · Plan {plan.isPro ? "Pro" : "Free"}</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void saveSnapshot()} disabled={!canEdit || !filled || savingSaved || state === "checking" || savedBackends.length >= maxSavedBackends}>
            {savingSaved ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Guardar backend
          </Button>
        </div>
        {savedBackends.length === 0
          ? <p className="text-xs text-muted-foreground">Todavía no hay backends guardados.</p>
          : <div className="space-y-2">
              {savedBackends.map((saved) => {
                const active = current?.url === saved.url;
                return <div key={saved.id} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
                  <Database className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{saved.name}{active ? " · En uso" : ""}</p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">{saved.host}</p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => { setValue(saved.url); setAnon(saved.anon_key ?? ""); setState("idle"); }}>Restaurar</Button>
                  <Button size="sm" variant={active ? "secondary" : "outline"} disabled={!canEdit || activating === saved.id} onClick={() => void activateSaved(saved)}>
                    {activating === saved.id ? <Loader2 className="size-3 animate-spin" /> : active ? "En uso" : "Usar"}
                  </Button>
                  {canEdit && <Button size="icon" variant="ghost" className="size-8 text-destructive" aria-label={`Eliminar ${saved.name}`} title="Eliminar guardado" onClick={() => void removeSaved(saved)}><Trash2 className="size-4" /></Button>}
                </div>;
              })}
            </div>}
      </div>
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
