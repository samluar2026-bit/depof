import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CloudUpload, Loader2, Copy, Check, FileText } from "lucide-react";
import { publishSpaceToNetlify, getNetlifyDeploymentStatus } from "@/lib/publish-github.functions";
import { fetchAllRows } from "@/lib/fetchAllRows";

type Snapshot = {
  space: { id: string; name: string; owner_name: string };
  members: { user_name: string; status: string }[];
  files: { path: string; is_folder: boolean; content: string | null }[];
};

type State = "form" | "publishing" | "done";
type Diagnostic = Record<string, unknown>;

export function PublishNetlifyDialog({ spaceId, spaceName, userName, onClose }: {
  spaceId: string; spaceName: string; userName: string; onClose: () => void;
}) {
  const initial = spaceName.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63) || "depof-site";
  const [siteName, setSiteName] = useState(initial);
  const [state, setState] = useState<State>("form");
  const [statusText, setStatusText] = useState("Preparando archivos…");
  const [error, setError] = useState("");
  const [errorDetails, setErrorDetails] = useState<Diagnostic | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedError, setCopiedError] = useState(false);
  const [url, setUrl] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const cleanName = siteName.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63);
    if (!cleanName) return;
    setError("");
    setErrorDetails(null);
    setState("publishing");
    let stage = "iniciar la publicación";
    try {
      stage = "leer los archivos del espacio en Supabase";
      setStatusText("Leyendo los archivos del espacio…");
      const [spaceResult, membersResult, filesResult] = await Promise.all([
        supabase.from("spaces").select("id, name, owner_name").eq("id", spaceId).maybeSingle(),
        supabase.from("members").select("user_name, status").eq("space_id", spaceId),
        fetchAllRows((from, to) => supabase.from("files").select("path, is_folder, content").eq("space_id", spaceId).not("path", "like", ".depof/publicaciones/%").order("path").range(from, to)),
      ]);
      if (spaceResult.error || !spaceResult.data) throw new Error(spaceResult.error?.message || "No se encontró el espacio.");
      if (membersResult.error) throw new Error(membersResult.error.message);
      if (filesResult.error) throw new Error(filesResult.error.message);
      const snapshot: Snapshot = { space: spaceResult.data, members: membersResult.data ?? [], files: filesResult.data ?? [] };

      stage = "enviar la web a Netlify";
      setStatusText("Enviando la web a Netlify…");
      const result = await publishSpaceToNetlify({ data: { spaceId, userName, siteName: cleanName, snapshot } });
      if ("error" in result) {
        setError(result.error);
        setErrorDetails("diagnostics" in result && result.diagnostics ? result.diagnostics as Diagnostic : {
          service: "Depof / Supabase",
          origin: "PublishNetlifyDialog.tsx",
          stage,
          originalMessage: result.error,
          timestamp: new Date().toISOString(),
        });
        setState("form");
        return;
      }

      const statusSnapshot = { space: snapshot.space, members: snapshot.members };
      for (let attempt = 0; attempt < 60; attempt++) {
        stage = "consultar el estado del despliegue en Netlify";
        setStatusText(attempt === 0 ? "Netlify está procesando la publicación…" : "Esperando a que Netlify termine…");
        const deployment = await getNetlifyDeploymentStatus({ data: { spaceId, userName, siteId: result.siteId, deployId: result.deployId, snapshot: statusSnapshot } });
        if ("error" in deployment) {
          setError(deployment.error);
          setErrorDetails("diagnostics" in deployment && deployment.diagnostics ? deployment.diagnostics as Diagnostic : {
            service: "Depof / Supabase",
            origin: "PublishNetlifyDialog.tsx",
            stage,
            originalMessage: deployment.error,
            timestamp: new Date().toISOString(),
          });
          setState("form");
          return;
        }
        if (deployment.state === "ready" && deployment.url) {
          setUrl(deployment.url.startsWith("http") ? deployment.url : `https://${deployment.url}`);
          setState("done");
          return;
        }
        if (deployment.state === "error") {
          const message = deployment.errorMessage || "Netlify no pudo completar la publicación.";
          setError(message);
          setErrorDetails({
            service: "Netlify",
            origin: "Netlify deployment status",
            action: "status",
            stage,
            siteId: result.siteId,
            deployId: result.deployId,
            originalMessage: message,
            timestamp: new Date().toISOString(),
          });
          setState("form");
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      throw new Error("Netlify sigue procesando la publicación. Comprueba el sitio en tu panel de Netlify.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo publicar en Netlify.";
      setError(message);
      setErrorDetails({
        service: "Depof / Supabase",
        origin: "PublishNetlifyDialog.tsx",
        action: "deploy",
        stage,
        endpoint: "Consultas a spaces, members, files o llamada de publicación",
        method: "POST / Supabase query",
        httpStatus: null,
        originalMessage: message,
        timestamp: new Date().toISOString(),
      });
      setState("form");
    }
  };

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const copyError = async () => {
    if (!errorDetails) return;
    const report = JSON.stringify({ error, diagnostics: errorDetails }, null, 2);
    await navigator.clipboard.writeText(report);
    setCopiedError(true);
    setTimeout(() => setCopiedError(false), 2000);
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
            {error && (
              <div role="alert" className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3">
                <p className="text-sm font-medium text-destructive">{error}</p>
                {errorDetails && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1 text-xs font-medium"><FileText className="size-3.5" />Detalles técnicos del error</p>
                      <Button type="button" size="sm" variant="outline" onClick={() => void copyError()}>
                        {copiedError ? <><Check className="size-3.5" />Copiado</> : <><Copy className="size-3.5" />Copiar todo</>}
                      </Button>
                    </div>
                    <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-2 text-[11px] leading-relaxed">{JSON.stringify(errorDetails, null, 2)}</pre>
                  </>
                )}
              </div>
            )}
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
