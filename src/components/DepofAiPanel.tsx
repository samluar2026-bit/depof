import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";

type DepofAiPanelProps = {
  open: boolean;
  onClose: () => void;
};

type ChatMessage = { role: "user" | "assistant"; content: string };

const DEPOF_AI_URL = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-ai";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh";

async function readFunctionError(response: Response) {
  try {
    const payload = await response.json();
    if (typeof payload?.error === "string" && payload.error.trim()) return payload.error;
  } catch {
    // The server may return a non-JSON response.
  }
  return `No se pudo conectar con Depof AI (HTTP ${response.status}). Inténtalo de nuevo.`;
}

export function DepofAiPanel({ open, onClose }: DepofAiPanelProps) {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = message.trim();
    if (!value || loading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: value }];
    setMessages(nextMessages);
    setMessage("");
    setError("");
    setLoading(true);

    try {
      const response = await fetch(DEPOF_AI_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ messages: nextMessages }),
      });

      if (!response.ok) throw new Error(await readFunctionError(response));

      const data = await response.json();
      if (typeof data?.answer !== "string" || !data.answer.trim()) {
        throw new Error(typeof data?.error === "string" ? data.error : "Depof AI devolvió una respuesta vacía.");
      }
      setMessages((current) => [...current, { role: "assistant", content: data.answer }]);
    } catch (cause) {
      setError(cause instanceof Error && cause.message
        ? cause.message
        : "No se pudo conectar con Depof AI. Comprueba tu conexión e inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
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

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
        {messages.length === 0 && (
          <div className="rounded-xl border bg-card p-3 text-sm leading-relaxed">
            Soy Depof AI. Cuéntame qué quieres crear o mejorar en tu espacio.
          </div>
        )}

        {messages.map((item, index) => (
          <div
            key={index}
            className={item.role === "user"
              ? "ml-8 rounded-xl bg-primary px-3 py-2 text-sm text-primary-foreground"
              : "mr-3 whitespace-pre-wrap rounded-xl border bg-card px-3 py-2 text-sm leading-relaxed"}
          >
            {item.content}
          </div>
        ))}

        {loading && (
          <div className="mr-3 rounded-xl border bg-muted px-3 py-2 text-sm text-muted-foreground">
            Depof AI está preparando tu respuesta…
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm leading-relaxed text-destructive">
            <b className="mb-1 block">No se pudo completar la solicitud</b>
            {error}
          </div>
        )}
      </div>

      <form onSubmit={sendMessage} className="shrink-0 border-t p-3">
        <label htmlFor="depof-ai-message" className="sr-only">Mensaje para Depof AI</label>
        <textarea
          id="depof-ai-message"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Escribe qué quieres crear o editar..."
          rows={3}
          disabled={loading}
          className="w-full resize-none rounded-lg border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        />
        <div className="mt-2 flex justify-end">
          <Button type="submit" size="sm" disabled={!message.trim() || loading}>
            {loading ? "Enviando…" : "Enviar"}
          </Button>
        </div>
      </form>
    </aside>
  );
}
