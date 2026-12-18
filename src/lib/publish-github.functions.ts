import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const accessSnapshotSchema = z.object({
  space: z.object({
    id: z.string().uuid(),
    name: z.string().trim().min(1).max(200),
    owner_name: z.string().trim().min(1).max(100),
  }),
  members: z.array(z.object({
    user_name: z.string().trim().min(1).max(100),
    status: z.string().trim().min(1).max(40),
  })).max(500),
});

const publishSnapshotSchema = accessSnapshotSchema.extend({
  files: z.array(z.object({
    path: z.string().trim().min(1).max(1000),
    is_folder: z.boolean(),
    content: z.string().nullable(),
  })).max(500),
});

function canPublish(snapshot: z.infer<typeof accessSnapshotSchema>, spaceId: string, userName: string) {
  return snapshot.space.id === spaceId && (
    snapshot.space.owner_name === userName ||
    snapshot.members.some((member) => member.user_name === userName && member.status === "approved")
  );
}

export const publishSpaceToGithub = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    spaceId: z.string().uuid(),
    userName: z.string().trim().min(1).max(100),
    repoName: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/),
    snapshot: publishSnapshotSchema,
  }).parse(input))
  .handler(async ({ data }) => {
    let stage = "iniciar la publicación";
    try {
      stage = "validar los permisos locales del espacio";
      const { snapshot } = data;
      if (!canPublish(snapshot, data.spaceId, data.userName)) {
        return { error: "No tienes permiso para publicar este espacio." };
      }
      const space = snapshot.space;

      stage = "leer los archivos del espacio";
      const files = snapshot.files
        .filter((file) => !file.is_folder)
        .map((file) => ({ path: file.path, content: file.content ?? "" }));
      if (!files.length) return { error: "Este espacio todavía no tiene archivos para publicar." };
      if (files.length > 40) return { error: "La publicación admite hasta 40 archivos por ahora." };
      const totalBytes = files.reduce((sum, file) => sum + new TextEncoder().encode(file.content).length, 0);
      if (totalBytes > 8 * 1024 * 1024) return { error: "Los archivos superan el límite de 8 MB." };

      const { serviceKey, supabaseUrl } = (await import("@/integrations/supabase/client.server")).getSupabaseServerConfig();

      stage = "llamar a la función depof-github de Supabase";
      const response = await fetch(`${supabaseUrl}/functions/v1/depof-github`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: serviceKey },
        body: JSON.stringify({
          repoName: data.repoName,
          description: `Web creada en Depof: ${space.name}`,
          private: true,
          files,
        }),
      });
      const responseText = await response.text();
      let result: Record<string, unknown> = {};
      try {
        result = JSON.parse(responseText) as Record<string, unknown>;
      } catch {
        // Conserva el texto original para mostrar respuestas HTTP que no sean JSON.
      }
      if (!response.ok) {
        const detail = typeof result.error === "string" ? result.error : responseText.slice(0, 1200);
        let supabaseProject = "desconocido";
        try {
          const hostname = new URL(supabaseUrl).hostname;
          supabaseProject = hostname.endsWith(".supabase.co")
            ? hostname.slice(0, -".supabase.co".length)
            : hostname;
        } catch {
          // No expongas la URL de configuración si no se puede interpretar.
        }
        return { error: `Supabase depof-github respondió HTTP ${response.status} (${response.statusText}) en el proyecto ${supabaseProject}. ${detail || "La respuesta llegó vacía."}` };
      }
      return {
        repository: result.repository as string,
        url: result.url as string,
        filesUploaded: result.files_uploaded as number,
      };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return { error: `Error real al ${stage}: ${detail}` };
    }
  });


export const connectGithubRepoToVercel = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    spaceId: z.string().uuid(),
    userName: z.string().trim().min(1).max(100),
    repository: z.string().trim().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/),
    projectName: z.string().trim().min(1).max(100).regex(/^[a-z0-9][a-z0-9-]*$/),
    snapshot: accessSnapshotSchema,
  }).parse(input))
  .handler(async ({ data }) => {
    if (!canPublish(data.snapshot, data.spaceId, data.userName)) {
      return { error: "No tienes permiso para conectar este espacio con Vercel." };
    }

    const { getSupabaseServerConfig } = await import("@/integrations/supabase/client.server");
    const { serviceKey, supabaseUrl } = getSupabaseServerConfig();

    const response = await fetch(`${supabaseUrl}/functions/v1/vercel-connect`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: serviceKey },
      body: JSON.stringify({
        action: "create_project",
        repository: data.repository,
        projectName: data.projectName,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { error: result?.error || `No se pudo conectar Vercel (HTTP ${response.status}).` };
    return {
      projectName: result.projectName as string,
      projectId: result.projectId as string,
      dashboardUrl: result.dashboardUrl as string,
      note: result.note as string,
      alreadyExists: !!result.alreadyExists,
    };
  });


export const getVercelDeploymentStatus = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    spaceId: z.string().uuid(),
    userName: z.string().trim().min(1).max(100),
    projectId: z.string().trim().min(1).max(200),
    startedAt: z.number().int().positive(),
    snapshot: accessSnapshotSchema,
  }).parse(input))
  .handler(async ({ data }) => {
    if (!canPublish(data.snapshot, data.spaceId, data.userName)) return { error: "No tienes permiso para consultar esta publicación." };
    const { getSupabaseServerConfig } = await import("@/integrations/supabase/client.server");
    const { serviceKey, supabaseUrl } = getSupabaseServerConfig();
    const response = await fetch(`${supabaseUrl}/functions/v1/vercel-connect`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: serviceKey },
      body: JSON.stringify({ action: "deployment_status", projectId: data.projectId, startedAt: data.startedAt }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { error: result?.error || `No se pudo consultar el despliegue (HTTP ${response.status}).` };
    return { state: result.state as string, url: result.url as string | undefined, errorMessage: result.errorMessage as string | undefined };
  });
