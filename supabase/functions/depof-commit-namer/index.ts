const headers = {
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(data: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(data), { status, headers });
}

const rateBuckets = new Map<string, { startedAt: number; count: number }>();
const SECRET_PATH = /(^|\/)(\.env(?:\.[^/]*)?|secrets?|credentials?|private|certs?|keys?|tokens?)(\/|\.|$)/i;
const SECRET_EXT = /\.(pem|key|p12|pfx|crt|cer|keystore|sqlite|db|zip|lock|log)$/i;

function safePath(path: string) {
  return path.length <= 180 && !path.startsWith("/") && !path.includes("\\") &&
    !path.split("/").some((part) => !part || part === "." || part === "..") &&
    !path.startsWith(".depof/") && !SECRET_PATH.test(path) && !SECRET_EXT.test(path);
}

function redact(content: string) {
  return content
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gi, "[SECRETO OMITIDO]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [SECRETO OMITIDO]")
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{16,}|sk_(?:live|test)_[A-Za-z0-9]{16,}|rk_(?:live|test)_[A-Za-z0-9]{16,}|whsec_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{16,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{25,})\b/g, "[SECRETO OMITIDO]")
    .replace(/((?:api[_-]?key|secret|password|passwd|token|access[_-]?key)\s*[:=]\s*["']?)[^\s"'\x60,;]{8,}/gi, "$1[SECRETO OMITIDO]")
    .replace(/\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{8,}\b/g, "[JWT OMITIDO]");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  const groqKey = Deno.env.get("GROQ_API_KEY");
  if (req.method === "GET") {
    if (!groqKey) return json({ available: false, reason: "MISSING_GROQ_KEY" }, 503);
    try {
      const check = await fetch("https://api.groq.com/openai/v1/models", {
        headers: { Authorization: `Bearer ${groqKey}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!check.ok) return json({ available: false, reason: check.status === 429 ? "GROQ_RATE_LIMIT" : "GROQ_UNAVAILABLE" }, 503);
      return json({ available: true });
    } catch {
      return json({ available: false, reason: "GROQ_UNAVAILABLE" }, 503);
    }
  }
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  if (!groqKey) return json({ error: "La IA renombradora no tiene GROQ_API_KEY configurada.", code: "MISSING_GROQ_KEY" }, 503);

  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now - bucket.startedAt >= 60_000) rateBuckets.set(ip, { startedAt: now, count: 1 });
  else if (bucket.count >= 12) return json({ error: "La IA renombradora está limitada temporalmente. Espera un minuto.", code: "RATE_LIMIT" }, 429);
  else bucket.count++;

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "JSON no válido." }, 400); }
  if (typeof body?.spaceId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.spaceId)) {
    return json({ error: "Espacio no válido." }, 400);
  }
  if (body.isPublic !== true || body.noRename === true) return json({ error: "La IA solo renombra actividad de espacios públicos que tengan la opción activada.", code: "RENAMING_DISABLED" }, 403);
  if (!Array.isArray(body.entries) || body.entries.length < 1 || body.entries.length > 80) return json({ error: "Envía entre 1 y 80 registros por lote." }, 400);
  if (!Array.isArray(body.files) || body.files.length > 80) return json({ error: "Se permiten como máximo 80 archivos." }, 400);

  const entries = body.entries.map((entry: any) => ({
    id: typeof entry?.id === "string" ? entry.id.slice(0, 100) : "",
    at: typeof entry?.at === "string" ? entry.at.slice(0, 40) : "",
    user: typeof entry?.user === "string" ? entry.user.slice(0, 60) : "Usuario",
    action: typeof entry?.action === "string" ? entry.action.slice(0, 120) : "Realizó un cambio",
    path: typeof entry?.path === "string" ? entry.path.slice(0, 180) : "",
    detail: typeof entry?.detail === "string" ? entry.detail.slice(0, 240) : "",
  })).filter((entry: any) => entry.id && entry.at && entry.action);

  if (!entries.length) return json({ error: "No hay registros válidos para renombrar." }, 400);

  const files: Array<{ path: string; content: string }> = [];
  let totalChars = 0;
  for (const file of body.files) {
    if (!file || typeof file.path !== "string" || typeof file.content !== "string" || !safePath(file.path)) continue;
    if (file.content.startsWith("data:") || file.content.length > 6000) continue;
    const content = redact(file.content).slice(0, 3000);
    if (!content.trim() || totalChars + content.length > 100_000) continue;
    files.push({ path: file.path, content });
    totalChars += content.length;
    if (files.length >= 80) break;
  }

  const prompt = {
    spaceName: typeof body.spaceName === "string" ? body.spaceName.slice(0, 100) : "Espacio",
    entries,
    files,
  };

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${groqKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "qwen/qwen3.8-27b",
        temperature: 0.1,
        max_completion_tokens: 1122,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: "Eres el renombrador de commits de Depof. Tu única tarea es convertir cada registro de actividad en un título real, claro y breve que describa lo que hizo el usuario. Usa los fragmentos de archivos solo como contexto para entender el cambio; nunca inventes acciones que no estén respaldadas por el registro y el contexto. No muestres ni reproduzcas código, secretos, valores de configuración o datos privados. Si el detalle no se puede deducir con seguridad, conserva el sentido de la acción original y hazlo más claro. Los títulos normalmente deben tener entre 2 y 7 palabras; pueden ser más largos si el cambio lo necesita. Usa español natural y verbos en pasado, por ejemplo: 'Añadió modo dinámico'. Devuelve exclusivamente JSON con la forma {\"renames\":[{\"id\":\"id original\",\"title\":\"título\"}]}. Incluye exactamente un resultado por cada id recibido."
          },
          { role: "user", content: JSON.stringify(prompt) },
        ],
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!response.ok) {
      let message = "";
      try { message = String((await response.json())?.error?.message ?? ""); } catch { /* sin detalles */ }
      if (response.status === 429) return json({ error: "La cuota de la IA renombradora se agotó temporalmente. Los commits conservarán el nombre de Depof y se reintentará más tarde.", code: "GROQ_QUOTA_EXCEEDED" }, 429);
      if (response.status === 413 || /tokens per minute|request too large/i.test(message)) return json({ error: "El contexto superó el límite temporal de la IA renombradora. Se reintentará con otro lote.", code: "GROQ_REQUEST_TOO_LARGE" }, 413);
      return json({ error: `Groq no pudo renombrar los commits (HTTP ${response.status}).`, code: "GROQ_UPSTREAM_ERROR" }, 502);
    }

    const data = await response.json();
    const raw = data?.choices?.[0]?.message?.content;
    let parsed: any;
    try { parsed = JSON.parse(String(raw ?? "")); } catch { return json({ error: "La IA devolvió un resultado no válido.", code: "INVALID_AI_OUTPUT" }, 502); }
    if (!Array.isArray(parsed?.renames)) return json({ error: "La IA no devolvió la lista de nombres.", code: "INVALID_AI_OUTPUT" }, 502);
    const allowed = new Set(entries.map((entry: any) => entry.id));
    const renames = parsed.renames
      .filter((item: any) => item && typeof item.id === "string" && allowed.has(item.id) && typeof item.title === "string")
      .map((item: any) => ({ id: item.id, title: item.title.replace(/[\r\n]+/g, " ").trim().slice(0, 100) }))
      .filter((item: any) => item.title.length >= 3);
    return json({ renames, usage: data?.usage ?? null });
  } catch {
    return json({ error: "No se pudo conectar con la IA renombradora. Se conservarán los nombres de Depof y se reintentará más tarde.", code: "AI_PROVIDER_CONNECTION_ERROR" }, 502);
  }
});
