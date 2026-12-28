// Depof → Importar desde GitHub (cuenta propia del usuario).
// Usa la misma app OAuth "Depof" que Exportar a GitHub. El usuario autoriza la app, elige un repositorio
// y esta función devuelve sus archivos para ponerlos en su espacio de Depof.
// El token de GitHub nunca se guarda ni llega al navegador: viaja cifrado (AES-GCM, 15 min) entre los
// dos pasos y se revoca al terminar la importación.
// Secretos (Supabase Depof → Edge Functions → Secrets), los mismos de la exportación:
// GITHUB_OAUTH_CLIENT_ID y GITHUB_OAUTH_CLIENT_SECRET.

const ALLOWED_ORIGIN = /^https:\/\/([a-z0-9-]+\.)*(lovable\.app|lovableproject\.com|lovable\.dev)$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
const MAX_FILES = 1500;
const MAX_BYTES = 25 * 1024 * 1024;
const MAX_FILE_BYTES = 3 * 1024 * 1024;
const HANDLE_TTL_MS = 15 * 60_000;
const SKIP_DIRS = ["node_modules", ".git", ".depof", ".next", ".vercel", ".cache"];
const IMAGE_TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", ico: "image/x-icon", avif: "image/avif", bmp: "image/bmp" };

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

async function gh(path: string, token: string) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Depof-Import" },
    signal: AbortSignal.timeout(30000),
  });
  const raw = await res.text();
  let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 200) }; }
  if (!res.ok) { const err = new Error(data?.message || `GitHub respondió HTTP ${res.status}`); (err as any).status = res.status; throw err; }
  return data;
}

// ---- Token cifrado entre pasos (nunca en claro fuera de esta función) ----
const b64u = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function aesKey(secret: string) {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`depof-github-import:${secret}`));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function seal(secret: string, token: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new TextEncoder().encode(JSON.stringify({ t: token, exp: Date.now() + HANDLE_TTL_MS }));
  const enc = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), body));
  return `${b64u(iv)}.${b64u(enc)}`;
}
async function unseal(secret: string, handle: unknown): Promise<string | null> {
  if (typeof handle !== "string" || handle.length > 2000 || !handle.includes(".")) return null;
  try {
    const [iv, enc] = handle.split(".");
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv) }, await aesKey(secret), unb64u(enc));
    const data = JSON.parse(new TextDecoder().decode(plain));
    return typeof data?.t === "string" && Number(data?.exp) > Date.now() ? data.t : null;
  } catch { return null; }
}

async function revoke(clientId: string, clientSecret: string, token: string) {
  try {
    await fetch(`https://api.github.com/applications/${clientId}/token`, {
      method: "DELETE",
      headers: { Accept: "application/vnd.github+json", Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`, "Content-Type": "application/json", "User-Agent": "Depof-Import" },
      body: JSON.stringify({ access_token: token }),
    });
  } catch { /* sin importancia */ }
}

function validPath(p: string) {
  return p.length > 0 && p.length <= 180 && !p.includes("\\") && !p.split("/").some((part) => !part || part === "." || part === "..");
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
  if (!clientId || !clientSecret) return json({ error: "La app de GitHub de Depof aún no está configurada." }, 503);

  // Paso 1: código OAuth → lista de repositorios del usuario.
  if (input?.action === "repos") {
    const code = input.code;
    if (typeof code !== "string" || code.length < 6 || code.length > 200) return json({ error: "Falta el código de autorización de GitHub." }, 400);
    let token = "";
    try {
      const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: typeof input.redirectUri === "string" ? input.redirectUri : undefined }),
        signal: AbortSignal.timeout(20000),
      });
      const tokenData = await tokenRes.json().catch(() => ({}));
      token = tokenData?.access_token ?? "";
      if (!token) return json({ error: tokenData?.error_description || "GitHub no aceptó la autorización. Vuelve a intentarlo." }, 401);
    } catch { return json({ error: "No se pudo contactar con GitHub para autorizar." }, 502); }
    try {
      const user = await gh("/user", token);
      const repos: any[] = [];
      for (let page = 1; page <= 5; page++) {
        const batch = await gh(`/user/repos?per_page=100&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member`, token);
        if (!Array.isArray(batch)) break;
        repos.push(...batch);
        if (batch.length < 100) break;
      }
      return json({
        ok: true,
        login: user.login,
        avatar: user.avatar_url ?? null,
        handle: await seal(clientSecret, token),
        repos: repos.map((r) => ({ fullName: r.full_name, name: r.name, private: !!r.private, branch: r.default_branch || "main", sizeKb: r.size ?? 0, updatedAt: r.pushed_at ?? r.updated_at ?? null, description: r.description ?? null })),
      });
    } catch (e) {
      await revoke(clientId, clientSecret, token);
      return json({ error: `GitHub: ${(e as Error).message}` }, 502);
    }
  }

  // Paso 2: repositorio elegido → archivos.
  if (input?.action === "files") {
    const token = await unseal(clientSecret, input.handle);
    if (!token) return json({ error: "La conexión con GitHub caducó. Vuelve a conectar tu cuenta." }, 401);
    const fullName = String(input.repo ?? "");
    if (!/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(fullName)) return json({ error: "Repositorio no válido." }, 400);
    try {
      const repo = await gh(`/repos/${fullName}`, token);
      const branch = typeof input.branch === "string" && /^[A-Za-z0-9._\/-]{1,200}$/.test(input.branch) ? input.branch : (repo.default_branch || "main");
      let tree: any;
      try { tree = await gh(`/repos/${fullName}/git/trees/${encodeURIComponent(branch)}?recursive=1`, token); }
      catch (e) { if ((e as any).status === 409 || (e as any).status === 404) return json({ ok: true, repo: fullName, branch, files: [], skipped: 0, truncated: false }); throw e; }
      let skipped = 0;
      const blobs = (tree.tree ?? []).filter((item: any) => {
        if (item.type !== "blob") return false;
        const parts = String(item.path).split("/");
        if (parts.some((p: string) => SKIP_DIRS.includes(p)) || !validPath(item.path) || (item.size ?? 0) > MAX_FILE_BYTES) { skipped++; return false; }
        return true;
      });
      if (blobs.length > MAX_FILES) return json({ error: `El repositorio tiene ${blobs.length} archivos; el máximo para importar es ${MAX_FILES}.` }, 413);
      const total = blobs.reduce((sum: number, b: any) => sum + (b.size ?? 0), 0);
      if (total > MAX_BYTES) return json({ error: "El repositorio supera 25 MB para importar." }, 413);

      const out: { path: string; content: string }[] = [];
      const queue = blobs.slice();
      const fatal = new TextDecoder("utf-8", { fatal: true });
      const worker = async () => {
        while (queue.length) {
          const item = queue.shift();
          const blob = await gh(`/repos/${fullName}/git/blobs/${item.sha}`, token);
          const bin = Uint8Array.from(atob(String(blob.content ?? "").replace(/\n/g, "")), (c) => c.charCodeAt(0));
          try { out.push({ path: item.path, content: fatal.decode(bin) }); continue; } catch { /* binario */ }
          const ext = String(item.path).split(".").pop()?.toLowerCase() ?? "";
          if (IMAGE_TYPES[ext]) out.push({ path: item.path, content: `data:${IMAGE_TYPES[ext]};base64,${String(blob.content ?? "").replace(/\n/g, "")}` });
          else skipped++;
        }
      };
      await Promise.all(Array.from({ length: Math.min(8, blobs.length || 1) }, worker));
      out.sort((a, b) => a.path.localeCompare(b.path));
      return json({ ok: true, repo: fullName, branch, files: out, skipped, truncated: !!tree.truncated });
    } catch (e) {
      const status = (e as any)?.status;
      return json({ error: `GitHub: ${(e as Error).message}${status === 404 ? " (no tienes acceso a ese repositorio)" : ""}` }, 502);
    } finally {
      if (input.keep !== true) await revoke(clientId, clientSecret, token);
    }
  }

  return json({ error: "Acción no válida" }, 400);
});
