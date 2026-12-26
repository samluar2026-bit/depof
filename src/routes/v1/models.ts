import { createFileRoute } from "@tanstack/react-router";
import { GATEWAY_FN } from "@/lib/depofGateway";
import { EXTERNAL_MODELS } from "@/lib/pollinations";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, OPTIONS" };

export const Route = createFileRoute("/v1/models")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: cors }),
      GET: async () => {
        let data: unknown[] = [];
        try { const res = await fetch(`${GATEWAY_FN}/models`); if (res.ok) data = (await res.json())?.data ?? []; } catch { /* sigue con los externos */ }
        const external = EXTERNAL_MODELS.filter((m) => m.available).map((m) => ({ id: m.id, object: "model", owned_by: "pollinations", created: 0, type: m.kind, tags: m.tags, requires_key: false }));
        return new Response(JSON.stringify({ object: "list", data: [...data, ...external] }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
      },
    },
  },
});
