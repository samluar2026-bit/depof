// SEO de cada espacio: nombre, descripción e imágenes.
// Vive en tu Supabase "Depof" (tabla depof_space_seo, funciones depof_seo_add y depof_seo_delete).
import { createClient } from "@supabase/supabase-js";
import { DEPOF_DB_KEY } from "@/lib/depofDb";

const seoDb = createClient("https://gcvxwimitqytrracyjlt.supabase.co", DEPOF_DB_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, storageKey: "depof-seo-db" },
});

export type SpaceSeo = { id: string; space_id: string; title: string; description: string; images: string[]; created_by: string; created_at: string };

export const SEO_TITLE_MAX = 70;
export const SEO_DESCRIPTION_MAX = 300;
export const SEO_IMAGES_MAX = 4;

const normalize = (row: any): SpaceSeo => ({ ...row, images: Array.isArray(row?.images) ? row.images.filter((i: unknown) => typeof i === "string") : [] });

export async function listSpaceSeo(spaceId: string): Promise<SpaceSeo[]> {
  const { data, error } = await (seoDb as any).from("depof_space_seo").select("*").eq("space_id", spaceId).order("created_at", { ascending: false });
  if (error) throw new Error(error.message || "No se pudo cargar el SEO");
  return (data ?? []).map(normalize);
}

// El SEO más reciente de varios espacios (para el inicio).
export async function latestSeoFor(spaceIds: string[]): Promise<Record<string, SpaceSeo>> {
  if (spaceIds.length === 0) return {};
  const { data, error } = await (seoDb as any).from("depof_space_seo").select("*").in("space_id", spaceIds.slice(0, 200)).order("created_at", { ascending: false }).limit(500);
  if (error) throw new Error(error.message || "No se pudo cargar el SEO");
  const out: Record<string, SpaceSeo> = {};
  for (const row of data ?? []) if (!out[row.space_id]) out[row.space_id] = normalize(row);
  return out;
}

export async function addSpaceSeo(spaceId: string, user: string, title: string, description: string, images: string[]) {
  const { data, error } = await (seoDb as any).rpc("depof_seo_add", { p_space_id: spaceId, p_user: user, p_title: title, p_description: description, p_images: images });
  if (error) throw new Error(error.message || "No se pudo guardar el SEO");
  return normalize(data);
}

export async function deleteSpaceSeo(spaceId: string, id: string) {
  const { error } = await (seoDb as any).rpc("depof_seo_delete", { p_id: id, p_space_id: spaceId });
  if (error) throw new Error(error.message || "No se pudo borrar el SEO");
}

// Reduce la imagen a 1200 px como máximo y la guarda en WebP (≈ 350 KB máx.).
export async function compressSeoImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error(`${file.name} no es una imagen.`);
  if (file.size > 15 * 1024 * 1024) throw new Error(`${file.name} pesa más de 15 MB.`);
  const bitmap = await createImageBitmap(file);
  for (const max of [1200, 900, 640]) {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) break;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const q of [0.82, 0.68, 0.55]) {
      const url = canvas.toDataURL("image/webp", q);
      if (url.length <= 350_000) { bitmap.close(); return url; }
    }
  }
  bitmap.close();
  throw new Error(`No se pudo reducir ${file.name}. Prueba con otra imagen.`);
}

// Pone el SEO en la web publicada (título, descripción e imagen al compartir).
export function applySeoToDocument(seo: SpaceSeo) {
  document.title = seo.title;
  const setMeta = (attr: "name" | "property", key: string, content: string) => {
    let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
    if (!el) { el = document.createElement("meta"); el.setAttribute(attr, key); document.head.appendChild(el); }
    el.content = content;
  };
  setMeta("name", "description", seo.description);
  setMeta("property", "og:title", seo.title);
  setMeta("property", "og:description", seo.description);
  setMeta("name", "twitter:title", seo.title);
  setMeta("name", "twitter:description", seo.description);
  if (seo.images[0]) { setMeta("property", "og:image", seo.images[0]); setMeta("name", "twitter:image", seo.images[0]); }
}
