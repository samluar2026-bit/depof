import { createFileRoute, Link } from "@tanstack/react-router";
import { DepofHatWheel, DepofLoadFailed, type DepofLoadError } from "@/components/DepofHat";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/depof-client";
import { accountAccessToken, resolveUserName, useUserName } from "@/lib/user";
import { AutoApproveToggle } from "@/components/AutoApproveToggle";
import { emailSignIn, emailSignUp } from "@/lib/depofEntry";
import { identityRename } from "@/lib/depofIdentityDb";
import { AiAvatar, aiKind } from "@/components/AiAvatar";
import { DefHolidayLogo } from "@/components/DefHolidayLogo";
import { DepofLogo } from "@/components/DepofLogo";
import { SupportDialog } from "@/components/SupportDialog";
import { TinyFishIntro } from "@/components/TinyFishIntro";
import { DepofGatewayDialog } from "@/components/DepofGatewayDialog";
import { GatewayIcon } from "@/components/GatewayIcon";
import { CorsDialog, CorsIcon } from "@/components/CorsDialog";
import { DepofBrowser } from "@/components/browser/DepofBrowser";
import { DepofBrowserIcon } from "@/components/browser/DepofBrowserIcon";
import { latestSeoFor, type SpaceSeo } from "@/lib/depofSeo";
import { createStarterSpace, hiddenSpaceIds } from "@/lib/starterSpace";
import { LicensesDialog } from "@/components/LicensesDialog";
import { SpaceLicenseDialog } from "@/components/SpaceLicenseDialog";
import { Crown, ScrollText, Trophy, BrainCircuit, Gamepad2, ShoppingBag, MessageCircle, Video, Smartphone, Code2, Users, Activity, Clock3, LoaderCircle, GitCommit, UserRound } from "lucide-react";
import { useDepofPlan } from "@/lib/depofPlan";
import { DpsBar, PlansScreen } from "@/components/plans/PlansScreen";
import { TopWorldScreen } from "@/components/plans/TopWorldScreen";
import { ChristmasGiftDialog } from "@/components/ChristmasGiftDialog";
import { CommitsDialog } from "@/components/CommitsDialog";
import { DepofNewsToggle } from "@/components/DepofNewsToggle";
import { VideoWebsitesDialog } from "@/components/VideoWebsitesDialog";
import { UsersDialog } from "@/components/UsersDialog";
import { RenameSpaceDialog } from "@/components/RenameSpaceDialog";
import { ChristmasGarland } from "@/components/christmas/ChristmasGarland";
import { PencilLine, Lock, Unlock, Trash2, EyeOff, Share2 } from "lucide-react";
import { SpaceIcon, SPACE_ICONS } from "@/components/SpaceIcon";
import { ShareSpaceDialog } from "@/components/ShareSpaceDialog";
import { DuoAskDialog, DuoCardButton, DuoOwnerInbox, DuoTopNotice, useDuoCollab } from "@/components/duo/DuoHeart";
import { Heart, Link2, Check } from "lucide-react";
import { createSpaceLink, takePendingAction } from "@/lib/depofActions";
import { AccountAccessPanel } from "@/components/AccountAccessPanel";
import { PublishTemplateDialog } from "@/components/PublishTemplateDialog";
import { TemplatesIcon } from "@/components/TemplatesDialog";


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

type Space = { id: string; name: string; owner_name: string; created_at: string; domain?: string | null; web_version?: number | string | null; is_private?: boolean; icon?: string; decoration?: string; logo?: string };

// Punto de color de la etiqueta principal, como el lenguaje en GitHub.
const TAG_DOT: Record<string, string> = { IA: "#a371f7", Juegos: "#f1e05a", Tienda: "#3fb950", Chat: "#58a6ff", Multimedia: "#f778ba", PWA: "#2f81f7" };
const createdAgo = (iso: string) => {
  const d = Math.max(0, (Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (!Number.isFinite(d)) return "";
  if (d < 1) return "hoy";
  if (d < 2) return "ayer";
  if (d < 30) return `hace ${Math.floor(d)} días`;
  if (d < 365) { const m = Math.floor(d / 30); return `hace ${m} ${m === 1 ? "mes" : "meses"}`; }
  const y = Math.floor(d / 365); return `hace ${y} ${y === 1 ? "año" : "años"}`;
};

type SpaceCodeFile = { space_id: string; path: string; content: string; is_folder: boolean };
type SpaceActivity = { id?: string; at: string; user?: string; action?: string; path?: string; detail?: string };
type SpaceLiveStats = { people: number; active: boolean; startedAt: number | null; lastAt: number | null; user: string; action: string };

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
    if (/\bphaser\b|\bpixi\.js\b|\bmatter\.js\b|\brapier\b|\bgame\.loop\b|\bgame\.scene\b|\brequestanimationframe\s*\(/.test(code) || (/<canvas\b/.test(code) && /\b(score|level|player|enemy|collision|keydown|keyup|game.?loop)\b/.test(code))) tags.push("Juegos");
    if (/stripe|checkout|shopping.?cart|add.?to.?cart|product.?price|carrito|pasarela de pago/.test(code)) tags.push("Tienda");
    if (/\bwebsocket\b|\bsocket\.io\b|\bsupabase\.channel\s*\(|\bnew\s+websocket\s*\(|\bchat.?message\b/.test(code)) tags.push("Chat");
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



const SPACE_TIPS = [
  "¿Tu web necesita reglas para bots y agentes? Crea un AGENT.md.",
  "Tu espacio, pruébalo. ¡Te encantará! ✓",
  "Organiza tus archivos en carpetas para tener tu proyecto en orden.",
  "Prueba tu web antes de compartirla con otras personas.",
  "Pon nombres claros a tus archivos para encontrarlos fácilmente.",
  "Usa HTML para estructurar tu página y CSS para darle estilo.",
  "Añade JavaScript para que tu web pueda responder a las acciones.",
  "Empieza con una versión sencilla y mejora tu proyecto poco a poco.",
  "Revisa tu página desde el móvil y también desde una pantalla grande.",
  "Guarda los cambios de tu proyecto mientras lo construyes.",
  "Comparte tu espacio público cuando esté listo para que otros lo visiten.",
  "Una buena idea puede empezar con una sola página.",
];

function RotatingSpaceTip() {
  const [tipIndex, setTipIndex] = useState(() => Math.floor(Math.random() * SPACE_TIPS.length));
  const [visibleCount, setVisibleCount] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const message = SPACE_TIPS[tipIndex] ?? "";

  useEffect(() => {
    let delay = 65;
    if (!deleting && visibleCount === message.length) delay = 3200;
    else if (deleting) delay = 38;
    if (deleting && visibleCount === 0) delay = 500;

    const timer = window.setTimeout(() => {
      if (!deleting && visibleCount < message.length) {
        setVisibleCount((count) => count + 1);
      } else if (!deleting) {
        setDeleting(true);
      } else if (visibleCount > 0) {
        setVisibleCount((count) => count - 1);
      } else {
        setTipIndex((current) => (current + 1 + Math.floor(Math.random() * (SPACE_TIPS.length - 1))) % SPACE_TIPS.length);
        setDeleting(false);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [deleting, message.length, visibleCount]);

  return (
    <p className="mt-2 min-h-5 text-xs text-muted-foreground/75 sm:text-sm" aria-live="polite">
      <span className="mr-2 font-semibold uppercase tracking-wider opacity-70">TIP</span>
      <span>{message.slice(0, visibleCount)}</span>
      <span className="ml-0.5 inline-block animate-pulse opacity-70" aria-hidden="true">|</span>
      {tipIndex === 1 && visibleCount === message.length && (
        <span className="ml-1 inline-flex items-center align-middle" aria-label="corazón rojo">
          <Heart className="size-3.5 fill-red-500 text-red-500" />
        </span>
      )}
    </p>
  );
}

function DecorationMark({ name, className = "size-5" }: { name: string; className?: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" {...common}>
      {name === "pastel" && <g><circle cx="16" cy="8" r="4" /><circle cx="23" cy="13" r="4" /><circle cx="20" cy="22" r="4" /><circle cx="12" cy="22" r="4" /><circle cx="9" cy="13" r="4" /><circle cx="16" cy="16" r="3" /></g>}
      {name === "geometric" && <g><path d="M8 16 16 5 24 16 16 27Z" /><path d="M16 5v22M8 16h16" /><path d="m23 7 5 5-5 5-5-5Z" /></g>}
      {name === "glass" && <g><circle cx="13" cy="16" r="9" /><circle cx="20" cy="12" r="7" /><path d="M9 11c2-3 5-4 8-3" /></g>}
      {name === "sticker" && <path d="m16 3 3.8 8 8.7 1.2-6.3 6.1 1.5 8.7-7.7-4.1-7.7 4.1 1.5-8.7-6.3-6.1 8.7-1.2Z" />}
      {name === "sparkle" && <g><path d="M16 3 19 13 29 16 19 19 16 29 13 19 3 16 13 13Z" /><path d="m26 3 1.2 3.8L31 8l-3.8 1.2L26 13l-1.2-3.8L21 8l3.8-1.2Z" /></g>}
      {name === "banner" && <path d="M5 7h22v15l-5-3-6 5-6-5-5 3Z" />}
      {name === "christmas" && <g><path d="m16 3-7 9h4l-6 8h7v7h4v-7h7l-6-8h4Z" /><path d="M25 4v5m-2.5-2.5h5" /></g>}
      {name === "newyear2027" && <g><path d="M16 16 6 6m10 10 0-13m0 13L27 6m-11 10 10 10m-10-10v13m0-13L5 26" /><circle cx="16" cy="16" r="3" /><path d="m6 2 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" /></g>}
    </svg>
  );
}

function Index() {
  const { name, displayName, email: accountEmail, ready, save, error: accountError } = useUserName();
  const [editNameOpen, setEditNameOpen] = useState(false);
  const [editNameValue, setEditNameValue] = useState("");
  const [editNameError, setEditNameError] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [userIcon, setUserIcon] = useState("none");
  const [introVisible, setIntroVisible] = useState(false);
  const [introClosing, setIntroClosing] = useState(false);
  const [introDotVisible, setIntroDotVisible] = useState(false);
  useEffect(() => { if (ready) { setIntroVisible(true); setIntroDotVisible(Math.random() < 0.5); } }, [ready]);
  // Enlace de acción abierto sin sesión (/accion/...): se retoma en cuanto la persona entra.
  useEffect(() => { if (ready && name) { const pending = takePendingAction(); if (pending) window.location.assign(pending); } }, [ready, name]);
  const [actionLinkCopied, setActionLinkCopied] = useState(false);
  useEffect(() => {
    if (!name) { setUserIcon("none"); return; }
    let pendingIcon: string | null = null;
    try { pendingIcon = sessionStorage.getItem("depof-pending-icon"); sessionStorage.removeItem("depof-pending-icon"); } catch { /* */ }
    if (pendingIcon) { localStorage.setItem(`depof-user-icon:${name.trim().toLocaleLowerCase()}`, pendingIcon); setUserIcon(pendingIcon); return; }
    setUserIcon(localStorage.getItem(`depof-user-icon:${name.trim().toLocaleLowerCase()}`) ?? "none");
  }, [name]);
  useEffect(() => {
    if (!name) return;
    const userKey = name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
    void (supabase as any).from("depof_user_profiles").upsert({ user_key: userKey, user_name: name.trim(), icon: userIcon, updated_at: new Date().toISOString() }, { onConflict: "user_key" });
  }, [name, userIcon]);
  const [nameError, setNameError] = useState("");
  const [checkingName, setCheckingName] = useState(false);
  const [authMode, setAuthMode] = useState<"in" | "up">("in");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authNotice, setAuthNotice] = useState("");
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [spacesLoading, setSpacesLoading] = useState(true);
  const [loadError, setLoadError] = useState<DepofLoadError | null>(null);
  const [createError, setCreateError] = useState<DepofLoadError | null>(null);
  const [renaming, setRenaming] = useState<Space | null>(null);
  const [deletingSpaceId, setDeletingSpaceId] = useState<string | null>(null);
  const [sharingSpace, setSharingSpace] = useState<Space | null>(null);
  const [licenseSpace, setLicenseSpace] = useState<Space | null>(null);
  const [duoAsk, setDuoAsk] = useState<Space | null>(null);
  const [duoNotice, setDuoNotice] = useState("");
  const isMine = (s: Space) => !!name && s.owner_name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase() === name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  const [spaceSearch, setSpaceSearch] = useState("");
  const [spaceSort, setSpaceSort] = useState<"recientes" | "nombre" | "personas" | "mios">("recientes");
  const [spaceTags, setSpaceTags] = useState<Record<string, string[]>>({});
  const [spaceLiveStats, setSpaceLiveStats] = useState<Record<string, SpaceLiveStats>>({});
  const [liveClock, setLiveClock] = useState(Date.now());
  const [seoBySpace, setSeoBySpace] = useState<Record<string, SpaceSeo>>({});
  const newSpaceRef = useRef<HTMLInputElement>(null);
  const [creatingSpace, setCreatingSpace] = useState(false);
  const [newSpaceIcon, setNewSpaceIcon] = useState("none");
  const [newSpaceDecoration, setNewSpaceDecoration] = useState("clean");
  const [newSpaceLogo, setNewSpaceLogo] = useState("");
  const [logoDraft, setLogoDraft] = useState("");
  const [logoZoom, setLogoZoom] = useState(1);
  const [logoEditorOpen, setLogoEditorOpen] = useState(false);
  const logoFileRef = useRef<HTMLInputElement>(null);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [hiddenMode, setHiddenMode] = useState(() => typeof window !== "undefined" && localStorage.getItem("depof:modo-oculto") === "1");
  const toggleHiddenMode = () => setHiddenMode((on) => { const next = !on; try { localStorage.setItem("depof:modo-oculto", next ? "1" : "0"); } catch { /* sin almacenamiento */ } return next; });
  const [supportOpen, setSupportOpen] = useState(false);
  const [licensesOpen, setLicensesOpen] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  const [topOpen, setTopOpen] = useState(false);
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [corsOpen, setCorsOpen] = useState(false);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [publishTemplateOpen, setPublishTemplateOpen] = useState(false);
  const [commitsOpen, setCommitsOpen] = useState(false);
  const [videosOpen, setVideosOpen] = useState(false);
  const [usersOpen, setUsersOpen] = useState(false);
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
  const duo = useDuoCollab(name, spaces);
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
    try { await loadSpaces(); } catch (error) {
      // Error real (red, permisos…): se muestra abajo con su código en vez de dejar la lista vacía.
      const e = error as { code?: string; status?: number; message?: string; name?: string };
      setLoadError({ code: String(e?.code ?? e?.status ?? e?.name ?? "desconocido"), message: e?.message || String(error) });
      setSpacesLoading(false);
    }
  };
  const loadSpaces = async () => {
    setSpacesLoading(true);
    const { data, error } = await supabase.from("spaces").select("*").order("created_at", { ascending: false });
    if (error) {
      setLoadError({ code: error.code || "sin código", message: error.message || "No se pudieron cargar los espacios." });
      // Conserva los espacios ya cargados: un fallo al actualizar no debe vaciar la lista.
      setSpacesLoading(false);
      return;
    }
    setLoadError(null);
    const loadedSpaces = (data ?? []) as Space[];
    if (loadedSpaces.length) {
      const { data: iconRows } = await supabase.from("files").select("space_id, content")
        .in("space_id", loadedSpaces.map((row) => row.id)).eq("path", ".depof/icon.json");
      const { data: logoRows } = await supabase.from("files").select("space_id, content")
        .in("space_id", loadedSpaces.map((row) => row.id)).eq("path", ".depof/logo.json");
      const logos = new Map<string, string>();
      for (const row of logoRows ?? []) {
        try { const parsed = JSON.parse(row.content ?? ""); if (typeof parsed?.dataUrl === "string" && parsed.dataUrl.startsWith("data:image/")) logos.set(row.space_id, parsed.dataUrl); } catch { /* logo inválido */ }
      }
      const metadata = new Map<string, { icon?: string; decoration?: string }>();
      for (const row of iconRows ?? []) {
        try {
          const raw = row.content ?? "";
          const parsed = JSON.parse(raw);
          const icon = typeof parsed === "string" ? parsed : parsed?.icon;
          const decoration = typeof parsed === "object" && parsed !== null ? parsed.decoration : undefined;
          metadata.set(row.space_id, { icon, decoration });
        } catch {
          if (SPACE_ICONS.some((item) => item.id === row.content)) metadata.set(row.space_id, { icon: row.content });
        }
      }
      for (const space of loadedSpaces) {
        const saved = metadata.get(space.id);
        if (typeof saved?.icon === "string" && SPACE_ICONS.some((item) => item.id === saved.icon)) space.icon = saved.icon;
        else delete space.icon;
        space.decoration = typeof saved?.decoration === "string" ? saved.decoration : "clean";
        space.logo = logos.get(space.id);
      }
    }
    setSpaces(loadedSpaces);
    setSpacesLoading(false);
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
        const versions = new Map(data.map((row) => [row.id, row.web_version]));
        setSpaces((current) => current.map((item) => versions.has(item.id) ? { ...item, web_version: versions.get(item.id) } : item));
      });
    }, 10000);
    return () => clearInterval(timer);
  }, [name]);

  if (!ready) return <div className="min-h-screen bg-background" />;

  // Entrada con correo y contraseña (cuenta real en el Supabase "Depof").
  const enterWithEmail = async () => {
    const normalizedEmail = authEmail.trim();
    if (checkingName || !normalizedEmail || authPassword.length < 6) return;
    if (!/^[^@\s]+@depof\.bit$/i.test(normalizedEmail)) {
      setNameError("Usa un correo de Depof con el formato nombre@depof.bit.");
      return;
    }
    setCheckingName(true);
    setNameError(""); setAuthNotice("");
    try { if (userIcon !== "none") sessionStorage.setItem("depof-pending-icon", userIcon); else sessionStorage.removeItem("depof-pending-icon"); } catch { /* */ }
    try {
      if (authMode === "in") await emailSignIn(authEmail, authPassword);
      else if (!(await emailSignUp(authEmail, authPassword))) { setAuthNotice("Te enviamos un correo para confirmar tu cuenta. Ábrelo y luego inicia sesión."); return; }
      const detectedAi = aiKind(normalizedEmail);
      if (detectedAi) {
        const token = await accountAccessToken();
        if (token) {
          try { await identityRename(token, detectedAi === "openai" ? "chatgpt" : detectedAi); } catch { /* Un nombre ya ocupado no debe bloquear el inicio de sesión. */ }
        }
      }
      await resolveUserName(true);
    } catch (e) {
      setNameError(e instanceof Error ? e.message : "No se pudo entrar.");
    } finally {
      setCheckingName(false);
    }
  };

  const openEditName = () => {
    setEditNameValue(name ?? "");
    setEditNameError("");
    setEditNameOpen(true);
  };

  const confirmEditName = async () => {
    const candidate = editNameValue.normalize("NFC").trim().replace(/\s+/g, " ");
    if (name && /@depof\.bit$/i.test(name)) { setEditNameError("Tu cuenta comparte nombre con otras, así que de momento no se puede cambiar el nombre."); return; }
    if (!candidate) { setEditNameError("Escribe un nombre."); return; }
    if (candidate.length > 32) { setEditNameError("El nombre no puede superar 32 caracteres."); return; }
    if (candidate.toLocaleLowerCase() === (name ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase()) {
      setEditNameOpen(false);
      return;
    }
    if (!window.confirm(`¿Confirmas cambiar tu nombre de "${name}" a "${candidate}"? Tus permisos se conservarán.`)) return;
    setSavingName(true);
    setEditNameError("");
    try {
      const normalized = candidate.toLocaleLowerCase();
      const [spacesTaken, membersTaken] = await Promise.all([
        supabase.from("spaces").select("id").ilike("owner_name", candidate).limit(1),
        supabase.from("members").select("space_id").ilike("user_name", candidate).limit(1),
      ]);
      if (spacesTaken.error) throw spacesTaken.error;
      if (membersTaken.error) throw membersTaken.error;
      if ((spacesTaken.data?.length ?? 0) > 0 || (membersTaken.data?.length ?? 0) > 0) {
        setEditNameError("Ese nombre ya está en uso. Elige otro.");
        return;
      }
      const previous = name ?? "";
      const token = await accountAccessToken();
      if (token) await identityRename(token, candidate);
      const undoAccount = async () => { if (token) await identityRename(token, previous).catch(() => {}); };
      const { error: membersError } = await supabase.from("members").update({ user_name: candidate }).ilike("user_name", previous);
      if (membersError) { await undoAccount(); throw membersError; }
      const { error: spacesError } = await supabase.from("spaces").update({ owner_name: candidate }).ilike("owner_name", previous);
      if (spacesError) {
        await supabase.from("members").update({ user_name: previous }).ilike("user_name", candidate);
        await undoAccount();
        throw spacesError;
      }
      const oldIconKey = `depof-user-icon:${previous.trim().toLocaleLowerCase()}`;
      const newIconKey = `depof-user-icon:${normalized}`;
      const storedIcon = localStorage.getItem(oldIconKey);
      if (storedIcon !== null) localStorage.setItem(newIconKey, storedIcon);
      if (token) await resolveUserName(true); else save(candidate);
      setEditNameOpen(false);
      void load();
    } catch (error) {
      setEditNameError("No se pudo actualizar el nombre y conservar los permisos: " + (error instanceof Error ? error.message : "Error desconocido."));
    } finally {
      setSavingName(false);
    }
  };

  if (introVisible) {
    const avatarName = displayName ?? name ?? accountEmail ?? "";
    const avatarInitial = avatarName.trim().charAt(0).toLocaleUpperCase() || "D";
    const avatarHue = Array.from(avatarName || "depof").reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 0);
    const knownAi = aiKind(avatarName);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-8 text-center text-foreground">
        <div className={`depof-welcome-card flex w-full max-w-lg flex-col items-center rounded-xl border border-border bg-card px-5 py-8 shadow-lg sm:px-8 ${introClosing ? "is-closing" : ""}`}>
          <div className="relative mb-6 flex size-20 items-center justify-center rounded-xl border border-border bg-muted shadow-sm">
            {knownAi ? <AiAvatar name={avatarName} size={54} /> : <div className="flex size-[54px] items-center justify-center rounded-lg text-3xl font-bold text-white shadow-inner" style={{ background: `hsl(${avatarHue} 58% 42%)` }}>{avatarInitial}</div>}
            {introDotVisible && <span className="absolute -right-1 -top-1 size-4 rounded-full border-[3px] border-card bg-primary animate-pulse" aria-label="Estado activo" />}
          </div>
          <h1 className="max-w-md text-2xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
            La Mejor Forma De Trabajar En Webs Empresariales y Aprender Software
          </h1>
          <section aria-label="Edad recomendada" className="mt-6 flex w-full max-w-sm items-center gap-3 rounded-xl border border-emerald-300/70 bg-emerald-50 px-4 py-3 text-left shadow-sm dark:border-emerald-700/60 dark:bg-emerald-950/40">
            <span className="grid size-12 shrink-0 place-items-center rounded-lg border border-emerald-300 bg-emerald-100 text-lg font-extrabold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-900 dark:text-emerald-200">13+</span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-emerald-900 dark:text-emerald-200">13+ años</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-emerald-800 dark:text-emerald-300">Edad recomendada para entrar y usar Depof.</span>
            </span>
          </section>
          <button type="button" onClick={() => { setIntroClosing(true); window.setTimeout(() => setIntroVisible(false), 300); }} className="mt-7 min-w-36 rounded-lg bg-primary px-7 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            Entrar
          </button>
          <p className="mt-6 text-xs text-muted-foreground">Depof · Lo seguiremos mejorando.</p>
        </div>
      </div>
    );
  }

  if (!name) return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <TinyFishIntro />
      <form className="w-full max-w-sm rounded-xl border bg-card p-8"
        onSubmit={(e) => { e.preventDefault(); void enterWithEmail(); }}>
        <h2 className="mb-5 text-center text-2xl font-bold leading-tight text-primary sm:text-3xl">¡Te deseamos una feliz Navidad! ¡Feliz Navidad para todos! ¡Feliz Navidad 🎄!!!</h2>
        <h1 className="text-4xl font-bold text-primary"><DepofLogo /></h1>
        <p className="mt-2 text-sm text-muted-foreground">Entra con tu correo y contraseña. Tu nombre y tus espacios quedan ligados a tu cuenta.</p>
        <div className="mt-5">
          <p className="mb-2 text-sm font-medium">Elige tu icono</p>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
            <button type="button" aria-label="Sin icono" title="Sin icono" aria-pressed={userIcon === "none"} onClick={() => setUserIcon("none")}
              className={`flex min-h-12 items-center justify-center rounded-lg border p-2 transition-colors ${userIcon === "none" ? "border-primary bg-primary/10 ring-2 ring-primary/20" : "bg-background hover:border-primary/50"}`}>Sin icono</button>
            {SPACE_ICONS.map((item) => <button key={item.id} type="button" aria-label={item.label} title={item.label} aria-pressed={userIcon === item.id} onClick={() => setUserIcon(item.id)}
              className={`flex min-h-12 items-center justify-center rounded-lg border p-2 transition-colors ${userIcon === item.id ? "border-primary bg-primary/10 ring-2 ring-primary/20" : "bg-background hover:border-primary/50"}`}><SpaceIcon name={item.id} className="size-7" /></button>)}
          </div>
        </div>
        {(nameError || accountError) && <p role="alert" className="mt-2 text-sm text-red-600">{nameError || accountError}</p>}
        <div className="mt-3 grid grid-cols-2 gap-1 rounded-md bg-muted p-1 text-sm">
          <button type="button" onClick={() => { setAuthMode("in"); setNameError(""); setAuthNotice(""); }} className={`rounded px-2 py-1.5 font-medium ${authMode === "in" ? "bg-background shadow" : "text-muted-foreground"}`}>Iniciar sesión</button>
          <button type="button" onClick={() => { setAuthMode("up"); setNameError(""); setAuthNotice(""); }} className={`rounded px-2 py-1.5 font-medium ${authMode === "up" ? "bg-background shadow" : "text-muted-foreground"}`}>Crear cuenta</button>
        </div>
        <input aria-label="Correo" type="email" required pattern="[^@\s]+@depof\.bit" autoComplete="email" value={authEmail} onChange={(e) => { setAuthEmail(e.target.value); setNameError(""); }} placeholder="nombre@depof.bit"
          className="mt-3 w-full rounded-md border bg-input px-3 py-2 text-foreground outline-hidden focus:ring-2 focus:ring-ring" />
        <input aria-label="Contraseña" type="password" required minLength={6} maxLength={72} autoComplete={authMode === "in" ? "current-password" : "new-password"} value={authPassword} onChange={(e) => { setAuthPassword(e.target.value); setNameError(""); }} placeholder="Contraseña (mínimo 6)"
          className="mt-3 w-full rounded-md border bg-input px-3 py-2 text-foreground outline-hidden focus:ring-2 focus:ring-ring" />
        {authNotice && <p role="status" className="mt-2 text-sm text-primary">{authNotice}</p>}
        <button disabled={checkingName || !authEmail.trim() || authPassword.length < 6} className="mt-3 w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60">{checkingName ? "Un momento…" : authMode === "in" ? "Entrar" : "Crear cuenta"}</button>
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
    const spaceName = newSpaceRef.current?.value.trim() ?? "";
    if (!spaceName || creatingSpace) return;
    setCreatingSpace(true);
    setCreateError(null);
    try {
      const created = await createStarterSpace(spaceName, name, hiddenMode, newSpaceIcon, newSpaceDecoration, newSpaceLogo);
      setSpaces((current) => [created as Space, ...current.filter((item) => item.id !== created.id)]);
      if (newSpaceRef.current) newSpaceRef.current.value = "";
      setNewSpaceIcon("none"); setNewSpaceDecoration("clean"); setNewSpaceLogo("");
      await load();
      void plan.refresh();
    } catch (error) {
      const e = error as { code?: string; status?: number; message?: string; name?: string };
      setCreateError({ code: String(e?.code ?? e?.status ?? e?.name ?? "desconocido"), message: "No se pudo crear el espacio: " + (e?.message || String(error)) });
    } finally {
      setCreatingSpace(false);
    }
  };

  const matchesSearch = (s: Space) => { const q = spaceSearch.trim().toLocaleLowerCase(); return !q || s.name.toLocaleLowerCase().includes(q) || s.owner_name.toLocaleLowerCase().includes(q); };
  // Los espacios ocultos no salen nunca en la lista normal; solo su creador los ve en «Espacios ocultos».
  // Orden al estilo GitHub: recientes, nombre o más personas trabajando ahora.
  const sortSpaces = (list: Space[]) => spaceSort === "recientes" || spaceSort === "mios" ? list : [...list].sort((a, b) => spaceSort === "nombre" ? a.name.localeCompare(b.name, "es", { numeric: true, sensitivity: "base" }) : (spaceLiveStats[b.id]?.people ?? 1) - (spaceLiveStats[a.id]?.people ?? 1));
  const visibleSpaces = sortSpaces(spaces.filter((s) => !hiddenIds.has(s.id) && (!s.is_private || isMine(s) || duo.collab[s.id] === "accepted") && (spaceSort !== "mios" || isMine(s)) && matchesSearch(s)));
  const myHiddenSpaces = spaces.filter((s) => hiddenIds.has(s.id) && isMine(s) && matchesSearch(s));
  const renderSpaceCard = (s: Space) => (
            <div key={s.id} className="depof-space-card depof-card-in relative transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
            <Link to="/space/$id" params={{ id: s.id }} className="group block h-full rounded-lg border bg-card p-4 hover:border-primary">
              {s.decoration === "banner" && <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-primary/70 via-primary to-primary/40" aria-hidden="true" />}
              <div className="flex min-w-0 items-center gap-2">{(s.logo || s.icon) && <span className={`grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border bg-background/80 text-primary ${s.decoration === "glass" ? "shadow-inner backdrop-blur" : ""}`}>{s.logo ? <img src={s.logo} alt={`Logo de ${s.name}`} className="size-full object-cover" /> : <SpaceIcon name={s.icon} className="size-5" />}</span>}<div className={`min-w-0 break-words font-mono font-semibold${isMine(s) || duo.collab[s.id] ? " pr-20" : ""}`}><span className="relative inline-block">{s.name}<svg className="pointer-events-none absolute left-[-5px] top-[-25px] h-[27px] w-[37px]" viewBox="0 0 34 25" aria-hidden="true">
                  <path d="M5.2 16.2C7.1 8.8 12.7 3.5 21.5 2.5c1.2 5.2 3.9 9.1 8.5 11.8l-2.2 4.2H7.2z" fill="#D93636" stroke="#A91F2B" strokeWidth=".8" strokeLinejoin="round"/>
                  <path d="M21.5 2.5c1.2 5.2 3.9 9.1 8.5 11.8l-4.2.9c-3.5-2.4-6.1-6.3-7.1-11.9z" fill="#F05A4A" opacity=".72"/>
                  <path d="M5.2 16.2c5.8-2.1 15.4-2.4 24.8-1.9l-2.2 4.2H7.2z" fill="#F7F4EC" stroke="#D8D2C7" strokeWidth=".8"/>
                  <path d="M7.2 18.3c5.8-1.6 14.9-1.8 21.8-1.2l-1.2 1.4H7.8z" fill="#FFFFFF" opacity=".8"/>
                  <circle cx="30.2" cy="14.1" r="3" fill="#FFFDF7" stroke="#D8D2C7" strokeWidth=".8"/>
                </svg></span></div>{s.decoration !== "clean" && <DecorationMark name={s.decoration ?? "clean"} className="size-6 shrink-0" />}</div>
              {(s.decoration === "christmas" || s.decoration === "newyear2027") && <span className={`mt-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${s.decoration === "christmas" ? "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300" : "border-amber-500/40 bg-amber-400/15 text-amber-700 dark:text-amber-300"}`}>{s.decoration === "christmas" ? "Navidad" : "Año Nuevo 2027"}</span>}
              {s.is_private && <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400"><Lock className="size-3" />Privado</span>}
              {!s.is_private && <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">Público</span>}
              <div className="flex items-center gap-1 text-sm text-muted-foreground">{isMine(s) && userIcon !== "none" && <SpaceIcon name={userIcon} className="size-5" />}<AiAvatar name={s.owner_name} size={14} />de <span className="whitespace-nowrap">{s.owner_name}{s.owner_name === name ? " (tú)" : ""}</span></div>
              <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Users className="size-3.5" /><span>{spaceLiveStats[s.id]?.people ?? 1} {spaceLiveStats[s.id]?.people === 1 ? "persona" : "personas"}</span></div>
              <span className="mt-2 inline-flex w-fit items-center rounded-md border border-primary/20 bg-primary/5 px-2 py-1 text-xs font-medium tabular-nums text-primary">Versión {Number(s.web_version ?? 1).toFixed(2)}</span>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {(spaceTags[s.id] ?? [])[0] && <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full" style={{ background: TAG_DOT[(spaceTags[s.id] ?? [])[0]!] ?? "#8b949e" }} aria-hidden="true" />{(spaceTags[s.id] ?? [])[0]}</span>}
                <span>Creado {createdAgo(s.created_at)}</span>
              </div>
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
              {!!s.domain && <div className="mt-3 border-t pt-3" aria-label="Etiquetas detectadas en el código"><span className="mb-2 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Etiquetas</span><div className="flex flex-wrap gap-1.5">{(spaceTags[s.id] ?? []).map((tag) => <span key={tag} className="inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-xs font-medium">{tag === "IA" ? <BrainCircuit className="size-3.5" /> : tag === "Juegos" ? <Gamepad2 className="size-3.5" /> : tag === "Tienda" ? <ShoppingBag className="size-3.5" /> : tag === "Chat" ? <MessageCircle className="size-3.5" /> : tag === "Multimedia" ? <Video className="size-3.5" /> : tag === "PWA" ? <Smartphone className="size-3.5" /> : <Code2 className="size-3.5" />}{tag}</span>)}</div></div>}
            </Link>
            {(isMine(s) || duo.collab[s.id] === "accepted") && <button type="button" onClick={() => setLicenseSpace(s)} title="Poner licencia" aria-label={`Poner licencia en ${s.name}`} className="group absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-2 text-xs font-medium text-muted-foreground shadow-sm transition-all duration-150 ease-out hover:-translate-y-0.5 hover:bg-muted hover:text-foreground hover:shadow-md active:translate-y-0 active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"><ScrollText className="size-4 transition-transform duration-150 ease-out group-hover:rotate-6 group-active:scale-90 motion-reduce:transition-none" />Poner licencia</button>}
            {!s.is_private && <button type="button" onClick={() => setSharingSpace(s)} title="Compartir espacio" aria-label={`Compartir ${s.name}`} className={`absolute ${isMine(s) ? "right-[7.25rem]" : "right-2"} top-2 inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground`}><Share2 className="size-5" /></button>}
            {!isMine(s) && duo.collab[s.id] && <DuoCardButton spaceName={s.name} status={duo.collab[s.id] === "none" ? undefined : duo.collab[s.id] as "pending" | "accepted"} className={s.is_private ? "right-2" : "right-11"} onClick={() => setDuoAsk(s)} />}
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
      {editNameOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingName) setEditNameOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="edit-depof-name-title" className="w-full max-w-md animate-in fade-in zoom-in-95 slide-in-from-bottom-3 duration-200 rounded-2xl border bg-card p-6 shadow-2xl"><div className="flex items-center gap-3"><div className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><UserRound className="size-6" /></div><div><h2 id="edit-depof-name-title" className="text-xl font-bold">Editar Nombre</h2><p className="text-sm text-muted-foreground">Actualiza tu nombre de usuario de Depof.</p></div></div><label htmlFor="depof-edit-name" className="mt-5 block text-sm font-medium">Nombre de usuario</label><input id="depof-edit-name" autoFocus maxLength={32} value={editNameValue} onChange={(event) => { setEditNameValue(event.target.value); setEditNameError(""); }} className="mt-2 w-full rounded-lg border bg-input px-3 py-3 text-foreground outline-hidden focus:ring-2 focus:ring-ring" placeholder="Tu nuevo nombre" />{editNameError && <p role="alert" className="mt-2 text-sm text-red-600">{editNameError}</p>}<p className="mt-3 text-xs text-muted-foreground">Tus espacios y permisos se conservarán. Los nombres que ya estén registrados serán rechazados.</p><div className="mt-5 flex justify-end gap-2"><button type="button" disabled={savingName} onClick={() => setEditNameOpen(false)} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50">Cancelar</button><button type="button" disabled={savingName || !editNameValue.trim()} onClick={() => void confirmEditName()} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{savingName ? "Actualizando..." : "Editar"}</button></div></section></div>}
      <div className="depof-snowfall" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => <span key={i} className="depof-snowfall__flake" />)}
      </div>
      <header className="relative isolate flex flex-wrap items-center justify-between gap-4 border-b px-4 py-4 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:-z-10 before:h-28 before:bg-[radial-gradient(ellipse_at_top,rgba(74,222,128,0.10),transparent_70%)] sm:px-6">
        <DepofLogo className="shrink-0 text-xl text-primary sm:text-2xl" />
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-3 text-sm">
          <div className="flex min-w-0 max-w-full flex-col items-end gap-0.5">
            <span className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5 break-words text-right text-muted-foreground">{userIcon !== "none" && <SpaceIcon name={userIcon} className="size-6" />}<AiAvatar name={displayName ?? name} />Hola, {displayName ?? name}</span>
            {systemId && <span className="break-all text-right font-mono text-xs text-muted-foreground">{name.trim().toLocaleLowerCase()}@depof_{systemId}.bit</span>}
          </div>
          <button onClick={() => setPublishTemplateOpen(true)} className="flex items-center gap-1.5 rounded-md border border-primary/40 px-3 py-1 text-primary" aria-label="Publicar una plantilla" title="Publicar una plantilla"><TemplatesIcon className="size-[15px] text-primary" /><span>Publicar una plantilla</span></button>
          <button onClick={() => setUsersOpen(true)} className="flex items-center gap-1.5 rounded-md border border-primary/40 px-3 py-1 text-primary" aria-label="Usuarios" title="Usuarios"><Users className="size-[15px]" /><span>Usuarios</span></button>
          <button onClick={openEditName} className="flex items-center gap-1.5 rounded-md border px-3 py-1" aria-label="Editar Nombre" title="Editar Nombre"><UserRound className="size-[15px]" /><span>Editar Nombre</span></button>
          <button onClick={() => setPlansOpen(true)} className="flex items-center gap-1.5 rounded-md border border-primary/40 px-3 py-1 text-primary" aria-label="Planes">
            <Crown className="size-[15px]" aria-hidden="true" />
            <span className="hidden sm:inline">Planes</span>
          </button>
          <button onClick={() => setTopOpen(true)} className="flex items-center gap-1.5 rounded-md border border-yellow-400/40 px-3 py-1 text-yellow-300" aria-label="TOP en el Mundo">
            <Trophy className="size-[15px]" aria-hidden="true" />
            <span className="hidden sm:inline">TOP en el Mundo</span>
          </button>
          <button onClick={() => setVideosOpen(true)} className="flex items-center gap-1.5 rounded-md border border-primary/40 px-3 py-1 text-primary" aria-label="Vídeo websites" title="Vídeo websites">
            <Video className="size-[15px]" aria-hidden="true" />
            <span>Vídeo websites</span>
          </button>
          <button onClick={() => setGatewayOpen(true)} className="flex items-center gap-1.5 rounded-md border border-primary/40 px-3 py-1" aria-label="Ver modelos de Depof Gateway" title="Ver modelos de Depof Gateway">
            <GatewayIcon className="size-[15px] text-primary" />
            <span className="hidden sm:inline">Ver modelos de Depof Gateway</span>
          </button>
          <button onClick={() => setBrowserOpen(true)} className="flex items-center gap-1.5 rounded-md border border-primary/40 px-3 py-1" aria-label="Depof Browser" title="Depof Browser: busca las webs publicadas en Depof">
            <DepofBrowserIcon className="size-[15px] text-primary" />
            <span className="hidden sm:inline">Depof Browser</span>
          </button>
          <button onClick={() => setCorsOpen(true)} className="flex items-center gap-1.5 rounded-md border border-primary/40 px-3 py-1" aria-label="CORS conseguir" title="CORS conseguir">
            <CorsIcon className="size-[15px] text-primary" />
            <span className="hidden sm:inline">CORS conseguir</span>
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
      <ChristmasGarland />
      <main className="mx-auto max-w-4xl p-6">
        <DepofNewsToggle userName={name ?? null} />
        {loadError && <div className="mb-4"><DepofLoadFailed error={loadError} onRetry={() => void load()} /></div>}
        <section className="relative isolate mb-5 overflow-hidden rounded-2xl border border-sky-500/30 bg-card px-4 py-4 shadow-[0_0_24px_rgba(59,130,246,0.12)] sm:px-5" role="note" aria-label="Aviso sobre etiquetas de espacios">
          <div className="pointer-events-none absolute -left-8 top-1/2 size-24 -translate-y-1/2 rounded-full bg-red-500/20 blur-2xl animate-pulse" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-8 top-1/2 size-24 -translate-y-1/2 rounded-full bg-blue-500/25 blur-2xl animate-pulse" aria-hidden="true" />
          <div className="relative flex items-start gap-3">
            <div className="mt-1 flex shrink-0 items-center gap-1.5" aria-hidden="true">
              <span className="size-3 rounded-full bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.9)] animate-pulse" />
              <span className="size-3 rounded-full bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.9)] animate-pulse [animation-delay:500ms]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-wide text-foreground">Aviso sobre las etiquetas de espacios</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">Las etiquetas se detectan automáticamente y pueden cometer errores o generar falsos positivos. No las tomes como información definitiva: revisa el contenido del espacio antes de confiar en una etiqueta.</p>
            </div>
          </div>
        </section>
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
        <section className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-primary/25 bg-card p-4 shadow-sm" aria-label="Versión de Depof">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Depof</p>
            <p className="mt-1 text-sm text-muted-foreground">Versión actual de la plataforma</p>
          </div>
          <span className="rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 font-mono text-sm font-bold tabular-nums text-primary">1.72.00</span>
        </section>
        <section className="mb-6 rounded-2xl border border-primary/20 bg-card p-5 shadow-sm sm:p-6" aria-label="Mensaje de inspiración">
          <div className="text-xs font-semibold uppercase tracking-wider text-primary">Una idea para hoy</div>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-lg font-semibold leading-relaxed sm:text-xl">{homeMessage} {displayName ?? name}{userIcon !== "none" && <SpaceIcon name={userIcon} className="inline-block size-7 align-middle" />}{accountEmail ? <> <span className="break-all font-mono text-sm text-[oklch(0.88_0.12_165)]">{accountEmail}</span></> : systemId && <> <span className="break-all font-mono text-sm text-muted-foreground">{name.trim().toLocaleLowerCase()}@depof_{systemId}.bit</span></>}</p>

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
        <RotatingSpaceTip />
        {hiddenMode && <p className="mt-1 text-sm text-muted-foreground">Modo oculto activado: los espacios que crees solo los verás tú, aquí abajo en «Espacios ocultos».</p>}
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex gap-2">
            <input ref={newSpaceRef} aria-label="Nombre del espacio" placeholder={hiddenMode ? "Nombre de tu espacio oculto" : "Nombre de tu espacio"}
              className="min-w-0 flex-1 rounded-md border bg-input px-3 py-2" />
            <button onClick={create} className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">{hiddenMode ? "Crear espacio oculto" : "Crear espacio"}</button>
            <button type="button" title="Copiar enlace de acción: quien lo abra creará un espacio con este nombre" aria-label="Copiar enlace de acción"
              onClick={() => { const n = newSpaceRef.current?.value.trim() || "Mi espacio"; void navigator.clipboard.writeText(createSpaceLink(n, { icono: newSpaceIcon, decoracion: newSpaceDecoration, oculto: hiddenMode })).then(() => { setActionLinkCopied(true); setTimeout(() => setActionLinkCopied(false), 1600); }); }}
              className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-sm text-muted-foreground hover:border-primary hover:text-foreground">
              {actionLinkCopied ? <Check className="size-4 text-primary" /> : <Link2 className="size-4" />}<span className="hidden sm:inline">{actionLinkCopied ? "Copiado" : "Enlace"}</span>
            </button>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Icono del espacio</p>
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
              <button type="button" aria-label="Sin icono" title="Sin icono" aria-pressed={newSpaceIcon === "none"}
                onClick={() => setNewSpaceIcon("none")}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg border p-2 text-xs transition-colors ${newSpaceIcon === "none" ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/20" : "bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"}`}>
                <span className="size-5" aria-hidden="true" />
                <span className="max-w-full truncate">Sin icono</span>
              </button>
              {SPACE_ICONS.map((item) => (
                <button key={item.id} type="button" aria-label={item.label} title={item.label} aria-pressed={newSpaceIcon === item.id}
                  onClick={() => setNewSpaceIcon(item.id)}
                  className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg border p-2 text-xs transition-colors ${newSpaceIcon === item.id ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/20" : "bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"}`}>
                  <SpaceIcon name={item.id} className="size-5" />
                  <span className="max-w-full truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
            <input ref={logoFileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(event) => {
              const file = event.target.files?.[0]; if (!file) return;
              if (file.size > 10 * 1024 * 1024) { alert("El logo debe pesar 10 MB o menos."); event.target.value = ""; return; }
              const reader = new FileReader(); reader.onload = () => { if (typeof reader.result === "string") { setLogoDraft(reader.result); setLogoZoom(1); setLogoEditorOpen(true); } }; reader.readAsDataURL(file);
            }} />
            {newSpaceLogo ? <img src={newSpaceLogo} alt="Vista previa del logo" className="size-12 rounded-lg border object-cover" /> : <span className="grid size-12 place-items-center rounded-lg border bg-muted text-xs text-muted-foreground">Logo</span>}
            <div className="min-w-0 flex-1"><p className="text-sm font-medium">Logo personalizado</p><p className="text-xs text-muted-foreground">Depof lo adapta a un formato cuadrado.</p></div>
            <button type="button" onClick={() => logoFileRef.current?.click()} className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted">Subir logo</button>
            {newSpaceLogo && <button type="button" onClick={() => setNewSpaceLogo("")} className="rounded-md border px-3 py-2 text-sm">Quitar</button>}
          </div>
          {logoEditorOpen && logoDraft && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="space-logo-editor-title">
            <div className="w-full max-w-md rounded-xl border bg-card p-5 shadow-2xl">
              <h3 id="space-logo-editor-title" className="text-lg font-semibold">Ajustar logo</h3>
              <p className="mt-1 text-sm text-muted-foreground">Vista previa cuadrada. Ajusta el tamaño y confirma con OK.</p>
              <div className="mx-auto mt-4 grid size-48 place-items-center overflow-hidden rounded-2xl border bg-muted"><img src={logoDraft} alt="Vista previa del logo" style={{ width: (logoZoom * 100) + "%", height: (logoZoom * 100) + "%" }} className="max-w-none object-cover" /></div>
              <label className="mt-4 block text-sm font-medium" htmlFor="space-logo-zoom">Tamaño: {Math.round(logoZoom * 100)}%</label>
              <input id="space-logo-zoom" type="range" min="0.5" max="2" step="0.05" value={logoZoom} onChange={(event) => setLogoZoom(Number(event.target.value))} className="mt-2 w-full" />
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => { setLogoEditorOpen(false); setLogoDraft(""); if (logoFileRef.current) logoFileRef.current.value = ""; }} className="rounded-md border px-4 py-2 text-sm">Cancelar</button>
                <button type="button" onClick={() => { const image = new Image(); image.onload = () => { const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 512; const context = canvas.getContext("2d"); if (!context) return; const side = Math.min(image.naturalWidth, image.naturalHeight); const crop = side / logoZoom; const sx = (image.naturalWidth - crop) / 2; const sy = (image.naturalHeight - crop) / 2; context.drawImage(image, sx, sy, crop, crop, 0, 0, 512, 512); setNewSpaceLogo(canvas.toDataURL("image/png")); setLogoEditorOpen(false); setLogoDraft(""); if (logoFileRef.current) logoFileRef.current.value = ""; }; image.src = logoDraft; }} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">OK</button>
              </div>
            </div>
          </div>}
          <div>
            <p className="mb-2 text-sm font-medium">Decoración de la tarjeta</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[
                ["clean", "Clásica"], ["pastel", "Pastel"], ["geometric", "Geométrica"],
                ["glass", "Cristal"], ["sticker", "Pegatinas"], ["sparkle", "Destellos"],
                ["banner", "Franja superior"], ["christmas", "Navidad"], ["newyear2027", "Año Nuevo 2027"],
              ].map(([id = "", label = ""]) => <button key={id} type="button" aria-pressed={newSpaceDecoration === id} onClick={() => setNewSpaceDecoration(id)} className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${newSpaceDecoration === id ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/20" : "bg-card text-muted-foreground hover:border-primary/50"}`}><DecorationMark name={id} className="size-5 shrink-0" />{label}</button>)}
            </div>
          </div>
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
        <section className="mt-4 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold"><GitCommit className="size-5 text-primary depof-commit-icon" />Commits de Depof</div>
            <button type="button" onClick={() => setCommitsOpen(true)} className="group inline-flex items-center gap-2 rounded-md border border-primary/30 px-3 py-2 text-sm font-medium text-primary transition hover:bg-primary/10 active:scale-95">
              <GitCommit className="size-4 depof-commit-icon" />Ver cambios
            </button>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">Consulta los cambios registrados por los usuarios en espacios públicos.</p>
        </section>
        {hiddenMode ? (
          <>
            <h2 className="mt-10 flex items-center gap-2 text-xl font-semibold"><EyeOff className="size-5 text-primary" />Espacios ocultos</h2>
            <div className="mt-3">
              <input aria-label="Buscar espacios ocultos" value={spaceSearch} onChange={(e) => setSpaceSearch(e.target.value)} placeholder="Buscar tus espacios ocultos..." className="w-full rounded-md border bg-input px-3 py-2" />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {myHiddenSpaces.map(renderSpaceCard)}
              {myHiddenSpaces.length === 0 && !spacesLoading && !loadError && <><p className="text-muted-foreground sm:col-span-2">No tienes espacios ocultos todavía. Crea uno arriba: solo lo verás tú.</p><DepofHatWheel /></>}
              {createError && <DepofLoadFailed error={createError} />}
              {renaming && <RenameSpaceDialog open spaceId={renaming.id} currentName={renaming.name} userName={name ?? ""} onClose={() => setRenaming(null)}
                onRenamed={(newName) => setSpaces((current) => current.map((item) => item.id === renaming.id ? { ...item, name: newName } : item))} />}
            </div>
          </>
        ) : (<>
        <h2 className="mt-10 text-xl font-semibold">Espacios públicos</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input aria-label="Buscar espacios" value={spaceSearch} onChange={(e) => setSpaceSearch(e.target.value)} placeholder="Buscar espacios por nombre o dueño..." className="min-w-0 flex-1 rounded-md border bg-input px-3 py-2" />
          <label className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2 py-1.5 text-sm">
            <span className="text-muted-foreground">Ordenar:</span>
            <select aria-label="Ordenar espacios" value={spaceSort} onChange={(e) => setSpaceSort(e.target.value as typeof spaceSort)} className="bg-transparent font-medium outline-none">
              <option value="recientes">Recientes</option>
              <option value="nombre">Nombre</option>
              <option value="personas">Más personas</option>
              <option value="mios">Espacios Tuyos</option>
            </select>
          </label>
          {!spacesLoading && <span className="text-sm tabular-nums text-muted-foreground">{visibleSpaces.length} {visibleSpaces.length === 1 ? "espacio" : "espacios"}</span>}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {visibleSpaces.map(renderSpaceCard)}
          {spacesLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground" role="status" aria-live="polite">
              <span className="relative inline-flex size-7 shrink-0 items-center justify-center animate-spin" aria-hidden="true">
                <LoaderCircle className="size-6" />
                <svg className="pointer-events-none absolute -right-1 -top-2 h-4 w-5" viewBox="0 0 34 25" aria-hidden="true">
                  <path d="M5.2 16.2C7.1 8.8 12.7 3.5 21.5 2.5c1.2 5.2 3.9 9.1 8.5 11.8l-2.2 4.2H7.2z" fill="#D93636" stroke="#A91F2B" strokeWidth=".8" strokeLinejoin="round" />
                  <path d="M21.5 2.5c1.2 5.2 3.9 9.1 8.5 11.8l-4.2.9c-3.5-2.4-6.1-6.3-7.1-11.9z" fill="#F05A4A" opacity=".72" />
                  <path d="M5.2 16.2c5.8-2.1 15.4-2.4 24.8-1.9l-2.2 4.2H7.2z" fill="#F7F4EC" stroke="#D8D2C7" strokeWidth=".8" />
                  <path d="M7.2 18.3c5.8-1.6 14.9-1.8 21.8-1.2l-1.2 1.4H7.8z" fill="#FFFFFF" opacity=".8" />
                  <circle cx="30.2" cy="14.1" r="3" fill="#FFFDF7" stroke="#D8D2C7" strokeWidth=".8" />
                </svg>
              </span>
              <span>Aún, cargando espacios...</span>
            </div>
          ) : loadError ? null : spaces.length === 0 ? (
            <p className="text-muted-foreground">Aún no hay espacios.</p>
          ) : null}
          {createError && <DepofLoadFailed error={createError} />}
          {renaming && <RenameSpaceDialog open spaceId={renaming.id} currentName={renaming.name} userName={name ?? ""} onClose={() => setRenaming(null)}
            onRenamed={(newName) => setSpaces((current) => current.map((item) => item.id === renaming.id ? { ...item, name: newName } : item))} />}
          {spaces.length > 0 && visibleSpaces.length === 0 && <p className="text-muted-foreground">No se encontraron espacios con ese nombre.</p>}
        </div>
        </>)}
        <AutoApproveToggle userName={name ?? null} />
      </main>
      {plansOpen && <PlansScreen plan={plan} onClose={() => setPlansOpen(false)} onOpenTop={() => { setPlansOpen(false); setTopOpen(true); }} />}
      {topOpen && <TopWorldScreen userName={name} onClose={() => { setTopOpen(false); void plan.refresh(); }} />}
      <PublishTemplateDialog open={publishTemplateOpen} onClose={() => setPublishTemplateOpen(false)} spaces={spaces} userName={name} />
      <VideoWebsitesDialog open={videosOpen} onClose={() => setVideosOpen(false)} userName={name} />
      <UsersDialog open={usersOpen} onClose={() => setUsersOpen(false)} myName={name} />
      <CommitsDialog open={commitsOpen} onClose={() => setCommitsOpen(false)} spaces={spaces} />
      <SupportDialog open={supportOpen} onClose={() => setSupportOpen(false)} />
      <DepofGatewayDialog open={gatewayOpen} onClose={() => setGatewayOpen(false)} />
      <CorsDialog open={corsOpen} onClose={() => setCorsOpen(false)} />
      {browserOpen && <DepofBrowser onClose={() => setBrowserOpen(false)} />}
      <LicensesDialog open={licensesOpen} userName={name} onClose={() => setLicensesOpen(false)} />
      {licenseSpace && <SpaceLicenseDialog open spaceId={licenseSpace.id} spaceName={licenseSpace.name} userName={name} onClose={() => setLicenseSpace(null)} />}
      {duoAsk && <DuoAskDialog space={duoAsk} userName={name} onClose={() => setDuoAsk(null)} onNotice={(t) => { setDuoNotice(t); void duo.refresh(); }} />}
      <AccountAccessPanel ownSpaces={spaces.filter(isMine)} />
      <DuoOwnerInbox spaces={spaces.filter(isMine)} onNotice={setDuoNotice} />
      {duoNotice && <DuoTopNotice text={duoNotice} onDone={() => setDuoNotice("")} />}
      {sharingSpace && <ShareSpaceDialog open spaceId={sharingSpace.id} spaceName={sharingSpace.name} isPrivate={false} onClose={() => setSharingSpace(null)} />}
    </div>
  );
}
