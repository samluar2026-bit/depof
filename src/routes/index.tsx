import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { DEPOF_DB_KEY, DEPOF_DB_REST } from "@/lib/depofDb";
import { useUserName } from "@/lib/user";
import { AiAvatar } from "@/components/AiAvatar";
import { DefHolidayLogo } from "@/components/DefHolidayLogo";
import { DepofLogo } from "@/components/DepofLogo";
import { SupportDialog } from "@/components/SupportDialog";
import { TinyFishIntro } from "@/components/TinyFishIntro";
import { DepofGatewayDialog } from "@/components/DepofGatewayDialog";
import { GatewayIcon } from "@/components/GatewayIcon";
import { latestSeoFor, type SpaceSeo } from "@/lib/depofSeo";
import { createStarterSpace, hiddenSpaceIds } from "@/lib/starterSpace";
import { LicensesDialog } from "@/components/LicensesDialog";
import { Crown, ScrollText, Trophy, BrainCircuit, Gamepad2, ShoppingBag, MessageCircle, Video, Smartphone, Code2, Users, Activity, Clock3, LoaderCircle } from "lucide-react";
import { useDepofPlan } from "@/lib/depofPlan";
import { DpsBar, PlansScreen } from "@/components/plans/PlansScreen";
import { TopWorldScreen } from "@/components/plans/TopWorldScreen";
import { ChristmasGiftDialog } from "@/components/ChristmasGiftDialog";
import { getLocalWebVersion } from "@/lib/localWebVersion";
import { finishGoogleEntry, isAutomatedClient, startGoogleEntry, takenNames } from "@/lib/depofEntry";
import { isNameClaimed } from "@/lib/depofIdentity.functions";
import { resolveUserName } from "@/lib/user";
import { RenameSpaceDialog } from "@/components/RenameSpaceDialog";
import { PencilLine, Lock, Unlock, Trash2, EyeOff } from "lucide-react";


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

type Space = { id: string; name: string; owner_name: string; created_at: string; domain?: string | null; web_version?: number | string | null; is_private?: boolean };

type SpaceCodeFile = { space_id: string; path: string; content: string; is_folder: boolean };
type SpaceActivity = { id?: string; at: string; user?: string; action?: string; path?: string; detail?: string };
type SpaceLiveStats = { people: number; active: boolean; startedAt: number | null; lastAt: number | null; user: string; action: string };
type MaintenanceState = { is_active: boolean; message: string; started_at: string; ends_at: string };

function elapsedLabel(startedAt: number, now: number) {
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  return String(Math.floor(seconds / 60)) + " min " + String(seconds % 60) + " s";
}

function analyzePublicSpaceFiles(files: SpaceCodeFile[]): Record<string, string[]> {
  const source = new Map<string, string>();
  for (const file of files) {
    if (file.is_folder) continue;
    const path = file.path.toLocaleLowerCase();
    if (!/\.(html?|[cm]?js|jsx|tsx?|css|json|vue|svelte)$/.test(path)) continue;
    const current = source.get(file.space_id) ?? "";
    source.set(file.space_id, (current + "\n" + path + "\n" + (file.content ?? "").slice(0, 250_000)).slice(0, 1_000_000));
  }
  const result: Record<string, string[]> = {};
  for (const [spaceId, raw] of source) {
    const code = raw.toLocaleLowerCase();
    const tags: string[] = [];
    if (/openai|chatgpt|anthropic|claude|gemini|groq|ollama|huggingface|generative ai|artificial intelligence|\bllm\b|chatbot|inteligencia artificial/.test(code)) tags.push("IA");
    if (/phaser|three\.js|pixi\.js|matter\.js|rapier|game\.loop|requestanimationframe|<canvas/.test(code)) tags.push("Juegos");
    if (/stripe|checkout|shopping.?cart|add.?to.?cart|product.?price|carrito|pasarela de pago/.test(code)) tags.push("Tienda");
    if (/websocket|socket\.io|supabase\.channel|realtime|chat.?message|mensajes/.test(code)) tags.push("Chat");
    if (/<(audio|video)\b|howler|hls\.js|mediastream|getusermedia/.test(code)) tags.push("Multimedia");
    if (/serviceworker|service-worker|manifest\.json|webmanifest|beforeinstallprompt/.test(code)) tags.push("PWA");
    if (/fetch\s*\(|axios|graphql|trpc|\/api\//.test(code)) tags.push("API");
    result[spaceId] = tags.length ? tags : ["Web"];
  }
  return result;
}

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

function Index() {
  const { name, ready, save, error: accountError } = useUserName();
  const [input, setInput] = useState("");
  const [nameError, setNameError] = useState("");
  const [checkingName, setCheckingName] = useState(false);
  const [automated, setAutomated] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [maintenance, setMaintenance] = useState<MaintenanceState | null>(null);
  const [maintenanceLoaded, setMaintenanceLoaded] = useState(false);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [renaming, setRenaming] = useState<Space | null>(null);
  const [deletingSpaceId, setDeletingSpaceId] = useState<string | null>(null);
  const isMine = (s: Space) => !!name && s.owner_name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase() === name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  const [spaceSearch, setSpaceSearch] = useState("");
  const [spaceTags, setSpaceTags] = useState<Record<string, string[]>>({});
  const [spaceLiveStats, setSpaceLiveStats] = useState<Record<string, SpaceLiveStats>>({});
  const [liveClock, setLiveClock] = useState(Date.now());
  const [seoBySpace, setSeoBySpace] = useState<Record<string, SpaceSeo>>({});
  const [newSpace, setNewSpace] = useState("");
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [hiddenMode, setHiddenMode] = useState(() => typeof window !== "undefined" && localStorage.getItem("depof:modo-oculto") === "1");
  const toggleHiddenMode = () => setHiddenMode((on) => { const next = !on; try { localStorage.setItem("depof:modo-oculto", next ? "1" : "0"); } catch { /* sin almacenamiento */ } return next; });
  const [supportOpen, setSupportOpen] = useState(false);
  const [licensesOpen, setLicensesOpen] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  const [topOpen, setTopOpen] = useState(false);
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const christmasGiftDismissKey = name ? `depof:christmas-gift-dismissed:${name.toLocaleLowerCase()}` : "";
  const [christmasGiftOpen, setChristmasGiftOpen] = useState(() =>
    typeof window !== "undefined" && (!christmasGiftDismissKey || localStorage.getItem(christmasGiftDismissKey) !== "1")
  );
  const dismissChristmasGift = () => {
    if (christmasGiftDismissKey) localStorage.setItem(christmasGiftDismissKey, "1");
    setChristmasGiftOpen(false);
  };
  useEffect(() => {
    if (!christmasGiftDismissKey) return;
    setChristmasGiftOpen(localStorage.getItem(christmasGiftDismissKey) !== "1");
  }, [christmasGiftDismissKey]);
  const plan = useDepofPlan(name);
  const [homeMessage] = useState(() => HOME_MESSAGES[Math.floor(Math.random() * HOME_MESSAGES.length)]);
  const [systemId, setSystemId] = useState<string | null>(null);
  useEffect(() => {
    if (!name) { setSystemId(null); return; }
    const key = `depof-system-id:${name.trim().toLocaleLowerCase()}`;
    let id = localStorage.getItem(key);
    if (!id) {
      const bytes = new Uint8Array(6);
      if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
      localStorage.setItem(key, id);
    }
    setSystemId(id);
  }, [name]);


  const load = async () => {
    const { data } = await supabase.from("spaces").select("*").order("created_at", { ascending: false });
    const loadedSpaces = (data ?? []).map((row) => ({ ...row, web_version: getLocalWebVersion(row.id, row.web_version) })) as Space[];
    setSpaces(loadedSpaces);
    void hiddenSpaceIds().then(setHiddenIds).catch(() => {});
    void latestSeoFor(loadedSpaces.map((row) => row.id)).then(setSeoBySpace).catch(() => {});
    const publishedIds = loadedSpaces.filter((row) => !!row.domain).map((row) => row.id);
    setSpaceTags({});
    if (publishedIds.length) {
      void (async () => {
        try {
          const collected: SpaceCodeFile[] = [];
          for (let offset = 0; ; offset += 500) {
            const { data: batch, error } = await supabase.from("files").select("space_id, path, content, is_folder").in("space_id", publishedIds).eq("is_folder", false).not("path", "like", ".depof/publicaciones/%").or("path.ilike.%.html,path.ilike.%.htm,path.ilike.%.js,path.ilike.%.jsx,path.ilike.%.ts,path.ilike.%.tsx,path.ilike.%.css,path.ilike.%.json,path.ilike.%.vue,path.ilike.%.svelte").order("path").range(offset, offset + 499);
            if (error) throw error;
            const rows = (batch ?? []) as SpaceCodeFile[];
            collected.push(...rows);
            if (rows.length < 500) break;
          }
          setSpaceTags(analyzePublicSpaceFiles(collected));
        } catch { setSpaceTags({}); }
      })();
    }
  };
  useEffect(() => { if (name) void load(); }, [name]);

  useEffect(() => {
    const timer = window.setInterval(() => setLiveClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const refreshMaintenance = async () => {
      try {
        const response = await fetch(`${DEPOF_DB_REST}/depof_maintenance?select=is_active,message,started_at,ends_at&id=eq.1`, {
          headers: { apikey: DEPOF_DB_KEY },
        });
        if (!response.ok) throw new Error("No se pudo consultar el estado de mantenimiento.");
        const rows = await response.json() as MaintenanceState[];
        if (!cancelled) setMaintenance(rows[0] ?? null);
      } catch {
        if (!cancelled) setMaintenance(null);
      } finally {
        if (!cancelled) setMaintenanceLoaded(true);
      }
    };
    void refreshMaintenance();
    const timer = window.setInterval(() => void refreshMaintenance(), 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!spaces.length) { setSpaceLiveStats({}); return; }
    let cancelled = false;
    const allIds = spaces.map((space) => space.id);
    const publishedIds = spaces.filter((space) => !!space.domain).map((space) => space.id);
    const refreshLiveStats = async () => {
      const [membersResult, activityResult] = await Promise.all([
        supabase.from("members").select("space_id, user_name, status").in("space_id", allIds),
        publishedIds.length
          ? supabase.from("files").select("space_id, content").in("space_id", publishedIds).eq("path", ".depof/actividad.json")
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (cancelled) return;
      const peopleBySpace = new Map<string, Set<string>>();
      for (const space of spaces) peopleBySpace.set(space.id, new Set([space.owner_name.toLocaleLowerCase()]));
      for (const member of membersResult.data ?? []) {
        if (member.status !== "approved") continue;
        const people = peopleBySpace.get(member.space_id);
        if (people) people.add(member.user_name.toLocaleLowerCase());
      }
      const activityBySpace = new Map<string, SpaceActivity[]>();
      for (const row of activityResult.data ?? []) {
        try {
          const parsed = JSON.parse(row.content ?? "[]");
          if (Array.isArray(parsed)) activityBySpace.set(row.space_id, parsed.filter((entry): entry is SpaceActivity => !!entry && typeof entry.at === "string" && Number.isFinite(Date.parse(entry.at))));
        } catch { /* Registro de actividad inválido: no se muestra como actividad. */ }
      }
      const now = Date.now();
      const next: Record<string, SpaceLiveStats> = {};
      for (const space of spaces) {
        const events = (activityBySpace.get(space.id) ?? []).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
        const latest = events[events.length - 1];
        const lastAt = latest ? Date.parse(latest.at) : null;
        const active = lastAt !== null && now - lastAt <= 5 * 60 * 1000;
        let startedAt = lastAt;
        if (active && lastAt !== null) {
          let newerAt = lastAt;
          for (let i = events.length - 2; i >= 0; i--) {
            const previousEvent = events[i];
            if (!previousEvent) break;
            const previousAt = Date.parse(previousEvent.at);
            if (newerAt - previousAt > 10 * 60 * 1000 || now - previousAt > 30 * 60 * 1000) break;
            startedAt = previousAt;
            newerAt = previousAt;
          }
        }
        next[space.id] = {
          people: peopleBySpace.get(space.id)?.size ?? 1,
          active,
          startedAt: active ? startedAt : null,
          lastAt,
          user: latest?.user ?? "",
          action: latest?.action ?? "",
        };
      }
      setSpaceLiveStats(next);
    };
    void refreshLiveStats();
    const timer = window.setInterval(() => { void refreshLiveStats(); }, 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [spaces]);
  useEffect(() => {
    if (!name) return;
    const timer = setInterval(() => {
      void supabase.from("spaces").select("id, web_version").then(({ data }) => {
        if (!data) return;
        const versions = new Map(data.map((row) => [row.id, getLocalWebVersion(row.id, row.web_version)]));
        setSpaces((current) => current.map((item) => versions.has(item.id) ? { ...item, web_version: versions.get(item.id) } : item));
      });
    }, 10000);
    return () => clearInterval(timer);
  }, [name]);

  useEffect(() => { setAutomated(isAutomatedClient()); }, []);
  useEffect(() => {
    let pending = false;
    try { pending = !!sessionStorage.getItem("depof-entry-google-pending"); } catch { /* */ }
    if (!pending) return;
    setGoogleBusy(true);
    void finishGoogleEntry()
      .then((ok) => (ok ? resolveUserName(true) : null))
      .catch((e) => setNameError(e instanceof Error ? e.message : "No se pudo entrar con Google."))
      .finally(() => setGoogleBusy(false));
  }, []);

  if (!ready) return <div className="min-h-screen bg-background" />;

  if (!name && !maintenanceLoaded) return (
    <div className="flex min-h-screen items-center justify-center bg-background" aria-label="Comprobando el estado del servicio">
      <LoaderCircle className="size-9 animate-spin text-primary" />
    </div>
  );

  const maintenanceRemaining = maintenance?.is_active
    ? Math.max(0, Math.ceil((Date.parse(maintenance.ends_at) - liveClock) / 1000))
    : 0;
  const maintenanceTime = `${String(Math.floor(maintenanceRemaining / 60)).padStart(2, "0")}:${String(maintenanceRemaining % 60).padStart(2, "0")}`;

  if (!name && maintenance?.is_active && maintenanceRemaining > 0) return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <section className="w-full max-w-md rounded-xl border bg-card px-8 py-10 text-center shadow-sm">
        <LoaderCircle className="mx-auto mb-6 size-12 animate-spin text-primary" aria-hidden="true" />
        <h1 className="text-3xl font-bold text-foreground">En mantenimiento</h1>
        <p className="mt-4 text-base text-muted-foreground">{maintenance.message}</p>
        <p className="mt-7 text-sm text-muted-foreground">Tiempo estimado para terminar</p>
        <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-foreground">{maintenanceTime}</p>
        <p className="mt-3 text-xs text-muted-foreground">La estimación es aproximada. Esta pantalla se actualizará automáticamente.</p>
      </section>
    </main>
  );

  const enterWithGoogle = async () => {
    if (googleBusy) return;
    setGoogleBusy(true);
    setNameError("");
    try {
      const ok = await startGoogleEntry();
      if (!ok) return; // se fue a Google; al volver termina solo
      await resolveUserName(true);
    } catch (e) {
      setNameError(e instanceof Error ? e.message : "No se pudo entrar con Google.");
    }
    setGoogleBusy(false);
  };

  const enterWithName = async () => {
    const candidate = input.trim();
    if (!candidate || checkingName) return;
    setCheckingName(true);
    setNameError("");
    try {
      const taken = await takenNames();
      if (taken.has(candidate.toLocaleLowerCase())) {
        setNameError("Por seguridad, ese nombre ya existe. Intenta con otro.");
        return;
      }
      const { claimed } = await isNameClaimed({ data: { name: candidate } });
      if (claimed) {
        setNameError("Ese nombre pertenece a una cuenta. Entra con Google.");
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
      <TinyFishIntro />
      <form className="w-full max-w-sm rounded-xl border bg-card p-8"
        onSubmit={(e) => { e.preventDefault(); void enterWithName(); }}>
        <h2 className="mb-5 text-center text-2xl font-bold leading-tight text-primary sm:text-3xl">¡Te deseamos una feliz Navidad! ¡Feliz Navidad para todos! ¡Feliz Navidad 🎄!!!</h2>
        <h1 className="text-4xl font-bold text-primary"><DepofLogo /></h1>
        <p className="mt-2 text-sm text-muted-foreground">Entra con tu cuenta de Google. Tu nombre y tus espacios quedan ligados a tu cuenta.</p>
        <button type="button" onClick={() => void enterWithGoogle()} disabled={googleBusy}
          className="mt-6 flex w-full items-center justify-center gap-3 rounded-md border border-[#dadce0] bg-white px-4 py-2 text-sm font-medium text-[#3c4043] shadow-sm hover:bg-[#f8f9fa] disabled:opacity-60">
          <svg viewBox="0 0 48 48" className="size-[18px]" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          {googleBusy ? "Conectando con Google…" : "Continuar con Google"}
        </button>
        {(nameError || accountError) && <p role="alert" className="mt-2 text-sm text-red-600">{nameError || accountError}</p>}
        {automated && (
          <>
            <p className="mt-6 text-sm text-muted-foreground">Detectamos un navegador automatizado (bot o IA). Puedes entrar con un nombre que no sea de ninguna cuenta.</p>
            <input aria-label="Tu nombre" value={input} onChange={(e) => { setInput(e.target.value); setNameError(""); }} placeholder="Nombre del bot o IA"
              className="mt-3 w-full rounded-md border bg-input px-3 py-2 text-foreground outline-hidden focus:ring-2 focus:ring-ring" />
            <button disabled={checkingName || !input.trim()} className="mt-3 w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60">{checkingName ? "Comprobando…" : "Entrar con nombre"}</button>
          </>
        )}
      </form>
    </div>
  );

  const deleteSpace = async (space: Space) => {
    if (!isMine(space) || deletingSpaceId) return;
    if (!window.confirm(`¿Eliminar el espacio "${space.name}"? Esta acción no se puede deshacer.`)) return;
    setDeletingSpaceId(space.id);
    try {
      const { data, error } = await supabase.from("spaces").delete()
        .eq("id", space.id)
        .eq("owner_name", space.owner_name)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("No se pudo confirmar que el espacio se haya eliminado. Comprueba que siga siendo tuyo.");
      setSpaces((current) => current.filter((item) => item.id !== space.id));
    } catch (error) {
      alert("No se pudo eliminar el espacio: " + (error instanceof Error ? error.message : "Error desconocido."));
    } finally {
      setDeletingSpaceId(null);
    }
  };

  const create = async () => {
    if (!newSpace.trim()) return;
    try { await createStarterSpace(newSpace.trim(), name, hiddenMode); } catch { /* El listado se recarga igualmente. */ }
    setNewSpace(""); void load(); void plan.refresh();
  };

  const matchesSearch = (s: Space) => { const q = spaceSearch.trim().toLocaleLowerCase(); return !q || s.name.toLocaleLowerCase().includes(q) || s.owner_name.toLocaleLowerCase().includes(q); };
  // Los espacios ocultos no salen nunca en la lista normal; solo su creador los ve en «Espacios ocultos».
  const visibleSpaces = spaces.filter((s) => !hiddenIds.has(s.id) && (!s.is_private || isMine(s)) && matchesSearch(s));
  const myHiddenSpaces = spaces.filter((s) => hiddenIds.has(s.id) && isMine(s) && matchesSearch(s));
  const renderSpaceCard = (s: Space) => (
            <div key={s.id} className="relative">
            <Link to="/space/$id" params={{ id: s.id }} className="block h-full rounded-lg border bg-card p-4 hover:border-primary">
              <div className={`break-words font-mono font-semibold${isMine(s) ? " pr-20" : ""}`}>{s.name}</div>
              {s.is_private && <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400"><Lock className="size-3" />Privado</span>}
              {!s.is_private && <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">Público</span>}
              <div className="flex items-center gap-1 text-sm text-muted-foreground"><AiAvatar name={s.owner_name} size={14} />de {s.owner_name}{s.owner_name === name ? " (tú)" : ""}</div>
              <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Users className="size-3.5" /><span>{spaceLiveStats[s.id]?.people ?? 1} {spaceLiveStats[s.id]?.people === 1 ? "persona" : "personas"}</span></div>
              <span className="mt-2 inline-flex w-fit items-center rounded-md border border-primary/20 bg-primary/5 px-2 py-1 text-xs font-medium tabular-nums text-primary">Versión {Number(s.web_version ?? 1).toFixed(2)}</span>
              {(() => { const seo = seoBySpace[s.id]; return seo && (
                <div className="mt-3 flex gap-3 border-t pt-3">
                  {seo.images[0] && <img src={seo.images[0]} alt="" loading="lazy" className="size-16 shrink-0 rounded-md object-cover" />}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{seo.title}</p>
                    {seo.description && <p className="line-clamp-2 text-xs text-muted-foreground">{seo.description}</p>}
                    {seo.images.length > 1 && <div className="mt-1.5 flex gap-1">{seo.images.slice(1).map((src, i) => <img key={i} src={src} alt="" loading="lazy" className="size-7 rounded object-cover" />)}</div>}
                  </div>
                </div>
              ); })()}
              {!!s.domain && <div className="mt-3 flex flex-wrap gap-1.5 border-t pt-3" aria-label="Etiquetas detectadas en el código">{(spaceTags[s.id] ?? []).map((tag) => <span key={tag} className="inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-xs font-medium">{tag === "IA" ? <BrainCircuit className="size-3.5" /> : tag === "Juegos" ? <Gamepad2 className="size-3.5" /> : tag === "Tienda" ? <ShoppingBag className="size-3.5" /> : tag === "Chat" ? <MessageCircle className="size-3.5" /> : tag === "Multimedia" ? <Video className="size-3.5" /> : tag === "PWA" ? <Smartphone className="size-3.5" /> : <Code2 className="size-3.5" />}{tag}</span>)}</div>}
            </Link>
            {isMine(s) && (
              <>
                <button type="button" onClick={async () => { const next = !s.is_private; const { error } = await supabase.from("spaces").update({ is_private: next }).eq("id", s.id).eq("owner_name", s.owner_name); if (error) { alert("No se pudo cambiar la privacidad: " + error.message); return; } setSpaces((current) => current.map((item) => item.id === s.id ? { ...item, is_private: next } : item)); }} title={s.is_private ? "Hacer público" : "Hacer privado"} aria-label={s.is_private ? "Hacer público" : "Hacer privado"} className="absolute right-2 top-2 inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground">
                  {s.is_private ? <Lock className="size-5" /> : <Unlock className="size-5" />}
                </button>
                <button type="button" onClick={() => setRenaming(s)} title="Renombrar" aria-label={`Renombrar ${s.name}`} className="absolute right-11 top-2 inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"><PencilLine className="size-5" /></button>
                <button type="button" onClick={() => void deleteSpace(s)} disabled={deletingSpaceId === s.id || deletingSpaceId !== null} title="Eliminar espacio" aria-label={`Eliminar espacio ${s.name}`} className="absolute right-20 top-2 inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"><Trash2 className="size-5" /></button>
              </>
            )}
            </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TinyFishIntro />
      <div className="depof-snowfall" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => <span key={i} className="depof-snowfall__flake" />)}
      </div>
      <header className="relative isolate flex flex-wrap items-center justify-between gap-4 border-b px-4 py-4 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:-z-10 before:h-28 before:bg-[radial-gradient(ellipse_at_top,rgba(74,222,128,0.10),transparent_70%)] sm:px-6">
        <DepofLogo className="shrink-0 text-xl text-primary sm:text-2xl" />
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-3 text-sm">
          <div className="flex min-w-0 max-w-full flex-col items-end gap-0.5">
            <span className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5 break-words text-right text-muted-foreground"><AiAvatar name={name} />Hola, {name}</span>
            {systemId && <span className="break-all text-right font-mono text-xs text-muted-foreground">{name.trim().toLocaleLowerCase()}@depof_{systemId}.bit</span>}
          </div>
          <button onClick={() => setPlansOpen(true)} className="flex items-center gap-1.5 rounded-md border border-primary/40 px-3 py-1 text-primary" aria-label="Planes">
            <Crown className="size-[15px]" aria-hidden="true" />
            <span className="hidden sm:inline">Planes</span>
          </button>
          <button onClick={() => setTopOpen(true)} className="flex items-center gap-1.5 rounded-md border border-yellow-400/40 px-3 py-1 text-yellow-300" aria-label="TOP en el Mundo">
            <Trophy className="size-[15px]" aria-hidden="true" />
            <span className="hidden sm:inline">TOP en el Mundo</span>
          </button>
          <button onClick={() => setGatewayOpen(true)} className="flex items-center gap-1.5 rounded-md border border-primary/40 px-3 py-1" aria-label="Ver modelos de Depof Gateway" title="Ver modelos de Depof Gateway">
            <GatewayIcon className="size-[15px] text-primary" />
            <span className="hidden sm:inline">Ver modelos de Depof Gateway</span>
          </button>
          <button onClick={() => setLicensesOpen(true)} className="flex items-center gap-1.5 rounded-md border px-3 py-1" aria-label="Depof Licenses">
            <ScrollText className="size-[15px]" aria-hidden="true" />
            <span className="hidden sm:inline">Depof Licenses</span>
          </button>
          <button onClick={() => setSupportOpen(true)} className="flex items-center gap-1.5 rounded-md border px-3 py-1">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" /><path d="M12 17h.01" /></svg>
            Soporte
          </button>
          <button onClick={() => save(null)} className="rounded-md border px-3 py-1">Salir</button>
        </div>
      </header>
      <main className="mx-auto max-w-4xl p-6">
        <DpsBar plan={plan} onOpen={() => setPlansOpen(true)} />
        {christmasGiftOpen && <ChristmasGiftDialog onClose={dismissChristmasGift} />}
        <section className="def-hero relative mb-6 overflow-hidden rounded-3xl border border-yellow-400/25 bg-[radial-gradient(120%_140%_at_50%_0%,rgba(250,204,21,0.16),transparent_60%)] bg-card p-6 text-center shadow-sm sm:p-9" aria-labelledby="def-announcement-title">
          <div className="def-hero__glow" aria-hidden="true" />
          <DefHolidayLogo aria-label="Def, el agente de Depof" className="def-hero__logo relative mx-auto size-24 drop-shadow-[0_10px_30px_rgba(250,204,21,0.35)] sm:size-28" />
          <div className="relative mx-auto mt-4 inline-flex items-center rounded-full border border-yellow-400/30 bg-background/70 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-yellow-300">
            Nuevo agente
          </div>
          <h2 id="def-announcement-title" className="relative mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl">
            ¡Hemos hecho a Def, tu agente de Depof!
          </h2>
          <p className="relative mx-auto mt-3 max-w-2xl text-sm leading-6 text-white/75 sm:text-base">
            Def trabaja contigo con más desarrollo: revisa tus espacios, crea espacios nuevos, edita, renombra y publica tus archivos, siempre pidiéndote autorización antes de tocar algo importante.
          </p>
          <Link to="/def" className="def-hero__enter relative mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 px-6 py-3 text-sm font-bold text-black shadow-[0_8px_30px_rgba(250,204,21,0.35)] transition-transform hover:-translate-y-0.5 hover:bg-yellow-300 active:translate-y-0">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><path d="m10 17 5-5-5-5" /><path d="M15 12H3" />
            </svg>
            Entrar
          </Link>
        </section>
        <section className="mb-6 rounded-2xl border border-primary/20 bg-card p-5 shadow-sm sm:p-6" aria-label="Mensaje de inspiración">
          <div className="text-xs font-semibold uppercase tracking-wider text-primary">Una idea para hoy</div>
          <p className="mt-2 text-lg font-semibold leading-relaxed sm:text-xl">{homeMessage} {name}{systemId && <> <span className="break-all font-mono text-sm text-muted-foreground">{name.trim().toLocaleLowerCase()}@depof_{systemId}.bit</span></>}</p>
          <p className="mt-2 text-sm text-muted-foreground">Empieza con una idea. Depof te da un espacio para construirla.</p>
        </section>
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">{hiddenMode ? "Crea tu espacio oculto" : "Crea tu espacio"}</h2>
          <button type="button" onClick={toggleHiddenMode} aria-pressed={hiddenMode} title={hiddenMode ? "Desactivar modo oculto" : "Activar modo oculto"}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition ${hiddenMode ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
            <EyeOff className="size-4" aria-hidden="true" />Oculta
          </button>
        </div>
        {hiddenMode && <p className="mt-1 text-sm text-muted-foreground">Modo oculto activado: los espacios que crees solo los verás tú, aquí abajo en «Espacios ocultos».</p>}
        <div className="mt-3 flex gap-2">
          <input aria-label="Nombre del espacio" value={newSpace} onChange={(e) => setNewSpace(e.target.value)} placeholder={hiddenMode ? "Nombre de tu espacio oculto" : "Nombre de tu espacio"}
            className="flex-1 rounded-md border bg-input px-3 py-2" />
          <button onClick={create} className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">{hiddenMode ? "Crear espacio oculto" : "Crear espacio"}</button>
        </div>
        {(() => {
          const activeSpaces = spaces.filter((space) => space.domain && spaceLiveStats[space.id]?.active);
          const longestSession = activeSpaces
            .map((space) => ({ space, stats: spaceLiveStats[space.id] }))
            .filter((entry): entry is { space: Space; stats: SpaceLiveStats } => !!entry.stats && entry.stats.startedAt !== null)
            .sort((a, b) => (a.stats.startedAt ?? 0) - (b.stats.startedAt ?? 0))[0];
          return (
            <section className="mt-8 rounded-xl border bg-card p-4" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold"><Activity className="size-5 text-primary" />Construcción en tiempo real</div>
                <span className={activeSpaces.length ? "inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400" : "inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"}>
                  <span className={activeSpaces.length ? "size-2 rounded-full bg-emerald-500" : "size-2 rounded-full bg-muted-foreground"} />
                  {activeSpaces.length ? "Hay actividad" : "Sin actividad reciente"}
                </span>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="text-sm text-muted-foreground">Espacios con actividad</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{activeSpaces.length}</p>
                </div>
                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Clock3 className="size-4" />Tiempo de actividad continua</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{longestSession?.stats.startedAt ? elapsedLabel(longestSession.stats.startedAt, liveClock) : "0 min 0 s"}</p>
                  {longestSession && <p className="mt-1 truncate text-xs text-muted-foreground">{longestSession.space.name}{longestSession.stats.user ? " · " + longestSession.stats.user : ""}{longestSession.stats.action ? " · " + longestSession.stats.action : ""}</p>}
                </div>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Detecta acciones registradas al crear, editar, importar, borrar o restaurar archivos. Se actualiza automáticamente cada 5 segundos.</p>
            </section>
          );
        })()}
        {hiddenMode ? (
          <>
            <h2 className="mt-10 flex items-center gap-2 text-xl font-semibold"><EyeOff className="size-5 text-primary" />Espacios ocultos</h2>
            <div className="mt-3">
              <input aria-label="Buscar espacios ocultos" value={spaceSearch} onChange={(e) => setSpaceSearch(e.target.value)} placeholder="Buscar tus espacios ocultos..." className="w-full rounded-md border bg-input px-3 py-2" />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {myHiddenSpaces.map(renderSpaceCard)}
              {myHiddenSpaces.length === 0 && <p className="text-muted-foreground sm:col-span-2">No tienes espacios ocultos todavía. Crea uno arriba: solo lo verás tú.</p>}
              {renaming && <RenameSpaceDialog open spaceId={renaming.id} currentName={renaming.name} userName={name ?? ""} onClose={() => setRenaming(null)}
                onRenamed={(newName) => setSpaces((current) => current.map((item) => item.id === renaming.id ? { ...item, name: newName } : item))} />}
            </div>
          </>
        ) : (<>
        <h2 className="mt-10 text-xl font-semibold">Espacios públicos</h2>
        <div className="mt-3">
          <input aria-label="Buscar espacios" value={spaceSearch} onChange={(e) => setSpaceSearch(e.target.value)} placeholder="Buscar espacios por nombre..." className="w-full rounded-md border bg-input px-3 py-2" />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {visibleSpaces.map(renderSpaceCard)}
          {spaces.length === 0 && <p className="text-muted-foreground">Aún no hay espacios.</p>}
          {renaming && <RenameSpaceDialog open spaceId={renaming.id} currentName={renaming.name} userName={name ?? ""} onClose={() => setRenaming(null)}
            onRenamed={(newName) => setSpaces((current) => current.map((item) => item.id === renaming.id ? { ...item, name: newName } : item))} />}
          {spaces.length > 0 && visibleSpaces.length === 0 && <p className="text-muted-foreground">No se encontraron espacios con ese nombre.</p>}
        </div>
        </>)}
      </main>
      {plansOpen && <PlansScreen plan={plan} onClose={() => setPlansOpen(false)} onOpenTop={() => { setPlansOpen(false); setTopOpen(true); }} />}
      {topOpen && <TopWorldScreen userName={name} onClose={() => { setTopOpen(false); void plan.refresh(); }} />}
      <SupportDialog open={supportOpen} onClose={() => setSupportOpen(false)} />
      <DepofGatewayDialog open={gatewayOpen} onClose={() => setGatewayOpen(false)} />
      <LicensesDialog open={licensesOpen} userName={name} onClose={() => setLicensesOpen(false)} />
    </div>
  );
}
