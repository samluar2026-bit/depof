import { createClient } from "npm:@supabase/supabase-js@2";

// Cuentas Depof: varias cuentas pueden compartir nombre; cada una tiene su correo @depof.bit
// (asignado por Depof, no es un correo real) y su código de verificación en 2 pasos.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
const clean = (n: string) => n.normalize("NFC").trim().replace(/\s+/g, " ");
const keyOf = (n: string) => clean(n).toLocaleLowerCase();
const slugOf = (n: string) =>
  keyOf(n).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "").slice(0, 40) || "cuenta";
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

async function derive(code: string, saltHex: string) {
  const salt = new Uint8Array(saltHex.match(/../g)!.map((h) => parseInt(h, 16)));
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" }, base, 256);
  return hex(bits);
}
async function hashCode(code: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return `${salt}:${await derive(code, salt)}`;
}
async function checkCode(code: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const test = await derive(code, salt);
  if (test.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < test.length; i++) diff |= test.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

type Row = {
  id: string; user_key: string; display_name: string; email: string; identity: string; is_legacy: boolean;
  casing_pending: boolean; code_hash: string | null; failed_attempts: number; locked_until: string | null; created_at: string;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Método no permitido." });
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply(400, { error: "Solicitud no válida." }); }
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
  const action = str("action");
  const code = str("code").trim();

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const uniqueEmail = async (name: string) => {
    const slug = slugOf(name);
    const { data } = await db.from("depof_accounts").select("email").like("email", `${slug}%@depof.bit`);
    const taken = new Set((data ?? []).map((r) => r.email));
    if (!taken.has(`${slug}@depof.bit`)) return `${slug}@depof.bit`;
    for (let i = 2; ; i++) if (!taken.has(`${slug}${i}@depof.bit`)) return `${slug}${i}@depof.bit`;
  };

  // La cuenta original (la que ya existe en Depof con ese nombre) se registra una sola vez.
  const ensureLegacy = async (key: string, legacyName: string) => {
    const legacy = clean(legacyName);
    if (!legacy || keyOf(legacy) !== key) return;
    const { data } = await db.from("depof_accounts").select("*").eq("user_key", key).eq("is_legacy", true).maybeSingle();
    if (!data) {
      await db.from("depof_accounts").insert({ user_key: key, display_name: legacy, identity: legacy, is_legacy: true, email: await uniqueEmail(legacy) });
    } else if ((data as Row).casing_pending) {
      await db.from("depof_accounts").update({ display_name: legacy, identity: legacy, casing_pending: false, updated_at: new Date().toISOString() }).eq("id", (data as Row).id);
    }
  };

  const listFor = async (key: string) => {
    const { data, error } = await db.from("depof_accounts").select("*").eq("user_key", key).order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []) as Row[];
  };
  const pub = (r: Row) => ({ email: r.email, displayName: r.display_name, hasCode: !!r.code_hash, createdAt: r.created_at, original: r.is_legacy });
  const session = (r: Row) => ({ identity: r.identity, displayName: r.display_name, email: r.email });

  try {
    if (action === "list" || action === "create") {
      const name = clean(str("name"));
      const key = keyOf(name);
      if (!key || key.length > 80) return reply(400, { error: "Escribe un nombre válido." });
      if (str("legacyName")) await ensureLegacy(key, str("legacyName"));
      if (action === "list") return reply(200, { accounts: (await listFor(key)).map(pub) });

      if (!/^\d{6}$/.test(code)) return reply(400, { error: "El código debe tener 6 números." });
      if (name.length > 32) return reply(400, { error: "El nombre no puede superar 32 caracteres." });
      const existing = await listFor(key);
      const email = await uniqueEmail(name);
      // Si el nombre está libre, la cuenta usa el nombre; si ya existe, usa su correo para no mezclarse.
      const identity = existing.length === 0 ? name : email;
      const { data, error } = await db.from("depof_accounts").insert({
        user_key: key, display_name: name, identity, email, is_legacy: existing.length === 0, code_hash: await hashCode(code),
      }).select("*").single();
      if (error || !data) return reply(409, { error: "No se pudo crear la cuenta. Inténtalo de nuevo." });
      return reply(201, session(data as Row));
    }

    if (action === "verify" || action === "setup") {
      const email = str("email").trim().toLowerCase();
      if (!/^\d{6}$/.test(code)) return reply(400, { error: "El código debe tener 6 números." });
      const { data } = await db.from("depof_accounts").select("*").eq("email", email).maybeSingle();
      const row = data as Row | null;
      if (!row) return reply(404, { error: "No encontramos esa cuenta." });

      if (action === "setup") {
        if (row.code_hash) return reply(409, { error: "Esta cuenta ya tiene código. Escríbelo para entrar." });
        await db.from("depof_accounts").update({ code_hash: await hashCode(code), updated_at: new Date().toISOString() }).eq("id", row.id);
        return reply(200, session(row));
      }

      if (!row.code_hash) return reply(409, { code: "NEEDS_SETUP", error: "Esta cuenta aún no tiene código." });
      if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
        const mins = Math.ceil((new Date(row.locked_until).getTime() - Date.now()) / 60000);
        return reply(429, { error: `Demasiados intentos. Espera ${mins} min e inténtalo de nuevo.` });
      }
      if (await checkCode(code, row.code_hash)) {
        await db.from("depof_accounts").update({ failed_attempts: 0, locked_until: null, updated_at: new Date().toISOString() }).eq("id", row.id);
        return reply(200, session(row));
      }
      const fails = row.failed_attempts + 1;
      const lock = fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null;
      await db.from("depof_accounts").update({ failed_attempts: lock ? 0 : fails, locked_until: lock, updated_at: new Date().toISOString() }).eq("id", row.id);
      return reply(401, { error: lock ? `Código incorrecto. Cuenta bloqueada ${LOCK_MINUTES} min.` : `Código incorrecto. Te quedan ${MAX_FAILS - fails} intentos.` });
    }

    if (action === "changeEmail") {
      const identity = clean(str("identity"));
      const newEmail = str("newEmail").trim().toLowerCase();
      if (!identity) return reply(400, { error: "Falta la cuenta." });
      if (!/^[a-z0-9]+(?:[.][a-z0-9]+)*@depof\.bit$/.test(newEmail)) return reply(400, { error: "Escribe un correo válido terminado en @depof.bit." });
      if (!/^\d{6}$/.test(code)) return reply(400, { error: "El código debe tener 6 números." });
      const { data } = await db.from("depof_accounts").select("*").eq("identity", identity).maybeSingle();
      const row = data as Row | null;
      if (!row) return reply(404, { error: "No encontramos esa cuenta." });
      if (!row.code_hash) return reply(409, { error: "Esta cuenta aún no tiene código de verificación." });
      if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
        const mins = Math.ceil((new Date(row.locked_until).getTime() - Date.now()) / 60000);
        return reply(429, { error: "Demasiados intentos. Espera " + mins + " min e inténtalo de nuevo." });
      }
      if (!(await checkCode(code, row.code_hash))) {
        const fails = row.failed_attempts + 1;
        const lock = fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null;
        await db.from("depof_accounts").update({ failed_attempts: lock ? 0 : fails, locked_until: lock, updated_at: new Date().toISOString() }).eq("id", row.id);
        return reply(401, { error: lock ? "Código incorrecto. Cuenta bloqueada " + LOCK_MINUTES + " min." : "Código incorrecto. Te quedan " + (MAX_FAILS - fails) + " intentos." });
      }
      const { data: duplicate } = await db.from("depof_accounts").select("id").eq("email", newEmail).neq("id", row.id).limit(1).maybeSingle();
      if (duplicate) return reply(409, { error: "Ese correo ya está asignado a otra cuenta." });
      const { data: updated, error: updateError } = await db.from("depof_accounts").update({ email: newEmail, failed_attempts: 0, locked_until: null, updated_at: new Date().toISOString() }).eq("id", row.id).select("*").single();
      if (updateError || !updated) return reply(500, { error: "No se pudo guardar el nuevo correo." });
      return reply(200, session(updated as Row));
    }

    if (action === "whoami") {
      const identity = clean(str("identity"));
      if (!identity) return reply(400, { error: "Falta la cuenta." });
      const { data } = await db.from("depof_accounts").select("*").ilike("identity", identity.replace(/[%_\\]/g, "\\$&")).limit(1).maybeSingle();
      return reply(200, data ? session(data as Row) : { identity, displayName: identity, email: null });
    }
  } catch {
    return reply(503, { error: "No se pudo conectar con las cuentas de Depof. Inténtalo de nuevo." });
  }
  return reply(400, { error: "Acción no válida." });
});
