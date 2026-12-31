import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

// ===== Proveedores compatibles (texto con formato OpenAI chat/completions) =====
type Prov = { url: string; key: string; label: string; auth?: "bearer" | "anthropic" };
const TEXT_PROVIDERS: Record<string, Prov> = {
  groq: { label: "Groq", url: "https://api.groq.com/openai/v1/chat/completions", key: "GROQ_API_KEY" },
  openai: { label: "OpenAI", url: "https://api.openai.com/v1/chat/completions", key: "OPENAI_API_KEY" },
  gemini: { label: "Google Gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", key: "GEMINI_API_KEY" },
  anthropic: { label: "Anthropic Claude", url: "https://api.anthropic.com/v1/chat/completions", key: "ANTHROPIC_API_KEY", auth: "anthropic" },
  openrouter: { label: "OpenRouter", url: "https://openrouter.ai/api/v1/chat/completions", key: "OPENROUTER_API_KEY" },
  mistral: { label: "Mistral", url: "https://api.mistral.ai/v1/chat/completions", key: "MISTRAL_API_KEY" },
  deepseek: { label: "DeepSeek", url: "https://api.deepseek.com/chat/completions", key: "DEEPSEEK_API_KEY" },
  xai: { label: "xAI Grok", url: "https://api.x.ai/v1/chat/completions", key: "XAI_API_KEY" },
  together: { label: "Together AI", url: "https://api.together.xyz/v1/chat/completions", key: "TOGETHER_API_KEY" },
  fireworks: { label: "Fireworks", url: "https://api.fireworks.ai/inference/v1/chat/completions", key: "FIREWORKS_API_KEY" },
  cerebras: { label: "Cerebras", url: "https://api.cerebras.ai/v1/chat/completions", key: "CEREBRAS_API_KEY" },
  perplexity: { label: "Perplexity", url: "https://api.perplexity.ai/chat/completions", key: "PERPLEXITY_API_KEY" },
  deepinfra: { label: "DeepInfra", url: "https://api.deepinfra.com/v1/openai/chat/completions", key: "DEEPINFRA_API_KEY" },
  sambanova: { label: "SambaNova", url: "https://api.sambanova.ai/v1/chat/completions", key: "SAMBANOVA_API_KEY" },
  nvidia: { label: "NVIDIA NIM", url: "https://integrate.api.nvidia.com/v1/chat/completions", key: "NVIDIA_API_KEY" },
  huggingface: { label: "Hugging Face", url: "https://router.huggingface.co/v1/chat/completions", key: "HF_TOKEN" },
  cohere: { label: "Cohere", url: "https://api.cohere.ai/compatibility/v1/chat/completions", key: "COHERE_API_KEY" },
  moonshot: { label: "Moonshot Kimi", url: "https://api.moonshot.ai/v1/chat/completions", key: "MOONSHOT_API_KEY" },
  qwen: { label: "Alibaba Qwen", url: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions", key: "DASHSCOPE_API_KEY" },
  zai: { label: "Z.ai GLM", url: "https://api.z.ai/api/paas/v4/chat/completions", key: "ZAI_API_KEY" },
  novita: { label: "Novita", url: "https://api.novita.ai/openai/v1/chat/completions", key: "NOVITA_API_KEY" },
  hyperbolic: { label: "Hyperbolic", url: "https://api.hyperbolic.xyz/v1/chat/completions", key: "HYPERBOLIC_API_KEY" },
  nebius: { label: "Nebius", url: "https://api.studio.nebius.com/v1/chat/completions", key: "NEBIUS_API_KEY" },
  github: { label: "GitHub Models", url: "https://models.github.ai/inference/chat/completions", key: "GITHUB_TOKEN" },
};
const authHeaders = (p: Prov, key: string): Record<string, string> =>
  p.auth === "anthropic"
    ? { "x-api-key": key, "anthropic-version": "2023-06-01", "Authorization": `Bearer ${key}` }
    : { "Authorization": `Bearer ${key}` };
// ===== fin proveedores =====

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const input = await req.json();
    const { spaceId, provider = "groq", model, messages, tools, tool_choice } = input ?? {};
    const keyName = input?.keyName ?? TEXT_PROVIDERS[provider]?.key ?? "GROQ_API_KEY";

    if (typeof spaceId !== "string" || !/^[0-9a-f-]{36}$/i.test(spaceId)) {
      return json({ error: "spaceId no válido" }, 400);
    }
    if (typeof keyName !== "string" || !/^[A-Z][A-Z0-9_]{0,99}$/.test(keyName)) {
      return json({ error: "keyName no válido" }, 400);
    }
    const prov = TEXT_PROVIDERS[provider];
    if (!prov) {
      return json({ error: `Proveedor no compatible. Usa: ${Object.keys(TEXT_PROVIDERS).join(", ")}` }, 400);
    }
    if (typeof model !== "string" || !/^[a-zA-Z0-9._:/-]{1,120}$/.test(model)) {
      return json({ error: "model no válido" }, 400);
    }
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 30) {
      return json({ error: "messages debe contener entre 1 y 30 mensajes" }, 400);
    }

    let totalChars = 0;
    for (const message of messages) {
      if (!message || typeof message !== "object" ||
          !["system", "user", "assistant", "tool"].includes(message.role) ||
          !(typeof message.content === "string" || message.content === null) ||
          (message.content?.length ?? 0) > 20000) {
        return json({ error: "Formato de messages no válido" }, 400);
      }
      if (message.role === "tool" && typeof message.tool_call_id !== "string") {
        return json({ error: "Los mensajes tool requieren tool_call_id" }, 400);
      }
      if (message.tool_calls !== undefined && !Array.isArray(message.tool_calls)) {
        return json({ error: "tool_calls debe ser un arreglo" }, 400);
      }
      totalChars += message.content?.length ?? 0;
      totalChars += message.tool_calls ? JSON.stringify(message.tool_calls).length : 0;
    }
    if (totalChars > 60000) return json({ error: "La solicitud es demasiado grande" }, 413);

    if (!Array.isArray(tools) || tools.length < 1) {
      return json({ error: "Este proxy requiere al menos una herramienta en tools." }, 400);
    }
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
    const { data: plainKey, error: decryptError } = await admin.rpc("depof_decrypt_secret", { p_value: savedKey.value });
    if (decryptError || typeof plainKey !== "string") return json({ error: "No se pudo descifrar la API Key guardada" }, 500);

    const upstream = await fetch(prov.url, {
      method: "POST",
      headers: { ...authHeaders(prov, plainKey), "Content-Type": "application/json" },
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
    console.error("depof-tools-proxy:", error);
    return json({ error: "No se pudo procesar la solicitud" }, 500);
  }
});
