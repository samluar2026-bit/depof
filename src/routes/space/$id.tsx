import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserName } from "@/lib/user";
import { Button } from "@/components/ui/button";
import { PublishDialog } from "@/components/PublishDialog";
import { SecretsDialog } from "@/components/SecretsDialog";
import { useServerFn } from "@tanstack/react-start";
import { hasSecret } from "@/lib/secrets.functions";
import { buildPreview } from "@/lib/preview";
import { AiAvatar } from "@/components/AiAvatar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Eye, Maximize, X, FilePlus, FolderPlus, Database, Save, Trash2, Globe, KeyRound, Info, Coins, History, LoaderCircle } from "lucide-react";
import { DepofAiPanel } from "@/components/DepofAiPanel";

export const Route = createFileRoute("/space/$id")({
  head: () => ({ meta: [
    { title: "Espacio — depof" },
    { name: "description", content: "Edita archivos y mira la vista previa de tu web." },
    { property: "og:title", content: "Espacio — depof" },
    { property: "og:description", content: "Edita archivos y mira la vista previa de tu web." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SpacePage,
});

type FileVersion = { id: string; content: string; created_at: string };
type FileRow = { id: string; path: string; is_folder: boolean; content: string; created_at?: string | null; updated_at?: string | null; versions?: unknown; version_initialized?: boolean };
type AgentFileChange = { action: "update" | "create"; path: string; content: string };

function getFileVersions(file: FileRow | null | undefined): FileVersion[] {
  return Array.isArray(file?.versions) ? file.versions as FileVersion[] : [];
}
type Member = { id: string; user_name: string; status: string };
type Space = { id: string; name: string; owner_name: string; domain: string | null };

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getContentSize(content: string | null | undefined) {
  return new TextEncoder().encode(content ?? "").length;
}

function SpacePage() {
  const { id } = Route.useParams();
  const { name, ready } = useUserName();
  const [space, setSpace] = useState<Space | null>(null);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [currentFolderPath, setCurrentFolderPath] = useState("");
  const [infoFile, setInfoFile] = useState<FileRow | null>(null);
  const [agentOpen, setAgentOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [showPreview, setShowPreview] = useState(true);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [full, setFull] = useState(false);
  const [dbOpen, setDbOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [secretsOpen, setSecretsOpen] = useState(false);
  const [secretSaved, setSecretSaved] = useState(true);
  const [creditBalance, setCreditBalance] = useState<number | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState(0);
  const checkSecret = useServerFn(hasSecret);
  useEffect(() => { void checkSecret({ data: { spaceId: id } }).then((r) => setSecretSaved(r.saved)).catch(() => {}); }, [id]);
  useEffect(() => {
    let active = true;
    const refreshCredits = async () => {
      try {
        const response = await fetch("https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-credits", {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh" },
          body: JSON.stringify({ spaceId: id }),
        });
        if (!response.ok) return;
        const data = await response.json();
        if (active && Number.isInteger(data?.credits) && data.credits >= 0) setCreditBalance(data.credits);
      } catch { /* Keep the last known balance if the network is unavailable. */ }
    };
    void refreshCredits();
    const timer = setInterval(() => { void refreshCredits(); }, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [id]);

  const load = async () => {
    const [s, f, m] = await Promise.all([
      supabase.from("spaces").select("*").eq("id", id).maybeSingle(),
      supabase.from("files").select("*").eq("space_id", id).order("path"),
      supabase.from("members").select("*").eq("space_id", id),
    ]);
    setSpace(s.data); setFiles(f.data ?? []); setMembers(m.data ?? []);
  };
  useEffect(() => { void load(); const t = setInterval(() => { void supabase.from("members").select("*").eq("space_id", id).then((r) => setMembers(r.data ?? [])); }, 4000); return () => clearInterval(t); }, [id]);

  const current = files.find((f) => f.id === currentId);
  const visibleFiles = useMemo(() => files.filter((f) => {
    const slash = f.path.lastIndexOf("/");
    const parent = slash >= 0 ? f.path.slice(0, slash) : "";
    return parent === currentFolderPath;
  }), [files, currentFolderPath]);
  useEffect(() => { setDraft(current?.content ?? ""); }, [currentId]);

  const infoDate = infoFile?.updated_at ?? infoFile?.created_at ?? null;
  const infoSize = infoFile
    ? infoFile.is_folder
      ? files.filter((file) => !file.is_folder && file.path.startsWith(`${infoFile.path}/`)).reduce((total, file) => total + getContentSize(file.content), 0)
      : getContentSize(infoFile.content)
    : 0;

  const isOwner = !!space && space.owner_name === name;
  const me = members.find((m) => m.user_name === name);
  const canEdit = isOwner || me?.status === "approved";
  const pending = members.filter((m) => m.status === "pending");
  const liveFiles = useMemo(() => files.map((f) => (f.id === currentId ? { ...f, content: draft } : f)), [files, currentId, draft]);
  const preview = buildPreview(liveFiles, liveFiles.find((f) => f.id === currentId));
  const historyVersions = getFileVersions(current).slice().reverse();

  if (!ready) return <div className="min-h-screen bg-background" />;
  if (!name) return <div className="p-8">Primero <Link to="/" className="text-primary underline">entra con tu nombre</Link>.</div>;
  if (!space) return <div className="p-8 text-muted-foreground">Cargando…</div>;

  const add = async (folder: boolean) => {
    const p = prompt(folder ? "Nombre de la carpeta" : "Nombre del archivo (ej: hola.tsx)");
    const name = p?.trim().replace(/^\/+|\/+$/g, "");
    if (!name) return;
    if (name.includes("/")) { alert("Escribe solo el nombre. Para crear dentro de otra carpeta, primero entra en ella."); return; }
    const path = currentFolderPath ? `${currentFolderPath}/${name}` : name;
    const { data, error } = await supabase.from("files").insert({ space_id: id, path, is_folder: folder }).select().single();
    if (error) { alert("No se pudo crear. Comprueba si ya existe un archivo o carpeta con ese nombre."); return; }
    await load();
    if (data && folder) setCurrentFolderPath(data.path);
    if (data && !folder) setCurrentId(data.id);
  };
  const saveFile = async () => {
    if (!current) return;
    const { error } = await supabase.rpc("save_file_version", {
      p_file_id: current.id,
      p_space_id: id,
      p_content: draft,
    });
    if (error) { alert(`No se pudo guardar el archivo: ${error.message}`); return; }
    await load();
  };
  const restoreVersion = async (version: FileVersion) => {
    if (!current || !canEdit || restoring) return;
    setRestoring(true);
    setRestoreProgress(0);
    const startedAt = Date.now();
    const progressTimer = window.setInterval(() => {
      setRestoreProgress(Math.min(99, Math.floor(((Date.now() - startedAt) / 20000) * 100)));
    }, 250);
    let restoreError: string | null = null;
    try {
      const { error } = await supabase.rpc("save_file_version", {
        p_file_id: current.id,
        p_space_id: id,
        p_content: version.content,
      });
      restoreError = error?.message ?? null;
    } catch (cause) {
      restoreError = cause instanceof Error ? cause.message : String(cause);
    }
    if (restoreError) {
      window.clearInterval(progressTimer);
      setRestoring(false);
      setRestoreProgress(0);
      alert(`No se pudo restaurar la versión: ${restoreError}`);
      return;
    }
    await new Promise<void>((resolve) => window.setTimeout(resolve, Math.max(0, 20000 - (Date.now() - startedAt))));
    window.clearInterval(progressTimer);
    setRestoreProgress(100);
    await load();
    setDraft(version.content);
    setHistoryOpen(false);
    setRestoring(false);
    setRestoreProgress(0);
  };
  const applyAiChanges = async (changes: AgentFileChange[]) => {
    if (!canEdit) throw new Error("No tienes permiso para editar este espacio.");
    if (!changes.length || changes.length > 8) throw new Error("La propuesta contiene una cantidad de cambios no válida.");
    const prepared = changes.map((change) => {
      const path = change.path.trim().replace(/^\/+|\/+$/g, "");
      const parts = path.split("/");
      if (!path || path.length > 180 || path.includes("\\") || parts.some((part) => !part || part === "." || part === "..") || change.content.length > 20000) {
        throw new Error("La propuesta contiene una ruta o un archivo no válido.");
      }
      const existing = files.find((file) => file.path === path);
      if (change.action === "update" && (!existing || existing.is_folder)) {
        throw new Error(`No existe el archivo que Depof AI intentó editar: ${path}`);
      }
      if (change.action === "create" && existing) {
        throw new Error(`El archivo ${path} ya existe. No se sobrescribió.`);
      }
      if (change.action === "create" && parts.length > 1) {
        const parent = parts.slice(0, -1).join("/");
        if (!files.some((file) => file.path === parent && file.is_folder)) {
          throw new Error(`No existe la carpeta de destino: ${parent}`);
        }
      }
      return { ...change, path, existing };
    });
    let selectedFileId: string | null = null;
    let selectedContent: string | null = null;
    let selectedPath: string | null = null;
    for (const change of prepared) {
      if (change.action === "update" && change.existing) {
        const { error } = await supabase.rpc("save_file_version", {
          p_file_id: change.existing.id,
          p_space_id: id,
          p_content: change.content,
        });
        if (error) throw new Error(`No se pudo guardar ${change.path}: ${error.message}`);
        if (change.existing.id === currentId) {
          selectedFileId = change.existing.id;
          selectedContent = change.content;
          selectedPath = change.path;
        }
      } else {
        const { data, error } = await supabase.from("files").insert({
          space_id: id,
          path: change.path,
          is_folder: false,
          content: change.content,
          version_initialized: true,
        }).select("id").single();
        if (error || !data) throw new Error(`No se pudo crear ${change.path}: ${error?.message ?? "Error desconocido"}`);
        if (!selectedFileId) {
          selectedFileId = data.id;
          selectedContent = change.content;
          selectedPath = change.path;
        }
      }
    }
    await load();
    if (selectedFileId && selectedPath && selectedContent !== null) {
      const slash = selectedPath.lastIndexOf("/");
      if (slash >= 0) setCurrentFolderPath(selectedPath.slice(0, slash));
      setCurrentId(selectedFileId);
      setDraft(selectedContent);
    }
  };
  const del = async (f: FileRow) => {
    const descendants = f.is_folder ? files.filter((item) => item.path.startsWith(`${f.path}/`)) : [];
    const toDelete = [f, ...descendants];
    const message = f.is_folder
      ? `¿Borrar la carpeta ${f.path} y sus ${descendants.length} elementos?`
      : `¿Borrar ${f.path}?`;
    if (!confirm(message)) return;
    const ids = toDelete.map((item) => item.id);
    const { error } = await supabase.from("files").delete().in("id", ids);
    if (error) { alert("No se pudo borrar. Inténtalo de nuevo."); return; }
    if (currentId && ids.includes(currentId)) setCurrentId(null);
    if (currentFolderPath === f.path || currentFolderPath.startsWith(`${f.path}/`)) {
      setCurrentFolderPath(f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "");
    }
    await load();
  };
  const join = async () => { await supabase.from("members").insert({ space_id: id, user_name: name }); await load(); };
  const decide = async (m: Member, ok: boolean) => { if (ok) await supabase.from("members").update({ status: "approved" }).eq("id", m.id); else await supabase.from("members").delete().eq("id", m.id); await load(); };

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background text-foreground">
      <header className="flex shrink-0 items-center gap-2 border-b px-2 py-1.5 sm:px-4">
        <Link to="/" className="font-mono text-xl font-bold text-primary">depof</Link>
        {isOwner && !secretSaved && <Button variant="outline" size="sm" onClick={() => setSecretsOpen(true)} aria-label="Secrets"><KeyRound /><span className="hidden sm:inline">Secrets</span></Button>}
        <span className="min-w-0 flex-1 truncate font-mono text-sm text-muted-foreground" title={`${space.name} · de ${space.owner_name}`}>/ {space.name} · de {space.owner_name}</span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border bg-muted px-2 py-1 text-xs font-medium tabular-nums" title="Créditos compartidos de este espacio"><Coins className="size-4 text-primary" />{creditBalance === null ? "…" : creditBalance}</span>
        <div className="ml-auto flex shrink-0 items-center gap-1"><span className="hidden items-center gap-1 px-1 text-sm sm:flex"><AiAvatar name={name} />{name}</span>
          {canEdit && <Button variant="secondary" size="sm" onClick={() => setPublishOpen(true)} aria-label="Publicar"><Globe /><span className="hidden sm:inline">Publicar</span></Button>}
          <Button variant="outline" size="icon" className="shrink-0" onClick={() => { if (current && !current.is_folder) setInfoFile(current); }} disabled={!current || current.is_folder} title="Información del archivo seleccionado" aria-label="Información del archivo seleccionado"><Info /></Button>
          {canEdit && <Button variant={agentOpen ? "secondary" : "outline"} size="sm" className="shrink-0" onClick={() => setAgentOpen((open) => !open)}>Agente</Button>}
          <Button variant="outline" size="icon" onClick={() => { setShowPreview((v) => !v); setMobilePreview((v) => !v); }} title="Vista previa" aria-label="Vista previa"><Eye /></Button>
          <Button size="icon" onClick={() => setFull(true)} title="Vista previa completa" aria-label="Vista previa completa"><Maximize /></Button>
        </div>
      </header>
      {secretsOpen && isOwner && <SecretsDialog spaceId={id} owner={name} onClose={() => setSecretsOpen(false)} onSaved={() => setSecretSaved(true)} />}
      <Dialog open={historyOpen} onOpenChange={(open) => { if (!restoring) setHistoryOpen(open); }}>
        <DialogContent className="max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Historial de versiones</DialogTitle>
            <DialogDescription className="break-all">{current?.path}</DialogDescription>
          </DialogHeader>
          {restoring ? (
            <div className="flex flex-col items-center gap-4 py-8 text-center">
              <LoaderCircle className="size-10 animate-spin text-primary" />
              <div className="space-y-1">
                <p className="font-medium">Restaurando versión...</p>
                <p className="text-sm tabular-nums text-muted-foreground">{Math.floor(restoreProgress)}%</p>
              </div>
              <Progress value={restoreProgress} className="w-full" />
              <p className="text-xs text-muted-foreground">La vista previa se actualizará al terminar.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {historyVersions.map((version, index) => (
                <div key={version.id} className="flex items-center justify-between gap-3 rounded-md border p-3">
                  <div className="min-w-0">
                    <p className="font-medium">Versión {historyVersions.length - index}</p>
                    <p className="text-xs text-muted-foreground">{new Date(version.created_at).toLocaleString("es-PE")}</p>
                  </div>
                  <Button size="sm" variant="outline" disabled={!canEdit} onClick={() => void restoreVersion(version)}>Restaurar</Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
      <DepofAiPanel spaceId={id} files={liveFiles} open={agentOpen} onClose={() => setAgentOpen(false)} onApplyChanges={applyAiChanges} />
      {publishOpen && <PublishDialog spaceId={id} currentDomain={space?.domain ?? ""} onPublished={(d) => setSpace((x) => (x ? { ...x, domain: d } : x))} onClose={() => setPublishOpen(false)} />}
      <Dialog open={!!infoFile} onOpenChange={(open) => { if (!open) setInfoFile(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Información {infoFile?.is_folder ? "de la carpeta" : "del archivo"}</DialogTitle>
            <DialogDescription className="break-all">{infoFile?.path}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Tipo</span>
              <span>{infoFile?.is_folder ? "Carpeta" : "Archivo"}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Fecha de modificación</span>
              <span className="text-right">{infoDate ? new Date(infoDate).toLocaleString("es-PE") : "No disponible"}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Tamaño{infoFile?.is_folder ? " total" : ""}</span>
              <span>{formatFileSize(infoSize)}</span>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {isOwner && pending.map((m) => (
        <div key={m.id} className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-accent px-3 py-1 text-sm text-accent-foreground">
          <span className="flex items-center gap-1"><AiAvatar name={m.user_name} size={16} /><b>{m.user_name}</b> quiere entrar a tu espacio. ¿Quieres autorizar a {m.user_name}?</span>
          <Button size="sm" onClick={() => decide(m, true)}>Autorizar</Button>
          <Button variant="outline" size="sm" onClick={() => decide(m, false)}>Rechazar</Button>
        </div>
      ))}
      {!canEdit && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-muted px-3 py-1 text-sm">
          {me ? <span>Tu solicitud está esperando que {space.owner_name} te autorice.</span>
            : <><span>Estás viendo este espacio. Para editar, pide unirte.</span>
              <Button size="sm" onClick={join}>Unir</Button></>}
        </div>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <aside className="flex w-36 min-h-0 shrink-0 flex-col border-r bg-sidebar sm:w-44 lg:w-60">
          <div className="min-h-0 flex-1 overflow-auto p-1 font-mono text-sm sm:p-2">
            <div className="mb-2 flex flex-wrap items-center gap-1 border-b pb-2 text-xs">
              {currentFolderPath.split("/").filter(Boolean).map((part, index, parts) => {
                const path = parts.slice(0, index + 1).join("/");
                return <span key={path} className="flex items-center gap-1"><span className="text-muted-foreground">/</span><Button variant="ghost" size="sm" className="h-7 max-w-24 truncate px-1 font-mono" title={path} onClick={() => { setCurrentFolderPath(path); setCurrentId(null); }}>{part}</Button></span>;
              })}
              {currentFolderPath && <Button variant="ghost" size="icon" className="ml-auto h-7 w-7 shrink-0" onClick={() => { const parent = currentFolderPath.includes("/") ? currentFolderPath.slice(0, currentFolderPath.lastIndexOf("/")) : ""; setCurrentFolderPath(parent); setCurrentId(null); }} title="Salir de la carpeta" aria-label="Salir de la carpeta"><X className="size-4" /></Button>}
            </div>
            {visibleFiles.map((f) => {
              const label = f.path.split("/").pop();
              return (
                <div key={f.id} onContextMenu={(event) => event.preventDefault()} className={`group flex items-center rounded px-2 py-1 ${f.id === currentId ? "bg-sidebar-accent" : "hover:bg-sidebar-accent"}`}>
                  <Button variant="ghost" className="h-7 min-w-0 flex-1 justify-start overflow-hidden px-0 font-mono" title={f.path} onClick={() => {
                    if (f.is_folder) { setCurrentFolderPath(f.path); setCurrentId(null); }
                    else setCurrentId(f.id);
                  }}><span className="truncate">{f.is_folder ? "📁" : "📄"} {label}</span></Button>
                  {canEdit && <Button variant="ghost" size="icon" onClick={() => del(f)} className="h-7 w-6 shrink-0 text-muted-foreground" title={`Borrar ${f.path}`} aria-label={`Borrar ${f.path}`}><Trash2 className="size-3" /></Button>}
                </div>
              );
            })}
            {visibleFiles.length === 0 && <p className="px-2 py-3 text-xs text-muted-foreground">Esta carpeta está vacía.</p>}
          </div>
          {canEdit && (
            <div className="grid shrink-0 gap-1 border-t p-1.5">
              <Button size="sm" className="justify-start px-2" onClick={() => add(false)}><FilePlus />Nuevo archivo</Button>
              <Button variant="outline" size="sm" className="justify-start px-2" onClick={() => add(true)}><FolderPlus />Nueva carpeta</Button>
            </div>
          )}
          <Button variant="ghost" onClick={() => setDbOpen((v) => !v)} className="h-auto shrink-0 justify-start whitespace-normal rounded-none border-t px-2 py-2 text-left text-xs"><Database className="shrink-0" />Conecta base de datos</Button>
          {dbOpen && <p className="shrink-0 px-2 pb-2 text-xs text-muted-foreground">✅ Conectado</p>}
        </aside>

        <section className={`${mobilePreview ? "hidden md:flex" : "flex"} min-h-0 min-w-0 flex-1 flex-col`}>
          {current ? (
            <>
              <div className="flex shrink-0 items-center justify-between gap-2 border-b px-2 py-1 font-mono text-sm">
                <span className="min-w-0 truncate" title={current.path}>{current.path}</span>
                <div className="flex shrink-0 items-center gap-1">
                  {historyVersions.length > 0 && <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setHistoryOpen(true)} title="Historial de versiones" aria-label="Historial de versiones"><History /></Button>}
                  {canEdit && <Button size="icon" className="h-8 w-8 shrink-0" onClick={() => void saveFile()} title="Guardar" aria-label="Guardar"><Save /></Button>}
                </div>
              </div>
              <textarea aria-label="Editor" value={draft} readOnly={!canEdit} onChange={(e) => setDraft(e.target.value)} spellCheck={false}
                className="min-h-0 min-w-0 flex-1 resize-none bg-card p-2 font-mono text-sm outline-hidden sm:p-4" />
            </>
          ) : <div className="flex min-h-0 flex-1 items-center justify-center p-3 text-center text-sm text-muted-foreground">Elige o crea un archivo</div>}
        </section>

        {(showPreview || mobilePreview) && (
          <section className={`${mobilePreview ? "block" : "hidden"} ${showPreview ? "md:block" : "md:hidden"} min-h-0 min-w-0 flex-1 border-l bg-preview md:w-[40%] md:flex-none`}>
            <iframe title="Vista previa" sandbox="allow-scripts allow-forms allow-modals" srcDoc={preview} className="block h-full w-full border-0" />
          </section>
        )}
      </div>

      {full && (
        <div className="fixed inset-0 z-50 flex h-dvh min-h-0 flex-col overflow-hidden bg-background">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-1.5">
            <span className="min-w-0 truncate font-mono text-sm">{space.name}</span>
            <Button variant="outline" size="icon" onClick={() => setFull(false)} title="Cerrar" aria-label="Cerrar"><X /></Button>
          </div>
          <iframe title="Vista previa completa" sandbox="allow-scripts allow-forms allow-modals" srcDoc={preview} className="min-h-0 w-full flex-1 border-0 bg-preview" />
        </div>
      )}
    </div>
  );
}
