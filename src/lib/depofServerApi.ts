// Rutas de servidor de un espacio (api/*.ts estilo Vercel y app/api/**/route.ts estilo Next.js).
// Se usan en tres sitios:
//  · «Publicar con servidor → GitHub + Vercel»: se convierten en rutas reales de Next.js.
//  · «Publicar con servidor → Node.js»: un servidor Node generado las ejecuta de verdad (WebContainer).
//  · Vista previa y «Publicar»: no hay servidor; el código del servidor NO se envía al navegador
//    y el Vercel AI SDK usa el modelo gratis de Depof (ver depofAiSdk.ts).

export type ServerFile = { path: string; content: string };
export type RouteStyle = { kind: "methods"; methods: string[] } | { kind: "node" } | { kind: "web" };
export type ServerRoute = { file: string; route: string; style: RouteStyle };

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
const CODE = /\.(?:[cm]?[jt]s)$/i;
const NODE_BUILTINS = new Set(["assert", "async_hooks", "buffer", "child_process", "cluster", "console", "constants", "crypto", "dgram", "diagnostics_channel", "dns", "domain", "events", "fs", "http", "http2", "https", "inspector", "module", "net", "os", "path", "perf_hooks", "process", "punycode", "querystring", "readline", "repl", "stream", "string_decoder", "sys", "timers", "tls", "trace_events", "tty", "url", "util", "v8", "vm", "wasi", "worker_threads", "zlib"]);

const norm = (p: string) => p.replace(/^\/+/, "");

/** Cómo exporta su manejador una ruta: GET/POST… (Web/Next), default(req, res) (Node/Vercel) o default(req) (Web). */
export function routeStyle(code: string): RouteStyle | null {
  const methods = new Set<string>();
  for (const m of code.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)) methods.add(m[1]!);
  for (const m of code.matchAll(/export\s+(?:const|let|var)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)) methods.add(m[1]!);
  for (const m of code.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of (m[1] ?? "").split(",")) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim() ?? "";
      if (METHODS.includes(name)) methods.add(name);
    }
  }
  if (methods.size) return { kind: "methods", methods: METHODS.filter((name) => methods.has(name)) };
  const fn = code.match(/export\s+default\s+(?:async\s+)?function\s*[\w$]*\s*\(([^)]*)\)/) ?? code.match(/export\s+default\s+(?:async\s*)?\(([^)]*)\)\s*=>/);
  if (fn) return splitParams(fn[1] ?? "") >= 2 ? { kind: "node" } : { kind: "web" };
  const named = code.match(/export\s+default\s+([A-Za-z_$][\w$]*)\s*;?/);
  if (named) {
    const name = named[1]!;
    const decl = code.match(new RegExp(`(?:function\\s+${name}\\s*\\(([^)]*)\\)|(?:const|let|var)\\s+${name}\\s*=\\s*(?:async\\s*)?(?:function\\s*\\(([^)]*)\\)|\\(([^)]*)\\)\\s*=>))`));
    if (decl) return splitParams(decl[1] ?? decl[2] ?? decl[3] ?? "") >= 2 ? { kind: "node" } : { kind: "web" };
  }
  if (/export\s+default\s*\{[\s\S]*?\bfetch\b/.test(code)) return { kind: "web" };
  if (/module\.exports\s*=/.test(code)) return { kind: "node" };
  return null;
}

function splitParams(params: string) {
  const clean = params.replace(/\/\*[\s\S]*?\*\//g, "").replace(/:[^,]*(?:<[^>]*>)?/g, "").trim();
  return clean ? clean.split(",").filter((p) => p.trim()).length : 0;
}

/** Ruta URL de un archivo de servidor: api/chat.ts → /api/chat, app/api/users/[id]/route.ts → /api/users/[id]. */
export function routeOfFile(path: string): string | null {
  const p = norm(path);
  if (/\.d\.ts$/i.test(p) || !CODE.test(p)) return null;
  const vercel = p.match(/^api\/(.+)\.(?:[cm]?[jt]s)$/i);
  if (vercel) {
    const segments = vercel[1]!.split("/");
    if (segments.some((s) => s.startsWith("_") || s.startsWith("."))) return null;
    if (segments.at(-1) === "index") segments.pop();
    return "/api" + (segments.length ? "/" + segments.join("/") : "");
  }
  const next = p.match(/^(?:src\/)?app\/api\/(.*?)\/?route\.(?:[jt]s)$/i);
  if (next) {
    const segments = (next[1] ?? "").split("/").filter((s) => s && !/^\(.*\)$/.test(s));
    return "/api" + (segments.length ? "/" + segments.join("/") : "");
  }
  return null;
}

/** Archivos que son rutas de servidor de verdad (exportan un manejador). */
export function serverRoutes(files: ServerFile[]): ServerRoute[] {
  const out: ServerRoute[] = [];
  for (const file of files) {
    const route = routeOfFile(file.path);
    if (!route) continue;
    const style = routeStyle(file.content);
    if (style) out.push({ file: norm(file.path), route, style });
  }
  return out;
}

const relativeImports = (code: string) => Array.from(code.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'](\.{1,2}\/[^"']+|@\/[^"']+)["']/g), (m) => m[1]!);

function resolveLocal(from: string, spec: string, paths: Set<string>) {
  const dir = from.includes("/") ? from.slice(0, from.lastIndexOf("/")) : "";
  const raw = spec.startsWith("@/") ? spec.slice(2) : (dir ? dir + "/" : "") + spec;
  const normalized = raw.split("/").reduce<string[]>((parts, part) => { if (part === "..") parts.pop(); else if (part && part !== ".") parts.push(part); return parts; }, []).join("/");
  const roots = spec.startsWith("@/") ? ["src/" + normalized, normalized] : [normalized];
  const base = roots.flatMap((root) => [root, root.replace(/\.js$/, ".ts"), root.replace(/\.js$/, ".tsx")]);
  const ext = ["", ".ts", ".tsx", ".mts", ".js", ".mjs", ".cjs", ".json", "/index.ts", "/index.js"];
  return base.flatMap((b) => ext.map((e) => b + e)).find((candidate) => paths.has(candidate));
}

/** Rutas + todos los archivos locales que importan (lib/, utils/…), sin repetir. */
export function serverFileSet(files: ServerFile[], routes = serverRoutes(files)) {
  const byPath = new Map(files.map((file) => [norm(file.path), file] as const));
  const paths = new Set(byPath.keys());
  const seen = new Set<string>();
  const queue = routes.map((route) => route.file);
  while (queue.length) {
    const path = queue.shift()!;
    if (seen.has(path)) continue;
    seen.add(path);
    const code = byPath.get(path)?.content ?? "";
    if (!/\.(?:[cm]?[jt]sx?)$/i.test(path)) continue;
    for (const spec of relativeImports(code)) {
      const found = resolveLocal(path, spec, paths);
      if (found && !seen.has(found)) queue.push(found);
    }
  }
  return Array.from(seen).map((path) => byPath.get(path)!).filter(Boolean);
}

/** Paquetes npm que usa el código del servidor (sin los módulos internos de Node). */
export function serverPackages(files: ServerFile[], declared: Record<string, string> = {}) {
  const out: Record<string, string> = {};
  for (const file of files) {
    if (!/\.(?:[cm]?[jt]sx?)$/i.test(file.path)) continue;
    for (const m of file.content.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["']([^"'./][^"']*)["']/g)) {
      const spec = m[1]!;
      if (spec.startsWith("node:") || spec.startsWith("@/") || /^https?:/.test(spec)) continue;
      const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]!;
      if (NODE_BUILTINS.has(name) || name === "next") continue;
      out[name] = declared[name] ?? "latest";
    }
  }
  // El AI SDK pide zod como peer dependency: se instala explícitamente.
  if (Object.keys(out).some((name) => name === "ai" || name.startsWith("@ai-sdk/")) && !out["zod"]) out["zod"] = declared["zod"] ?? "^4.1.8";
  return out;
}

/** Archivos locales a los que llega el código a partir de `starts` siguiendo sus imports relativos. */
function reachable(files: ServerFile[], starts: string[]) {
  const byPath = new Map(files.map((file) => [norm(file.path), file] as const));
  const paths = new Set(byPath.keys());
  const seen = new Set<string>();
  const queue = [...starts];
  while (queue.length) {
    const path = queue.shift()!;
    if (seen.has(path)) continue;
    seen.add(path);
    for (const spec of relativeImports(byPath.get(path)?.content ?? "")) {
      const found = resolveLocal(path, spec, paths);
      if (found && !seen.has(found)) queue.push(found);
    }
  }
  return seen;
}

/**
 * Archivos de servidor que no deben llegar al navegador (vista previa y «Publicar»): las rutas y los
 * archivos que solo usan ellas (lib/…). Lo que también importa el frontend se queda.
 */
export function serverOnlyPaths(files: ServerFile[]) {
  const routes = serverRoutes(files);
  if (!routes.length) return new Set<string>();
  const server = new Set(serverFileSet(files, routes).map((file) => norm(file.path)));
  const clientStarts = files.map((file) => norm(file.path)).filter((path) => !server.has(path) && /\.(?:[cm]?[jt]sx?|vue|svelte|html?)$/i.test(path));
  for (const path of reachable(files, clientStarts)) if (!clientStarts.includes(path)) server.delete(path);
  return server;
}

const up = (depth: number) => "../".repeat(depth);
const stripExt = (path: string) => path.replace(/\.(?:[cm]?[jt]s)$/i, "");

/**
 * «Publicar con servidor → GitHub + Vercel» para webs sin Next.js propio: las rutas del espacio pasan
 * a ser rutas reales de Next.js (app/api/…/route.ts o pages/api/… para manejadores (req, res)).
 * El código va a depof-server/ para conservar sus imports relativos y no sale en public/.
 */
export function nextServerFiles(files: ServerFile[], declared: Record<string, string> = {}) {
  const routes = serverRoutes(files);
  if (!routes.length) return { files: [] as ServerFile[], packages: {} as Record<string, string>, sources: new Set<string>() };
  const sources = serverFileSet(files, routes);
  const out: ServerFile[] = sources.map((file) => ({ path: "depof-server/" + norm(file.path), content: file.content }));
  const used = new Set<string>();
  for (const route of routes) {
    const segments = route.route.split("/").filter(Boolean).slice(1); // sin "api"
    const key = segments.join("/");
    if (used.has(key)) continue;
    used.add(key);
    const target = "depof-server/" + stripExt(route.file);
    if (route.style.kind === "node") {
      const depth = 2 + Math.max(0, segments.length - 1);
      const name = segments.length ? segments.join("/") : "index";
      out.push({ path: `pages/api/${name}.ts`, content: `// Generado por Depof: ${route.file} → ${route.route}\nexport { default } from "${up(depth)}${target}";\n` });
      continue;
    }
    const depth = 2 + segments.length;
    const header = `// Generado por Depof: ${route.file} → ${route.route}\nexport const dynamic = "force-dynamic";\nexport const maxDuration = 60;\n`;
    const content = route.style.kind === "methods"
      ? header + `export { ${route.style.methods.join(", ")} } from "${up(depth)}${target}";\n`
      : header + `import handler from "${up(depth)}${target}";\nconst run = (req: Request, ctx: unknown) => typeof handler === "function" ? (handler as any)(req, ctx) : (handler as any).fetch(req, ctx);\n` +
        METHODS.filter((m) => m !== "HEAD").map((m) => `export const ${m} = run;`).join("\n") + "\n";
    out.push({ path: `app/api/${key ? key + "/" : ""}route.ts`, content });
  }
  const packages = serverPackages(sources, declared);
  return { files: out, packages, sources: new Set(sources.map((file) => norm(file.path))) };
}

export const NODE_SERVER_PATH = "depof-server.mjs";
export const NODE_SITE_DIR = "depof-site";

/**
 * «Publicar con servidor → Node.js» para espacios sin package.json: crea un servidor Node pequeño que
 * sirve la web (ya compilada por Depof) y ejecuta las rutas api/ con Node real.
 */
export function nodeAutoProject(files: ServerFile[], pages: Record<string, string>, declared: Record<string, string> = {}) {
  const routes = serverRoutes(files);
  const sources = serverFileSet(files, routes);
  const usesTs = sources.some((file) => /\.(?:[cm]?ts|tsx)$/i.test(file.path));
  const packages = serverPackages(sources, declared);
  const table = routes.map((route) => {
    const params: string[] = [];
    const re = "^" + route.route.split("/").map((seg) => {
      const catchAll = seg.match(/^\[\.\.\.(\w+)\]$/);
      if (catchAll) { params.push(catchAll[1]!); return "(.+)"; }
      const dynamic = seg.match(/^\[(\w+)\]$/);
      if (dynamic) { params.push(dynamic[1]!); return "([^/]+)"; }
      return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("/") + "/?$";
    return { re, params, file: route.file, kind: route.style.kind };
  });
  const generated: ServerFile[] = Object.entries(pages).map(([path, html]) => ({ path: `${NODE_SITE_DIR}/${norm(path)}`, content: html }));
  generated.push({ path: NODE_SERVER_PATH, content: nodeServerSource(table, sources.map((file) => norm(file.path))) });
  generated.push({
    path: "package.json",
    content: JSON.stringify({
      name: "depof-node-site",
      private: true,
      type: "module",
      scripts: { start: usesTs ? `tsx ${NODE_SERVER_PATH}` : `node ${NODE_SERVER_PATH}` },
      dependencies: { ...(usesTs ? { tsx: "^4.20.0" } : {}), ...packages },
    }, null, 2),
  });
  return [...files.filter((file) => file.path !== "package.json"), ...generated];
}

function nodeServerSource(table: { re: string; params: string[]; file: string; kind: string }[], privateFiles: string[]) {
  return `// Servidor Node generado por Depof («Publicar con servidor → Node.js»).
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join } from "node:path";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";

const ROUTES = ${JSON.stringify(table, null, 2)};
const ROOT = process.cwd();
const SITE = join(ROOT, ${JSON.stringify(NODE_SITE_DIR)});
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".ico": "image/x-icon", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".mp4": "video/mp4", ".webm": "video/webm", ".woff": "font/woff", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".wasm": "application/wasm" };
const PRIVATE = new Set(${JSON.stringify(privateFiles)}); // el código del servidor nunca se sirve como archivo

const isFile = async (p) => { try { return (await stat(p)).isFile(); } catch { return false; } };

function match(pathname) {
  for (const route of ROUTES) {
    const m = pathname.match(new RegExp(route.re));
    if (m) return { route, params: Object.fromEntries(route.params.map((name, i) => [name, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}

function toRequest(req, url) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) if (value != null) headers.set(key, Array.isArray(value) ? value.join(", ") : String(value));
  const method = (req.method || "GET").toUpperCase();
  return new Request(url, { method, headers, body: method === "GET" || method === "HEAD" ? undefined : Readable.toWeb(req), duplex: "half" });
}

async function sendResponse(res, response) {
  if (!(response instanceof Response)) response = Response.json(response ?? null);
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  if (!response.body) return res.end();
  for await (const chunk of response.body) res.write(chunk);
  res.end();
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  if (/json/.test(req.headers["content-type"] || "")) { try { return JSON.parse(text || "null"); } catch { return text; } }
  if (/x-www-form-urlencoded/.test(req.headers["content-type"] || "")) return Object.fromEntries(new URLSearchParams(text));
  return text;
}

async function runRoute(req, res, url, hit) {
  const mod = await import(pathToFileURL(join(ROOT, hit.route.file)).href);
  const method = (req.method || "GET").toUpperCase();
  const params = hit.params;
  const ctx = { params: Object.assign(Promise.resolve(params), params) };
  const fn = mod[method] ?? (method === "HEAD" ? mod.GET : undefined);
  if (typeof fn === "function") return sendResponse(res, await fn(toRequest(req, url), ctx));
  const handler = mod.default?.default ?? mod.default;
  if (hit.route.kind === "node" && typeof handler === "function") {
    req.query = { ...Object.fromEntries(url.searchParams), ...params };
    req.body = method === "GET" || method === "HEAD" ? undefined : await readBody(req);
    req.cookies = Object.fromEntries((req.headers.cookie || "").split(";").map((c) => c.trim().split("=")).filter((p) => p[0]));
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (data) => { if (!res.getHeader("content-type")) res.setHeader("content-type", "application/json; charset=utf-8"); res.end(JSON.stringify(data)); return res; };
    res.send = (data) => (data !== null && typeof data === "object" && !Buffer.isBuffer(data) ? res.json(data) : (res.end(data), res));
    res.redirect = (a, b) => { const [code, to] = typeof a === "number" ? [a, b] : [307, a]; res.statusCode = code; res.setHeader("location", to); res.end(); return res; };
    await handler(req, res);
    return;
  }
  if (typeof handler === "function") return sendResponse(res, await handler(toRequest(req, url), ctx));
  if (handler && typeof handler.fetch === "function") return sendResponse(res, await handler.fetch(toRequest(req, url), ctx));
  res.statusCode = 405;
  res.setHeader("allow", ["GET", "POST", "PUT", "PATCH", "DELETE"].filter((m) => typeof mod[m] === "function").join(", "));
  res.end("Método " + method + " no permitido en " + url.pathname);
}

async function serveFile(res, path) {
  const type = TYPES[extname(path).toLowerCase()] || "application/octet-stream";
  let body = await readFile(path);
  const text = body.subarray(0, 64).toString("utf8");
  if (text.startsWith("data:") && !type.startsWith("text/")) {
    const raw = body.toString("utf8");
    const comma = raw.indexOf(",");
    body = /;base64$/i.test(raw.slice(0, comma)) ? Buffer.from(raw.slice(comma + 1), "base64") : Buffer.from(decodeURIComponent(raw.slice(comma + 1)));
  }
  res.setHeader("content-type", type);
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://" + (req.headers.host || "localhost"));
  try {
    const hit = match(url.pathname);
    if (hit) return await runRoute(req, res, url, hit);
    const path = decodeURIComponent(url.pathname).replace(/^\\/+/, "");
    if (!path.split("/").includes("..") && !PRIVATE.has(path)) {
      const pages = path ? [path, path + ".html", path + "/index.html"] : ["index.html"];
      for (const page of pages) if (await isFile(join(SITE, page))) return await serveFile(res, join(SITE, page));
      if (path && !/(^|\\/)(\\.|node_modules\\/|depof-server\\.mjs$|package\\.json$)/.test(path)) {
        for (const candidate of [path, "public/" + path]) if (!PRIVATE.has(candidate) && await isFile(join(ROOT, candidate))) return await serveFile(res, join(ROOT, candidate));
      }
    }
    if (/\\.[a-z0-9]{1,8}$/i.test(path)) { res.statusCode = 404; return res.end("No encontrado"); }
    return await serveFile(res, join(SITE, "index.html"));
  } catch (error) {
    console.error(error);
    if (!res.headersSent) { res.statusCode = 500; res.setHeader("content-type", "application/json; charset=utf-8"); }
    res.end(JSON.stringify({ error: String((error && error.message) || error) }));
  }
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, "0.0.0.0", () => console.log("Servidor de Depof listo en el puerto " + port + (ROUTES.length ? " · rutas: " + ROUTES.map((r) => r.file).join(", ") : "")));
`;
}
