const corsHeaders = {
  "Access-Control-Allow-Origin": "https://depof.lovable.app",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: corsHeaders });

async function gh(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch("https://api.github.com" + path, {
    ...init,
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(30000),
  });
  const raw = await response.text();
  let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 500) }; }
  if (!response.ok) { const e = new Error(data.message || `GitHub HTTP ${response.status}`); (e as any).status = response.status; throw e; }
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const serviceKey = Deno.env.get("depof_service_role_key") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey || req.headers.get("apikey") !== serviceKey) return json({ error: "No autorizado" }, 401);
  const token = Deno.env.get("GITHUB_TOKEN");
  if (!token) return json({ error: "Falta configurar GITHUB_TOKEN en los secretos de Supabase." }, 503);
  let stage = "validar solicitud";
  try {
    const input = await req.json();
    if (input.action === "status") {
      try {
        const page = await gh(`/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/pages`, token);
        return json({ status: page.status || "building", url: page.html_url || `https://${input.owner}.github.io/${input.repo}/`, build_type: page.build_type || "legacy" });
      } catch (e) {
        if ((e as any).status === 404) return json({ status: "building", url: `https://${input.owner}.github.io/${input.repo}/` });
        throw e;
      }
    }
    if (input.action === "domain" || input.action === "domain_status" || input.action === "domain_https") {
      const owner = String(input.owner ?? ""), repo = String(input.repo ?? "");
      if (!/^[A-Za-z0-9-]{1,39}$/.test(owner) || !/^[A-Za-z0-9._-]{1,100}$/.test(repo)) return json({ error: "Repositorio no válido." }, 400);
      const me = await gh("/user", token);
      if (String(me.login).toLowerCase() !== owner.toLowerCase()) return json({ error: "Ese repositorio no es de la cuenta de Depof." }, 403);
      const path = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pages`;
      if (input.action === "domain") {
        const raw = input.domain == null ? "" : String(input.domain).trim().toLowerCase();
        const domain = raw.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/\.$/, "");
        if (domain && !/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(domain)) return json({ error: "Ese dominio no es válido. Ejemplo: miweb.com o www.miweb.com" }, 400);
        if (/(^|\.)(github\.io|lovable\.app|lovable\.dev|supabase\.co)$/.test(domain)) return json({ error: "Ese dominio no se puede usar: tiene que ser un dominio tuyo." }, 400);
        stage = domain ? "conectar el dominio personalizado en GitHub Pages" : "quitar el dominio personalizado";
        await gh(path, token, { method: "PUT", body: JSON.stringify({ cname: domain || null }) });
        return json({ success: true, domain: domain || null });
      }
      if (input.action === "domain_https") {
        stage = "activar HTTPS en el dominio";
        await gh(path, token, { method: "PUT", body: JSON.stringify({ https_enforced: true }) });
        return json({ success: true });
      }
      stage = "consultar el dominio";
      const page = await gh(path, token);
      let health: any = null;
      if (page.cname) {
        try { const h = await gh(path + "/health", token); health = h?.domain ? h : null; } catch { health = null; }
      }
      const d = health?.domain ?? {};
      return json({
        domain: page.cname ?? null,
        status: page.status ?? null,
        https: !!page.https_enforced,
        certificate: page.https_certificate?.state ?? null,
        checked: !!health,
        dnsOk: health ? !!(d.is_pointed_to_github_pages_server ?? d.dns_resolves) : null,
        dnsResolves: health ? !!d.dns_resolves : null,
        httpsReady: health ? !!d.is_https_eligible : null,
        url: page.cname ? `${page.https_enforced ? "https" : "http"}://${page.cname}/` : page.html_url,
      });
    }
    const files = input.files;
    const repoName = input.repoName;
    if (typeof repoName !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(repoName) || !Array.isArray(files) || files.length < 1 || files.length > 400) return json({ error: "Datos de publicación no válidos." }, 400);
    let total = 0;
    const seen = new Set<string>();
    for (const file of files) {
      if (!file || typeof file.path !== "string" || typeof file.content !== "string" || file.path.startsWith("/") || file.path.split("/").some((p: string) => !p || p === "." || p === ".." || p === ".git") || seen.has(file.path)) return json({ error: "Hay una ruta de archivo no válida o repetida." }, 400);
      seen.add(file.path); total += new TextEncoder().encode(file.content).length;
    }
    if (total > 8 * 1024 * 1024) return json({ error: "Los archivos superan 8 MB." }, 413);
    stage = "comprobar la cuenta del token";
    const me = await gh("/user", token);
    let repo: any;
    try {
      stage = "crear el repositorio público (el token debe permitir crear repositorios)";
      repo = await gh("/user/repos", token, { method: "POST", body: JSON.stringify({ name: repoName, description: "Sitio publicado desde Depof", private: false, auto_init: true, has_issues: false, has_projects: false, has_wiki: false }) });
    } catch (e) {
      if ((e as any).status !== 422) throw e;
      repo = await gh(`/repos/${encodeURIComponent(me.login)}/${encodeURIComponent(repoName)}`, token);
      if (repo.owner?.login?.toLowerCase() !== String(me.login).toLowerCase()) return json({ error: "El repositorio existente no pertenece a la cuenta conectada." }, 403);
    }
    const branch = repo.default_branch || "main";
    stage = "leer la rama y el commit inicial";
    const ref = await gh(`/repos/${repo.full_name}/git/ref/heads/${encodeURIComponent(branch)}`, token);
    const base = await gh(`/repos/${repo.full_name}/git/commits/${ref.object.sha}`, token);
    const treeItems = [];
    stage = "subir el contenido de los archivos (Contents: Read and write)";
    for (let i = 0; i < files.length; i += 8) {
      const chunk = files.slice(i, i + 8);
      const created = await Promise.all(chunk.map(async (file: {path:string;content:string}) => {
        const blob = await gh(`/repos/${repo.full_name}/git/blobs`, token, { method: "POST", body: JSON.stringify({ content: file.content, encoding: "utf-8" }) });
        return { path: file.path, mode: "100644", type: "blob", sha: blob.sha };
      }));
      treeItems.push(...created);
    }
    stage = "crear el árbol de archivos";
    const tree = await gh(`/repos/${repo.full_name}/git/trees`, token, { method: "POST", body: JSON.stringify({ base_tree: base.tree.sha, tree: treeItems }) });
    stage = "crear el commit";
    const commit = await gh(`/repos/${repo.full_name}/git/commits`, token, { method: "POST", body: JSON.stringify({ message: "Publicación de GitHub Pages desde Depof", tree: tree.sha, parents: [base.sha] }) });
    stage = "actualizar la rama";
    await gh(`/repos/${repo.full_name}/git/refs/heads/${encodeURIComponent(branch)}`, token, { method: "PATCH", body: JSON.stringify({ sha: commit.sha }) });
    try {
      stage = "activar GitHub Pages (Pages: Read and write y permisos de administración del repositorio)";
      await gh(`/repos/${repo.full_name}/pages`, token, { method: "POST", body: JSON.stringify({ source: { branch, path: "/" } }) });
    } catch (e) {
      if ((e as any).status !== 409 && (e as any).status !== 422) throw e;
      await gh(`/repos/${repo.full_name}/pages`, token, { method: "PUT", body: JSON.stringify({ source: { branch, path: "/" } }) });
    }
    return json({ success: true, owner: me.login, repository: repo.name, branch, url: `https://${me.login}.github.io/${repo.name}/`, filesUploaded: files.length }, 201);
  } catch (e) {
    const status = (e as any)?.status;
    const message = e instanceof Error ? e.message : "No se pudo publicar en GitHub Pages.";
    console.error("depof-github-pages failed at", stage, "HTTP", status, message);
    const permissionHint = status === 403 || status === 401
      ? " Revisa que GITHUB_TOKEN sea un token vigente de la cuenta propietaria. Para un token clásico, habilita el alcance public_repo (o repo); para un token de granularidad fina, concede acceso al repositorio y Contents: Read and write, Pages: Read and write y Metadata: Read. La creación de repositorios mediante /user/repos puede requerir un token clásico con public_repo. Configura el token solo en Supabase > Edge Functions > Secrets; nunca lo pegues aquí."
      : "";
    return json({ error: `Falló la etapa: ${stage}. GitHub respondió: ${message}.${permissionHint}` }, status === 401 || status === 403 ? status : 500);
  }
});