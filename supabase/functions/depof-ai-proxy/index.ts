import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const input = await req.json();
    const { spaceId, keyName = "GROQ_API_KEY", provider = "groq", model, messages } = input ?? {};

    if (typeof spaceId !== "string" || !/^[0-9a-f-]{36}$/i.test(spaceId)) {
      return json({ error: "spaceId no válido" }, 400);
    }
    if (typeof keyName !== "string" || !/^[A-Z][A-Z0-9_]{0,99}$/.test(keyName)) {
      return json({ error: "keyName no válido" }, 400);
    }
    if (provider !== "groq" && provider !== "openai") {
      return json({ error: "Proveedor no compatible. Usa groq u openai." }, 400);
    }
    if (typeof model !== "string" || !/^[a-zA-Z0-9._:/-]{1,120}$/.test(model)) {
      return json({ error: "model no válido" }, 400);
    }
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 30) {
      return json({ error: "messages debe contener entre 1 y 30 mensajes" }, 400);
    }

    let totalChars = 0;
    for (const message of messages) {
      if (!message || !["system", "user", "assistant"].includes(message.role) ||
          typeof message.content !== "string" || message.content.length > 20000) {
        return json({ error: "Formato de messages no válido" }, 400);
      }
      totalChars += message.content.length;
    }
    if (totalChars > 60000) return json({ error: "La solicitud es demasiado grande" }, 413);

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) throw new Error("Faltan secretos internos de Supabase");

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: savedKey, error: keyError } = await admin
      .from("depof_api_keys")
      .select("value")
      .eq("space_id", spaceId)
      .eq("name", keyName)
      .maybeSingle();

    if (keyError || !savedKey?.value) return json({ error: "No se encontró esa API Key para el espacio" }, 404);

    const endpoint = provider === "groq"
      ? "https://api.groq.com/openai/v1/chat/completions"
      : "https://api.openai.com/v1/chat/completions";

    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${savedKey.value}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        max_tokens: Math.min(Math.max(Number(input.max_tokens) || 1024, 1), 4096),
        ...(typeof input.temperature === "number"
          ? { temperature: Math.min(Math.max(input.temperature, 0), 2) }
          : {}),
      }),
      signal: AbortSignal.timeout(60000),
    });

    const responseText = await upstream.text();
    let responseBody: unknown;
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      responseBody = { error: "El proveedor devolvió una respuesta no válida" };
    }

    return json(responseBody, upstream.status);
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return json({ error: "El proveedor tardó demasiado en responder" }, 504);
    }
    console.error("depof-ai-proxy:", error);
    return json({ error: "No se pudo procesar la solicitud" }, 500);
  }
});
