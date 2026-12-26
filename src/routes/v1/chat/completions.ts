import { createFileRoute } from "@tanstack/react-router";
import { GATEWAY_FN } from "@/lib/depofGateway";
import { POLLINATIONS_TEXT, allowExternal, clientIp, externalModel, isExternalModel } from "@/lib/pollinations";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, x-depof-task", "Access-Control-Allow-Methods": "POST, OPTIONS" };
type ChatBody = { model?: unknown; messages?: unknown; max_completion_tokens?: unknown; [k: string]: unknown };
const jerr = (message: string, status: number, code: string) => new Response(JSON.stringify({ error: { message, code, type: "depof_gateway" } }), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Modelos externos sin API key (pollinations/*): no necesitan clave dgw_.
async function external(request: Request, body: ChatBody) {
  const m = externalModel(body.model);
  if (!m || m.kind !== "texto") return jerr("Ese modelo externo no genera texto. Usa /v1/images/generations para imágenes.", 400, "model_unavailable");
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 200) return jerr("messages debe tener entre 1 y 200 mensajes.", 400, "bad_messages");
  if (!allowExternal(clientIp(request), 10)) return jerr("Modelos gratis sin clave: máximo 10 peticiones por minuto. Espera un momento.", 429, "rate_limited");
  const payload = { ...body, model: m.upstream };
  delete payload.max_completion_tokens;
  const res = await fetch(POLLINATIONS_TEXT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(120_000) }).catch((e) => e as Error);
  if (res instanceof Error) return jerr("El modelo externo tardó demasiado en responder.", 504, "timeout");
  if (res.status === 429) return jerr("Pollinations está limitando las peticiones gratis. Prueba en unos segundos.", 429, "upstream_rate_limited");
  return new Response(res.body, { status: res.status, headers: { ...cors, "Content-Type": res.headers.get("content-type") ?? "application/json", "X-Depof-Provider": "pollinations" } });
}

// https://depof.lovable.app/v1/chat/completions → Edge Function depof-llm-gateway (cuotas y clave del proveedor allí).
async function forward(request: Request) {
  const text = await request.text();
  if (text.length > 4_000_000) return jerr("La solicitud supera 4 MB.", 413, "too_large");
  let parsed: ChatBody | null = null;
  try { parsed = JSON.parse(text); } catch { /* lo valida el Gateway */ }
  if (parsed && isExternalModel(parsed.model)) return external(request, parsed);
  const headers = new Headers({ "Content-Type": "application/json" });
  const auth = request.headers.get("authorization"); if (auth) headers.set("Authorization", auth);
  const task = request.headers.get("x-depof-task"); if (task) headers.set("X-Depof-Task", task);
  const res = await fetch(`${GATEWAY_FN}/chat/completions`, { method: "POST", headers, body: text });
  return new Response(res.body, { status: res.status, headers: { ...cors, "Content-Type": res.headers.get("content-type") ?? "application/json" } });
}

export const Route = createFileRoute("/v1/chat/completions")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: cors }),
      POST: ({ request }) => forward(request),
    },
  },
});
