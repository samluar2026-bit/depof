// Identidad de Depof: cada persona usa una cuenta autenticada y un nombre único.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

type AdminClient = ReturnType<typeof import("@/lib/officialDb.server").getOfficialDb>;
async function admin(): Promise<AdminClient> {
  return (await import("@/lib/officialDb.server")).getOfficialDb();
}

const norm = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
const clean = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ").slice(0, 60);

type AuthUser = { id: string; email?: string | null; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> };

/** Nombres de Depof ya ligados a una cuenta: nombre normalizado → id de la cuenta. */
async function claimedNames(db: AdminClient): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let page = 1; page < 200; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("No se pudo comprobar las cuentas de Depof.");
    const users = (data?.users ?? []) as AuthUser[];
    for (const u of users) {
      const n = u.app_metadata?.["depof_name"];
      if (typeof n === "string" && n.trim()) out.set(norm(n), u.id);
    }
    if (users.length < 1000) break;
  }
  return out;
}

async function userFromToken(db: AdminClient, token: string): Promise<AuthUser> {
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new Error("Tu sesión no es válida. Vuelve a iniciar sesión.");
  return data.user as AuthUser;
}

/**
 * Devuelve el nombre de Depof de la cuenta con sesión. La primera vez lo crea:
 * usa el nombre que ya tenías en este navegador (para conservar tus espacios) si ninguna otra
 * cuenta lo tiene; si no, el nombre de Google, con número si ya existe.
 */
export const claimDepofName = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ accessToken: z.string().min(20).max(8000), preferred: z.string().max(60).optional() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const user = await userFromToken(db, data.accessToken);
    const saved = user.app_metadata?.["depof_name"];
    if (typeof saved === "string" && saved.trim()) return { name: saved.trim() };

    const claimed = await claimedNames(db);
    const free = (n: string) => !!n && !claimed.has(norm(n));

    const preferred = clean(data.preferred ?? "");
    let name = "";
    if (preferred.length >= 1 && free(preferred)) {
      name = preferred; // conserva el nombre (y los espacios) que ya usabas en este navegador
    } else {
      const meta = user.user_metadata ?? {};
      const base = clean(String(meta["full_name"] || meta["name"] || (user.email ?? "").split("@")[0] || "Usuario")) || "Usuario";
      const [spaces, members] = await Promise.all([
        db.from("spaces").select("owner_name"),
        db.from("members").select("user_name"),
      ]);
      const used = new Set<string>([
        ...claimed.keys(),
        ...((spaces.data ?? []) as { owner_name: string | null }[]).map((r) => norm(r.owner_name ?? "")),
        ...((members.data ?? []) as { user_name: string | null }[]).map((r) => norm(r.user_name ?? "")),
      ]);
      name = base;
      for (let i = 2; used.has(norm(name)); i++) name = `${base} ${i}`;
    }

    const { error } = await db.auth.admin.updateUserById(user.id, { app_metadata: { ...(user.app_metadata ?? {}), depof_name: name } });
    if (error) throw new Error("No se pudo guardar tu nombre de Depof. Inténtalo de nuevo.");
    return { name };
  });

/** Para la entrada de bots/IA por nombre: true si ese nombre pertenece a una cuenta real. */
export const isNameClaimed = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ name: z.string().min(1).max(60) }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const claimed = await claimedNames(db);
    return { claimed: claimed.has(norm(data.name)) };
  });


/** Registra una cuenta con nombre y contraseña en la autenticación oficial de Depof. */
export const createDepofAccount = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({
    name: z.string().min(3).max(32).regex(/^[\p{L}\p{N}._-]+$/u),
    password: z.string().min(8).max(72),
  }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const name = clean(data.name);
    const normalized = norm(name);
    const claimed = await claimedNames(db);
    if (claimed.has(normalized)) throw new Error("Ese nombre ya pertenece a una cuenta.");
    const [spaces, members] = await Promise.all([
      db.from("spaces").select("owner_name").ilike("owner_name", name).limit(1),
      db.from("members").select("user_name").ilike("user_name", name).limit(1),
    ]);
    if (spaces.error || members.error) throw new Error("No se pudo comprobar el nombre. Inténtalo de nuevo.");
    if ((spaces.data?.length ?? 0) || (members.data?.length ?? 0)) {
      throw new Error("Ese nombre ya está en uso. Usa otro nombre o recupera tu cuenta anterior.");
    }
    const emailLocal = normalized.replace(/[^\p{L}\p{N}._-]/gu, "");
    const email = emailLocal + "@accounts.depof.invalid";
    const { data: created, error } = await db.auth.admin.createUser({
      email,
      password: data.password,
      email_confirm: true,
      app_metadata: { depof_name: name },
      user_metadata: { depof_name: name },
    });
    if (error || !created.user) throw new Error("No se pudo crear la cuenta. Comprueba si el nombre ya está registrado.");
    return { created: true };
  });
