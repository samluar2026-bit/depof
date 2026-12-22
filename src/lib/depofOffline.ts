// Modo sin conexión: copia local del espacio en IndexedDB y cola de cambios pendientes.
export type OfflineSnapshot = { savedAt: string; space: unknown; files: unknown[]; members: unknown[] };
export type OfflineChange = { fileId: string; path: string; content: string; at: string };

const DB_NAME = "depof-offline";
const STORE = "spaces";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("IndexedDB no disponible")); return; }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("No se pudo abrir IndexedDB"));
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Error de IndexedDB"));
    tx.oncomplete = () => db.close();
  });
}

export async function saveSnapshot(spaceId: string, snapshot: Omit<OfflineSnapshot, "savedAt">) {
  try { await run("readwrite", (store) => store.put({ ...snapshot, savedAt: new Date().toISOString() }, `snap:${spaceId}`)); } catch { /* Sin almacenamiento local disponible. */ }
}

export async function readSnapshot(spaceId: string): Promise<OfflineSnapshot | null> {
  try { return (await run<OfflineSnapshot | undefined>("readonly", (store) => store.get(`snap:${spaceId}`))) ?? null; } catch { return null; }
}

export async function readQueue(spaceId: string): Promise<OfflineChange[]> {
  try { return (await run<OfflineChange[] | undefined>("readonly", (store) => store.get(`queue:${spaceId}`))) ?? []; } catch { return []; }
}

export async function writeQueue(spaceId: string, queue: OfflineChange[]) {
  await run("readwrite", (store) => store.put(queue, `queue:${spaceId}`));
}

export async function queueChange(spaceId: string, change: OfflineChange) {
  const queue = (await readQueue(spaceId)).filter((item) => item.fileId !== change.fileId);
  queue.push(change);
  await writeQueue(spaceId, queue);
  return queue.length;
}

export function isNetworkError(message: string | undefined) {
  return !!message && /fetch|network|load failed|conexi/i.test(message);
}
