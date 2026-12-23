const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

const rateLimits = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 30;
const RATE_WINDOW_MS = 60_000;

function isAllowedRequest(ip: string): boolean {
  const now = Date.now();
  const current = rateLimits.get(ip);
  if (!current || current.resetAt <= now) {
    rateLimits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (current.count >= RATE_LIMIT) return false;
  current.count++;
  return true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (req.method === "GET") {
    return json({
      name: "Depof Gateway",
      models: [{ id: "groq", name: "Groq", configured: Boolean(Deno.env.get("GROQ_API_KEY")) }],
      endpoint: "/functions/v1/depof-gateway",
      protocol: "OpenAI-compatible",
    });
  }

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("cf-connecting-ip") || "unknown";
  if (!isAllowedRequest(ip)) {
    return json({ error: "Límite temporal del Gateway alcanzado. Inténtalo más tarde.", code: "RATE_LIMITED" }, 429);
  }

  try {
    const apiKey = Deno.env.get("GROQ_API_KEY");
    if (!apiKey) return json({ error: "Groq no está configurado en los secretos de Supabase." }, 503);

    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > 1_000_000) return json({ error: "La solicitud supera 1 MB." }, 413);

    const input = await req.json();
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return json({ error: "El cuerpo debe ser un objeto JSON." }, 400);
    }
    const { model, messages, tools, tool_choice, response_format } = input;

    if (typeof model !== "string" || !/^[a-zA-Z0-9._:/-]{1,120}$/.test(model)) {
      return json({ error: "model no válido." }, 400);
    }
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 40) {
      return json({ error: "messages debe contener entre 1 y 40 mensajes." }, 400);
    }

    let totalChars = 0;
    for (const message of messages) {
      if (!message || typeof message !== "object" ||
          !["system", "user", "assistant", "tool"].includes(message.role) ||
          !(typeof message.content === "string" || message.content === null) ||
          (message.content?.length ?? 0) > 30_000) {
        return json({ error: "Formato de messages no válido." }, 400);
      }
      if (message.role === "tool" && typeof message.tool_call_id !== "string") {
        return json({ error: "Los mensajes tool requieren tool_call_id." }, 400);
      }
      if (message.tool_calls !== undefined && !Array.isArray(message.tool_calls)) {
        return json({ error: "tool_calls debe ser un arreglo." }, 400);
      }
      totalChars += (message.content?.length ?? 0) +
        (message.tool_calls ? JSON.stringify(message.tool_calls).length : 0);
    }
    if (totalChars > 180_000) return json({ error: "La conversación es demasiado grande." }, 413);

    if (tools !== undefined && (
      !Array.isArray(tools) || tools.length > 32 ||
      tools.some((tool) => !tool || tool.type !== "function" ||
        !tool.function || typeof tool.function.name !== "string" ||
        !/^[a-zA-Z0-9_-]{1,64}$/.test(tool.function.name))
    )) {
      return json({ error: "Formato de tools no válido." }, 400);
    }
    if (tools !== undefined && JSON.stringify(tools).length > 40_000) {
      return json({ error: "La definición de tools es demasiado grande." }, 413);
    }
    if (tool_choice !== undefined &&
        !(typeof tool_choice === "string" ||
          (tool_choice && typeof tool_choice === "object" && !Array.isArray(tool_choice)))) {
      return json({ error: "tool_choice no válido." }, 400);
    }
    if (response_format !== undefined &&
        (!response_format || typeof response_format !== "object" ||
          Array.isArray(response_format) ||
          !["json_object", "json_schema", "text"].includes(response_format.type))) {
      return json({ error: "response_format no válido." }, 400);
    }

    const payload = {
      model,
      messages,
      stream: false,
      max_tokens: Math.min(Math.max(Number(input.max_tokens) || 2048, 1), 8192),
      ...(typeof input.temperature === "number"
        ? { temperature: Math.min(Math.max(input.temperature, 0), 2) }
        : {}),
      ...(tools !== undefined ? { tools } : {}),
      ...(tool_choice !== undefined ? { tool_choice } : {}),
      ...(response_format !== undefined ? { response_format } : {}),
    };

    const upstream = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: \`Bearer \${apiKey}\`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60_000),
    });

    const responseText = await upstream.text();
    let responseBody: unknown;
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      responseBody = { error: "Groq devolvió una respuesta no válida." };
    }
    return json(responseBody, upstream.status);
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return json({ error: "Groq tardó demasiado en responder." }, 504);
    }
    console.error("depof-gateway:", error);
    return json({ error: "No se pudo procesar la solicitud del Gateway." }, 500);
  }
});
