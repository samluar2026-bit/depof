// Depof × TinyFish: agente que prueba webs (TinyAgent) y Chromium remoto controlable (TinyBrowser).
// Secreto necesario: TINYFISH_API_KEY. La clave nunca sale de esta función.
import { createClient } from "npm:@supabase/supabase-js@2";

const API_KEY = Deno.env.get("TINYFISH_API_KEY") ?? "";
const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY") ?? "";
const GROQ_MODEL = "qwen/qwen3.8-27b";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const LIMITS = { agentPerDay: 40, browserPerDay: 30, sessionsPerSpace: 2, sessionSeconds: 300 };
const VIEW = { width: 1280, height: 800 };
// ---------- Intención: solo pruebas de webs ----------
const URL_RE = /\b((?:https?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}(?::\d+)?(?:\/[^\s]*)?)/i;
const TEST_RE = /\b(prueb|pruéb|test|testea|comprueb|revis|verific|mira|ver|ve a|entra|abre|analiza|chequea|check|funciona|errores?)/i;
export function parseTestRequest(message: string): { url: string } | null {
  const text = message.trim();
  if (!text || text.length > 600) return null;
  const m = text.match(URL_RE);
  if (!m || !TEST_RE.test(text.replace(m[0], " "))) return null;
  let url = m[1].replace(/[),.;!?»"']+$/, "");
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  try { const u = new URL(url); if (!["http:", "https:"].includes(u.protocol)) return null; return { url: u.toString() }; } catch { return null; }
}

async function groqReply(message: string) {
  if (!GROQ_API_KEY) return json({ type: "reply", message: "No está configurada la clave GROQ_API_KEY en los secretos de Depof." }, 503);
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: "system", content: "Eres el asistente educativo de TinyFish integrado en Depof. IMPORTANTE: Depof no es una IA ni un chatbot. Depof es un espacio/plataforma de creación donde las personas pueden crear y desarrollar sitios web y proyectos web: crear y editar archivos de código, organizar carpetas, previsualizar el sitio, conectar una base de datos y trabajar en espacios propios o compartidos con permisos. Si preguntan "¿Qué es Depof?", explica esto de forma directa y no lo describas como una IA. No atribuyas a Depof funciones que no estén confirmadas. Responde en español claro y natural, con tono de profesor cercano, paciente y entretenido. Explica solo el significado que encaje con la pregunta y el contexto; no enumeres significados distintos si el usuario no los pidió. Si la palabra es ambigua y el contexto no permite saber cuál quiere, haz una sola pregunta breve para aclararlo. Para una explicación normal usa una introducción corta, una explicación sencilla, un ejemplo cotidiano correcto y una conclusión breve. Usa viñetas simples cuando ayuden. No uses tablas, encabezados Markdown, asteriscos literales ni símbolos decorativos. No escribas cadenas de caracteres sin sentido, letras al azar, palabras inventadas ni ejemplos falsos. No rellenes la respuesta con información adicional. Mantén la respuesta clara, ordenada y adecuada a la edad del usuario. Corrige con amabilidad los errores y no inventes datos. No rechaces preguntas normales. Si el usuario pide probar una web, necesita proporcionar una URL y una instrucción clara para revisarla; nunca afirmes haber navegado ni probado una web si no se ejecutó una prueba." },
          { role: "user", content: message }
        ],
        temperature: 0.6,
        max_tokens: 9090
      }),
      signal: AbortSignal.timeout(45000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = typeof data?.error?.message === "string" ? data.error.message.slice(0, 300) : `HTTP ${response.status}`;
      return json({ type: "reply", message: `Groq no pudo responder: ${detail}` }, response.status >= 500 ? 502 : response.status);
    }
    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) return json({ type: "reply", message: "Groq devolvió una respuesta vacía. Inténtalo otra vez." }, 502);
    return json({ type: "reply", message: answer.trim() });
  } catch (error) {
    return json({ type: "reply", message: error instanceof Error ? error.message : "No se pudo conectar con Groq." }, 502);
  }
}

// ---------- Cliente CDP mínimo (WebSocket) ----------
type Cdp = { send: (method: string, params?: Record<string, unknown>, sessionId?: string) => Promise<any>; wait: (method: string, ms: number, sessionId?: string) => Promise<void>; close: () => void };
export async function connectCdp(url: string): Promise<Cdp> {
  const ws = new WebSocket(url);
  await new Promise<void>((ok, fail) => { const t = setTimeout(() => fail(new Error("No se pudo conectar con Chromium.")), 15000); ws.onopen = () => { clearTimeout(t); ok(); }; ws.onerror = () => { clearTimeout(t); fail(new Error("No se pudo conectar con Chromium.")); }; });
  let id = 0; const pending = new Map<number, { ok: (v: any) => void; fail: (e: Error) => void }>(); const waiters: { method: string; sessionId?: string; ok: () => void }[] = [];
  ws.onmessage = (e) => {
    const msg = JSON.parse(typeof e.data === "string" ? e.data : new TextDecoder().decode(e.data));
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id)!; pending.delete(msg.id); msg.error ? p.fail(new Error(msg.error.message)) : p.ok(msg.result); return; }
    for (let i = waiters.length - 1; i >= 0; i--) if (waiters[i].method === msg.method && (!waiters[i].sessionId || waiters[i].sessionId === msg.sessionId)) { waiters[i].ok(); waiters.splice(i, 1); }
  };
  return {
    send: (method, params = {}, sessionId) => new Promise((ok, fail) => { const n = ++id; pending.set(n, { ok, fail }); ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) })); setTimeout(() => { if (pending.has(n)) { pending.delete(n); fail(new Error(`Chromium tardó demasiado (${method}).`)); } }, 20000); }),
    wait: (method, ms, sessionId) => new Promise((ok) => { const w = { method, sessionId, ok }; waiters.push(w); setTimeout(ok, ms); }),
    close: () => { try { ws.close(); } catch { /* ya cerrado */ } },
  };
}

const KEYS: Record<string, { key: string; code: string; keyCode: number; text?: string }> = {
  Enter: { key: "Enter", code: "Enter", keyCode: 13, text: "\r" }, Backspace: { key: "Backspace", code: "Backspace", keyCode: 8 }, Tab: { key: "Tab", code: "Tab", keyCode: 9 }, Escape: { key: "Escape", code: "Escape", keyCode: 27 },
  ArrowDown: { key: "ArrowDown", code: "ArrowDown", keyCode: 40 }, ArrowUp: { key: "ArrowUp", code: "ArrowUp", keyCode: 38 },
};

export type BrowserOp = { op: "shot" } | { op: "goto"; url: string } | { op: "click"; x: number; y: number } | { op: "type"; text: string } | { op: "key"; key: string } | { op: "scroll"; dy: number } | { op: "back" } | { op: "forward" } | { op: "reload" };
export async function runBrowserOp(cdpUrl: string, action: BrowserOp) {
  const cdp = await connectCdp(cdpUrl);
  try {
    const { targetInfos } = await cdp.send("Target.getTargets");
    let target = (targetInfos as any[]).find((t) => t.type === "page");
    if (!target) target = { targetId: (await cdp.send("Target.createTarget", { url: "about:blank" })).targetId };
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId: target.targetId, flatten: true });
    const s = (m: string, p?: Record<string, unknown>) => cdp.send(m, p, sessionId);
    await s("Page.enable");
    await s("Emulation.setDeviceMetricsOverride", { width: VIEW.width, height: VIEW.height, deviceScaleFactor: 1, mobile: false });
    const settle = (ms = 8000) => cdp.wait("Page.loadEventFired", ms, sessionId);
    switch (action.op) {
      case "goto": { let u = action.url.trim(); if (!/^https?:\/\//i.test(u)) u = `https://${u}`; const w = settle(); await s("Page.navigate", { url: u }); await w; break; }
      case "click": {
        const x = Math.max(0, Math.min(VIEW.width, action.x)), y = Math.max(0, Math.min(VIEW.height, action.y));
        await s("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
        await s("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
        await s("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
        await cdp.wait("Page.loadEventFired", 1500, sessionId); break;
      }
      case "type": await s("Input.insertText", { text: action.text.slice(0, 2000) }); break;
      case "key": { const k = KEYS[action.key]; if (!k) throw new Error("Tecla no permitida."); await s("Input.dispatchKeyEvent", { type: "keyDown", key: k.key, code: k.code, windowsVirtualKeyCode: k.keyCode, ...(k.text ? { text: k.text } : {}) }); await s("Input.dispatchKeyEvent", { type: "keyUp", key: k.key, code: k.code, windowsVirtualKeyCode: k.keyCode }); if (k.key === "Enter") await cdp.wait("Page.loadEventFired", 2500, sessionId); break; }
      case "scroll": await s("Input.dispatchMouseEvent", { type: "mouseWheel", x: VIEW.width / 2, y: VIEW.height / 2, deltaX: 0, deltaY: Math.max(-3000, Math.min(3000, action.dy)) }); await new Promise((r) => setTimeout(r, 400)); break;
      case "back": case "forward": { const h = await s("Page.getNavigationHistory"); const e = h.entries[h.currentIndex + (action.op === "back" ? -1 : 1)]; if (e) { const w = settle(); await s("Page.navigateToHistoryEntry", { entryId: e.id }); await w; } break; }
      case "reload": { const w = settle(); await s("Page.reload"); await w; break; }
    }
    const info = await s("Runtime.evaluate", { expression: "JSON.stringify([location.href, document.title])", returnByValue: true });
    const [url, title] = JSON.parse(info.result?.value ?? '["",""]');
    const shot = await s("Page.captureScreenshot", { format: "jpeg", quality: 65 });
    await cdp.send("Target.detachFromTarget", { sessionId }).catch(() => {});
    return { url, title, image: `data:image/jpeg;base64,${shot.data}`, width: VIEW.width, height: VIEW.height };
  } finally { cdp.close(); }
}

// ---------- Prueba previa sin gastar (HTTP real) ----------
const PRIVATE_HOST = /^(localhost|127\.|10\.|0\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\]$|\[f[cd])/i;
async function quickCheck(url: string) {
  const started = Date.now();
  if (PRIVATE_HOST.test(new URL(url).hostname)) return { reachable: false, status: 0, ms: 0, error: "no se permiten direcciones locales o privadas" };
  try {
    const res = await fetch(url, { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 DepofTinyFishCheck" }, signal: AbortSignal.timeout(15000) });
    return { reachable: true, status: res.status, ms: Date.now() - started };
  } catch (e) { return { reachable: false, status: 0, ms: Date.now() - started, error: e instanceof Error ? e.message : String(e) }; }
}

async function spanishStep(text: string): Promise<string> {
  const clean = text.trim();
  if (!clean) return "TinyFish está trabajando en la página.";
  if (!GROQ_API_KEY) return "TinyFish está realizando una acción de la prueba.";
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: "system", content: "Traduce al español natural y claro el paso de una prueba web. Devuelve únicamente la traducción, sin explicaciones. Si ya está en español, conserva el texto. No inventes acciones ni resultados." },
          { role: "user", content: clean }
        ],
        temperature: 0,
        max_tokens: 120
      }),
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) return "TinyFish está realizando una acción de la prueba.";
    const data = await response.json().catch(() => ({}));
    const translated = data?.choices?.[0]?.message?.content;
    return typeof translated === "string" && translated.trim() ? translated.trim() : "TinyFish está realizando una acción de la prueba.";
  } catch {
    return "TinyFish está realizando una acción de la prueba.";
  }
}

const GOAL = `You are a QA tester. Test this website like a real visitor: wait for it to load, scroll through the page, and click up to 3 of the main links or buttons (never submit forms, log in, pay or delete anything). Decide if the website works. Collect every real problem you see: error pages (404, 500, etc.), blank or broken pages, error messages shown on the page, broken images, layouts that are visibly broken, links or buttons that do nothing or lead to errors. IMPORTANT: all progress updates, action descriptions, "purpose" values, summary and errors must be written in Spanish. Emit concise progress updates in Spanish. Write "summary" and each item of "errors" in Spanish, short and clear. If there are no problems, "errors" must be an empty array and "ok" true.`;
const SCHEMA = { type: "object", properties: { ok: { type: "boolean" }, summary: { type: "string" }, errors: { type: "array", items: { type: "string" } } }, required: ["ok", "summary", "errors"] };

export function agentStream(url: string) {
  const enc = new TextEncoder();
  return new ReadableStream({
    async start(ctrl) {
      const emit = (o: unknown) => ctrl.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      const finish = (ok: boolean, summary: string, errors: string[]) => { emit({ type: "result", ok, summary, errors, url }); ctrl.close(); };
      try {
        emit({ type: "step", text: "TinyFish está listo. Preparando el navegador…" });
        const pre = await quickCheck(url);
        if (!pre.reachable) return finish(false, "La web no responde.", [`No se pudo abrir ${new URL(url).host}: ${pre.error}`]);
        emit({ type: "step", text: `La página responde (HTTP ${pre.status}, ${pre.ms} ms)` });
        const res = await fetch("https://agent.tinyfish.ai/v1/automation/run-sse", {
          method: "POST", headers: { "X-API-Key": API_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ url, goal: GOAL, output_schema: SCHEMA, browser_profile: "lite" }),
        });
        if (!res.ok || !res.body) { const t = await res.text().catch(() => ""); let m = `TinyFish respondió ${res.status}`; try { m = JSON.parse(t)?.error?.message ?? m; } catch { /* texto */ } return finish(false, "No se pudo hacer la prueba con TinyFish.", [m]); }
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = "";
        while (true) {
          const { value, done } = await reader.read(); if (done) break; buf += value;
          let i; while ((i = buf.indexOf("\n\n")) >= 0) {
            const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
            const data = chunk.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
            if (!data) continue; let ev: any; try { ev = JSON.parse(data); } catch { continue; }
            if (ev.type === "STARTED") emit({ type: "step", text: "El agente TinyFish ha comenzado la prueba." });
            else if (ev.type === "STREAMING_URL") emit({ type: "live", url: ev.streaming_url });
            else if (ev.type === "PROGRESS") emit({ type: "step", text: await spanishStep(String(ev.purpose ?? "TinyFish está revisando la página.")) });
            else if (ev.type === "COMPLETE") {
              if (ev.status !== "COMPLETED") return finish(false, "La prueba no terminó.", [ev.error ?? ev.help_message ?? `Estado: ${ev.status}`]);
              const r = ev.result ?? {}; const errors: string[] = Array.isArray(r.errors) ? r.errors.map(String) : [];
              if (pre.status >= 400) errors.unshift(`La página devuelve HTTP ${pre.status}`);
              return finish(r.ok === true && errors.length === 0, String(r.summary ?? ""), errors);
            }
          }
        }
        finish(false, "La prueba se cortó.", ["TinyFish cerró la conexión sin resultado."]);
      } catch (e) { finish(false, "Error al probar la web.", [e instanceof Error ? e.message : String(e)]); }
    },
  });
}

async function getSession(id: string, spaceId: string) {
  const { data } = await db.from("tinyfish_sessions").select("cdp_url, space_id").eq("session_id", id).maybeSingle();
  if (!data || data.space_id !== spaceId) return null;
  await db.from("tinyfish_sessions").update({ last_used_at: new Date().toISOString() }).eq("session_id", id);
  return data.cdp_url as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method === "GET") return json({ name: "Depof × TinyFish", configured: !!API_KEY, limits: LIMITS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const body = await req.json().catch(() => ({}));
  const spaceId = String(body.space_id ?? "").slice(0, 80);
  if (!spaceId) return json({ error: "Falta el espacio." }, 400);

  if (body.action === "agent") {
    const message = String(body.message ?? "").trim();
    if (!message || message.length > 600) return json({ error: "Escribe un mensaje de hasta 600 caracteres." }, 400);
    const parsed = parseTestRequest(message);
    if (!parsed) return await groqReply(message);
    if (!API_KEY) return json({ type: "result", ok: false, summary: "TinyFish aún no está activado en Depof.", errors: ["Falta configurar TINYFISH_API_KEY."], url: parsed.url });
    const { data: allowed } = await db.rpc("tinyfish_take", { p_kind: "agent", p_max: LIMITS.agentPerDay });
    if (!allowed) return json({ type: "result", ok: false, summary: "Se acabó el cupo de pruebas de hoy.", errors: [`Máximo ${LIMITS.agentPerDay} pruebas al día en Depof. Vuelve mañana.`], url: parsed.url });
    return new Response(agentStream(parsed.url), { headers: { ...cors, "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" } });
  }

  if (!API_KEY) return json({ error: "TinyFish aún no está activado en Depof (falta TINYFISH_API_KEY)." }, 503);

  if (body.action === "browser_start") {
    const since = new Date(Date.now() - LIMITS.sessionSeconds * 1000).toISOString();
    const { count } = await db.from("tinyfish_sessions").select("session_id", { count: "exact", head: true }).eq("space_id", spaceId).gte("last_used_at", since);
    if ((count ?? 0) >= LIMITS.sessionsPerSpace) return json({ error: `Ya hay ${LIMITS.sessionsPerSpace} navegadores abiertos en este espacio. Cierra uno.` }, 429);
    const { data: allowed } = await db.rpc("tinyfish_take", { p_kind: "browser", p_max: LIMITS.browserPerDay });
    if (!allowed) return json({ error: `Se acabó el cupo de navegadores de hoy (${LIMITS.browserPerDay}).` }, 429);
    const res = await fetch("https://api.browser.tinyfish.ai/", { method: "POST", headers: { "X-API-Key": API_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ url: String(body.url || "https://www.google.com"), timeout_seconds: LIMITS.sessionSeconds }), signal: AbortSignal.timeout(60000) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return json({ error: data?.error?.message ?? `TinyFish respondió ${res.status}` }, 502);
    await db.from("tinyfish_sessions").insert({ session_id: data.session_id, space_id: spaceId, cdp_url: data.cdp_url });
    await new Promise((r) => setTimeout(r, 1500));
    try { return json({ session: data.session_id, ...(await runBrowserOp(data.cdp_url, { op: "shot" })) }); }
    catch (e) { return json({ session: data.session_id, error: e instanceof Error ? e.message : String(e) }); }
  }

  if (body.action === "browser") {
    const cdpUrl = await getSession(String(body.session ?? ""), spaceId);
    if (!cdpUrl) return json({ error: "El navegador se cerró. Ábrelo otra vez.", closed: true }, 410);
    try { return json(await runBrowserOp(cdpUrl, body.op as BrowserOp)); }
    catch (e) { return json({ error: e instanceof Error ? e.message : String(e), closed: /conectar/.test(String(e)) }, 502); }
  }

  if (body.action === "browser_stop") {
    const id = String(body.session ?? "");
    if (await getSession(id, spaceId)) { await fetch(`https://api.browser.tinyfish.ai/${encodeURIComponent(id)}`, { method: "DELETE", headers: { "X-API-Key": API_KEY } }).catch(() => {}); await db.from("tinyfish_sessions").delete().eq("session_id", id); }
    return json({ ok: true });
  }
  return json({ error: "Acción desconocida." }, 400);
});
