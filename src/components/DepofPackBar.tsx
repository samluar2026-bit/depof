import { useMemo, useState } from "react";
import { BookOpen, FilePlus2, PackageOpen, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DepofPackIcon } from "@/components/DepofPackImport";
import { addHistory, newDepofPack, packNameFromPath, parseDepofPack, putFile, removeFile, serializeDepofPack } from "@/lib/depofPack";

type Panel = null | "history" | "file";

/** Barra del formato .depof: añadir historias, guardar archivos dentro y sacarlos al espacio. */
export function DepofPackBar({ path, value, readOnly, author, spaceFiles, onChange, onExtract }: {
  path: string;
  value: string;
  readOnly: boolean;
  author?: string;
  spaceFiles: { path: string; content: string }[];
  onChange: (next: string) => void;
  onExtract: (files: { path: string; content: string }[]) => string[];
}) {
  const name = packNameFromPath(path);
  const parsed = useMemo(() => parseDepofPack(value, name), [value, name]);
  const [panel, setPanel] = useState<Panel>(null);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [pick, setPick] = useState("");
  const [note, setNote] = useState("");
  const flash = (message: string) => { setNote(message); window.setTimeout(() => setNote(""), 2600); };
  const save = (next: ReturnType<typeof newDepofPack>) => onChange(serializeDepofPack(next));
  const base = parsed.format === "vacio" ? newDepofPack(name) : parsed.pack;
  const blocked = readOnly || !!parsed.error;

  const addEntry = () => {
    if (!text.trim()) return;
    save(addHistory(base, text, author, title));
    setText(""); setTitle(""); setPanel(null); flash("📖 Historia añadida");
  };
  const storeFile = () => {
    const file = spaceFiles.find((f) => f.path === pick);
    if (!file) return;
    save(addHistory(putFile(base, file.path, file.content), `Guardó ${file.path} dentro`, author, "Archivo"));
    setPick(""); setPanel(null); flash(`📥 ${file.path} guardado dentro`);
  };
  const extract = () => {
    if (!base.files.length || !window.confirm(`¿Sacar los ${base.files.length} archivos de ${name}.depof al espacio? Se añaden como cambios pendientes y no se reemplaza nada.`)) return;
    try { const staged = onExtract(base.files); flash(`📤 ${staged.length} archivos en Cambios pendientes`); }
    catch (e) { flash(e instanceof Error ? e.message : "No se pudo"); }
  };

  return (
    <div className="border-b bg-gradient-to-r from-primary/5 via-transparent to-violet-500/5 px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 font-mono text-xs font-semibold"><DepofPackIcon className="size-4 text-primary" />{name}.depof</span>
        <span className="text-xs text-muted-foreground">{base.files.length} archivos · {parsed.format === "vacio" ? 0 : base.history.length} historias</span>
        <div className="ml-auto flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={blocked} onClick={() => setPanel(panel === "history" ? null : "history")}><BookOpen className="size-3.5" />Añadir historia</Button>
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={blocked || !spaceFiles.length} onClick={() => setPanel(panel === "file" ? null : "file")}><FilePlus2 className="size-3.5" />Guardar archivo dentro</Button>
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={readOnly || !base.files.length} onClick={extract}><PackageOpen className="size-3.5" />Sacar al espacio</Button>
          {parsed.format !== "json" && !readOnly && <Button size="sm" className="h-7 px-2 text-xs" onClick={() => { save(parsed.format === "vacio" ? newDepofPack(name) : base); flash("✨ Formato .depof listo"); }}><Sparkles className="size-3.5" />{parsed.format === "vacio" ? "Crear .depof" : "Convertir a .depof"}</Button>}
        </div>
      </div>
      {parsed.error && <p className="mt-1 text-xs text-destructive">⚠️ El JSON del .depof está roto ({parsed.error}). Corrígelo para usar los botones.</p>}
      {note && <p className="depof-card-in mt-1 text-xs text-emerald-600 dark:text-emerald-400">{note}</p>}
      {panel === "history" && (
        <div className="depof-card-in mt-2 grid gap-2 rounded-lg border bg-card p-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título (opcional)" className="h-8 rounded-md border bg-background px-2 text-sm" />
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="¿Qué pasó? Ej.: Arreglé el menú del inicio" rows={2} className="rounded-md border bg-background px-2 py-1 text-sm" />
          <div className="flex justify-end gap-1.5"><Button size="sm" variant="ghost" className="h-7" onClick={() => setPanel(null)}><X className="size-3.5" /></Button><Button size="sm" className="h-7" disabled={!text.trim()} onClick={addEntry}>Añadir</Button></div>
        </div>
      )}
      {panel === "file" && (
        <div className="depof-card-in mt-2 flex flex-wrap gap-2 rounded-lg border bg-card p-2">
          <select value={pick} onChange={(e) => setPick(e.target.value)} className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm">
            <option value="">Elige un archivo del espacio…</option>
            {spaceFiles.map((f) => <option key={f.path} value={f.path}>{f.path}</option>)}
          </select>
          <Button size="sm" className="h-8" disabled={!pick} onClick={storeFile}>Guardar dentro</Button>
        </div>
      )}
      {base.files.length > 0 && !readOnly && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {base.files.map((f) => (
            <span key={f.path} className="flex items-center gap-1 rounded-full border bg-muted/50 py-0.5 pl-2 pr-1 font-mono text-[11px]">
              {f.path}
              <button type="button" aria-label={`Quitar ${f.path}`} className="rounded-full p-0.5 hover:bg-destructive/15 hover:text-destructive" disabled={blocked} onClick={() => { save(removeFile(base, f.path)); flash(`Quitado ${f.path}`); }}><X className="size-3" /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
