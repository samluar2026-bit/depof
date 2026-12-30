// Historial de publicaciones de un espacio.
// Cada vez que se publica se guarda una copia de los archivos de la web en .depof/publicaciones/,
// y un índice pequeño en .depof/publicaciones.json para listarlas sin descargar las copias.
// Así el dueño y los colaboradores pueden volver a cualquier publicación anterior sin tablas nuevas.
import { supabase } from "@/integrations/supabase/client";
import { isMetaPath, newId, readMeta, writeMeta, writeTextFile } from "@/lib/depofMeta";

export const PUBLISH_HISTORY_DIR = ".depof/publicaciones";
export const PUBLISH_HISTORY_LIMIT = 10;
const INDEX_NAME = "publicaciones";

export type PublishEntry = {
  id: string;
  at: string;
  domain: string;
  user: string;
  files: number;
  bytes: number;
  kind?: "publish" | "backup";
};

type SnapshotFile = { path: string; is_folder: boolean; content: string };
type Snapshot = { v: 1; id: string; at: string; domain: string; user: string; files: SnapshotFile[] };

const snapshotPath = (id: string) => `${PUBLISH_HISTORY_DIR}/${id}.json`;
const sizeOf = (text: string) => new TextEncoder().encode(text).length;

export async function listPublishHistory(spaceId: string): Promise<PublishEntry[]> {
  const list = await readMeta<PublishEntry[]>(spaceId, INDEX_NAME, []);
  return (Array.isArray(list) ? list : []).slice().sort((a, b) => b.at.localeCompare(a.at));
}

async function readWebFiles(spaceId: string) {
  const rows: { id: string; path: string; is_folder: boolean; content: string | null }[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await supabase.from("files").select("id, path, is_folder, content").eq("space_id", spaceId).order("path").range(from, from + 499);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 500) break;
  }
  return rows.filter((row) => !isMetaPath(row.path));
}

/** Guarda una copia de la web tal como está ahora. Devuelve null si no cabe en el espacio libre. */
export async function savePublishSnapshot(spaceId: string, domain: string, user: string, storageLeftBytes = Infinity, kind: PublishEntry["kind"] = "publish"): Promise<PublishEntry | null> {
  const files = (await readWebFiles(spaceId)).map((f) => ({ path: f.path, is_folder: f.is_folder, content: f.is_folder ? "" : f.content ?? "" }));
  const at = new Date().toISOString();
  const id = `${at.replace(/[:.]/g, "-")}-${newId().slice(0, 6)}`;
  const snapshot: Snapshot = { v: 1, id, at, domain, user, files };
  const text = JSON.stringify(snapshot);
  const bytes = sizeOf(text);
  if (bytes > storageLeftBytes) return null;
  await writeTextFile(spaceId, snapshotPath(id), text);
  const entry: PublishEntry = { id, at, domain, user, files: files.filter((f) => !f.is_folder).length, bytes, kind };
  const list = [entry, ...(await listPublishHistory(spaceId)).filter((e) => e.id !== id)];
  const keep = list.slice(0, PUBLISH_HISTORY_LIMIT);
  const drop = list.slice(PUBLISH_HISTORY_LIMIT);
  await writeMeta(spaceId, INDEX_NAME, keep);
  if (drop.length) await supabase.from("files").delete().eq("space_id", spaceId).in("path", drop.map((e) => snapshotPath(e.id)));
  return entry;
}

export type PublishRestoreOperation = { action: "create" | "update"; path: string; content: string; is_folder?: boolean } | { action: "delete"; path: string };

/** Convierte una publicación guardada en una propuesta; no modifica archivos. */
export async function buildPublishRestoreOperations(spaceId: string, entry: PublishEntry): Promise<PublishRestoreOperation[]> {
  const { data, error } = await supabase.from("files").select("content").eq("space_id", spaceId).eq("path", snapshotPath(entry.id)).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.content) throw new Error("No se encontró la copia de esta publicación.");
  let snapshot: Snapshot;
  try { snapshot = JSON.parse(data.content) as Snapshot; } catch { throw new Error("La copia de esta publicación está dañada."); }
  if (!Array.isArray(snapshot.files)) throw new Error("La copia de esta publicación está dañada.");
  const current = await readWebFiles(spaceId);
  const byPath = new Map(current.map((file) => [file.path, file]));
  const wantedFiles = snapshot.files.filter((file) => !isMetaPath(file.path));
  const wanted = new Set(wantedFiles.map((file) => file.path));
  const operations: PublishRestoreOperation[] = [];
  for (const folder of wantedFiles.filter((file) => file.is_folder).sort((a, b) => a.path.length - b.path.length)) {
    if (!byPath.has(folder.path)) operations.push({ action: "create", path: folder.path, content: "", is_folder: true });
  }
  for (const file of wantedFiles.filter((file) => !file.is_folder)) {
    const existing = byPath.get(file.path);
    if (existing?.is_folder) {
      operations.push({ action: "delete", path: file.path });
      operations.push({ action: "create", path: file.path, content: file.content ?? "", is_folder: false });
    } else if (!existing) operations.push({ action: "create", path: file.path, content: file.content ?? "", is_folder: false });
    else if ((existing.content ?? "") !== (file.content ?? "")) operations.push({ action: "update", path: file.path, content: file.content ?? "" });
  }
  const extra = current.filter((file) => !wanted.has(file.path) && (!file.is_folder || !wantedFiles.some((saved) => saved.path.startsWith(`${file.path}/`))));
  for (const file of extra.sort((a, b) => b.path.length - a.path.length)) operations.push({ action: "delete", path: file.path });
  if (operations.length > 500) throw new Error("Esta restauración supera el límite de 500 operaciones. Divide la restauración en varias partes.");
  return operations;
}


/** Elimina una publicación del índice y su copia almacenada. */
export async function deletePublishHistoryEntry(spaceId: string, entry: PublishEntry): Promise<void> {
  const list = await listPublishHistory(spaceId);
  await writeMeta(spaceId, INDEX_NAME, list.filter((item) => item.id !== entry.id));
  const { error } = await supabase.from("files").delete().eq("space_id", spaceId).eq("path", snapshotPath(entry.id));
  if (error) throw new Error(error.message);
}
