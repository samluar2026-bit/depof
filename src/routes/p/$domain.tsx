import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { buildPreview } from "@/lib/preview";

export const Route = createFileRoute("/p/$domain")({
  head: ({ params }) => ({ meta: [{ title: `${params.domain} — publicado con depof` }, { name: "description", content: "Web publicada con depof." }] }),
  component: PublishedPage,
});

function PublishedPage() {
  const { domain } = Route.useParams();
  const [html, setHtml] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    void (async () => {
      const { data: space } = await supabase.from("spaces").select("id").eq("domain", domain.toLowerCase()).maybeSingle();
      if (!space) { setMissing(true); return; }
      const { data: files } = await supabase.from("files").select("path, content").eq("space_id", space.id);
      const list = files ?? [];
      setHtml(buildPreview(list, list.find((f) => f.path === "index.html") ?? list[0], { spaceId: space.id }));
    })();
  }, [domain]);

  if (missing) return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div className="space-y-3"><h1 className="font-mono text-2xl font-bold">No existe /p/{domain}</h1><p className="text-muted-foreground">Nadie ha publicado una web con ese dominio todavía.</p><Link to="/" className="text-primary underline">Ir a depof</Link></div>
    </main>
  );
  if (html === null) return <main className="grid min-h-screen place-items-center font-mono text-muted-foreground">Cargando…</main>;
  return <iframe title={domain} sandbox="allow-scripts allow-forms allow-modals" srcDoc={html} className="fixed inset-0 h-screen w-screen border-0 bg-white" />;
}
