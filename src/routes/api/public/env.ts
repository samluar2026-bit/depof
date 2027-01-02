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
        const action = typeof input["action"] === "string" ? input["action"] : "guardar";
        const spaceId = typeof input["space_id"] === "string" ? input["space_id"] : "";
        const userName = typeof input["user_name"] === "string" ? input["user_name"].trim() : "";
        const name = typeof input["name"] === "string" ? input["name"].trim() : "";
        const value = typeof input["value"] === "string" ? input["value"] : "";

        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(spaceId)) return json({ error: "Espacio no válido." }, 400);
        if (!userName || userName.length > 100) return json({ error: "Nombre de Depof no válido." }, 400);
        try {
          const { saveEnvVarOfficial } = await import("@/lib/env.functions");
          const { spaceRole, listEnv, deleteEnv } = await import("@/lib/env.server");

          // Lista solo nombres y fechas: nunca los valores.
          if (action === "listar") {
            const role = await spaceRole(spaceId, userName);
            if (role === "none") return json({ error: "Solo el dueño o un colaborador aprobado puede ver las variables." }, 403);
            const vars = (await listEnv(spaceId)).map((v) => ({ name: v.name, created_at: v.created_at }));
            return json({ ok: true, vars, owner: role === "owner" });
          }

          if (action === "eliminar") {
            if (await spaceRole(spaceId, userName) !== "owner") return json({ error: "Solo el dueño del espacio puede borrar variables." }, 403);
            const found = (await listEnv(spaceId)).find((v) => v.name === name);
            if (!found) return json({ error: `La variable ${name || "(sin nombre)"} no existe en este espacio.` }, 404);
            await deleteEnv(spaceId, found.id);
            return json({ ok: true, name, deleted: true });
          }

          if (action !== "crear" && action !== "guardar") return json({ error: "Acción no válida. Usa crear, guardar, listar o eliminar." }, 400);
          if (action === "crear") {
            if (await spaceRole(spaceId, userName) !== "owner") return json({ error: "Solo el dueño del espacio puede crear variables." }, 403);
            if ((await listEnv(spaceId)).some((v) => v.name === name)) return json({ error: `La variable ${name} ya existe. Usa guardar para cambiar su valor.` }, 409);
          }
          const result = await saveEnvVarOfficial({ spaceId, userName, name, value });
          if (result.error) return json({ error: result.error }, result.error.includes("Solo el dueño") ? 403 : 400);
          return json({ ok: true, name, created: action === "crear" });
        } catch {
          return json({ error: "Depof no pudo procesar la variable. Comprueba el espacio y vuelve a intentarlo." }, 500);
        }
      },
    },
  },
});
