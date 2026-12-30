// Datos de las herramientas avanzadas de depof (tareas, comentarios, actividad, marketplace…).
// Se guardan como archivos JSON dentro de la carpeta .depof/ del propio espacio, así los ven
// el dueño y los colaboradores sin necesitar tablas nuevas.
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";

export const META_DIR = ".depof";
export const metaPath = (name: string) => `${META_DIR}/${name}.json`;

export type ProFile = { id: string; path: string; is_folder: boolean; content: string; versions?: unknown };
export type ProMember = { id: string; user_name: string; status: string };

export function isMetaPath(path: string) {
  return path === META_DIR || path.startsWith(`${META_DIR}/`);
}

export function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function readMeta<T>(spaceId: string, name: string, fallback: T): Promise<T> {
  const { data, error } = await supabase.from("files").select("content").eq("space_id", spaceId).eq("path", metaPath(name)).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.content) return fallback;
  try { return JSON.parse(data.content) as T; } catch { return fallback; }
}

async function ensureFolder(spaceId: string, path: string) {
  const { data } = await supabase.from("files").select("id").eq("space_id", spaceId).eq("path", path).maybeSingle();
  if (data) return;
  // Si otra persona la crea a la vez, la restricción única evita duplicados: ignoramos ese error.
  await supabase.from("files").insert({ space_id: spaceId, path, is_folder: true, content: "", version_initialized: false });
}

// Guarda un archivo de texto (sin pasar por el historial de versiones).
export async function writeTextFile(spaceId: string, path: string, content: string) {
  const parts = path.split("/");
  for (let i = 1; i < parts.length; i++) await ensureFolder(spaceId, parts.slice(0, i).join("/"));
  const { data: existing } = await supabase.from("files").select("id").eq("space_id", spaceId).eq("path", path).maybeSingle();
  const { error } = existing
    ? await supabase.from("files").update({ content }).eq("id", existing.id)
    : await supabase.from("files").insert({ space_id: spaceId, path, is_folder: false, content, version_initialized: true });
  if (error) throw new Error(error.message);
}

export async function writeMeta(spaceId: string, name: string, value: unknown) {
  await writeTextFile(spaceId, metaPath(name), JSON.stringify(value, null, 2));
}

// Guarda un archivo del proyecto conservando la versión anterior en el historial.
export async function saveProjectFile(
  spaceId: string,
  files: ProFile[],
  path: string,
  content: string,
  stageChanges?: (operations: { action: "create" | "update"; path: string; content: string; is_folder?: boolean }[]) => void,
) {
  const existing = files.find((file) => file.path === path && !file.is_folder);
  if (stageChanges) {
    const operations: { action: "create" | "update"; path: string; content: string; is_folder?: boolean }[] = [];
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++) {
      const folderPath = parts.slice(0, i).join("/");
      if (!files.some((file) => file.path === folderPath && file.is_folder)) {
        operations.push({ action: "create", path: folderPath, content: "", is_folder: true });
      }
    }
    operations.push({ action: existing ? "update" : "create", path, content, is_folder: false });
    stageChanges(operations);
    return;
  }
  if (existing) {
    const { error } = await supabase.rpc("save_file_version", { p_file_id: existing.id, p_space_id: spaceId, p_content: content });
    if (error) throw new Error(error.message);
    return;
  }
  await writeTextFile(spaceId, path, content);
}

// ---------- Registro de actividad ----------
export type ActivityEntry = {
  id: string; at: string; user: string; action: string; path?: string; detail?: string;
  /** Solicitud de «Cambios» de la que salió este registro. */
  changeId?: string;
  /** Título y descripción editados a mano en «Cambios» (tienen prioridad sobre la IA). */
  customTitle?: string;
  customDescription?: string;
  /** Marcado como privado: no aparece en Commits de Depof. */
  private?: boolean;
};
export type ActivityExtra = { changeId?: string | undefined; customTitle?: string | undefined; customDescription?: string | undefined; private?: boolean | undefined };
const ACTIVITY_LIMIT = 1000;

export async function logActivity(spaceId: string, user: string, action: string, path?: string, detail?: string, extra?: ActivityExtra) {
  try {
    const list = await readMeta<ActivityEntry[]>(spaceId, "actividad", []);
    const entry: ActivityEntry = { id: newId(), at: new Date().toISOString(), user, action };
    if (path) entry.path = path;
    if (detail) entry.detail = detail;
    if (extra?.changeId) entry.changeId = extra.changeId;
    if (extra?.customTitle) entry.customTitle = extra.customTitle;
    if (extra?.customDescription) entry.customDescription = extra.customDescription;
    if (extra?.private) entry.private = true;
    const next = [...(Array.isArray(list) ? list : []), entry].slice(-ACTIVITY_LIMIT);
    await writeMeta(spaceId, "actividad", next);
  } catch {
    // El registro nunca debe impedir guardar el trabajo del usuario.
  }
}

// ---------- Utilidades ----------
export const CODE_EXTENSIONS = ["html", "htm", "css", "scss", "js", "jsx", "mjs", "cjs", "ts", "tsx", "vue", "svelte", "json", "md", "py", "php"];
export function extensionOf(path: string) {
  const name = path.split("/").pop() ?? "";
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}
export function isCodeFile(file: ProFile) {
  return !file.is_folder && !isMetaPath(file.path) && CODE_EXTENSIONS.includes(extensionOf(file.path)) && !file.content.startsWith("data:");
}
export function isImageFile(file: ProFile) {
  return !file.is_folder && file.content.startsWith("data:image/");
}
export function formatDate(iso: string) {
  try { return new Date(iso).toLocaleString("es", { dateStyle: "short", timeStyle: "short" }); } catch { return iso; }
}
export function slugify(text: string) {
  return text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "proyecto";
}

// Copia archivos de un espacio a otro (para plantillas y entornos de prueba).
export async function copyFiles(sourceSpaceId: string, targetSpaceId: string, prefix = "", skipMeta = true) {
  const { data, error } = await fetchAllRows((from, to) => supabase.from("files").select("path, is_folder, content").eq("space_id", sourceSpaceId).not("path", "like", ".depof/publicaciones/%").order("path").range(from, to));
  if (error) throw new Error(error.message);
  const rows = (data ?? []).filter((file) => !(skipMeta && isMetaPath(file.path)));
  const base = prefix.replace(/^\/+|\/+$/g, "");
  const parents = new Set<string>();
  if (base) { const parts = base.split("/"); for (let i = 1; i <= parts.length; i++) parents.add(parts.slice(0, i).join("/")); }
  const { data: existing } = await fetchAllRows((from, to) => supabase.from("files").select("path").eq("space_id", targetSpaceId).order("path").range(from, to));
  const known = new Set((existing ?? []).map((file) => file.path));
  const inserts = [
    ...[...parents].filter((path) => !known.has(path)).map((path) => ({ space_id: targetSpaceId, path, is_folder: true, content: "", version_initialized: false })),
    ...rows.map((file) => ({ space_id: targetSpaceId, path: base ? `${base}/${file.path}` : file.path, is_folder: file.is_folder, content: file.content ?? "", version_initialized: !file.is_folder }))
      .filter((file) => !known.has(file.path)),
  ];
  for (let i = 0; i < inserts.length; i += 100) {
    const { error: insertError } = await supabase.from("files").insert(inserts.slice(i, i + 100));
    if (insertError) throw new Error(insertError.message);
  }
  return inserts.filter((file) => !file.is_folder).length;
}
