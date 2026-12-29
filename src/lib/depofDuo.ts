// Lectura y escritura del «Duo de corazón» (navegador).
import { readMeta, writeMeta } from "@/lib/depofMeta";
import { DUO_META, EDIT_COOLDOWN_MS, MAX_EDITS, duoOf, normName, parseDuo, type DuoData } from "@/lib/depofDuoCore";
export * from "@/lib/depofDuoCore";

export const readDuo = (spaceId: string) => readMeta<DuoData>(spaceId, DUO_META, { requests: [] }).then((d) => parseDuo(JSON.stringify(d)));



export async function sendDuoRequest(spaceId: string, from: string): Promise<"sent" | "pending" | "accepted"> {
  const data = await readDuo(spaceId);
  const existing = duoOf(data, from);
  if (existing) return existing.status === "accepted" ? "accepted" : "pending";
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`;
  data.requests = [...data.requests.filter((r) => normName(r.from) !== normName(from)), { id, from: from.trim(), at: new Date().toISOString(), status: "pending" }];
  await writeMeta(spaceId, DUO_META, data);
  return "sent";
}

export async function decideDuo(spaceId: string, requestId: string, accept: boolean) {
  const data = await readDuo(spaceId);
  data.requests = data.requests.map((r) => r.id === requestId ? { ...r, status: accept ? "accepted" : "declined", decidedAt: new Date().toISOString() } : r);
  await writeMeta(spaceId, DUO_META, data);
}

/** Registra que un Colaborador Duo editó archivos del propietario (suma DPS al propietario). */
export async function recordDuoEdits(spaceId: string, user: string, paths: string[]) {
  const files = paths.filter((p) => p && !p.startsWith(".depof"));
  if (!files.length) return;
  const data = await readDuo(spaceId);
  const req = duoOf(data, user);
  if (!req || req.status !== "accepted") return;
  const now = Date.now();
  const edits = [...(req.edits ?? [])];
  let added = 0;
  for (const path of new Set(files)) {
    const last = edits.filter((e) => e.path === path).map((e) => Date.parse(e.at)).sort((a, b) => b - a)[0];
    if (last && now - last < EDIT_COOLDOWN_MS) continue;
    edits.push({ at: new Date(now).toISOString(), path });
    added++;
  }
  if (!added) return;
  req.edits = edits.slice(-MAX_EDITS);
  await writeMeta(spaceId, DUO_META, data);
}
