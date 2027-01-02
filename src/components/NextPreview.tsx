import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Info, Server, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inlinePublicAssets } from "@/lib/preview";
import { withGameDependencies } from "@/lib/previewExtras";
import { insertBeforeLastTag } from "@/lib/htmlTags";

type PreviewFile = {
  path: string;
  content: string;
  is_folder?: boolean;
};

type NextPreviewProps = {
  /** Modo «Oculta»: esconde avisos y botones encima de la vista previa. */
  hideChrome?: boolean;
  files: PreviewFile[];
  fallback: string;
  title: string;
  className?: string;
  forceFallback?: boolean;
  /** Página /node/<espacio> que ejecuta el proyecto con Node.js real (WebContainer). */
  nodeUrl?: string;
  /** Vista previa con URL real: base tipo /api/public/preview/<espacio>/ (sin ella, srcdoc como antes). */
  previewBase?: string;
  /** Página inicial dentro de previewBase (index.html por defecto). */
  pagePath?: string;
  /** Construye otra página cuando navegas dentro de la vista previa (about.html, /productos…). */
  buildPage?: (path: string) => string;
};

const NODEBOX_MODULE_URL = "https://esm.sh/@codesandbox/nodebox@0.1.9";
const VERIFIED_NEXT_VERSION = "12.1.6";

function isTanStackProject(files: PreviewFile[]) {
  const manifest = files.find((file) => file.path === "package.json" && !file.is_folder);
  if (!manifest) return false;
  try {
    const packageJson = JSON.parse(manifest.content);
    const dependencies = {
      ...packageJson?.dependencies,
      ...packageJson?.devDependencies,
      ...packageJson?.peerDependencies,
    };
    return Boolean(dependencies["@tanstack/react-start"] || dependencies["@tanstack/start"] || dependencies["@tanstack/react-router"]);
  } catch {
    return false;
  }
}

function getNextVersion(files: PreviewFile[]) {
  const manifest = files.find((file) => file.path === "package.json" && !file.is_folder);
  if (!manifest) return null;

  try {
    const packageJson = JSON.parse(manifest.content);
    const version =
      packageJson?.dependencies?.next ??
      packageJson?.devDependencies?.next ??
      packageJson?.peerDependencies?.next;
    return typeof version === "string" ? version : null;
  } catch {
    return null;
  }
}

function isVerifiedVersion(version: string) {
  return /^(\^|~|>=)?12\.1\.6$/.test(version.trim());
}


function getProjectBackground(files: PreviewFile[]) {
  const html = files.find((file) => file.path === "index.html" && !file.is_folder)?.content ?? "";
  const embeddedStyles = Array.from(html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi), (match) => match[1]);
  const css = [
    ...files.filter((file) => !file.is_folder && file.path.endsWith(".css")).map((file) => file.content),
    ...embeddedStyles,
  ].join("\n");
  const variables: Record<string, string> = {};
  for (const match of css.matchAll(/(?:^|})\s*(?::root|html|body)\s*\{([^}]*)\}/gi)) {
    for (const declaration of (match[1] ?? "").matchAll(/(--[\w-]+)\s*:\s*([^;]+)\s*;?/g)) {
      if (declaration[1] !== undefined && declaration[2] !== undefined) variables[declaration[1]] = declaration[2].trim();
    }
  }

  const resolveVariables = (value: string) => {
    let resolved = value;
    for (let pass = 0; pass < 5; pass++) {
      const next = resolved.replace(/var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)/g, (_match, name: string, fallback: string) =>
        variables[name] ?? fallback ?? _match
      );
      if (next === resolved) break;
      resolved = next;
    }
    return resolved;
  };

  const bodyStyle = html.match(/<body\b[^>]*\bstyle\s*=\s*["']([^"']*)["']/i)?.[1] ?? "";
  const bodyBackground = bodyStyle.match(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i)?.[1]?.trim();
  const findBackground = (selector: string) => {
    const blocks = Array.from(css.matchAll(new RegExp("(?:^|})\\s*" + selector + "\\s*\\{([^}]*)\\}", "gi")));
    const declarations = blocks.flatMap((block) => Array.from((block[1] ?? "").matchAll(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/gi), (match) => (match[1] ?? "").trim()));
    return declarations.at(-1);
  };

  const background = bodyBackground || findBackground("body") || findBackground("html") || findBackground(":root");
  return background ? resolveVariables(background) : undefined;
}
export function NextPreview({ files, fallback, title, className, forceFallback = false, nodeUrl, previewBase, pagePath = "index.html", buildPage, hideChrome = false }: NextPreviewProps) {
  const version = getNextVersion(files);
  const isNextProject = version !== null && !forceFallback;
  const isTanStack = isTanStackProject(files) && !forceFallback;
  const isNodeboxProject = (isNextProject || isTanStack) && !forceFallback;
  const supported = isTanStack || (!!version && isVerifiedVersion(version));
  const runtimeLabel = isTanStack ? "TanStack" : version ?? "Next.js";
  const bridgeFrameRef = useRef<HTMLIFrameElement>(null);
  const previewFrameRef = useRef<HTMLIFrameElement>(null);
  const runtimeRef = useRef<any>(null);
  const shellRef = useRef<any>(null);
  const previousPathsRef = useRef<string[]>([]);
  const [previewUrl, setPreviewUrl] = useState("");
  const [status, setStatus] = useState("Preparando la vista previa…");
  const [error, setError] = useState("");
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [runtimeBackground, setRuntimeBackground] = useState<string | null>(null);
  const noticeVisible = dismissedVersion !== runtimeLabel;
  const projectBackground = useMemo(() => getProjectBackground(files), [files]);
  // Sin fondo propio, la web se ve como en un navegador: fondo blanco y texto negro (antes quedaba transparente sobre el tema oscuro).
  const previewCanvasBackground = runtimeBackground ?? projectBackground ?? "#ffffff";

  const withReporter = (doc: string) => {
    const reporter =
      '<script>(() => { const report = () => { const styles = [getComputedStyle(document.body), getComputedStyle(document.documentElement)]; for (const style of styles) { if (style.backgroundImage && style.backgroundImage !== "none") { parent.postMessage({ type: "depof-preview-background", background: style.backgroundImage }, "*"); return; } if (style.backgroundColor && style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.backgroundColor !== "transparent") { parent.postMessage({ type: "depof-preview-background", background: style.backgroundColor }, "*"); return; } } }; addEventListener("load", report); setTimeout(report, 0); })();</scr' + 'ipt>';
    // Antes de la etiqueta </body> real: un "</body>" dentro del código de un script (p. ej. los archivos
    // del espacio empaquetados en la vista previa React) no cuenta; meter ahí el script cortaba la página y salía como texto.
    return insertBeforeLastTag(doc, new RegExp("<" + "/body\\s*>", "i"), reporter) ?? doc + reporter;
  };
  const fallbackWithBackground = useMemo(() => withReporter(fallback), [fallback]);

  // ── Vista previa con URL real ─────────────────────────────────────────────
  // El iframe abre una dirección de verdad; esa página (un cargador) pide el HTML y el editor
  // le manda la versión con tus cambios sin guardar. Al navegar, cada página nueva hace lo mismo.
  const urlFrameRef = useRef<HTMLIFrameElement>(null);
  const firstPath = previewBase ? previewBase + pagePath.split("/").map(encodeURIComponent).join("/") : "";
  const [currentUrlPath, setCurrentUrlPath] = useState(firstPath);
  const [reloadKey, setReloadKey] = useState(0);
  const latest = useRef({ fallbackWithBackground, buildPage, firstPath });
  latest.current = { fallbackWithBackground, buildPage, firstPath };
  useEffect(() => { setCurrentUrlPath(firstPath); }, [firstPath]);
  // Cada cambio (tecleo con pausa, guardado, otro archivo) recarga la página en la que estás.
  useEffect(() => { if (previewBase) setReloadKey((k) => k + 1); }, [fallbackWithBackground, previewBase]);
  useEffect(() => {
    if (!previewBase) return;
    const onMessage = (event: MessageEvent) => {
      const frame = urlFrameRef.current;
      if (!frame || event.source !== frame.contentWindow || event.data?.__depofPreview !== "ready") return;
      const urlPath = String(event.data.path ?? "");
      if (!urlPath.startsWith(previewBase)) return;
      const relative = decodeURIComponent(urlPath.slice(previewBase.length));
      const { fallbackWithBackground: initial, buildPage: build, firstPath: start } = latest.current;
      let doc = initial;
      if (urlPath !== start && build) { try { doc = withReporter(build(relative)); } catch { doc = initial; } }
      if (urlPath !== start) setCurrentUrlPath(urlPath);
      frame.contentWindow?.postMessage({ __depofPreview: "html", html: doc }, "*");
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [previewBase]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== previewFrameRef.current?.contentWindow && (!urlFrameRef.current || event.source !== urlFrameRef.current.contentWindow)) return;
      if (event.data?.type === "depof-preview-background" && typeof event.data.background === "string") {
        setRuntimeBackground(event.data.background);
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const projectFiles = useMemo(() => {
    const result: Record<string, string> = {};
    for (const file of files) {
      if (file.is_folder || !file.path || file.path.startsWith("/") || file.path.includes("\\") ||
          file.path.split("/").some((part) => !part || part === "." || part === "..")) continue;
      if (file.path.startsWith("public/assets/") && (file.content ?? "").startsWith("data:image/")) continue;
      result[file.path] = inlinePublicAssets(file.content ?? "", files);
    }
    return result;
  }, [files]);

  useEffect(() => {
    if (!isNodeboxProject || !supported || !bridgeFrameRef.current) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          setError("");
          setPreviewUrl("");
          setStatus(isTanStack ? "Conectando con el entorno TanStack…" : "Conectando con Nodebox…");

          let runtime = runtimeRef.current;
          if (!runtime) {
            const nodeboxModule = await import(/* @vite-ignore */ NODEBOX_MODULE_URL);
            if (cancelled) return;
            runtime = new nodeboxModule.Nodebox({ iframe: bridgeFrameRef.current });
            await runtime.connect();
            if (cancelled) return;
            runtimeRef.current = runtime;
          }
          if (cancelled) return;

          if (shellRef.current) {
            await shellRef.current.kill().catch(() => {});
            shellRef.current = null;
          }

          setStatus("Preparando los archivos del proyecto…");
          const nextPaths = Object.keys(projectFiles);
          const removedPaths = previousPathsRef.current.filter((path) => !(path in projectFiles));
          for (const path of removedPaths) {
            await runtime.fs.rm(path, { force: true }).catch(() => {});
          }

          const manifest = withGameDependencies(JSON.parse(projectFiles["package.json"] ?? "{}"), Object.entries(projectFiles).filter(([path]) => /\.(?:[cm]?[jt]sx?)$/.test(path)).map(([, code]) => code));
          if (isTanStack) {
            manifest.scripts = {
              ...(manifest.scripts ?? {}),
              dev: manifest.scripts?.dev ?? "vite dev --host 0.0.0.0",
            };
          } else {
            manifest.dependencies = {
              ...(manifest.dependencies ?? {}),
              next: VERIFIED_NEXT_VERSION,
              react: manifest.dependencies?.react ?? "18.2.0",
              "react-dom": manifest.dependencies?.["react-dom"] ?? "18.2.0",
              "@next/swc-wasm-nodejs": "12.1.6",
            };
            manifest.scripts = {
              ...(manifest.scripts ?? {}),
              dev: manifest.scripts?.dev ?? "next dev",
            };
          }

          await runtime.fs.init({
            ...projectFiles,
            "package.json": JSON.stringify(manifest),
          });
          previousPathsRef.current = nextPaths;
          if (cancelled) return;

          setStatus(isTanStack ? "Iniciando TanStack…" : "Iniciando Next.js 12.1.6…");
          const shell = runtime.shell.create();
          shellRef.current = shell;
          const process = await shell.runCommand("npm", ["run", "dev"]);
          if (cancelled) {
            await shell.kill().catch(() => {});
            return;
          }

          setStatus(isTanStack ? "Esperando a que TanStack esté listo…" : "Esperando a que Next.js esté listo…");
          const preview = await runtime.preview.getByShellId(process.id, 60000);
          if (cancelled) return;
          setPreviewUrl(preview.url);
          setStatus("");
        } catch (cause) {
          if (cancelled) return;
          setError(cause instanceof Error ? cause.message : isTanStack ? "No se pudo iniciar la vista previa de TanStack." : "No se pudo iniciar la vista previa de Next.js.");
          setStatus("");
        }
      })();
    }, 650);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (shellRef.current) {
        void shellRef.current.kill().catch(() => {});
        shellRef.current = null;
      }
    };
  }, [isNodeboxProject, isTanStack, supported, projectFiles]);

  const frameClassName = className ?? "min-h-0 h-full w-full flex-1 border-0";

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-preview">
      {!hideChrome && noticeVisible && isNodeboxProject && (
        <div
          role="status"
          className="flex shrink-0 items-start gap-2 border-b border-border bg-card px-3 py-2 text-card-foreground"
        >
          {supported ? (
            <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          ) : (
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
          )}
          <p className="min-w-0 flex-1 text-xs leading-relaxed">
            {supported
              ? isTanStack
                ? "Vista previa de TanStack mediante el entorno Nodebox, ejecutando el script dev del proyecto."
                : "Vista previa Next.js mediante Nodebox. La integración inicial está verificada para Next.js 12.1.6."
              : `Este proyecto usa Next.js ${version}. La integración inicial de Depof solo está preparada para Next.js 12.1.6; esta versión todavía no está verificada.`}
          </p>
          {nodeUrl && (
            <a href={nodeUrl} target="_blank" rel="noopener" className="inline-flex shrink-0 items-center gap-1 rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground hover:opacity-90" title="Ejecutar con Node.js real (WebContainer): cualquier versión de Next.js y API routes">
              <Server className="size-3.5" />Node.js real
            </a>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-6 shrink-0"
            onClick={() => setDismissedVersion(runtimeLabel)}
            aria-label="Cerrar aviso"
            title="Cerrar aviso"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      {isNodeboxProject && (
        <iframe
          ref={bridgeFrameRef}
          title={isTanStack ? "TanStack runtime" : "Nodebox runtime"}
          aria-hidden="true"
          tabIndex={-1}
          className="pointer-events-none absolute h-px w-px border-0 opacity-0"
        />
      )}

      <div className="flex min-h-0 w-full flex-1 justify-center overflow-auto">
        <div
          className="flex h-full w-full min-h-0 flex-col overflow-hidden bg-background"
          style={{ background: previewCanvasBackground }}
        >
          {!isNodeboxProject && previewBase ? (
            <iframe
              key={reloadKey}
              ref={urlFrameRef}
              title={title}
              src={`${currentUrlPath}${currentUrlPath.includes("?") ? "&" : "?"}embed=1`}
              sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads"
              allow="clipboard-write; fullscreen; autoplay; microphone; camera"
              className={frameClassName}
              style={{ background: previewCanvasBackground }}
            />
          ) : !isNodeboxProject ? (
            <iframe
              title={title}
              sandbox="allow-scripts allow-forms allow-modals"
              srcDoc={fallbackWithBackground}
              className={frameClassName}
              style={{ background: previewCanvasBackground }}
            />
          ) : supported ? (
            <>
              {!previewUrl && !error && (
                <div className="flex min-h-0 flex-1 items-center justify-center p-4 text-center text-sm text-muted-foreground">
                  {status}
                </div>
              )}
              {error && (
                <div className="flex min-h-0 flex-1 items-center justify-center gap-2 p-4 text-center text-sm text-destructive">
                  <AlertCircle className="size-4 shrink-0" />
                  <span className="break-words">{error}</span>
                </div>
              )}
              <iframe
                ref={previewFrameRef}
                title={title}
                src={previewUrl || undefined}
                sandbox="allow-scripts allow-forms allow-modals allow-same-origin"
                className={`${frameClassName} ${previewUrl ? "" : "hidden"}`}
                style={{ background: previewCanvasBackground }}
              />
            </>
          ) : (
            <div className="flex min-h-0 flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
              {nodeUrl ? <span>Esta versión de Next.js corre con Node.js real. <a href={nodeUrl} target="_blank" rel="noopener" className="font-medium text-primary underline">Abrir con Node.js real</a></span> : "La vista previa no se inició porque esta versión de Next.js aún no está verificada en Nodebox."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
