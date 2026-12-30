import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { validateDepofImport, type DepofPack } from "@/lib/depofPack";

/** Icono de Depof para .depof: un «departamento» (edificio) con la d de Depof, que va y se aleja. */
export function DepofPackIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} depof-pack-icon`} aria-hidden="true" fill="none">
      <path d="M4 21V7.5L12 3l8 4.5V21" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M2.5 21h19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="6.6" y="9.2" width="2.4" height="2.4" rx=".5" fill="currentColor" opacity=".55" />
      <rect x="15" y="9.2" width="2.4" height="2.4" rx=".5" fill="currentColor" opacity=".55" />
      <rect x="6.6" y="14" width="2.4" height="2.4" rx=".5" fill="currentColor" opacity=".55" />
      <path d="M14.6 13v8M14.6 17.6a2.2 2.2 0 1 1-2.2-2.2 2.2 2.2 0 0 1 2.2 2.2Z" stroke="#35d6a0" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function ImportDepofButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" className="group shrink-0" onClick={onClick} title="Importar un archivo .depof desde tu dispositivo" aria-label="Importar .depof">
      <DepofPackIcon className="size-4 text-primary" /><span className="hidden sm:inline">Importar .depof</span>
    </Button>
  );
}

type Picked = { name: string; content: string; pack: DepofPack };

export function ImportDepofDialog({ open, onClose, onImport }: {
  open: boolean;
  onClose: () => void;
  onImport: (fileName: string, content: string, innerFiles: { path: string; content: string }[]) => string[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [extract, setExtract] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<string[] | null>(null);
  const reset = () => { setPicked(null); setExtract(false); setError(""); setDone(null); };
  const close = () => { reset(); onClose(); };
  const choose = async (file?: File) => {
    setError(""); setDone(null);
    if (!file) return;
    try {
      const content = await file.text();
      const checked = validateDepofImport(content, file.name);
      if (!checked.ok) { setPicked(null); setError(checked.error); return; }
      setPicked({ name: file.name, content, pack: checked.pack });
      setExtract(false);
    } catch { setError("No se pudo leer ese archivo."); }
  };
  const confirm = () => {
    if (!picked) return;
    try { setDone(onImport(picked.name, picked.content, extract ? picked.pack.files : [])); setPicked(null); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo importar."); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary"><DepofPackIcon className="size-5" /></span>Importar .depof</DialogTitle>
          <DialogDescription>Elige un archivo .depof de tu dispositivo. Se añadirá a este espacio como un cambio pendiente: se guarda al aprobarlo en Publish Changes. No se reemplaza ningún archivo; si el nombre ya existe se guarda como copia.</DialogDescription>
        </DialogHeader>
        <input ref={inputRef} type="file" accept=".depof" className="hidden" onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ""; }} />
        {done ? (
          <div className="depof-card-in rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm">
            <b>✅ Listo, quedó en Cambios pendientes.</b>
            <ul className="mt-1 max-h-40 list-inside list-disc overflow-auto text-xs text-muted-foreground">{done.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        ) : picked ? (
          <div className="depof-card-in space-y-3">
            <div className="rounded-xl border bg-muted/40 p-3 text-sm">
              <p className="font-mono font-semibold">📦 {picked.name}</p>
              <p className="text-xs text-muted-foreground">{picked.pack.files.length} archivos dentro · {picked.pack.history.length} historias</p>
            </div>
            {picked.pack.files.length > 0 && (
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={extract} onChange={(e) => setExtract(e.target.checked)} />
                <span>Sacar también sus {picked.pack.files.length} archivos al espacio<span className="block text-xs text-muted-foreground">Si no, quedan guardados dentro del .depof y se ven en su vista previa.</span></span>
              </label>
            )}
            <p className="text-sm font-medium">¿Seguro que quieres importar este archivo .depof?</p>
          </div>
        ) : (
          <button type="button" onClick={() => inputRef.current?.click()} className="group flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-sm text-muted-foreground transition hover:border-primary hover:bg-primary/5 hover:text-foreground">
            <DepofPackIcon className="size-9 text-primary" />
            Toca para elegir un archivo .depof
          </button>
        )}
        {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          {done ? <Button onClick={close}>Cerrar</Button> : picked ? <>
            <Button variant="outline" onClick={() => setPicked(null)}>Elegir otro</Button>
            <Button onClick={confirm}>Sí, importar</Button>
          </> : <>
            <Button variant="outline" onClick={close}>Cancelar</Button>
            <Button onClick={() => inputRef.current?.click()}>Elegir archivo</Button>
          </>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
