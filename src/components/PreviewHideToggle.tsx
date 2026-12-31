import { Eye, EyeOff, X } from "lucide-react";
import { useState } from "react";

type Props = {
  hidden: boolean;
  onToggle: () => void;
};

export function PreviewHideToggle({ hidden, onToggle }: Props) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div className="pointer-events-none absolute right-2 top-2 z-30 flex items-center gap-1">
      <div className="pointer-events-auto inline-flex h-10 items-center rounded-lg border border-border bg-background/95 shadow-md backdrop-blur">
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={hidden}
          aria-label={hidden ? "Mostrar controles de la vista previa" : "Ocultar controles de la vista previa"}
          title={hidden ? "Mostrar controles de la vista previa" : "Ocultar controles de la vista previa"}
          className="inline-flex h-full items-center gap-2 rounded-l-lg px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {hidden ? <Eye className="size-5" /> : <EyeOff className="size-5" />}
          <span>{hidden ? "Mostrar" : "Ocultar"}</span>
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Cerrar control de visibilidad"
          title="Cerrar"
          className="inline-flex size-9 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
