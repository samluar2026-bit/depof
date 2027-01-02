// Pack Copias: guarda copias completas del espacio en la base de datos Depof (depof_pack_backups),
// compáralas con la versión actual, descárgalas en ZIP o restáuralas. Las ve todo el equipo.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, Download, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate, isMetaPath, logActivity, saveProjectFile, writeTextFile } from "@/lib/depofMeta";
import { createZip } from "@/lib/zip";
import { createBackup, deleteBackup, getBackup, listBackups, type Backup, type BackupMeta } from "@/lib/packsDb";
import type { ProContext } from "../types";

const MAX_PER_SPACE = 15;
const MAX_BYTES = 7_500_000;
const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function diff(backup: Backup, current: ProContext["files"]) {
  const now = new Map(current.filter((f) => !f.is_folder && !isMetaPath(f.path)).map((f) => [f.path, f.content]));
  const then = new Map(backup.files.filter((f) => !f.is_folder).map((f) => [f.path, f.content]));
  return {
    changed: [...then].filter(([p, c]) => now.has(p) && now.get(p) !== c).map(([p]) => p),
    missing: [...then.keys()].filter((p) => !now.has(p)),
    added: [...now.keys()].filter((p) => !then.has(p)),
  };
}

export function BackupsPack({ ctx }: { ctx: ProContext }) {
  const [backups, setBackups] = useState<BackupMeta[]>([]);
  const [full, setFull] = useState<Record<string, Backup>>({});
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try { setBackups(await listBackups(ctx.spaceId)); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [ctx.spaceId]);
  useEffect(() => { void refresh(); }, [refresh]);
  const load = async (id: string) => {
    if (full[id]) return full[id];
    const b = await getBackup(id);
    if (!b) throw new Error("La copia ya no existe.");
    setFull((m) => ({ ...m, [id]: b }));
    return b;
  };

  const projectFiles = useMemo(() => ctx.files.filter((f) => !isMetaPath(f.path)), [ctx.files]);
  const create = async () => {
    setBusy(true); setErr(""); setMsg("");
    try {
      const files = projectFiles.map((f) => ({ path: f.path, is_folder: f.is_folder, content: f.content ?? "" }));
      const bytes = new Blob([JSON.stringify(files)]).size;
      if (bytes > MAX_BYTES) throw new Error(`El espacio ocupa ${size(bytes)} y el máximo por copia es ${size(MAX_BYTES)}. Descarga un ZIP desde Exportar.`);
      await createBackup({ space_id: ctx.spaceId, name: name.trim().slice(0, 80) || `Copia ${new Date().toLocaleString("es")}`, created_by: ctx.userName.slice(0, 80), bytes, file_count: files.filter((f) => !f.is_folder).length, files });
      const all = await listBackups(ctx.spaceId);
      for (const old of all.slice(MAX_PER_SPACE)) await deleteBackup(old.id);
      setName(""); setMsg(`✓ Copia guardada en la base de datos Depof (${size(bytes)}).`); await refresh();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const download = async (meta: BackupMeta) => {
    let b: Backup; try { b = await load(meta.id); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); return; }
    const blob = createZip(b.files.map((f) => ({ path: f.path, content: f.content, isFolder: f.is_folder })));
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${ctx.spaceName.replace(/[^a-z0-9-_]/gi, "-")}-${b.created_at.slice(0, 10)}.zip`; a.click(); URL.revokeObjectURL(a.href);
  };
  const restore = async (meta: BackupMeta) => {
    let b: Backup; try { b = await load(meta.id); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); return; }
    const d = diff(b, ctx.files);
    if (!d.changed.length && !d.missing.length) { setMsg("El espacio ya es igual a esta copia."); return; }
    if (!confirm(`Se restaurarán ${d.changed.length} archivo(s) modificados y ${d.missing.length} borrado(s). Los archivos nuevos (${d.added.length}) no se tocan. Las versiones actuales quedan en el historial. ¿Continuar?`)) return;
    setBusy(true); setErr(""); setMsg("");
    try {
      const byPath = new Map(b.files.map((f) => [f.path, f]));
      for (const p of d.changed) await saveProjectFile(ctx.spaceId, ctx.files, p, byPath.get(p)!.content, ctx.stageChanges);
      for (const p of d.missing) await writeTextFile(ctx.spaceId, p, byPath.get(p)!.content);
      void logActivity(ctx.spaceId, ctx.userName, "restauró una copia", undefined, b.name);
      await ctx.reload(); setMsg(`✓ Copia «${b.name}» restaurada.`);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  // Historial global: deja el proyecto ENTERO como en la instantánea (también quita lo que se añadió después).
  const restoreAll = async (meta: BackupMeta) => {
    let b: Backup; try { b = await load(meta.id); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); return; }
    const d = diff(b, ctx.files);
    const addedFolders = ctx.files.filter((f) => f.is_folder && !isMetaPath(f.path) && !b.files.some((x) => x.path === f.path)).map((f) => f.path);
    if (!d.changed.length && !d.missing.length && !d.added.length && !addedFolders.length) { setMsg("El proyecto ya es igual a esta instantánea."); return; }
    if (!confirm(`Restaurar TODO el proyecto a «${b.name}»: ${d.changed.length} archivo(s) vuelven atrás, ${d.missing.length} vuelven a aparecer y ${d.added.length + addedFolders.length} creado(s) después se quitan. Queda preparado para que pulses «Publish Changes». ¿Continuar?`)) return;
    const byPath = new Map(b.files.map((f) => [f.path, f]));
    const have = new Set(ctx.files.map((f) => f.path));
    const ops: Parameters<ProContext["stageChanges"]>[0] = [];
    for (const f of b.files.filter((x) => x.is_folder && !have.has(x.path)).sort((x, y) => x.path.length - y.path.length)) ops.push({ action: "create", path: f.path, content: "", is_folder: true });
    for (const p of d.missing) ops.push({ action: "create", path: p, content: byPath.get(p)!.content });
    for (const p of d.changed) ops.push({ action: "update", path: p, content: byPath.get(p)!.content });
    for (const p of d.added) ops.push({ action: "delete", path: p });
    for (const p of addedFolders.sort((x, y) => y.length - x.length)) ops.push({ action: "delete", path: p });
    ctx.stageChanges(ops);
    void logActivity(ctx.spaceId, ctx.userName, "preparó restaurar el proyecto entero", undefined, b.name);
    setMsg(`✓ Proyecto preparado como «${b.name}» (${ops.length} cambios). Pulsa «Publish Changes» para aplicarlo${ctx.branchName ? ` en la rama ${ctx.branchName}` : ""}.`);
  };

  return (
    <div className="space-y-4 text-sm">
      <p className="text-muted-foreground">Las copias se guardan en la base de datos Depof: las ve y puede restaurar todo el equipo del espacio, desde cualquier dispositivo.</p>
      {err && <p className="rounded border border-destructive/50 bg-destructive/10 p-2 text-destructive">{err}</p>}
      {msg && <p className="rounded border border-green-600/40 bg-green-600/10 p-2">{msg}</p>}
      <div className="flex flex-wrap gap-2 rounded-lg border bg-card p-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de la copia (opcional)" className="min-w-48 flex-1 rounded border bg-background px-2 py-1" />
        <Button size="sm" onClick={() => void create()} disabled={busy || !projectFiles.length}><Archive />{busy ? "Guardando…" : "Crear copia"}</Button>
      </div>
      <p className="text-xs text-muted-foreground">Máximo {MAX_PER_SPACE} copias por espacio y {size(MAX_BYTES)} por copia; las más antiguas se borran solas.</p>
      {backups.length === 0 ? <p className="text-muted-foreground">Aún no hay copias de este espacio.</p> : backups.map((b) => {
        const backup = full[b.id];
        const d = backup ? diff(backup, ctx.files) : null;
        return (
          <div key={b.id} className="rounded-lg border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1"><b className="block truncate">{b.name}</b><span className="text-xs text-muted-foreground">{formatDate(b.created_at)} · {b.created_by} · {b.file_count} archivos · {size(b.bytes)}</span></span>
              <Button size="sm" variant="ghost" onClick={() => { if (open === b.id) { setOpen(null); return; } void load(b.id).then(() => setOpen(b.id)).catch((e) => setErr(e instanceof Error ? e.message : String(e))); }}>Comparar</Button>
              <Button size="sm" variant="outline" onClick={() => void download(b)}><Download />ZIP</Button>
              {ctx.canEdit && <Button size="sm" variant="outline" onClick={() => void restore(b)} disabled={busy}><RotateCcw />Restaurar</Button>}
              {ctx.canEdit && <Button size="sm" onClick={() => void restoreAll(b)} disabled={busy} title="Deja el proyecto entero como en esta instantánea"><RotateCcw />Restaurar todo</Button>}
              <Button size="sm" variant="ghost" onClick={() => { if (confirm(`¿Borrar la copia «${b.name}» para todo el equipo?`)) void deleteBackup(b.id).then(refresh).catch((e) => setErr(e instanceof Error ? e.message : String(e))); }} aria-label="Borrar copia"><Trash2 /></Button>
            </div>
            {open === b.id && d && (
              <div className="mt-2 grid gap-2 text-xs sm:grid-cols-3">
                {([["Cambiados desde la copia", d.changed], ["Borrados desde la copia", d.missing], ["Nuevos desde la copia", d.added]] as const).map(([title, list]) => (
                  <div key={title} className="rounded border bg-muted/40 p-2"><b>{title} ({list.length})</b><ul className="mt-1 max-h-32 overflow-auto">{list.map((p) => <li key={p} className="truncate font-mono">{p}</li>)}</ul></div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
