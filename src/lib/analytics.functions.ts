import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Panel «Analytics»: lo ven el dueño y los colaboradores aprobados.
export const analyticsReport = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ spaceId: z.string().uuid(), userName: z.string().trim().min(1).max(100), days: z.number().int().min(1).max(365) }).parse(d))
  .handler(async ({ data }) => {
    try {
      const { spaceRole } = await import("./env.server");
      if (await spaceRole(data.spaceId, data.userName) === "none") return { error: "Solo el dueño o un colaborador aprobado puede ver el analytics.", report: null };
      const { readReport } = await import("./depofAnalytics.server");
      return { error: null, report: await readReport(data.spaceId, data.days) };
    } catch (e) { return { error: e instanceof Error ? e.message : "No se pudo leer el analytics.", report: null }; }
  });
