// Botón del inicio: «Quitar confirmaciones de tus espacios». Icono propio con animación de «revivir»
// (flecha circular que gira y un latido que vuelve a la vida).
import { useAutoApprove } from "@/lib/autoApprove";

function ReviveIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`size-5 ${on ? "depof-revive-on" : ""}`} fill="none" aria-hidden="true">
      <g className="depof-revive-ring">
        <path d="M20 12a8 8 0 1 1-2.34-5.66" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M20 4v4.5h-4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path className="depof-revive-beat" d="M6.5 12.5h2.2l1.3-2.6 2 5 1.4-3.4h4.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AutoApproveToggle({ userName }: { userName: string | null }) {
  const [on, setOn] = useAutoApprove(userName);
  if (!userName) return null;
  return (
    <section className="mt-10 rounded-lg border bg-card p-4">
      <button type="button" aria-pressed={on} onClick={() => setOn(!on)}
        className={`group inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold transition ${on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
        <ReviveIcon on={on} />
        Quitar confirmaciones de tus espacios
        <span className={`ml-1 rounded-full px-2 py-0.5 text-[11px] ${on ? "bg-primary-foreground/20" : "bg-muted text-muted-foreground"}`}>{on ? "Activado" : "Apagado"}</span>
      </button>
      <p className="mt-2 text-sm font-medium">¿Qué hace esto?</p>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {on
          ? "Activado automáticamente: ya no tienes que autorizar cambios, ahora se autorizan automáticamente en tus espacios."
          : "Si lo activas, los cambios que publiques en tus espacios se autorizan solos, sin pedirte confirmación."}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">Solo vale para tus espacios y en este navegador. Los cambios de colaboradores siguen llegando a «Cambios» y, al autorizarlos, ya no te sale la ventanita de confirmar.</p>
    </section>
  );
}
