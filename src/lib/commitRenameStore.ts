// Carga y renombrado de «Commits de Depof» en segundo plano: sigue trabajando aunque cierres el apartado
// (mientras Depof esté abierto) y el diálogo solo se suscribe para ver el progreso.
import { supabase } from "@/integrations/supabase/client";
import { writeMeta } from "@/lib/depofMeta";
import { getCommitRenamerStatus, renameCommitBatch, type CommitRenameEntry } from "@/lib/depofCommitRenamer";

export type PublicSpace = { id: string; name: string; is_private?: boolean };
export type CommitEntry = CommitRenameEntry & { detail?: string; customTitle?: string; customDescription?: string; private?: boolean };
export type CommitItem = CommitEntry & { spaceName: string; noRename: boolean };
export type RenamerStatus = "checking" | "available" | "unavailable";
/** wait: esperando a la IA · raw: «No renombrar» · live: «En tiempo real» */
export type ViewMode = "wait" | "raw" | "live";

export type CommitState = {
  items: CommitItem[];
  loading: boolean;
  loaded: boolean;
  renaming: boolean;
  renamedNow: number;
  pendingTotal: number;
  justFinished: boolean;
  status: RenamerStatus;
  error: string;
  mode: ViewMode;
  fresh: Set<string>;
};

let state: CommitState = { items: [], loading: false, loaded: false, renaming: false, renamedNow: 0, pendingTotal: 0, justFinished: false, status: "checking", error: "", mode: "wait", fresh: new Set() };
const listeners = new Set<() => void>();
let loadingNow = false;
let renameRunning = false;
let stopRequested = false;
let statusCache: { at: number; value: boolean } | null = null;
let seen: Set<string> | null = null;
let rawEntries = new Map<string, CommitEntry[]>();
let spaceNames = new Map<string, string>();
let noRenameBySpace = new Map<string, boolean>();
let pendingQueue: { spaceId: string; ids: Set<string> }[] = [];

function set(patch: Partial<CommitState>) { state = { ...state, ...patch }; listeners.forEach((fn) => fn()); }
export function getCommitState() { return state; }
export function subscribeCommits(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

function parseEntries(content: string | null | undefined): CommitEntry[] {
  try {
    const value = JSON.parse(content ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((entry) => entry && typeof entry.at === "string" && Number.isFinite(Date.parse(entry.at)))
      .map((entry, index) => ({ ...entry, id: typeof entry.id === "string" && entry.id ? entry.id : `legacy-${entry.at}-${index}`, action: typeof entry.action === "string" ? entry.action : "Realizó un cambio" }));
  } catch { return []; }
}

function rebuild() {
  const all: CommitItem[] = [];
  for (const [spaceId, entries] of rawEntries) {
    const noRename = noRenameBySpace.get(spaceId) === true;
    for (const entry of entries) {
      if (entry.private) continue; // Marcado privado en «Cambios»: no sale aquí.
      all.push({ ...entry, spaceName: spaceNames.get(spaceId) ?? "Espacio público", noRename });
    }
  }
  const sorted = all.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 200);
  const ids = sorted.map((entry) => entry.id);
  let fresh = state.fresh;
  if (seen) { const added = ids.filter((id) => !seen!.has(id)); if (added.length) fresh = new Set(added); }
  seen = new Set(ids);
  set({ items: sorted, fresh });
}

export function clearFresh() { if (state.fresh.size) set({ fresh: new Set() }); }

/** Elige cómo ver los commits mientras la IA trabaja. */
export function chooseMode(mode: "raw" | "live") {
  // 1 · No renombrar: la IA se detiene y los commits se quedan como estaban.
  if (mode === "raw") { pendingQueue = []; stopRequested = true; }
  set({ mode });
}

/** Al abrir el apartado: si la IA no está trabajando, vuelve a esperar por defecto. */
export function resetModeOnOpen() { if (!state.renaming) set({ mode: "wait" }); }

/** Lee los commits (rápido) y deja el renombrado de la IA trabajando en segundo plano. */
export async function loadCommits(spaces: PublicSpace[], silent = false) {
  if (loadingNow) return;
  loadingNow = true;
  if (!silent) set({ loading: true, error: "" });
  try {
    const publicSpaces = spaces.filter((space) => !space.is_private);
    if (!statusCache || Date.now() - statusCache.at > 60000) {
      if (!state.loaded) set({ status: "checking" });
      statusCache = { at: Date.now(), value: await getCommitRenamerStatus() };
    }
    set({ status: statusCache.value ? "available" : "unavailable" });
    spaceNames = new Map(publicSpaces.map((space) => [space.id, space.name]));
    if (!publicSpaces.length) { rawEntries = new Map(); rebuild(); return; }

    const { data, error } = await supabase.from("files").select("space_id, path, content")
      .in("space_id", publicSpaces.map((space) => space.id))
      .in("path", [".depof/actividad.json", ".depof/renombrador.json"]);
    if (error) throw error;
    const activity = new Map<string, string>();
    const noRename = new Map<string, boolean>();
    for (const row of data ?? []) {
      if (row.path === ".depof/actividad.json") activity.set(row.space_id, row.content ?? "[]");
      if (row.path === ".depof/renombrador.json") {
        try { noRename.set(row.space_id, JSON.parse(row.content ?? "{}")?.noRename === true); } catch { noRename.set(row.space_id, false); }
      }
    }
    noRenameBySpace = noRename;
    const next = new Map<string, CommitEntry[]>();
    for (const space of publicSpaces) {
      const entries = parseEntries(activity.get(space.id));
      // Conserva los títulos que la IA ya puso en esta sesión aunque todavía no se hayan releído.
      const known = new Map((rawEntries.get(space.id) ?? []).filter((e) => e.aiAction).map((e) => [e.id, e.aiAction!]));
      next.set(space.id, entries.map((e): CommitEntry => { const ai = known.get(e.id); return !e.aiAction && ai ? { ...e, aiAction: ai } : e; }));
    }
    rawEntries = next;
    rebuild();

    // Cola de pendientes para la IA (no bloquea la vista).
    if (statusCache.value && state.mode !== "raw") {
      const queued = new Set(pendingQueue.flatMap((q) => [...q.ids]));
      let added = 0;
      for (const space of publicSpaces) {
        if (noRename.get(space.id)) continue;
        const ids = (next.get(space.id) ?? []).filter((e) => !e.aiAction && !e.private && !e.customTitle && !queued.has(e.id)).slice(0, 240).map((e) => e.id);
        if (ids.length) { pendingQueue.push({ spaceId: space.id, ids: new Set(ids) }); added += ids.length; }
      }
      if (added) set({ pendingTotal: state.pendingTotal + added, justFinished: false });
      void runRenamer();
    }
  } catch (cause) {
    if (!silent) set({ error: cause instanceof Error ? cause.message : "No se pudo cargar el historial." });
  } finally {
    loadingNow = false;
    set({ loading: false, loaded: true });
  }
}

async function runRenamer() {
  if (renameRunning) return;
  renameRunning = true;
  stopRequested = false;
  if (pendingQueue.length) set({ renaming: true });
  try {
    while (pendingQueue.length) {
      const job = pendingQueue[0];
      if (!job) break;
      const entries = (rawEntries.get(job.spaceId) ?? []).filter((e) => job.ids.has(e.id) && !e.aiAction);
      if (!entries.length) { pendingQueue.shift(); continue; }
      const { data: fileRows, error } = await supabase.from("files").select("path, content, is_folder")
        .eq("space_id", job.spaceId).eq("is_folder", false).order("path", { ascending: true }).limit(80);
      if (error) { set({ error: "No se pudieron leer los archivos públicos necesarios para renombrar algunos commits." }); pendingQueue.shift(); continue; }
      const batch = entries.slice(0, 80);
      let renamed: Map<string, string>;
      try {
        renamed = await renameCommitBatch(job.spaceId, spaceNames.get(job.spaceId) ?? "Espacio", batch, fileRows ?? []);
      } catch {
        statusCache = { at: Date.now(), value: false };
        set({ status: "unavailable" });
        pendingQueue = [];
        break;
      }
      if (stopRequested) break;
      batch.forEach((e) => job.ids.delete(e.id));
      if (!job.ids.size) pendingQueue.shift();
      if (renamed.size) {
        // En tiempo real: actualiza la lista al momento.
        rawEntries.set(job.spaceId, (rawEntries.get(job.spaceId) ?? []).map((e): CommitEntry => { const ai = renamed.get(e.id); return ai ? { ...e, aiAction: ai } : e; }));
        set({ renamedNow: state.renamedNow + renamed.size });
        rebuild();
        // Guarda releyendo la actividad más reciente para no borrar commits nuevos de otras personas.
        try {
          const { data: row } = await supabase.from("files").select("content").eq("space_id", job.spaceId).eq("path", ".depof/actividad.json").maybeSingle();
          const latest = parseEntries(row?.content);
          await writeMeta(job.spaceId, "actividad", latest.map((e): CommitEntry => { const ai = renamed.get(e.id); return ai && !e.aiAction ? { ...e, aiAction: ai } : e; }));
        } catch { /* Se volverá a intentar en la próxima carga. */ }
      } else {
        set({ renamedNow: state.renamedNow + batch.length });
      }
    }
  } finally {
    renameRunning = false;
    const hadWork = state.renaming;
    const stopped = stopRequested;
    stopRequested = false;
    set({ renaming: false, justFinished: hadWork && !stopped });
    if (hadWork) setTimeout(() => { if (!state.renaming) set({ justFinished: false, renamedNow: 0, pendingTotal: 0 }); }, 6000);
  }
}
