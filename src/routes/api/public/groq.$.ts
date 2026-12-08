import { createFileRoute } from "@tanstack/react-router";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };

async function proxy(request: Request, splat: string) {
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!/^depof_[a-z0-9]{40}$/.test(token)) return new Response(JSON.stringify({ error: "Token de depof inválido" }), { status: 401, headers: cors });
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("space_secrets" as never).select("value").eq("token", token).maybeSingle();
  const key = (data as { value?: string } | null)?.value;
  if (!key) return new Response(JSON.stringify({ error: "Token de depof inválido" }), { status: 401, headers: cors });
  const res = await fetch(`https://api.groq.com/openai/v1/${splat}`, {
    method: request.method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: request.method === "GET" ? undefined : await request.text(),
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
