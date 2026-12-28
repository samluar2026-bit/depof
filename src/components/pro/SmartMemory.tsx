// Memoria inteligente del espacio: lo que depof aprende solo de los archivos
// y lo que el equipo decide recordar. Se guarda en .depof/memoria.json del propio espacio.
import { useMemo, useState } from "react";
import { Brain, Copy, Pin, PinOff, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { extensionOf, formatDate, isMetaPath, logActivity, newId, type ActivityEntry, type ProFile } from "@/lib/depofMeta";
import type { ProContext } from "./types";
import { useMeta } from "./useMeta";

type Kind = "nota" | "decision" | "pendiente" | "idea";
type Memory = { id: string; text: string; kind: Kind; pinned: boolean; author: string; createdAt: string; auto?: boolean };
const KINDS: { id: Kind; label: string; dot: string }[] = [
  { id: "nota", label: "Nota", dot: "🔵" },
  { id: "decision", label: "Decisión", dot: "🟢" },
  { id: "pendiente", label: "Pendiente", dot: "🟠" },
  { id: "idea", label: "Idea", dot: "🟣" },
];
const kindOf = (id: Kind) => KINDS.find((k) => k.id === id) ?? KINDS[0]!;

const bytes = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// Lee los archivos y saca hechos útiles del proyecto sin gastar IA.
function learn(files: ProFile[]): string[] {
  const real = files.filter((f) => !f.is_folder && !isMetaPath(f.path));
  if (!real.length) return ["El espacio todavía no tiene archivos."];
  const facts: string[] = [];
  const size = real.reduce((total, f) => total + f.content.length, 0);
  facts.push(`Tiene ${real.length} archivo(s) y ocupa unos ${bytes(size)}.`);

  const counts = new Map<string, number>();
  for (const f of real) { const ext = extensionOf(f.path) || "sin extensión"; counts.set(ext, (counts.get(ext) ?? 0) + 1); }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([ext, n]) => `${ext} (${n})`);
  facts.push(`Tipos de archivo principales: ${top.join(", ")}.`);

  const pages = real.filter((f) => /\.html?$/i.test(f.path)).map((f) => f.path);
  const entry = pages.find((p) => /^index\.html?$/i.test(p)) ?? pages[0];
  if (entry) facts.push(`La página de inicio es ${entry}${pages.length > 1 ? ` y hay ${pages.length} páginas: ${pages.slice(0, 6).join(", ")}${pages.length > 6 ? "…" : ""}` : ""}.`);
  else facts.push("No hay página HTML de inicio (index.html).");

  const text = real.filter((f) => !f.content.startsWith("data:")).map((f) => f.content).join("\n");
  const tech: [RegExp, string][] = [
    [/\breact(-dom)?\b|from ["']react["']/i, "React"], [/\bvue(\.js)?\b|createApp\(/i, "Vue"], [/tailwind/i, "Tailwind"],
    [/bootstrap/i, "Bootstrap"], [/jquery/i, "jQuery"], [/three(\.module)?\.js|from ["']three["']/i, "Three.js"],
    [/supabase/i, "Supabase"], [/depof\.(db|auth)|depof-app/i, "Depof App Kit"], [/localStorage/, "localStorage"],
    [/fetch\(/, "llamadas fetch a APIs"], [/<canvas/i, "canvas"], [/stripe/i, "Stripe"],
  ];
  const found = tech.filter(([re]) => re.test(text)).map(([, name]) => name);
  if (found.length) facts.push(`Usa: ${found.join(", ")}.`);

  const title = real.find((f) => f.path === entry)?.content.match(/<title[^>]*>([^<]{1,90})<\/title>/i)?.[1]?.trim();
  if (title) facts.push(`El título de la web es «${title}».`);

  const css = real.filter((f) => /\.(css|scss|html?)$/i.test(f.path)).map((f) => f.content).join("\n");
  const colors = new Map<string, number>();
  for (const m of css.matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi)) { const c = m[0].toLowerCase(); colors.set(c, (colors.get(c) ?? 0) + 1); }
  const palette = [...colors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c]) => c);
  if (palette.length) facts.push(`Colores más usados: ${palette.join(", ")}.`);
  const font = css.match(/font-family\s*:\s*([^;}{]+)/i)?.[1]?.split(",")[0]?.replace(/["']/g, "").trim();
  if (font) facts.push(`Fuente principal: ${font}.`);

  let todos = 0;
  for (const f of real) for (const line of f.content.split("\n")) if (/\b(TODO|FIXME|PENDIENTE)\b/.test(line)) todos++;
  if (todos) facts.push(`Hay ${todos} comentario(s) TODO/FIXME pendientes en el código.`);
  return facts;
}

export function SmartMemory({ ctx }: { ctx: ProContext }) {
  const { value, loading, error, update } = useMeta<Memory[]>(ctx.spaceId, "memoria", []);
  const activity = useMeta<ActivityEntry[]>(ctx.spaceId, "actividad", []);
  const memories = Array.isArray(value) ? value : [];
  const facts = useMemo(() => learn(ctx.files), [ctx.files]);
  const [text, setText] = useState("");
  const [kind, setKind] = useState<Kind>("nota");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const remembered = new Set(memories.map((m) => m.text));
  const add = async (value: string, k: Kind, auto = false) => {
    const clean = value.trim().slice(0, 1000);
    if (!clean || !ctx.canEdit) return;
    const memory: Memory = { id: newId(), text: clean, kind: k, pinned: false, author: ctx.userName, createdAt: new Date().toISOString(), ...(auto ? { auto: true } : {}) };
    await update((list) => [...(Array.isArray(list) ? list : []), memory].slice(-500));
    void logActivity(ctx.spaceId, ctx.userName, "guardó un recuerdo", undefined, clean.slice(0, 80));
  };
  const patch = (id: string, change: Partial<Memory>) => update((list) => (Array.isArray(list) ? list : []).map((m) => (m.id === id ? { ...m, ...change } : m)));
  const remove = (m: Memory) => { if (confirm("¿Olvidar este recuerdo?")) void update((list) => (Array.isArray(list) ? list : []).filter((x) => x.id !== m.id)); };

  const q = query.trim().toLowerCase();
  const visible = memories
    .filter((m) => !q || m.text.toLowerCase().includes(q) || m.author.toLowerCase().includes(q))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  const recent = (Array.isArray(activity.value) ? activity.value : []).slice(-6).reverse();

  const copyAll = async () => {
    const lines = [`# Memoria de ${ctx.spaceName}`, "", "## Lo que depof sabe", ...facts.map((f) => `- ${f}`), "", "## Recuerdos del equipo", ...visible.map((m) => `- [${kindOf(m.kind).label}] ${m.text}`)];
    try { await navigator.clipboard.writeText(lines.join("\n")); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* sin portapapeles */ }
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Brain className="size-5 text-primary" />
        <p className="min-w-0 flex-1 text-muted-foreground">La memoria de <b className="text-foreground">{ctx.spaceName}</b> la comparten el dueño y los colaboradores aprobados.</p>
        <Button size="sm" variant="outline" onClick={() => void copyAll()}><Copy />{copied ? "Copiado" : "Copiar memoria"}</Button>
      </div>

      <section className="rounded-lg border bg-card p-3">
        <p className="mb-2 flex items-center gap-1.5 font-semibold"><Sparkles className="size-4 text-primary" />Lo que depof aprendió solo</p>
        <ul className="space-y-1.5">
          {facts.map((fact) => (
            <li key={fact} className="flex items-start gap-2">
              <span className="min-w-0 flex-1">{fact}</span>
              {ctx.canEdit && (remembered.has(fact)
                ? <span className="shrink-0 text-xs text-muted-foreground">Guardado</span>
                : <button type="button" className="shrink-0 text-xs text-primary hover:underline" onClick={() => void add(fact, "nota", true)}>Recordar</button>)}
            </li>
          ))}
        </ul>
      </section>

      {ctx.canEdit ? (
        <div className="grid gap-2 rounded-lg border bg-card p-3 sm:grid-cols-[1fr_auto_auto]">
          <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && text.trim()) { void add(text, kind); setText(""); } }} placeholder="¿Qué debe recordar este espacio? Ej: los botones siempre en verde" className="rounded border bg-background px-2 py-1.5" />
          <select value={kind} onChange={(e) => setKind(e.target.value as Kind)} className="rounded border bg-background px-2 py-1.5" aria-label="Tipo de recuerdo">
            {KINDS.map((k) => <option key={k.id} value={k.id}>{k.dot} {k.label}</option>)}
          </select>
          <Button size="sm" disabled={!text.trim()} onClick={() => { void add(text, kind); setText(""); }}><Plus />Recordar</Button>
        </div>
      ) : <p className="text-muted-foreground">Solo el dueño y los colaboradores aprobados pueden guardar recuerdos.</p>}

      <div className="flex items-center gap-2">
        <Search className="size-4 text-muted-foreground" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar en la memoria" className="min-w-0 flex-1 rounded border bg-background px-2 py-1.5" />
        {loading && <span className="text-muted-foreground">Cargando…</span>}
        {error && <span className="text-destructive">{error}</span>}
      </div>

      <div className="space-y-2">
        {!loading && visible.length === 0 && <p className="text-muted-foreground">{q ? "Nada coincide con tu búsqueda." : "Todavía no hay recuerdos guardados."}</p>}
        {visible.map((m) => (
          <div key={m.id} className={`flex items-start gap-2 rounded-lg border p-2.5 ${m.pinned ? "border-primary/50 bg-primary/5" : "bg-card"}`}>
            <span aria-hidden="true">{kindOf(m.kind).dot}</span>
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-wrap break-words">{m.text}</p>
              <p className="mt-1 text-xs text-muted-foreground">{kindOf(m.kind).label}{m.auto ? " · aprendido" : ""} · {m.author} · {formatDate(m.createdAt)}</p>
            </div>
            {ctx.canEdit && <>
              <Button size="icon" variant="ghost" className="size-7" onClick={() => void patch(m.id, { pinned: !m.pinned })} title={m.pinned ? "Desfijar" : "Fijar arriba"} aria-label={m.pinned ? "Desfijar" : "Fijar"}>{m.pinned ? <PinOff /> : <Pin />}</Button>
              {(m.author === ctx.userName || ctx.isOwner) && <Button size="icon" variant="ghost" className="size-7" onClick={() => remove(m)} title="Olvidar" aria-label="Olvidar"><Trash2 /></Button>}
            </>}
          </div>
        ))}
      </div>

      {recent.length > 0 && (
        <section className="rounded-lg border bg-muted/40 p-3">
          <p className="mb-2 font-semibold">Últimos cambios que recuerda</p>
          <ul className="space-y-1 text-muted-foreground">
            {recent.map((a) => <li key={a.id}><b className="text-foreground">{a.user}</b> {a.action}{a.path ? ` ${a.path}` : ""}{a.detail ? ` — ${a.detail}` : ""} · {formatDate(a.at)}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
