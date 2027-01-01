// Centro de servidores: registro de las publicaciones con servidor (Vercel) de cada espacio.
// Se guarda en .depof/servidores.json para que dueño y colaboradores vean estado, registros y errores.
import { readMeta, writeMeta } from "@/lib/depofMeta";

export type ServerLog = { at: string; level: "info" | "error"; text: string };
export type ServerProject = {
  projectName: string; projectId?: string; url?: string; state: "BUILDING" | "READY" | "ERROR" | "QUEUED" | "CANCELED" | "PUBLISHING";
  lastDeployAt: string; startedAt: number; user: string; files?: number; bytes?: number; deploys: number; logs: ServerLog[];
};
const NAME = "servidores";

export async function listServers(spaceId: string): Promise<ServerProject[]> {
  const list = await readMeta<ServerProject[]>(spaceId, NAME, []);
  return Array.isArray(list) ? list : [];
}

/** Añade o actualiza un servidor y su registro. Nunca rompe la publicación si falla. */
export async function recordServer(spaceId: string, projectName: string, patch: Partial<ServerProject> & { log?: ServerLog }) {
  try {
    const list = await listServers(spaceId);
    const i = list.findIndex((p) => p.projectName === projectName);
    const now = new Date().toISOString();
    const prev: ServerProject = i >= 0 ? list[i]! : { projectName, state: "PUBLISHING", lastDeployAt: now, startedAt: Date.now(), user: patch.user ?? "", deploys: 0, logs: [] };
    const { log, ...rest } = patch;
    const next: ServerProject = { ...prev, ...rest, logs: log ? [...prev.logs, log].slice(-80) : prev.logs };
    if (i >= 0) list[i] = next; else list.push(next);
    await writeMeta(spaceId, NAME, list);
  } catch { /* el registro nunca bloquea la publicación */ }
}
