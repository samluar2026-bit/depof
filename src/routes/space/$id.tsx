import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserName } from "@/lib/user";
import { Button } from "@/components/ui/button";
import { Eye, Maximize, X, FilePlus, FolderPlus, Database, Save, Trash2, Plus, KeyRound } from "lucide-react";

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

type FileRow = { id: string; path: string; is_folder: boolean; content: string };
type Member = { id: string; user_name: string; status: string };
type Space = { id: string; name: string; owner_name: string };

const PREVIEW_STORAGE_SHIM = `<script>
(() => {
  const createMemoryStorage = () => {
    const values = new Map();
    return {
      get length() { return values.size; },
      key(index) { return Array.from(values.keys())[index] ?? null; },
      getItem(key) {
        const normalizedKey = String(key);
        return values.has(normalizedKey) ? values.get(normalizedKey) : null;
      },
      setItem(key, value) { values.set(String(key), String(value)); },
      removeItem(key) { values.delete(String(key)); },
      clear() { values.clear(); },
    };
  };

  try {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: createMemoryStorage(),
    });
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      value: createMemoryStorage(),
    });
  } catch (error) {
    console.error("Depof preview storage could not be initialized", error);
  }
})();
</script>`;

function buildPreview(files: FileRow[], current: FileRow | undefined) {
  const get = (p: string) => files.find((f) => f.path === p)?.content;
  const html = get("index.html") ?? (current?.path.endsWith(".html") ? current.content : undefined);
  const css = files.filter((f) => f.path.endsWith(".css")).map((f) => f.content).join("\n");
  const js = files.filter((f) => f.path.endsWith(".js")).map((f) => f.content).join("\n");
  if (html !== undefined) return `${PREVIEW_STORAGE_SHIM}<style>${css}</style>${html}<script>${js.replace(/<\/script/gi, "<\\/script")}</script>`;
  const esc = (current?.content ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<pre style="font-family:monospace;padding:16px">${esc || "Crea un index.html para ver tu web."}</pre>`;
}

function SpacePage() {
  const { id } = Route.useParams();
  const { name, ready } = useUserName();
  const [space, setSpace] = useState<Space | null>(null);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [showPreview, setShowPreview] = useState(true);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [full, setFull] = useState(false);
  const [dbOpen, setDbOpen] = useState(false);
  const [secretsMenuOpen, setSecretsMenuOpen] = useState(false);
  const [secretsOpen, setSecretsOpen] = useState(false);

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
  useEffect(() => { setDraft(current?.content ?? ""); }, [currentId]);

  const isOwner = !!space && space.owner_name === name;
  const me = members.find((m) => m.user_name === name);
  const canEdit = isOwner || me?.status === "approved";
  const pending = members.filter((m) => m.status === "pending");
  const liveFiles = useMemo(() => files.map((f) => (f.id === currentId ? { ...f, content: draft } : f)), [files, currentId, draft]);
  const preview = buildPreview(liveFiles, liveFiles.find((f) => f.id === currentId));

  if (!ready) return <div className="min-h-screen bg-background" />;
  if (!name) return <div className="p-8">Primero <Link to="/" className="text-primary underline">entra con tu nombre</Link>.</div>;
  if (!space) return <div className="p-8 text-muted-foreground">Cargando…</div>;

  const add = async (folder: boolean) => {
    const p = prompt(folder ? "Nombre de la carpeta (ej: componentes)" : "Nombre del archivo (ej: hola.tsx o carpeta/hola.tsx)");
    if (!p?.trim()) return;
    const { data, error } = await supabase.from("files").insert({ space_id: id, path: p.trim().replace(/^\/+/, ""), is_folder: folder }).select().single();
    if (error) { alert("Ya existe ese nombre"); return; }
    await load(); if (data && !folder) setCurrentId(data.id);
  };
  const saveFile = async () => { if (!current) return; await supabase.from("files").update({ content: draft, updated_at: new Date().toISOString() }).eq("id", current.id); await load(); };
  const del = async (f: FileRow) => { if (!confirm(`¿Borrar ${f.path}?`)) return; await supabase.from("files").delete().eq("id", f.id); if (f.id === currentId) setCurrentId(null); await load(); };
  const join = async () => { await supabase.from("members").insert({ space_id: id, user_name: name }); await load(); };
  const decide = async (m: Member, ok: boolean) => { if (ok) await supabase.from("members").update({ status: "approved" }).eq("id", m.id); else await supabase.from("members").delete().eq("id", m.id); await load(); };

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background text-foreground">
      <header className="flex shrink-0 items-center gap-2 border-b px-2 py-1.5 sm:px-4">
        <Link to="/" className="font-mono text-xl font-bold text-primary">depof</Link>
        <span className="min-w-0 truncate font-mono text-sm text-muted-foreground" title={`${space.name} · de ${space.owner_name}`}>/ {space.name} · de {space.owner_name}</span>
        <div className="ml-auto flex shrink-0 gap-1">
          <Button variant="outline" size="icon" onClick={() => { setShowPreview((v) => !v); setMobilePreview((v) => !v); }} title="Vista previa" aria-label="Vista previa"><Eye /></Button>
          <Button size="icon" onClick={() => setFull(true)} title="Vista previa completa" aria-label="Vista previa completa"><Maximize /></Button>
        </div>
      </header>

      {isOwner && pending.map((m) => (
        <div key={m.id} className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-accent px-3 py-1 text-sm text-accent-foreground">
          <span><b>{m.user_name}</b> quiere entrar a tu espacio. ¿Quieres autorizar a {m.user_name}?</span>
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
          {canEdit && (
            <div className="shrink-0 border-b p-2">
              <Button variant="outline" size="sm" className="w-full justify-start" onClick={() => setSecretsMenuOpen((v) => !v)}>
                <Plus className="size-4" />
                <span>+</span>
              </Button>
              {secretsMenuOpen && (
                <Button variant="ghost" size="sm" className="mt-1 w-full justify-start" onClick={() => { setSecretsOpen((v) => !v); setSecretsMenuOpen(false); }}>
                  <KeyRound className="size-4" />Secrets
                </Button>
              )}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-auto p-1 font-mono text-sm sm:p-2">
            {files.map((f) => {
              const depth = f.path.split("/").length - 1;
              const label = f.path.split("/").pop();
              return (
                <div key={f.id} className={`group flex items-center rounded px-2 py-1 ${f.id === currentId ? "bg-sidebar-accent" : "hover:bg-sidebar-accent"}`} style={{ paddingLeft: 8 + depth * 14 }}>
                  <Button variant="ghost" className="h-7 min-w-0 flex-1 justify-start overflow-hidden px-0 font-mono" title={f.path} onClick={() => !f.is_folder && setCurrentId(f.id)}><span className="truncate">{f.is_folder ? "📁" : "📄"} {label}</span></Button>
                  {canEdit && <Button variant="ghost" size="icon" onClick={() => del(f)} className="h-7 w-6 shrink-0 text-muted-foreground" title={`Borrar ${f.path}`} aria-label={`Borrar ${f.path}`}><Trash2 className="size-3" /></Button>}
                </div>
              );
            })}
          </div>
          {canEdit && (
            <div className="grid shrink-0 gap-1 border-t p-1.5">
              <Button size="sm" className="justify-start px-2" onClick={() => add(false)}><FilePlus />Nuevo archivo</Button>
              <Button variant="outline" size="sm" className="justify-start px-2" onClick={() => add(true)}><FolderPlus />Nueva carpeta</Button>
            </div>
          )}
          {canEdit && secretsOpen && (
            <section className="shrink-0 border-t p-2" aria-label="Secrets">
              <h2 className="flex items-center gap-2 px-1 py-1 font-mono text-sm font-semibold"><KeyRound className="size-4" />Secrets</h2>
            </section>
          )}
          <Button variant="ghost" onClick={() => setDbOpen((v) => !v)} className="h-auto shrink-0 justify-start whitespace-normal rounded-none border-t px-2 py-2 text-left text-xs"><Database className="shrink-0" />Conecta base de datos</Button>
          {dbOpen && <p className="shrink-0 px-2 pb-2 text-xs text-muted-foreground">✅ Conectado</p>}
        </aside>

        <section className={`${mobilePreview ? "hidden md:flex" : "flex"} min-h-0 min-w-0 flex-1 flex-col`}>
          {current ? (
            <>
              <div className="flex shrink-0 items-center justify-between gap-2 border-b px-2 py-1 font-mono text-sm">
                <span className="min-w-0 truncate" title={current.path}>{current.path}</span>
                {canEdit && <Button size="icon" className="h-8 w-8 shrink-0" onClick={saveFile} title="Guardar" aria-label="Guardar"><Save /></Button>}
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
