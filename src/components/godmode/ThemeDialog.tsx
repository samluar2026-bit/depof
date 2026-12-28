import { useMemo, useState } from "react";
import { Paintbrush, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GodShell, type GodFile } from "./Shell";


export const THEME_PATH = "depof-theme.css";
type Theme = { primary: string; bg: string; text: string; surface: string; font: string; radius: number; strong: boolean };
const DEFAULT: Theme = { primary: "#6d5efc", bg: "#ffffff", text: "#111827", surface: "#f4f4f7", font: "Inter", radius: 12, strong: false };
const PRESETS: { name: string; t: Partial<Theme> }[] = [
  { name: "Depof", t: { primary: "#6d5efc", bg: "#ffffff", text: "#111827", surface: "#f4f4f7" } },
  { name: "Noche", t: { primary: "#8b5cf6", bg: "#0b0b12", text: "#f5f5f7", surface: "#17172a" } },
  { name: "Océano", t: { primary: "#0ea5e9", bg: "#f0f9ff", text: "#0c2a3f", surface: "#e0f2fe" } },
  { name: "Bosque", t: { primary: "#16a34a", bg: "#f7fdf8", text: "#13261a", surface: "#e7f6ea" } },
  { name: "Fuego", t: { primary: "#f97316", bg: "#fffaf5", text: "#2b1608", surface: "#ffedd5" } },
  { name: "Lujo", t: { primary: "#c9a227", bg: "#0e0d0b", text: "#f6f1e3", surface: "#1c1a15" } },
];
const FONTS = ["Inter", "Poppins", "Montserrat", "Roboto", "Playfair Display", "Space Grotesk", "Nunito", "Sistema"];

function css(t: Theme) {
  const family = t.font === "Sistema" ? "system-ui, -apple-system, 'Segoe UI', sans-serif" : `'${t.font}', system-ui, sans-serif`;
  const imp = t.font === "Sistema" ? "" : `@import url('https://fonts.googleapis.com/css2?family=${t.font.replace(/ /g, "+")}:wght@400;500;600;700;800&display=swap');\n`;
  const bang = t.strong ? " !important" : "";
  return `/* Depof Temas globales — cambia aquí y se actualiza toda la web. ${JSON.stringify(t)} */
${imp}:root {
  --depof-primary: ${t.primary};
  --depof-bg: ${t.bg};
  --depof-text: ${t.text};
  --depof-surface: ${t.surface};
  --depof-radius: ${t.radius}px;
  --depof-font: ${family};
}
html { background: var(--depof-bg)${bang}; }
body { font-family: var(--depof-font)${bang}; background: var(--depof-bg)${bang}; color: var(--depof-text)${bang}; }
a { color: var(--depof-primary)${bang}; }
button, .btn, input[type="submit"], input[type="button"] { border-radius: var(--depof-radius)${bang}; font-family: inherit; }
${t.strong ? `button, .btn, input[type="submit"] { background: var(--depof-primary) !important; color: #fff !important; border-color: transparent !important; }
input, textarea, select, .card { border-radius: var(--depof-radius) !important; background: var(--depof-surface) !important; color: var(--depof-text) !important; }
` : ""}::selection { background: color-mix(in srgb, var(--depof-primary) 30%, transparent); }
`;
}

export function ThemeDialog({ spaceId, files, onClose, onDone, onStageChanges }: { spaceId: string; files: GodFile[]; onClose: () => void; onDone: () => void; onStageChanges: (ops: ({ action: "create" | "update"; path: string; content: string } | { action: "delete"; path: string })[]) => void }) {
  const existing = files.find((f) => f.path === THEME_PATH);
  const saved = useMemo<Theme>(() => { try { return { ...DEFAULT, ...JSON.parse(/\/\* Depof Temas globales[^{]*(\{.*?\}) \*\//.exec(existing?.content ?? "")?.[1] ?? "{}") }; } catch { return DEFAULT; } }, [existing]);
  const [t, setT] = useState<Theme>(saved);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const set = (patch: Partial<Theme>) => setT((c) => ({ ...c, ...patch }));
  const save = async () => { setBusy(true); setMsg(""); try { onStageChanges([{ action: files.some((f) => f.path === THEME_PATH) ? "update" : "create", path: THEME_PATH, content: css(t) }]); setMsg("Tema preparado. Pulsa «Publish Changes» para enviarlo a revisión."); } catch (e) { setMsg(e instanceof Error ? e.message : "Error"); } finally { setBusy(false); } };
  const remove = async () => { setBusy(true); try { onStageChanges([{ action: "delete", path: THEME_PATH }]); setMsg("Tema preparado para quitarse. Pulsa «Publish Changes» para enviarlo a revisión."); } catch (e) { setMsg(e instanceof Error ? e.message : "Error"); } finally { setBusy(false); } };
  const color = (key: keyof Theme, label: string) => (
    <label className="flex items-center gap-2 text-sm"><input type="color" value={t[key] as string} onChange={(e) => set({ [key]: e.target.value })} className="size-8 cursor-pointer rounded border" /><span>{label}</span></label>
  );
  return (
    <GodShell title="Temas globales" icon={<Paintbrush className="size-5 text-pink-500" />} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {PRESETS.map((p) => <button key={p.name} type="button" onClick={() => set(p.t)} className="rounded-md border p-2 text-xs font-medium hover:border-primary" style={{ background: p.t.bg, color: p.t.text }}><span className="mb-1 block h-2 rounded-full" style={{ background: p.t.primary }} />{p.name}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-3">{color("primary", "Principal")}{color("bg", "Fondo")}{color("text", "Texto")}{color("surface", "Tarjetas")}</div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="space-y-1"><span className="font-medium">Fuente</span><select value={t.font} onChange={(e) => set({ font: e.target.value })} className="w-full rounded-md border bg-background px-2 py-1.5">{FONTS.map((f) => <option key={f}>{f}</option>)}</select></label>
          <label className="space-y-1"><span className="font-medium">Bordes {t.radius}px</span><input type="range" min={0} max={28} value={t.radius} onChange={(e) => set({ radius: Number(e.target.value) })} className="w-full" /></label>
        </div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={t.strong} onChange={(e) => set({ strong: e.target.checked })} className="mt-1" /><span><b>Modo fuerte</b><br /><span className="text-xs text-muted-foreground">Fuerza el tema en botones, campos y tarjetas aunque tu CSS tenga otros colores.</span></span></label>
        <div className="rounded-lg border p-4" style={{ background: t.bg, color: t.text, fontFamily: t.font === "Sistema" ? "system-ui" : t.font }}>
          <p className="text-lg font-bold">Así se verá tu web ✨</p>
          <p className="text-sm opacity-80">Texto de ejemplo con un <span style={{ color: t.primary }}>enlace</span>.</p>
          <div className="mt-3 flex gap-2"><span className="px-4 py-2 text-sm font-semibold text-white" style={{ background: t.primary, borderRadius: t.radius }}>Botón</span><span className="px-4 py-2 text-sm" style={{ background: t.surface, borderRadius: t.radius }}>Tarjeta</span></div>
        </div>
        <p className="text-xs text-muted-foreground">Se guarda como <code>{THEME_PATH}</code>. Usa <code>var(--depof-primary)</code> y las demás variables en tu propio CSS.</p>
        {msg && <p className="text-sm">{msg}</p>}
        <div className="flex gap-2"><Button className="flex-1" onClick={() => void save()} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Aplicar tema</Button>{existing && <Button variant="outline" onClick={() => void remove()} disabled={busy}><Trash2 className="size-4" /></Button>}</div>
      </div>
    </GodShell>
  );
}
