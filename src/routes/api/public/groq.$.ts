import { createHash } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };

async function proxy(request: Request, splat: string) {
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!/^depof_[a-z0-9]{40}$/.test(token)) return new Response(JSON.stringify({ error: "Token de depof inválido" }), { status: 401, headers: cors });
  const supabaseAdmin = (await import("@/lib/officialDb.server")).getOfficialDb();
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { data: key, error } = await (supabaseAdmin as any).rpc("depof_decrypt_secret_by_token", { p_token_hash: tokenHash });
  if (error || typeof key !== "string" || !key) return new Response(JSON.stringify({ error: "Token de depof inválido" }), { status: 401, headers: cors });
  const res = await fetch(`https://api.groq.com/openai/v1/${splat}`, {
    method: request.method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: request.method === "GET" ? null : await request.text(),
  });
  return new Response(res.body, { status: res.status, headers: { ...cors, "Content-Type": res.headers.get("content-type") ?? "application/json" } });
}

export const Route = createFileRoute("/api/public/groq/$")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: cors }),
      GET: ({ request, params }) => proxy(request, params._splat ?? ""),
      POST: ({ request, params }) => proxy(request, params._splat ?? ""),
    },
  },
});
