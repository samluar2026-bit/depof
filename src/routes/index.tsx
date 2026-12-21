import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserName } from "@/lib/user";
import { AiAvatar } from "@/components/AiAvatar";
import { SupportDialog } from "@/components/SupportDialog";

// Primer archivo de cada espacio nuevo: guía de webs. También se crea la carpeta «save».
const STARTER_README = "# Guías de webs\n\nBienvenido a tu espacio de depof. Aquí tienes una guía rápida para crear tu web.\n\n## Archivos principales\n- `index.html`: la página de inicio de tu web. Edítalo para cambiar lo que se ve.\n- `style.css`: los estilos (colores, tamaños, fuentes). Enlázalo con `<link rel=\"stylesheet\" href=\"style.css\">`.\n- `script.js`: la lógica de la web. Enlázalo con `<script src=\"script.js\"></script>`.\n- `save/`: carpeta para guardar archivos de tus webs (copias, imágenes, versiones, recursos).\n\n## Formatos que puedes usar\n- HTML, CSS y JavaScript\n- React (`.jsx` / `.tsx`), Vue (`.vue`), Svelte (`.svelte`) y Preact\n- Python (`.py`) en el navegador\n- Next.js (con `package.json` y la carpeta `pages/` o `app/`)\n\n## Consejos\n1. Empieza por `index.html` y mira la vista previa.\n2. Usa la IA de depof para pedir cambios y revisa antes de aceptarlos.\n3. Guarda copias importantes en la carpeta `save/`.\n4. Cuando esté lista, pulsa **Publicar** para tener tu enlace.\n5. Invita colaboradores si quieres trabajar en equipo.\n\n## Guías útiles\n- HTML: https://developer.mozilla.org/es/docs/Web/HTML\n- CSS: https://developer.mozilla.org/es/docs/Web/CSS\n- JavaScript: https://developer.mozilla.org/es/docs/Web/JavaScript\n- React: https://es.react.dev/learn\n- Next.js: https://nextjs.org/docs\n";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "depof — tu espacio para crear webs" },
    { name: "description", content: "Crea archivos, carpetas y espacios públicos para construir tu web." },
    { property: "og:title", content: "depof" },
    { property: "og:description", content: "Crea archivos, carpetas y espacios públicos para construir tu web." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Index,
});

type Space = { id: string; name: string; owner_name: string; created_at: string };

const HOME_MESSAGES = [
  "Ey, ¿necesitas hacer una web? Pues hazla aquí. Tu idea puede empezar hoy.",
  "¿Tienes una idea en mente, pero no sabes por dónde empezar? Hoy la convertimos en una web.",
  "Tu propia web está más cerca de lo que piensas. No esperes más: empieza a crearla.",
  "¿Y si esa idea que tienes se convierte en tu próxima web? Vamos a construirla.",
  "No necesitas tenerlo todo planeado. Empieza con una idea y dale forma en Depof.",
  "Una página, un proyecto, una idea enorme. Sea lo que sea, puedes empezar aquí.",
  "¿Quieres mostrar tu proyecto al mundo? Crea tu espacio y empieza tu web.",
  "Hoy puede ser el día en que dejes de imaginar tu web y empieces a construirla.",
  "¿Se te ocurrió algo? Escríbelo, organízalo y conviértelo en un proyecto real.",
  "Tu creatividad merece un lugar propio. Empieza tu próxima web en Depof.",
];

function DepofLogo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center font-mono font-bold ${className}`} aria-label="depof">
      <span className="christmas-d relative inline-block">d
        <svg className="christmas-hat" viewBox="0 0 34 25" aria-hidden="true">
          <path d="M5.2 16.2C7.1 8.8 12.7 3.5 21.5 2.5c1.2 5.2 3.9 9.1 8.5 11.8l-2.2 4.2H7.2z" fill="#D93636" stroke="#A91F2B" strokeWidth=".8" strokeLinejoin="round"/>
          <path d="M21.5 2.5c1.2 5.2 3.9 9.1 8.5 11.8l-4.2.9c-3.5-2.4-6.1-6.3-7.1-11.9z" fill="#F05A4A" opacity=".72"/>
          <path d="M5.2 16.2c5.8-2.1 15.4-2.4 24.8-1.9l-2.2 4.2H7.2z" fill="#F7F4EC" stroke="#D8D2C7" strokeWidth=".8"/>
          <path d="M7.2 18.3c5.8-1.6 14.9-1.8 21.8-1.2l-1.2 1.4H7.8z" fill="#FFFFFF" opacity=".8"/>
          <circle cx="30.2" cy="14.1" r="3" fill="#FFFDF7" stroke="#D8D2C7" strokeWidth=".8"/>
        </svg>
      </span>
      <span>epof</span>
    </span>
  );
}

function Index() {
  const { name, ready, save } = useUserName();
  const [input, setInput] = useState("");
  const [nameError, setNameError] = useState("");
  const [checkingName, setCheckingName] = useState(false);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [newSpace, setNewSpace] = useState("");
  const [supportOpen, setSupportOpen] = useState(false);
  const [homeMessage] = useState(() => HOME_MESSAGES[Math.floor(Math.random() * HOME_MESSAGES.length)]);

  const load = async () => {
    const { data } = await supabase.from("spaces").select("*").order("created_at", { ascending: false });
    setSpaces(data ?? []);
  };
  useEffect(() => { if (name) void load(); }, [name]);

  if (!ready) return <div className="min-h-screen bg-background" />;

  const enterWithName = async () => {
    const candidate = input.trim();
    if (!candidate || checkingName) return;
    setCheckingName(true);
    setNameError("");
    try {
      const [spacesResult, membersResult] = await Promise.all([
        supabase.from("spaces").select("owner_name"),
        supabase.from("members").select("user_name"),
      ]);
      if (spacesResult.error || membersResult.error) {
        setNameError("No se pudo comprobar el nombre. Inténtalo de nuevo.");
        return;
      }
      const normalized = candidate.toLocaleLowerCase();
      const nameExists = [
        ...(spacesResult.data ?? []).map((row) => row.owner_name),
        ...(membersResult.data ?? []).map((row) => row.user_name),
      ].some((existingName) => existingName?.trim().toLocaleLowerCase() === normalized);
      if (nameExists) {
        setNameError("Por seguridad, ese nombre ya existe. Intenta con otro.");
        return;
      }
      save(candidate);
    } catch {
      setNameError("No se pudo comprobar el nombre. Inténtalo de nuevo.");
    } finally {
      setCheckingName(false);
    }
  };

  if (!name) return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <form className="w-full max-w-sm rounded-xl border bg-card p-8"
        onSubmit={(e) => { e.preventDefault(); void enterWithName(); }}>
        <h1 className="text-4xl font-bold text-primary"><DepofLogo /></h1>
        <p className="mt-2 text-sm text-muted-foreground">Escribe tu nombre para entrar.</p>
        <input aria-label="Tu nombre" value={input} onChange={(e) => { setInput(e.target.value); setNameError(""); }} placeholder="Tu nombre"
          className="mt-6 w-full rounded-md border bg-input px-3 py-2 text-foreground outline-hidden focus:ring-2 focus:ring-ring" />
        {nameError && <p role="alert" className="mt-2 text-sm text-red-600">{nameError}</p>}
        <button disabled={checkingName || !input.trim()} className="mt-4 w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60">{checkingName ? "Comprobando…" : "Entrar"}</button>
      </form>
    </div>
  );

  const create = async () => {
    if (!newSpace.trim()) return;
    const { data } = await supabase.from("spaces").insert({ name: newSpace.trim(), owner_name: name }).select().single();
    if (data) {
      await supabase.from("files").insert([
        { space_id: data.id, path: "index.html", content: "<h1>Hola desde " + data.name + "</h1>\n<p>Edita este archivo.</p>" },
        { space_id: data.id, path: "readme.md", content: STARTER_README },
      ]);
      await supabase.from("files").insert({ space_id: data.id, path: "save", is_folder: true, version_initialized: false });
    }
    setNewSpace(""); void load();
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="depof-snowfall" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => <span key={i} className="depof-snowfall__flake" />)}
      </div>
      <header className="flex items-center justify-between border-b px-6 py-4">
        <DepofLogo className="text-2xl text-primary" />
        <div className="flex items-center gap-3 text-sm">
          <span className="flex items-center gap-1.5 text-muted-foreground"><AiAvatar name={name} />Hola, {name}</span>
          <button onClick={() => setSupportOpen(true)} className="flex items-center gap-1.5 rounded-md border px-3 py-1">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" /><path d="M12 17h.01" /></svg>
            Soporte
          </button>
          <button onClick={() => save(null)} className="rounded-md border px-3 py-1">Salir</button>
        </div>
      </header>
      <main className="mx-auto max-w-4xl p-6">
        <section className="mb-6 rounded-2xl border border-primary/20 bg-card p-5 shadow-sm sm:p-6" aria-label="Mensaje de inspiración">
          <div className="text-xs font-semibold uppercase tracking-wider text-primary">Una idea para hoy</div>
          <p className="mt-2 text-lg font-semibold leading-relaxed sm:text-xl">{homeMessage}</p>
          <p className="mt-2 text-sm text-muted-foreground">Empieza con una idea. Depof te da un espacio para construirla.</p>
        </section>
        <Link to="/dfof" className="group mb-9 block overflow-hidden rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-emerald-400/15 via-card to-card p-6 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-400/60 hover:shadow-lg sm:p-8">
          <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
            <div className="dfof-mascot-stage shrink-0" aria-hidden="true">
              <svg className="h-full w-full" viewBox="0 0 160 160" role="img">
                <defs>
                  <radialGradient id="dfof-face-green" cx="34%" cy="24%" r="78%">
                    <stop offset="0%" stopColor="#8BFFAA"/>
                    <stop offset="58%" stopColor="#43E879"/>
                    <stop offset="100%" stopColor="#20B957"/>
                  </radialGradient>
                  <linearGradient id="dfof-smile" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FF6575"/>
                    <stop offset="100%" stopColor="#E52F50"/>
                  </linearGradient>
                  <filter id="dfof-face-shadow" x="-30%" y="-30%" width="160%" height="170%">
                    <feDropShadow dx="0" dy="7" stdDeviation="6" floodColor="#087A38" floodOpacity=".2"/>
                  </filter>
                </defs>
                <g filter="url(#dfof-face-shadow)">
                  <path d="M80 13C43 13 16 40 16 78c0 38 27 68 64 68s64-30 64-68C144 40 117 13 80 13Z" fill="url(#dfof-face-green)" stroke="#159447" strokeWidth="3.5"/>
                  <path d="M35 48c9-17 25-26 43-28" fill="none" stroke="#C4FFD2" strokeWidth="5" strokeLinecap="round" opacity=".65"/>
                  <ellipse cx="56" cy="70" rx="8.5" ry="12" fill="#10251A"/>
                  <ellipse cx="104" cy="70" rx="8.5" ry="12" fill="#10251A"/>
                  <circle cx="59" cy="66" r="2.8" fill="#FFFFFF"/>
                  <circle cx="107" cy="66" r="2.8" fill="#FFFFFF"/>
                  <path d="M43 55q12-9 23-2M94 53q11-7 23 2" fill="none" stroke="#167A3E" strokeWidth="4" strokeLinecap="round"/>
                  <ellipse cx="39" cy="91" rx="10" ry="5.5" fill="#FF8290" opacity=".38"/>
                  <ellipse cx="121" cy="91" rx="10" ry="5.5" fill="#FF8290" opacity=".38"/>
                  <path d="M51 91c7 14 18 21 29 21s22-7 29-21c-8 5-18 7-29 7s-21-2-29-7Z" fill="url(#dfof-smile)"/>
                  <path d="M58 96q22 12 44 0" fill="none" stroke="#FFB1B9" strokeWidth="3" strokeLinecap="round" opacity=".8"/>
                </g>
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <div className="inline-flex rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-400">Nuevo agente autónomo</div>
              <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Hoy presentamos DFOF</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">Un agente diseñado para trabajar contigo, organizar tareas y ayudarte a llevar tus proyectos adelante.</p>
              <span className="mt-5 inline-flex items-center rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors group-hover:bg-emerald-600">Conocer DFOF <span className="ml-2" aria-hidden="true">→</span></span>
            </div>
          </div>
        </Link>
        <section className="mb-9 overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card p-6 text-center shadow-sm sm:p-8" aria-labelledby="mcp-announcement-title">
          <div className="mx-auto mb-3 inline-flex items-center rounded-full border border-primary/20 bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
            Novedad en Depof
          </div>
          <h1 id="mcp-announcement-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
            ¡Hemos incorporado conexiones MCP a Depof!
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
            Conecta hoy tu primera IA y trabaja con tus espacios de Depof desde tus asistentes favoritos.
          </p>
          <div className="mx-auto mt-6 flex max-w-2xl flex-wrap items-center justify-center gap-2.5" aria-label="Asistentes de IA compatibles con conexiones MCP">
            {[
              { name: "ChatGPT", domain: "chatgpt.com" },
              { name: "Gemini", domain: "gemini.google.com" },
              { name: "Claude", domain: "claude.ai" },
              { name: "Cursor", domain: "cursor.com" },
              { name: "Copilot", domain: "copilot.microsoft.com" },
              { name: "Perplexity", domain: "perplexity.ai" },
              { name: "Zapia", domain: "zapia.com" },
            ].map((ai) => (
              <span key={ai.name} className="inline-flex min-w-28 items-center justify-center gap-2 rounded-xl border bg-background px-4 py-3 text-sm font-semibold tracking-tight text-foreground shadow-xs">
                <img
                  src={`https://www.google.com/s2/favicons?domain=${ai.domain}&sz=64`}
                  alt=""
                  width="24"
                  height="24"
                  loading="lazy"
                  className="h-6 w-6 shrink-0 object-contain"
                />
                {ai.name}
              </span>
            ))}
          </div>
          <p className="mt-5 text-sm text-muted-foreground">
            Empieza a conectar tus herramientas y descubre nuevas formas de trabajar.
          </p>
          <a
            href="https://depofmcp.lovable.app"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Abrir Depof MCP
            <svg className="ml-2 h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M7 17 17 7M7 7h10v10" />
            </svg>
          </a>
        </section>
        <h2 className="text-xl font-semibold">Crea tu espacio</h2>
        <div className="mt-3 flex gap-2">
          <input aria-label="Nombre del espacio" value={newSpace} onChange={(e) => setNewSpace(e.target.value)} placeholder="Nombre de tu espacio"
            className="flex-1 rounded-md border bg-input px-3 py-2" />
          <button onClick={create} className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">Crear espacio</button>
        </div>
        <h2 className="mt-10 text-xl font-semibold">Espacios públicos</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {spaces.map((s) => (
            <Link key={s.id} to="/space/$id" params={{ id: s.id }} className="rounded-lg border bg-card p-4 hover:border-primary">
              <div className="font-mono font-semibold">{s.name}</div>
              <div className="flex items-center gap-1 text-sm text-muted-foreground"><AiAvatar name={s.owner_name} size={14} />de {s.owner_name}{s.owner_name === name ? " (tú)" : ""}</div>
            </Link>
          ))}
          {spaces.length === 0 && <p className="text-muted-foreground">Aún no hay espacios.</p>}
        </div>
      </main>
      <SupportDialog open={supportOpen} onClose={() => setSupportOpen(false)} />
    </div>
  );
}
