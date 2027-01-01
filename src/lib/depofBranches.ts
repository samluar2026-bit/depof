// Ramas de Depof: cada rama guarda sus propios cambios en .depof/ramas/<id>.json del espacio.
// Quien trabaja en una rama y pulsa «Publish Changes» guarda en SU rama: main (lo del dueño) no cambia.
// Sirve para copias, pruebas y seguridad. El dueño puede traer una rama a main cuando quiera.
import { writeTextFile } from "@/lib/depofMeta";

export const BRANCH_DIR = ".depof/ramas";
export type BranchOp = { action: "update" | "create"; path: string; content: string; is_folder?: boolean } | { action: "delete"; path: string };
export type Branch = { id: string; name: string; author: string; createdAt: string; updatedAt: string; ops: BranchOp[] };
export type BranchSpeed = "rapido" | "natural" | "lento";

type Row = { id: string; path: string; is_folder: boolean; content: string | null };

export const branchPath = (id: string) => `${BRANCH_DIR}/${id}.json`;
export const isBranchPath = (path: string) => path === BRANCH_DIR || path.startsWith(`${BRANCH_DIR}/`);

export function cleanBranchName(name: string) {
  return name.trim().replace(/\s+/g, "-").replace(/[^\p{L}\p{N}._\-/]/gu, "").replace(/\/{2,}/g, "/").replace(/^[-/.]+|[-/.]+$/g, "").slice(0, 60);
}

export function readBranches(files: Row[]): Branch[] {
  const out: Branch[] = [];
  for (const f of files) {
    if (f.is_folder || !f.path.startsWith(`${BRANCH_DIR}/`) || !f.path.endsWith(".json")) continue;
    try {
      const b = JSON.parse(f.content ?? "") as Branch;
      if (b && typeof b.id === "string" && typeof b.name === "string" && Array.isArray(b.ops)) out.push(b);
    } catch { /* archivo de rama dañado: se ignora */ }
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Velocidad del icono según la última actividad: rápido (<15 min), natural (<2 días) o lento. */
export function branchSpeed(updatedAt: string, now = Date.now()): BranchSpeed {
  const age = now - new Date(updatedAt).getTime();
  if (!Number.isFinite(age)) return "lento";
  if (age < 15 * 60_000) return "rapido";
  if (age < 2 * 86_400_000) return "natural";
  return "lento";
}

/** Une operaciones nuevas con las que ya tenía la rama (la última gana, create+delete se anulan). */
export function mergeOps(current: BranchOp[], incoming: BranchOp[], existsInMain: (path: string) => boolean): BranchOp[] {
  const next = [...current];
  for (const op of incoming) {
    const i = next.findIndex((o) => o.path === op.path);
    if (i < 0) { next.push(op); continue; }
    const prev = next[i]!;
    if (prev.action === "create" && op.action === "delete") { next.splice(i, 1); continue; }
    if (prev.action === "create" && op.action === "update") { next[i] = { ...prev, content: op.content }; continue; }
    if (prev.action === "delete" && op.action === "create") { next[i] = existsInMain(op.path) ? { action: "update", path: op.path, content: op.content } : op; continue; }
    next[i] = op;
  }
  return next;
}

/** Los archivos que se ven en una rama: main + los cambios de la rama. */
export function overlayBranch<T extends Row>(files: T[], branch: Branch | null): T[] {
  if (!branch || !branch.ops.length) return files;
  const byPath = new Map(branch.ops.map((o) => [o.path, o]));
  const out: T[] = [];
  for (const f of files) {
    const op = byPath.get(f.path);
    if (!op) { out.push(f); continue; }
    if (op.action === "delete") continue;
    out.push({ ...f, content: op.content, is_folder: op.is_folder ?? f.is_folder } as T);
    byPath.delete(f.path);
  }
  // Borrar una carpeta en la rama también oculta lo que tenía dentro.
  const deleted = branch.ops.filter((o) => o.action === "delete").map((o) => o.path);
  const visible = out.filter((f) => !deleted.some((d) => f.path.startsWith(d + "/")));
  for (const op of byPath.values()) {
    if (op.action === "delete" || visible.some((f) => f.path === op.path)) continue;
    visible.push({ id: `rama:${branch.id}:${op.path}`, path: op.path, is_folder: !!op.is_folder, content: op.content, created_at: branch.updatedAt, updated_at: branch.updatedAt } as unknown as T);
  }
  return visible.sort((a, b) => a.path.localeCompare(b.path));
}

export async function saveBranch(spaceId: string, branch: Branch) {
  const json = JSON.stringify(branch);
  if (json.length > 8_000_000) throw new Error("La rama supera 8 MB. Trae sus cambios a main o crea otra rama.");
  await writeTextFile(spaceId, branchPath(branch.id), json);
}

export async function createBranch(spaceId: string, name: string, author: string, existing: Branch[]) {
  const clean = cleanBranchName(name);
  if (!clean) throw new Error("Ponle un nombre a la rama (letras, números, - _ . /).");
  if (clean.toLowerCase() === "main") throw new Error("«main» ya es la rama principal del dueño.");
  if (existing.some((b) => b.name.toLowerCase() === clean.toLowerCase())) throw new Error(`Ya existe una rama llamada «${clean}».`);
  const now = new Date().toISOString();
  const branch: Branch = { id: (crypto.randomUUID?.() ?? String(Date.now())).slice(0, 12), name: clean, author, createdAt: now, updatedAt: now, ops: [] };
  await saveBranch(spaceId, branch);
  return branch;
}
