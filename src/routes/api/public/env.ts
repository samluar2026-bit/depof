import { createFileRoute } from "@tanstack/react-router";


const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

export const Route = createFileRoute("/api/public/env")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown;
        try { body = await request.json(); }
        catch { return json({ error: "Petición no válida." }, 400); }

        const input = body as Record<string, unknown>;
        const spaceId = typeof input.space_id === "string" ? input.space_id : "";
        const userName = typeof input.user_name === "string" ? input.user_name.trim() : "";
        const name = typeof input.name === "string" ? input.name.trim() : "";
        const value = typeof input.value === "string" ? input.value : "";

        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(spaceId)) return json({ error: "Espacio no válido." }, 400);
        if (!userName || userName.length > 100) return json({ error: "Nombre de Depof no válido." }, 400);
        try {
          const { saveEnvVarOfficial } = await import("@/lib/env.functions");
          const result = await saveEnvVarOfficial({ spaceId, userName, name, value });
          if (result.error) return json({ error: result.error }, result.error.includes("Solo el dueño") ? 403 : 400);
          return json({ ok: true, name });
        } catch {
          return json({ error: "Depof no pudo guardar la variable. Comprueba el espacio y vuelve a intentarlo." }, 500);
        }
      },
    },
  },
});
