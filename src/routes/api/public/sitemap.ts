// Sitemap de las webs de los espacios que pidieron "Indexea". Lo lee Google (robots.txt lo anuncia).
// Solo incluye espacios reales de la base oficial de Depof que siguen publicados.
import { createFileRoute } from "@tanstack/react-router";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function build() {
  const { listIndexRequests, spaceUrl } = await import("@/lib/depofIndex.server");
  const rows = await listIndexRequests();
  const lastBySpace = new Map<string, string>();
  for (const r of rows) {
    if (r.data.status === "rechazada") continue;
    if (!lastBySpace.has(r.data.space_id)) lastBySpace.set(r.data.space_id, r.data.updated_at || r.created_at);
  }
  const ids = [...lastBySpace.keys()];
  const urls: { loc: string; lastmod: string }[] = [];
  if (ids.length) {
    const { getOfficialDb } = await import("@/lib/officialDb.server");
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await getOfficialDb().from("spaces").select("id, domain").in("id", ids.slice(i, i + 200));
      for (const s of data ?? []) if (s.domain) urls.push({ loc: spaceUrl(s.domain), lastmod: lastBySpace.get(s.id)! });
    }
  }
  const body = urls.map((u) => `  <url><loc>${esc(u.loc)}</loc><lastmod>${esc(u.lastmod.slice(0, 10))}</lastmod></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export const Route = createFileRoute("/api/public/sitemap")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return new Response(await build(), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900" } });
        } catch {
          return new Response("Sitemap no disponible", { status: 503, headers: { "Cache-Control": "no-store" } });
        }
      },
    },
  },
});
