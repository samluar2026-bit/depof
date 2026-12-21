import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { hasApiKey } from "@/lib/secrets.functions";
import type { FormEvent, KeyboardEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserName } from "@/lib/user";

export const Route = createFileRoute("/dfof")({
  head: () => ({ meta: [{ title: "DFOF — agente de trabajo | depof" }, { name: "description", content: "Conoce el agente autónomo de trabajo de Depof." }] }),
  component: DfofPage,
});

type ChatMessage = { role: "user" | "assistant"; content: string };

const AI_PROXY_URL = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-ai-proxy";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh";
const MODEL = "openai/gpt-oss-20b";

const capabilities = [
  { title: "Organizar tareas", detail: "Convertir objetivos en pasos claros y ordenados." },
  { title: "Trabajar en proyectos", detail: "Ayudarte a planificar y dar seguimiento al trabajo." },
  { title: "Investigar y analizar", detail: "Reunir información y preparar conclusiones." },
  { title: "Ayudar con código", detail: "Revisar archivos y proponer cambios con cuidado." },
  { title: "Ejecutar flujos de trabajo", detail: "Coordinar tareas de varios pasos de forma autónoma." },
  { title: "Comprobar resultados", detail: "Revisar lo realizado y señalar lo que falta." },
];

function DfofPage() {
  const { name, ready } = useUserName();
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [spaceId, setSpaceId] = useState("");
  const [spaceName, setSpaceName] = useState("");
  const [spaceOptions, setSpaceOptions] = useState<{ id: string; name: string; hasKey: boolean }[]>([]);
  const [apiKeySaved, setApiKeySaved] = useState(false);
  const [spaceLoading, setSpaceLoading] = useState(true);
  const checkApiKey = useServerFn(hasApiKey);
  const [spaceError, setSpaceError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ready) return;
    if (!name) {
      setSpaceLoading(false);
      setSpaceError("Inicia sesión en Depof para usar DFOF.");
      return;
    }

    let active = true;
    const resolveSpace = async () => {
      setSpaceLoading(true);
      setSpaceError("");
      const requestedId = new URLSearchParams(window.location.search).get("spaceId");
      const { data, error: lookupError } = await supabase
        .from("spaces")
        .select("id, name")
        .eq("owner_name", name)
        .order("created_at", { ascending: false });

      if (!active) return;
      if (lookupError) {
        setSpaceError("No se pudieron cargar tus espacios de Depof.");
        setSpaceLoading(false);
        return;
      }

      const ownedSpaces = data ?? [];
      if (!ownedSpaces.length) {
        setSpaceError("Primero crea un espacio en Depof para conectar la API Key.");
        setSpaceLoading(false);
        return;
      }

      const checkedSpaces = await Promise.all(ownedSpaces.map(async (space) => {
        try {
          const result = await checkApiKey({ data: { spaceId: space.id, owner: name, name: "GROQ_API_KEY" } });
          return { ...space, hasKey: result.saved };
        } catch {
          return { ...space, hasKey: false };
        }
      }));
      if (!active) return;

      setSpaceOptions(checkedSpaces);
      const requested = requestedId ? checkedSpaces.find((space) => space.id === requestedId) : undefined;
      const selected = (requested?.hasKey ? requested : undefined)
        ?? checkedSpaces.find((space) => space.hasKey)
        ?? requested
        ?? checkedSpaces[0];

      setSpaceId(selected.id);
      setSpaceName(selected.name);
      setApiKeySaved(selected.hasKey);
      if (!selected.hasKey) {
        setSpaceError("No se encontró GROQ_API_KEY en tus espacios. Selecciona el espacio donde guardaste la clave o guárdala desde Base de datos → API Key.");
      }
      setSpaceLoading(false);
    };

    void resolveSpace();
    return () => { active = false; };
  }, [name, ready, checkApiKey]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = message.trim();
    if (!value || loading || !spaceId || !apiKeySaved) return;

    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: value }];
    setMessages(nextMessages);
    setMessage("");
    setError("");
    setLoading(true);

    try {
      const response = await fetch(AI_PROXY_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({
          spaceId,
          provider: "groq",
          keyName: "GROQ_API_KEY",
          model: MODEL,
          messages: [
            {
              role: "system",
              content: "Eres DFOF, el agente de trabajo de Depof. Responde en español, con claridad y de forma directa. Ayuda a organizar tareas, analizar información, planificar proyectos y explicar código. No afirmes que ejecutaste acciones, modificaste archivos o verificaste resultados si no tienes herramientas para hacerlo. Si una tarea requiere acceso a un espacio o herramienta que no tienes, dilo claramente y explica qué falta.",
            },
            ...nextMessages.slice(-12),
          ],
          max_tokens: 1200,
          temperature: 0.4,
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof data?.error === "string" ? data.error : `El proxy respondió con el estado ${response.status}.`);
      }
      const answer = data?.choices?.[0]?.message?.content;
      if (typeof answer !== "string" || !answer.trim()) {
        throw new Error("El modelo no devolvió una respuesta.");
      }
      setMessages((current) => [...current, { role: "assistant", content: answer.trim() }]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo conectar con DFOF.");
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="flex h-16 items-center border-b px-4 sm:px-7">
        <Link to="/" className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
          Volver a Depof
        </Link>
        <div className="ml-auto flex items-center gap-2 text-sm font-semibold">
          DFOF <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-400">Agente de trabajo</span>
        </div>
      </header>

      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="flex min-h-[calc(100vh-4rem)] flex-col border-b lg:border-b-0 lg:border-r">
          <div className="flex-1 px-5 py-8 sm:px-10 sm:py-10">
            <div className="mx-auto max-w-2xl">
              <p className="text-sm font-semibold text-emerald-400">Tu espacio de trabajo</p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Trabajar con DFOF</h1>
              <p className="mt-3 max-w-xl text-base leading-7 text-muted-foreground">Un agente pensado para ayudarte a avanzar. Cuéntale qué quieres conseguir y podrá organizar el trabajo, analizarlo y preparar los siguientes pasos.</p>

              <div className="mt-7 rounded-2xl border bg-card p-5 shadow-sm">
                <div className="text-sm font-semibold">¿Qué puedes hacer con DFOF?</div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {capabilities.map(({ title, detail }) => (
                    <div key={title} className="rounded-xl border bg-background/60 p-3.5">
                      <h2 className="text-sm font-semibold">{title}</h2>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-7 overflow-hidden rounded-2xl border bg-card shadow-sm">
                <div className="border-b px-4 py-3">
                  <h2 className="text-sm font-semibold">Conversación con DFOF</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <label htmlFor="dfof-space" className="text-xs text-muted-foreground">Espacio:</label>
                    <select
                      id="dfof-space"
                      value={spaceId}
                      disabled={spaceLoading || loading}
                      onChange={(event) => {
                        const selected = spaceOptions.find((space) => space.id === event.target.value);
                        if (!selected) return;
                        setSpaceId(selected.id);
                        setSpaceName(selected.name);
                        setApiKeySaved(selected.hasKey);
                        setError("");
                        setSpaceError(selected.hasKey ? "" : "Este espacio no tiene GROQ_API_KEY guardada.");
                      }}
                      className="max-w-full rounded-md border bg-background px-2 py-1 text-xs"
                    >
                      {spaceOptions.map((space) => (
                        <option key={space.id} value={space.id}>{space.name}{space.hasKey ? " · API Key lista" : " · Sin API Key"}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="max-h-[52vh] min-h-52 space-y-4 overflow-y-auto p-4" aria-live="polite">
                  {messages.length === 0 && (
                    <div className="max-w-[90%] rounded-xl border bg-background px-4 py-3 text-sm leading-6">
                      Soy DFOF. Cuéntame qué necesitas organizar, analizar o resolver.
                    </div>
                  )}
                  {messages.map((item, index) => (
                    <div key={index} className={item.role === "user"
                      ? "ml-auto max-w-[90%] rounded-xl bg-emerald-600 px-4 py-3 text-sm leading-6 text-white"
                      : "mr-auto max-w-[90%] rounded-xl border bg-background px-4 py-3 text-sm leading-6"}>
                      <p className="whitespace-pre-wrap break-words">{item.content}</p>
                    </div>
                  ))}
                  {loading && (
                    <div className="mr-auto rounded-xl border bg-background px-4 py-3 text-sm text-muted-foreground">
                      DFOF está preparando una respuesta…
                    </div>
                  )}
                  <div ref={bottomRef} />
                </div>
                {(spaceError || error) && (
                  <div className="mx-4 mb-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" role="alert">
                    {error || spaceError}
                  </div>
                )}
                <form onSubmit={(event) => void sendMessage(event)} className="border-t bg-card/60 p-3">
                  <div className="flex items-end gap-2 rounded-xl border bg-background p-2">
                    <textarea
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      onKeyDown={handleKeyDown}
                      rows={2}
                      placeholder="Escribe un mensaje para DFOF…"
                      className="max-h-36 min-h-11 flex-1 resize-y bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground"
                      aria-label="Mensaje para DFOF"
                      disabled={spaceLoading || !spaceId || !apiKeySaved || loading}
                    />
                    <button
                      type="submit"
                      disabled={!message.trim() || !spaceId || !apiKeySaved || spaceLoading || loading}
                      className="shrink-0 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {loading ? "Enviando…" : "Enviar"}
                    </button>
                  </div>
                  <p className="mt-2 text-center text-xs text-muted-foreground">Enter para enviar · Shift + Enter para nueva línea</p>
                </form>
              </div>
            </div>
          </div>
        </section>

        <aside className="hidden p-6 lg:block">
          <div className="rounded-2xl border bg-card p-5">
            <div className="text-sm font-semibold">DFOF puede ayudarte a</div>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              <li>• Planificar proyectos</li><li>• Desglosar tareas complejas</li><li>• Analizar archivos e información</li><li>• Coordinar procesos por etapas</li><li>• Revisar el resultado final</li>
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}
