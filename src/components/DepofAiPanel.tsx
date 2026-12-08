import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";

type DepofAiPanelProps = {
  open: boolean;
  onClose: () => void;
};

export function DepofAiPanel({ open, onClose }: DepofAiPanelProps) {
  const [message, setMessage] = useState("");
  const [sentMessages, setSentMessages] = useState<string[]>([]);

  if (!open) return null;

  const sendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = message.trim();
    if (!value) return;
    setSentMessages((current) => [...current, value]);
    setMessage("");
  };

  return (
    <aside
      aria-label="Panel de Depof AI"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[420px] flex-col border-l bg-background text-foreground shadow-2xl"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="font-semibold">Depof AI</h2>
        <Button variant="ghost" size="sm" onClick={onClose}>Cerrar</Button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="rounded-xl border bg-card p-3 text-sm leading-relaxed">
          Perfecto. Primero necesito saber qué quieres crear o editar en los archivos de este espacio.
        </div>

        {sentMessages.map((item, index) => (
          <div key={index} className="ml-8 rounded-xl bg-primary px-3 py-2 text-sm text-primary-foreground">
            {item}
          </div>
        ))}

        <p className="rounded-lg bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          La interfaz está preparada. La conexión con la IA, las tarjetas de confirmación y la actividad de edición en tiempo real se implementarán en la siguiente etapa.
        </p>
      </div>

      <form onSubmit={sendMessage} className="shrink-0 border-t p-3">
        <label htmlFor="depof-ai-message" className="sr-only">Mensaje para Depof AI</label>
        <textarea
          id="depof-ai-message"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Escribe qué quieres crear o editar..."
          rows={3}
          className="w-full resize-none rounded-lg border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <div className="mt-2 flex justify-end">
          <Button type="submit" size="sm" disabled={!message.trim()}>Enviar</Button>
        </div>
      </form>
    </aside>
  );
}
