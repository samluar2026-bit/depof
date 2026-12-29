// Sitemap público de las webs publicadas en Depof. Google puede descubrirlas sin pedir Indexea manualmente.
import { createFileRoute } from "@tanstack/react-router";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function build() {
  const { getOfficialDb } = await import("@/lib/officialDb.server");
  const db = getOfficialDb();
  const urls: { loc: string; lastmod: string }[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db.from("spaces").select("domain, created_at, is_private").not("domain", "is", null).eq("is_private", false).order("created_at", { ascending: false }).range(offset, offset + 499);
    if (error) throw error;
    const rows = data ?? [];
    for (const space of rows) {
      if (!space.domain) continue;
      urls.push({
        loc: `https://depof.lovable.app/p/${encodeURIComponent(space.domain)}`,
        lastmod: String(space.created_at ?? new Date().toISOString()).slice(0, 10),
      });
    }
    if (rows.length < 500) break;
  }
  const body = urls.map((u) => `  <url><loc>${esc(u.loc)}</loc><lastmod>${esc(u.lastmod)}</lastmod></url>`).join("\n");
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
