import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUp, CheckCircle2, Code2, FolderKanban, ListTodo, Search, Sparkles, Workflow } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/dfof")({
  head: () => ({ meta: [{ title: "DFOF — agente de trabajo | depof" }, { name: "description", content: "Conoce el agente autónomo de trabajo de Depof." }] }),
  component: DfofPage,
});

const capabilities = [
  { icon: ListTodo, title: "Organizar tareas", detail: "Convertir objetivos en pasos claros y ordenados." },
  { icon: FolderKanban, title: "Trabajar en proyectos", detail: "Ayudarte a planificar y dar seguimiento al trabajo." },
  { icon: Search, title: "Investigar y analizar", detail: "Reunir información y preparar conclusiones." },
  { icon: Code2, title: "Ayudar con código", detail: "Revisar archivos y proponer cambios con cuidado." },
  { icon: Workflow, title: "Ejecutar flujos de trabajo", detail: "Coordinar tareas de varios pasos de forma autónoma." },
  { icon: CheckCircle2, title: "Comprobar resultados", detail: "Revisar lo realizado y señalar lo que falta." },
];

function DfofPage() {
  const [message, setMessage] = useState("");
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="flex h-16 items-center border-b px-4 sm:px-7">
        <Link to="/" className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Volver a Depof
        </Link>
        <div className="ml-auto flex items-center gap-2 text-sm font-semibold">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-500 text-white">D</span>
          DFOF <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-400">Agente de trabajo</span>
        </div>
      </header>

      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="flex min-h-[calc(100vh-4rem)] flex-col border-b lg:border-b-0 lg:border-r">
          <div className="flex-1 px-5 py-10 sm:px-10 sm:py-14">
            <div className="mx-auto max-w-2xl">
              <div className="mb-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-3xl">✳</div>
              <p className="text-sm font-semibold text-emerald-400">Tu espacio de trabajo</p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Trabajar con DFOF</h1>
              <p className="mt-3 max-w-xl text-base leading-7 text-muted-foreground">Un agente pensado para ayudarte a avanzar. Cuéntale qué quieres conseguir y podrá organizar el trabajo, analizarlo y preparar los siguientes pasos.</p>
              <div className="mt-9 rounded-2xl border bg-card p-5 shadow-sm">
                <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-emerald-400"/> ¿Qué puedes hacer con DFOF?</div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {capabilities.map(({ icon: Icon, title, detail }) => (
                    <div key={title} className="rounded-xl border bg-background/60 p-3.5">
                      <Icon className="h-5 w-5 text-emerald-400"/>
                      <h2 className="mt-2 text-sm font-semibold">{title}</h2>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm leading-6 text-muted-foreground">
                <span className="font-semibold text-foreground">Primera versión de DFOF.</span> Esta pantalla presenta sus capacidades. La conexión con el modelo y la ejecución autónoma se añadirán en una siguiente fase.
              </div>
            </div>
          </div>
          <form className="border-t bg-card/60 p-4 sm:p-6" onSubmit={(event) => event.preventDefault()}>
            <div className="mx-auto flex max-w-2xl items-end gap-2 rounded-2xl border bg-background p-2 shadow-sm">
              <textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={1} placeholder="Describe el trabajo que quieres hacer..." className="max-h-36 min-h-11 flex-1 resize-y bg-transparent px-3 py-3 text-sm outline-none placeholder:text-muted-foreground" aria-label="Mensaje para DFOF" />
              <button type="submit" disabled={!message.trim()} aria-label="Enviar mensaje (próximamente)" title="La conexión estará disponible próximamente" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500 text-white opacity-60 disabled:cursor-not-allowed">
                <ArrowUp className="h-5 w-5"/>
              </button>
            </div>
            <p className="mx-auto mt-2 max-w-2xl text-center text-xs text-muted-foreground">El chat estará conectado al agente en la siguiente fase.</p>
          </form>
        </section>
        <aside className="hidden p-6 lg:block">
          <div className="rounded-2xl border bg-card p-5">
            <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-emerald-400"/> DFOF puede ayudarte a</div>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              <li>• Planificar proyectos</li><li>• Desglosar tareas complejas</li><li>• Analizar archivos e información</li><li>• Coordinar procesos por etapas</li><li>• Revisar el resultado final</li>
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}
