import { useMemo, useState } from "react";
import { Play, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isMetaPath, saveProjectFile } from "@/lib/depofMeta";
import type { ProContext } from "./types";

type Endpoint = { route: string; methods: string[]; file: string; params: string[]; body: string[]; description: string };

function routeFromFile(path: string) {
  let route = "";
  let m = path.match(/^(?:src\/)?pages\/(api\/.+)\.(?:js|ts|jsx|tsx|mjs)$/);
  if (m?.[1]) route = `/${m[1].replace(/\/index$/, "")}`;
  m = path.match(/^(?:src\/)?app\/(.*api.*)\/route\.(?:js|ts|mjs)$/);
  if (m?.[1]) route = `/${m[1]}`;
  m = path.match(/^api\/(.+)\.(?:js|ts|mjs)$/);
  if (!route && m?.[1]) route = `/api/${m[1].replace(/\/index$/, "")}`;
  return route.replace(/\(([^)]+)\)\//g, "").replace(/\[\.\.\.(\w+)\]/g, ":$1*").replace(/\[(\w+)\]/g, ":$1");
}

export function scanEndpoints(files: ProContext["files"]): Endpoint[] {
  const out: Endpoint[] = [];
  for (const file of files) {
    if (file.is_folder || isMetaPath(file.path)) continue;
    const route = routeFromFile(file.path);
    if (!route) continue;
    const code = file.content;
    const exported = [...code.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((m) => m[1] ?? "");
    const checked = [...code.matchAll(/method\s*===?\s*['"](GET|POST|PUT|PATCH|DELETE)['"]/g)].map((m) => m[1] ?? "");
    const methods = [...new Set([...exported, ...checked])];
    const params = [...new Set([...code.matchAll(/(?:req\.query|query)\.(\w+)|searchParams\.get\(\s*['"](\w+)['"]/g)].map((m) => m[1] ?? m[2] ?? "").filter(Boolean))];
    const body = [...new Set([...code.matchAll(/(?:req\.body|body)\.(\w+)/g)].map((m) => m[1] ?? "").filter(Boolean)),
      ...[...code.matchAll(/const\s*\{([^}]+)\}\s*=\s*(?:await\s+)?(?:req\.body|await\s+req(?:uest)?\.json\(\)|body)/g)].flatMap((m) => (m[1] ?? "").split(",").map((s) => s.trim().split(/[:=\s]/)[0] ?? "").filter(Boolean))];
    const doc = code.match(/^\s*\/\*\*([\s\S]*?)\*\//)?.[1] ?? code.match(/^\s*\/\/\s*(.+)/)?.[1] ?? "";
    out.push({ route, methods: methods.length ? methods : ["GET", "POST"], file: file.path, params, body: [...new Set(body)], description: doc.replace(/^\s*\*\s?/gm, "").trim().slice(0, 400) });
  }
  return out.sort((a, b) => a.route.localeCompare(b.route));
}

function toMarkdown(endpoints: Endpoint[], spaceName: string) {
  const lines = [`# API de ${spaceName}`, "", "Documentación generada por depof a partir de los endpoints del proyecto.", ""];
  for (const e of endpoints) {
    lines.push(`## ${e.methods.join(" · ")} \`${e.route}\``, "", `Archivo: \`${e.file}\``, "");
    if (e.description) lines.push(e.description, "");
    if (e.params.length) lines.push("**Parámetros de consulta:** " + e.params.map((p) => `\`${p}\``).join(", "), "");
    if (e.body.length) lines.push("**Cuerpo JSON:** " + e.body.map((p) => `\`${p}\``).join(", "), "");
    lines.push("```bash", `curl -X ${e.methods[0]} "https://TU-DOMINIO${e.route}"${e.body.length ? ` -H "Content-Type: application/json" -d '${JSON.stringify(Object.fromEntries(e.body.map((b) => [b, ""])))}'` : ""}`, "```", "");
  }
  return lines.join("\n");
}

function Tester({ endpoint, base }: { endpoint: Endpoint; base: string }) {
  const [method, setMethod] = useState(endpoint.methods[0] ?? "GET");
  const [path, setPath] = useState(endpoint.route);
  const [body, setBody] = useState(endpoint.body.length ? JSON.stringify(Object.fromEntries(endpoint.body.map((b) => [b, ""])), null, 2) : "");
  const [result, setResult] = useState("");
  const send = async () => {
    if (!/^https?:\/\//.test(base)) { setResult("Escribe primero la URL de tu web publicada con servidor (https://…)."); return; }
    setResult("Enviando…");
    const t0 = performance.now();
    try {
      const init: RequestInit = { method, headers: body && method !== "GET" ? { "Content-Type": "application/json" } : {} };
      if (body && method !== "GET" && method !== "HEAD") init.body = body;
      const r = await fetch(`${base.replace(/\/+$/, "")}${path}`, init);
      const text = await r.text();
      setResult(`${r.status} ${r.statusText} · ${Math.round(performance.now() - t0)} ms\n\n${text.slice(0, 4000)}`);
    } catch (e) { setResult(`No se pudo conectar: ${e instanceof Error ? e.message : ""}. Puede faltar CORS en el endpoint.`); }
  };
  return (
    <div className="mt-2 space-y-2 rounded border bg-background p-2">
      <div className="flex gap-1">
        <select value={method} onChange={(e) => setMethod(e.target.value)} className="rounded border bg-card px-1 text-xs">{["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => <option key={m}>{m}</option>)}</select>
        <input value={path} onChange={(e) => setPath(e.target.value)} className="min-w-0 flex-1 rounded border bg-card px-2 py-1 font-mono text-xs" />
        <Button size="sm" className="h-7" onClick={() => void send()}><Play />Probar</Button>
      </div>
      {method !== "GET" && <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Cuerpo JSON" className="min-h-16 w-full rounded border bg-card p-2 font-mono text-xs" />}
      {result && <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{result}</pre>}
    </div>
  );
}

export function ApiDocs({ ctx }: { ctx: ProContext }) {
  const endpoints = useMemo(() => scanEndpoints(ctx.files), [ctx.files]);
  const [base, setBase] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const save = async () => {
    try { await saveProjectFile(ctx.spaceId, ctx.files, "docs/api.md", toMarkdown(endpoints, ctx.spaceName), ctx.stageChanges); await ctx.reload(); setStatus("🟢 Guardado en docs/api.md"); }
    catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo guardar."); }
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">depof busca endpoints en <code>pages/api/</code>, <code>app/**/api/**/route.ts</code> y <code>api/</code>. Los endpoints funcionan cuando publicas con servidor (Next.js en Vercel o Netlify).</p>
      <div className="flex flex-wrap gap-2">
        <input value={base} onChange={(e) => setBase(e.target.value.trim())} placeholder="URL publicada con servidor: https://mi-web.vercel.app" className="min-w-0 flex-1 rounded border bg-background px-2 py-1.5 text-sm" />
        {ctx.canEdit && <Button size="sm" variant="outline" disabled={!endpoints.length} onClick={() => void save()}><Save />Guardar docs/api.md</Button>}
      </div>
      {status && <p className="text-sm">{status}</p>}
      {!endpoints.length && <p className="rounded border p-4 text-sm text-muted-foreground">No se encontraron endpoints. Crea uno con «Compila Next.js» o en <code>pages/api/hola.js</code>.</p>}
      {endpoints.map((e) => (
        <div key={e.file} className="rounded-lg border bg-card p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            {e.methods.map((m) => <span key={m} className={`rounded px-1.5 text-xs font-bold ${m === "GET" ? "bg-green-600/20 text-green-500" : m === "DELETE" ? "bg-red-600/20 text-red-400" : "bg-sky-600/20 text-sky-400"}`}>{m}</span>)}
            <code className="font-semibold">{e.route}</code>
            <span className="text-xs text-muted-foreground">{e.file}</span>
            <Button size="sm" variant="ghost" className="ml-auto h-7" onClick={() => setOpen(open === e.file ? null : e.file)}>{open === e.file ? "Cerrar" : "Probar"}</Button>
          </div>
          {e.description && <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{e.description}</p>}
          {e.params.length > 0 && <p className="mt-1 text-xs">Parámetros: {e.params.map((p) => <code key={p} className="mr-1 rounded bg-muted px-1">{p}</code>)}</p>}
          {e.body.length > 0 && <p className="mt-1 text-xs">Cuerpo: {e.body.map((p) => <code key={p} className="mr-1 rounded bg-muted px-1">{p}</code>)}</p>}
          {open === e.file && <Tester endpoint={e} base={base} />}
        </div>
      ))}
    </div>
  );
}
