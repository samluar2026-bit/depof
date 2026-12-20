import { useEffect, useState, type FormEvent } from "react";
import { sendFeedback } from "@/lib/depofSite";

type Faq = { q: string; a: string };

const DEFAULT_TITLE = "¿Qué error has reportado hoy? Te lo diremos";
const DEFAULT_TEXT =
  "Si has reportado un error, te sugerimos que nos envíes un comentario desde la web para poder revisarlo.";

const FAQS: Faq[] = [
  {
    q: "¿Hay un motivo por el que mi web publicada en Depof no carga en blanco?",
    a: "Se debe a tu conexión del dispositivo. Si tienes problemas de internet, puede ser el culpable. Si es lo contrario, contáctanos en los comentarios.",
  },
  {
    q: "¿Por qué no cargan mis espacios?",
    a: "Revisa tu conexión a internet y recarga la página. Si sigue sin cargar, puede ser un problema temporal del servidor: espera unos minutos y vuelve a intentarlo. Si continúa, contáctanos en los comentarios.",
  },
  {
    q: "¿Por qué no puedo editar un espacio?",
    a: "Si el espacio no es tuyo, estás en modo lectura. Toca «Unir» para pedir al propietario que te invite como colaborador. Si el propietario te quitó, tendrás que pedir unirte otra vez.",
  },
  {
    q: "¿Por qué me sale «Uy, el espacio se llenó»?",
    a: "Cada espacio tiene 5 GB compartidos entre el propietario y sus colaboradores. Borra archivos que no uses o reduce su tamaño para poder seguir añadiendo código.",
  },
  {
    q: "¿Por qué no se ven mis cambios en la web publicada?",
    a: "Los cambios del editor se ven en la vista previa al instante, pero en la web publicada debes volver a publicar. Si ya publicaste, recarga la página o borra la caché del navegador.",
  },
  {
    q: "¿Por qué el login (depof.auth) no aparece en la vista previa?",
    a: "La vista previa funciona dentro de un iFrame, por eso el login no se aplica ahí. Actívalo y ábrelo desde tu web publicada.",
  },
  {
    q: "¿Por qué no puedo instalar mi web como app?",
    a: "Primero tienes que publicar tu espacio. En Android y PC usa el botón «Descargar»; en iPhone ábrela en Safari, toca Compartir y luego «Añadir a pantalla de inicio».",
  },
  {
    q: "¿Por qué no funciona el chat o la llamada con colaboradores?",
    a: "Asegúrate de tener buena conexión y de dar permiso al micrófono en tu navegador. Si sigue fallando, recarga la página y contáctanos en los comentarios.",
  },
  {
    q: "¿Por qué no se guardan los datos de mi base de datos?",
    a: "Revisa que la base de datos del espacio esté conectada y que los nombres de las tablas y columnas sean correctos. Si el espacio se llenó, los datos nuevos no se guardarán.",
  },
  {
    q: "¿Mi API Key es visible para otros?",
    a: "No. El valor de tu API Key se guarda protegido y no se muestra en el código. Úsala solo con el ejemplo de configuración que te damos al guardarla.",
  },
  {
    q: "¿Por qué mi código sale en rojo o naranja?",
    a: "Rojo significa que ese código falla y naranja que podría fallar. Revisa el aviso del icono de advertencia para saber qué corregir. Verde es código reemplazado.",
  },
];

export function SupportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [selected, setSelected] = useState<Faq | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setSending(true); setSendError("");
    let userName: string | null = null;
    try { userName = localStorage.getItem("depof-name"); } catch { /* */ }
    try {
      await sendFeedback(userName, selected?.q ?? "Comentario general", message);
      setSent(true); setMessage("");
    } catch (err) { setSendError((err as Error).message); }
    finally { setSending(false); }
  };

  useEffect(() => {
    if (!open) return;
    setSelected(null);
    setSent(false); setSendError("");
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Soporte"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/65 px-3 py-5 text-foreground backdrop-blur-sm sm:items-center sm:py-8"
    >
      <div className="support-dialog-enter relative my-auto flex min-h-[min(680px,calc(100dvh-2.5rem))] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-black/30">
        <div className="flex items-start justify-between gap-4 border-b border-border bg-background/70 px-5 py-5 sm:px-7">
          <div className="min-w-0">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">depof · Centro de ayuda</p>
            <h2 className="text-lg font-semibold leading-snug text-card-foreground sm:text-xl">{selected ? selected.q : DEFAULT_TITLE}</h2>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="shrink-0 rounded-full p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="flex-1 px-5 py-6 sm:px-7 sm:py-8">
          <p className="text-xl font-semibold leading-snug text-card-foreground sm:text-2xl">{selected ? selected.a : DEFAULT_TEXT}</p>

          {selected && (
            <button onClick={() => setSelected(null)} className="mt-6 self-start rounded-full border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent">
              ← Volver a sugerencias
            </button>
          )}

          <form onSubmit={(e) => void submit(e)} className="mt-7 rounded-xl border border-border bg-background/65 p-4">
            <label htmlFor="support-comment" className="text-sm font-semibold text-card-foreground">Envíanos un comentario</label>
            {sent ? (
              <div className="mt-2 space-y-3">
                <p className="text-sm text-green-700">✅ ¡Gracias! Recibimos tu comentario y lo revisaremos pronto.</p>
                <button type="button" onClick={() => setSent(false)} className="rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-accent">Enviar otro</button>
              </div>
            ) : (
              <>
                <p className="mt-1 text-xs text-muted-foreground">{selected ? `Sobre: ${selected.q}` : "Cuéntanos qué error tuviste o qué podemos mejorar."}</p>
                <textarea id="support-comment" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} rows={4} required minLength={3}
                  placeholder="Ej: mi web publicada se queda en blanco al abrirla en el celular…"
                  className="mt-3 w-full resize-y rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary" />
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="text-xs text-muted-foreground tabular-nums">{message.length}/2000</span>
                  <button type="submit" disabled={sending || message.trim().length < 3} className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">{sending ? "Enviando…" : "Enviar"}</button>
                </div>
                {sendError && <p className="mt-2 text-sm text-destructive">{sendError}</p>}
              </>
            )}
          </form>

          <h3 className="mt-9 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Sugerencias</h3>
          <div className="mt-3 flex flex-col gap-2 pb-2">
            {FAQS.filter((f) => f !== selected).map((f) => (
              <button key={f.q} onClick={() => { setSelected(f); document.querySelector('[aria-label="Soporte"]')?.scrollTo({ top: 0, behavior: "smooth" }); }}
                className="rounded-xl border border-border bg-background/65 px-4 py-3 text-left text-sm leading-relaxed text-card-foreground transition-colors hover:border-primary/60 hover:bg-accent sm:text-[15px]">
                {f.q}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
