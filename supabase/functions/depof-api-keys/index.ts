import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: cors });

  try {
    const { spaceId, name, value } = await req.json();
    if (typeof spaceId !== "string" || !spaceId.trim() || spaceId.length > 128) {
      return Response.json({ error: "spaceId no válido" }, { status: 400, headers: cors });
    }
    if (typeof name !== "string" || !/^[A-Z][A-Z0-9_]{0,99}$/.test(name)) {
      return Response.json({ error: "Name debe comenzar con mayúscula y contener solo A-Z, 0-9 o _" }, { status: 400, headers: cors });
    }
    if (typeof value !== "string" || value.length < 1 || value.length > 8192) {
      return Response.json({ error: "Valor vacío o demasiado largo (máximo 8192 caracteres)" }, { status: 400, headers: cors });
    }

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) throw new Error("Faltan secretos internos de Supabase");

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await admin.from("depof_api_keys").upsert(
      { space_id: spaceId.trim(), name, value },
      { onConflict: "space_id,name" },
    );
    if (error) throw error;

    return Response.json({ ok: true, name }, { status: 200, headers: cors });
  } catch (error) {
    console.error("depof-api-keys:", error);
    return Response.json({ error: "No se pudo guardar la API Key" }, { status: 500, headers: cors });
  }
});
