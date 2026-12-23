import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { WebflowIcon } from "@/components/WebflowIcon";

// Botón Advanced Designer con una pista previa en miniatura de la web del espacio.
export function DesignerButton({ spaceId, preview }: { spaceId: string; preview: string }) {
  const [thumb, setThumb] = useState(preview);
  // La miniatura se actualiza con calma para no recargarla en cada tecla.
  useEffect(() => { const t = window.setTimeout(() => setThumb(preview), 1500); return () => window.clearTimeout(t); }, [preview]);
  return (
    <Link
      to="/advanced-designer"
      search={{ space: spaceId }}
      title="Advanced Designer: posiciones, tamaños, Flexbox, Grid, animaciones y diseño para móvil, tablet y PC"
      aria-label="Advanced Designer"
      className="group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-input bg-background px-1.5 text-sm font-medium shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground"
    >
      <span className="relative h-6 w-10 overflow-hidden rounded-[4px] border border-border bg-white" aria-hidden="true">
        <iframe
          title="Pista previa del Advanced Designer"
          srcDoc={thumb}
          tabIndex={-1}
          loading="lazy"
          sandbox="allow-scripts"
          className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
          style={{ width: 1280, height: 768, transform: "scale(0.03125)" }}
        />
      </span>
      <WebflowIcon />
      <span className="hidden sm:inline">Advanced Designer</span>
    </Link>
  );
}
