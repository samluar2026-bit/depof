// Depof Browser · página propia de cada web publicada: https://depof.lovable.app/b/<dominio>
// El título, la descripción y el logo SEO salen en el HTML del servidor, así Google y los buscadores los leen.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BrowserSiteView } from "@/components/browser/DepofBrowser";
import { DEPOF_DB_PUBLISHABLE_KEY, DEPOF_DB_URL } from "@/integrations/supabase/client";
import { getBrowserSiteByDomain, type BrowserSite } from "@/lib/depofBrowser";

const COLUMNS = "id,space_id,domain,title,description,logo,is_private,publisher_id,publisher_name,created_at,updated_at";

async function publicSite(domain: string): Promise<BrowserSite | null> {
  try {
    const url = `${DEPOF_DB_URL}/rest/v1/depof_browser_sites?select=${COLUMNS}&is_private=eq.false&domain=eq.${encodeURIComponent(domain.toLowerCase())}&limit=1`;
    const res = await fetch(url, { headers: { apikey: DEPOF_DB_PUBLISHABLE_KEY, Accept: "application/json" } });
    if (!res.ok) return null;
    const rows = (await res.json()) as BrowserSite[];
    return rows[0] ?? null;
  } catch { return null; }
}

export const Route = createFileRoute("/b/$domain")({
  loader: ({ params }) => publicSite(params.domain),
  head: ({ loaderData, params }) => {
    const site = loaderData as BrowserSite | null | undefined;
    const title = site?.title ?? params.domain;
    const description = site?.description || `${params.domain} — web publicada en Depof Browser.`;
    const url = `https://depof.lovable.app/b/${params.domain.toLowerCase()}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        { property: "og:site_name", content: "Depof Browser" },
        { name: "twitter:card", content: "summary" },
        ...(site ? [] : [{ name: "robots", content: "noindex" }]),
      ],
      links: [
        { rel: "canonical", href: url },
        ...(site?.logo ? [{ rel: "icon", href: site.logo }] : []),
      ],
    };
  },
  component: BrowserSitePage,
});

function BrowserSitePage() {
  const { domain } = Route.useParams();
  const fromServer = Route.useLoaderData() as BrowserSite | null;
  const [site, setSite] = useState<BrowserSite | null | undefined>(fromServer ?? undefined);
  // Las webs privadas no salen en el servidor: se piden con la sesión de quien las publicó.
  useEffect(() => {
    if (fromServer) return;
    void getBrowserSiteByDomain(domain).then((s) => setSite(s)).catch(() => setSite(null));
  }, [domain, fromServer]);

  if (site === undefined) return <main className="grid min-h-screen place-items-center text-sm text-muted-foreground">Cargando…</main>;
  if (!site) return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div className="space-y-3">
        <h1 className="font-mono text-2xl font-bold">{domain}</h1>
        <p className="text-muted-foreground">Esta web no existe en Depof Browser o es privada.</p>
        <Link to="/" className="text-primary underline">Ir a Depof</Link>
      </div>
    </main>
  );
  return <div className="fixed inset-0 flex flex-col"><BrowserSiteView site={site} /></div>;
}
