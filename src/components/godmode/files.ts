import { supabase } from "@/integrations/supabase/client";
import { writeTextFile } from "@/lib/depofMeta";

export { writeTextFile };
export async function deleteSpaceFile(spaceId: string, path: string) {
  const { error } = await supabase.from("files").delete().eq("space_id", spaceId).eq("path", path).eq("is_folder", false);
  if (error) throw new Error(error.message);
}
