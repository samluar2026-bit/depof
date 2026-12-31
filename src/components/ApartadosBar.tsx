// Barra grande de apartados debajo de la pista previa: toca uno y la vista previa te lleva ahí.
import { FileText, LayoutPanelTop, Navigation } from "lucide-react";
import type { Apartado } from "@/lib/apartados";

export function ApartadosBar({ apartados, active, onPick, empty, dark = true }: { apartados: Apartado[]; active: string | null; onPick: (a: Apartado) => void; empty: string; dark?: boolean }) {
  return (
    <div className={`shrink-0 border-t ${dark ? "border-white/10 bg-zinc-900/95" : "border-border bg-card"} px-3 py-2`} aria-label="Apartados de la pista previa">
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-white/60"><Navigation className="size-3.5" />Apartados <span className="font-normal normal-case text-white/40">· toca uno para ir ahí</span></p>
      {apartados.length === 0 ? <p className="py-3 text-sm text-white/45">{empty}</p> : (
        <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "thin" }}>
          {apartados.map((a, i) => {
            const on = a.id === active;
            const Icon = a.kind === "page" ? FileText : LayoutPanelTop;
            return (
              <button key={a.id} type="button" onClick={() => onPick(a)} aria-pressed={on} title={`${a.name} · ${a.id}`}
                className={`flex h-20 w-40 shrink-0 flex-col justify-between rounded-xl border p-2.5 text-left transition ${on ? "border-primary bg-primary/20 ring-1 ring-primary" : "border-white/10 bg-black/30 hover:border-primary/60 hover:bg-white/5"}`}>
                <span className="flex items-center gap-1.5 text-[11px] text-white/50"><Icon className="size-3.5" />{a.kind === "page" ? "Página" : `Sección ${i + 1}`}</span>
                <span className="truncate text-sm font-semibold text-white">{a.name}</span>
                <span className="w-fit rounded bg-white/10 px-1.5 font-mono text-[10px] text-white/70">{a.id}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
