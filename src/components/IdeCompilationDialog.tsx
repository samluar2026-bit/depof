import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, LoaderCircle, PackageCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type FileItem = { path: string; content: string; is_folder?: boolean };
type Result = { errors: string[]; checked: number; skipped: string[] };
type VueDescriptor = { scriptSetup?: unknown; template?: { content: string } | null };
type VueCompiler = {
  parse: (source: string, options: { filename: string }) => { errors?: unknown[]; descriptor: VueDescriptor };
  compileScript: (descriptor: VueDescriptor, options: { id: string }) => unknown;
  compileTemplate: (options: { source: string; filename: string; id: string }) => { errors?: unknown[] };
};
type SvelteCompiler = { compile: (source: string, options: { filename: string; generate: "client" }) => unknown };

declare global {
  interface Window { Babel?: { transform: (code: string, options: Record<string, unknown>) => unknown }; }
}

function loadBabel() {
  if (window.Babel) return Promise.resolve(window.Babel);
  return new Promise<NonNullable<Window["Babel"]>>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-depof-babel="true"]');
    const script = existing ?? document.createElement("script");
    const timeout = window.setTimeout(() => reject(new Error("El compilador JavaScript no respondió.")), 12000);
    const finish = () => {
      window.clearTimeout(timeout);
      if (window.Babel) resolve(window.Babel);
      else reject(new Error("No se pudo cargar el compilador JavaScript."));
    };
    script.addEventListener("load", finish, { once: true });
    script.addEventListener("error", () => { window.clearTimeout(timeout); reject(new Error("No se pudo cargar Babel desde la red.")); }, { once: true });
    if (!existing) {
      script.src = "https://unpkg.com/@babel/standalone@7.29.18/babel.min.js";
      script.async = true;
      script.dataset["depofBabel"] = "true";
      document.head.appendChild(script);
    } else if (window.Babel) finish();
  });
}

function checkBraces(code: string, path: string, errors: string[]) {
  const stack: { char: string; line: number }[] = [];
  let quote = "";
  let escaped = false;
  let line = 1;
  for (const char of code) {
    if (char === "\n") line++;
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "\"" || char === "'" || char === "`") { quote = char; continue; }
    if (char === "{" || char === "(" || char === "[") stack.push({ char, line });
    if (char === "}" || char === ")" || char === "]") {
      const last = stack.pop();
      const expected = char === "}" ? "{" : char === ")" ? "(" : "[";
      if (!last || last.char !== expected) {
        errors.push(`${path}: línea ${line}: cierre '${char}' sin apertura correspondiente.`);
        return;
      }
    }
  }
  if (quote) errors.push(`${path}: cadena sin cerrar.`);
  else {
    const last = stack.at(-1);
    if (last) errors.push(`${path}: línea ${last.line}: falta cerrar '${last.char}'.`);
  }
}

export async function compileFiles(files: FileItem[]): Promise<Result> {
  const source = files.filter((file) => !file.is_folder && /\.(js|jsx|ts|tsx|css|html|vue|svelte)$/i.test(file.path));
  const errors: string[] = [];
  const skipped = files.filter((file) => !file.is_folder && !/\.(js|jsx|ts|tsx|css|html|vue|svelte)$/i.test(file.path)).map((file) => file.path);
  if (!source.length) return { errors: ["No se encontraron archivos HTML, CSS, JavaScript, TypeScript, JSX, TSX, Vue o Svelte para revisar."], checked: 0, skipped };

  const scriptFiles = source.filter((file) => /\.(js|jsx|ts|tsx)$/i.test(file.path));
  if (scriptFiles.length) {
    try {
      const Babel = await loadBabel();
      for (const file of scriptFiles) {
        try {
          const ext = file.path.split(".").pop()?.toLowerCase();
          const presets = ext === "tsx" ? ["typescript", "react"] : ext === "ts" ? ["typescript"] : ext === "jsx" ? ["react"] : [];
          Babel.transform(file.content, { filename: file.path, presets, sourceType: "unambiguous" });
        } catch (cause) {
          errors.push(`${file.path}: ${cause instanceof Error ? cause.message : String(cause)}`);
        }
      }
    } catch (cause) {
      errors.push(cause instanceof Error ? cause.message : "No se pudo iniciar el compilador.");
    }
  }

  const vueFiles = source.filter((file) => /\.vue$/i.test(file.path));
  const svelteFiles = source.filter((file) => /\.svelte$/i.test(file.path));
  if (vueFiles.length) {
    try {
      const compilerUrl = "https://esm.sh/@vue/compiler-sfc@3.5.48?bundle";
      const compiler = await import(/* @vite-ignore */ compilerUrl) as VueCompiler;
      for (const file of vueFiles) {
        try {
          const parsed = compiler.parse(file.content, { filename: file.path });
          if (parsed.errors?.length) throw parsed.errors[0];
          const descriptor = parsed.descriptor;
          if (descriptor.scriptSetup) compiler.compileScript(descriptor, { id: "depof-check" });
          else if (descriptor.template) {
            const result = compiler.compileTemplate({ source: descriptor.template.content, filename: file.path, id: "depof-check" });
            if (result.errors?.length) throw result.errors[0];
          }
        } catch (cause) {
          errors.push(file.path + ": " + (cause instanceof Error ? cause.message : String(cause)));
        }
      }
    } catch (cause) {
      errors.push("Vue: " + (cause instanceof Error ? cause.message : "No se pudo cargar el compilador Vue."));
    }
  }
  if (svelteFiles.length) {
    try {
      const compilerUrl = "https://esm.sh/svelte@5.63.0/compiler?bundle";
      const compiler = await import(/* @vite-ignore */ compilerUrl) as SvelteCompiler;
      for (const file of svelteFiles) {
        try {
          compiler.compile(file.content, { filename: file.path, generate: "client" });
        } catch (cause) {
          errors.push(file.path + ": " + (cause instanceof Error ? cause.message : String(cause)));
        }
      }
    } catch (cause) {
      errors.push("Svelte: " + (cause instanceof Error ? cause.message : "No se pudo cargar el compilador Svelte."));
    }
  }

  for (const file of source.filter((item) => /\.css$/i.test(item.path))) {
    const opens = (file.content.match(/{/g) ?? []).length;
    const closes = (file.content.match(/}/g) ?? []).length;
    if (opens !== closes) errors.push(`${file.path}: las llaves CSS no están equilibradas.`);
  }
  for (const file of source.filter((item) => /\.html$/i.test(item.path))) {
    if (/<script\b[^>]*>(?:(?!<\/script>).)*$/is.test(file.content)) errors.push(`${file.path}: hay una etiqueta <script> sin cerrar.`);
    if (/<style\b[^>]*>(?:(?!<\/style>).)*$/is.test(file.content)) errors.push(`${file.path}: hay una etiqueta <style> sin cerrar.`);
  }
  return { errors, checked: source.length, skipped };
}

type Props = { open: boolean; files: FileItem[]; onClose: () => void };

export function IdeCompilationDialog({ open, files, onClose }: Props) {
  const filesRef = useRef(files);
  filesRef.current = files;
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const started = Date.now();
    setProgress(0);
    setResult(null);
    setRunning(true);
    const interval = window.setInterval(() => {
      if (active) setProgress(Math.min(99, Math.floor((Date.now() - started) / 500)));
    }, 100);
    void compileFiles(filesRef.current).then((compiled) => {
      const remaining = Math.max(0, 50000 - (Date.now() - started));
      window.setTimeout(() => {
        if (!active) return;
        setProgress(100);
        setResult(compiled);
        setRunning(false);
      }, remaining);
    }).catch((cause) => {
      const remaining = Math.max(0, 50000 - (Date.now() - started));
      window.setTimeout(() => {
        if (!active) return;
        setProgress(100);
        setResult({ errors: [cause instanceof Error ? cause.message : "Falló la compilación."], checked: 0, skipped: [] });
        setRunning(false);
      }, remaining);
    });
    return () => { active = false; window.clearInterval(interval); };
  }, [open]);

  const passed = !!result && result.errors.length === 0;
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><PackageCheck className="size-5" />Compilación</DialogTitle>
          <DialogDescription>Revisión de sintaxis de los archivos del espacio. La comprobación tarda 50 segundos.</DialogDescription>
        </DialogHeader>
        {running ? (
          <div className="flex flex-col items-center gap-4 py-8 text-center">
            <div className="relative flex size-24 items-center justify-center">
              <svg viewBox="0 0 80 80" className="size-24 animate-spin" role="img" aria-label="Compilando">
                {Array.from({ length: 12 }, (_, index) => {
                  const angle = (index * Math.PI) / 6;
                  return <circle key={index} cx={40 + Math.cos(angle) * 29} cy={40 + Math.sin(angle) * 29} r="3.2" fill="currentColor" opacity={0.2 + index * 0.065} />;
                })}
              </svg>
              <PackageCheck className="absolute size-7 text-primary" />
            </div>
            <div className="space-y-1">
              <p className="font-medium">Revisando el código…</p>
              <p className="text-sm text-muted-foreground">Analizando archivos y buscando errores</p>
              <p className="font-mono text-sm tabular-nums">{Math.floor(progress / 2)}%</p>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${progress}%` }} />
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircle className="size-3 animate-spin" />La revisión finalizará en 50 segundos</div>
          </div>
        ) : result && (
          <div className="space-y-4">
            <div className={`flex items-center gap-3 rounded-lg border p-4 ${passed ? "border-emerald-500/40 bg-emerald-500/5" : "border-destructive/40 bg-destructive/5"}`}>
              {passed ? <Check className="size-7 text-emerald-600" /> : <X className="size-7 text-destructive" />}
              <div>
                <p className="font-semibold">{passed ? "Passed" : "No passed"}</p>
                <p className="text-xs text-muted-foreground">{result.checked} archivo(s) revisado(s)</p>
              </div>
            </div>
            {result.errors.length > 0 && <div className="space-y-2">
              <p className="flex items-center gap-2 text-sm font-semibold"><AlertCircle className="size-4 text-destructive" />Errores encontrados ({result.errors.length})</p>
              <ul className="max-h-52 space-y-2 overflow-auto rounded-lg border p-3 text-sm">
                {result.errors.map((error, index) => <li key={index} className="break-words text-destructive">{error}</li>)}
              </ul>
            </div>}
            {result.skipped.length > 0 && <p className="text-xs text-muted-foreground">No revisados por este comprobador: {result.skipped.join(", ")}</p>}
            {passed && <p className="text-sm text-muted-foreground">No se encontraron errores de sintaxis en los formatos compatibles. Esto no garantiza que todas las dependencias o funciones se ejecuten correctamente.</p>}
            <Button className="w-full" onClick={onClose}>Cerrar</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
