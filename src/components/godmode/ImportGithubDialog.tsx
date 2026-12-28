// Importar desde GitHub: el usuario vincula su cuenta con la app OAuth "Depof", elige un repositorio
// y todos sus archivos se preparan en el espacio (pasan por «Publish Changes» como cualquier importación).
import { useEffect, useMemo, useRef, useState } from "react";
import { Github, Loader2, Lock, Globe, Search, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GodShell } from "./Shell";

const FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-github-import";
type Repo = { fullName: string; name: string; private: boolean; branch: string; sizeKb: number; updatedAt: string | null; description: string | null };
type Resp = { ready?: boolean; clientId?: string | null; ok?: boolean; error?: string; login?: string; avatar?: string | null; handle?: string; repos?: Repo[]; files?: { path: string; content: string }[]; skipped?: number; truncated?: boolean; branch?: string };

async function call(body: unknown): Promise<Resp> {
  let res: Response;
  try {
    res = await fetch(FN, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    return { error: "No se pudo conectar con la importación de GitHub de Depof. Si acaba de añadirse, el dueño de Depof debe desplegar la función depof-github-import." };
  }
  if (res.status === 404) return { error: "La importación de GitHub todavía no está desplegada en Depof (función depof-github-import)." };
  return (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as Resp;
}

const ago = (iso: string | null) => {
  if (!iso) return "";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? "hoy" : days === 1 ? "ayer" : days < 30 ? `hace ${days} días` : new Date(iso).toLocaleDateString();
};

export type GithubImportResult = { repo: string; branch: string; files: { path: string; content: string }[]; skipped: number; truncated: boolean };

export function ImportGithubDialog({ onClose, onImport }: { onClose: () => void; onImport: (result: GithubImportResult) => Promise<void> | void }) {
  const [config, setConfig] = useState<{ ready: boolean; clientId: string | null } | null>(null);
  const [step, setStep] = useState<"intro" | "auth" | "repos" | "pick" | "files" | "done">("intro");
  const [error, setError] = useState("");
  const [account, setAccount] = useState<{ login: string; avatar: string | null; handle: string } | null>(null);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Repo | null>(null);
  const [summary, setSummary] = useState("");
  const stateRef = useRef("");

  useEffect(() => { void call({ action: "config" }).then((c) => { if (!c.ready) setError(c.error ?? "La app de GitHub de Depof aún no tiene sus claves (GITHUB_OAUTH_CLIENT_ID y GITHUB_OAUTH_CLIENT_SECRET) en la función depof-github-import."); setConfig({ ready: !!c.ready, clientId: c.clientId ?? null }); }); }, []);

  useEffect(() => {
    const handle = async (data: { type?: string; code?: string; state?: string; error?: string } | null | undefined) => {
      if (data?.type !== "depof-github-code" || !stateRef.current) return;
      if (data.state !== stateRef.current) return; // es de otra ventana (por ejemplo, Exportar a GitHub)
      stateRef.current = "";
      try { localStorage.removeItem("depof-github-code"); } catch { /* sin almacenamiento */ }
      if (data.error || !data.code) { setError("Cancelaste o GitHub rechazó la autorización."); setStep("intro"); return; }
      setStep("repos");
      const res = await call({ action: "repos", code: data.code, redirectUri: `${window.location.origin}/github/callback` });
      if (!res.ok || !res.handle) { setError(res.error ?? "No se pudieron leer tus repositorios."); setStep("intro"); return; }
      setAccount({ login: res.login ?? "", avatar: res.avatar ?? null, handle: res.handle });
      setRepos(res.repos ?? []);
      setStep("pick");
    };
    // GitHub corta window.opener (COOP): escuchamos también BroadcastChannel y localStorage, como en la exportación.
    const onMessage = (event: MessageEvent) => { if (event.origin === window.location.origin) void handle(event.data); };
    const onStorage = (event: StorageEvent) => { if (event.key === "depof-github-code" && event.newValue) { try { void handle(JSON.parse(event.newValue)); } catch { /* */ } } };
    const checkStored = () => { try { const raw = localStorage.getItem("depof-github-code"); if (raw) { const d = JSON.parse(raw); if (Date.now() - (d.at ?? 0) < 10 * 60_000) void handle(d); } } catch { /* */ } };
    const onVisible = () => { if (document.visibilityState === "visible") checkStored(); };
    let bc: BroadcastChannel | null = null;
    try { bc = new BroadcastChannel("depof-github"); bc.onmessage = (event) => void handle(event.data); } catch { bc = null; }
    window.addEventListener("message", onMessage);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", checkStored);
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.removeEventListener("message", onMessage); window.removeEventListener("storage", onStorage); window.removeEventListener("focus", checkStored); document.removeEventListener("visibilitychange", onVisible); bc?.close(); };
  }, []);

  const connect = () => {
    if (!config?.clientId) return;
    setError("");
    const state = crypto.randomUUID();
    try { localStorage.removeItem("depof-github-code"); } catch { /* */ }
    stateRef.current = state;
    const params = new URLSearchParams({ client_id: config.clientId, redirect_uri: `${window.location.origin}/github/callback`, scope: "repo read:user", state, allow_signup: "true" });
    const popup = window.open(`https://github.com/login/oauth/authorize?${params}`, "depof-github", "width=620,height=760");
    if (!popup) { setError("Tu navegador bloqueó la ventana. Permite ventanas emergentes para Depof."); stateRef.current = ""; return; }
    setStep("auth");
  };

  const importRepo = async () => {
    if (!selected || !account) return;
    setError(""); setStep("files");
    const res = await call({ action: "files", handle: account.handle, repo: selected.fullName, branch: selected.branch });
    if (!res.ok) {
      setError(res.error ?? "No se pudo importar el repositorio.");
      // El token se revoca al terminar; si caducó o falló, hay que volver a conectar.
      setAccount(null); setStep("intro");
      return;
    }
    if (!res.files?.length) { setError("Ese repositorio está vacío o no tiene archivos que Depof pueda importar."); setAccount(null); setStep("intro"); return; }
    try {
      await onImport({ repo: selected.fullName, branch: res.branch ?? selected.branch, files: res.files, skipped: res.skipped ?? 0, truncated: !!res.truncated });
      setSummary(`${res.files.length} archivos de ${selected.fullName}${res.skipped ? ` · ${res.skipped} omitidos (binarios, node_modules o muy grandes)` : ""}`);
      setStep("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron preparar los archivos."); setAccount(null); setStep("intro");
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return q ? repos.filter((r) => r.fullName.toLocaleLowerCase().includes(q)) : repos;
  }, [repos, query]);

  return (
    <GodShell title="Importar con GitHub" icon={<Github className="size-5" />} onClose={onClose} wide={step === "pick"}>
      <style>{`
        @keyframes depofGhIn { from { opacity: 0; transform: translateY(10px) scale(.97) } to { opacity: 1; transform: none } }
        @keyframes depofGhPulse { 0%,100% { transform: scale(1) } 50% { transform: scale(1.08) } }
        @keyframes depofGhFlow { 0% { transform: translateX(-14px); opacity: 0 } 50% { opacity: 1 } 100% { transform: translateX(14px); opacity: 0 } }
        .depof-gh-in { animation: depofGhIn .35s ease-out both }
        .depof-gh-pulse { animation: depofGhPulse 1.6s ease-in-out infinite }
        .depof-gh-flow span { display: inline-block; animation: depofGhFlow 1.2s linear infinite }
        @media (prefers-reduced-motion: reduce) { .depof-gh-in, .depof-gh-pulse, .depof-gh-flow span { animation: none } }
      `}</style>
      <div key={step} className="depof-gh-in">
        {!config ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Preparando…</p>
        : !config.ready ? (
          <div className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            <p className="font-semibold">La importación con GitHub todavía no está activa 🛠️</p>
            <p className="text-muted-foreground">{error || "El dueño de Depof debe terminar de configurarla. Mientras tanto puedes usar «Importar»."}</p>
          </div>
        ) : step === "done" ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 className="mx-auto size-12 text-primary" />
            <p className="font-semibold">¡Repositorio listo en tu espacio!</p>
            <p className="text-sm text-muted-foreground">{summary}</p>
            <p className="text-xs text-muted-foreground">Pulsa «Publish Changes» para enviar los archivos a revisión, como en cualquier importación.</p>
            <Button className="w-full" onClick={onClose}>Listo</Button>
          </div>
        ) : step === "pick" && account ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm">
              {account.avatar ? <img src={account.avatar} alt="" className="size-7 rounded-full" /> : <Github className="size-6" />}
              <span>Conectado como <b>{account.login}</b></span>
            </div>
            <label className="flex items-center gap-2 rounded-md border px-3 py-2">
              <Search className="size-4 text-muted-foreground" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar repositorio" className="w-full bg-transparent text-sm outline-none" autoFocus />
            </label>
            <ul className="max-h-[45dvh] space-y-1 overflow-y-auto" role="listbox" aria-label="Tus repositorios">
              {filtered.length === 0 && <li className="p-3 text-center text-sm text-muted-foreground">{repos.length ? "Ningún repositorio coincide." : "Tu cuenta no tiene repositorios."}</li>}
              {filtered.map((r) => (
                <li key={r.fullName}>
                  <button type="button" role="option" aria-selected={selected?.fullName === r.fullName} onClick={() => setSelected(r)}
                    className={`flex w-full items-start gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors ${selected?.fullName === r.fullName ? "border-primary bg-primary/10" : "hover:bg-muted"}`}>
                    {r.private ? <Lock className="mt-0.5 size-4 shrink-0" /> : <Globe className="mt-0.5 size-4 shrink-0" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{r.fullName}</span>
                      {r.description && <span className="block truncate text-xs text-muted-foreground">{r.description}</span>}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{ago(r.updatedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {error && <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}
            <Button className="w-full bg-[#24292f] text-white hover:bg-[#32383f]" disabled={!selected} onClick={() => void importRepo()}>
              <Github className="size-4" />{selected ? `Importar ${selected.name}` : "Elige un repositorio"}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-3 py-2">
              <span className={`grid size-12 place-items-center rounded-xl bg-[#24292f] text-white shadow ${step !== "intro" ? "depof-gh-pulse" : ""}`}><Github className="size-7" /></span>
              <span className="depof-gh-flow w-8 text-center text-2xl text-primary"><span>›</span></span>
              <img src="/pwa-icon-192.png" alt="Depof" className="size-12 rounded-xl shadow" />
            </div>
            <p className="text-center text-sm text-muted-foreground">
              {step === "auth" ? "Autoriza la app Depof en la ventana de GitHub…" : step === "repos" ? "Leyendo tus repositorios…" : step === "files" ? `Trayendo los archivos de ${selected?.fullName ?? "tu repositorio"}…` : <>Vincula tu cuenta de GitHub con la app <b>Depof</b>, elige un repositorio y todos sus archivos se pondrán en este espacio.</>}
            </p>
            {error && <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}
            <Button className="w-full bg-[#24292f] text-white hover:bg-[#32383f]" disabled={step !== "intro"} onClick={connect}>
              {step === "intro" ? <><Github className="size-4" />Vincular GitHub</> : <><Loader2 className="size-4 animate-spin" />{step === "auth" ? "Esperando tu permiso en GitHub…" : step === "repos" ? "Cargando repositorios…" : "Importando…"}</>}
            </Button>
            {step === "auth" && <button type="button" className="w-full text-xs text-muted-foreground underline" onClick={() => { stateRef.current = ""; setStep("intro"); }}>Cancelar</button>}
            <p className="text-xs text-muted-foreground">🔒 Depof usa el permiso solo para esta importación y lo revoca al terminar. No guarda tu cuenta ni tu token. Se omiten node_modules, binarios que no sean imágenes y archivos de más de 3 MB.</p>
          </div>
        )}
      </div>
    </GodShell>
  );
}
