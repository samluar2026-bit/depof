import { useEffect, useState } from "react";
import { Bell, BellRing } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { DepofHat } from "@/components/DepofHat";
import { disablePush, enablePush, isPushEnabled, pushSupport } from "@/lib/depofPush";

/** «Activar notificaciones novedades»: desactivado por defecto; al activarlo llegan en segundo plano las novedades
 *  de Depof y cada web nueva que se publica, en el ordenador (Chrome/Google) y en el celular. */
export function DepofNewsToggle({ userName }: { userName: string | null }) {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => { void isPushEnabled().then(setEnabled); }, []);

  const toggle = async (next: boolean) => {
    setBusy(true); setMessage("");
    try {
      if (next) { await enablePush(userName); setEnabled(true); setMessage("¡Listo! Te avisaremos de las novedades aunque Depof esté cerrado."); }
      else { await disablePush(); setEnabled(false); setMessage("Notificaciones desactivadas."); }
    } catch (e) {
      setEnabled(false);
      setMessage(e instanceof Error ? e.message : "No se pudieron activar las notificaciones.");
    } finally { setBusy(false); }
  };

  const support = typeof window === "undefined" ? "ok" : pushSupport();
  const Icon = enabled ? BellRing : Bell;
  return (
    <section className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-card px-4 py-3 shadow-sm" aria-label="Notificaciones de novedades">
      <div className="flex min-w-0 items-center gap-3">
        <span className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full ${enabled ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"}`}>
          <Icon className={`size-5 ${enabled ? "depof-bell-ring" : ""}`} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <label htmlFor="depof-news-switch" className="cursor-pointer text-sm font-semibold">
            Activar notificaciones novedade<span className="depof-hat-letter">s<DepofHat className="depof-hat-letter__hat" /></span>
          </label>
          <p className="text-xs text-muted-foreground">
            {support === "ios-install" ? "En iPhone: añade Depof a la pantalla de inicio para recibirlas." : "Novedades de Depof y webs recién publicadas, en segundo plano, en tu ordenador y tu celular."}
          </p>
          {message && <p role="status" className="mt-1 text-xs text-primary">{message}</p>}
        </div>
      </div>
      <Switch id="depof-news-switch" checked={enabled} disabled={busy || support === "unsupported"} onCheckedChange={(value) => void toggle(value)} aria-label="Activar notificaciones novedades" />
    </section>
  );
}
