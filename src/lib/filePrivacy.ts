// Archivos y carpetas privados en espacios públicos (tabla file_privacy, protegida con RLS):
// todos ven el nombre con el candado, pero solo el propietario recibe su contenido y puede cambiarlo.
import { supabase } from "@/integrations/supabase/client";

export type PrivateItem = { path: string; is_folder: boolean };

// La tabla es nueva y todavía no está en los tipos generados.
const table = () => (supabase as unknown as { from: (t: string) => any }).from("file_privacy");

export async function loadPrivateItems(spaceId: string): Promise<PrivateItem[]> {
  const { data, error } = await table().select("path, is_folder").eq("space_id", spaceId);
  if (error) throw error;
  return (data ?? []) as PrivateItem[];
}

export async function setFilePrivate(spaceId: string, path: string, isFolder: boolean, makePrivate: boolean) {
  const { error } = makePrivate
    ? await table().insert({ space_id: spaceId, path, is_folder: isFolder })
    : await table().delete().eq("space_id", spaceId).eq("path", path);
  if (error) throw new Error(/row-level security|permission/i.test(error.message) ? "Solo el propietario puede hacer privado un archivo (inicia sesión con tu cuenta)." : error.message);
}

/** ¿La ruta es privada, o está dentro de una carpeta privada? */
export const isPrivatePath = (items: PrivateItem[], path: string) =>
  items.some((p) => path === p.path || path.startsWith(`${p.path}/`));
