import { useEffect, useMemo, useState } from "react";
import { FlaskConical, GitMerge, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { copyFiles, formatDate, isMetaPath, logActivity, readMeta, writeMeta } from "@/lib/depofMeta";
import type { ProContext } from "./types";
import { useMeta } from "./useMeta";

type Env = { id: string; name: string; createdBy: string; createdAt: string };
type EnvInfo = { principal: string; principalName: string; createdAt: string };
type Row = { id: string; path: string; is_folder: boolean; content: string };
type Diff = { added: Row[]; changed: { test: Row; main: Row }[]; removed: Row[] };

export function TestEnvs({ ctx }: { ctx: ProContext }) {
  const [info, setInfo] = useState<EnvInfo | null | undefined>(undefined);
  useEffect(() => { void readMeta<EnvInfo | null>(ctx.spaceId, "entorno", null).then(setInfo).catch(() => setInfo(null)); }, [ctx.spaceId]);
  if (info === undefined) return <p className="text-sm text-muted-foreground">Cargando…</p>;
  return info ? <InsideTest ctx={ctx} info={info} /> : <MainEnvs ctx={ctx} />;
}

function MainEnvs({ ctx }: { ctx: ProContext }) {
  const { value, update } = useMeta<Env[]>(ctx.spaceId, "entornos", []);
  const envs = Array.isArray(value) ? value : [];
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!ctx.canEdit) return;
    setBusy(true); setStatus("");
    try {
      const name = `${ctx.spaceName} · prueba ${envs.length + 1}`.slice(0, 100);
      const { data, error } = await supabase.from("spaces").insert({ name, owner_name: ctx.userName }).select("id").single();
      if (error || !data) throw new Error(error?.message ?? "No se pudo crear el entorno.");
      await copyFiles(ctx.spaceId, data.id);
      await writeMeta(data.id, "entorno", { principal: ctx.spaceId, principalName: ctx.spaceName, createdAt: new Date().toISOString() } satisfies EnvInfo);
      await update((list) => [...(Array.isArray(list) ? list : []), { id: data.id, name, createdBy: ctx.userName, createdAt: new Date().toISOString() }]);
      void logActivity(ctx.spaceId, ctx.userName, "creó un entorno de prueba", undefined, name);
      setStatus("🟢 Entorno de prueba creado. Ábrelo y haz tus cambios: la versión principal no cambia.");
    } catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo crear."); }
    finally { setBusy(false); }
  };
  const remove = async (env: Env) => {
    if (!confirm(`¿Borrar el entorno «${env.name}» y todos sus archivos? La versión principal no se toca.`)) return;
    const { data: sp } = await supabase.from("spaces").select("owner_name").eq("id", env.id).maybeSingle();
    if (sp && sp.owner_name !== ctx.userName && !ctx.isOwner) { setStatus("Solo quien creó el entorno o el dueño puede borrarlo."); return; }
    if (sp) await supabase.from("spaces").delete().eq("id", env.id);
    await update((list) => (Array.isArray(list) ? list : []).filter((e) => e.id !== env.id));
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Un entorno de prueba es una copia de este espacio. Puedes romper y probar lo que quieras allí y, cuando esté listo, aplicar los cambios a la versión principal.</p>
      {ctx.canEdit && <Button size="sm" disabled={busy} onClick={() => void create()}><FlaskConical />{busy ? "Copiando archivos…" : "Crear entorno de prueba"}</Button>}
      {status && <p className="text-sm">{status}</p>}
      {!envs.length && <p className="rounded border p-4 text-sm text-muted-foreground">Aún no hay entornos de prueba.</p>}
      {envs.map((env) => (
        <div key={env.id} className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 text-sm">
          <FlaskConical className="size-4 text-primary" /><b className="min-w-0 flex-1 truncate">{env.name}</b>
          <span className="text-xs text-muted-foreground">{env.createdBy} · {formatDate(env.createdAt)}</span>
          <Button asChild size="sm" variant="outline"><a href={`/space/${env.id}`} target="_blank" rel="noopener">Abrir</a></Button>
          {ctx.canEdit && <Button size="sm" variant="ghost" onClick={() => void remove(env)} aria-label="Borrar entorno"><Trash2 /></Button>}
        </div>
      ))}
    </div>
  );
}

function InsideTest({ ctx, info }: { ctx: ProContext; info: EnvInfo }) {
  const [mainFiles, setMainFiles] = useState<Row[] | null>(null);
  const [canApply, setCanApply] = useState(false);
  const [includeDeletes, setIncludeDeletes] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const loadMain = async () => {
    const [{ data: files }, { data: sp }, { data: member }] = await Promise.all([
      supabase.from("files").select("id, path, is_folder, content").eq("space_id", info.principal),
      supabase.from("spaces").select("owner_name").eq("id", info.principal).maybeSingle(),
      supabase.from("members").select("status").eq("space_id", info.principal).eq("user_name", ctx.userName).maybeSingle(),
    ]);
    setMainFiles(files ?? []);
    setCanApply(!!sp && (sp.owner_name === ctx.userName || member?.status === "approved"));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void loadMain(); }, [info.principal]);
  const diff: Diff | null = useMemo(() => {
    if (!mainFiles) return null;
    const test = ctx.files.filter((f) => !isMetaPath(f.path));
    const main = mainFiles.filter((f) => !isMetaPath(f.path));
    const mainBy = new Map(main.map((f) => [f.path, f]));
    const testPaths = new Set(test.map((f) => f.path));
    return {
      added: test.filter((f) => !mainBy.has(f.path)),
      changed: test.flatMap((f) => { const m = mainBy.get(f.path); return m && !f.is_folder && !m.is_folder && m.content !== f.content ? [{ test: f, main: m }] : []; }),
      removed: main.filter((f) => !testPaths.has(f.path)),
    };
  }, [ctx.files, mainFiles]);
  const apply = async () => {
    if (!diff || !canApply) return;
    const total = diff.added.length + diff.changed.length + (includeDeletes ? diff.removed.length : 0);
    if (!total) { setStatus("No hay cambios que aplicar."); return; }
    if (!confirm(`¿Aplicar ${total} cambios a «${info.principalName}»? Los archivos editados guardan su versión anterior en el historial.`)) return;
    setBusy(true); setStatus("");
    try {
      const folders = diff.added.filter((f) => f.is_folder).sort((a, b) => a.path.length - b.path.length);
      const newFiles = diff.added.filter((f) => !f.is_folder);
      if (folders.length) { const { error } = await supabase.from("files").insert(folders.map((f) => ({ space_id: info.principal, path: f.path, is_folder: true, content: "", version_initialized: false }))); if (error) throw new Error(error.message); }
      for (let i = 0; i < newFiles.length; i += 100) {
        const { error } = await supabase.from("files").insert(newFiles.slice(i, i + 100).map((f) => ({ space_id: info.principal, path: f.path, is_folder: false, content: f.content, version_initialized: true })));
        if (error) throw new Error(error.message);
      }
      for (const change of diff.changed) {
        const { error } = await supabase.rpc("save_file_version", { p_file_id: change.main.id, p_space_id: info.principal, p_content: change.test.content });
        if (error) throw new Error(`${change.test.path}: ${error.message}`);
      }
      if (includeDeletes && diff.removed.length) {
        const { error } = await supabase.from("files").delete().in("id", diff.removed.map((f) => f.id));
        if (error) throw new Error(error.message);
      }
      void logActivity(info.principal, ctx.userName, "aplicó cambios desde un entorno de prueba", undefined, `${ctx.spaceName}: ${total} cambios`);
      setStatus(`🟢 Se aplicaron ${total} cambios a la versión principal.`);
      await loadMain();
    } catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo aplicar."); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-3">
      <p className="rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm">🧪 Este espacio es un <b>entorno de prueba</b> de <a className="text-primary underline" href={`/space/${info.principal}`} target="_blank" rel="noopener">{info.principalName}</a>. Lo que cambies aquí no afecta a la versión principal hasta que lo apliques.</p>
      {!diff ? <p className="text-sm text-muted-foreground">Comparando con la versión principal…</p> : (
        <div className="space-y-2 text-sm">
          <p>🟢 {diff.added.length} nuevos · 🔵 {diff.changed.length} modificados · 🔴 {diff.removed.length} que no están aquí</p>
          <ul className="max-h-64 space-y-0.5 overflow-auto rounded border bg-card p-2 font-mono text-xs">
            {diff.added.map((f) => <li key={`a${f.path}`} className="text-green-500">+ {f.path}</li>)}
            {diff.changed.map((c) => <li key={`c${c.test.path}`} className="text-sky-400">~ {c.test.path}</li>)}
            {diff.removed.map((f) => <li key={`r${f.path}`} className="text-red-400">- {f.path}</li>)}
          </ul>
          <label className="flex items-center gap-2"><input type="checkbox" checked={includeDeletes} onChange={(e) => setIncludeDeletes(e.target.checked)} />También borrar en la principal los archivos que no están aquí</label>
          {canApply ? <Button size="sm" disabled={busy} onClick={() => void apply()}><GitMerge />{busy ? "Aplicando…" : "Aplicar cambios a la versión principal"}</Button>
            : <p className="text-muted-foreground">Solo el dueño o un colaborador aprobado del espacio principal puede aplicar los cambios.</p>}
        </div>
      )}
      {status && <p className="text-sm">{status}</p>}
    </div>
  );
}
