import { createFileRoute } from "@tanstack/react-router";

type SpaceInfo = { name?: string | null; logo_url?: string | null };

const cleanDomain = (value: string) => value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
const escapeXml = (value: string) => value.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c] ?? c);

async function getSpace(domain: string): Promise<SpaceInfo | null> {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data } = await supabase.from("spaces").select("*").eq("domain", domain).maybeSingle();
  const space = (data as (SpaceInfo & { id?: string }) | null) ?? null;
  if (space?.id) {
    // Logo del espacio web compartido (.depof/space-logo.json), el mismo que ven todos en el editor.
    const { data: row } = await supabase.from("files").select("content").eq("space_id", space.id).eq("path", ".depof/space-logo.json").maybeSingle();
    try {
      const logo = (JSON.parse((row as { content?: string | null } | null)?.content ?? "{}") as { logo?: unknown }).logo;
      if (typeof logo === "string" && /^data:image\/(png|jpeg|webp|gif);base64,/.test(logo)) space.logo_url = logo;
    } catch { /* sin logo compartido */ }
  }
  return space;
}

async function handle(splat: string) {
  const [kind, raw = ""] = splat.split("/");
  const domain = cleanDomain(raw.replace(/\.(svg|json)$/, ""));
  if (!domain) return new Response("Not found", { status: 404 });
  const space = await getSpace(domain);
  const name = (space?.name || domain).slice(0, 60);

  if (kind === "icon") {
    const letter = escapeXml((name.trim()[0] || "D").toUpperCase());
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#2563eb"/><text x="256" y="256" dy=".35em" text-anchor="middle" font-family="Arial, sans-serif" font-size="280" font-weight="700" fill="#fff">${letter}</text></svg>`;
    return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=3600" } });
  }

  if (kind === "manifest") {
    const base = `/p/${domain}`;
    const icons: Array<Record<string, string>> = [
      { src: "/pwa-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `/api/public/pwa/icon/${domain}.svg`, sizes: "any", type: "image/svg+xml", purpose: "any" },
    ];
    if (space?.logo_url) icons.unshift({ src: space.logo_url, sizes: "512x512", purpose: "any" });
    const manifest = { id: base, name, short_name: name.slice(0, 12), description: `${name} — hecho con depof`, start_url: base, scope: base, display: "standalone", background_color: "#ffffff", theme_color: "#2563eb", icons };
    return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300" } });
  }

  return new Response("Not found", { status: 404 });
}

export const Route = createFileRoute("/api/public/pwa/$")({
  server: {
    handlers: {
      GET: ({ params }) => handle(params._splat ?? ""),
    },
  },
});
