// Funciones de servidor de Planes, DPS y TOP en el Mundo.
// Todo se guarda en la base oficial de Depof (Lovable Cloud): la nota sale de los archivos reales
// de cada espacio y la compra del Plan Pro se guarda en .depof/plan.json del espacio más antiguo del dueño.
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { DUO_FILE, duoBonus, duoBonusForUser, parseDuo } from "@/lib/depofDuoCore";
import { earnedDps, PRO_PRICE_DPS, rankSpaces, sameName, type RankFile, type RankSpace, type SpaceScore } from "@/lib/depofRank";

type AdminClient = ReturnType<typeof import("@/lib/officialDb.server").getOfficialDb>;

async function getAdminClient(): Promise<AdminClient> {
  // Base OFICIAL de Depof (Lovable Cloud), donde están los spaces y files reales.
  // No usar supabaseAdmin: con DEPOF_SUPABASE_URL apunta a la base secundaria, donde spaces/files están vacíos
  // y por eso todos los DPS salían en 0. Se importa solo en el servidor.
  return (await import("@/lib/officialDb.server")).getOfficialDb();
}

/** Cliente de la base Supabase secundaria de Depof, usada para datos globales del sitio. */
function getPromoDb() {
  const url = process.env["DEPOF_SUPABASE_URL"];
  const key = process.env["DEPOF_SERVICE_ROLE_KEY"];
  if (!url || !key) throw new Error("Faltan DEPOF_SUPABASE_URL o DEPOF_SERVICE_ROLE_KEY.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Un único contador global de la oferta Pro, compartido por todos los visitantes. */
export const getGlobalPromoCountdown = createServerFn({ method: "GET" })
  .handler(async () => {
    const db = getPromoDb();
    const { error: insertError } = await db.from("depof_global_promo_countdown").insert({ id: 1 });
    // La clave primaria singleton hace que solo la primera petición pueda iniciar las 8 horas.
    if (insertError && insertError.code !== "23505") throw new Error(insertError.message);
    const { data, error } = await db.from("depof_global_promo_countdown").select("expires_at").eq("id", 1).single();
    if (error) throw new Error(error.message);
    return { expiresAt: data.expires_at };
  });

export const PLAN_FILE = ".depof/plan.json";
export type PlanRecord = { owner: string; plan: "free" | "pro"; spent: number; history: { at: string; item: string; cost: number }[] };
export type DepofAccount = { name: string; plan: "free" | "pro"; earned: number; duoEarned?: number; spent: number; balance: number; price: number; bestRank: number | null; totalSpaces: number };

let cache: { at: number; ranking: SpaceScore[] } | null = null;
const CACHE_MS = 2 * 60 * 1000;
const PAGE = 500;
const CODE_EXTS = ["html", "htm", "css", "scss", "sass", "less", "js", "mjs", "cjs", "ts", "jsx", "tsx", "vue", "svelte"];
const CODE_FILTER = CODE_EXTS.map((e) => `path.ilike.*.${e}`).join(",");
/** Con 200 KB por archivo basta para puntuar; así el cálculo es rápido. */
const MAX_SCORED_CHARS = 200_000;

async function loadAll<T>(source: string, query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string; code?: string; details?: string; hint?: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) {
      const diagnostic = [error.code && `código ${error.code}`, error.details, error.hint && `pista: ${error.hint}`].filter(Boolean).join(" · ");
      throw new Error(`Supabase [${source}]: ${error.message}${diagnostic ? ` (${diagnostic})` : ""}`);
    }
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

async function getRanking(db: AdminClient, fresh = false): Promise<SpaceScore[]> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.ranking;
  // No compartas promesas entre solicitudes HTTP: el runtime puede cerrar la solicitud
  // que creó la promesa antes de que otra solicitud termine de esperarla.
  return computeRanking(db);
}

async function computeRanking(db: AdminClient): Promise<SpaceScore[]> {
  const spaces = await loadAll<RankSpace>("lectura de spaces", (a, b) => db.from("spaces").select("id,name,owner_name,domain,created_at").order("created_at").range(a, b));
  // Solo se descarga el contenido del código (HTML, CSS, JS…). Videos, audios e imágenes en base64
  // pesaban más de 20 MB y hacían que el servidor no respondiera; de esos solo se lee la ruta.
  const [paths, code] = await Promise.all([
    loadAll<{ id: string; space_id: string; path: string; is_folder: boolean }>("lectura de rutas en files", (a, b) => db.from("files").select("id,space_id,path,is_folder").order("id").range(a, b)),
    loadAll<{ id: string; content: string | null }>("lectura de contenido en files", (a, b) => db.from("files").select("id,content").or(CODE_FILTER).eq("is_folder", false).not("path", "like", ".depof/publicaciones/%").order("id").range(a, b)),
  ]);
  const contentById = new Map(code.map((f) => [f.id, (f.content ?? "").slice(0, MAX_SCORED_CHARS)]));
  const files: RankFile[] = paths.map((f) => ({ space_id: f.space_id, path: f.path, is_folder: f.is_folder, content: contentById.get(f.id) ?? "" }));
  const ranking = rankSpaces(spaces, files);
  cache = { at: Date.now(), ranking };
  return ranking;
}

async function readPlans(db: AdminClient, owner: string) {
  const { data: own, error } = await db.from("spaces").select("id,owner_name,created_at").order("created_at");
  if (error) throw new Error(error.message);
  const mine = (own ?? []).filter((s) => sameName(s.owner_name, owner));
  if (!mine.length) return { mine, records: [] as { space_id: string; id: string; record: PlanRecord }[] };
  const { data: files, error: fe } = await db.from("files").select("id,space_id,content").eq("path", PLAN_FILE).in("space_id", mine.map((s) => s.id));
  if (fe) throw new Error(fe.message);
  const records = (files ?? []).flatMap((f) => {
    try {
      const r = JSON.parse(f.content) as PlanRecord;
      return sameName(r.owner, owner) ? [{ space_id: f.space_id, id: f.id, record: r }] : [];
    } catch { return []; }
  });
  return { mine, records };
}

/** DPS extra del propietario: 10 por cada edición de sus Duos aceptados. */
async function duoEarned(db: AdminClient, spaceIds: string[]) {
  if (!spaceIds.length) return 0;
  const { data, error } = await db.from("files").select("content").eq("path", DUO_FILE).in("space_id", spaceIds);
  if (error) return 0;
  return (data ?? []).reduce((sum, f) => sum + duoBonus(parseDuo(f.content)), 0);
}

/** DPS extra del colaborador: 10 por cada edición propia en un Duo aceptado. */
async function duoCollaboratorEarned(db: AdminClient, spaceIds: string[], name: string) {
  if (!spaceIds.length) return 0;
  const { data, error } = await db.from("files").select("content").eq("path", DUO_FILE).in("space_id", spaceIds);
  if (error) return 0;
  return (data ?? []).reduce((sum, f) => sum + duoBonusForUser(parseDuo(f.content), name), 0);
}

async function accountFor(db: AdminClient, name: string, fresh = false): Promise<DepofAccount> {
  const [ranking, { mine, records }] = await Promise.all([getRanking(db, fresh), readPlans(db, name)]);
  const [duo, duoAsCollaborator] = await Promise.all([
    duoEarned(db, mine.map((s) => s.id)),
    duoCollaboratorEarned(db, ranking.map((s) => s.id), name),
  ]);
  const earned = earnedDps(ranking, name) + duo + duoAsCollaborator;
  const spent = records.reduce((sum, r) => sum + Math.max(0, Number(r.record.spent) || 0), 0);
  const plan = records.some((r) => r.record.plan === "pro") ? "pro" : "free";
  const ranks = ranking.filter((s) => sameName(s.owner_name, name)).map((s) => s.rank);
  return { name, plan, earned, duoEarned: duo, spent, balance: Math.max(0, earned - spent), price: PRO_PRICE_DPS, bestRank: ranks.length ? Math.min(...ranks) : null, totalSpaces: mine.length };
}

const nameInput = z.object({ name: z.string().trim().min(1).max(100) });

/** TOP en el Mundo: las webs ordenadas por su nota. */
export const getTopWebsites = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ limit: z.number().int().min(1).max(200).optional() }).parse(d ?? {}))
  .handler(async ({ data }) => {
    const db = await getAdminClient();
    const ranking = await getRanking(db);
    return { total: ranking.length, updatedAt: new Date(cache?.at ?? Date.now()).toISOString(), items: ranking.slice(0, data.limit ?? 50) };
  });

/** Puesto de las webs de un creador (aunque no estén en el top). */
export const getMyWebsites = createServerFn({ method: "GET" })
  .inputValidator((d) => nameInput.parse(d))
  .handler(async ({ data }) => {
    const db = await getAdminClient();
    return (await getRanking(db)).filter((s) => sameName(s.owner_name, data.name));
  });

/** Plan actual y DPS de un creador. */
export const getDepofAccount = createServerFn({ method: "GET" })
  .inputValidator((d) => nameInput.parse(d))
  .handler(async ({ data }) => {
    const db = await getAdminClient();
    return accountFor(db, data.name);
  });

/** Compra el Plan Pro con DPS. Se vuelve a puntuar todo antes de cobrar. */
export const buyProPlan = createServerFn({ method: "POST" })
  .inputValidator((d) => nameInput.parse(d))
  .handler(async ({ data }): Promise<{ ok: boolean; error?: string; account: DepofAccount }> => {
    const db = await getAdminClient();
    const account = await accountFor(db, data.name, true);
    if (account.plan === "pro") return { ok: true, account };
    if (account.balance < PRO_PRICE_DPS) return { ok: false, error: `Te faltan ${PRO_PRICE_DPS - account.balance} DPS. Crea webs buenas para conseguirlos.`, account };
    const { mine, records } = await readPlans(db, data.name);
    const home = mine[0];
    if (!home) return { ok: false, error: "Necesitas al menos un espacio propio.", account };
    const existing = records.find((r) => r.space_id === home.id);
    const base: PlanRecord = existing?.record ?? { owner: data.name, plan: "free", spent: 0, history: [] };
    const next: PlanRecord = { ...base, owner: data.name, plan: "pro", spent: (Number(base.spent) || 0) + PRO_PRICE_DPS, history: [...(base.history ?? []), { at: new Date().toISOString(), item: "Plan Pro", cost: PRO_PRICE_DPS }] };
    const content = JSON.stringify(next, null, 2);
    const { data: folder } = await db.from("files").select("id").eq("space_id", home.id).eq("path", ".depof").maybeSingle();
    if (!folder) await db.from("files").insert({ space_id: home.id, path: ".depof", is_folder: true, content: "", version_initialized: false });
    const { error } = existing
      ? await db.from("files").update({ content }).eq("id", existing.id)
      : await db.from("files").insert({ space_id: home.id, path: PLAN_FILE, is_folder: false, content, version_initialized: true });
    if (error) return { ok: false, error: "No se pudo guardar la compra. Inténtalo de nuevo.", account };
    return { ok: true, account: await accountFor(db, data.name) };
  });


/** Guarda un backend aplicando el límite del plan del dueño desde el servidor. */
export const saveSpaceBackendSnapshot = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    spaceId: z.string().uuid(), userName: z.string().trim().min(1).max(100),
    url: z.string().url().max(200), host: z.string().min(1).max(200),
    anonKey: z.string().nullable(),
  }).parse(d))
  .handler(async ({ data }) => {
    const { spaceRole } = await import("@/lib/env.server");
    const role = await spaceRole(data.spaceId, data.userName);
    if (role === "none") throw new Error("No tienes permiso para guardar backends en este espacio.");
    const official = await getAdminClient();
    const { data: space, error: spaceError } = await official.from("spaces").select("owner_name").eq("id", data.spaceId).maybeSingle();
    if (spaceError || !space?.owner_name) throw new Error("No se pudo verificar el dueño del espacio.");
    const account = await accountFor(official, space.owner_name);
    const max = account.plan === "pro" ? 20 : 10;
    const db = getPromoDb();
    const id = crypto.randomUUID();
    const name = `Depof Backend ${id.slice(0, 8).toUpperCase()}`;
    const { data: saved, error } = await db.rpc("depof_save_backend_limited", {
      p_id: id, p_space_id: data.spaceId, p_name: name, p_url: data.url,
      p_host: data.host, p_anon_key: data.anonKey, p_created_by: (await import("@/lib/officialDb.server")).getOfficialDb ? null : null,
      p_limit: max,
    } as never);
    if (error) {
      if (/DEPof_BACKEND_LIMIT|BACKEND_LIMIT/i.test(error.message)) throw new Error(`Tu plan ${account.plan === "pro" ? "Pro" : "Free"} permite guardar hasta ${max} backends por espacio. Elimina uno para guardar otro.`);
      throw new Error(error.message);
    }
    return saved;
  });
