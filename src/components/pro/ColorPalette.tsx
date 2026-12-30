// Paleta del proyecto: todos los colores que usa la web, cuántas veces y dónde; cámbialos en todos los archivos a la vez.
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { isMetaPath } from "@/lib/depofMeta";
import type { ProContext } from "./types";

const COLOR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\b(?:rgba?|hsla?|oklch)\([^()]{3,60}\)/g;
const STYLE_FILES = /\.(css|scss|sass|less|html?|jsx?|tsx?|vue|svelte|astro|json|svg|md)$/i;

/** Convierte cualquier color a #rrggbb para el selector (usa el navegador). */
function toHex(color: string) {
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(color)) return "#" + color.slice(1).split("").map((c) => c + c).join("").toLowerCase();
  try {
    const c = document.createElement("canvas").getContext("2d");
    if (!c) return "#000000";
    c.fillStyle = "#000"; c.fillStyle = color;
    const v = String(c.fillStyle);
    return v.startsWith("#") ? v : "#000000";
  } catch { return "#000000"; }
}

export function ColorPalette({ ctx }: { ctx: ProContext }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [next, setNext] = useState("#35d6a0");
  const [copied, setCopied] = useState("");
  const [done, setDone] = useState("");
  const colors = useMemo(() => {
    const map = new Map<string, { count: number; files: Set<string> }>();
    for (const f of ctx.files) {
      if (f.is_folder || isMetaPath(f.path) || f.content.startsWith("data:") || !STYLE_FILES.test(f.path)) continue;
      for (const m of f.content.matchAll(COLOR)) {
        const key = m[0].replace(/\s+/g, " ");
        const entry = map.get(key) ?? { count: 0, files: new Set<string>() };
        entry.count++; entry.files.add(f.path); map.set(key, entry);
      }
    }
    return [...map.entries()].map(([color, v]) => ({ color, count: v.count, files: [...v.files] })).sort((a, b) => b.count - a.count).slice(0, 120);
  }, [ctx.files]);
  const sel = colors.find((c) => c.color === selected);
  const copy = async (color: string) => { try { await navigator.clipboard.writeText(color); setCopied(color); setTimeout(() => setCopied(""), 1200); } catch { /* sin portapapeles */ } };
  const apply = () => {
    if (!sel) return;
    if (!window.confirm(`¿Cambiar ${sel.color} por ${next} en ${sel.files.length} archivo(s)? Queda como cambio pendiente.`)) return;
    const escaped = sel.color.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s*");
    const re = new RegExp(escaped + (sel.color.startsWith("#") ? "(?![0-9a-fA-F])" : ""), "g");
    ctx.stageChanges(ctx.files.filter((f) => sel.files.includes(f.path)).map((f) => ({ action: "update" as const, path: f.path, content: f.content.replace(re, next) })));
    setDone(`✅ ${sel.color} → ${next} en ${sel.files.length} archivo(s), en Cambios pendientes.`);
    setSelected(null);
  };
  if (!colors.length) return <p className="py-10 text-center text-sm text-muted-foreground">🎨 Todavía no hay colores en el CSS ni en el HTML de este espacio.</p>;
  return (
    <div className="mx-auto max-w-4xl space-y-3">
      <p className="text-sm text-muted-foreground">{colors.length} colores encontrados. Toca uno para ver dónde está o cambiarlo en todo el proyecto.</p>
      {done && <p className="depof-card-in text-sm text-emerald-600 dark:text-emerald-400">{done}</p>}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
        {colors.map((c, i) => (
          <button key={c.color} type="button" onClick={() => { setSelected(c.color === selected ? null : c.color); setNext(toHex(c.color)); setDone(""); }}
            className={`depof-card-in group overflow-hidden rounded-xl border bg-card text-left transition hover:-translate-y-0.5 hover:shadow-lg ${selected === c.color ? "ring-2 ring-primary" : ""}`} style={{ animationDelay: `${Math.min(i, 24) * 25}ms` }}>
            <span className="block h-14 transition-transform duration-300 group-hover:scale-110" style={{ background: c.color, backgroundImage: `linear-gradient(${c.color}, ${c.color}), repeating-conic-gradient(#ccc 0 25%, #fff 0 50%)`, backgroundSize: "auto, 12px 12px" }} />
            <span className="block truncate px-2 pt-1 font-mono text-[11px]">{c.color}</span>
            <span className="block px-2 pb-1 text-[10px] text-muted-foreground">{c.count} usos</span>
          </button>
        ))}
      </div>
      {sel && (
        <div className="depof-card-in grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <b className="font-mono text-sm">{sel.color}</b> <span className="text-xs text-muted-foreground">en {sel.files.length} archivo(s)</span>
            <div className="mt-1 flex flex-wrap gap-1">{sel.files.map((p) => <span key={p} className="rounded-full border bg-muted/50 px-2 py-0.5 font-mono text-[11px]">{p}</span>)}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => void copy(sel.color)}>{copied === sel.color ? "¡Copiado!" : "Copiar"}</Button>
            {ctx.canEdit && <>
              <input type="color" value={next} onChange={(e) => setNext(e.target.value)} className="h-8 w-10 cursor-pointer rounded border bg-transparent" aria-label="Nuevo color" />
              <Button size="sm" onClick={apply}>Cambiar en todo</Button>
            </>}
          </div>
        </div>
      )}
    </div>
  );
}
