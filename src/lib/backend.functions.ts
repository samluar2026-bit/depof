import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Panel «Backend de Depof» de Publicar con servidor. Conectar es opcional y solo lo hace el dueño.
const base = z.object({ spaceId: z.string().uuid(), userName: z.string().trim().min(1).max(100) });

export const backendStatus = createServerFn({ method: "POST" })
  .inputValidator((d) => base.parse(d))
  .handler(async ({ data }) => {
    try {
      const { spaceRole } = await import("./env.server");
      const role = await spaceRole(data.spaceId, data.userName);
      if (role === "none") return { error: "Solo el dueño o un colaborador aprobado puede verlo.", connected: false, owner: false };
      const { backendConnected } = await import("./depofBackend.server");
      return { error: null, connected: await backendConnected(data.spaceId), owner: role === "owner" };
    } catch (e) { return { error: e instanceof Error ? e.message : "No se pudo consultar el backend.", connected: false, owner: false }; }
  });

export const setBackendConnection = createServerFn({ method: "POST" })
  .inputValidator((d) => base.extend({ connect: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    try {
      const { spaceRole } = await import("./env.server");
      if (await spaceRole(data.spaceId, data.userName) !== "owner") return { error: "Solo el dueño del espacio puede conectar o quitar el backend.", connected: false };
      const server = await import("./depofBackend.server");
      if (data.connect) await server.connectBackend(data.spaceId); else await server.disconnectBackend(data.spaceId);
      return { error: null, connected: data.connect };
    } catch (e) { return { error: e instanceof Error ? e.message : "No se pudo cambiar el backend.", connected: !data.connect }; }
  });
