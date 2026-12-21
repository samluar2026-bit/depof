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
    const { spaceId, provider = "groq", model, messages, tools, tool_choice, response_format } = input ?? {};
    const keyName = input?.keyName ?? (provider === "gemini" ? "GEMINI_API_KEY" : provider === "openai" ? "OPENAI_API_KEY" : "GROQ_API_KEY");

    if (typeof spaceId !== "string" || !/^[0-9a-f-]{36}$/i.test(spaceId)) {
      return json({ error: "spaceId no válido" }, 400);
    }
    if (typeof keyName !== "string" || !/^[A-Z][A-Z0-9_]{0,99}$/.test(keyName)) {
      return json({ error: "keyName no válido" }, 400);
    }
    if (provider !== "groq" && provider !== "openai" && provider !== "gemini") {
      return json({ error: "Proveedor no compatible. Usa groq, openai o gemini." }, 400);
    }
    if (typeof model !== "string" || !/^[a-zA-Z0-9._:/-]{1,120}$/.test(model)) {
      return json({ error: "model no válido" }, 400);
    }
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 30) {
      return json({ error: "messages debe contener entre 1 y 30 mensajes" }, 400);
    }

    const isValidContent = (content: unknown): boolean => {
      if (typeof content === "string") return content.length <= 20000;
      if (content === null) return true;
      if (!Array.isArray(content) || content.length < 1 || content.length > 16) return false;

      return content.every((part) => {
        if (!part || typeof part !== "object" || Array.isArray(part)) return false;
        if (part.type === "text") {
          return typeof part.text === "string" && part.text.length <= 20000;
        }
        if (part.type === "image_url") {
          const imageUrl = typeof part.image_url === "string"
            ? part.image_url
            : part.image_url && typeof part.image_url === "object" &&
                !Array.isArray(part.image_url)
              ? part.image_url.url
              : null;
          const validUrl = typeof imageUrl === "string" &&
            imageUrl.length <= 7_000_000 &&
            (/^https:\/\//i.test(imageUrl) ||
              /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/]+=*$/i.test(imageUrl));
          const detail = typeof part.image_url === "object" && part.image_url !== null
            ? part.image_url.detail
            : undefined;
          return validUrl && (detail === undefined || ["auto", "low", "high"].includes(detail));
        }
        return false;
      });
    };

    let totalChars = 0;
    for (const message of messages) {
      if (!message || typeof message !== "object" ||
          !["system", "user", "assistant", "tool"].includes(message.role) ||
          !isValidContent(message.content)) {
        return json({ error: "Formato de messages no válido" }, 400);
      }
      if (message.role === "tool" && typeof message.tool_call_id !== "string") {
        return json({ error: "Los mensajes tool requieren tool_call_id" }, 400);
      }
      if (message.tool_calls !== undefined && !Array.isArray(message.tool_calls)) {
        return json({ error: "tool_calls debe ser un arreglo" }, 400);
      }
      totalChars += message.content === null ? 0 : JSON.stringify(message.content).length;
      totalChars += message.tool_calls ? JSON.stringify(message.tool_calls).length : 0;
    }
    if (totalChars > 8_000_000) return json({ error: "La solicitud es demasiado grande" }, 413);

    if (tools !== undefined) {
      if (!Array.isArray(tools) || tools.length > 32 ||
          tools.some((tool) => !tool || tool.type !== "function" ||
            !tool.function || typeof tool.function.name !== "string" ||
            !/^[a-zA-Z0-9_-]{1,64}$/.test(tool.function.name))) {
        return json({ error: "Formato de tools no válido. Usa herramientas de tipo function." }, 400);
      }
      if (JSON.stringify(tools).length > 30000) {
        return json({ error: "La definición de tools es demasiado grande" }, 413);
      }
    }
    if (tool_choice !== undefined &&
        !(typeof tool_choice === "string" || (tool_choice && typeof tool_choice === "object" && !Array.isArray(tool_choice)))) {
      return json({ error: "tool_choice no válido" }, 400);
    }
    if (response_format !== undefined &&
        (!response_format || typeof response_format !== "object" || Array.isArray(response_format) ||
          !["json_object", "json_schema", "text"].includes(response_format.type) ||
          JSON.stringify(response_format).length > 30000)) {
      return json({ error: "response_format no válido" }, 400);
    }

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
      : provider === "gemini"
        ? "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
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
        ...(tools !== undefined ? { tools } : {}),
        ...(tool_choice !== undefined ? { tool_choice } : {}),
        ...(response_format !== undefined ? { response_format } : {}),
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
