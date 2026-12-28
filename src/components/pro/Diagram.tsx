import { useEffect, useMemo, useState } from "react";
import { Download, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isMetaPath, saveProjectFile } from "@/lib/depofMeta";
import type { ProContext } from "./types";

type Mermaid = { initialize: (config: Record<string, unknown>) => void; render: (id: string, code: string) => Promise<{ svg: string }> };
let mermaidPromise: Promise<Mermaid> | null = null;
function loadMermaid() {
  if (!mermaidPromise) {
    const url = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";
    mermaidPromise = (import(/* @vite-ignore */ url) as Promise<{ default: Mermaid }>).then((mod) => {
      mod.default.initialize({ startOnLoad: false, theme: "dark", securityLevel: "strict" });
      return mod.default;
    });
    mermaidPromise.catch(() => { mermaidPromise = null; });
  }
  return mermaidPromise;
}

const label = (text: string) => text.replace(/["<>]/g, "'").slice(0, 60);

function resolveImport(from: string, target: string, paths: Set<string>) {
  if (/^(https?:)?\/\//.test(target) || target.startsWith("data:") || target.startsWith("#")) return null;
  const clean = target.split(/[?#]/)[0] ?? "";
  const baseParts = target.startsWith("/") ? [] : from.split("/").slice(0, -1);
  const parts = [...baseParts];
  for (const part of clean.replace(/^\/+/, "").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop(); else parts.push(part);
  }
  const joined = parts.join("/");
  const candidates = [joined, `public/${joined}`, ...["ts", "tsx", "js", "jsx", "css", "vue", "svelte"].map((ext) => `${joined}.${ext}`), `${joined}/index.ts`, `${joined}/index.tsx`, `${joined}/index.js`];
  if (clean.startsWith("@/")) candidates.push(...["", ".ts", ".tsx", ".js"].map((ext) => `src/${clean.slice(2)}${ext}`));
  return candidates.find((candidate) => paths.has(candidate)) ?? null;
}

export function buildDiagram(files: ProContext["files"], mode: "estructura" | "dependencias") {
  const list = files.filter((file) => !isMetaPath(file.path)).slice(0, 180);
  const ids = new Map<string, string>();
  const idOf = (path: string) => { if (!ids.has(path)) ids.set(path, `n${ids.size}`); return ids.get(path) as string; };
  const lines = [mode === "estructura" ? "graph LR" : "graph TD"];
  if (mode === "estructura") {
    lines.push(`  root(["📦 espacio"])`);
    for (const file of list) {
      const slash = file.path.lastIndexOf("/");
      const parent = slash >= 0 ? file.path.slice(0, slash) : "";
      const name = slash >= 0 ? file.path.slice(slash + 1) : file.path;
      lines.push(`  ${idOf(file.path)}${file.is_folder ? `[["📁 ${label(name)}"]]` : `["📄 ${label(name)}"]`}`);
      lines.push(`  ${parent ? idOf(parent) : "root"} --> ${idOf(file.path)}`);
    }
  } else {
    const paths = new Set(files.map((file) => file.path));
    const patterns = [/import\s[^'"]*?from\s*['"]([^'"]+)['"]/g, /import\s*['"]([^'"]+)['"]/g, /require\(\s*['"]([^'"]+)['"]\s*\)/g, /<script[^>]+src=["']([^"']+)["']/g, /<link[^>]+href=["']([^"']+)["']/g, /<a[^>]+href=["']([^"']+\.html)["']/g, /@import\s+(?:url\()?['"]([^'"]+)['"]/g];
    const edges = new Set<string>();
    for (const file of list.filter((item) => !item.is_folder && !item.content.startsWith("data:"))) {
      for (const pattern of patterns) {
        for (const match of file.content.matchAll(pattern)) {
          const target = resolveImport(file.path, match[1] ?? "", paths);
          if (target && target !== file.path) edges.add(`${file.path}|${target}`);
        }
      }
    }
    const used = new Set<string>();
    for (const edge of edges) { const [a, b] = edge.split("|"); if (a && b) { used.add(a); used.add(b); } }
    for (const path of used) lines.push(`  ${idOf(path)}["${label(path)}"]`);
    for (const edge of edges) { const [a, b] = edge.split("|"); if (a && b) lines.push(`  ${idOf(a)} --> ${idOf(b)}`); }
    if (!edges.size) lines.push(`  vacio["Sin imports ni enlaces entre archivos"]`);
  }
  return lines.join("\n");
}

export function Diagram({ ctx }: { ctx: ProContext }) {
  const [mode, setMode] = useState<"estructura" | "dependencias">("estructura");
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const code = useMemo(() => buildDiagram(ctx.files, mode), [ctx.files, mode]);
  useEffect(() => {
    let alive = true;
    setSvg(""); setError("");
    loadMermaid()
      .then((mermaid) => mermaid.render(`depof-diagram-${Date.now()}`, code))
      .then((result) => { if (alive) setSvg(result.svg); })
      .catch((e: unknown) => { if (alive) setError(e instanceof Error ? e.message : "No se pudo dibujar el diagrama."); });
    return () => { alive = false; };
  }, [code]);
  const download = () => {
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const link = document.createElement("a");
    link.href = url; link.download = `diagrama-${mode}.svg`; link.click();
    URL.revokeObjectURL(url);
  };
  const save = async () => {
    try {
      await saveProjectFile(ctx.spaceId, ctx.files, `docs/diagrama-${mode}.md`, `# Diagrama de ${mode}\n\n\`\`\`mermaid\n${code}\n\`\`\`\n`, ctx.stageChanges);
      await ctx.reload();
      setSaved(`Guardado en docs/diagrama-${mode}.md`);
    } catch (e) { setSaved(e instanceof Error ? e.message : "No se pudo guardar."); }
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {(["estructura", "dependencias"] as const).map((m) => <Button key={m} size="sm" variant={mode === m ? "default" : "outline"} onClick={() => setMode(m)}>{m === "estructura" ? "Estructura de carpetas" : "Dependencias e imports"}</Button>)}
        <Button size="sm" variant="outline" disabled={!svg} onClick={download}><Download />SVG</Button>
        {ctx.canEdit && <Button size="sm" variant="outline" onClick={() => void save()}><Save />Guardar en docs/</Button>}
        {saved && <span className="text-xs text-muted-foreground">{saved}</span>}
      </div>
      <div className="min-h-64 overflow-auto rounded-lg border bg-card p-3">
        {error ? <p className="text-sm text-destructive">{error}</p> : svg ? <div className="[&_svg]:h-auto [&_svg]:max-w-none" dangerouslySetInnerHTML={{ __html: svg }} /> : <p className="text-sm text-muted-foreground">Dibujando diagrama…</p>}
      </div>
      <details className="text-xs"><summary className="cursor-pointer text-muted-foreground">Código Mermaid</summary><pre className="mt-2 max-h-48 overflow-auto rounded bg-muted p-2">{code}</pre></details>
    </div>
  );
}
