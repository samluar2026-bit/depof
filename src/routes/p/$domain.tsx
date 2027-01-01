import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Download, LockKeyhole, Share, ShieldCheck, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isBlocked } from "@/lib/spaceRoles";
import { Blocked404 } from "@/components/roles/SadRobot404";
import { buildPreview } from "@/lib/preview";
import { siteUnlocked, trackVisit, unlockSite } from "@/lib/depofSite";
import { sendPageView } from "@/lib/depofAnalytics";
import { applySeoToDocument, listSpaceSeo, type SpaceSeo } from "@/lib/depofSeo";
import { showRealPage } from "@/lib/realPage";
import { withWatermark, type Watermark } from "@/lib/depofWatermark";
import { bumpEdgeStats, challengePassed, clearSession, edgeFromFiles, edgeRuntimeScript, readSession, readSiteCache, solveChallenge, writeSession, writeSiteCache, EDGE_DEFAULTS, type EdgeConfig } from "@/lib/depofEdge";
import { currentUser, finishGoogleSignIn, getAuthEnabled, getAuthProvider, injectAuth, signIn, signOut, signUp, startGoogleSignIn, type DepofAuthUser } from "@/lib/depofAuth";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { injectDepofResumer } from "@/lib/depofResumerEmbed";

export const Route = createFileRoute("/p/$domain")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.domain} — publicado con depof` },
      { name: "description", content: "Web publicada con depof." },
      { name: "theme-color", content: "#2563eb" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: params.domain },
    ],
    links: [
      { rel: "manifest", href: `/api/public/pwa/manifest/${params.domain.toLowerCase()}` },
      { rel: "apple-touch-icon", href: "/pwa-icon-192.png" },
    ],
  }),
  component: PublishedPage,
});

function PublishedPage() {
  const { domain } = Route.useParams();
  const [html, setHtml] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [spaceName, setSpaceName] = useState(domain);
  const [resumerEnabled, setResumerEnabled] = useState(false);
  const [resumerFiles, setResumerFiles] = useState<{ path: string; content: string }[]>([]);
  const [authOn, setAuthOn] = useState(false);
  const [authProvider, setAuthProvider] = useState<"depof" | "supabase">("depof");
  const [user, setUser] = useState<DepofAuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [locked, setLocked] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [seo, setSeo] = useState<SpaceSeo | null>(null);
  const [edge, setEdge] = useState<EdgeConfig>(EDGE_DEFAULTS);
  const [challenged, setChallenged] = useState(false);
  // Rol del colaborador: si el dueño le bloqueó ver la web publicada, ve el 404 del robot.
  const [denied, setDenied] = useState<boolean | null>(null);
  useEffect(() => { if (!spaceId) return; let alive = true; void isBlocked(spaceId, "block_web").then((b) => { if (alive) setDenied(b); }); return () => { alive = false; }; }, [spaceId]);
  useEffect(() => {
    void (async () => {
      // Depof Redis → Caché: si la web está guardada y vigente, no se vuelve a consultar.
      const cachedSite = readSiteCache(domain);
      let sid: string;
      let list: { path: string; content: string }[];
      if (cachedSite) {
        sid = cachedSite.spaceId;
        list = cachedSite.files;
        bumpEdgeStats(sid, { hits: 1, savedBytes: JSON.stringify(list).length });
      } else {
        const { data: space } = await supabase.from("spaces").select("id").eq("domain", domain.toLowerCase()).maybeSingle();
        if (!space) { setMissing(true); return; }
        sid = space.id;
        const { data: files } = await fetchAllRows((from, to) => supabase.from("files").select("path, content").eq("space_id", sid).not("path", "like", ".depof/publicaciones/%").order("path").range(from, to));
        list = (files ?? []).map((f) => ({ path: f.path, content: f.content ?? "" }));
        writeSiteCache(domain, sid, list);
        if (edgeFromFiles(list).cache) bumpEdgeStats(sid, { misses: 1 });
      }
      setResumerFiles(list);
      const resumerMeta = list.find((file) => file.path === ".depof/resumer.json");
      try { setResumerEnabled(JSON.parse(resumerMeta?.content ?? "{}").enabled === true); } catch { setResumerEnabled(false); }
      const { data: spaceInfo } = await supabase.from("spaces").select("name").eq("id", sid).maybeSingle();
      if (spaceInfo?.name) setSpaceName(spaceInfo.name);
      const cfg = edgeFromFiles(list);
      setEdge(cfg);
      setSpaceId(sid);
      void trackVisit(sid);
      sendPageView(sid, (location.hash.replace(/^#/, "") || location.pathname.replace(/^\/p\/[^/]+/, "")) || "/");
      // Depof Redis → Sesiones: recuerda la contraseña y la cuenta sin repetir la comprobación.
      const savedUnlock = readSession<boolean>(sid, "unlocked", cfg);
      const [enabled, unlocked, seoList, watermark, provider] = await Promise.all([
        readSession<boolean>(sid, "authEnabled", cfg) ?? getAuthEnabled(sid).catch(() => false),
        savedUnlock === true ? true : siteUnlocked(sid),
        readSession<SpaceSeo[]>(sid, "seo", cfg) ?? listSpaceSeo(sid).catch(() => [] as SpaceSeo[]),
        // Marca de agua (Free: «Creado por… · desarrollado por Depof»; Pro: la propia o ninguna).
        fetch(`/api/public/watermark?space_id=${encodeURIComponent(sid)}`, { cache: "no-store" }).then((r) => r.ok ? r.json() as Promise<Watermark> : null).catch(() => null),
        getAuthProvider(sid).catch(() => "depof" as const),
      ]);
      if (savedUnlock === true || readSession(sid, "authEnabled", cfg) !== undefined) bumpEdgeStats(sid, { hits: 1 });
      if (unlocked) writeSession(sid, "unlocked", true, cfg);
      writeSession(sid, "authEnabled", enabled, cfg);
      writeSession(sid, "seo", seoList, cfg);
      setSeo(seoList[0] ?? null);
      setLocked(!unlocked);
      setAuthOn(enabled);
      setAuthProvider(provider);
      if (enabled) {
        let found = await currentUser(sid);
        if (!found) found = await finishGoogleSignIn(sid).catch((err: Error) => { setGoogleError(err.message); return null; });
        if (found) writeSession(sid, "user", found, cfg); else clearSession(sid, "user");
        setUser(found);
      }
      setChallenged(!cfg.challenge || challengePassed(sid));
      setChecking(false);
      const built = buildPreview(list, list.find((f) => f.path === "index.html") ?? list[0], { spaceId: sid });
      setHtml(withWatermark(edgeRuntimeScript(cfg, sid) + built, sid, watermark));
    })();
  }, [domain]);

  useEffect(() => {
    if (!spaceId) return;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.depofAuth === "signout") { clearSession(spaceId, "user"); void signOut(spaceId).then(() => setUser(null)); }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [spaceId]);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || checking) return;
    // Depof Cloudflare → CDN: el mismo service worker en modo caché de recursos.
    navigator.serviceWorker.register(`/depof-sw.js?cdn=${edge.cdn ? 1 : 0}&purge=${edge.purgedAt}`, { scope: `/p/${domain.toLowerCase()}` }).catch(() => {});
  }, [domain, checking, edge.cdn, edge.purgedAt]);

  if (missing) return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div className="space-y-3"><h1 className="font-mono text-2xl font-bold">No existe /p/{domain}</h1><p className="text-muted-foreground">Nadie ha publicado una web con ese dominio todavía.</p><Link to="/" className="text-primary underline">Ir a depof</Link></div>
    </main>
  );
  if (denied) return <Blocked404 />;
  if (html === null || checking || (spaceId && denied === null)) return <main className="grid min-h-screen place-items-center font-mono text-muted-foreground">Cargando…</main>;
  if (!challenged && spaceId) return <ChallengeScreen domain={domain} spaceId={spaceId} onDone={() => setChallenged(true)} />;
  if (locked && spaceId) return <PasswordScreen domain={domain} spaceId={spaceId} onUnlocked={() => { writeSession(spaceId, "unlocked", true, edge); setLocked(false); }} />;
  if (authOn && !user && spaceId) return <AuthScreen domain={domain} spaceId={spaceId} provider={authProvider} onDone={(u) => { writeSession(spaceId, "user", u, edge); setUser(u); }} initialError={googleError} />;
  return <RealSite html={authOn && user ? injectAuth(html, user) : html} spaceId={spaceId} seo={seo} resumerEnabled={resumerEnabled} spaceName={spaceName} files={resumerFiles} />;
}

// Página real: la web publicada reemplaza la página entera (sin iframe), en el origen de depof.
function RealSite({ html, spaceId, seo, resumerEnabled, spaceName, files }: { html: string; spaceId: string | null; seo: SpaceSeo | null; resumerEnabled: boolean; spaceName: string; files: { path: string; content: string }[] }) {
  useEffect(() => {
    if (spaceId) (window as any).__depofAuthSignOut = () => { clearSession(spaceId, "user"); return signOut(spaceId).finally(() => location.reload()); };
    showRealPage(resumerEnabled && spaceId ? injectDepofResumer(html, spaceId, spaceName, files) : html);
    // El SEO del espacio (botón SEO) pone el título, la descripción y la imagen al compartir.
    if (seo) applySeoToDocument(seo);
  }, [html, spaceId, seo]);
  return <main className="grid min-h-screen place-items-center font-mono text-muted-foreground">Cargando…</main>;
}

// Depof Cloudflare → Protección: "Comprobando tu navegador" con una prueba de trabajo real.
function ChallengeScreen({ domain, spaceId, onDone }: { domain: string; spaceId: string; onDone: () => void }) {
  const [ms, setMs] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    void solveChallenge(spaceId).then((t) => { if (!alive) return; setMs(t); setTimeout(onDone, 450); }).catch(() => onDone());
    return () => { alive = false; };
  }, [spaceId]);
  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f7f8] p-6 text-[#313131]">
      <div className="w-full max-w-md space-y-5">
        <h1 className="text-2xl font-semibold">{domain}</h1>
        <div className="flex items-center gap-3 rounded-md border bg-white p-4 shadow-sm">
          {ms === null
            ? <span className="size-6 animate-spin rounded-full border-[3px] border-[#f6821f]/25 border-t-[#f6821f]" aria-hidden="true" />
            : <span className="grid size-6 place-items-center rounded-full bg-green-600 text-xs font-bold text-white" aria-hidden="true">✓</span>}
          <p className="text-sm">{ms === null ? "Comprobando que tu navegador es seguro…" : `Verificado en ${(ms / 1000).toFixed(1)} s`}</p>
        </div>
        <p className="text-sm text-[#595959]">Esta web usa la protección de Depof Cloudflare para frenar bots y abusos. Solo tarda un momento.</p>
        <p className="border-t pt-3 text-xs text-[#8a8a8a]">Protegido por Depof · Cloudflare y Redis</p>
      </div>
    </main>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-[18px]" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function AuthScreen({ domain, spaceId, provider, onDone, initialError = "" }: { domain: string; spaceId: string; provider: "depof" | "supabase"; onDone: (u: DepofAuthUser) => void; initialError?: string }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [googleBusy, setGoogleBusy] = useState(false);
  const google = async () => {
    setGoogleBusy(true); setError("");
    try { const u = await startGoogleSignIn(spaceId); if (u) onDone(u); else return; }
    catch (err) { setError((err as Error).message); }
    setGoogleBusy(false);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { onDone(mode === "in" ? await signIn(spaceId, email, password) : await signUp(spaceId, email, password, name)); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };
  const field = "w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary";
  return (
    <main className="grid min-h-screen place-items-center bg-muted/40 p-4">
      <form onSubmit={(e) => void submit(e)} className="w-full max-w-sm space-y-3 rounded-lg border bg-background p-6 shadow-lg">
        <div className="text-center">
          <ShieldCheck className="mx-auto mb-2 size-10 text-primary" />
          <h1 className="font-mono text-lg font-bold">{domain}</h1>
          <p className="text-sm text-muted-foreground">{mode === "in" ? "Inicia sesión para entrar" : "Crea tu cuenta para entrar"}</p>
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1 text-sm">
          <button type="button" onClick={() => { setMode("in"); setError(""); }} className={`rounded px-2 py-1.5 font-medium ${mode === "in" ? "bg-background shadow" : "text-muted-foreground"}`}>Iniciar sesión</button>
          <button type="button" onClick={() => { setMode("up"); setError(""); }} className={`rounded px-2 py-1.5 font-medium ${mode === "up" ? "bg-background shadow" : "text-muted-foreground"}`}>Crear cuenta</button>
        </div>
        <button type="button" onClick={() => void google()} disabled={googleBusy || busy} className="flex w-full items-center justify-center gap-3 rounded-md border border-[#dadce0] bg-white px-4 py-2 text-sm font-medium text-[#3c4043] shadow-sm transition-colors hover:bg-[#f8f9fa] disabled:opacity-60">
          <GoogleIcon />
          {googleBusy ? "Abriendo Google…" : "Continuar con Google"}
        </button>
        <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />o con tu correo<span className="h-px flex-1 bg-border" /></div>
        {mode === "up" && <input className={field} placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" />}
        <input className={field} type="email" required placeholder="Correo" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <input className={field} type="password" required minLength={6} maxLength={72} placeholder="Contraseña (mínimo 6)" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "in" ? "current-password" : "new-password"} />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">{busy ? "Un momento…" : mode === "in" ? "Entrar" : "Crear cuenta"}</button>
        <p className="text-center text-[11px] text-muted-foreground">Protegido con {provider === "supabase" ? "Supabase Auth" : "depof.auth"}</p>
      </form>
    </main>
  );
}

function PasswordScreen({ domain, spaceId, onUnlocked }: { domain: string; spaceId: string; onUnlocked: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { await unlockSite(spaceId, password); onUnlocked(); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <main className="grid min-h-screen place-items-center bg-muted/40 p-4">
      <form onSubmit={(e) => void submit(e)} className="w-full max-w-sm space-y-3 rounded-lg border bg-background p-6 shadow-lg">
        <div className="text-center">
          <LockKeyhole className="mx-auto mb-2 size-10 text-primary" />
          <h1 className="font-mono text-lg font-bold">{domain}</h1>
          <p className="text-sm text-muted-foreground">Esta web está protegida. Escribe la contraseña para entrar.</p>
        </div>
        <input className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary" type="password" required autoFocus placeholder="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={72} autoComplete="current-password" />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">{busy ? "Comprobando…" : "Entrar"}</button>
        <p className="text-center text-[11px] text-muted-foreground">Protegido con contraseña de depof</p>
      </form>
    </main>
  );
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

function InstallPrompt({ domain }: { domain: string }) {
  const [open, setOpen] = useState(false);
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).has("instalar");
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    if (wanted && !standalone) setOpen(true);
    const onPrompt = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); };
    const onInstalled = () => { setInstalled(true); setEvent(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  const close = () => {
    setOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.delete("instalar");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  };

  const install = async () => {
    if (!event) return;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === "accepted") setInstalled(true);
    setEvent(null);
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Instalar app">
      <div className="relative w-full max-w-sm rounded-lg border bg-background p-5 text-center shadow-lg">
        <button type="button" onClick={close} className="absolute right-3 top-3 rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
        <img src="/pwa-icon-192.png" alt="" className="mx-auto mb-3 size-20 rounded-2xl shadow" />
        <h2 className="font-mono text-lg font-bold">Instalar {domain}</h2>
        {installed ? (
          <p className="mt-2 text-sm text-muted-foreground">✅ ¡Listo! Ya puedes abrirla desde tu pantalla de inicio.</p>
        ) : event ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">Descárgala como app en este dispositivo.</p>
            <button type="button" onClick={() => void install()} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"><Download className="size-4" /> Instalar app</button>
          </>
        ) : isIos ? (
          <p className="mt-2 text-sm text-muted-foreground">En Safari toca <Share className="inline size-4" /> Compartir y luego «Añadir a pantalla de inicio».</p>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Abre el menú ⋮ de tu navegador y elige «Instalar app» o «Añadir a pantalla de inicio».</p>
        )}
      </div>
    </div>
  );
}
