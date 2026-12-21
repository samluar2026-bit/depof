import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CloudUpload, Loader2, Copy, Check } from "lucide-react";
import { publishSpaceToNetlify, getNetlifyDeploymentStatus } from "@/lib/publish-github.functions";

type Snapshot = {
  space: { id: string; name: string; owner_name: string };
  members: { user_name: string; status: string }[];
  files: { path: string; is_folder: boolean; content: string | null }[];
};

type State = "form" | "publishing" | "done";

export function PublishNetlifyDialog({ spaceId, spaceName, userName, onClose }: {
  spaceId: string; spaceName: string; userName: string; onClose: () => void;
}) {
  const initial = spaceName.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63) || "depof-site";
  const [siteName, setSiteName] = useState(initial);
  const [state, setState] = useState<State>("form");
  const [statusText, setStatusText] = useState("Preparando archivos…");
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const cleanName = siteName.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63);
    if (!cleanName) return;
    setError("");
    setState("publishing");
    try {
      setStatusText("Leyendo los archivos del espacio…");
      const [spaceResult, membersResult, filesResult] = await Promise.all([
        supabase.from("spaces").select("id, name, owner_name").eq("id", spaceId).maybeSingle(),
        supabase.from("members").select("user_name, status").eq("space_id", spaceId),
        supabase.from("files").select("path, is_folder, content").eq("space_id", spaceId).order("path"),
      ]);
      if (spaceResult.error || !spaceResult.data) throw new Error(spaceResult.error?.message || "No se encontró el espacio.");
      if (membersResult.error) throw new Error(membersResult.error.message);
      if (filesResult.error) throw new Error(filesResult.error.message);
      const snapshot: Snapshot = { space: spaceResult.data, members: membersResult.data ?? [], files: filesResult.data ?? [] };
      setStatusText("Enviando la web a Netlify…");
      const result = await publishSpaceToNetlify({ data: { spaceId, userName, siteName: cleanName, snapshot } });
      if ("error" in result) throw new Error(result.error);
      const statusSnapshot = { space: snapshot.space, members: snapshot.members };
      for (let attempt = 0; attempt < 60; attempt++) {
        setStatusText(attempt === 0 ? "Netlify está procesando la publicación…" : "Esperando a que Netlify termine…");
        const deployment = await getNetlifyDeploymentStatus({ data: { spaceId, userName, siteId: result.siteId, deployId: result.deployId, snapshot: statusSnapshot } });
        if ("error" in deployment) throw new Error(deployment.error);
        if (deployment.state === "ready" && deployment.url) {
          setUrl(deployment.url.startsWith("http") ? deployment.url : `https://${deployment.url}`);
          setState("done");
          return;
        }
        if (deployment.state === "error") throw new Error(deployment.errorMessage || "Netlify no pudo completar la publicación.");
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      throw new Error("Netlify sigue procesando la publicación. Comprueba el sitio en tu panel de Netlify.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo publicar en Netlify.");
      setState("form");
    }
  };

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && state !== "publishing") onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CloudUpload className="size-5" />Publicar en Netlify</DialogTitle>
          <DialogDescription>Publica una versión estática de tu web en tu cuenta de Netlify. Esta opción no reemplaza las otras formas de publicación.</DialogDescription>
        </DialogHeader>
        {state === "form" && (
          <form onSubmit={(event) => void submit(event)} className="space-y-3">
            <label className="block text-sm">Nombre del sitio
              <input value={siteName} onChange={(event) => setSiteName(event.target.value)} maxLength={63} required pattern="[A-Za-z0-9][A-Za-z0-9-]*" className="mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" placeholder="mi-web" />
            </label>
            <p className="text-xs text-muted-foreground">Tu enlace será: {siteName.trim().toLowerCase() || "mi-web"}.netlify.app</p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={onClose}>Cancelar</Button>
              <Button type="submit" className="flex-1" disabled={!siteName.trim()}><CloudUpload className="size-4" />Publicar</Button>
            </div>
          </form>
        )}
        {state === "publishing" && (
          <div className="flex flex-col items-center gap-4 py-8 text-center" aria-live="polite">
            <Loader2 className="size-14 animate-spin text-primary" />
            <p className="text-sm font-medium">{statusText}</p>
            <p className="text-xs text-muted-foreground">No cierres esta ventana mientras se comprueba la publicación.</p>
          </div>
        )}
        {state === "done" && (
          <div className="space-y-3 py-2">
            <div className="flex flex-col items-center gap-2 text-center">
              <Check className="size-12 text-primary" />
              <p className="font-semibold">¡Tu web está publicada!</p>
              <p className="text-xs text-muted-foreground">Netlify confirmó que el despliegue está listo.</p>
            </div>
            <div className="break-all rounded-md border bg-muted p-3 font-mono text-sm">{url}</div>
            <Button onClick={() => void copy()} className="w-full">{copied ? <><Check className="size-4" />Copiado</> : <><Copy className="size-4" />Copiar enlace</>}</Button>
            <Button variant="outline" className="w-full" onClick={onClose}>Cerrar</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
