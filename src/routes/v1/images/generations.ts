import { createFileRoute } from "@tanstack/react-router";
import { GATEWAY_FN } from "@/lib/depofGateway";
import { allowExternal, clientIp, externalModel, imageUrl, isExternalModel } from "@/lib/pollinations";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const err = (message: string, status: number, code: string) => json({ error: { message, code, type: "depof_gateway" } }, status);

// https://depof.lovable.app/v1/images/generations — compatible con OpenAI, modelos de imagen sin API key.
async function generate(request: Request) {
  let body: { model?: unknown; prompt?: unknown; n?: unknown; size?: unknown; seed?: unknown; response_format?: unknown };
  try { body = await request.json(); } catch { return err("El cuerpo debe ser JSON.", 400, "bad_json"); }
  // Con clave dgw_ (y sin modelo pollinations/*): el Gateway usa el modelo de imagen de esa clave (Gemini).
  const auth = request.headers.get("authorization");
  if (auth && /^Bearer\s+dgw_/i.test(auth) && !isExternalModel(body.model)) {
    const res = await fetch(`${GATEWAY_FN}/images/generations`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: auth }, body: JSON.stringify(body) });
    return new Response(res.body, { status: res.status, headers: { ...cors, "Content-Type": res.headers.get("content-type") ?? "application/json" } });
  }
  const m = externalModel(body.model ?? "pollinations/sana");
  if (!m || m.kind !== "imagen") return err("Modelo de imagen no disponible. Usa pollinations/sana sin clave, o tu clave dgw_ de un modelo «Genera imágenes» (Authorization: Bearer dgw_...).", 400, "model_unavailable");
  const prompt = String(body.prompt ?? "").trim();
  if (!prompt) return err("Falta prompt.", 400, "missing_prompt");
  const n = Math.min(Math.max(Math.round(Number(body.n ?? 1)) || 1, 1), 4);
  const [w, h] = String(body.size ?? "768x768").split("x").map(Number);
  const baseSeed = Number.isFinite(Number(body.seed)) ? Number(body.seed) : Math.floor(Math.random() * 1_000_000);
  const urls = Array.from({ length: n }, (_, i) => imageUrl(prompt, { width: w, height: h, seed: baseSeed + i, model: m.upstream }));
  if (body.response_format !== "b64_json") return json({ created: Math.floor(Date.now() / 1000), model: m.id, data: urls.map((url) => ({ url, revised_prompt: prompt })) });
  if (!allowExternal(clientIp(request), 4)) return err("Imágenes gratis en base64: máximo 4 por minuto. Usa response_format url para más.", 429, "rate_limited");
  const data = [];
  for (const url of urls) {
    const res = await fetch(url, { signal: AbortSignal.timeout(90_000) }).catch((e) => e as Error);
    if (res instanceof Error || !res.ok) return err(res instanceof Error ? "La imagen tardó demasiado." : `Pollinations respondió ${res.status}. Prueba en unos segundos.`, res instanceof Error ? 504 : 502, "upstream_error");
    const buf = new Uint8Array(await res.arrayBuffer()); let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    data.push({ b64_json: btoa(bin), revised_prompt: prompt });
  }
  return json({ created: Math.floor(Date.now() / 1000), model: m.id, data });
}

export const Route = createFileRoute("/v1/images/generations")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: cors }),
      POST: ({ request }) => generate(request),
    },
  },
});
