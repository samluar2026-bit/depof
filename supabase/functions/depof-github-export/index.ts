// Depof → Exportar a GitHub (cuenta propia del usuario).
// Flujo OAuth de GitHub: el usuario autoriza la app "Depof" en su cuenta, esta función cambia el
// código por un token, crea el repositorio en ESA cuenta y sube todos los archivos en un solo commit.
// El token del usuario nunca se guarda: se usa durante la exportación y se descarta.
// Secretos (Supabase Depof → Edge Functions → Secrets): GITHUB_OAUTH_CLIENT_ID y GITHUB_OAUTH_CLIENT_SECRET.

const ALLOWED_ORIGIN = /^https:\/\/([a-z0-9-]+\.)*(lovable\.app|lovableproject\.com|lovable\.dev)$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
const MAX_FILES = 1500;
const MAX_BYTES = 40 * 1024 * 1024;

function cors(req: Request) {
  const origin = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN.test(origin) ? origin : "https://depof.lovable.app",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
    "Vary": "Origin",
  };
}

async function gh(path: string, token: string, init: RequestInit = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      "User-Agent": "Depof-Export",
    },
    signal: AbortSignal.timeout(30000),
  });
  const raw = await res.text();
  let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 200) }; }
  if (!res.ok) {
    const err = new Error(data?.message || `GitHub respondió HTTP ${res.status}`);
    (err as any).status = res.status;
    throw err;
  }
  return data;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function validPath(p: unknown): p is string {
  return typeof p === "string" && p.length > 0 && p.length <= 400 && !p.startsWith("/") &&
    !p.split("/").some((part) => !part || part === "." || part === ".." || part === ".git");
}

Deno.serve(async (req) => {
  const headers = cors(req);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const clientId = Deno.env.get("GITHUB_OAUTH_CLIENT_ID") ?? "";
  const clientSecret = Deno.env.get("GITHUB_OAUTH_CLIENT_SECRET") ?? "";
  let input: any;
  try { input = await req.json(); } catch { return json({ error: "JSON no válido" }, 400); }

  if (input?.action === "config") return json({ ready: Boolean(clientId && clientSecret), clientId: clientId || null });
  if (input?.action !== "export") return json({ error: "Acción no válida" }, 400);
  if (!clientId || !clientSecret) return json({ error: "La app de GitHub de Depof aún no está configurada (faltan GITHUB_OAUTH_CLIENT_ID y GITHUB_OAUTH_CLIENT_SECRET)." }, 503);

  const { code, redirectUri, files } = input;
  const repoName = String(input.repoName ?? "").trim();
  const isPrivate = input.private === true;
  const description = typeof input.description === "string" ? input.description.slice(0, 300) : "Web creada con Depof";
  if (typeof code !== "string" || code.length < 6 || code.length > 200) return json({ error: "Falta el código de autorización de GitHub." }, 400);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(repoName)) return json({ error: "Nombre de repositorio no válido (letras, números, . _ -)." }, 400);
  if (!Array.isArray(files) || files.length < 1 || files.length > MAX_FILES) return json({ error: `Envía entre 1 y ${MAX_FILES} archivos.` }, 400);
  const seen = new Set<string>();
  let total = 0;
  for (const f of files) {
    if (!f || !validPath(f.path) || typeof f.content !== "string" || seen.has(f.path) || (f.encoding !== "utf-8" && f.encoding !== "base64")) {
      return json({ error: `Ruta no válida o repetida: ${String(f?.path ?? "").slice(0, 80)}` }, 400);
    }
    seen.add(f.path);
    total += f.content.length;
    if (total > MAX_BYTES) return json({ error: "El espacio supera 40 MB para exportar." }, 413);
  }

  // 1. Código → token (solo en memoria).
  let token = "";
  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: typeof redirectUri === "string" ? redirectUri : undefined }),
      signal: AbortSignal.timeout(20000),
    });
    const tokenData = await tokenRes.json().catch(() => ({}));
    token = tokenData?.access_token ?? "";
    if (!token) return json({ error: tokenData?.error_description || "GitHub no aceptó la autorización. Vuelve a intentarlo." }, 401);
  } catch {
    return json({ error: "No se pudo contactar con GitHub para autorizar." }, 502);
  }

  try {
    const user = await gh("/user", token);
    // 2. Crear el repositorio en la cuenta del usuario (si el nombre existe, prueba nombre-2, nombre-3…).
    let repo: any = null;
    for (let i = 0; i < 6 && !repo; i++) {
      const name = i === 0 ? repoName : `${repoName}-${i + 1}`;
      try {
        repo = await gh("/user/repos", token, { method: "POST", body: JSON.stringify({ name, description, private: isPrivate, auto_init: true, has_wiki: false, has_projects: false }) });
      } catch (e) {
        if ((e as any).status !== 422) throw e;
      }
    }
    if (!repo) return json({ error: "Ya tienes repositorios con ese nombre. Prueba otro nombre." }, 409);
    const full = `/repos/${repo.owner.login}/${repo.name}`;
    const branch = repo.default_branch || "main";

    // 3. Esperar el commit inicial (auto_init) y tomar su árbol.
    let baseSha = "";
    for (let i = 0; i < 8 && !baseSha; i++) {
      try { baseSha = (await gh(`${full}/git/ref/heads/${branch}`, token)).object.sha; } catch { await wait(800); }
    }
    if (!baseSha) throw new Error("GitHub tardó demasiado en preparar el repositorio.");

    // 4. Blobs → árbol → commit → mover la rama.
    const tree: { path: string; mode: string; type: string; sha: string }[] = [];
    const queue = files.slice();
    const worker = async () => {
      while (queue.length) {
        const f = queue.shift();
        const blob = await gh(`${full}/git/blobs`, token, { method: "POST", body: JSON.stringify({ content: f.content, encoding: f.encoding }) });
        tree.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, files.length) }, worker));
    const newTree = await gh(`${full}/git/trees`, token, { method: "POST", body: JSON.stringify({ tree }) });
    const commit = await gh(`${full}/git/commits`, token, { method: "POST", body: JSON.stringify({ message: "Exportado desde Depof 🚀", tree: newTree.sha, parents: [baseSha] }) });
    await gh(`${full}/git/refs/heads/${branch}`, token, { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: true }) });

    return json({ ok: true, owner: user.login, repo: repo.name, url: repo.html_url, private: repo.private, files: tree.length });
  } catch (e) {
    const status = (e as any)?.status;
    return json({ error: `GitHub: ${(e as Error).message}${status === 403 ? " (revisa que hayas dado permiso de repositorios)" : ""}` }, 502);
  } finally {
    // Revocar el token para no dejar acceso abierto.
    try {
      await fetch(`https://api.github.com/applications/${clientId}/token`, {
        method: "DELETE",
        headers: { Accept: "application/vnd.github+json", Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`, "Content-Type": "application/json", "User-Agent": "Depof-Export" },
        body: JSON.stringify({ access_token: token }),
      });
    } catch { /* sin importancia */ }
  }
});
