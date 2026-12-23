export type LocalWebVersionFile = { path: string; content?: string | null; is_folder?: boolean | null };

function signatureOf(files: LocalWebVersionFile[]) {
  let hash = 2166136261;
  const value = files.slice().sort((a, b) => a.path.localeCompare(b.path))
    .map((file) => `${file.path}\0${file.is_folder ? 1 : 0}\0${file.content ?? ""}`).join("\u0001");
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

const localVersionKey = (spaceId: string) => `depof:web-version:${spaceId}`;

export function getLocalWebVersion(spaceId: string, fallback: number | string | null | undefined = 1) {
  try {
    const stored = localStorage.getItem(localVersionKey(spaceId));
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Number.isFinite(Number(parsed?.version))) return Math.max(1, Number(parsed.version));
    }
  } catch { /* Use the server version when local storage is unavailable. */ }
  return Math.max(1, Number(fallback) || 1);
}

export function syncLocalWebVersion(spaceId: string, files: LocalWebVersionFile[], serverVersion?: number | string | null) {
  const signature = signatureOf(files);
  const fallback = Math.max(1, Number(serverVersion) || 1);
  try {
    const key = localVersionKey(spaceId);
    const raw = localStorage.getItem(key);
    const previous = raw ? JSON.parse(raw) as { version?: number; signature?: string } : null;
    if (!previous || !Number.isFinite(Number(previous.version))) {
      const version = fallback;
      localStorage.setItem(key, JSON.stringify({ version, signature }));
      return version;
    }
    const changed = previous.signature !== signature;
    const version = Math.max(1, Number(previous.version), fallback) + (changed ? 1 : 0);
    localStorage.setItem(key, JSON.stringify({ version, signature }));
    return version;
  } catch {
    return fallback;
  }
}
