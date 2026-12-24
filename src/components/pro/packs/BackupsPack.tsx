// Pack Copias locales: guarda copias completas del espacio en este dispositivo (IndexedDB),
// compáralas con la versión actual, descárgalas en ZIP o restáuralas.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, Download, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate, isMetaPath, logActivity, saveProjectFile, writeTextFile } from "@/lib/depofMeta";
import { createZip } from "@/lib/zip";
import type { ProContext } from "../types";

type BackupFile = { path: string; is_folder: boolean; content: string };
type Backup = { id: string; spaceId: string; name: string; at: string; by: string; bytes: number; files: BackupFile[] };
const DB = "depof-backups";
const STORE = "copias";
const MAX_PER_SPACE = 15;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { const s = req.result.createObjectStore(STORE, { keyPath: "id" }); s.createIndex("spaceId", "spaceId"); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode); const r = fn(t.objectStore(STORE));
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    t.oncomplete = () => db.close();
  });
}
const listBackups = (spaceId: string) => tx<Backup[]>("readonly", (s) => s.index("spaceId").getAll(spaceId) as IDBRequest<Backup[]>);
const putBackup = (b: Backup) => tx("readwrite", (s) => s.put(b));
const removeBackup = (id: string) => tx("readwrite", (s) => s.delete(id));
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
  const [backups, setBackups] = useState<Backup[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);

  const refresh = useCallback(async () => {
    try { setBackups((await listBackups(ctx.spaceId)).sort((a, b) => b.at.localeCompare(a.at))); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    try { const est = await navigator.storage?.estimate?.(); if (est?.quota) setUsage({ used: est.usage ?? 0, quota: est.quota }); } catch { /* sin estimación */ }
  }, [ctx.spaceId]);
  useEffect(() => { void refresh(); }, [refresh]);

  const projectFiles = useMemo(() => ctx.files.filter((f) => !isMetaPath(f.path)), [ctx.files]);
  const create = async () => {
    setBusy(true); setErr(""); setMsg("");
    try {
      const files = projectFiles.map((f) => ({ path: f.path, is_folder: f.is_folder, content: f.content ?? "" }));
      const bytes = new Blob([JSON.stringify(files)]).size;
      const backup: Backup = { id: crypto.randomUUID(), spaceId: ctx.spaceId, name: name.trim().slice(0, 80) || `Copia ${new Date().toLocaleString("es")}`, at: new Date().toISOString(), by: ctx.userName, bytes, files };
      await putBackup(backup);
      const all = (await listBackups(ctx.spaceId)).sort((a, b) => b.at.localeCompare(a.at));
      for (const old of all.slice(MAX_PER_SPACE)) await removeBackup(old.id);
      setName(""); setMsg(`✓ Copia guardada en este dispositivo (${size(bytes)}).`); await refresh();
    } catch (e) { setErr(e instanceof Error && e.name === "QuotaExceededError" ? "Tu navegador no tiene espacio para otra copia. Borra copias antiguas." : e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const download = (b: Backup) => {
    const blob = createZip(b.files.map((f) => ({ path: f.path, content: f.content, isFolder: f.is_folder })));
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${ctx.spaceName.replace(/[^a-z0-9-_]/gi, "-")}-${b.at.slice(0, 10)}.zip`; a.click(); URL.revokeObjectURL(a.href);
  };
  const restore = async (b: Backup) => {
    const d = diff(b, ctx.files);
    if (!d.changed.length && !d.missing.length) { setMsg("El espacio ya es igual a esta copia."); return; }
    if (!confirm(`Se restaurarán ${d.changed.length} archivo(s) modificados y ${d.missing.length} borrado(s). Los archivos nuevos (${d.added.length}) no se tocan. Las versiones actuales quedan en el historial. ¿Continuar?`)) return;
    setBusy(true); setErr(""); setMsg("");
    try {
      const byPath = new Map(b.files.map((f) => [f.path, f]));
      for (const p of d.changed) await saveProjectFile(ctx.spaceId, ctx.files, p, byPath.get(p)!.content);
      for (const p of d.missing) await writeTextFile(ctx.spaceId, p, byPath.get(p)!.content);
      void logActivity(ctx.spaceId, ctx.userName, "restauró una copia local", undefined, b.name);
      await ctx.reload(); setMsg(`✓ Copia «${b.name}» restaurada.`);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4 text-sm">
      <p className="rounded-lg border border-orange-500/40 bg-orange-500/10 p-3">Las copias se guardan <b>solo en este navegador</b>. No las ven tus colaboradores, no pasan a otro dispositivo y se pierden si borras los datos del navegador. Descarga el ZIP si quieres guardarla para siempre.</p>
      {err && <p className="rounded border border-destructive/50 bg-destructive/10 p-2 text-destructive">{err}</p>}
      {msg && <p className="rounded border border-green-600/40 bg-green-600/10 p-2">{msg}</p>}
      <div className="flex flex-wrap gap-2 rounded-lg border bg-card p-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de la copia (opcional)" className="min-w-48 flex-1 rounded border bg-background px-2 py-1" />
        <Button size="sm" onClick={() => void create()} disabled={busy || !projectFiles.length}><Archive />{busy ? "Guardando…" : "Crear copia"}</Button>
      </div>
      {usage && <p className="text-xs text-muted-foreground">Almacenamiento del navegador usado: {size(usage.used)} de {size(usage.quota)}. Máximo {MAX_PER_SPACE} copias por espacio; las más antiguas se borran solas.</p>}
      {backups.length === 0 ? <p className="text-muted-foreground">Aún no hay copias en este dispositivo.</p> : backups.map((b) => {
        const d = diff(b, ctx.files);
        return (
          <div key={b.id} className="rounded-lg border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1"><b className="block truncate">{b.name}</b><span className="text-xs text-muted-foreground">{formatDate(b.at)} · {b.by} · {b.files.filter((f) => !f.is_folder).length} archivos · {size(b.bytes)}</span></span>
              <Button size="sm" variant="ghost" onClick={() => setOpen(open === b.id ? null : b.id)}>Comparar</Button>
              <Button size="sm" variant="outline" onClick={() => download(b)}><Download />ZIP</Button>
              {ctx.canEdit && <Button size="sm" variant="outline" onClick={() => void restore(b)} disabled={busy}><RotateCcw />Restaurar</Button>}
              <Button size="sm" variant="ghost" onClick={() => void removeBackup(b.id).then(refresh)} aria-label="Borrar copia"><Trash2 /></Button>
            </div>
            {open === b.id && (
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
