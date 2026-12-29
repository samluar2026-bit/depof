// Botón «Oculta» de la vista previa: arriba a la izquierda, pequeño. Al tocarlo se pone gris y oculta
// los avisos, la barra superior y la marca de agua de la vista previa (ideal para grabar vídeo).
// El dueño puede quitar «Oculta» para siempre a colaboradores y demás con «Quitar Oculta de la vista previa».
import { EyeOff, MonitorPlay } from "lucide-react";
import { metaPath, writeMeta } from "@/lib/depofMeta";

export const PREVIEW_OCULTA_META = "preview-oculta";
export const PREVIEW_OCULTA_PATH = metaPath(PREVIEW_OCULTA_META);

/** true si el dueño ya quitó «Oculta» para los colaboradores y los demás. */
export function ocultaRemovedForOthers(files: { path: string; content: string | null }[]): boolean {
  const row = files.find((f) => f.path === PREVIEW_OCULTA_PATH);
  if (!row?.content) return false;
  try { return (JSON.parse(row.content) as { quitado_para_otros?: unknown }).quitado_para_otros === true; } catch { return false; }
}

export async function removeOcultaForOthers(spaceId: string, owner: string | null) {
  await writeMeta(spaceId, PREVIEW_OCULTA_META, { quitado_para_otros: true, por: owner, at: new Date().toISOString() });
}

type Props = {
  hidden: boolean;
  onToggle: () => void;
  /** Mostrar «Oculta» a esta persona (dueño siempre; otros solo si el dueño no lo quitó). */
  canUse: boolean;
  /** Solo el dueño, mientras no lo haya quitado ya. */
  showRemove: boolean;
  onRemove: () => void;
  removing?: boolean;
};

export function PreviewHideToggle({ hidden, onToggle, canUse, showRemove, onRemove, removing }: Props) {
  if (!canUse && !showRemove) return null;
  return (
    <div className="pointer-events-none absolute left-1.5 top-1.5 z-30 flex items-center gap-1">
      {canUse && (
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={hidden}
          title={hidden ? "Mostrar los botones de la vista previa" : "Oculta: esconde los botones y avisos de la vista previa"}
          aria-label="Oculta"
          className={`pointer-events-auto inline-flex size-6 items-center justify-center rounded-md border shadow-sm backdrop-blur transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${hidden ? "border-transparent bg-zinc-500/35 text-zinc-300/70 opacity-40 hover:opacity-90" : "border-border bg-background/85 text-foreground hover:bg-muted"}`}
        >
          <EyeOff className="size-3.5" />
        </button>
      )}
      {showRemove && !hidden && (
        <button
          type="button"
          onClick={onRemove}
          disabled={removing}
          title="Quitar Oculta de la vista previa para tus colaboradores y los demás (para siempre)"
          aria-label="Quitar Oculta de la vista previa"
          className="pointer-events-auto inline-flex h-6 items-center gap-1 rounded-md border border-border bg-background/85 px-1.5 text-[11px] font-medium text-foreground shadow-sm backdrop-blur hover:bg-muted disabled:opacity-50"
        >
          <MonitorPlay className="depof-zoom-breathe size-3.5" />
          <span className="hidden sm:inline">Quitar Oculta</span>
        </button>
      )}
    </div>
  );
}
