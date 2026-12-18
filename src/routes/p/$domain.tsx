import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { buildPreview } from "@/lib/preview";

export const Route = createFileRoute("/p/$domain")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.domain} — publicado con depof` },
      { name: "description", content: "Web publicada con depof." },
      { name: "theme-color", content: "#2563eb" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: params.domain },
    ],
    links: [
      { rel: "manifest", href: `/api/public/pwa/manifest/${params.domain.toLowerCase()}` },
      { rel: "apple-touch-icon", href: "/pwa-icon-192.png" },
    ],
  }),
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

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/depof-sw.js", { scope: `/p/${domain.toLowerCase()}` }).catch(() => {});
  }, [domain]);

  if (missing) return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div className="space-y-3"><h1 className="font-mono text-2xl font-bold">No existe /p/{domain}</h1><p className="text-muted-foreground">Nadie ha publicado una web con ese dominio todavía.</p><Link to="/" className="text-primary underline">Ir a depof</Link></div>
    </main>
  );
  if (html === null) return <main className="grid min-h-screen place-items-center font-mono text-muted-foreground">Cargando…</main>;
  return (
    <>
      <iframe title={domain} sandbox="allow-scripts allow-forms allow-modals" srcDoc={html} className="fixed inset-0 h-screen w-screen border-0 bg-white" />
      <InstallPrompt domain={domain} />
    </>
  );
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

function InstallPrompt({ domain }: { domain: string }) {
  const [open, setOpen] = useState(false);
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).has("instalar");
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    if (wanted && !standalone) setOpen(true);
    const onPrompt = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); };
    const onInstalled = () => { setInstalled(true); setEvent(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  const close = () => {
    setOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.delete("instalar");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  };

  const install = async () => {
    if (!event) return;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === "accepted") setInstalled(true);
    setEvent(null);
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Instalar app">
      <div className="relative w-full max-w-sm rounded-lg border bg-background p-5 text-center shadow-lg">
        <button type="button" onClick={close} className="absolute right-3 top-3 rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
        <img src="/pwa-icon-192.png" alt="" className="mx-auto mb-3 size-20 rounded-2xl shadow" />
        <h2 className="font-mono text-lg font-bold">Instalar {domain}</h2>
        {installed ? (
          <p className="mt-2 text-sm text-muted-foreground">✅ ¡Listo! Ya puedes abrirla desde tu pantalla de inicio.</p>
        ) : event ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">Descárgala como app en este dispositivo.</p>
            <button type="button" onClick={() => void install()} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"><Download className="size-4" /> Instalar app</button>
          </>
        ) : isIos ? (
          <p className="mt-2 text-sm text-muted-foreground">En Safari toca <Share className="inline size-4" /> Compartir y luego «Añadir a pantalla de inicio».</p>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Abre el menú ⋮ de tu navegador y elige «Instalar app» o «Añadir a pantalla de inicio».</p>
        )}
      </div>
    </div>
  );
}
