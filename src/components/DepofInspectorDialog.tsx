// Depof Inspector: busca errores reales en la web del espacio.
// Revisa el código (sintaxis), archivos que faltan, enlaces y datos rotos, y además ejecuta la web
// en segundo plano para capturar errores de ejecución, de consola, de red (fetch/XHR) y de recursos.
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Flame, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { compileFiles } from "@/components/IdeCompilationDialog";
import { buildPreview } from "@/lib/preview";
import { kitIssues } from "@/lib/appKit";

type FileItem = { path: string; content: string; is_folder?: boolean };
type Severity = "error" | "aviso";
export type InspectorIssue = { severity: Severity; kind: string; file?: string | undefined; line?: number | undefined; message: string; code?: string | undefined };

const STEPS = [
  "Sintaxis de HTML, CSS, JavaScript, JSX y TypeScript",
  "Archivos e imports que faltan",
  "Páginas, rutas, componentes y flujos",
  "Imágenes, estilos y scripts rotos",
  "Ejecutando tu web: errores de JavaScript",
  "Peticiones de red (fetch, POST, GET…) que fallan",
  "Contenido que no cabe en la pantalla",
];

const RUN_MS = 9000;

// ---------- Utilidades para ubicar el error en tu código ----------
function lineOf(content: string, index: number) { return content.slice(0, index).split("\n").length; }

function locate(files: FileItem[], needle: string): { file: string; line: number } | undefined {
  if (!needle || needle.length < 2) return undefined;
  const code = files.filter((f) => !f.is_folder && /\.(html?|jsx?|tsx?|mjs|vue|svelte|css)$/i.test(f.path));
  for (const f of code) {
    const i = f.content.indexOf(needle);
    if (i >= 0) return { file: f.path, line: lineOf(f.content, i) };
  }
  return undefined;
}

function guessFromMessage(files: FileItem[], message: string) {
  const quoted = message.match(/['"`]([^'"`]{2,80})['"`]/)?.[1];
  const ident = message.match(/^(?:Uncaught\s+)?(?:\w*Error:\s*)?([A-Za-z_$][\w$.]*) is not (?:defined|a function)/)?.[1]
    ?? message.match(/reading '([^']+)'/)?.[1]
    ?? message.match(/(?:Cannot find|Can't find|not found)[^'"`]*['"`]([^'"`]+)['"`]/i)?.[1];
  return locate(files, ident ?? "") ?? locate(files, quoted ?? "");
}

// ---------- Revisión estática ----------
const EXT_VARIANTS = ["", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".css", ".json", "/index.js", "/index.jsx", "/index.ts", "/index.tsx"];

function normalize(path: string) {
  const out: string[] = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop(); else out.push(part);
  }
  return out.join("/");
}

function exists(paths: Set<string>, from: string, ref: string) {
  const clean = ref.split(/[?#]/)[0];
  if (!clean) return true;
  const dir = from.includes("/") ? from.slice(0, from.lastIndexOf("/")) : "";
  const bases = clean.startsWith("/") ? [normalize(clean), normalize("public" + clean)] : [normalize(dir + "/" + clean), normalize(clean), normalize("public/" + clean)];
  return bases.some((b) => EXT_VARIANTS.some((ext) => paths.has(b + ext)));
}

const isExternal = (ref: string) => /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\{|\$|<%)/i.test(ref) || ref.trim() === "";

/** La línea de código exacta (recortada) para mostrarla debajo del error. */
function codeAt(content: string, line: number) { return (content.split("\n")[line - 1] ?? "").trim().slice(0, 200); }

/** Falta un archivo del espacio: mensaje claro con el archivo que falta y el código que lo pide. */
function missingFile(ref: string, where?: { file: string; line: number }, files?: FileItem[]): InspectorIssue {
  const name = ref.split(/[?#]/)[0] ?? ref;
  const content = where && files?.find((f) => f.path === where.file)?.content;
  return {
    severity: "error", kind: "Falta el archivo", file: where?.file, line: where?.line,
    message: `Falta el archivo «${name}» y su código: tu web lo pide${where ? ` en ${where.file}:${where.line}` : ""}, pero no existe en el espacio. Créalo con ese nombre exacto o corrige la ruta.`,
    code: content && where ? codeAt(content, where.line) : undefined,
  };
}

export function staticChecks(files: FileItem[]): InspectorIssue[] {
  const issues: InspectorIssue[] = [];
  const real = files.filter((f) => !f.is_folder);
  const paths = new Set(real.map((f) => f.path));

  for (const f of real) {
    const c = f.content ?? "";
    if (c.startsWith("data:")) continue;
    if (/\.(html?|jsx?|tsx?|mjs|css|json|vue|svelte)$/i.test(f.path) && !c.trim()) {
      issues.push({ severity: "aviso", kind: "Archivo vacío", file: f.path, message: "Este archivo está vacío." });
      continue;
    }
    if (/\.json$/i.test(f.path)) {
      try { JSON.parse(c); } catch (e) { issues.push({ severity: "error", kind: "JSON", file: f.path, message: (e as Error).message }); }
    }
    if (/\.(html?|jsx|tsx|vue|svelte)$/i.test(f.path)) {
      for (const m of c.matchAll(/<(?:img|script|source|audio|video|iframe|link)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
        const ref = (m[1] ?? "");
        if (isExternal(ref) || /^(?:https?:)?\/\//.test(ref)) continue;
        if (!exists(paths, f.path, ref)) issues.push(missingFile(ref, { file: f.path, line: lineOf(c, m.index ?? 0) }, real));
      }
      if (/\.html?$/i.test(f.path)) {
        const seen = new Map<string, number>();
        for (const m of c.matchAll(/\sid\s*=\s*["']([^"'{}$]+)["']/gi)) {
          const line = lineOf(c, m.index ?? 0);
          if (seen.has((m[1] ?? ""))) issues.push({ severity: "aviso", kind: "HTML", file: f.path, line, message: `El id "${(m[1] ?? "")}" está repetido (también en la línea ${seen.get((m[1] ?? ""))}). JavaScript solo encontrará el primero.` });
          else seen.set((m[1] ?? ""), line);
        }
        if (f.path === "index.html" && /<html|<head|<body/i.test(c) && !/name=["']viewport["']/i.test(c))
          issues.push({ severity: "aviso", kind: "Pantalla", file: f.path, message: 'Falta <meta name="viewport" content="width=device-width, initial-scale=1">. En móviles la web puede verse pequeña o cortada.' });
      }
    }
    if (/\.(jsx?|tsx?|mjs|vue|svelte)$/i.test(f.path)) {
      for (const m of c.matchAll(/(?:import\s+(?:[^'"]*?\s+from\s+)?|import\s*\(\s*|require\s*\(\s*)["'](\.{1,2}\/[^"']+)["']/g)) {
        if (!exists(paths, f.path, (m[1] ?? ""))) issues.push({ severity: "error", kind: "Import que falta", file: f.path, line: lineOf(c, m.index ?? 0), message: `Se importa "${(m[1] ?? "")}", pero ese archivo no existe.` });
      }
    }
    if (/\.css$/i.test(f.path)) {
      for (const m of c.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) {
        const ref = (m[1] ?? "");
        if (isExternal(ref) || /^(?:https?:)?\/\//.test(ref)) continue;
        if (!exists(paths, f.path, ref)) issues.push(missingFile(ref, { file: f.path, line: lineOf(c, m.index ?? 0) }, real));
      }
    }
  }
  // fetch("styles.md"), fetch('./datos.json'), new XMLHttpRequest().open("GET", "x.txt")…: archivos del espacio que no existen.
  for (const f of real) {
    if (!/\.(html?|jsx?|tsx?|mjs|vue|svelte)$/i.test(f.path)) continue;
    const c = f.content ?? "";
    for (const m of c.matchAll(/(?:\bfetch\s*\(\s*|\.open\s*\(\s*["'][A-Z]+["']\s*,\s*)["'`]([^"'`$]+)["'`]/g)) {
      const ref = (m[1] ?? "").trim();
      if (isExternal(ref) || /^\/?(?:api|v1|cors)\//.test(ref)) continue;
      if (!exists(paths, f.path, ref)) issues.push(missingFile(ref, { file: f.path, line: lineOf(c, m.index ?? 0) }, real));
    }
  }
  // Depof App Kit: rutas, componentes, flujos e integraciones.
  issues.push(...kitIssues(real.map((f) => ({ path: f.path, content: f.content ?? "" }))));
  return issues;
}

function responsiveRecommendations(files: FileItem[]): string[] {
  const real = files.filter((f) => !f.is_folder);
  const html = real.filter((f) => /\\.html?$/i.test(f.path)).map((f) => f.content ?? "").join("\\n");
  const css = real.filter((f) => /\\.css$/i.test(f.path)).map((f) => f.content ?? "").join("\\n");
  const components = real.filter((f) => /\\.(?:jsx|tsx|vue|svelte)$/i.test(f.path)).map((f) => f.content ?? "").join("\\n");
  const out: string[] = [];
  if (real.some((f) => /\\.html?$/i.test(f.path)) && !/<meta\\s+[^>]*name=["']viewport["']/i.test(html)) {
    out.push('Añade la etiqueta meta viewport en el head del HTML para que la web use el ancho real de móviles y tablets.');
  }
  if ((css || components) && !/@media\\b/i.test(css) && !/\\b(?:sm|md|lg|xl|2xl):/i.test(components)) {
    out.push('No se detectaron breakpoints responsive. Revisa la distribución en móvil y tablet y adapta columnas cuando falte espacio.');
  }
  if (/\\b(?:width|min-width)\\s*:\\s*\\d{3,}px\\b/i.test(css) || /\\b(?:w|min-w)-\\[\\d{3,}px\\]/i.test(components)) {
    out.push('Se detectaron anchos fijos grandes. Comprueba si pueden sustituirse por max-width, porcentajes, minmax(), clamp() o unidades flexibles.');
  }
  if (/\\boverflow-x\\s*:\\s*(?:scroll|auto)\\b/i.test(css) || /\\bwhite-space\\s*:\\s*nowrap\\b/i.test(css) || /\\boverflow-x-(?:auto|scroll)\\b/i.test(components)) {
    out.push('Revisa tablas, navegación y bloques de texto para evitar desbordamiento horizontal en pantallas estrechas.');
  }
  if (/\\bposition\\s*:\\s*fixed\\b/i.test(css) && !/@media\\b/i.test(css)) {
    out.push('Revisa barras, menús y paneles fijos para que no tapen contenido en pantallas pequeñas.');
  }
  if (/<img\\b/i.test(html) && !/\\bloading=["']lazy["']/i.test(html)) {
    out.push('Considera loading="lazy" para imágenes fuera de la primera pantalla y define sus dimensiones o aspect-ratio.');
  }
  if (!out.length) out.push('No se detectaron señales estáticas claras de falta de adaptación. Comprueba visualmente la web en anchos de móvil y tablet; este análisis no sustituye una prueba real.');
  return out;
}

function fromCompile(errors: string[]): InspectorIssue[] {
  return errors.map((raw) => {
    const m = raw.match(/^([^:\s][^:]*\.[a-z0-9]+):\s*(.*)$/is);
    const file = m?.[1];
    const message = (m?.[2] ?? raw).split("\n")[0] ?? raw;
    const line = Number(message.match(/línea (\d+)/)?.[1] ?? message.match(/\((\d+):\d+\)/)?.[1]) || undefined;
    return { severity: "error" as const, kind: "Sintaxis", file, line, message };
  });
}

// ---------- Ejecución real en segundo plano ----------
export function monitorScript(nonce: string) {
  return `<script>(function(){var N=${JSON.stringify(nonce)};function send(d){try{d.__depofInspector=N;parent.postMessage(d,"*")}catch(e){}}
function str(a){try{return Array.prototype.map.call(a,function(x){return x&&x.stack?String(x.stack).split("\\n")[0]:typeof x==="object"?JSON.stringify(x):String(x)}).join(" ").slice(0,500)}catch(e){return"(mensaje no legible)"}}
window.addEventListener("error",function(e){var t=e.target;if(t&&t!==window&&(t.src||t.href)){send({kind:"resource",tag:t.tagName,url:t.src||t.href});return}send({kind:"js",message:String(e.message||e.error||"Error"),stack:e.error&&e.error.stack?String(e.error.stack).slice(0,600):""})},true);
window.addEventListener("depof:missing-file",function(e){var d=e.detail||{};send({kind:"missing",url:String(d.url||d.path||"")})});
window.addEventListener("unhandledrejection",function(e){var r=e.reason;send({kind:"promise",message:r&&r.message?r.message:String(r),stack:r&&r.stack?String(r.stack).slice(0,600):""})});
var ce=console.error;console.error=function(){send({kind:"console",message:str(arguments)});return ce.apply(console,arguments)};
var of=window.fetch;if(of){window.fetch=function(i,o){var u=typeof i==="string"?i:(i&&i.url)||String(i);var m=((o&&o.method)||(i&&i.method)||"GET").toUpperCase();return of.apply(this,arguments).then(function(r){if(!r.ok)send({kind:"net",method:m,url:u,status:r.status});return r},function(err){send({kind:"net",method:m,url:u,status:0,message:String(err&&err.message||err)});throw err})}}
var XO=XMLHttpRequest.prototype.open,XS=XMLHttpRequest.prototype.send;XMLHttpRequest.prototype.open=function(m,u){this.__d={method:String(m).toUpperCase(),url:String(u)};return XO.apply(this,arguments)};XMLHttpRequest.prototype.send=function(){var x=this;x.addEventListener("loadend",function(){if(x.__d&&(x.status===0||x.status>=400))send({kind:"net",method:x.__d.method,url:x.__d.url,status:x.status})});return XS.apply(this,arguments)};
window.alert=function(){};window.confirm=function(){return true};window.prompt=function(){return null};
setTimeout(function(){try{var d=document.documentElement,b=document.body;if(!b)return;var hs=getComputedStyle(d).overflowY,bs=getComputedStyle(b).overflowY;var tall=Math.max(d.scrollHeight,b.scrollHeight)>innerHeight+4;if(tall&&(hs==="hidden"||bs==="hidden"||hs==="clip"||bs==="clip"))send({kind:"cut"});if(b.innerText.trim()===""&&!document.querySelector("canvas,img,svg,video,iframe"))send({kind:"blank"})}catch(e){}},${RUN_MS - 1500});})();<\/script>`;
}

function runtimeChecks(files: FileItem[], spaceId: string, frame: HTMLIFrameElement): Promise<InspectorIssue[]> {
  return new Promise((resolve) => {
    const nonce = Math.random().toString(36).slice(2);
    const issues: InspectorIssue[] = [];
    const seen = new Set<string>();
    const add = (i: InspectorIssue) => { const k = i.kind + i.message; if (!seen.has(k) && issues.length < 60) { seen.add(k); issues.push(i); } };
    const real = files.filter((f) => !f.is_folder);
    const onMessage = (e: MessageEvent) => {
      const d = e.data;
      if (e.source !== frame.contentWindow || !d || d.__depofInspector !== nonce) return;
      if (d.kind === "js" || d.kind === "promise") {
        const where = guessFromMessage(real, d.message);
        add({ severity: "error", kind: d.kind === "js" ? "Ejecución (JavaScript)" : "Promesa sin capturar", ...where, message: d.message });
      } else if (d.kind === "console") {
        if (/Download the React DevTools|\[HMR\]/.test(d.message)) return;
        add({ severity: "error", kind: "Consola (console.error)", ...guessFromMessage(real, d.message), message: d.message });
      } else if (d.kind === "net") {
        let path = d.url;
        try { const u = new URL(d.url, "https://x.invalid"); path = u.pathname.length > 1 ? u.pathname : u.host; } catch { /* */ }
        const where = locate(real, path) ?? locate(real, d.url);
        const local = !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(String(d.url));
        if (local && !exists(new Set(real.map((f) => f.path)), "index.html", String(d.url)) && (d.status === 404 || d.status === 0)) { add(missingFile(String(d.url), locate(real, String(d.url)) ?? where, real)); return; }
        const status = d.status ? `HTTP ${d.status}` : `sin respuesta${d.message ? ` (${d.message})` : ""}`;
        add({ severity: "error", kind: "Red", ...where, message: `${d.method} ${d.url} → ${status}` });
      } else if (d.kind === "resource") {
        let ref = d.url;
        try { const u = new URL(d.url); ref = u.pathname.split("/").pop() || d.url; } catch { /* */ }
        const pathsSet = new Set(real.map((f) => f.path));
        if (ref && !/^https?:/i.test(ref) && !exists(pathsSet, "index.html", ref) && !real.some((f) => f.path.endsWith("/" + ref))) { add(missingFile(ref, locate(real, ref), real)); return; }
        add({ severity: "error", kind: "Recurso que no carga", ...locate(real, ref), message: `<${String(d.tag).toLowerCase()}> no pudo cargar ${d.url}` });
      } else if (d.kind === "missing") {
        add(missingFile(String(d.url), locate(real, String(d.url)), real));
      } else if (d.kind === "cut") {
        add({ severity: "aviso", kind: "Pantalla", message: "Tu web es más alta que la pantalla, pero tiene overflow: hidden. En pantallas pequeñas no se podrá ver lo de abajo." });
      } else if (d.kind === "blank") {
        add({ severity: "aviso", kind: "Pantalla", message: "La web se quedó en blanco al abrirla: no se mostró ningún texto ni imagen." });
      }
    };
    window.addEventListener("message", onMessage);
    let html = "";
    try { html = buildPreview(real, real.find((f) => f.path === "index.html") ?? real[0], { spaceId }); }
    catch (e) { add({ severity: "error", kind: "Vista previa", message: (e as Error).message }); }
    frame.srcdoc = monitorScript(nonce) + html;
    window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      frame.srcdoc = "about:blank";
      resolve(issues);
    }, RUN_MS);
  });
}

export function issuesToText(issues: InspectorIssue[]) {
  return issues.map((i, n) => `${n + 1}. [${i.severity === "error" ? "Error" : "Aviso"} · ${i.kind}]${i.file ? ` ${i.file}${i.line ? `:${i.line}` : ""}` : ""}\n   ${i.message}${i.code ? `\n   Código: ${i.code}` : ""}`).join("\n\n");
}

// ---------- Interfaz ----------
export function DepofInspectorDialog({ open, files, spaceId, onClose }: { open: boolean; files: FileItem[]; spaceId: string; onClose: () => void }) {
  const filesRef = useRef(files);
  filesRef.current = files;
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [step, setStep] = useState(0);
  const [issues, setIssues] = useState<InspectorIssue[] | null>(null);
  const [copied, setCopied] = useState<number | "all" | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setIssues(null); setStep(0);
    const timer = window.setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), (RUN_MS + 2000) / STEPS.length);
    void (async () => {
      const list = filesRef.current;
      const syntaxPromise = compileFiles(list).then((r) => fromCompile(r.errors.filter((e) => !/^No se encontraron archivos/.test(e)))).catch(() => [] as InspectorIssue[]);
      const statics = staticChecks(list);
      // Espera a que el iframe oculto esté montado.
      await new Promise((r) => window.setTimeout(r, 50));
      const runtime = frameRef.current ? await runtimeChecks(list, spaceId, frameRef.current) : [];
      const syntax = await syntaxPromise;
      if (!active) return;
      const unique = new Map<string, InspectorIssue>();
      for (const issue of [...syntax, ...statics, ...runtime]) { const key = `${issue.kind}|${issue.file ?? ""}|${issue.line ?? ""}|${issue.message}`; if (!unique.has(key)) unique.set(key, issue); }
      const all = [...unique.values()].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1));
      setIssues(all);
    })();
    return () => { active = false; window.clearInterval(timer); };
  }, [open, spaceId]);

  const copy = async (text: string, key: number | "all") => {
    try { await navigator.clipboard.writeText(text); setCopied(key); window.setTimeout(() => setCopied(null), 1500); } catch { /* */ }
  };

  const errors = issues?.filter((i) => i.severity === "error").length ?? 0;
  const warnings = issues?.filter((i) => i.severity === "aviso").length ?? 0;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Flame className="size-5 text-orange-500" />Depof Inspector</DialogTitle>
          <DialogDescription>Ejecuta tu web y revisa casi todo, no solo la sintaxis.</DialogDescription>
        </DialogHeader>
        <iframe ref={frameRef} title="Depof Inspector" sandbox="allow-scripts allow-forms" aria-hidden="true" tabIndex={-1}
          style={{ position: "fixed", left: -10000, top: 0, width: 1280, height: 800, border: 0, opacity: 0, pointerEvents: "none" }} />
        {!issues ? (
          <div className="flex flex-col items-center gap-5 py-8 text-center">
            <p className="font-semibold">Mirando errores de verdad en tu web…</p>
            <div className="relative flex size-24 items-center justify-center">
              <svg viewBox="0 0 80 80" className="size-24 animate-spin text-orange-500" role="img" aria-label="Revisando">
                {Array.from({ length: 12 }, (_, i) => {
                  const a = (i * Math.PI) / 6;
                  return <circle key={i} cx={40 + Math.cos(a) * 29} cy={40 + Math.sin(a) * 29} r="3.2" fill="currentColor" opacity={0.2 + i * 0.065} />;
                })}
              </svg>
              <Flame className="absolute size-7 text-orange-500" />
            </div>
            <ul className="w-full space-y-1.5 text-left text-sm">
              {STEPS.map((s, i) => (
                <li key={s} className={`flex items-center gap-2 ${i > step ? "text-muted-foreground/50" : i === step ? "font-medium" : "text-muted-foreground"}`}>
                  {i < step ? <Check className="size-4 shrink-0 text-emerald-600" /> : <span className={`size-2 shrink-0 rounded-full ${i === step ? "animate-pulse bg-orange-500" : "bg-muted-foreground/30"}`} style={{ margin: "0 4px" }} />}
                  {s}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-4">
            <div className={`flex items-center gap-3 rounded-lg border p-4 ${errors ? "border-destructive/40 bg-destructive/5" : "border-emerald-500/40 bg-emerald-500/5"}`}>
              {errors ? <X className="size-7 text-destructive" /> : <Check className="size-7 text-emerald-600" />}
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{errors ? `${errors} error(es) encontrados` : "No se encontraron errores"}</p>
                <p className="text-xs text-muted-foreground">{warnings ? `${warnings} aviso(s)` : "Sin avisos"} · {filesRef.current.filter((f) => !f.is_folder).length} archivo(s) revisados</p>
              </div>
              {issues.length > 0 && <Button size="sm" variant="outline" onClick={() => void copy(issuesToText(issues), "all")}>{copied === "all" ? <Check /> : <Copy />}{copied === "all" ? "Copiado" : "Copiar todo"}</Button>}
            </div>
            {issues.length > 0 && (
              <ul className="space-y-2">
                {issues.map((i, n) => (
                  <li key={n} className={`rounded-lg border p-3 ${i.severity === "error" ? "border-destructive/30" : "border-amber-500/40"}`}>
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className={`rounded px-1.5 py-0.5 font-semibold ${i.severity === "error" ? "bg-destructive/10 text-destructive" : "bg-amber-500/15 text-amber-700 dark:text-amber-400"}`}>{i.severity === "error" ? "Error" : "Aviso"}</span>
                          <span className="text-muted-foreground">{i.kind}</span>
                          {i.file && <span className="rounded bg-muted px-1.5 py-0.5 font-mono">{i.file}{i.line ? `:${i.line}` : ""}</span>}
                        </div>
                        <p className="break-words font-mono text-xs">{i.message}</p>
                        {i.code && <pre className="overflow-x-auto rounded bg-muted px-2 py-1 font-mono text-[11px]"><code>{i.code}</code></pre>}
                      </div>
                      <Button size="icon" variant="ghost" className="size-7 shrink-0" title="Copiar" onClick={() => void copy(issuesToText([i]), n)}>{copied === n ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <section className="space-y-2 rounded-lg border border-sky-500/30 p-3">
              <h3 className="text-sm font-semibold">OPTIMIZACIONES PARA MÓVIL Y TABLET</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {responsiveRecommendations(filesRef.current).map((item, index) => <li key={index}>{item}</li>)}
              </ul>
              <p className="text-xs text-muted-foreground">Son recomendaciones automáticas; no se modifica tu código.</p>
            </section>
            {!errors && <p className="text-sm text-muted-foreground">La web se ejecutó sin errores durante la revisión. Los errores que solo aparecen al tocar botones o rellenar formularios pueden no salir aquí.</p>}
            <Button className="w-full" onClick={onClose}>Cerrar</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
