// Depof · Marca de agua de un espacio.
// GET  ?space_id=…  → la marca de agua que debe verse (la usan la vista previa, /p y las webs
//                     publicadas con servidor o Netlify, por eso permite CORS).
// POST { space_id, user_name, text?, icon?, hidden?, reset? } → la guarda (Plan Pro del dueño).
import { createFileRoute } from "@tanstack/react-router";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const reply = (body: unknown, status = 200, cors = false) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...(cors ? CORS : {}) } });

export const Route = createFileRoute("/api/public/watermark")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async ({ request }) => {
        const { getWatermark, HttpError } = await import("@/lib/depofWatermark.server");
        try {
          const spaceId = new URL(request.url).searchParams.get("space_id") ?? "";
          return reply(await getWatermark(spaceId), 200, true);
        } catch (e) {
          if (e instanceof HttpError) return reply({ error: e.message }, e.status, true);
          return reply({ error: "No se pudo leer la marca de agua." }, 500, true);
        }
      },
      POST: async ({ request }) => {
        const { saveWatermark, HttpError } = await import("@/lib/depofWatermark.server");
        try {
          const body = await request.json().catch(() => ({}));
          return reply(await saveWatermark(body && typeof body === "object" ? body : {}));
        } catch (e) {
          if (e instanceof HttpError) return reply({ error: e.message }, e.status);
          return reply({ error: "No se pudo guardar la marca de agua." }, 500);
        }
      },
    },
  },
});
