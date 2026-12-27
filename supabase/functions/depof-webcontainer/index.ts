// depof-webcontainer: entrega la clave de la API de WebContainer (StackBlitz) a las páginas de Depof
// que ejecutan Node.js en el navegador (/node/<spaceId>). La clave se guarda como secreto
// WEBCONTAINER_API_KEY en este proyecto de Supabase; nunca en el código ni en GitHub.
// WebContainer la usa en el navegador (configureAPIKey), así que solo se entrega a orígenes de Depof.
const ALLOWED = [/^https:\/\/depof\.lovable\.app$/, /^https:\/\/[a-z0-9-]+\.lovable\.app$/, /^https:\/\/[a-z0-9-]+\.lovableproject\.com$/, /^https:\/\/[a-z0-9-]+\.lovable\.dev$/, /^http:\/\/localhost(:\d+)?$/];

Deno.serve((req) => {
  const origin = req.headers.get("origin") ?? "";
  const allowed = ALLOWED.some((re) => re.test(origin));
  const headers = {
    "Access-Control-Allow-Origin": allowed ? origin : "https://depof.lovable.app",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (!allowed) return new Response(JSON.stringify({ error: "Origen no permitido" }), { status: 403, headers });
  const key = (Deno.env.get("WEBCONTAINER_API_KEY") ?? "").trim();
  if (!key) return new Response(JSON.stringify({ configured: false }), { headers });
  return new Response(JSON.stringify({ configured: true, key }), { headers });
});
