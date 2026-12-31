// Depof Browser: buscador propio de Depof (estilo Google) con las webs que los usuarios publican.
// Vive en la base independiente de Depof (tabla depof_browser_sites, protegida con RLS):
// - Cualquiera ve las webs públicas; las privadas solo quien las publicó (y el dueño del espacio).
// - Solo el dueño o un colaborador aprobado del espacio puede publicar, cambiar o quitar.
import { supabase } from "@/integrations/supabase/client";
import { authClient } from "@/integrations/supabase/authClient";
import { fetchAllRows } from "@/lib/fetchAllRows";

export type BrowserSite = {
  id: string;
  space_id: string;
  domain: string;
  title: string;
  description: string;
  logo: string | null;
  is_private: boolean;
  publisher_id: string;
  publisher_name: string | null;
  created_at: string;
  updated_at: string;
};

export const BROWSER_TITLE_MAX = 70;
export const BROWSER_DESCRIPTION_MAX = 300;
const COLUMNS = "id, space_id, domain, title, description, logo, is_private, publisher_id, publisher_name, created_at, updated_at";
const table = () => (supabase as any).from("depof_browser_sites");

/**
 * Dominio libre dentro de Depof Browser: «hola.com», «mi-tienda2.pe», «Depof.com», «web.app»…
 * Si solo pone el nombre («hola»), Depof le pone «.com».
 * Partes con letras, números y guiones; termina en una extensión de 2 a 24 letras. Máx. 100 caracteres.
 * Devuelve null si no sirve.
 */
export function normalizeBrowserDomain(input: string): string | null {
  let v = input.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  v = v.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[\/?#].*$/, "").replace(/\.+$/, "");
  v = v.replace(/[\s_]+/g, "-");
  if (!v.includes(".")) v += ".com";
  const parts = v.split(".").map((part) => part.replace(/-+/g, "-").replace(/^-|-$/g, ""));
  const tld = parts[parts.length - 1] ?? "";
  if (!/^[a-z]{2,24}$/.test(tld)) return null;
  if (parts.slice(0, -1).some((part) => !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(part))) return null;
  const domain = parts.join(".");
  return domain.length <= 100 ? domain : null;
}

export async function getBrowserSiteForSpace(spaceId: string): Promise<BrowserSite | null> {
  const { data, error } = await table().select(COLUMNS).eq("space_id", spaceId).maybeSingle();
  if (error) throw new Error(error.message);
  return data as BrowserSite | null;
}

export async function getBrowserSiteByDomain(domain: string): Promise<BrowserSite | null> {
  const { data, error } = await table().select(COLUMNS).eq("domain", domain.toLowerCase()).maybeSingle();
  if (error) throw new Error(error.message);
  return data as BrowserSite | null;
}

export async function domainTaken(domain: string, spaceId: string) {
  const { data } = await (supabase as any).rpc("depof_browser_domain_taken", { p_domain: domain, p_space_id: spaceId });
  return data === true;
}

function friendly(message: string) {
  if (/duplicate key|unique/i.test(message) && /domain/i.test(message)) return "Ese dominio ya lo tiene otra web. Prueba con otro nombre.";
  if (/row-level security|permission denied/i.test(message)) return "Solo el dueño o un colaborador aprobado puede publicar este espacio en Depof Browser. Inicia sesión con tu cuenta de Depof.";
  if (/check constraint/i.test(message)) return "Revisa el dominio, el título (máx. 70), la descripción (máx. 300) y el logo (imagen pequeña).";
  return message || "No se pudo publicar en Depof Browser.";
}

export async function publishBrowserSite(input: { spaceId: string; domain: string; title: string; description: string; logo: string | null; isPrivate: boolean; publisherName: string }) {
  const { data: auth } = await authClient.auth.getUser();
  if (!auth.user) throw new Error("Inicia sesión con tu correo y contraseña de Depof para publicar en Depof Browser.");
  const row = {
    space_id: input.spaceId,
    domain: input.domain,
    title: input.title.trim().slice(0, BROWSER_TITLE_MAX),
    description: input.description.trim().slice(0, BROWSER_DESCRIPTION_MAX),
    logo: input.logo,
    is_private: input.isPrivate,
    publisher_id: auth.user.id,
    publisher_name: input.publisherName || null,
  };
  const existing = await getBrowserSiteForSpace(input.spaceId).catch(() => null);
  const query = existing
    ? table().update(row).eq("id", existing.id).select(COLUMNS).single()
    : table().insert(row).select(COLUMNS).single();
  const { data, error } = await query;
  if (error) throw new Error(friendly(error.message));
  return data as BrowserSite;
}

export async function removeBrowserSite(id: string) {
  const { error } = await table().delete().eq("id", id);
  if (error) throw new Error(friendly(error.message));
}

/** Búsqueda: dominio, título y descripción. Sin texto devuelve las más recientes. */
export async function searchBrowserSites(q: string, limit = 30): Promise<BrowserSite[]> {
  const term = q.trim().replace(/[%,()*\\:"']/g, " ").replace(/\s+/g, " ").slice(0, 80);
  let query = table().select(COLUMNS).order("updated_at", { ascending: false }).limit(200);
  if (term) {
    const words = term.split(" ").filter(Boolean).slice(0, 5);
    query = query.or(words.flatMap((w) => [`title.ilike.*${w}*`, `description.ilike.*${w}*`, `domain.ilike.*${w}*`]).join(","));
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as BrowserSite[];
  if (!term) return rows.slice(0, limit);
  const words = term.toLowerCase().split(" ").filter(Boolean);
  const score = (s: BrowserSite) => words.reduce((n, w) => n
    + (s.domain.startsWith(w) ? 8 : s.domain.includes(w) ? 4 : 0)
    + (s.title.toLowerCase().includes(w) ? 5 : 0)
    + (s.description.toLowerCase().includes(w) ? 1 : 0), 0);
  return rows.sort((a, b) => score(b) - score(a)).slice(0, limit);
}

/** Archivos guardados del espacio, tal como los usa la página publicada. */
export async function loadBrowserSiteFiles(spaceId: string) {
  const { data, error } = await fetchAllRows((from, to) => supabase.from("files").select("path, content, is_folder").eq("space_id", spaceId).not("path", "like", ".depof/publicaciones/%").order("path").range(from, to));
  if (error) throw new Error(error.message);
  return ((data ?? []) as { path: string; content: string | null; is_folder: boolean | null }[])
    .filter((f) => !f.is_folder)
    .map((f) => ({ path: f.path, content: f.content ?? "" }));
}

/** Logo cuadrado de 128 px en WebP (o PNG si el navegador no sabe WebP), para que pese poco. */
export async function prepareBrowserLogo(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("El logo tiene que ser una imagen.");
  if (file.size > 8 * 1024 * 1024) throw new Error("La imagen pesa más de 8 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("No se pudo leer la imagen.")); i.src = url; });
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    const side = Math.min(img.naturalWidth, img.naturalHeight) || size;
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    let out = canvas.toDataURL("image/webp", 0.86);
    if (!out.startsWith("data:image/webp")) out = canvas.toDataURL("image/png");
    return out;
  } finally { URL.revokeObjectURL(url); }
}
