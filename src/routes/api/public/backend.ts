import { createFileRoute } from "@tanstack/react-router";

// Backend propio de Depof (ver src/lib/depofBackend.ts). Lo llaman las webs de «Publicar con servidor»
// desde SU servidor con la clave del espacio (Authorization: Bearer dbk_…) y la cabecera x-depof-space.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, x-depof-space, x-depof-from",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

export const Route = createFileRoute("/api/public/backend")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      GET: async () => json({ name: "Backend de Depof", docs: "POST { action } con Authorization: Bearer <DEPOF_BACKEND_KEY> y x-depof-space: <id del espacio>" }),
      POST: async ({ request }) => {
        const { BACKEND_ACTIONS } = await import("@/lib/depofBackend");
        const { BackendError, runBackend, verifyBackendKey } = await import("@/lib/depofBackend.server");
        try {
          const key = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
          const space = (request.headers.get("x-depof-space") ?? "").trim();
          const browser = request.headers.get("x-depof-from") === "browser";
          const text = await request.text();
          if (text.length > 200_000) return json({ error: "Petición demasiado grande." }, 413);
          const body = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
          const action = body["action"];
          if (typeof action !== "string" || !(BACKEND_ACTIONS as readonly string[]).includes(action)) return json({ error: "Acción desconocida.", actions: BACKEND_ACTIONS }, 400);
          await verifyBackendKey(space, key);
          return json({ data: await runBackend(space, action as never, body, browser) });
        } catch (e) {
          if (e instanceof BackendError) return json({ error: e.message }, e.status);
          if (e instanceof SyntaxError) return json({ error: "El cuerpo no es JSON válido." }, 400);
          console.error("depof backend", e);
          return json({ error: "Error interno del backend de Depof." }, 500);
        }
      },
    },
  },
});
