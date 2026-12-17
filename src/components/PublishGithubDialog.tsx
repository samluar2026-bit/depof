import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Github, Loader2, ExternalLink } from "lucide-react";
import { connectGithubRepoToVercel, publishSpaceToGithub } from "@/lib/publish-github.functions";

type LocalPublishAccess = {
  space: { id: string; name: string; owner_name: string };
  members: { user_name: string; status: string }[];
};

type LocalPublishSnapshot = LocalPublishAccess & {
  files: { path: string; is_folder: boolean; content: string | null }[];
};

function readLocalPublishAccess(spaceId: string): LocalPublishAccess | null {
  try {
    const raw = localStorage.getItem(`depof:publish-server:${spaceId}`);
    if (!raw) return null;
    const value = JSON.parse(raw) as LocalPublishAccess;
    if (value?.space?.id !== spaceId || !Array.isArray(value.members)) return null;
    return value;
  } catch {
    return null;
  }
}

async function loadLocalPublishSnapshot(spaceId: string): Promise<LocalPublishSnapshot> {
  const [spaceResult, membersResult, filesResult] = await Promise.all([
    supabase.from("spaces").select("id, name, owner_name").eq("id", spaceId).maybeSingle(),
    supabase.from("members").select("user_name, status").eq("space_id", spaceId),
    supabase.from("files").select("path, is_folder, content").eq("space_id", spaceId).order("path"),
  ]);

  let access: LocalPublishAccess | null = null;
  if (!spaceResult.error && spaceResult.data && !membersResult.error) {
    access = { space: spaceResult.data, members: membersResult.data ?? [] };
    try {
      localStorage.setItem(`depof:publish-server:${spaceId}`, JSON.stringify(access));
    } catch {
      // El acceso sigue disponible durante esta publicación aunque el almacenamiento local esté lleno.
    }
  } else {
    access = readLocalPublishAccess(spaceId);
  }

  if (!access) {
    const detail = spaceResult.error?.message || membersResult.error?.message || "No hay una copia local del espacio.";
    throw new Error(`No se pudieron recuperar los datos locales del espacio: ${detail}`);
  }
  if (filesResult.error) throw new Error(`No se pudieron leer los archivos del espacio: ${filesResult.error.message}`);
  return { ...access, files: filesResult.data ?? [] };
}

export function PublishGithubDialog({ spaceId, spaceName, userName, onClose }: {
  spaceId: string;
  spaceName: string;
  userName: string;
  onClose: () => void;
}) {
  const [repoName, setRepoName] = useState(spaceName.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "depof-project");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ repository: string; url: string; filesUploaded: number } | null>(null);
  const [vercelLoading, setVercelLoading] = useState(false);
  const [vercelError, setVercelError] = useState("");
  const [vercelProject, setVercelProject] = useState<{ projectName: string; dashboardUrl: string; note: string } | null>(null);
  const [publishSnapshot, setPublishSnapshot] = useState<LocalPublishSnapshot | null>(null);
  const publish = useServerFn(publishSpaceToGithub);
  const connectVercel = useServerFn(connectGithubRepoToVercel);


  const handleConnectVercel = async () => {
    if (!result) return;
    setVercelError("");
    setVercelLoading(true);
    try {
      const projectName = result.repository.split("/").pop()!.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "depof-project";
      const snapshot = publishSnapshot ?? await loadLocalPublishSnapshot(spaceId);
      setPublishSnapshot(snapshot);
      const response = await connectVercel({ data: { spaceId, userName, repository: result.repository, projectName, snapshot } });
      if ("error" in response) setVercelError(response.error);
      else setVercelProject({ projectName: response.projectName, dashboardUrl: response.dashboardUrl, note: response.note });
    } catch (err) {
      setVercelError(err instanceof Error ? err.message : "No se pudo conectar con Vercel.");
    } finally {
      setVercelLoading(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const snapshot = await loadLocalPublishSnapshot(spaceId);
      setPublishSnapshot(snapshot);
      const response = await publish({ data: { spaceId, userName, repoName, snapshot } });
      if ("error" in response) setError(response.error);
      else if (response.url) setResult({ repository: response.repository, url: response.url, filesUploaded: response.filesUploaded });
      else setError("GitHub no devolvió el enlace del repositorio.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar la publicación.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !loading) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Github className="size-5" />Publicar con servidor</DialogTitle>
          <DialogDescription>Crea un repositorio independiente en la cuenta central de GitHub y sube los archivos de este espacio.</DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="space-y-3">
            <p className="text-sm">Repositorio creado: <b>{result.repository}</b></p>
            <p className="text-xs text-muted-foreground">{result.filesUploaded} archivos subidos.</p>
            <a href={result.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm text-primary underline">Abrir repositorio <ExternalLink className="size-4" /></a>
            {vercelProject ? (
              <div className="space-y-2 rounded-md border p-3">
                <p className="text-sm font-medium">Proyecto conectado: {vercelProject.projectName}</p>
                <p className="text-xs text-muted-foreground">{vercelProject.note}</p>
                <a href={vercelProject.dashboardUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm text-primary underline">Abrir en Vercel <ExternalLink className="size-4" /></a>
              </div>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">Conecta este repositorio con tu cuenta Vercel para crear el proyecto de despliegue.</p>
                {vercelError && <p role="alert" className="text-sm text-destructive">{vercelError}</p>}
                <Button className="w-full" onClick={() => void handleConnectVercel()} disabled={vercelLoading}>
                  {vercelLoading ? <><Loader2 className="size-4 animate-spin" />Conectando…</> : "Conectar Vercel"}
                </Button>
              </>
            )}
            <Button variant="outline" className="w-full" onClick={onClose}>Cerrar</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-sm">Nombre del repositorio
              <input value={repoName} onChange={(event) => setRepoName(event.target.value)} maxLength={100} required pattern="[A-Za-z0-9][A-Za-z0-9._-]*" className="mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" />
            </label>
            <p className="text-xs text-muted-foreground">Se creará como repositorio privado. Esta opción es independiente de «Publicar» y no cambia el dominio normal de Depof.</p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={loading}>Cancelar</Button>
              <Button type="submit" className="flex-1" disabled={loading || !repoName.trim()}>{loading ? <><Loader2 className="size-4 animate-spin" />Publicando…</> : <><Github className="size-4" />Crear repositorio</>}</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
