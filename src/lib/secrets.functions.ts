import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const hasSecret = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ spaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count } = await supabaseAdmin.from("space_secrets" as never).select("id", { count: "exact", head: true }).eq("space_id", data.spaceId);
    return { saved: (count ?? 0) > 0 };
  });

export const hasApiKey = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ spaceId: z.string().uuid(), owner: z.string().min(1).max(100), name: z.string().regex(/^[A-Z][A-Z0-9_]{0,99}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: space } = await supabaseAdmin.from("spaces").select("owner_name").eq("id", data.spaceId).maybeSingle();
    if (!space || space.owner_name !== data.owner) return { saved: false };
    const { count } = await supabaseAdmin.from("depof_api_keys" as never).select("name", { count: "exact", head: true }).eq("space_id", data.spaceId).eq("name", data.name);
    return { saved: (count ?? 0) > 0 };
  });

export const saveSecret = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ spaceId: z.string().uuid(), owner: z.string().min(1).max(100), name: z.string().trim().min(1).max(100), value: z.string().min(1).max(1000) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: sp } = await supabaseAdmin.from("spaces").select("owner_name").eq("id", data.spaceId).maybeSingle();
    if (!sp || sp.owner_name !== data.owner) return { error: "Solo el dueño puede guardar secretos", token: null };
    const token = "depof_" + crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
    const { error } = await supabaseAdmin.from("space_secrets" as never).insert({ space_id: data.spaceId, name: data.name, value: data.value, token } as never);
    if (error) return { error: "No se pudo guardar", token: null };
    return { error: null, token };
  });
