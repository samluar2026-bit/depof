// Depof · Marca de agua (solo servidor).
// Lee y guarda la marca de agua de cada espacio en la base OFICIAL de Depof (tabla files,
// archivo .depof/marca-de-agua.json) y decide qué se muestra según el plan del dueño.
// Aunque alguien edite el archivo a mano, una marca propia o quitada solo vale con Plan Pro.
import { getOfficialDb } from "@/lib/officialDb.server";
import { sameName } from "@/lib/depofRank";
import {
  cleanWatermarkText, defaultWatermark, validWatermarkIcon, WATERMARK_FILE, WATERMARK_TEXT_MAX,
  type SavedWatermark, type Watermark,
} from "@/lib/depofWatermark";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export class HttpError extends Error { constructor(message: string, public status = 400) { super(message); } }

const PLAN_FILE = ".depof/plan.json"; // el mismo archivo que usa Planes (depofPlan.functions.ts)
type Db = ReturnType<typeof getOfficialDb>;
const norm = (v: string | null | undefined) => (v ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();

async function planIsPro(db: Db, owner: string) {
  const { data: spaces, error } = await db.from("spaces").select("id,owner_name").eq("owner_name", owner);
  if (error) throw new Error(error.message);
  const ids = (spaces ?? []).filter((s) => sameName(s.owner_name, owner)).map((s) => s.id);
  if (!ids.length) return false;
  const { data: files, error: fe } = await db.from("files").select("content").eq("path", PLAN_FILE).in("space_id", ids);
  if (fe) throw new Error(fe.message);
  return (files ?? []).some((f) => {
    try { const r = JSON.parse(f.content) as { owner?: string; plan?: string }; return r.plan === "pro" && sameName(r.owner, owner); } catch { return false; }
  });
}

/** El Plan Pro se compra con el mismo cliente que usa Planes; se comprueba en ambos por si son bases distintas. */
async function ownerIsPro(owner: string) {
  const official = getOfficialDb();
  if (await planIsPro(official, owner).catch(() => false)) return true;
  try {
    const admin = (await import("@/integrations/supabase/client.server")).supabaseAdmin as unknown as Db;
    if (admin === official) return false;
    return await planIsPro(admin, owner);
  } catch { return false; }
}

async function loadSpace(db: Db, spaceId: string) {
  if (!UUID_RE.test(spaceId)) throw new HttpError("space_id no es válido.", 400);
  const { data, error } = await db.from("spaces").select("id,owner_name").eq("id", spaceId).maybeSingle();
  if (error) throw new HttpError("No se pudo leer el espacio.", 502);
  if (!data) throw new HttpError("El espacio no existe.", 404);
  return data;
}

async function readSaved(db: Db, spaceId: string) {
  const { data, error } = await db.from("files").select("id,content").eq("space_id", spaceId).eq("path", WATERMARK_FILE).maybeSingle();
  if (error) throw new HttpError("No se pudo leer la marca de agua.", 502);
  let saved: SavedWatermark | null = null;
  try { saved = data?.content ? JSON.parse(data.content) as SavedWatermark : null; } catch { saved = null; }
  return { id: data?.id as string | undefined, saved };
}

function effective(owner: string, pro: boolean, saved: SavedWatermark | null): Watermark {
  const base = defaultWatermark(owner, pro);
  if (!pro || !saved) return base;
  const text = cleanWatermarkText(saved.text);
  const icon = validWatermarkIcon(saved.icon) ? saved.icon : base.icon;
  const custom = !!text || icon !== base.icon || saved.hidden === true;
  return { ...base, show: saved.hidden !== true, text: text || base.text, icon, custom };
}

/** Marca de agua que debe verse ahora en las webs de un espacio. */
export async function getWatermark(spaceId: string): Promise<Watermark> {
  const db = getOfficialDb();
  const space = await loadSpace(db, spaceId);
  const [{ saved }, pro] = await Promise.all([readSaved(db, spaceId), ownerIsPro(space.owner_name)]);
  return effective(space.owner_name, pro, saved);
}

/** Igual que getWatermark, pero nunca falla: si algo va mal, la marca por defecto. */
export async function getWatermarkSafe(spaceId: string, owner = ""): Promise<Watermark> {
  try { return await getWatermark(spaceId); } catch { return defaultWatermark(owner); }
}

export type SaveBody = { space_id?: unknown; user_name?: unknown; text?: unknown; icon?: unknown; hidden?: unknown; reset?: unknown };

/** Guarda la marca de agua: dueño o colaborador aprobado, y el dueño con Plan Pro. */
export async function saveWatermark(body: SaveBody): Promise<Watermark> {
  const db = getOfficialDb();
  const spaceId = String(body.space_id ?? "");
  const user = String(body.user_name ?? "").trim().slice(0, 100);
  if (!user) throw new HttpError("Entra con tu nombre primero.", 401);
  const space = await loadSpace(db, spaceId);
  if (norm(space.owner_name) !== norm(user)) {
    const { data: members, error } = await db.from("members").select("user_name,status").eq("space_id", spaceId).eq("status", "approved");
    if (error) throw new HttpError("No se pudieron comprobar los colaboradores.", 502);
    if (!(members ?? []).some((m) => norm(m.user_name) === norm(user))) throw new HttpError("Solo el creador y los colaboradores aprobados pueden cambiar la marca de agua.", 403);
  }
  if (!(await ownerIsPro(space.owner_name))) throw new HttpError("Crear o quitar la marca de agua es del Plan Pro. El creador del espacio necesita el Plan Pro.", 403);

  const { id, saved } = await readSaved(db, spaceId);
  let next: SavedWatermark;
  if (body.reset === true) next = { updated_by: user, updated_at: new Date().toISOString() };
  else {
    if (typeof body.text === "string" && body.text.length > WATERMARK_TEXT_MAX * 2) throw new HttpError(`El texto puede tener hasta ${WATERMARK_TEXT_MAX} caracteres.`, 400);
    const icon = body.icon === undefined ? saved?.icon : body.icon === "" || body.icon === null ? undefined : body.icon;
    if (icon !== undefined && !validWatermarkIcon(icon)) throw new HttpError("El icono debe ser una imagen PNG, JPG, WEBP, GIF o SVG de menos de 150 KB.", 400);
    next = {
      text: body.text === undefined ? saved?.text : cleanWatermarkText(body.text) || undefined,
      icon,
      hidden: body.hidden === undefined ? saved?.hidden === true : body.hidden === true,
      updated_by: user,
      updated_at: new Date().toISOString(),
    };
  }
  const content = JSON.stringify(next);
  const { data: folder } = await db.from("files").select("id").eq("space_id", spaceId).eq("path", ".depof").maybeSingle();
  if (!folder) await db.from("files").insert({ space_id: spaceId, path: ".depof", is_folder: true, content: "", version_initialized: false });
  const { error } = id
    ? await db.from("files").update({ content }).eq("id", id)
    : await db.from("files").insert({ space_id: spaceId, path: WATERMARK_FILE, is_folder: false, content, version_initialized: true });
  if (error) throw new HttpError("No se pudo guardar la marca de agua.", 502);
  return effective(space.owner_name, true, next);
}
