import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Github, Loader2, Copy, Check, Server, ExternalLink } from "lucide-react";
import { detectCommand, fetchWebContainerKey, readManifest } from "@/lib/webcontainer";
import { ServerEnvPanel } from "@/components/ServerEnvPanel";
import { BackendConnectPanel } from "@/components/BackendConnectPanel";
import { friendlyError } from "@/lib/friendlyError";
import { connectGithubRepoToVercel, getVercelDeploymentStatus, publishSpaceToGithub } from "@/lib/publish-github.functions";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { listServers, recordServer, type ServerProject } from "@/lib/serverCenter";

type LocalPublishAccess = { space: { id: string; name: string; owner_name: string }; members: { user_name: string; status: string }[] };
type LocalPublishSnapshot = LocalPublishAccess & { files: { path: string; is_folder: boolean; content: string | null }[] };

function readLocalPublishAccess(spaceId: string): LocalPublishAccess | null {
  try {
    const raw = localStorage.getItem(`depof:publish-server:${spaceId}`);
    if (!raw) return null;
    const value = JSON.parse(raw) as LocalPublishAccess;
    if (value?.space?.id !== spaceId || !Array.isArray(value.members)) return null;
    return value;
  } catch { return null; }
}

export async function loadLocalPublishSnapshot(spaceId: string): Promise<LocalPublishSnapshot> {
  const [spaceResult, membersResult, filesResult] = await Promise.all([
    supabase.from("spaces").select("id, name, owner_name").eq("id", spaceId).maybeSingle(),
    supabase.from("members").select("user_name, status").eq("space_id", spaceId),
    fetchAllRows((from, to) => supabase.from("files").select("path, is_folder, content").eq("space_id", spaceId).not("path", "like", ".depof/publicaciones/%").order("path").range(from, to)),
  ]);
  let access: LocalPublishAccess | null = null;
  if (!spaceResult.error && spaceResult.data && !membersResult.error) {
    access = { space: spaceResult.data, members: membersResult.data ?? [] };
    try { localStorage.setItem(`depof:publish-server:${spaceId}`, JSON.stringify(access)); } catch { /* Mantiene la copia de esta sesión. */ }
  } else access = readLocalPublishAccess(spaceId);
  if (!access) {
    const detail = spaceResult.error?.message || membersResult.error?.message || "No hay una copia local del espacio.";
    throw new Error(`No se pudieron recuperar los datos locales del espacio: ${detail}`);
  }
  if (filesResult.error) throw new Error(`No se pudieron leer los archivos del espacio: ${filesResult.error.message}`);
  return { ...access, files: filesResult.data ?? [] };
}

// Mismo flujo que «Publicar con servidor → GitHub + Vercel», reutilizable desde otros botones
// (por ejemplo «Compilar con Vercel» en Exportar GitHub). Devuelve la URL pública cuando Vercel termina.
export function useVercelCompile(spaceId: string, userName: string) {
  const publish = useServerFn(publishSpaceToGithub);
  const connectVercel = useServerFn(connectGithubRepoToVercel);
  const checkDeployment = useServerFn(getVercelDeploymentStatus);
  return async (projectName: string, onStatus: (text: string) => void): Promise<string> => {
    const cleanName = projectName.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "depof-project";
    const startedAt = Date.now();
    onStatus("Subiendo los archivos…");
    const log = (level: "info" | "error", text: string, patch: Partial<ServerProject> = {}) => recordServer(spaceId, cleanName, { ...patch, log: { at: new Date().toISOString(), level, text } });
    try {
    const prevDeploys = (await listServers(spaceId).catch(() => [])).find((p) => p.projectName === cleanName)?.deploys ?? 0;
    void log("info", `${userName} inició una publicación`, { state: "PUBLISHING", startedAt, lastDeployAt: new Date().toISOString(), user: userName, deploys: prevDeploys + 1 });
    const snapshot = await loadLocalPublishSnapshot(spaceId);
    const githubResponse = await publish({ data: { spaceId, userName, repoName: cleanName, snapshot } });
    if ("error" in githubResponse) throw new Error(githubResponse.error);
    onStatus("Conectando con Vercel…");
    const vercelResponse = await connectVercel({ data: { spaceId, userName, repository: githubResponse.repository, projectName: cleanName, snapshot } });
    if ("error" in vercelResponse) throw new Error(vercelResponse.error);
    onStatus("Vercel está compilando tu web…");
    for (let attempt = 0; attempt < 90; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      const deployment = await checkDeployment({ data: { spaceId, userName, projectId: vercelResponse.projectId, startedAt, snapshot } });
      if ("error" in deployment) throw new Error(deployment.error);
      if (deployment.state === "READY" && deployment.url) {
        const url = deployment.url.startsWith("http") ? deployment.url : `https://${deployment.url}`;
        await log("info", "Vercel terminó: la web está en línea", { state: "READY", url, projectId: vercelResponse.projectId, files: snapshot.files.length, bytes: snapshot.files.reduce((t, f) => t + (f.content?.length ?? 0), 0) });
        return url;
      }
      if (deployment.state === "ERROR" || deployment.state === "CANCELED") throw new Error(deployment.errorMessage || "Vercel no pudo completar la compilación.");
      onStatus(deployment.state === "BUILDING" ? "Compilando tu web…" : "Esperando a que Vercel inicie la compilación…");
      if (attempt === 0) void log("info", "Vercel está compilando", { state: "BUILDING", projectId: vercelResponse.projectId });
    }
    throw new Error("La compilación sigue pendiente en Vercel. Todavía no está confirmada; vuelve a intentarlo más tarde.");
    } catch (err) {
      await log("error", err instanceof Error ? err.message : String(err), { state: "ERROR" });
      throw err;
    }
  };
}

type PublishState = "form" | "publishing" | "done";

export function PublishGithubDialog({ spaceId, spaceName, userName, onClose }: { spaceId: string; spaceName: string; userName: string; onClose: () => void }) {
  const initialName = spaceName.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "depof-project";
  const [domain, setDomain] = useState(initialName);
  const [state, setState] = useState<PublishState>("form");
  const [statusText, setStatusText] = useState("Preparando publicación…");
  const [error, setError] = useState("");
  const [publishedUrl, setPublishedUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<"node" | "vercel">("node");
  const [doneVia, setDoneVia] = useState<"node" | "vercel">("node");
  const [envVersion, setEnvVersion] = useState(0);
  const cleanDomain = domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\.vercel\.app$/, "").replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100);
  const publish = useServerFn(publishSpaceToGithub);
  const connectVercel = useServerFn(connectGithubRepoToVercel);
  const checkDeployment = useServerFn(getVercelDeploymentStatus);

  const serverLog = (level: "info" | "error", text: string, patch: Partial<ServerProject> = {}) => recordServer(spaceId, cleanDomain, { ...patch, log: { at: new Date().toISOString(), level, text } });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!cleanDomain) return;
    setError(""); setState("publishing"); setStatusText("Subiendo los archivos a GitHub…");
    const startedAt = Date.now();
    try {
      const prevDeploys = (await listServers(spaceId).catch(() => [])).find((p) => p.projectName === cleanDomain)?.deploys ?? 0;
      void serverLog("info", `${userName} inició una publicación`, { state: "PUBLISHING", startedAt, lastDeployAt: new Date().toISOString(), user: userName, deploys: prevDeploys + 1 });
      const snapshot = await loadLocalPublishSnapshot(spaceId);
      const githubResponse = await publish({ data: { spaceId, userName, repoName: initialName, snapshot } });
      if ("error" in githubResponse) throw new Error(githubResponse.error);
      setStatusText("Conectando el proyecto con Vercel…");
      const vercelResponse = await connectVercel({ data: { spaceId, userName, repository: githubResponse.repository, projectName: cleanDomain, snapshot } });
      if ("error" in vercelResponse) throw new Error(vercelResponse.error);
      setStatusText("Vercel está compilando tu web…");
      let finished = false;
      for (let attempt = 0; attempt < 90; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        const deployment = await checkDeployment({ data: { spaceId, userName, projectId: vercelResponse.projectId, startedAt, snapshot } });
        if ("error" in deployment) throw new Error(deployment.error);
        if (deployment.state === "READY" && deployment.url) {
          await serverLog("info", "Vercel terminó: la web está en línea", { state: "READY", url: deployment.url.startsWith("http") ? deployment.url : `https://${deployment.url}`, projectId: vercelResponse.projectId, files: snapshot.files.length, bytes: snapshot.files.reduce((t, f) => t + (f.content?.length ?? 0), 0) });
          setPublishedUrl(deployment.url.startsWith("http") ? deployment.url : `https://${deployment.url}`);
          setDoneVia("vercel"); setState("done"); finished = true; break;
        }
        if (deployment.state === "ERROR" || deployment.state === "CANCELED") throw new Error(deployment.errorMessage || "Vercel no pudo completar la compilación.");
        setStatusText(deployment.state === "BUILDING" ? "Compilando tu web…" : "Esperando a que Vercel inicie la compilación…");
      }
      if (!finished) throw new Error("La publicación sigue pendiente en Vercel. No se ha confirmado que la web esté lista; vuelve a intentarlo más tarde.");
    } catch (err) {
      void serverLog("error", err instanceof Error ? err.message : String(err), { state: "ERROR" });
      setError(friendlyError(err, "No se pudo completar la publicación."));
      setState("form");
    }
  };

  // Node.js con WebContainer: el proyecto corre con Node.js real (API routes incluidas) en /node/<espacio>.
  const publishNode = async () => {
    setError(""); setState("publishing"); setStatusText("Consultando la licencia de WebContainer…");
    try {
      const license = await fetchWebContainerKey();
      if (!license.configured) throw new Error(license.error ? `No se pudo consultar la licencia de WebContainer: ${license.error}` : "Todavía no está configurada la licencia de WebContainer (WEBCONTAINER_API_KEY). Guárdala en los secretos de las funciones edge de Supabase y vuelve a intentarlo.");
      setStatusText("Revisando tu proyecto Node.js…");
      const { data, error: filesError } = await fetchAllRows((from, to) => supabase.from("files").select("path, content, is_folder").eq("space_id", spaceId).not("path", "like", ".depof/%").order("path").range(from, to));
      if (filesError) throw new Error(`No se pudieron leer los archivos: ${filesError.message}`);
      const files = data ?? [];
      // Sin package.json, Depof genera un servidor Node para la web (y sus rutas api/) al abrir el enlace.
      const hasManifest = files.some((file) => file.path === "package.json" && !file.is_folder);
      if (hasManifest && !readManifest(files)) throw new Error("El package.json de este espacio no es JSON válido. Corrígelo o bórralo para que Depof genere el servidor Node solo.");
      if (hasManifest && !detectCommand(files)) throw new Error("Añade un script «dev» o «start» a package.json (o un server.js) para que Node.js sepa cómo arrancar.");
      setPublishedUrl(`${window.location.origin}/node/${spaceId}?full=1`);
      setDoneVia("node"); setState("done");
    } catch (err) {
      setError(friendlyError(err, "No se pudo publicar con Node.js."));
      setState("form");
    }
  };

  const copy = async () => {
    if (!publishedUrl) return;
    await navigator.clipboard.writeText(publishedUrl); setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && state !== "publishing") onClose(); }}>
      <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Github className="size-5" />Publicar con servidor</DialogTitle>
          <DialogDescription>{mode === "node" ? "Tu proyecto corre con Node.js real (WebContainer): TanStack Start/Router, Next.js con API routes, Express, Vite y más. Sin package.json, Depof crea el servidor solo y ejecuta tus rutas api/ (por ejemplo el Vercel AI SDK)." : "Depof conserva tu proyecto TanStack Start/Router y lo sube a GitHub para que Vercel lo compile y publique."}</DialogDescription>
        </DialogHeader>
        {state === "form" && (
          <div role="tablist" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-sm">
            <button type="button" role="tab" aria-selected={mode === "node"} onClick={() => { setMode("node"); setError(""); }} className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 font-medium ${mode === "node" ? "bg-background shadow-sm" : "text-muted-foreground"}`}><Server className="size-4" />Node.js</button>
            <button type="button" role="tab" aria-selected={mode === "vercel"} onClick={() => { setMode("vercel"); setError(""); }} className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 font-medium ${mode === "vercel" ? "bg-background shadow-sm" : "text-muted-foreground"}`}><Github className="size-4" />GitHub + Vercel</button>
          </div>
        )}
        {state === "form" && mode === "node" && (
          <div className="space-y-3">
            <ul className="space-y-1 rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
              <li>• Instala las dependencias con npm y arranca tu script <code>dev</code> o <code>start</code>. También detecta TanStack Start y Router con Vite.</li>
              <li>• API routes (<code>pages/api</code>, <code>app/api/…/route.ts</code>), TanStack Start y servidores Express funcionan si sus dependencias y scripts están configurados.</li>
              <li>• Corre en el navegador de cada visitante: mejor en Chrome o Edge de computadora; la primera carga tarda más.</li>
              <li>• Con depof.auth activado, la web pide iniciar sesión (correo o Google) y tu código recibe <code>window.depof.auth.user</code>.</li>
            </ul>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={onClose}>Cancelar</Button>
              <Button type="button" className="flex-1" onClick={() => void publishNode()}><Server className="size-4" />Publicar con Node.js</Button>
            </div>
          </div>
        )}
        {state === "form" && mode === "vercel" && (
          <form onSubmit={(event) => void submit(event)} className="space-y-3">
            <label className="block text-sm">Dominio de tu web
              <input value={domain} onChange={(event) => setDomain(event.target.value)} maxLength={100} required pattern="[A-Za-z0-9][A-Za-z0-9.-]*" className="mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm" placeholder="mi-web" />
            </label>
            <p className="break-all text-xs text-muted-foreground">El enlace público se mostrará aquí cuando Vercel confirme que está listo: {cleanDomain || "mi-web"}.vercel.app</p>
            <p className="text-xs text-muted-foreground">Funciona con TanStack Start/Router, Next.js y webs con index.html. Si depof.auth está activado, se añade su inicio de sesión (correo o Google) también aquí.</p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={onClose}>Cancelar</Button>
              <Button type="submit" className="flex-1" disabled={!cleanDomain}><Github className="size-4" />Guardar y publicar</Button>
            </div>
          </form>
        )}
        {state === "form" && mode === "vercel" && (
          <>
            <BackendConnectPanel spaceId={spaceId} userName={userName} onChange={() => setEnvVersion((v) => v + 1)} />
            <ServerEnvPanel key={envVersion} spaceId={spaceId} userName={userName} />
          </>
        )}
        {state === "publishing" && (
          <div className="flex flex-col items-center gap-4 py-8 text-center" aria-live="polite">
            <div className="relative flex size-16 items-center justify-center">
              <Loader2 className="size-14 animate-spin text-primary" />
              <span className="absolute -right-1 top-1 size-2 animate-pulse rounded-full bg-primary" />
              <span className="absolute -bottom-1 left-1 size-2 animate-pulse rounded-full bg-primary [animation-delay:300ms]" />
              <span className="absolute -left-1 top-1/2 size-2 animate-pulse rounded-full bg-primary [animation-delay:600ms]" />
            </div>
            <p className="text-sm font-medium">{statusText}</p>
            <p className="text-xs text-muted-foreground">No cierres esta ventana mientras se comprueba el despliegue.</p>
          </div>
        )}
        {state === "done" && (
          <div className="space-y-3 py-2">
            <div className="flex flex-col items-center gap-2 text-center">
              <Check className="size-12 text-primary" />
              <p className="font-semibold">¡Tu web está publicada!</p>
              <p className="text-xs text-muted-foreground">{doneVia === "node" ? "Licencia de WebContainer y proyecto Node.js comprobados. Al abrir el enlace, Node.js instala y arranca tu servidor." : "Vercel confirmó que la compilación terminó correctamente."}</p>
            </div>
            <div className="break-all rounded-md border bg-muted p-3 font-mono text-sm">{publishedUrl}</div>
            <Button onClick={() => void copy()} className="w-full">{copied ? <><Check className="size-4" />Copiado</> : <><Copy className="size-4" />Copiar enlace</>}</Button>
            {doneVia === "node" && <Button variant="secondary" className="w-full" onClick={() => window.open(publishedUrl, "_blank", "noopener")}><ExternalLink className="size-4" />Abrir web con Node.js</Button>}
            <Button variant="outline" className="w-full" onClick={onClose}>Cerrar</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
