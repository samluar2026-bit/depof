import { createFileRoute } from "@tanstack/react-router";
import { GATEWAY_FN } from "@/lib/depofGateway";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, OPTIONS" };

export const Route = createFileRoute("/v1/models")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: cors }),
      GET: async () => {
        const res = await fetch(`${GATEWAY_FN}/models`);
        return new Response(res.body, { status: res.status, headers: { ...cors, "Content-Type": "application/json" } });
      },
    },
  },
});
