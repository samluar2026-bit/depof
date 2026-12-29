import { useEffect, useRef, useState } from "react";
import { GitCommit, RefreshCw, Clock3, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { writeMeta } from "@/lib/depofMeta";
import { getCommitRenamerStatus, renameCommitBatch, type CommitRenameEntry } from "@/lib/depofCommitRenamer";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type PublicSpace = { id: string; name: string; is_private?: boolean };
type Entry = CommitRenameEntry & { detail?: string };
type Item = Entry & { spaceName: string; noRename: boolean };

function parseEntries(content: string | null | undefined): Entry[] {
  try {
    const value = JSON.parse(content ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((entry) => entry && typeof entry.at === "string" && Number.isFinite(Date.parse(entry.at)))
      .map((entry, index) => ({
        ...entry,
        id: typeof entry.id === "string" && entry.id ? entry.id : `legacy-${entry.at}-${index}`,
        action: typeof entry.action === "string" ? entry.action : "Realizó un cambio",
      }));
  } catch {
    return [];
  }
}

export function CommitsDialog({ open, onClose, spaces }: { open: boolean; onClose: () => void; spaces: PublicSpace[] }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [renamerStatus, setRenamerStatus] = useState<"checking" | "available" | "unavailable">("checking");
  const loadingRef = useRef(false);

  const load = async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setError("");
    try {
      const publicSpaces = spaces.filter((space) => !space.is_private);
      const statusAvailable = await getCommitRenamerStatus();
      let available = statusAvailable;
      setRenamerStatus(statusAvailable ? "available" : "unavailable");

      if (!publicSpaces.length) {
        setItems([]);
        return;
      }

      const ids = publicSpaces.map((space) => space.id);
      const { data, error: queryError } = await supabase.from("files")
        .select("space_id, path, content")
        .in("space_id", ids)
        .in("path", [".depof/actividad.json", ".depof/renombrador.json"]);
      if (queryError) throw queryError;

      const activityRows = new Map<string, string>();
      const noRenameBySpace = new Map<string, boolean>();
      for (const row of data ?? []) {
        if (row.path === ".depof/actividad.json") activityRows.set(row.space_id, row.content ?? "[]");
        if (row.path === ".depof/renombrador.json") {
          try { noRenameBySpace.set(row.space_id, JSON.parse(row.content ?? "{}")?.noRename === true); }
          catch { noRenameBySpace.set(row.space_id, false); }
        }
      }

      const entriesBySpace = new Map<string, Entry[]>();
      for (const space of publicSpaces) {
        let entries = parseEntries(activityRows.get(space.id));
        const noRename = noRenameBySpace.get(space.id) === true;
        if (!noRename && available) {
          const pending = entries.filter((entry) => !entry.aiAction).slice(0, 240);
          if (pending.length) {
            const { data: fileRows, error: filesError } = await supabase.from("files")
              .select("path, content, is_folder")
              .eq("space_id", space.id)
              .eq("is_folder", false)
              .order("path", { ascending: true })
              .limit(80);
            if (filesError) {
              setError("No se pudieron leer los archivos públicos necesarios para renombrar algunos commits.");
            } else {
              setProcessing(true);
              for (let offset = 0; offset < pending.length; offset += 80) {
                const batch = pending.slice(offset, offset + 80);
                try {
                  const renamed = await renameCommitBatch(space.id, space.name, batch, fileRows ?? []);
                  if (renamed.size) {
                    entries = entries.map((entry) => {
                      const title = renamed.get(entry.id);
                      return title ? { ...entry, aiAction: title } : entry;
                    });
                    await writeMeta(space.id, "actividad", entries);
                  }
                } catch {
                  available = false;
                  setRenamerStatus("unavailable");
                  break;
                }
              }
              setProcessing(false);
            }
          }
        }
        entriesBySpace.set(space.id, entries);
        // Aunque la cuota no esté disponible, sigue mostrando el historial de los demás espacios.
      }

      const names = new Map(publicSpaces.map((space) => [space.id, space.name]));
      const all: Item[] = [];
      for (const space of publicSpaces) {
        const noRename = noRenameBySpace.get(space.id) === true;
        for (const entry of entriesBySpace.get(space.id) ?? parseEntries(activityRows.get(space.id))) {
          all.push({ ...entry, spaceName: names.get(space.id) ?? "Espacio público", noRename });
        }
      }
      setItems(all.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 200));
      setRenamerStatus(available ? "available" : "unavailable");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar el historial.");
    } finally {
      setProcessing(false);
      setLoading(false);
      loadingRef.current = false;
    }
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 300000);
    return () => window.clearInterval(timer);
  }, [spaces]);

  useEffect(() => { if (open) void load(); }, [open]);

  const statusText = renamerStatus === "checking"
    ? "IA renombradora: comprobando disponibilidad…"
    : renamerStatus === "available"
      ? "IA renombradora disponible"
      : "IA renombradora no disponible";

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
      <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><GitCommit className="size-5" />Commits de Depof</DialogTitle>
          <DialogDescription>Actividad registrada en espacios públicos. Los espacios privados nunca se muestran ni se envían a la IA renombradora.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={`inline-flex items-center gap-2 text-xs ${renamerStatus === "available" ? "text-emerald-600" : renamerStatus === "unavailable" ? "text-destructive" : "text-muted-foreground"}`}>
            <Sparkles className="size-4" />{statusText}
          </p>
          <div className="flex items-center gap-2">
            {processing && <span className="text-xs text-muted-foreground">Renombrando commits…</span>}
            <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50">
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />Actualizar
            </button>
          </div>
        </div>
        {error && <p role="alert" className="rounded-md border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
        {loading && <p className="py-4 text-center text-sm text-muted-foreground">Cargando actividad…</p>}
        {!loading && !error && items.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground"><Clock3 className="mx-auto mb-2 size-6" />Todavía no hay actividad registrada en espacios públicos.</p>}
        <ol className="space-y-2">
          {items.map((entry, index) => {
            const title = !entry.noRename && entry.aiAction ? entry.aiAction : entry.action;
            return (
              <li key={entry.id ?? `${entry.at}-${index}`} className="rounded-lg border bg-card p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{entry.user || "Usuario"}</span>
                  <time className="text-xs text-muted-foreground">{new Date(entry.at).toLocaleString("es-PE")}</time>
                </div>
                <p className="mt-1">{title || "Realizó un cambio"}{entry.path ? <> · <code className="break-all text-primary">{entry.path}</code></> : null}</p>
                {entry.detail && <p className="mt-1 text-xs text-muted-foreground">{entry.detail}</p>}
                <p className="mt-2 text-xs text-muted-foreground">Espacio: {entry.spaceName}</p>
              </li>
            );
          })}
        </ol>
      </DialogContent>
    </Dialog>
  );
}
