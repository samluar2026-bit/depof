import { createFileRoute } from "@tanstack/react-router";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// Lo llama depof-env.mjs dentro de la compilación de Vercel. Solo responde si el token OIDC está firmado por
// Vercel y su project_id es un proyecto que "Publicar con servidor" creó para este espacio.
export const Route = createFileRoute("/api/public/vercel-env")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
        const body = await request.json().catch(() => ({})) as { space?: string };
        const space = typeof body.space === "string" ? body.space : "";
        if (!/^[0-9a-f-]{36}$/i.test(space)) return json({ error: "Falta el espacio" }, 400);
        if (!token) return json({ error: "Falta el token OIDC de Vercel" }, 401);
        const { verifyVercelOidc } = await import("@/lib/vercelOidc.server");
        let claims;
        try { claims = await verifyVercelOidc(token); }
        catch (e) { return json({ error: `Token de Vercel no válido: ${e instanceof Error ? e.message : "error"}` }, 401); }
        const { allowedProjects, envValues } = await import("@/lib/env.server");
        const allowed = await allowedProjects(space);
        if (!claims.project_id || !allowed.includes(claims.project_id)) {
          return json({ error: "Este proyecto de Vercel todavía no está vinculado a este espacio de Depof." }, 409);
        }
        return json({ env: await envValues(space) });
      },
    },
  },
});
