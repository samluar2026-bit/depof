import { createFileRoute } from "@tanstack/react-router";
import { ENV_MAX_VARS, ENV_MAX_VALUE, envNameError } from "@/lib/depofEnv";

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
        if (value.length < 1 || value.length > ENV_MAX_VALUE) return json({ error: `El valor debe tener entre 1 y ${ENV_MAX_VALUE} caracteres.` }, 400);

        const badName = envNameError(name);
        if (badName) return json({ error: badName }, 400);

        try {
          const { spaceRole, saveEnv, countEnv, listEnv } = await import("@/lib/env.server");
          if (await spaceRole(spaceId, userName) !== "owner") return json({ error: "Solo el dueño del espacio puede guardar variables." }, 403);

          const exists = (await listEnv(spaceId)).some((item) => item.name === name);
          if (!exists && await countEnv(spaceId) >= ENV_MAX_VARS) return json({ error: `Máximo ${ENV_MAX_VARS} variables por espacio.` }, 400);

          await saveEnv(spaceId, name, value);
          return json({ ok: true, name });
        } catch {
          return json({ error: "Depof no pudo guardar la variable. Comprueba el espacio y vuelve a intentarlo." }, 500);
        }
      },
    },
  },
});
