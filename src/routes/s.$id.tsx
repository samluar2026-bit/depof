// Depof · Enlace para compartir: /s/<id del espacio> abre la web guardada del espacio.
import { createFileRoute } from "@tanstack/react-router";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/s/$id")({
  server: {
    handlers: {
      GET: ({ request, params }) => {
        const id = params.id ?? "";
        if (!UUID.test(id)) return new Response("Enlace de Depof no válido", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
        return Response.redirect(new URL(`/api/public/preview/${id}/`, request.url).toString(), 302);
      },
    },
  },
});
