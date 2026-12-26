import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";

export const hasSecret = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ spaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const supabaseAdmin = (await import("@/lib/officialDb.server")).getOfficialDb();
    const { count } = await supabaseAdmin.from("space_secrets" as never).select("id", { count: "exact", head: true }).eq("space_id", data.spaceId).not("name", "like", "\\_\\_stripe%").not("name", "like", "\\_\\_env%");
    return { saved: (count ?? 0) > 0 };
  });

export const saveSecret = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ spaceId: z.string().uuid(), owner: z.string().min(1).max(100), name: z.string().trim().min(1).max(100), value: z.string().min(1).max(1000) }).parse(d))
  .handler(async ({ data }) => {
    const supabaseAdmin = (await import("@/lib/officialDb.server")).getOfficialDb();
    const { data: sp } = await supabaseAdmin.from("spaces").select("owner_name").eq("id", data.spaceId).maybeSingle();
    const norm = (v: string | null | undefined) => (v ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
    if (!sp || norm(sp.owner_name) !== norm(data.owner)) return { error: "Solo el dueño puede guardar secretos", token: null };
    const token = "depof_" + crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
    const { error } = await supabaseAdmin.from("space_secrets" as never).insert({ space_id: data.spaceId, name: data.name, value: data.value, token } as never);
    if (error) return { error: "No se pudo guardar", token: null };
    return { error: null, token };
  });

export const listProxyKeys = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ spaceId: z.string().uuid(), owner: z.string().min(1).max(100) }).parse(d))
  .handler(async ({ data }) => {
    const supabaseAdmin = (await import("@/lib/officialDb.server")).getOfficialDb();
    const { data: sp } = await supabaseAdmin.from("spaces").select("owner_name").eq("id", data.spaceId).maybeSingle();
    const norm = (v: string | null | undefined) => (v ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
    if (!sp || norm(sp.owner_name) !== norm(data.owner)) return { error: "Solo el dueño puede consultar los proxys", names: [] as string[] };
    const proxyUrl = process.env["DEPOF_SUPABASE_URL"];
    const proxyServiceKey = process.env["DEPOF_SERVICE_ROLE_KEY"];
    if (!proxyUrl || !proxyServiceKey) return { error: "No está configurada la conexión con la base de datos de API Keys.", names: [] as string[] };
    const proxyDb = createClient(proxyUrl, proxyServiceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: keys, error } = await proxyDb.from("depof_api_keys")
      .select("name")
      .eq("space_id", data.spaceId)
      .order("name");
    if (error) return { error: "No se pudo consultar el registro de API Keys de los proxys.", names: [] as string[] };
    return { error: null, names: (keys ?? []).map((key) => key.name) };
  });

export const revokeProxyKey = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ spaceId: z.string().uuid(), owner: z.string().min(1).max(100), keyName: z.string().regex(/^[A-Z][A-Z0-9_]{0,99}$/) }).parse(d))
  .handler(async ({ data }) => {
    const supabaseAdmin = (await import("@/lib/officialDb.server")).getOfficialDb();
    const { data: sp } = await supabaseAdmin.from("spaces").select("owner_name").eq("id", data.spaceId).maybeSingle();
    const norm = (v: string | null | undefined) => (v ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
    if (!sp || norm(sp.owner_name) !== norm(data.owner)) return { error: "Solo el dueño puede revocar los proxys", deleted: 0 };
    const proxyUrl = process.env["DEPOF_SUPABASE_URL"];
    const proxyServiceKey = process.env["DEPOF_SERVICE_ROLE_KEY"];
    if (!proxyUrl || !proxyServiceKey) return { error: "No está configurada la conexión con la base de datos de API Keys.", deleted: 0 };
    const proxyDb = createClient(proxyUrl, proxyServiceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { count, error } = await proxyDb.from("depof_api_keys")
      .delete({ count: "exact" })
      .eq("space_id", data.spaceId)
      .eq("name", data.keyName);
    if (error) return { error: "No se pudo revocar esta API Key.", deleted: 0 };
    return { error: null, deleted: count ?? 0 };
  });
