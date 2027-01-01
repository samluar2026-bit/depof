import { useMemo, useRef, useState } from "react";
import { Check, ChevronDown, GitMerge, Loader2, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { branchPath, branchSpeed, cleanBranchName, createBranch, type Branch } from "@/lib/depofBranches";
import { BranchIcon } from "./BranchIcon";

const SPEED_LABEL = { rapido: "Rápido", natural: "Natural", lento: "Lento" } as const;
const ago = (iso: string) => {
  const m = Math.max(0, (Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 1) return "ahora";
  if (m < 60) return `hace ${Math.floor(m)} min`;
  const h = m / 60; if (h < 24) return `hace ${Math.floor(h)} h`;
  const d = Math.floor(h / 24); return `hace ${d} ${d === 1 ? "día" : "días"}`;
};

// Botón «main ▾». Al tocarlo se abre el selector de ramas (con la animación del diálogo de Plantillas):
// una barra tipo navegador para buscar o crear una rama, y la lista de main + ramas del equipo.
export function BranchSelector({ spaceId, userName, ownerName, isOwner, canEdit, branches, activeId, pendingChanges, onSwitch, onBringToMain, compact = false }: {
  spaceId: string; userName: string; ownerName: string; isOwner: boolean; canEdit: boolean; branches: Branch[]; activeId: string | null;
  pendingChanges: number; onSwitch: (id: string | null) => void; onBringToMain: (branch: Branch) => void; compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const active = branches.find((b) => b.id === activeId) ?? null;
  const q = query.trim().toLowerCase();
  const list = useMemo(() => branches.filter((b) => !q || b.name.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)), [branches, q]);
  const mine = list.filter((b) => b.author === userName);
  const team = list.filter((b) => b.author !== userName);
  const clean = cleanBranchName(query);
  const canCreate = canEdit && !!clean && clean.toLowerCase() !== "main" && !branches.some((b) => b.name.toLowerCase() === clean.toLowerCase());

  const pick = (id: string | null) => {
    if (id === activeId) { setOpen(false); return; }
    if (pendingChanges > 0 && !window.confirm(`Tienes ${pendingChanges} cambio(s) sin publicar. Si cambias de rama se descartan. ¿Continuar?`)) return;
    onSwitch(id); setOpen(false); setQuery("");
  };
  const create = async () => {
    if (!canCreate) return;
    setBusy(true); setError("");
    try { const b = await createBranch(spaceId, clean, userName, branches); onSwitch(b.id); setOpen(false); setQuery(""); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo crear la rama."); }
    finally { setBusy(false); }
  };
  const remove = async (b: Branch) => {
    if (!window.confirm(`¿Borrar la rama «${b.name}»? Sus cambios se pierden (main no cambia).`)) return;
    setBusy(true); setError("");
    const { error: err } = await supabase.from("files").delete().eq("space_id", spaceId).eq("path", branchPath(b.id));
    setBusy(false);
    if (err) { setError(err.message); return; }
    if (b.id === activeId) onSwitch(null);
  };

  const Row = ({ b, i }: { b: Branch | null; i: number }) => {
    const speed = b ? branchSpeed(b.updatedAt) : "natural";
    const selected = (b?.id ?? null) === activeId;
    const canDelete = b && canEdit && (isOwner || b.author === userName);
    return (
      <li className="depof-branch-row group flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted/60" style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}>
        <button type="button" onClick={() => pick(b?.id ?? null)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
          <span className={`grid size-8 shrink-0 place-items-center rounded-md border ${b ? "text-violet-500" : "text-emerald-600"}`}><BranchIcon main={!b} speed={speed} className="size-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 truncate font-mono text-sm font-medium">{b ? b.name : "main"}{!b && <span className="rounded-full border px-1.5 text-[10px] font-sans font-normal text-muted-foreground">principal</span>}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {b ? <>de {b.author} · {b.ops.length} {b.ops.length === 1 ? "cambio" : "cambios"} · {ago(b.updatedAt)} · <span className={speed === "rapido" ? "text-emerald-600" : speed === "lento" ? "text-muted-foreground" : "text-sky-600"}>{SPEED_LABEL[speed]}</span></> : <>Lo que publica {ownerName}</>}
            </span>
          </span>
          {selected && <Check className="size-4 shrink-0 text-primary" aria-label="Rama actual" />}
        </button>
        {b && isOwner && b.ops.length > 0 && <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" title={`Traer «${b.name}» a main`} aria-label={`Traer ${b.name} a main`} onClick={() => { setOpen(false); onBringToMain(b); }}><GitMerge className="size-4" /></Button>}
        {canDelete && <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground hover:text-destructive" title="Borrar rama" aria-label={`Borrar rama ${b.name}`} disabled={busy} onClick={() => void remove(b)}><Trash2 className="size-4" /></Button>}
      </li>
    );
  };

  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setError(""); window.setTimeout(() => inputRef.current?.focus(), 60); }}
        className={`group inline-flex shrink-0 items-center gap-1.5 rounded-md border bg-background font-medium transition hover:border-primary/60 hover:bg-muted/60 ${compact ? "px-2 py-1 text-xs" : "px-2 py-1 text-xs"} ${active ? "border-violet-500/50 text-violet-600 dark:text-violet-300" : ""}`}
        title="Cambiar de rama o crear una" aria-label={`Rama: ${active ? active.name : "main"}. Cambiar de rama`}>
        <BranchIcon main={!active} speed={active ? branchSpeed(active.updatedAt) : "natural"} className="size-3.5" />
        <span className="max-w-[10rem] truncate font-mono">{active ? active.name : "main"}</span>
        <ChevronDown className="size-3 opacity-60 transition-transform group-hover:translate-y-px" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="depof-templates-dialog flex max-h-[85vh] max-w-lg flex-col gap-3 overflow-hidden">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><BranchIcon speed="rapido" className="size-6 text-primary" />Ramas</DialogTitle>
            <DialogDescription>Publicar en una rama guarda los cambios solo en esa rama: main ({ownerName}) no cambia. Ideal para copias y pruebas seguras.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); void create(); }} className="flex items-center gap-2 rounded-full border bg-muted/40 px-3 py-1.5 focus-within:ring-2 focus-within:ring-ring">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input ref={inputRef} value={query} onChange={(e) => { setQuery(e.target.value); setError(""); }} maxLength={60} placeholder={canEdit ? "Busca o escribe el nombre de una rama nueva…" : "Buscar ramas…"} aria-label="Buscar o crear rama" className="min-w-0 flex-1 bg-transparent py-1 text-sm outline-none" />
            {canCreate && <Button type="submit" size="sm" className="h-7 rounded-full" disabled={busy}>{busy ? <Loader2 className="size-3.5 animate-spin" /> : <BranchIcon speed="rapido" className="size-3.5" />}Crear «{clean}»</Button>}
          </form>
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          <div className="min-h-0 flex-1 overflow-auto">
            <ul className="space-y-0.5">
              {(!q || "main".includes(q)) && <Row b={null} i={0} />}
              {mine.map((b, i) => <Row key={b.id} b={b} i={i + 1} />)}
            </ul>
            {team.length > 0 && <>
              <p className="mb-1 mt-3 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Ramas de colaboradores</p>
              <ul className="space-y-0.5">{team.map((b, i) => <Row key={b.id} b={b} i={i + mine.length + 1} />)}</ul>
            </>}
            {list.length === 0 && q && !canCreate && <p className="px-2 py-4 text-center text-sm text-muted-foreground">No hay ramas con ese nombre.</p>}
          </div>
          <p className="flex flex-wrap gap-3 border-t pt-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1"><BranchIcon speed="rapido" className="size-3.5 text-violet-500" />Rápido: usada hace poco</span>
            <span className="inline-flex items-center gap-1"><BranchIcon speed="natural" className="size-3.5 text-violet-500" />Natural: estos días</span>
            <span className="inline-flex items-center gap-1"><BranchIcon speed="lento" className="size-3.5 text-violet-500" />Lento: tranquila</span>
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
