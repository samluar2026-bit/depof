// SOLO servidor: guarda el analytics de cada espacio en una tabla privada "_analytics" de la base Depof
// (una fila por día con los totales + una fila "reciente" con las últimas 40 visitas). Sin IP ni cookies.
import { ANALYTICS_TABLE, type AnalyticsReport, type DayStats, type RecentVisit } from "./depofAnalytics";

const db = async () => (await import("./officialDb.server")).getOfficialDb() as any;
const tableCache = new Map<string, string>();

async function analyticsTable(spaceId: string, create: boolean) {
  const cached = tableCache.get(spaceId);
  if (cached) return cached;
  const d = await db();
  const find = async () => (await d.from("depof_db_tables").select("id").eq("space_id", spaceId).eq("name", ANALYTICS_TABLE).maybeSingle()).data?.id as string | undefined;
  let id = await find();
  if (!id && create) {
    const { data: space } = await d.from("spaces").select("id").eq("id", spaceId).maybeSingle();
    if (!space) return null;
    const { data: made } = await d.from("depof_db_tables").insert({ space_id: spaceId, name: ANALYTICS_TABLE, columns: [{ name: "dia", type: "texto" }, { name: "datos", type: "texto" }], access: "privada" }).select("id").single();
    id = made?.id ?? await find();
  }
  if (id) tableCache.set(spaceId, id);
  return id ?? null;
}

const bump = (map: Record<string, number>, key: string, max = 60) => {
  if (map[key] === undefined && Object.keys(map).length >= max) key = "otros";
  map[key] = (map[key] ?? 0) + 1;
};

export async function recordView(spaceId: string, v: { path: string; device: string; ref: string; isNew: boolean }) {
  const tableId = await analyticsTable(spaceId, true);
  if (!tableId) return false;
  const d = await db();
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const { data: row } = await d.from("depof_db_rows").select("id, data").eq("table_id", tableId).eq("data->>dia", day).maybeSingle();
  let stats: DayStats = { day, views: 0, visitors: 0, pages: {}, devices: {}, referrers: {}, hours: {} };
  try { if (row) stats = { ...stats, ...JSON.parse(row.data.datos) }; } catch { /* fila dañada: empezamos el día de nuevo */ }
  stats.views += 1;
  if (v.isNew) stats.visitors += 1;
  bump(stats.pages, v.path);
  bump(stats.devices, v.device, 5);
  bump(stats.referrers, v.ref || "directo");
  bump(stats.hours, String(now.getUTCHours()), 24);
  const datos = JSON.stringify(stats);
  if (row) await d.from("depof_db_rows").update({ data: { dia: day, datos } }).eq("id", row.id);
  else await d.from("depof_db_rows").insert({ table_id: tableId, space_id: spaceId, data: { dia: day, datos } });
  const { data: rec } = await d.from("depof_db_rows").select("id, data").eq("table_id", tableId).eq("data->>dia", "reciente").maybeSingle();
  let recent: RecentVisit[] = [];
  try { if (rec) recent = JSON.parse(rec.data.datos); } catch { recent = []; }
  recent = [{ at: now.toISOString(), path: v.path, device: v.device, ref: v.ref }, ...recent].slice(0, 40);
  const recData = { dia: "reciente", datos: JSON.stringify(recent) };
  if (rec) await d.from("depof_db_rows").update({ data: recData }).eq("id", rec.id);
  else await d.from("depof_db_rows").insert({ table_id: tableId, space_id: spaceId, data: recData });
  return true;
}

export async function readReport(spaceId: string, daysBack: number): Promise<AnalyticsReport> {
  const tableId = await analyticsTable(spaceId, false);
  if (!tableId) return { days: [], recent: [] };
  const d = await db();
  const { data } = await d.from("depof_db_rows").select("data").eq("table_id", tableId).limit(400);
  const since = new Date(Date.now() - daysBack * 86_400_000).toISOString().slice(0, 10);
  const days: DayStats[] = []; let recent: RecentVisit[] = [];
  for (const r of (data ?? []) as { data: { dia: string; datos: string } }[]) {
    try {
      if (r.data.dia === "reciente") recent = JSON.parse(r.data.datos);
      else if (r.data.dia >= since) days.push(JSON.parse(r.data.datos));
    } catch { /* se ignora */ }
  }
  return { days: days.sort((a, b) => a.day.localeCompare(b.day)), recent };
}
