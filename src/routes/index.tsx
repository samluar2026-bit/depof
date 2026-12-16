import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserName } from "@/lib/user";
import { AiAvatar } from "@/components/AiAvatar";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "depof — tu espacio para crear webs" },
    { name: "description", content: "Crea archivos, carpetas y espacios públicos para construir tu web." },
    { property: "og:title", content: "depof" },
    { property: "og:description", content: "Crea archivos, carpetas y espacios públicos para construir tu web." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Index,
});

type Space = { id: string; name: string; owner_name: string; created_at: string };

function Index() {
  const { name, ready, save } = useUserName();
  const [input, setInput] = useState("");
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [mySpaces, setMySpaces] = useState<Space[]>([]);
  const [sharedSpaces, setSharedSpaces] = useState<Space[]>([]);
  const [newSpace, setNewSpace] = useState("");

  const load = async () => {
    const [{ data: allSpaces }, { data: memberships }] = await Promise.all([
      supabase.from("spaces").select("*").order("created_at", { ascending: false }),
      supabase.from("members").select("space_id").eq("user_name", name ?? "").eq("status", "approved"),
    ]);
    const all = allSpaces ?? [];
    const sharedIds = new Set((memberships ?? []).map((member) => member.space_id));
    setSpaces(all);
    setMySpaces(all.filter((space) => space.owner_name === name));
    setSharedSpaces(all.filter((space) => sharedIds.has(space.id) && space.owner_name !== name));
  };
  useEffect(() => { if (name) void load(); }, [name]);

  if (!ready) return <div className="min-h-screen bg-background" />;

  if (!name) return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <form className="w-full max-w-sm rounded-xl border bg-card p-8"
        onSubmit={(e) => { e.preventDefault(); if (input.trim()) save(input.trim()); }}>
        <h1 className="font-mono text-4xl font-bold text-primary">depof</h1>
        <p className="mt-2 text-sm text-muted-foreground">Escribe tu nombre para entrar.</p>
        <input aria-label="Tu nombre" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Tu nombre"
          className="mt-6 w-full rounded-md border bg-input px-3 py-2 text-foreground outline-hidden focus:ring-2 focus:ring-ring" />
        <button className="mt-4 w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">Entrar</button>
      </form>
    </div>
  );

  const create = async () => {
    if (!newSpace.trim()) return;
    const { data } = await supabase.from("spaces").insert({ name: newSpace.trim(), owner_name: name }).select().single();
    if (data) await supabase.from("files").insert({ space_id: data.id, path: "index.html", content: "<h1>Hola desde " + data.name + "</h1>\n<p>Edita este archivo.</p>" });
    setNewSpace(""); void load();
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex items-center justify-between border-b px-6 py-4">
        <span className="font-mono text-2xl font-bold text-primary">depof</span>
        <div className="flex items-center gap-3 text-sm">
          <span className="flex items-center gap-1.5 text-muted-foreground"><AiAvatar name={name} />Hola, {name}</span>
          <button onClick={() => save(null)} className="rounded-md border px-3 py-1">Salir</button>
        </div>
      </header>
      <main className="mx-auto max-w-4xl p-6">
        <h2 className="text-xl font-semibold">Crea tu espacio</h2>
        <div className="mt-3 flex gap-2">
          <input aria-label="Nombre del espacio" value={newSpace} onChange={(e) => setNewSpace(e.target.value)} placeholder="Nombre de tu espacio"
            className="flex-1 rounded-md border bg-input px-3 py-2" />
          <button onClick={create} className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">Crear espacio</button>
        </div>
        <h2 className="mt-10 text-xl font-semibold">Tus espacios</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {mySpaces.map((s) => (
            <Link key={s.id} to="/space/$id" params={{ id: s.id }} className="rounded-lg border bg-card p-4 hover:border-primary">
              <div className="font-mono font-semibold">{s.name}</div>
              <div className="flex items-center gap-1 text-sm text-muted-foreground"><AiAvatar name={s.owner_name} size={14} />de {s.owner_name} (tú)</div>
            </Link>
          ))}
          {mySpaces.length === 0 && <p className="text-muted-foreground">Todavía no has creado espacios.</p>}
        </div>
        <h2 className="mt-10 text-xl font-semibold">Compartidos contigo</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {sharedSpaces.map((s) => (
            <Link key={s.id} to="/space/$id" params={{ id: s.id }} className="rounded-lg border bg-card p-4 hover:border-primary">
              <div className="font-mono font-semibold">{s.name}</div>
              <div className="flex items-center gap-1 text-sm text-muted-foreground"><AiAvatar name={s.owner_name} size={14} />de {s.owner_name}</div>
            </Link>
          ))}
          {sharedSpaces.length === 0 && <p className="text-muted-foreground">No tienes espacios compartidos todavía.</p>}
        </div>
        <h2 className="mt-10 text-xl font-semibold">Espacios públicos</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {spaces.map((s) => (
            <Link key={s.id} to="/space/$id" params={{ id: s.id }} className="rounded-lg border bg-card p-4 hover:border-primary">
              <div className="font-mono font-semibold">{s.name}</div>
              <div className="flex items-center gap-1 text-sm text-muted-foreground"><AiAvatar name={s.owner_name} size={14} />de {s.owner_name}{s.owner_name === name ? " (tú)" : ""}</div>
            </Link>
          ))}
          {spaces.length === 0 && <p className="text-muted-foreground">Aún no hay espacios.</p>}
        </div>
      </main>
    </div>
  );
}
