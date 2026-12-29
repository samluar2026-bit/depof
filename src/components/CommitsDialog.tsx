import { useEffect, useState } from "react";
import { GitCommit, RefreshCw, Clock3 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type PublicSpace = { id: string; name: string; is_private?: boolean };
type Entry = { id?: string; at: string; user?: string; action?: string; path?: string; detail?: string };
type Item = Entry & { spaceName: string };

export function CommitsDialog({ open, onClose, spaces }: { open: boolean; onClose: () => void; spaces: PublicSpace[] }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      // Solo se consultan espacios públicos. La actividad de espacios privados nunca entra en este listado.
      const publicSpaces = spaces.filter((space) => !space.is_private);
      if (!publicSpaces.length) { setItems([]); return; }
      const { data, error: queryError } = await supabase.from("files")
        .select("space_id, content")
        .in("space_id", publicSpaces.map((space) => space.id))
        .eq("path", ".depof/actividad.json");
      if (queryError) throw queryError;
      const names = new Map(publicSpaces.map((space) => [space.id, space.name]));
      const entries: Item[] = [];
      for (const row of data ?? []) {
        try {
          const parsed = JSON.parse(row.content ?? "[]");
          if (!Array.isArray(parsed)) continue;
          for (const entry of parsed) {
            if (!entry || typeof entry.at !== "string" || !Number.isFinite(Date.parse(entry.at))) continue;
            entries.push({ ...entry, spaceName: names.get(row.space_id) ?? "Espacio público" });
          }
        } catch { /* Ignora únicamente el archivo de actividad mal formado. */ }
      }
      setItems(entries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 200));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar el historial.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (open) void load(); }, [open, spaces]);

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
      <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><GitCommit className="size-5" />Commits de Depof</DialogTitle>
          <DialogDescription>Actividad registrada en espacios públicos: quién hizo el cambio, qué acción realizó y cuándo.</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end">
          <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />Actualizar
          </button>
        </div>
        {error && <p role="alert" className="rounded-md border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
        {loading && <p className="py-4 text-center text-sm text-muted-foreground">Cargando actividad…</p>}
        {!loading && !error && items.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground"><Clock3 className="mx-auto mb-2 size-6" />Todavía no hay actividad registrada en espacios públicos.</p>}
        <ol className="space-y-2">
          {items.map((entry, index) => (
            <li key={entry.id ?? `${entry.at}-${index}`} className="rounded-lg border bg-card p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{entry.user || "Usuario"}</span>
                <time className="text-xs text-muted-foreground">{new Date(entry.at).toLocaleString("es-PE")}</time>
              </div>
              <p className="mt-1">{entry.action || "Realizó un cambio"}{entry.path ? <> · <code className="break-all text-primary">{entry.path}</code></> : null}</p>
              {entry.detail && <p className="mt-1 text-xs text-muted-foreground">{entry.detail}</p>}
              <p className="mt-2 text-xs text-muted-foreground">Espacio: {entry.spaceName}</p>
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  );
}
