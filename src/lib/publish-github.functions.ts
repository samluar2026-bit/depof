import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const publishSpaceToGithub = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    spaceId: z.string().uuid(),
    userName: z.string().trim().min(1).max(100),
    repoName: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/),
  }).parse(input))
  .handler(async ({ data }) => {
    let stage = "iniciar la publicación";
    try {
      stage = "consultar los permisos del espacio";
      const { supabaseAdmin, getSupabaseServerConfig } = await import("@/integrations/supabase/client.server");
      const [{ data: space, error: spaceError }, { data: member, error: memberError }] = await Promise.all([
        supabaseAdmin.from("spaces").select("name, owner_name").eq("id", data.spaceId).maybeSingle(),
        supabaseAdmin.from("members").select("status").eq("space_id", data.spaceId).eq("user_name", data.userName).maybeSingle(),
      ]);
      if (spaceError) return { error: `Error al consultar el espacio: ${spaceError.message}` };
      if (memberError) return { error: `Error al consultar los permisos: ${memberError.message}` };
      if (!space || (space.owner_name !== data.userName && member?.status !== "approved")) {
        return { error: "No tienes permiso para publicar este espacio." };
      }

      stage = "leer los archivos del espacio";
      const { data: rows, error: filesError } = await supabaseAdmin
        .from("files")
        .select("path, is_folder, content")
        .eq("space_id", data.spaceId)
        .eq("is_folder", false)
        .order("path");
      if (filesError) return { error: `Error al leer los archivos: ${filesError.message}` };
      const files = (rows ?? []).map((file) => ({ path: file.path, content: file.content ?? "" }));
      if (!files.length) return { error: "Este espacio todavía no tiene archivos para publicar." };
      if (files.length > 40) return { error: "La publicación admite hasta 40 archivos por ahora." };
      const totalBytes = files.reduce((sum, file) => sum + new TextEncoder().encode(file.content).length, 0);
      if (totalBytes > 8 * 1024 * 1024) return { error: "Los archivos superan el límite de 8 MB." };

      const { serviceKey, supabaseUrl } = getSupabaseServerConfig();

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
  }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: space }, { data: member }] = await Promise.all([
      supabaseAdmin.from("spaces").select("owner_name").eq("id", data.spaceId).maybeSingle(),
      supabaseAdmin.from("members").select("status").eq("space_id", data.spaceId).eq("user_name", data.userName).maybeSingle(),
    ]);
    if (!space || (space.owner_name !== data.userName && member?.status !== "approved")) {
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
