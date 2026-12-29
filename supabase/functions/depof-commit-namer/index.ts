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

const SYSTEM_PROMPT = "Eres el renombrador de commits de Depof. Mira la web del espacio (sus archivos) y renombra cada commit con un título corto y claro de lo que cambió. Responde solo JSON: {\"renames\":[{\"id\":\"...\",\"title\":\"...\"}]}.";
const GEMINI_MODELS = ["gemini-3.1-flash-lite", "gemini-2.5-flash"];

async function askGroq(key: string, user: string): Promise<{ text?: string; status: number; message?: string }> {
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "qwen/qwen3.8-27b",
        temperature: 0.1,
        max_completion_tokens: 1122,
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: user }],
      }),
      signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) {
      let message = "";
      try { message = String((await response.json())?.error?.message ?? ""); } catch { /* sin detalle */ }
      return { status: response.status, message };
    }
    const data = await response.json();
    return { status: 200, text: String(data?.choices?.[0]?.message?.content ?? "") };
  } catch {
    return { status: 502, message: "Error de conexión con Groq." };
  }
}

async function askGemini(key: string, user: string): Promise<{ text?: string; status: number; message?: string }> {
  let last = { status: 502, message: "Gemini no respondió." } as { text?: string; status: number; message?: string };
  for (const model of GEMINI_MODELS) {
    try {
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          max_tokens: 1500,
          response_format: { type: "json_object" },
          messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: user }],
        }),
        signal: AbortSignal.timeout(45000),
      });
      if (!response.ok) { last = { status: response.status, message: `Gemini ${model} HTTP ${response.status}` }; continue; }
      const data = await response.json();
      const text = String(data?.choices?.[0]?.message?.content ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
      if (text) return { status: 200, text };
    } catch {
      last = { status: 502, message: "Error de conexión con Gemini." };
    }
  }
  return last;
}

function parseRenames(raw: string | undefined): any[] | null {
  try {
    const parsed = JSON.parse(String(raw ?? ""));
    return Array.isArray(parsed?.renames) ? parsed.renames : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  const groqKey = Deno.env.get("GROQ_API_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (req.method === "GET") {
    // Disponible si hay al menos un proveedor configurado (Groq principal, Gemini respaldo).
    return json({ available: Boolean(groqKey || geminiKey), groq: Boolean(groqKey), gemini: Boolean(geminiKey) }, groqKey || geminiKey ? 200 : 503);
  }
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  if (!groqKey && !geminiKey) return json({ error: "La IA renombradora no tiene GROQ_API_KEY ni GEMINI_API_KEY configuradas.", code: "MISSING_AI_KEY" }, 503);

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

  const user = JSON.stringify(prompt);
  let renamesRaw: any[] | null = null;
  let provider = "groq";
  let failure: { status: number; message?: string } = { status: 503, message: "Sin proveedor." };
  if (groqKey) {
    const groq = await askGroq(groqKey, user);
    renamesRaw = groq.status === 200 ? parseRenames(groq.text) : null;
    if (!renamesRaw) failure = groq;
  }
  if (!renamesRaw && geminiKey) {
    provider = "gemini";
    const gemini = await askGemini(geminiKey, user);
    renamesRaw = gemini.status === 200 ? parseRenames(gemini.text) : null;
    if (!renamesRaw) failure = gemini;
  }
  if (!renamesRaw) {
    if (failure.status === 429) return json({ error: "La cuota de la IA renombradora se agotó temporalmente. Los commits conservarán el nombre de Depof y se reintentará más tarde.", code: "AI_QUOTA_EXCEEDED" }, 429);
    return json({ error: "La IA renombradora no pudo responder. Se conservarán los nombres de Depof y se reintentará más tarde.", code: "AI_UPSTREAM_ERROR" }, 502);
  }
  const allowed = new Set(entries.map((entry: any) => entry.id));
  const renames = renamesRaw
    .filter((item: any) => item && typeof item.id === "string" && allowed.has(item.id) && typeof item.title === "string")
    .map((item: any) => ({ id: item.id, title: item.title.replace(/[\r\n]+/g, " ").trim().slice(0, 100) }))
    .filter((item: any) => item.title.length >= 3);
  return json({ renames, provider });
});
