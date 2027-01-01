import { createFileRoute } from "@tanstack/react-router";

// Recibe las visitas de las webs publicadas en Depof (/p/…). Sin IP, sin cookies: solo página, dispositivo y origen.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEVICES = new Set(["móvil", "tablet", "computadora"]);

export const Route = createFileRoute("/api/public/analytics")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        try {
          const text = await request.text();
          if (text.length > 2000) return new Response(null, { status: 413, headers: cors });
          const b = JSON.parse(text) as Record<string, unknown>;
          const space = String(b["space"] ?? "");
          if (!UUID.test(space)) return new Response(null, { status: 400, headers: cors });
          const path = String(b["path"] ?? "/").replace(/[^\p{L}\p{N}/._\-#?=&%]/gu, "").slice(0, 160) || "/";
          const device = DEVICES.has(String(b["device"])) ? String(b["device"]) : "computadora";
          const ref = String(b["ref"] ?? "").replace(/[^a-z0-9.\-]/gi, "").slice(0, 80);
          const { recordView } = await import("@/lib/depofAnalytics.server");
          await recordView(space, { path, device, ref, isNew: b["isNew"] === true });
          return new Response(null, { status: 204, headers: cors });
        } catch (e) {
          console.error("depof analytics", e);
          return new Response(null, { status: 204, headers: cors });
        }
      },
    },
  },
});
