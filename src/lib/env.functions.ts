import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ENV_MAX_VALUE, ENV_MAX_VARS, envNameError } from "./depofEnv";

const base = z.object({ spaceId: z.string().uuid(), userName: z.string().trim().min(1).max(100) });
const saveInput = base.extend({ name: z.string().trim().min(1).max(64), value: z.string().min(1).max(ENV_MAX_VALUE) });

// Lógica oficial compartida por la Server Function y el endpoint seguro usado por el MCP.
export async function saveEnvVarOfficial(data: z.infer<typeof saveInput>) {
  const { spaceRole, saveEnv, countEnv, listEnv } = await import('./env.server');
  if (await spaceRole(data.spaceId, data.userName) !== 'owner') return { error: 'Solo el dueño del espacio puede guardar variables.', id: null };
  const bad = envNameError(data.name);
  if (bad) return { error: bad, id: null };
  const exists = (await listEnv(data.spaceId)).some((v) => v.name === data.name);
  if (!exists && await countEnv(data.spaceId) >= ENV_MAX_VARS) return { error: `Máximo ${ENV_MAX_VARS} variables por espacio.`, id: null };
  try { return { error: null, id: await saveEnv(data.spaceId, data.name, data.value) }; }
  catch (e) { return { error: e instanceof Error ? e.message : 'No se pudo guardar.', id: null }; }
}

export const listEnvVars = createServerFn({ method: "POST" })
  .inputValidator((d) => base.parse(d))
  .handler(async ({ data }) => {
    const { spaceRole, listEnv } = await import("./env.server");
    const role = await spaceRole(data.spaceId, data.userName);
    if (role === "none") return { error: "Solo el dueño o un colaborador aprobado puede ver las variables.", vars: [], owner: false };
    return { error: null, vars: await listEnv(data.spaceId), owner: role === "owner" };
  });

export const saveEnvVar = createServerFn({ method: "POST" })
  .inputValidator((d) => saveInput.parse(d))
  .handler(async ({ data }) => saveEnvVarOfficial(data));

export const deleteEnvVar = createServerFn({ method: "POST" })
  .inputValidator((d) => base.extend({ id: z.string().regex(/^denv_[a-f0-9]{40}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { spaceRole, deleteEnv } = await import("./env.server");
    if (await spaceRole(data.spaceId, data.userName) !== "owner") return { error: "Solo el dueño del espacio puede borrar variables." };
    await deleteEnv(data.spaceId, data.id);
    return { error: null };
  });
