import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserName } from "@/lib/user";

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

function buildPreview(files: FileRow[], current: FileRow | undefined) {
  const get = (p: string) => files.find((f) => f.path === p)?.content;
  const html = get("index.html") ?? (current?.path.endsWith(".html") ? current.content : undefined);
  const css = files.filter((f) => f.path.endsWith(".css")).map((f) => f.content).join("\n");
  const js = files.filter((f) => f.path.endsWith(".js")).map((f) => f.content).join("\n");
  if (html !== undefined) return `<style>${css}</style>${html}<script>${js.replace(/<\/script/gi, "<\\/script")}</script>`;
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
  const [full, setFull] = useState(false);
  const [dbOpen, setDbOpen] = useState(false);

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
    <div className="flex h-screen flex-col bg-background text-foreground">
      <header className="flex items-center gap-3 border-b px-4 py-2">
        <Link to="/" className="font-mono text-xl font-bold text-primary">depof</Link>
        <span className="truncate font-mono text-sm text-muted-foreground">/ {space.name} · de {space.owner_name}</span>
        <div className="ml-auto flex gap-2">
          <button onClick={() => setShowPreview((v) => !v)} title="Vista previa" className="rounded-md border px-3 py-1 text-sm">👁 Vista previa</button>
          <button onClick={() => setFull(true)} className="rounded-md bg-primary px-3 py-1 text-sm font-semibold text-primary-foreground">⛶ Vista previa completa</button>
        </div>
      </header>

      {isOwner && pending.map((m) => (
        <div key={m.id} className="flex items-center gap-3 border-b bg-accent px-4 py-2 text-sm text-accent-foreground">
          <span><b>{m.user_name}</b> quiere entrar a tu espacio. ¿Quieres autorizar a {m.user_name}?</span>
          <button onClick={() => decide(m, true)} className="rounded bg-primary px-3 py-1 text-primary-foreground">Autorizar</button>
          <button onClick={() => decide(m, false)} className="rounded border px-3 py-1">Rechazar</button>
        </div>
      ))}
      {!canEdit && (
        <div className="flex items-center gap-3 border-b bg-muted px-4 py-2 text-sm">
          {me ? <span>Tu solicitud está esperando que {space.owner_name} te autorice.</span>
            : <><span>Estás viendo este espacio. Para editar, pide unirte.</span>
              <button onClick={join} className="rounded bg-primary px-3 py-1 text-primary-foreground">Unir</button></>}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-60 shrink-0 flex-col border-r bg-sidebar">
          <div className="flex-1 overflow-auto p-2 font-mono text-sm">
            {files.map((f) => {
              const depth = f.path.split("/").length - 1;
              const label = f.path.split("/").pop();
              return (
                <div key={f.id} className={`group flex items-center rounded px-2 py-1 ${f.id === currentId ? "bg-sidebar-accent" : "hover:bg-sidebar-accent"}`} style={{ paddingLeft: 8 + depth * 14 }}>
                  <button className="min-w-0 flex-1 truncate text-left" onClick={() => !f.is_folder && setCurrentId(f.id)}>{f.is_folder ? "📁" : "📄"} {label}</button>
                  {canEdit && <button onClick={() => del(f)} className="text-muted-foreground" aria-label={`Borrar ${f.path}`}>×</button>}
                </div>
              );
            })}
          </div>
          {canEdit && (
            <div className="grid gap-1 border-t p-2">
              <button onClick={() => add(false)} className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground">+ Nuevo archivo</button>
              <button onClick={() => add(true)} className="rounded-md border px-3 py-1.5 text-sm">+ Nueva carpeta</button>
            </div>
          )}
          <button onClick={() => setDbOpen((v) => !v)} className="border-t px-3 py-2 text-left text-sm">🛢 Conecta base de datos</button>
          {dbOpen && <p className="px-3 pb-3 text-xs text-muted-foreground">✅ Conectado. Tus archivos y espacios se guardan automáticamente en la base de datos.</p>}
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          {current ? (
            <>
              <div className="flex items-center justify-between border-b px-3 py-1.5 font-mono text-sm">
                <span>{current.path}</span>
                {canEdit && <button onClick={saveFile} className="rounded bg-primary px-3 py-1 text-primary-foreground">Guardar</button>}
              </div>
              <textarea aria-label="Editor" value={draft} readOnly={!canEdit} onChange={(e) => setDraft(e.target.value)} spellCheck={false}
                className="flex-1 resize-none bg-card p-4 font-mono text-sm outline-hidden" />
            </>
          ) : <div className="flex flex-1 items-center justify-center text-muted-foreground">Elige o crea un archivo, por ejemplo hola.tsx</div>}
        </section>

        {showPreview && (
          <section className="hidden w-[40%] border-l bg-white md:block">
            <iframe title="Vista previa" sandbox="allow-scripts" srcDoc={preview} className="h-full w-full" />
          </section>
        )}
      </div>

      {full && (
        <div className="fixed inset-0 z-50 flex flex-col bg-background">
          <div className="flex items-center justify-between border-b px-4 py-2">
            <span className="font-mono text-sm">{space.name}</span>
            <button onClick={() => setFull(false)} className="rounded border px-3 py-1 text-sm">Cerrar</button>
          </div>
          <iframe title="Vista previa completa" sandbox="allow-scripts" srcDoc={preview} className="flex-1 bg-white" />
        </div>
      )}
    </div>
  );
}
