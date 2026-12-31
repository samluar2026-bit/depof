import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FolderPlus, Link2, LoaderCircle } from "lucide-react";
import { DepofLogo } from "@/components/DepofLogo";
import { SpaceIcon, SPACE_ICONS } from "@/components/SpaceIcon";
import { useUserName } from "@/lib/user";
import { createStarterSpace } from "@/lib/starterSpace";
import { ACTIONS, rememberPendingAction } from "@/lib/depofActions";

// Enlaces de acciones: /accion/crear-espacio?nombre=Mi tienda · /accion/abrir-espacio?id=…
export const Route = createFileRoute("/accion/$tipo")({
  head: () => ({ meta: [{ title: "depof — acción" }, { name: "robots", content: "noindex" }] }),
  component: ActionPage,
});

const DECORATIONS = new Set(["clean", "banner"]);

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
      <div className="depof-card-in w-full max-w-md rounded-xl border bg-card p-6 shadow-lg">
        <Link to="/" className="mb-4 inline-block text-2xl"><DepofLogo /></Link>
        {children}
      </div>
    </main>
  );
}

function ActionPage() {
  const { tipo } = Route.useParams();
  const navigate = useNavigate();
  const { name, ready } = useUserName();
  const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const [spaceName, setSpaceName] = useState(() => (params.get("nombre") ?? params.get("name") ?? "").trim().slice(0, 80));
  const iconParam = params.get("icono") ?? params.get("icon") ?? "none";
  const icon = SPACE_ICONS.some((i) => i.id === iconParam) ? iconParam : "none";
  const decorationParam = params.get("decoracion") ?? "clean";
  const decoration = DECORATIONS.has(decorationParam) ? decorationParam : "clean";
  const hidden = params.get("oculto") === "1" || params.get("oculto") === "true";
  const openId = params.get("id") ?? "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Sin sesión: guarda el enlace para retomarlo justo después de entrar.
  useEffect(() => {
    if (ready && !name && typeof window !== "undefined") rememberPendingAction(window.location.pathname + window.location.search);
  }, [ready, name]);

  useEffect(() => {
    if (ready && name && tipo === "abrir-espacio" && /^[0-9a-f-]{36}$/i.test(openId)) void navigate({ to: "/space/$id", params: { id: openId } });
  }, [ready, name, tipo, openId, navigate]);

  if (!ready) return <Shell><p className="flex items-center gap-2 text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> Abriendo el enlace…</p></Shell>;

  if (!(ACTIONS as readonly string[]).includes(tipo)) return (
    <Shell>
      <h1 className="text-lg font-semibold">Esta acción no existe</h1>
      <p className="mt-2 text-sm text-muted-foreground">Enlaces disponibles:</p>
      <ul className="mt-2 space-y-1 text-sm"><li><code>/accion/crear-espacio?nombre=Mi tienda</code></li><li><code>/accion/abrir-espacio?id=…</code></li></ul>
      <Link to="/" className="mt-4 inline-block text-sm font-semibold text-primary">Ir al inicio</Link>
    </Shell>
  );

  if (!name) return (
    <Shell>
      <h1 className="text-lg font-semibold">Entra para continuar</h1>
      <p className="mt-2 text-sm text-muted-foreground">{tipo === "crear-espacio" ? <>Este enlace crea el espacio <b>«{spaceName || "sin nombre"}»</b>.</> : "Este enlace abre un espacio."} Después de entrar volverás aquí solo.</p>
      <Link to="/" className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">Entrar en depof</Link>
    </Shell>
  );

  if (tipo === "abrir-espacio") return (
    <Shell>
      {/^[0-9a-f-]{36}$/i.test(openId)
        ? <p className="flex items-center gap-2 text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> Abriendo el espacio…</p>
        : <><h1 className="text-lg font-semibold">Falta el espacio</h1><p className="mt-2 text-sm text-muted-foreground">El enlace necesita <code>?id=</code> con el ID del espacio.</p></>}
    </Shell>
  );

  const create = async () => {
    const n = spaceName.trim();
    if (!n || busy) return;
    setBusy(true); setError("");
    try {
      const created = await createStarterSpace(n, name, hidden, icon, decoration);
      await navigate({ to: "/space/$id", params: { id: created.id } });
    } catch (e) {
      setError("No se pudo crear el espacio: " + (e instanceof Error ? e.message : String(e)));
      setBusy(false);
    }
  };

  return (
    <Shell>
      <div className="flex items-center gap-2 text-sm text-muted-foreground"><Link2 className="size-4 text-primary" /> Enlace de acción de depof</div>
      <h1 className="mt-2 text-lg font-semibold">{hidden ? "Crear espacio oculto" : "Crear espacio"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Se creará en tu cuenta <b>{name}</b> con los archivos iniciales.</p>
      <div className="mt-4 flex items-center gap-2">
        {icon !== "none" && <SpaceIcon name={icon} />}
        <input value={spaceName} onChange={(e) => setSpaceName(e.target.value.slice(0, 80))} onKeyDown={(e) => { if (e.key === "Enter") void create(); }}
          aria-label="Nombre del espacio" placeholder="Nombre de tu espacio" autoFocus className="min-w-0 flex-1 rounded-md border bg-input px-3 py-2" />
      </div>
      {error && <p className="mt-3 rounded-md border border-red-500/40 bg-red-500/10 p-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
      <div className="mt-4 flex gap-2">
        <button onClick={() => void create()} disabled={busy || !spaceName.trim()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-60">
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <FolderPlus className="size-4" />}{busy ? "Creando…" : "Crear espacio"}
        </button>
        <Link to="/" className="rounded-md border px-4 py-2 text-sm font-medium">Cancelar</Link>
      </div>
    </Shell>
  );
}
