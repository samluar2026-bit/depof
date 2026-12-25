import { createFileRoute } from "@tanstack/react-router";
import { GATEWAY_FN } from "@/lib/depofGateway";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, x-depof-task", "Access-Control-Allow-Methods": "POST, OPTIONS" };

// https://depof.lovable.app/v1/chat/completions → Edge Function depof-llm-gateway (cuotas y clave del proveedor allí).
async function forward(request: Request) {
  const headers = new Headers({ "Content-Type": "application/json" });
  const auth = request.headers.get("authorization"); if (auth) headers.set("Authorization", auth);
  const task = request.headers.get("x-depof-task"); if (task) headers.set("X-Depof-Task", task);
  const res = await fetch(`${GATEWAY_FN}/chat/completions`, { method: "POST", headers, body: await request.text() });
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
