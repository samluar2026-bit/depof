import { useMemo, useState } from "react";
import { Plus, Trash2, FileCode2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseDefSections, serializeDefSections, type DefSection } from "@/lib/defFormat";

export function DefFormatEditor({ value, onChange, readOnly = false }: { value: string; onChange: (value: string) => void; readOnly?: boolean }) {
  const sections = useMemo(() => parseDefSections(value), [value]);
  const [newName, setNewName] = useState("");
  const update = (next: DefSection[]) => onChange(serializeDefSections(next));
  const addSection = () => {
    const name = newName.trim().replace(/[\r\n]/g, " ").slice(0, 48);
    if (!name || readOnly) return;
    update([...sections, { name, content: "" }]);
    setNewName("");
  };
  return <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2"><FileCode2 className="size-4 text-primary" /><span className="text-sm font-semibold">Formato .def</span><span className="text-xs text-muted-foreground">Crea tus propias secciones; no se añaden automáticamente.</span></div>
    {!readOnly && <form className="flex shrink-0 gap-2 border-b p-2" onSubmit={(event) => { event.preventDefault(); addSection(); }}>
      <input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Nombre de sección (ej. LOGS)" maxLength={48} className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm" aria-label="Nombre de sección" />
      <Button type="submit" size="sm" disabled={!newName.trim()}><Plus className="size-4" />Añadir</Button>
    </form>}
    <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3">
      {sections.map((section, index) => <section key={index} className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2"><span className="truncate font-mono text-xs font-bold tracking-wide">{section.name}</span>
          {!readOnly && <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0 text-muted-foreground hover:text-destructive" aria-label={`Eliminar sección ${section.name}`} title="Eliminar sección" onClick={() => update(sections.filter((_, i) => i !== index))}><Trash2 className="size-3.5" /></Button>}
        </div>
        <textarea value={section.content} readOnly={readOnly} onChange={(event) => update(sections.map((item, i) => i === index ? { ...item, content: event.target.value } : item))} placeholder={`Contenido de ${section.name}…`} spellCheck={false} className="min-h-28 w-full resize-y bg-background p-3 font-mono text-xs leading-6 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary" />
      </section>)}
      {sections.length === 0 && <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Este archivo .def está vacío. Escribe el nombre de una sección y pulsa «Añadir» para crearla.</div>}
    </div>
  </div>;
}
