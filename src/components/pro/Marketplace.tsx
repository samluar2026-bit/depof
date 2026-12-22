import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Download, PackagePlus, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { copyFiles, formatDate, logActivity, metaPath, readMeta, slugify, writeMeta } from "@/lib/depofMeta";
import type { ProContext } from "./types";

type Kind = "proyecto" | "componente" | "plantilla";
type Listing = { listed: boolean; title: string; description: string; kind: Kind; author: string; publishedAt: string };
type Item = Listing & { spaceId: string; spaceName: string; files: number };
const KINDS: { id: Kind; label: string }[] = [{ id: "proyecto", label: "Proyectos" }, { id: "componente", label: "Componentes" }, { id: "plantilla", label: "Plantillas" }];

export function Marketplace({ ctx }: { ctx: ProContext }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState<Kind | "">("");
  const [query, setQuery] = useState("");
  const [mine, setMine] = useState<Listing>({ listed: false, title: ctx.spaceName, description: "", kind: "plantilla", author: ctx.ownerName, publishedAt: "" });
  const [busy, setBusy] = useState("");

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("files").select("space_id, content").eq("path", metaPath("marketplace")).limit(300);
    if (error) { setStatus(error.message); setLoading(false); return; }
    const listings = (data ?? []).flatMap((row) => { try { const l = JSON.parse(row.content) as Listing; return l.listed ? [{ ...l, spaceId: row.space_id }] : []; } catch { return []; } });
    const ids = listings.map((l) => l.spaceId);
    const [{ data: spaces }, { data: counts }] = await Promise.all([
      ids.length ? supabase.from("spaces").select("id, name").in("id", ids) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
      ids.length ? supabase.from("files").select("space_id").in("space_id", ids).eq("is_folder", false) : Promise.resolve({ data: [] as { space_id: string }[] }),
    ]);
    const names = new Map((spaces ?? []).map((s) => [s.id, s.name]));
    setItems(listings.filter((l) => names.has(l.spaceId)).map((l) => ({ ...l, spaceName: names.get(l.spaceId) ?? "", files: (counts ?? []).filter((c) => c.space_id === l.spaceId).length }))
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)));
    setLoading(false);
  };
  useEffect(() => {
    void load();
    void readMeta<Listing | null>(ctx.spaceId, "marketplace", null).then((l) => { if (l) setMine(l); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.spaceId]);

  const publish = async (listed: boolean) => {
    const next: Listing = { ...mine, listed, title: mine.title.trim().slice(0, 80) || ctx.spaceName, description: mine.description.trim().slice(0, 500), author: ctx.ownerName, publishedAt: listed ? new Date().toISOString() : mine.publishedAt };
    try {
      await writeMeta(ctx.spaceId, "marketplace", next);
      setMine(next);
      setStatus(listed ? "🟢 Tu espacio ya está en el Marketplace." : "Tu espacio se quitó del Marketplace.");
      void logActivity(ctx.spaceId, ctx.userName, listed ? "publicó el espacio en el Marketplace" : "quitó el espacio del Marketplace");
      await load(); await ctx.reload();
    } catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo publicar."); }
  };

  const useAsSpace = async (item: Item) => {
    setBusy(item.spaceId); setStatus("");
    try {
      const { data, error } = await supabase.from("spaces").insert({ name: `${item.title}`.slice(0, 80), owner_name: ctx.userName }).select("id").single();
      if (error || !data) throw new Error(error?.message ?? "No se pudo crear el espacio.");
      const copied = await copyFiles(item.spaceId, data.id);
      setStatus(`🟢 Creado un espacio nuevo con ${copied} archivos.`);
      window.open(`/space/${data.id}`, "_blank", "noopener");
    } catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo copiar."); }
    finally { setBusy(""); }
  };

  const importHere = async (item: Item) => {
    if (!ctx.canEdit) return;
    setBusy(item.spaceId); setStatus("");
    try {
      const folder = `marketplace/${slugify(item.title)}`;
      const copied = await copyFiles(item.spaceId, ctx.spaceId, folder);
      void logActivity(ctx.spaceId, ctx.userName, "importó del Marketplace", folder, item.title);
      await ctx.reload();
      setStatus(`🟢 Importados ${copied} archivos en ${folder}/`);
    } catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo importar."); }
    finally { setBusy(""); }
  };

  const shown = items.filter((item) => (!kind || item.kind === kind) && (!query || `${item.title} ${item.description} ${item.author}`.toLowerCase().includes(query.toLowerCase())));
  return (
    <div className="space-y-4">
      {ctx.isOwner && (
        <div className="space-y-2 rounded-lg border bg-card p-3">
          <p className="flex items-center gap-2 text-sm font-semibold"><Store className="size-4 text-primary" />Compartir este espacio {mine.listed && <span className="rounded bg-green-600/20 px-1.5 text-xs text-green-500">publicado</span>}</p>
          <div className="grid gap-2 sm:grid-cols-[1fr_160px]">
            <input value={mine.title} onChange={(e) => setMine({ ...mine, title: e.target.value })} placeholder="Título" className="rounded border bg-background px-2 py-1.5 text-sm" />
            <select value={mine.kind} onChange={(e) => setMine({ ...mine, kind: e.target.value as Kind })} className="rounded border bg-background px-2 py-1.5 text-sm">
              <option value="proyecto">Proyecto</option><option value="componente">Componente</option><option value="plantilla">Plantilla</option>
            </select>
          </div>
          <textarea value={mine.description} onChange={(e) => setMine({ ...mine, description: e.target.value })} placeholder="¿Qué incluye y para qué sirve?" className="min-h-16 w-full rounded border bg-background p-2 text-sm" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void publish(true)}><PackagePlus />{mine.listed ? "Actualizar publicación" : "Publicar en Marketplace"}</Button>
            {mine.listed && <Button size="sm" variant="outline" onClick={() => void publish(false)}>Quitar del Marketplace</Button>}
          </div>
          <p className="text-xs text-muted-foreground">Cualquiera podrá ver y copiar los archivos del espacio. No publiques claves ni datos privados.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={kind === "" ? "default" : "outline"} onClick={() => setKind("")}>Todo</Button>
        {KINDS.map((k) => <Button key={k.id} size="sm" variant={kind === k.id ? "default" : "outline"} onClick={() => setKind(k.id)}>{k.label}</Button>)}
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar" className="min-w-0 flex-1 rounded border bg-background px-2 py-1 text-sm" />
      </div>
      {status && <p className="text-sm">{status}</p>}
      {loading ? <p className="text-sm text-muted-foreground">Cargando catálogo…</p> : !shown.length ? <p className="rounded border p-4 text-sm text-muted-foreground">Todavía no hay nada publicado aquí. ¡Sé el primero en compartir tu espacio!</p> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {shown.map((item) => (
            <div key={item.spaceId} className="flex flex-col rounded-lg border bg-card p-3">
              <div className="flex items-start justify-between gap-2"><b className="break-words">{item.title}</b><span className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[11px] text-primary">{item.kind}</span></div>
              <p className="mt-1 flex-1 whitespace-pre-wrap text-sm text-muted-foreground">{item.description || "Sin descripción."}</p>
              <p className="mt-2 text-xs text-muted-foreground">de {item.author} · {item.files} archivos · {item.publishedAt ? formatDate(item.publishedAt) : ""}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                <Button asChild size="sm" variant="outline"><Link to="/space/$id" params={{ id: item.spaceId }} target="_blank">Ver</Link></Button>
                <Button size="sm" disabled={!!busy} onClick={() => void useAsSpace(item)}>{busy === item.spaceId ? "Copiando…" : "Usar como espacio nuevo"}</Button>
                {ctx.canEdit && item.spaceId !== ctx.spaceId && <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void importHere(item)}><Download />Importar aquí</Button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
