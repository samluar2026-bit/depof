import { Eye, EyeOff } from "lucide-react";

type Props = {
  hidden: boolean;
  onToggle: () => void;
};

export function PreviewHideToggle({ hidden, onToggle }: Props) {
  return (
    <div className="pointer-events-none absolute right-2 top-2 z-30">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={hidden}
        aria-label={hidden ? "Mostrar controles de la vista previa" : "Ocultar controles de la vista previa"}
        title={hidden ? "Mostrar controles de la vista previa" : "Ocultar controles de la vista previa"}
        className="pointer-events-auto inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-background/95 px-3 text-sm font-medium text-foreground shadow-md backdrop-blur transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
        <span>{hidden ? "Mostrar" : "Ocultar"}</span>
      </button>
    </div>
  );
}
