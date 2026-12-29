import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ImagePlus, Loader2, SearchCheck, Trash2, X, Pencil, WandSparkles } from "lucide-react";
import { addSpaceSeo, compressSeoImage, deleteSpaceSeo, generateSpaceSeoDescription, listSpaceSeo, updateSpaceSeo, SEO_DESCRIPTION_MAX, SEO_IMAGES_MAX, SEO_TITLE_MAX, type SpaceSeo } from "@/lib/depofSeo";

export function SeoDialog({ spaceId, userName, panelsEnabled = true, onClose, onChanged }: { spaceId: string; userName: string; panelsEnabled?: boolean; onClose: () => void; onChanged?: () => void }) {
  const [items, setItems] = useState<SpaceSeo[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () => { setLoadError(null); void listSpaceSeo(spaceId).then(setItems).catch((e) => setLoadError(e instanceof Error ? e.message : "No se pudo cargar el SEO")); };
  useEffect(load, [spaceId]);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose]);

  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null); setPreparing(true);
    try {
      const room = SEO_IMAGES_MAX - images.length;
      if (files.length > room) setError(`Puedes poner hasta ${SEO_IMAGES_MAX} imágenes.`);
      const next: string[] = [];
      for (const f of Array.from(files).slice(0, room)) next.push(await compressSeoImage(f));
      setImages((cur) => [...cur, ...next].slice(0, SEO_IMAGES_MAX));
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo usar la imagen."); }
    finally { setPreparing(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const generateDescription = async () => {
    if (!title.trim()) { setError("Escribe el nombre antes de generar la descripción."); return; }
    setGenerating(true); setError(null);
    try { setDescription(await generateSpaceSeoDescription(spaceId, title.trim(), panelsEnabled)); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo generar la descripción."); }
    finally { setGenerating(false); }
  };

  const edit = (item: SpaceSeo) => { setEditingId(item.id); setTitle(item.title); setDescription(item.description); setImages(item.images); setError(null); setSaved(false); };

  const save = async () => {
    if (!title.trim()) { setError("Escribe el nombre."); return; }
    setBusy(true); setError(null);
    try {
      const finalDescription = description.trim() || await generateSpaceSeoDescription(spaceId, title.trim(), panelsEnabled);
      setDescription(finalDescription);
      const row = editingId
        ? await updateSpaceSeo(spaceId, editingId, title.trim(), finalDescription, images)
        : await addSpaceSeo(spaceId, userName, title.trim(), finalDescription, images);
      setItems((cur) => editingId ? (cur ?? []).map((item) => item.id === row.id ? row : item) : [row, ...(cur ?? [])]);
      setEditingId(null); setTitle(""); setDescription(""); setImages([]); setSaved(true); setTimeout(() => setSaved(false), 2500);
      onChanged?.();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar."); }
    finally { setBusy(false); }
  };

  const remove = async (item: SpaceSeo) => {
    if (!confirm(`¿Borrar el SEO «${item.title}»?`)) return;
    try { await deleteSpaceSeo(spaceId, item.id); setItems((cur) => (cur ?? []).filter((i) => i.id !== item.id)); onChanged?.(); }
    catch (e) { alert(e instanceof Error ? e.message : "No se pudo borrar."); }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3" role="dialog" aria-modal="true" aria-label="SEO">
      <div className="relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-lg border bg-background shadow-lg">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <SearchCheck className="size-5 text-primary" />
          <h2 className="font-semibold">SEO del espacio</h2>
          <button type="button" onClick={onClose} className="ml-auto rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <div className="space-y-3">
            <label className="block text-sm font-medium">Nombre
              <input value={title} maxLength={SEO_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="Ej: Mi tienda de postres" className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" />
              <span className="mt-0.5 block text-right text-xs text-muted-foreground">{title.length}/{SEO_TITLE_MAX}</span>
            </label>
            <label className="block text-sm font-medium">Descripción
              <textarea value={description} maxLength={SEO_DESCRIPTION_MAX} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Cuenta en pocas palabras de qué trata tu web" className="mt-1 w-full resize-none rounded-md border bg-background px-3 py-2 text-sm" />
              <Button type="button" variant="outline" size="sm" className="mt-2" disabled={generating || busy} onClick={() => void generateDescription()}>{generating ? <><Loader2 className="size-4 animate-spin" /> Analizando la web…</> : <><WandSparkles className="size-4" /> Generar descripción automáticamente</>}</Button>
              <span className="mt-0.5 block text-right text-xs text-muted-foreground">{description.length}/{SEO_DESCRIPTION_MAX}</span>
            </label>
            <div>
              <p className="text-sm font-medium">Imágenes <span className="font-normal text-muted-foreground">({images.length}/{SEO_IMAGES_MAX})</span></p>
              <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => void pick(e.target.files)} />
              <div className="mt-1 grid grid-cols-4 gap-2">
                {images.map((src, i) => (
                  <div key={i} className="relative aspect-square overflow-hidden rounded-md border">
                    <img src={src} alt={`Imagen ${i + 1}`} className="size-full object-cover" />
                    <button type="button" onClick={() => setImages((cur) => cur.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded bg-black/60 p-0.5 text-white" aria-label={`Quitar imagen ${i + 1}`}><X className="size-3" /></button>
                  </div>
                ))}
                {images.length < SEO_IMAGES_MAX && (
                  <button type="button" disabled={preparing} onClick={() => fileRef.current?.click()} className="grid aspect-square place-items-center rounded-md border border-dashed text-muted-foreground hover:border-primary hover:text-primary" aria-label="Añadir imágenes">
                    {preparing ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
                  </button>
                )}
              </div>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>

          <div className="border-t pt-3">
            <h3 className="mb-2 text-sm font-semibold">SEO creados en este espacio</h3>
            {loadError ? <p className="text-sm text-destructive">{loadError} <button className="underline" onClick={load}>Reintentar</button></p>
              : items === null ? <p className="text-sm text-muted-foreground">Cargando…</p>
              : items.length === 0 ? <p className="text-sm text-muted-foreground">Aún no hay SEO. Crea el primero arriba.</p>
              : <ul className="space-y-2">{items.map((item, idx) => (
                  <li key={item.id} className="flex gap-3 rounded-md border p-2">
                    {item.images[0] ? <img src={item.images[0]} alt="" className="size-14 shrink-0 rounded object-cover" /> : <div className="grid size-14 shrink-0 place-items-center rounded bg-muted"><SearchCheck className="size-5 text-muted-foreground" /></div>}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{item.title}{idx === 0 && <span className="ml-2 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">En uso</span>}</p>
                      {item.description && <p className="line-clamp-2 text-xs text-muted-foreground">{item.description}</p>}
                      <p className="mt-0.5 text-[11px] text-muted-foreground">de {item.created_by} · {new Date(item.created_at).toLocaleDateString()}{item.images.length > 1 ? ` · ${item.images.length} imágenes` : ""}</p>
                    </div>
                    <Button variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground" onClick={() => edit(item)} aria-label={`Editar ${item.title}`}><Pencil className="size-4" /></Button>
                    <Button variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground" onClick={() => void remove(item)} aria-label={`Borrar ${item.title}`}><Trash2 className="size-4" /></Button>
                  </li>
                ))}</ul>}
          </div>
        </div>
        <div className="border-t p-3">
          <div className="flex gap-2">{editingId && <Button type="button" variant="outline" className="flex-1" disabled={busy} onClick={() => { setEditingId(null); setTitle(""); setDescription(""); setImages([]); }}>Cancelar</Button>}<Button className="flex-1" disabled={busy || preparing || generating || !title.trim()} onClick={() => void save()}>{busy ? <><Loader2 className="animate-spin" /> Guardando…</> : saved ? "¡Guardado!" : editingId ? "Actualizar SEO" : "Guardar SEO"}</Button></div>
        </div>
      </div>
    </div>
  );
}
