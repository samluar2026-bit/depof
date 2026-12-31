import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { publishSpaceToGithubPages, getGithubPagesDeploymentStatus } from "@/lib/publish-github.functions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Github, Loader2, Check, Copy, ExternalLink } from "lucide-react";

type Snapshot = {
  space: { id: string; name: string; owner_name: string };
  members: { user_name: string; status: string }[];
  files: { path: string; is_folder: boolean; content: string | null }[];
};

export function GithubPagesDialog({ spaceId, spaceName, userName, onClose }: { spaceId: string; spaceName: string; userName: string; onClose: () => void }) {
  const clean = spaceName.toLowerCase().trim().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 55) || "depof-site";
  const repoName = `depof-${clean}-${spaceId.slice(0, 8)}`;
  const [state, setState] = useState<"ready" | "publishing" | "done" | "error">("ready");
  const [status, setStatus] = useState("Preparando el repositorio…");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const publish = useServerFn(publishSpaceToGithubPages);
  const check = useServerFn(getGithubPagesDeploymentStatus);

  const start = async () => {
    setState("publishing"); setError(""); setStatus("Subiendo los archivos a GitHub…");
    try {
      const [space, members, files] = await Promise.all([
        supabase.from("spaces").select("id,name,owner_name").eq("id", spaceId).single(),
        supabase.from("members").select("user_name,status").eq("space_id", spaceId),
        fetchAllRows((from, to) => supabase.from("files").select("path,is_folder,content").eq("space_id", spaceId).order("path").range(from, to)),
      ]);
      if (space.error || !space.data || members.error || files.error) throw new Error(space.error?.message || members.error?.message || files.error?.message || "No se pudieron leer los archivos.");
      const snapshot: Snapshot = { space: space.data, members: members.data ?? [], files: files.data ?? [] };
      const result = await publish({ data: { spaceId, userName, repoName, snapshot } });
      if ("error" in result) throw new Error(result.error);
      setUrl(result.url);
      setStatus("GitHub Pages está preparando el sitio…");
      for (let i = 0; i < 60; i++) {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        const current = await check({ data: { spaceId, userName, owner: result.owner, repo: result.repository, snapshot } });
        if ("error" in current) throw new Error(current.error);
        if (current.url) setUrl(current.url);
        if (current.status === "built") { setState("done"); return; }
        if (current.status === "errored") throw new Error("GitHub Pages informó que la compilación falló. Revisa la pestaña Actions del repositorio.");
        setStatus(current.status === "building" ? "GitHub Pages está compilando tu sitio…" : "Esperando la compilación de GitHub Pages…");
      }
      throw new Error("GitHub Pages todavía no confirmó la compilación. El repositorio se creó y los archivos se subieron; puedes revisar su pestaña Actions.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo publicar.");
      setState("error");
    }
  };

  const copy = async () => { if (!url) return; await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); };

  return <Dialog open onOpenChange={(open) => { if (!open && state !== "publishing") onClose(); }}>
    <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><Github className="size-5" />Publicar con GitHub Pages <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">DEPOF</span></DialogTitle>
        <DialogDescription>Depof creará un repositorio público nuevo y publicará los archivos estáticos con GitHub Pages. El token permanece en los secretos de Supabase.</DialogDescription>
      </DialogHeader>
      {state === "ready" && <div className="space-y-3">
        <div className="rounded-md border bg-muted/40 p-3 text-sm"><p className="text-muted-foreground">Repositorio que se creará</p><p className="mt-1 break-all font-mono">{repoName}</p></div>
        <p className="text-xs text-muted-foreground">GitHub Pages publica sitios estáticos. Las rutas de servidor y funciones Node.js no se ejecutan en Pages.</p>
        <div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={onClose}>Cancelar</Button><Button className="flex-1" onClick={() => void start()}><Github className="size-4" />Crear y publicar</Button></div>
      </div>}
      {state === "publishing" && <div className="flex flex-col items-center gap-4 py-9 text-center" aria-live="polite"><Loader2 className="size-14 animate-spin text-primary" /><p className="text-sm font-medium">{status}</p><p className="text-xs text-muted-foreground">El tiempo depende de la compilación real de GitHub Pages.</p></div>}
      {state === "error" && <div className="space-y-3"><p role="alert" className="text-sm text-destructive">{error}</p>{url && <p className="break-all rounded-md border p-2 text-xs">{url}</p>}<Button className="w-full" onClick={onClose}>Cerrar</Button></div>}
      {state === "done" && <div className="space-y-3 py-2 text-center"><Check className="mx-auto size-12 text-emerald-600" /><p className="font-semibold">¡Sitio publicado!</p><p className="break-all rounded-md border bg-muted p-3 text-left font-mono text-sm">{url}</p><Button className="w-full" onClick={() => void copy()}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}{copied ? "Copiado" : "Copiar enlace"}</Button><Button variant="secondary" className="w-full" onClick={() => window.open(url, "_blank", "noopener")}><ExternalLink className="size-4" />Abrir sitio</Button><Button variant="outline" className="w-full" onClick={onClose}>Cerrar</Button></div>}
    </DialogContent>
  </Dialog>;
}
