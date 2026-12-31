import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";

const normalize = (v: string | null | undefined) => (v ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();

async function isVerifiedSpaceOwner(db: any, spaceId: string, accessToken: string) {
  const { data: authData, error: authError } = await db.auth.getUser(accessToken);
  if (authError || !authData.user?.id) return false;
  const [{ data: identity }, { data: space }] = await Promise.all([
    (db as any).from("depof_identities").select("depof_name").eq("user_id", authData.user.id).maybeSingle(),
    db.from("spaces").select("owner_name").eq("id", spaceId).maybeSingle(),
  ]);
  return !!identity?.depof_name && !!space && normalize(identity.depof_name) === normalize(space.owner_name);
}

export const hasSecret = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ spaceId: z.string().uuid(), accessToken: z.string().min(20).max(8000) }).parse(d))
  .handler(async ({ data }) => {
    const db = (await import("@/lib/officialDb.server")).getOfficialDb();
    if (!await isVerifiedSpaceOwner(db, data.spaceId, data.accessToken)) return { saved: false };
    const { count } = await db.from("space_secrets" as never).select("id", { count: "exact", head: true }).eq("space_id", data.spaceId).not("name", "like", "\\_\\_stripe%").not("name", "like", "\\_\\_env%");
    return { saved: (count ?? 0) > 0 };
  });

export const saveSecret = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ spaceId: z.string().uuid(), owner: z.string().min(1).max(100), accessToken: z.string().min(20).max(8000), name: z.string().trim().min(1).max(100), value: z.string().min(1).max(1000) }).parse(d))
  .handler(async ({ data }) => {
    const db = (await import("@/lib/officialDb.server")).getOfficialDb();
    if (!await isVerifiedSpaceOwner(db, data.spaceId, data.accessToken)) return { error: "Solo el dueño autenticado puede guardar secretos", token: null };
    const { data: encrypted, error: encryptError } = await (db as any).rpc("depof_encrypt_secret_value", { p_value: data.value });
    if (encryptError || typeof encrypted !== "string" || !encrypted.startsWith("v1:")) return { error: "No se pudo cifrar el secreto. No se guardó.", token: null };
    const token = "depof_" + crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const { error } = await db.from("space_secrets" as never).insert({ space_id: data.spaceId, name: data.name, value: encrypted, token: tokenHash } as never);
    if (error) return { error: "No se pudo guardar", token: null };
    return { error: null, token };
  });

export const listProxyKeys = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ spaceId: z.string().uuid(), owner: z.string().min(1).max(100), accessToken: z.string().min(20).max(8000) }).parse(d))
  .handler(async ({ data }) => {
    const db = (await import("@/lib/officialDb.server")).getOfficialDb();
    if (!await isVerifiedSpaceOwner(db, data.spaceId, data.accessToken)) return { error: "Solo el dueño autenticado puede consultar los proxys", names: [] as string[] };
    const proxyUrl = process.env["DEPOF_SUPABASE_URL"];
    const proxyServiceKey = process.env["DEPOF_SERVICE_ROLE_KEY"];
    if (!proxyUrl || !proxyServiceKey) return { error: "No está configurada la conexión con la base de datos de API Keys.", names: [] as string[] };
    const proxyDb = createClient(proxyUrl, proxyServiceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: keys, error } = await proxyDb.from("depof_api_keys").select("name").eq("space_id", data.spaceId).order("name");
    if (error) return { error: "No se pudo consultar el registro de API Keys de los proxys.", names: [] as string[] };
    return { error: null, names: (keys ?? []).map((key) => key.name) };
  });

export const revokeProxyKey = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ spaceId: z.string().uuid(), owner: z.string().min(1).max(100), accessToken: z.string().min(20).max(8000), keyName: z.string().regex(/^[A-Z][A-Z0-9_]{0,99}$/) }).parse(d))
  .handler(async ({ data }) => {
    const db = (await import("@/lib/officialDb.server")).getOfficialDb();
    if (!await isVerifiedSpaceOwner(db, data.spaceId, data.accessToken)) return { error: "Solo el dueño autenticado puede revocar los proxys", deleted: 0 };
    const proxyUrl = process.env["DEPOF_SUPABASE_URL"];
    const proxyServiceKey = process.env["DEPOF_SERVICE_ROLE_KEY"];
    if (!proxyUrl || !proxyServiceKey) return { error: "No está configurada la conexión con la base de datos de API Keys.", deleted: 0 };
    const proxyDb = createClient(proxyUrl, proxyServiceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { count, error } = await proxyDb.from("depof_api_keys").delete({ count: "exact" }).eq("space_id", data.spaceId).eq("name", data.keyName);
    if (error) return { error: "No se pudo revocar esta API Key.", deleted: 0 };
    return { error: null, deleted: count ?? 0 };
  });
