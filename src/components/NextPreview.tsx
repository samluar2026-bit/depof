import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Info, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type PreviewFile = {
  path: string;
  content: string;
  is_folder?: boolean;
};

type NextPreviewProps = {
  files: PreviewFile[];
  fallback: string;
  title: string;
  className?: string;
};

const NODEBOX_MODULE_URL = "https://esm.sh/@codesandbox/nodebox@0.1.9";
const VERIFIED_NEXT_VERSION = "12.1.6";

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

export function NextPreview({ files, fallback, title, className }: NextPreviewProps) {
  const version = getNextVersion(files);
  const isNextProject = version !== null;
  const supported = !!version && isVerifiedVersion(version);
  const bridgeFrameRef = useRef<HTMLIFrameElement>(null);
  const previewFrameRef = useRef<HTMLIFrameElement>(null);
  const runtimeRef = useRef<any>(null);
  const shellRef = useRef<any>(null);
  const previousPathsRef = useRef<string[]>([]);
  const [previewUrl, setPreviewUrl] = useState("");
  const [status, setStatus] = useState("Preparando la vista previa de Next.js…");
  const [error, setError] = useState("");
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [mobileViewport, setMobileViewport] = useState(false);
  const noticeVisible = dismissedVersion !== version;

  const projectFiles = useMemo(() => {
    const result: Record<string, string> = {};
    for (const file of files) {
      if (file.is_folder || !file.path || file.path.startsWith("/") || file.path.includes("\\") ||
          file.path.split("/").some((part) => !part || part === "." || part === "..")) continue;
      result[file.path] = file.content ?? "";
    }
    return result;
  }, [files]);

  useEffect(() => {
    if (!isNextProject || !supported || !bridgeFrameRef.current) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          setError("");
          setPreviewUrl("");
          setStatus("Conectando con Nodebox…");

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

          const manifest = JSON.parse(projectFiles["package.json"] ?? "{}");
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

          await runtime.fs.init({
            ...projectFiles,
            "package.json": JSON.stringify(manifest),
          });
          previousPathsRef.current = nextPaths;
          if (cancelled) return;

          setStatus("Iniciando Next.js 12.1.6…");
          const shell = runtime.shell.create();
          shellRef.current = shell;
          const process = await shell.runCommand("npm", ["run", "dev"]);
          if (cancelled) {
            await shell.kill().catch(() => {});
            return;
          }

          setStatus("Esperando a que Next.js esté listo…");
          const preview = await runtime.preview.getByShellId(process.id, 60000);
          if (cancelled) return;
          setPreviewUrl(preview.url);
          setStatus("");
        } catch (cause) {
          if (cancelled) return;
          setError(cause instanceof Error ? cause.message : "No se pudo iniciar la vista previa de Next.js.");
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
  }, [isNextProject, supported, projectFiles]);

  const frameClassName = mobileViewport
    ? "h-full w-full flex-none border-0"
    : className ?? "min-h-0 h-full w-full flex-1 border-0";

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-preview">
      <div className="flex shrink-0 items-center justify-end border-b border-border px-2 py-1">
        <Button
          type="button"
          variant={mobileViewport ? "secondary" : "ghost"}
          size="icon"
          className="size-8"
          onClick={() => setMobileViewport((active) => !active)}
          aria-label={mobileViewport ? "Desactivar vista móvil" : "Activar vista móvil"}
          title={mobileViewport ? "Desactivar vista móvil" : "Vista móvil"}
          aria-pressed={mobileViewport}
        >
          <Smartphone className="size-4" />
        </Button>
      </div>

      {noticeVisible && isNextProject && (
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
              ? "Vista previa Next.js mediante Nodebox. La integración inicial está verificada para Next.js 12.1.6."
              : `Este proyecto usa Next.js ${version}. La integración inicial de Depof solo está preparada para Next.js 12.1.6; esta versión todavía no está verificada.`}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-6 shrink-0"
            onClick={() => setDismissedVersion(version)}
            aria-label="Cerrar aviso"
            title="Cerrar aviso"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      {isNextProject && (
        <iframe
          ref={bridgeFrameRef}
          title="Nodebox runtime"
          aria-hidden="true"
          tabIndex={-1}
          className="pointer-events-none absolute h-px w-px border-0 opacity-0"
        />
      )}

      <div className={`flex min-h-0 flex-1 justify-center overflow-auto ${mobileViewport ? "bg-muted/40 p-2" : "w-full"}`}>
        <div
          className={`flex min-h-0 flex-col overflow-hidden bg-background ${mobileViewport ? "h-full w-[390px] max-w-full rounded-lg border border-border shadow-sm" : "h-full w-full"}`}
        >
          {!isNextProject ? (
            <iframe
              title={title}
              sandbox="allow-scripts allow-forms allow-modals"
              srcDoc={fallback}
              className={frameClassName}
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
              />
            </>
          ) : (
            <div className="flex min-h-0 flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
              La vista previa no se inició porque esta versión de Next.js aún no está verificada en Nodebox.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
