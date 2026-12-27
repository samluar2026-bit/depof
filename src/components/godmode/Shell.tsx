import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

// Ventana común para las herramientas "modo dios" de Depof (cada una tiene su propio botón).
export function GodShell({ title, icon, onClose, children, wide }: { title: string; icon: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`relative flex max-h-[92dvh] w-full ${wide ? "max-w-3xl" : "max-w-lg"} flex-col rounded-lg border bg-background shadow-lg`}>
        <div className="flex items-center gap-2 border-b px-4 py-3">
          {icon}
          <h2 className="font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="ml-auto rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export type GodFile = { id: string; path: string; is_folder: boolean; content: string };
export const isMeta = (path: string) => path === ".depof" || path.startsWith(".depof/");
export const htmlFiles = (files: GodFile[]) => files.filter((f) => !f.is_folder && !isMeta(f.path) && /\.html?$/i.test(f.path));
