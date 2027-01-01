// Laboratorio responsive: la misma página en móvil, tablet y computadora a la vez, y CSS por tamaño de pantalla.
import { useEffect, useMemo, useState } from "react";
import { Laptop, Monitor, RotateCw, Save, Smartphone, Tablet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildPreview } from "@/lib/preview";
import { isMetaPath } from "@/lib/depofMeta";
import type { ProContext } from "./types";

const DEVICES = [
  { id: "se", name: "iPhone SE", w: 375, h: 667, icon: Smartphone },
  { id: "ip15", name: "iPhone 15", w: 393, h: 852, icon: Smartphone },
  { id: "pixel", name: "Pixel 8", w: 412, h: 915, icon: Smartphone },
  { id: "ipad", name: "iPad", w: 820, h: 1180, icon: Tablet },
  { id: "laptop", name: "Laptop", w: 1280, h: 800, icon: Laptop },
  { id: "desktop", name: "Escritorio", w: 1440, h: 900, icon: Monitor },
] as const;
const CSS_FILE = "depof-responsive.css";
const SECTIONS = [
  { id: "movil", label: "Móvil (hasta 640 px)", media: "(max-width: 640px)" },
  { id: "tablet", label: "Tablet (641–1024 px)", media: "(min-width: 641px) and (max-width: 1024px)" },
  { id: "pc", label: "Computadora (desde 1025 px)", media: "(min-width: 1025px)" },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

function parseCss(text: string): Record<SectionId, string> {
  const out = { movil: "", tablet: "", pc: "" } as Record<SectionId, string>;
  for (const s of SECTIONS) {
    const m = text.match(new RegExp(`/\\* @${s.id} \\*/\\s*@media[^{]+\\{([\\s\\S]*?)\\n\\}\\s*/\\* @fin-${s.id} \\*/`));
    if (m) out[s.id] = m[1]!.replace(/^\n|\n$/g, "").replace(/^  /gm, "");
  }
  return out;
}
const buildCss = (v: Record<SectionId, string>) => "/* Hecho con el Laboratorio responsive de Depof */\n" + SECTIONS.filter((s) => v[s.id].trim()).map((s) => `/* @${s.id} */\n@media ${s.media} {\n${v[s.id].split("\n").map((l) => "  " + l).join("\n")}\n}\n/* @fin-${s.id} */`).join("\n\n") + "\n";

export function ResponsiveLab({ ctx }: { ctx: ProContext }) {
  const pages = useMemo(() => ctx.files.filter((f) => !f.is_folder && /\.html?$/i.test(f.path) && !isMetaPath(f.path)), [ctx.files]);
  const [path, setPath] = useState(() => pages.find((p) => p.path === "index.html")?.path ?? pages[0]?.path ?? "");
  const [active, setActive] = useState<string[]>(["ip15", "ipad", "laptop"]);
  const [custom, setCustom] = useState(0);
  const [landscape, setLandscape] = useState(false);
  const [scale, setScale] = useState(0.4);
  const existing = ctx.files.find((f) => f.path === CSS_FILE)?.content ?? "";
  const [css, setCss] = useState(() => parseCss(existing));
  const [tab, setTab] = useState<SectionId>("movil");
  const [msg, setMsg] = useState("");
  useEffect(() => { setCss(parseCss(existing)); }, [existing]);

  const page = pages.find((p) => p.path === path);
  const html = useMemo(() => {
    if (!page) return "";
    const base = ctx.previewAt ? ctx.previewAt(page.path) : buildPreview(ctx.files.filter((f) => !f.is_folder).map((f) => ({ path: f.path, content: f.content })), { path: page.path, content: page.content }, { spaceId: ctx.spaceId });
    const style = `<style data-depof-lab>${buildCss(css)}</style>`;
    return /<\/head>/i.test(base) ? base.replace(/<\/head>/i, `${style}</head>`) : style + base;
  }, [page, ctx.files, ctx.previewAt, ctx.spaceId, css]);

  const frames = [...DEVICES.filter((d) => active.includes(d.id)), ...(custom ? [{ id: "custom", name: `Personalizado`, w: custom, h: 800, icon: Monitor }] : [])];
  const save = () => {
    const ops: Parameters<ProContext["stageChanges"]>[0] = [{ action: existing ? "update" : "create", path: CSS_FILE, content: buildCss(css) }];
    for (const p of pages) {
      if (p.content.includes(CSS_FILE)) continue;
      const href = "../".repeat(p.path.split("/").length - 1) + CSS_FILE;
      const tag = `<link rel="stylesheet" href="${href}">`;
      ops.push({ action: "update", path: p.path, content: /<\/head>/i.test(p.content) ? p.content.replace(/<\/head>/i, `  ${tag}\n</head>`) : tag + "\n" + p.content });
    }
    ctx.stageChanges(ops);
    setMsg(`✓ ${CSS_FILE} listo${ops.length > 1 ? ` y enlazado en ${ops.length - 1} página(s)` : ""}. Pulsa «Publish Changes».`);
  };

  if (!pages.length) return <p className="text-sm text-muted-foreground">Crea una página HTML para probarla en distintos tamaños.</p>;
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <select value={path} onChange={(e) => setPath(e.target.value)} className="rounded border bg-background px-2 py-1" aria-label="Página">{pages.map((p) => <option key={p.path}>{p.path}</option>)}</select>
        {DEVICES.map((d) => { const Icon = d.icon; const on = active.includes(d.id); return (
          <button key={d.id} type="button" onClick={() => setActive((a) => on ? a.filter((x) => x !== d.id) : [...a, d.id])} className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs transition ${on ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground"}`} aria-pressed={on}><Icon className="size-3.5" />{d.name}</button>
        ); })}
        <label className="inline-flex items-center gap-1 text-xs">Ancho libre<input type="number" min={0} max={2560} value={custom || ""} placeholder="px" onChange={(e) => setCustom(Math.min(2560, Math.max(0, Number(e.target.value) || 0)))} className="w-20 rounded border bg-background px-1 py-0.5" /></label>
        <Button size="sm" variant="outline" onClick={() => setLandscape((v) => !v)}><RotateCw />{landscape ? "Horizontal" : "Vertical"}</Button>
        <label className="inline-flex items-center gap-1 text-xs">Zoom<input type="range" min={0.2} max={1} step={0.05} value={scale} onChange={(e) => setScale(Number(e.target.value))} /></label>
      </div>
      <div className="flex gap-4 overflow-x-auto rounded-lg border bg-muted/30 p-3">
        {frames.map((d) => { const w = landscape && d.id !== "laptop" && d.id !== "desktop" ? d.h : d.w; const h = landscape && d.id !== "laptop" && d.id !== "desktop" ? d.w : d.h; return (
          <figure key={d.id} className="shrink-0 space-y-1">
            <figcaption className="text-xs text-muted-foreground">{d.name} · {w}×{h}</figcaption>
            <div style={{ width: w * scale, height: h * scale }} className="overflow-hidden rounded-md border bg-white shadow-sm">
              <iframe title={d.name} sandbox="allow-scripts allow-forms" srcDoc={html} style={{ width: w, height: h, transform: `scale(${scale})`, transformOrigin: "0 0", border: 0 }} />
            </div>
          </figure>
        ); })}
        {!frames.length && <p className="text-muted-foreground">Elige al menos un dispositivo.</p>}
      </div>
      <div className="rounded-lg border p-3">
        <div className="mb-2 flex flex-wrap items-center gap-1">
          <b className="mr-2">Ajustar el diseño</b>
          {SECTIONS.map((s) => <button key={s.id} type="button" onClick={() => setTab(s.id)} className={`rounded-md px-2 py-1 text-xs ${tab === s.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{s.label}</button>)}
          <Button size="sm" className="ml-auto" disabled={!ctx.canEdit} onClick={save}><Save />Guardar en {CSS_FILE}</Button>
        </div>
        <textarea value={css[tab]} onChange={(e) => setCss({ ...css, [tab]: e.target.value })} spellCheck={false} rows={6} placeholder={".menu { flex-direction: column; }\nh1 { font-size: 2rem; }"} className="w-full rounded border bg-background p-2 font-mono text-xs" aria-label={`CSS para ${tab}`} />
        <p className="mt-1 text-xs text-muted-foreground">Se ve al instante en los dispositivos de arriba. Al guardar se crea {CSS_FILE} y se enlaza en tus páginas.</p>
        {msg && <p className="mt-2 rounded border border-green-600/40 bg-green-600/10 p-2">{msg}</p>}
      </div>
    </div>
  );
}
