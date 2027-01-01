// Node.js real en el navegador con WebContainer (StackBlitz).
// Se usa en «Publicar con servidor → Node.js» (/node/<spaceId>) y en la vista previa de proyectos Node.
// La clave de la API vive como secreto WEBCONTAINER_API_KEY en la función edge depof-webcontainer.
import type { FileSystemTree, WebContainer } from "@webcontainer/api";
import { withGameDependencies } from "@/lib/previewExtras";

export const WEBCONTAINER_KEY_URL = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-webcontainer";

export type NodeFile = { path: string; content: string | null; is_folder?: boolean | null };
export type NodeCommand = { cmd: string; args: string[]; label: string };

/** Consulta si la clave de WebContainer está configurada (y la devuelve para configureAPIKey). */
export async function fetchWebContainerKey(): Promise<{ configured: boolean; key?: string; error?: string }> {
  try {
    const res = await fetch(WEBCONTAINER_KEY_URL, { cache: "no-store" });
    const data = (await res.json().catch(() => ({}))) as { configured?: boolean; key?: string; error?: string };
    if (!res.ok) return { configured: false, error: data.error || `HTTP ${res.status}` };
    return data.configured && data.key ? { configured: true, key: data.key } : { configured: false };
  } catch (cause) {
    return { configured: false, error: cause instanceof Error ? cause.message : "No se pudo consultar la clave" };
  }
}

const safePath = (p: string) => !!p && !p.startsWith("/") && !p.includes("\\") && p.split("/").every((part) => part && part !== "." && part !== "..");

function dataUrlToBytes(value: string): Uint8Array | null {
  const match = /^data:[^;,]*(;base64)?,(.*)$/s.exec(value);
  if (!match) return null;
  if (!match[1]) return new TextEncoder().encode(decodeURIComponent(match[2]!));
  const bin = atob(match[2]!);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

type Manifest = { scripts?: Record<string, string>; dependencies?: Record<string, string>; devDependencies?: Record<string, string> };

export function readManifest(files: NodeFile[]): Manifest | null {
  const raw = files.find((f) => f.path === "package.json" && !f.is_folder)?.content;
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

const SERVER_FILES = ["server.js", "server.mjs", "index.js", "index.mjs", "app.js", "main.js", "src/server.js", "src/index.js"];

/** Decide cómo arrancar el proyecto: npm run dev → npm start → node server.js… */
export function detectCommand(files: NodeFile[]): NodeCommand | null {
  const manifest = readManifest(files);
  const scripts = manifest?.scripts ?? {};
  const deps = { ...(manifest?.dependencies ?? {}), ...(manifest?.devDependencies ?? {}) };
  const isTanStackStart = !!(deps["@tanstack/react-start"] || deps["@tanstack/start"]);
  const isTanStackRouter = !!(deps["@tanstack/react-router"] || deps["@tanstack/router-plugin"]);
  if ((isTanStackStart || isTanStackRouter) && deps["vite"]) {
    if (scripts["dev"]) return { cmd: "npm", args: ["run", "dev", "--", "--host", "0.0.0.0"], label: "npm run dev (TanStack)" };
    return { cmd: "npx", args: ["vite", "--host", "0.0.0.0"], label: "vite (TanStack)" };
  }
  if (scripts["dev"]) return { cmd: "npm", args: ["run", "dev"], label: "npm run dev" };
  if (scripts["start"]) return { cmd: "npm", args: ["start"], label: "npm start" };
  if (deps["next"]) return { cmd: "npx", args: ["next", "dev", "--hostname", "0.0.0.0"], label: "next dev" };
  if (deps["vite"]) return { cmd: "npx", args: ["vite", "--host", "0.0.0.0"], label: "vite" };
  const entry = SERVER_FILES.find((name) => files.some((f) => f.path === name && !f.is_folder));
  if (entry) return { cmd: "node", args: [entry], label: `node ${entry}` };
  return null;
}

/** Convierte los archivos del espacio en el árbol que monta WebContainer. */
export function toFileTree(files: NodeFile[]): FileSystemTree {
  const tree: FileSystemTree = {};
  const codes: string[] = [];
  for (const file of files) {
    if (file.is_folder || !safePath(file.path) || file.path.startsWith(".depof/") || file.path.startsWith("node_modules/")) continue;
    const content = file.content ?? "";
    if (/\.(?:[cm]?[jt]sx?)$/.test(file.path)) codes.push(content);
    const parts = file.path.split("/");
    let dir = tree;
    for (const part of parts.slice(0, -1)) {
      const node = dir[part];
      if (!node || !("directory" in node)) dir[part] = { directory: {} };
      dir = (dir[part] as { directory: FileSystemTree }).directory;
    }
    const bytes = content.startsWith("data:") && !/\.(?:html?|css|[cm]?[jt]sx?|json|md|txt|svg)$/i.test(file.path) ? dataUrlToBytes(content) : null;
    dir[parts.at(-1)!] = { file: { contents: bytes ?? content } };
  }
  const pkg = tree["package.json"];
  const raw = pkg && "file" in pkg && "contents" in pkg.file ? pkg.file.contents : null;
  if (typeof raw === "string") {
    try {
      const manifest = withGameDependencies(JSON.parse(raw) as Manifest, codes);
      // Turbopack no funciona en WebContainer: se usa el compilador normal de Next.js.
      const scripts = manifest.scripts;
      if (scripts) for (const key of Object.keys(scripts)) {
        const value = String(scripts[key]);
        if (/\bnext\b/.test(value)) scripts[key] = value.replace(/\s--turbo(pack)?\b/g, "");
      }
      tree["package.json"] = { file: { contents: JSON.stringify(manifest, null, 2) } };
    } catch { /* package.json inválido: npm mostrará el error */ }
  }
  return tree;
}

let bootPromise: Promise<WebContainer> | null = null;

/** Arranca una única instancia de WebContainer con la licencia de Depof. */
export function bootWebContainer(): Promise<WebContainer> {
  if (!bootPromise) {
    bootPromise = (async () => {
      if (typeof window === "undefined") throw new Error("WebContainer solo funciona en el navegador.");
      if (!window.crossOriginIsolated) throw new Error("Esta página no está aislada (COOP/COEP). Ábrela en una pestaña nueva con Chrome o Edge.");
      const api = await import("@webcontainer/api");
      const { configured, key, error } = await fetchWebContainerKey();
      if (!configured || !key) throw new Error(error ? `No se pudo leer la licencia de WebContainer: ${error}` : "Falta la licencia de WebContainer (WEBCONTAINER_API_KEY) en Supabase.");
      api.configureAPIKey(key);
      return api.WebContainer.boot({ coep: "credentialless", workdirName: "depof", forwardPreviewErrors: "exceptions-only" });
    })().catch((cause) => {
      bootPromise = null;
      const message = cause instanceof Error ? cause.message : String(cause);
      // StackBlitz rechaza la licencia si el dominio de la página no está en sus «Allowed sites».
      if (/not available for use from this referrer|referrer|api ?key/i.test(message)) {
        throw new Error(`La licencia de WebContainer no permite este dominio (${window.location.origin}). En StackBlitz → WebContainer API → tu clave, añade ${window.location.origin} a los sitios permitidos y vuelve a intentarlo.`);
      }
      throw cause;
    });
  }
  return bootPromise;
}

const ANSI = /\u001b\[[0-9;?]*[A-Za-z]|\u001b\][^\u0007]*\u0007/g;
export const stripAnsi = (text: string) => text.replace(ANSI, "").replace(/\r(?!\n)/g, "\n");
