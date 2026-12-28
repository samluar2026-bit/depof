import { useState } from "react";
import { Plus, Puzzle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logActivity, newId, saveProjectFile } from "@/lib/depofMeta";
import type { ProContext } from "./types";
import { useMeta } from "./useMeta";

type Extension = { id: string; name: string; description: string; tags: string };
type Installed = { id: string; name: string; target: string; tags: string; custom?: boolean; at: string; by: string };

export const CATALOG: Extension[] = [
  { id: "tailwind", name: "Tailwind CSS", description: "Clases de utilidad para diseñar rápido.", tags: `<script src="https://cdn.tailwindcss.com"></script>` },
  { id: "inter", name: "Fuente Inter", description: "Tipografía moderna de Google Fonts para toda la web.", tags: `<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style>` },
  { id: "animate", name: "Animate.css", description: "Animaciones listas: animate__animated animate__fadeIn.", tags: `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/animate.css@4/animate.min.css">` },
  { id: "fontawesome", name: "Iconos Font Awesome", description: "Miles de iconos: <i class=\"fa-solid fa-heart\"></i>.", tags: `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6/css/all.min.css">` },
  { id: "alpine", name: "Alpine.js", description: "Interactividad ligera con atributos x-data, x-on…", tags: `<script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3/dist/cdn.min.js"></script>` },
  { id: "chartjs", name: "Chart.js", description: "Gráficas de barras, líneas y pasteles.", tags: `<script src="https://cdn.jsdelivr.net/npm/chart.js@4"></script>` },
  { id: "confetti", name: "Confeti", description: "Efecto de celebración: confetti().", tags: `<script src="https://cdn.jsdelivr.net/npm/canvas-confetti@1/dist/confetti.browser.min.js"></script>` },
  { id: "darkmode", name: "Modo oscuro automático", description: "La web sigue el tema claro u oscuro del dispositivo.", tags: `<meta name="color-scheme" content="light dark"><style>@media (prefers-color-scheme: dark){html{background:#0b1020;color:#e5e7eb}}</style>` },
  { id: "smooth", name: "Desplazamiento suave", description: "Los enlaces a #secciones se desplazan con suavidad.", tags: `<style>html{scroll-behavior:smooth}</style>` },
];

const start = (id: string) => `<!-- depof-ext:${id} -->`;
const end = (id: string) => `<!-- /depof-ext:${id} -->`;

export function addExtension(html: string, id: string, tags: string) {
  const block = `${start(id)}\n${tags}\n${end(id)}`;
  const cleaned = removeExtension(html, id);
  if (/<\/head>/i.test(cleaned)) return cleaned.replace(/<\/head>/i, `${block}\n</head>`);
  if (/<html[^>]*>/i.test(cleaned)) return cleaned.replace(/<html[^>]*>/i, (m) => `${m}\n<head>\n${block}\n</head>`);
  return `${block}\n${cleaned}`;
}
export function removeExtension(html: string, id: string) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return html.replace(new RegExp(`<!-- depof-ext:${escaped} -->[\\s\\S]*?<!-- /depof-ext:${escaped} -->\\n?`, "g"), "");
}

export function Extensions({ ctx }: { ctx: ProContext }) {
  const { value, update } = useMeta<Installed[]>(ctx.spaceId, "extensiones", []);
  const installed = Array.isArray(value) ? value : [];
  const htmlFiles = ctx.files.filter((f) => !f.is_folder && /\.html?$/i.test(f.path));
  const [target, setTarget] = useState(htmlFiles.find((f) => f.path === "index.html")?.path ?? htmlFiles[0]?.path ?? "");
  const [status, setStatus] = useState("");
  const [customName, setCustomName] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const install = async (id: string, name: string, tags: string, custom = false) => {
    const file = ctx.files.find((f) => f.path === target);
    if (!file) { setStatus("Primero crea un archivo HTML (por ejemplo index.html)."); return; }
    try {
      await saveProjectFile(ctx.spaceId, ctx.files, target, addExtension(file.content, id, tags), ctx.stageChanges);
      await update((list) => [...(Array.isArray(list) ? list : []).filter((e) => !(e.id === id && e.target === target)), { id, name, target, tags, custom, at: new Date().toISOString(), by: ctx.userName }]);
      void logActivity(ctx.spaceId, ctx.userName, "instaló la extensión", target, name);
      await ctx.reload();
      setStatus(`🟢 ${name} instalada en ${target}.`);
    } catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo instalar."); }
  };
  const uninstall = async (ext: Installed) => {
    const file = ctx.files.find((f) => f.path === ext.target);
    try {
      if (file) await saveProjectFile(ctx.spaceId, ctx.files, ext.target, removeExtension(file.content, ext.id), ctx.stageChanges);
      await update((list) => (Array.isArray(list) ? list : []).filter((e) => !(e.id === ext.id && e.target === ext.target)));
      void logActivity(ctx.spaceId, ctx.userName, "desinstaló la extensión", ext.target, ext.name);
      await ctx.reload();
      setStatus(`${ext.name} desinstalada.`);
    } catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo desinstalar."); }
  };
  const installCustom = () => {
    const url = customUrl.trim();
    if (!/^https:\/\/[^\s"'<>]+$/.test(url)) { setStatus("La URL debe empezar por https:// y no tener espacios ni comillas."); return; }
    const isCss = /\.css(\?|$)/i.test(url);
    const tags = isCss ? `<link rel="stylesheet" href="${url}">` : `<script src="${url}"></script>`;
    void install(`custom-${newId().slice(0, 8)}`, customName.trim() || url.split("/").pop() || "Extensión", tags, true);
    setCustomName(""); setCustomUrl("");
  };
  const isInstalled = (id: string) => installed.some((e) => e.id === id && e.target === target);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Instalar en</span>
        <select value={target} onChange={(e) => setTarget(e.target.value)} className="rounded border bg-background px-2 py-1 font-mono">
          {htmlFiles.map((f) => <option key={f.path} value={f.path}>{f.path}</option>)}
        </select>
        {!ctx.canEdit && <span className="text-muted-foreground">Solo el dueño y los colaboradores pueden instalar extensiones.</span>}
      </div>
      {status && <p className="text-sm">{status}</p>}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {CATALOG.map((ext) => (
          <div key={ext.id} className="flex flex-col rounded-lg border bg-card p-3">
            <b className="flex items-center gap-2 text-sm"><Puzzle className="size-4 text-primary" />{ext.name}</b>
            <p className="mt-1 flex-1 text-xs text-muted-foreground">{ext.description}</p>
            {ctx.canEdit && (isInstalled(ext.id)
              ? <Button size="sm" variant="outline" className="mt-2" onClick={() => void uninstall(installed.find((e) => e.id === ext.id && e.target === target) as Installed)}><Trash2 />Desinstalar</Button>
              : <Button size="sm" className="mt-2" disabled={!target} onClick={() => void install(ext.id, ext.name, ext.tags)}><Plus />Instalar</Button>)}
          </div>
        ))}
      </div>
      {ctx.canEdit && (
        <div className="space-y-2 rounded-lg border bg-card p-3">
          <p className="text-sm font-semibold">Extensión propia (script o CSS por URL)</p>
          <div className="grid gap-2 sm:grid-cols-[180px_1fr_auto]">
            <input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Nombre" className="rounded border bg-background px-2 py-1.5 text-sm" />
            <input value={customUrl} onChange={(e) => setCustomUrl(e.target.value)} placeholder="https://cdn.ejemplo.com/libreria.js" className="rounded border bg-background px-2 py-1.5 text-sm" />
            <Button size="sm" disabled={!customUrl.trim() || !target} onClick={installCustom}>Instalar</Button>
          </div>
          <p className="text-xs text-muted-foreground">Instala solo código de sitios en los que confíes: se ejecutará en tu web.</p>
        </div>
      )}
      {installed.length > 0 && (
        <div className="space-y-1">
          <p className="text-sm font-semibold">Instaladas</p>
          {installed.map((ext) => (
            <div key={`${ext.id}${ext.target}`} className="flex items-center gap-2 rounded border bg-card px-3 py-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate">{ext.name} <span className="font-mono text-xs text-muted-foreground">en {ext.target}</span></span>
              {ctx.canEdit && <Button size="sm" variant="ghost" onClick={() => void uninstall(ext)} aria-label={`Desinstalar ${ext.name}`}><Trash2 /></Button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
