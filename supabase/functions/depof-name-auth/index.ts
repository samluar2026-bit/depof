import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = [
  "https://depof.lovable.app",
  "http://localhost:5173",
  "http://localhost:8080",
];

function cors(origin: string | null) {
  const allowed = origin && (
    allowedOrigins.includes(origin) ||
    /^https:\/\/[a-z0-9-]+\.lovable\.app$/.test(origin) ||
    /^https:\/\/[a-z0-9-]+\.lovableproject\.com$/.test(origin)
  );
  return {
    "Access-Control-Allow-Origin": allowed ? origin! : allowedOrigins[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const headers = cors(req.headers.get("origin"));
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...headers, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply(405, { error: "Método no permitido" });

  let body: { name?: unknown; password?: unknown };
  try { body = await req.json(); } catch { return reply(400, { error: "Solicitud no válida." }); }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!/^[\p{L}\p{N}._-]{3,32}$/u.test(name)) {
    return reply(400, { error: "El nombre debe tener entre 3 y 32 caracteres: letras, números, punto, guion o guion bajo." });
  }
  if (password.length < 8 || password.length > 72) {
    return reply(400, { error: "La contraseña debe tener entre 8 y 72 caracteres." });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return reply(500, { error: "La autenticación no está configurada en el servidor." });

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const normalized = name.toLocaleLowerCase();
  const [owned, member] = await Promise.all([
    admin.from("spaces").select("id").ilike("owner_name", name).limit(1),
    admin.from("members").select("id").ilike("user_name", name).limit(1),
  ]);
  if (owned.error || member.error) return reply(503, { error: "No se pudo comprobar si el nombre está disponible. Inténtalo de nuevo." });
  if ((owned.data?.length ?? 0) > 0 || (member.data?.length ?? 0) > 0) {
    return reply(409, { code: "NAME_TAKEN", error: "Ese nombre ya está en uso. Comprueba el nombre o la contraseña." });
  }

  const emailLocal = normalized.replace(/[^\p{L}\p{N}._-]/gu, "");
  const email = `${emailLocal}@accounts.depof.invalid`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { depof_name: name },
  });
  if (error || !data.user) {
    return reply(409, { code: "NAME_TAKEN", error: "Ese nombre ya está en uso. Si es tuyo, comprueba la contraseña." });
  }
  return reply(201, { created: true });
});
