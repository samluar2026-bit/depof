// Vercel AI SDK (ai, @ai-sdk/react, @ai-sdk/vue, @ai-sdk/svelte…) en Depof.
// Con servidor («Publicar con servidor» Node.js o GitHub + Vercel) useChat/useCompletion llaman a las rutas
// reales del espacio (api/chat.ts, app/api/chat/route.ts…). En la vista previa y en «Publicar» no hay
// servidor: si la ruta no existe, Depof responde con un modelo de texto gratis (Pollinations, sin API key,
// desde el navegador del visitante) en el formato de streaming del AI SDK, usando el `system` de la ruta.
import { serverRoutes, type ServerFile } from "./depofServerApi";

const AI_IMPORT = /(?:from|import)\s*\(?\s*["'](?:ai|ai\/[^"']+|@ai-sdk\/[^"']+)["']/;

export function usesAiSdk(files: ServerFile[]) {
  return files.some((file) => /\.(?:[cm]?[jt]sx?|vue|svelte|html?)$/i.test(file.path) && AI_IMPORT.test(file.content));
}

const major = (version: string | undefined) => {
  const m = (version ?? "").match(/(\d+)/);
  return m ? Number(m[1]) : null;
};

/** AI SDK 4 o anterior usa el "data stream" (0:"texto"); el 5 y siguientes, el "UI message stream" (SSE). */
export function aiSdkLegacy(files: ServerFile[]) {
  try {
    const manifest = JSON.parse(files.find((file) => file.path === "package.json")?.content ?? "{}");
    const deps = { ...(manifest.dependencies ?? {}), ...(manifest.devDependencies ?? {}) } as Record<string, string>;
    const ai = major(deps["ai"]);
    if (ai !== null) return ai <= 4;
    const react = major(deps["@ai-sdk/react"] ?? deps["@ai-sdk/vue"] ?? deps["@ai-sdk/svelte"]);
    return react !== null && react <= 1;
  } catch {
    return false;
  }
}

function systemPrompt(code: string) {
  const m = code.match(/\bsystem\s*:\s*(["'`])((?:\\.|(?!\1)[\s\S])*)\1/);
  if (!m || (m[1] === "`" && m[2]!.includes("${"))) return "";
  try { return m[1] === "`" ? m[2]! : JSON.parse('"' + m[2]!.replace(/\\'/g, "'").replace(/"/g, '\\"').replace(/\n/g, "\\n") + '"'); }
  catch { return m[2]!; }
}

export function aiSdkConfig(files: ServerFile[]) {
  const systems: Record<string, string> = {};
  for (const route of serverRoutes(files)) {
    const code = files.find((file) => file.path.replace(/^\/+/, "") === route.file)?.content ?? "";
    if (/streamText|generateText|streamObject|toUIMessageStreamResponse|toDataStreamResponse|toTextStreamResponse|createUIMessageStream/.test(code)) systems[route.route] = systemPrompt(code);
  }
  const routes = new Set(["/api/chat", "/api/completion", ...Object.keys(systems)]);
  for (const file of files) {
    for (const m of file.content.matchAll(/\bapi\s*:\s*["'](\/[^"'?#]+)["']/g)) routes.add(m[1]!.replace(/\/+$/, ""));
  }
  return { routes: Array.from(routes), systems, legacy: aiSdkLegacy(files) };
}

/** Script para la vista previa / web publicada. Va antes del código de la web. */
export function aiSdkRuntimeScript(files: ServerFile[]) {
  if (!usesAiSdk(files)) return "";
  const config = JSON.stringify(aiSdkConfig(files)).replace(/</g, "\\u003c");
  return `<script data-depof="ai-sdk">(() => {
  if (window.__depofAiSdk || typeof window.fetch !== "function") return;
  window.__depofAiSdk = true;
  const CFG = ${config};
  const FREE_URL = "https://text.pollinations.ai/openai";
  const original = window.fetch.bind(window);
  const enc = new TextEncoder();
  const id = () => Math.random().toString(36).slice(2, 12);
  const routeOf = (input) => {
    try {
      const req = typeof Request !== "undefined" && input instanceof Request ? input : null;
      const url = new URL(req ? req.url : String(input), location.href);
      if (location.origin !== "null" && url.origin !== location.origin) return null;
      let path = url.pathname.replace(/\\/+$/, "");
      // Vista previa con URL real: /api/public/preview/<espacio>/api/chat → /api/chat
      path = path.replace(/^\\/api\\/public\\/preview\\/[^/]+(?=\\/api\\/)/, "");
      return CFG.routes.includes(path) ? path : null;
    } catch { return null; }
  };
  const textOf = (m) => typeof m.content === "string" ? m.content
    : Array.isArray(m.parts) ? m.parts.filter((p) => p && p.type === "text").map((p) => p.text).join("")
    : Array.isArray(m.content) ? m.content.filter((p) => p && p.type === "text").map((p) => p.text).join("") : "";
  function toMessages(route, body) {
    const out = [];
    const system = CFG.systems[route] || (typeof body.system === "string" ? body.system : "");
    if (system) out.push({ role: "system", content: system });
    if (Array.isArray(body.messages)) for (const m of body.messages) {
      const text = textOf(m || {});
      if (text && (m.role === "user" || m.role === "assistant" || m.role === "system")) out.push({ role: m.role, content: text });
    }
    else if (typeof body.prompt === "string") out.push({ role: "user", content: body.prompt });
    return out.slice(-40);
  }
  function stream(writeAll) {
    return new ReadableStream({ async start(controller) {
      const send = (line) => controller.enqueue(enc.encode(line));
      try { await writeAll(send); } catch (error) { if (error && error.name === "AbortError") { controller.close(); return; } send(CFG.legacy ? "3:" + JSON.stringify(String(error && error.message || error)) + "\\n" : "data: " + JSON.stringify({ type: "error", errorText: String(error && error.message || error) }) + "\\n\\n"); }
      controller.close();
    } });
  }
  async function free(route, bodyText, signal) {
    let body = {};
    try { body = JSON.parse(bodyText || "{}") || {}; } catch {}
    const messages = toMessages(route, body);
    const headers = CFG.legacy
      ? { "content-type": "text/plain; charset=utf-8", "x-vercel-ai-data-stream": "v1", "x-depof-ai": "free" }
      : { "content-type": "text/event-stream", "cache-control": "no-cache", "x-vercel-ai-ui-message-stream": "v1", "x-depof-ai": "free" };
    return new Response(stream(async (send) => {
      const messageId = "msg-" + id();
      const ev = (obj) => send("data: " + JSON.stringify(obj) + "\\n\\n");
      if (CFG.legacy) send("f:" + JSON.stringify({ messageId }) + "\\n"); else { ev({ type: "start", messageId }); ev({ type: "start-step" }); ev({ type: "text-start", id: "t0" }); }
      if (!messages.some((m) => m.role === "user")) throw new Error("No hay ningún mensaje para responder.");
      const res = await original(FREE_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: "openai-fast", messages, stream: true }), signal });
      if (!res.ok || !res.body) {
        let detail = "";
        try { const j = await res.json(); detail = (j && j.error && (j.error.message || j.error)) || ""; } catch {}
        throw new Error(res.status === 402 || res.status === 429 ? "El modelo gratis de Depof llegó a su límite por hoy en esta red. Publica con servidor y añade tu propia API key para no tener límite." : "El modelo gratis de Depof no respondió (" + res.status + "). " + detail);
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const data = line.startsWith("data:") ? line.slice(5).trim() : "";
          if (!data || data === "[DONE]") continue;
          let delta = "";
          try { const j = JSON.parse(data); delta = (j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content) || ""; } catch { continue; }
          if (!delta) continue;
          if (CFG.legacy) send("0:" + JSON.stringify(delta) + "\\n"); else ev({ type: "text-delta", id: "t0", delta });
        }
      }
      if (CFG.legacy) { const fin = { finishReason: "stop", usage: { promptTokens: 0, completionTokens: 0 } }; send("e:" + JSON.stringify({ ...fin, isContinued: false }) + "\\n"); send("d:" + JSON.stringify(fin) + "\\n"); }
      else { ev({ type: "text-end", id: "t0" }); ev({ type: "finish-step" }); ev({ type: "finish" }); send("data: [DONE]\\n\\n"); }
    }), { status: 200, headers });
  }
  window.fetch = async (input, init) => {
    const route = routeOf(input);
    const req = typeof Request !== "undefined" && input instanceof Request ? input : null;
    const method = String((init && init.method) || (req && req.method) || "GET").toUpperCase();
    if (!route || method !== "POST") return original(input, init);
    let bodyText = "";
    try { bodyText = init && typeof init.body === "string" ? init.body : req ? await req.clone().text() : init && init.body ? await new Response(init.body).text() : ""; } catch {}
    const signal = (init && init.signal) || (req && req.signal) || undefined;
    // Con servidor real (Node.js o Vercel) se usa la ruta de verdad.
    if (location.origin !== "null") {
      try {
        const real = await original(input, init && typeof init.body !== "string" && bodyText ? { ...init, body: bodyText } : init);
        const type = real.headers.get("content-type") || "";
        if (real.status !== 404 && real.status !== 405 && !/text\\/html/i.test(type)) return real;
      } catch (error) { if (error && error.name === "AbortError") throw error; }
    }
    return free(route, bodyText, signal);
  };
})();</script>`;
}
