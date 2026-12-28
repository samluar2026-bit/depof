// Probador de API de Depof: envía la petición HTTP desde el servidor (sin problemas de CORS) y devuelve la respuesta.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";


export type ProbeResult = {
  ok: boolean; error?: string; status?: number; statusText?: string; ms: number;
  headers?: [string, string][]; body?: string; size?: number; truncated?: boolean; finalUrl?: string; redirects?: string[];
};

const probeInput = z.object({
  url: z.string().trim().min(1).max(4000),
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]),
  headers: z.array(z.tuple([z.string().max(200), z.string().max(8000)])).max(40),
  body: z.string().max(1024 * 1024).optional(),
});
export type ProbeInput = z.infer<typeof probeInput>;

export const httpProbe = createServerFn({ method: "POST" })
  .inputValidator((d) => probeInput.parse(d))
  .handler(async ({ data }): Promise<ProbeResult> => (await import("@/lib/httpProbe.server")).runProbe(data));
