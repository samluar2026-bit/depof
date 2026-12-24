// Depof Indexea: endpoint que usa el panel "Indexea" de cada espacio.
// La lógica vive en src/lib/depofIndex.server.ts (solo servidor).
import { createFileRoute } from "@tanstack/react-router";

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

export const Route = createFileRoute("/api/public/indexea")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleIndexea, HttpError } = await import("@/lib/depofIndex.server");
        try {
          const body = await request.json().catch(() => ({}));
          return reply(await handleIndexea(body));
        } catch (e) {
          if (e instanceof HttpError) return reply({ error: e.message }, e.status);
          return reply({ error: "No se pudo procesar la solicitud de indexación." }, 500);
        }
      },
    },
  },
});
