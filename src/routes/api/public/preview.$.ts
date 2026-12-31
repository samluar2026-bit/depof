// Depof · Vista previa con URL real: https://depof.lovable.app/api/public/preview/<espacio>/<archivo>
// - Páginas dentro del iframe de Depof (Sec-Fetch-Dest: iframe o ?embed=1): devuelve un cargador
//   mínimo; el editor le envía la página con tus cambios sin guardar. La dirección sigue siendo real,
//   así los enlaces (about.html, /productos), fetch("datos.json") e imágenes van a URLs de verdad.
// - Abierta en una pestaña: construye la versión guardada del espacio.
// - Otros archivos (CSS, JSON, imágenes…): los sirve tal cual con su tipo.
// Todo va con CSP sandbox: el código del espacio corre en un origen aislado, sin acceso a Depof.
import { createFileRoute } from "@tanstack/react-router";
import { fetchAllRows } from "@/lib/fetchAllRows";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SANDBOX = "sandbox allow-scripts allow-forms allow-modals allow-popups allow-downloads allow-pointer-lock";
const BASE_HEADERS = { "Content-Security-Policy": SANDBOX, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", json: "application/json; charset=utf-8",
  txt: "text/plain; charset=utf-8", md: "text/plain; charset=utf-8", csv: "text/csv; charset=utf-8", xml: "application/xml; charset=utf-8",
  svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", ico: "image/x-icon",
  mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", mp4: "video/mp4", webm: "video/webm",
  woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", wasm: "application/wasm",
  webmanifest: "application/manifest+json", yaml: "text/plain; charset=utf-8", yml: "text/plain; charset=utf-8",
};

const LOADER = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>(function(){var done=false;
addEventListener("message",function(e){var d=e.data;if(done||e.source!==parent||!d||d.__depofPreview!=="html")return;done=true;document.open();document.write(d.html);document.close();});
function ask(){if(!done)parent.postMessage({__depofPreview:"ready",path:location.pathname,search:location.search,hash:location.hash},"*")}
ask();setTimeout(ask,300);setTimeout(function(){if(!done){var u=new URL(location.href);u.searchParams.delete("embed");u.searchParams.set("guardada","1");location.replace(u.href)}},5000);})();</script></body></html>`;

const HTML_TYPE = "text/html; charset=utf-8";
const html = (body: string, status = 200) => new Response(body, { status, headers: { ...BASE_HEADERS, "Content-Type": HTML_TYPE } });

async function handle(request: Request, splat: string) {
  const [first, ...rest] = splat.split("/");
  const spaceId = first ?? "";
  if (!UUID.test(spaceId)) return html("<h1>Espacio no válido</h1>", 400);
  const url = new URL(request.url);
  const wanted = rest.join("/");
  if (/(^|\/)\.depof(\/|$)/.test(decodeURIComponent(wanted))) return html("<h1>No encontrado</h1>", 404);

  const { getOfficialDb } = await import("@/lib/officialDb.server");
  const { authClient } = await import("@/integrations/supabase/authClient");
  const db = getOfficialDb();

  // El cliente usa service_role y omite RLS: autorizar el espacio privado antes de leer archivos.
  const { data: space, error: spaceError } = await db.from("spaces")
    .select("id, owner_name, is_private")
    .eq("id", spaceId)
    .maybeSingle();
  if (spaceError) return html("<h1>No se pudo comprobar el espacio</h1>", 500);
  if (!space) return html("<h1>Espacio no encontrado</h1>", 404);

  if (space.is_private) {
    const authorization = request.headers.get("authorization") ?? "";
    const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    if (!token) return html("<h1>Este espacio es privado. Inicia sesión para continuar.</h1>", 401);

    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return html("<h1>Sesión no válida</h1>", 401);

    const { data: identity, error: identityError } = await db
      .from("depof_identities")
      .select("depof_name")
      .eq("user_id", authData.user.id)
      .maybeSingle();
    if (identityError) return html("<h1>No se pudo comprobar tu identidad de Depof</h1>", 500);
    const depofName = identity?.depof_name;
    if (typeof depofName !== "string" || !depofName.trim()) {
      return html("<h1>Cuenta sin identidad de Depof</h1>", 403);
    }

    const normalize = (value: string | null | undefined) =>
      (value ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
    const isOwner = normalize(space.owner_name) === normalize(depofName);
    if (!isOwner) {
      const { data: memberships, error: memberError } = await db.from("members")
        .select("user_name")
        .eq("space_id", spaceId)
        .eq("status", "approved");
      if (memberError) return html("<h1>No se pudo comprobar la colaboración</h1>", 500);
      const isApprovedCollaborator = (memberships ?? []).some(
        (member) => normalize(member.user_name) === normalize(depofName),
      );
      if (!isApprovedCollaborator) return html("<h1>No tienes acceso a este espacio privado</h1>", 403);
    }
  }
  const { data, error } = await fetchAllRows((from, to) => db.from("files").select("path, content, is_folder").eq("space_id", spaceId).not("path", "like", ".depof/%").order("path").range(from, to));
  if (error) return html("<h1>No se pudo leer el espacio</h1>", 500);
  // Archivos privados de espacios públicos: esta ruta lee con permisos de servidor (sin RLS), así que se quitan aquí.
  const { data: privacy } = await (db as unknown as { from: (t: string) => any }).from("file_privacy").select("path").eq("space_id", spaceId);
  const privatePaths = ((privacy ?? []) as { path: string }[]).map((p) => p.path);
  const isPrivate = (path: string) => privatePaths.some((p) => path === p || path.startsWith(`${p}/`));
  const files = (data ?? []).filter((f) => !f.is_folder && !isPrivate(f.path as string)).map((f) => ({ path: f.path as string, content: (f.content as string | null) ?? "" }));
  if (!files.length) return html("<p style='font-family:system-ui;padding:16px'>Este espacio todavía no tiene archivos.</p>", 404);

  const { resolvePreviewPath, buildPreviewPage } = await import("@/lib/preview");
  const path = resolvePreviewPath(files, wanted);
  const ext = (path.match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();
  // Un .depof abierto como página (no pedido con fetch) se ejecuta en la vista previa de Depof.
  const isPage = ext === "html" || ext === "htm" || (ext === "depof" && ["document", "iframe"].includes(request.headers.get("sec-fetch-dest") ?? ""));
  if (isPage) {
    const embedded = url.searchParams.get("embed") === "1" || (request.headers.get("sec-fetch-dest") === "iframe" && url.searchParams.get("guardada") !== "1");
    if (embedded) return html(LOADER);
    const { data: resumerMeta } = await db.from("files").select("content").eq("space_id", spaceId).eq("path", ".depof/resumer.json").maybeSingle();
    let resumerEnabled = false;
    try { resumerEnabled = JSON.parse(resumerMeta?.content ?? "{}").enabled === true; } catch { /* */ }
    const page = buildPreviewPage(files, path, { spaceId });
    if (resumerEnabled) {
      const { injectDepofResumer } = await import("@/lib/depofResumerEmbed");
      const { data: spaceInfo } = await db.from("spaces").select("name").eq("id", spaceId).maybeSingle();
      return html(injectDepofResumer(page, spaceId, spaceInfo?.name ?? "Web publicada", files));
    }
    return html(page);
  }
  const file = files.find((f) => f.path === path);
  if (!file) return html("<h1>404 · No existe " + path.replace(/[<>&"]/g, "") + "</h1>", 404);
  const type = TYPES[ext] ?? "application/octet-stream";
  const dataUrl = file.content.match(/^data:([^;,]+)?(;base64)?,([\s\S]*)$/);
  if (dataUrl) {
    const payload = dataUrl[3] ?? "";
    const bytes = dataUrl[2] ? Uint8Array.from(atob(payload), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(payload));
    return new Response(bytes.buffer as ArrayBuffer, { headers: { ...BASE_HEADERS, "Content-Type": dataUrl[1] || type, "Access-Control-Allow-Origin": "*" } });
  }
  return new Response(file.content, { headers: { ...BASE_HEADERS, "Content-Type": type, "Access-Control-Allow-Origin": "*" } });
}

export const Route = createFileRoute("/api/public/preview/$")({
  server: {
    handlers: {
      GET: ({ request, params }) => handle(request, params._splat ?? ""),
    },
  },
});
