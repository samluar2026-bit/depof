// Depof App Kit 1V: arma una web grande a partir de muchos archivos pequeños.
//   pages/*.html           → páginas con rutas (pages/productos/[id].html = /productos/:id)
//   components/*.html      → componentes reutilizables (<c-tarjeta>, <product-card>…)
//   modules/**/*.js        → módulos independientes (si uno falla, los demás siguen)
//   depof.flows.json       → flujos: "cuando pasa X, haz Y"
//   depof.api.json         → integraciones con servicios externos
//   depof.data.json        → relaciones, búsqueda y permisos de las tablas
// Las webs que no usan nada de esto se generan exactamente igual que antes.
import runtime from "./depof-app.runtime.js?raw";
import { DEPOF_DB_REST, DEPOF_DB_KEY } from "@/lib/depofDb";

export type KitFile = { path: string; content: string };
export type KitMode = "html" | "react";

const SUPABASE = "https://gcvxwimitqytrracyjlt.supabase.co";
const REALTIME = "wss://gcvxwimitqytrracyjlt.supabase.co/realtime/v1/websocket";
const ENDPOINT = SUPABASE + "/functions/v1/depof-endpoint";
const AI_PROXY = SUPABASE + "/functions/v1/depof-ai-proxy";

const clean = (p: string) => p.replace(/^\/+/, "").replace(/\\/g, "/");
const isHtml = (p: string) => /\.html?$/i.test(p);
const isPublic = (p: string) => /^(public|node_modules|dist|build)\//.test(p);
export const isComponentFile = (p: string) => /^components\/.+\.html?$/i.test(clean(p));
export const isModuleFile = (p: string) => /^modules\/.+\.(?:js|mjs)$/i.test(clean(p));
export const isPageFile = (p: string) => {
  const c = clean(p);
  if (!isHtml(c) || isPublic(c) || isComponentFile(c)) return false;
  if (/^pages\//.test(c)) return true;
  return !c.includes("/") && !/^index\.html?$/i.test(c);
};

const KIT_API = /\bdepof\.(?:app|module|modules|router|component|flows|store|data|api|ai|webhooks|notify|page)\b|<depof-(?:outlet|list)\b|\bdata-(?:depof-form|depof-outlet|store|store-model|flow|go)=/;

export function usesKit(files: KitFile[]) {
  return files.some((f) => {
    const p = clean(f.path);
    if (isPageFile(p) || isComponentFile(p) || isModuleFile(p)) return true;
    if (/^depof\.(flows|api|data)\.json$/i.test(p)) return true;
    return /\.(html?|jsx?|tsx?|mjs|vue|svelte)$/i.test(p) && !isPublic(p) && KIT_API.test(f.content);
  });
}

// pages/productos/[id].html → /productos/:id · pages/index.html → / · about.html → /about
export function routeOf(path: string) {
  let p = clean(path).replace(/^pages\//, "").replace(/\.html?$/i, "");
  if (/(^|\/)404$/.test(p)) return null;
  p = p.replace(/(^|\/)index$/i, "");
  p = p.split("/").map((seg) => seg.replace(/^\[\.\.\.(\w+)\]$/, "*").replace(/^\[(\w+)\]$/, ":$1")).join("/");
  return "/" + p.replace(/\/+$/, "");
}

export function componentTag(path: string) {
  const name = clean(path).split("/").pop()!.replace(/\.html?$/i, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  return name.includes("-") ? name : "c-" + name;
}

function readJson(files: KitFile[], name: RegExp, errors: string[]) {
  const out: unknown[] = [];
  for (const f of files) {
    if (!name.test(clean(f.path))) continue;
    try { out.push(JSON.parse(f.content || "null")); } catch (e) { errors.push(f.path + ": JSON no válido (" + (e as Error).message + ")"); }
  }
  return out;
}

export function kitConfig(files: KitFile[], spaceId: string | undefined, mode: KitMode) {
  const configErrors: string[] = [];
  const html = mode === "html";
  const pages = html ? files.filter((f) => isPageFile(f.path)).map((f) => {
    const route = routeOf(f.path);
    return { file: clean(f.path), route: route ?? "/404", html: f.content, notFound: route === null };
  }) : [];
  const components = html ? files.filter((f) => isComponentFile(f.path)).map((f) => ({ file: clean(f.path), name: componentTag(f.path), html: f.content })) : [];
  const flows = readJson(files, /^(?:modules\/[^/]+\/)?depof\.flows\.json$/i, configErrors)
    .flatMap((v) => Array.isArray(v) ? v : v && typeof v === "object" && Array.isArray((v as { flows?: unknown[] }).flows) ? (v as { flows: unknown[] }).flows : []);
  const apis = Object.assign({}, ...readJson(files, /^(?:modules\/[^/]+\/)?depof\.api\.json$/i, configErrors).filter((v) => v && typeof v === "object"));
  const dataParts = readJson(files, /^depof\.data\.json$/i, configErrors) as { tables?: Record<string, unknown> }[];
  const data = { tables: Object.assign({}, ...dataParts.map((d) => (d && d.tables) || {})) };
  return {
    v: "1V", mode, space: spaceId ?? "", rest: DEPOF_DB_REST, key: DEPOF_DB_KEY, ws: REALTIME, endpoint: ENDPOINT, aiProxy: AI_PROXY,
    pages, components, flows, apis, data, configErrors,
  };
}

const safeJson = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const escScript = (s: string) => s.replace(/<\/script/gi, "<\\/script");

// Configuración + motor. Va antes del contenido de la web.
export function kitHead(files: KitFile[], spaceId: string | undefined, mode: KitMode) {
  return '<script>window.__DEPOF_KIT__=' + safeJson(kitConfig(files, spaceId, mode)) + ';</script><script>' + escScript(runtime) + '</script>';
}

// Cada módulo va en su propio <script>: un error en uno no rompe a los demás.
export function kitModules(files: KitFile[]) {
  return files.filter((f) => isModuleFile(f.path)).sort((a, b) => {
    const rank = (p: string) => (/\/(?:module|index)\.m?js$/i.test(p) ? 1 : 0);
    return clean(a.path).localeCompare(clean(b.path)) || rank(a.path) - rank(b.path);
  }).map((f) => '<script>' + escScript(f.content) + '\n//# sourceURL=' + clean(f.path) + '</script>').join("");
}

export function kitStart(mode: KitMode) {
  return mode === "html"
    ? '<script>window.depof&&depof.app&&depof.app.start();</script>'
    : '<script>document.readyState==="loading"?document.addEventListener("DOMContentLoaded",function(){depof.app.start()}):depof.app.start();</script>';
}

// ---------- Revisión para Depof Inspector ----------
export type KitIssue = { severity: "error" | "aviso"; kind: string; file?: string; line?: number; message: string };
const KNOWN_ACTIONS = new Set(["db.add", "db.update", "db.remove", "db.query", "go", "notify", "emit", "api", "ai", "store.set", "set", "wait", "log", "run"]);
const lineOf = (c: string, i: number) => c.slice(0, i).split("\n").length;

export function kitIssues(files: KitFile[]): KitIssue[] {
  if (!usesKit(files)) return [];
  const issues: KitIssue[] = [];
  const routes = files.filter((f) => isPageFile(f.path)).map((f) => routeOf(f.path)).filter((r): r is string => !!r);
  const routeRes = ["/", ...routes].map((r) => new RegExp("^" + r.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/:\w+/g, "[^/]+").replace(/\*$/, ".*") + "/?$"));
  const known = (p: string) => routeRes.some((re) => re.test((p.split("?")[0] ?? "").replace(/\/+$/, "") || "/"));
  // Rutas que añaden los módulos con route("/x") o depof.router.add("/x").
  const dynamic = files.flatMap((f) => Array.from(f.content.matchAll(/(?:route|router\.add)\(\s*["'`](\/[^"'`]*)["'`]/g)).map((m) => m[1] ?? ""));
  const knownAll = (p: string) => known(p) || dynamic.some((r) => new RegExp("^" + r.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/:\w+/g, "[^/]+").replace(/\*$/, ".*") + "/?$").test(p.split("?")[0] ?? ""));
  const tags = new Set(files.filter((f) => isComponentFile(f.path)).map((f) => componentTag(f.path)));
  for (const f of files) for (const m of f.content.matchAll(/\bdepof\.component\(\s*["'`]([\w-]+)["'`]/g)) tags.add((m[1] ?? "").includes("-") ? (m[1] ?? "") : "c-" + m[1]);

  for (const f of files) {
    const p = clean(f.path);
    const c = f.content ?? "";
    if (c.startsWith("data:")) continue;
    if (/\.(html?|jsx?|tsx?)$/i.test(p)) {
      for (const m of c.matchAll(/(?:href=["']#(\/[^"']*)["']|data-go=["'](\/[^"'{}]*)["'])/g)) {
        const target = (m[1] ?? m[2] ?? "").trim();
        if (target && !/\{\{|\$\{/.test(target) && !knownAll(target))
          issues.push({ severity: "error", kind: "Ruta que no existe", file: p, line: lineOf(c, m.index ?? 0), message: `El enlace va a "${target}", pero no hay ninguna página para esa ruta. Crea pages${target === "/" ? "/index" : target}.html.` });
      }
      for (const m of c.matchAll(/<(c-[a-z0-9-]+)\b/g)) {
        if (!tags.has(m[1] ?? "")) issues.push({ severity: "error", kind: "Componente que falta", file: p, line: lineOf(c, m.index ?? 0), message: `Se usa <${m[1]}>, pero no existe components/${(m[1] ?? "").slice(2)}.html.` });
      }
    }
    if (/^(?:modules\/[^/]+\/)?depof\.flows\.json$/i.test(p)) {
      let list: unknown;
      try { list = JSON.parse(c); } catch { continue; }
      const flows = Array.isArray(list) ? list : (list as { flows?: unknown[] })?.flows;
      if (!Array.isArray(flows)) { issues.push({ severity: "error", kind: "Flujos", file: p, message: 'depof.flows.json debe ser una lista: [{ "name": "...", "when": "evento", "do": [...] }].' }); continue; }
      flows.forEach((flow, i) => {
        const fl = flow as { name?: string; when?: unknown; do?: unknown };
        const label = fl?.name ? `"${fl.name}"` : `#${i + 1}`;
        const steps = Array.isArray(fl?.do) ? fl.do : fl?.do ? [fl.do] : [];
        if (!steps.length) issues.push({ severity: "aviso", kind: "Flujos", file: p, message: `El flujo ${label} no tiene pasos en "do".` });
        for (const s of steps as { action?: string }[]) {
          if (!s?.action || !KNOWN_ACTIONS.has(s.action)) issues.push({ severity: "error", kind: "Flujos", file: p, message: `El flujo ${label} usa la acción "${s?.action ?? "(vacía)"}", que no existe. Acciones: ${[...KNOWN_ACTIONS].join(", ")}.` });
        }
      });
    }
    if (/^(?:modules\/[^/]+\/)?depof\.api\.json$/i.test(p)) {
      let apis: Record<string, { url?: string }> | null = null;
      try { apis = JSON.parse(c); } catch { continue; }
      for (const [name, def] of Object.entries(apis ?? {})) {
        if (!def?.url) issues.push({ severity: "error", kind: "Integraciones", file: p, message: `La integración "${name}" no tiene "url".` });
        if (/(?:sk-|api[_-]?key|secret|bearer\s)/i.test(JSON.stringify(def))) issues.push({ severity: "aviso", kind: "Seguridad", file: p, message: `La integración "${name}" parece incluir una clave secreta. Todo lo que hay en depof.api.json se ve en el navegador.` });
      }
    }
  }
  return issues;
}
