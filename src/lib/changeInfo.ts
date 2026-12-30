// Título, descripción y privacidad de cada solicitud de «Cambios».
// Se guardan en .depof/cambios-info.json del espacio y se copian a los registros de
// actividad (.depof/actividad.json) que alimentan «Commits de Depof».
import { readMeta, writeMeta, type ActivityEntry } from "@/lib/depofMeta";
import type { ChangeRequest } from "@/lib/spaceChanges";

export type ChangeInfo = { title?: string; description?: string; private?: boolean };
export type ChangeInfoMap = Record<string, ChangeInfo>;

export async function readChangeInfo(spaceId: string): Promise<ChangeInfoMap> {
  const value = await readMeta<ChangeInfoMap>(spaceId, "cambios-info", {});
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

/** Guarda la información de un cambio y actualiza los commits que ya salieron de él. */
export async function saveChangeInfo(spaceId: string, item: ChangeRequest, patch: ChangeInfo) {
  const all = await readChangeInfo(spaceId);
  const next: ChangeInfo = { ...(all[item.id] ?? {}), ...patch };
  if (!next.title?.trim()) delete next.title;
  if (!next.description?.trim()) delete next.description;
  if (!next.private) delete next.private;
  all[item.id] = next;
  await writeMeta(spaceId, "cambios-info", all);

  // Solo si el cambio ya estuvo en los commits (ya autorizado) se tocan sus registros.
  const list = await readMeta<ActivityEntry[]>(spaceId, "actividad", []);
  if (!Array.isArray(list) || !list.length) return next;
  const legacyDetail = `Propuesta: ${item.summary}`;
  let touched = false;
  const updated = list.map((entry) => {
    const belongs = entry.changeId === item.id
      || (!entry.changeId && entry.user === item.author_name && typeof entry.detail === "string" && entry.detail.endsWith(legacyDetail)
        && Date.parse(entry.at) >= Date.parse(item.created_at));
    if (!belongs) return entry;
    touched = true;
    const copy: ActivityEntry = { ...entry, changeId: item.id };
    if (next.title) copy.customTitle = next.title; else delete copy.customTitle;
    if (next.description) copy.customDescription = next.description; else delete copy.customDescription;
    if (next.private) copy.private = true; else delete copy.private;
    return copy;
  });
  if (touched) await writeMeta(spaceId, "actividad", updated);
  return next;
}
