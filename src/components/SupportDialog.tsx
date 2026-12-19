import { useEffect, useState } from "react";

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

  useEffect(() => {
    if (!open) return;
    setSelected(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Soporte" className="fixed inset-0 z-50 overflow-y-auto bg-white text-black">
      <div className="mx-auto flex min-h-full max-w-2xl flex-col px-5 py-6">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-lg font-semibold text-black/80">{selected ? selected.q : DEFAULT_TITLE}</h2>
          <button onClick={onClose} aria-label="Cerrar" className="shrink-0 rounded-full p-2 text-black hover:bg-black/5">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>

        <p className="mt-8 text-2xl font-semibold leading-snug text-black">{selected ? selected.a : DEFAULT_TEXT}</p>

        {selected && (
          <button onClick={() => setSelected(null)} className="mt-6 self-start rounded-full border border-black/15 px-4 py-2 text-sm font-medium text-black hover:bg-black/5">
            ← Volver a sugerencias
          </button>
        )}

        <h3 className="mt-10 text-sm font-semibold uppercase tracking-wide text-black/50">Sugerencias</h3>
        <div className="mt-3 flex flex-col gap-2 pb-6">
          {FAQS.filter((f) => f !== selected).map((f) => (
            <button key={f.q} onClick={() => { setSelected(f); document.querySelector('[aria-label="Soporte"]')?.scrollTo({ top: 0, behavior: "smooth" }); }}
              className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-3 text-left text-[15px] text-black hover:border-black/30">
              {f.q}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
