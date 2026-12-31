// Depof models: todos los modelos gratis de Depof sin API key, por categorías, con prueba y comando chatdepofAi.
// También permite añadir proxies propios en JSON (.depof/proxies.json).
import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Cpu, Loader2, Play, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { providerLogo } from "@/lib/depofGateway";
import { CATEGORY_LABELS, PROXIES_META, PROXY_EXAMPLE, loadDepofModels, parseProxies, proxyAsModel, runModel, snippetFor, type DepofModel, type DepofModelsCatalog, type DepofProxy, type ModelCategory } from "@/lib/depofModels";
import { useMeta } from "@/components/pro/useMeta";
import { logActivity } from "@/lib/depofMeta";
import { loadServerGenerateConfig, testGenerate, type ServerGenerateConfig } from "@/lib/generateDepofai";

type Tab = "todos" | ModelCategory | "proxies" | "generate";
const TABS: { id: Tab; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "texto", label: CATEGORY_LABELS.texto },
  { id: "multimodal", label: CATEGORY_LABELS.multimodal },
  { id: "imagen", label: CATEGORY_LABELS.imagen },
  { id: "video", label: CATEGORY_LABELS.video },
  { id: "audio", label: CATEGORY_LABELS.audio },
  { id: "proxies", label: "Proxies JSON" },
  { id: "generate", label: "GenerateDepofai" },
];

function tagsOf(m: DepofModel) {
  const t: string[] = [];
  if (m.source === "proxy") t.push("Proxy");
  if (m.source === "lovable") t.push("Lovable Gateway");
  if (m.output.includes("image")) t.push("Genera imágenes");
  if (m.output.includes("video")) t.push("Genera video");
  if (m.output.includes("audio")) t.push("Genera audio");
  if (m.input.includes("image") || m.vision) t.push("Ve imágenes");
  if (m.input.includes("video")) t.push("Entiende video");
  if (m.input.includes("audio")) t.push("Escucha audio");
  if (m.tools) t.push("Funciones");
  if (m.reasoning) t.push("Razona");
  t.push("Sin API key");
  return t;
}

function ModelCard({ model, proxies }: { model: DepofModel; proxies: DepofProxy[] }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [prompt, setPrompt] = useState(model.output.includes("text") ? "Hola, ¿quién eres?" : "un gato astronauta en la luna");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: "text" | "media"; value: string } | null>(null);
  const [error, setError] = useState("");
  const logo = model.source === "proxy" ? null : providerLogo(model.provider);
  const copy = async () => { await navigator.clipboard.writeText(snippetFor(model)); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const run = async () => {
    setBusy(true); setError(""); setResult(null);
    try { setResult(await runModel(model, prompt, proxies)); }
    catch (e) { setError(e instanceof Error ? e.message : "No respondió."); }
    finally { setBusy(false); }
  };
  const isVideo = model.output.includes("video");
  const isAudio = model.output.includes("audio") && !model.output.includes("text");
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      <div className="flex items-start gap-2">
        {logo ? <img src={logo} alt="" className="mt-0.5 size-5 shrink-0" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} /> : <Cpu className="mt-0.5 size-5 shrink-0 text-muted-foreground" />}
        <div className="min-w-0 flex-1">
          <b className="block truncate text-sm">{model.name}</b>
          <code className="block truncate text-[11px] text-muted-foreground">{model.id}</code>
        </div>
      </div>
      {model.description && <p className="line-clamp-2 text-xs text-muted-foreground">{model.description}</p>}
      <div className="flex flex-wrap gap-1">{tagsOf(model).map((t) => <span key={t} className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">{t}</span>)}</div>
      <div className="mt-auto flex gap-2 pt-1">
        <Button size="sm" variant="outline" className="flex-1" onClick={() => void copy()}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}<span>{copied ? "Copiado" : "Copiar comando"}</span></Button>
        <Button size="sm" variant={open ? "secondary" : "outline"} onClick={() => setOpen((v) => !v)}><Play className="size-4" /><span>Probar</span></Button>
      </div>
      {open && (
        <div className="space-y-2 border-t pt-2">
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2} className="w-full resize-y rounded-md border bg-background p-2 text-sm" />
          <Button size="sm" className="w-full" disabled={busy || !prompt.trim()} onClick={() => void run()}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}<span>{busy ? "Pensando…" : "Enviar"}</span></Button>
          {error && <p className="rounded-md border border-red-500/40 bg-red-500/10 p-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
          {result?.kind === "text" && <p className="max-h-60 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-2 text-sm">{result.value || "(sin texto)"}</p>}
          {result?.kind === "media" && (isVideo ? <video src={result.value} controls className="w-full rounded-md" /> : isAudio ? <audio src={result.value} controls className="w-full" /> : <img src={result.value} alt={prompt} className="w-full rounded-md" />)}
        </div>
      )}
    </div>
  );
}

function ProxiesEditor({ spaceId, userName, canEdit }: { spaceId: string; userName: string; canEdit: boolean }) {
  const { value, loading, error, update } = useMeta<DepofProxy[]>(spaceId, PROXIES_META, []);
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => { if (!touched) setText(JSON.stringify(value.length ? value : [], null, 2)); }, [value, touched]);
  const save = async () => {
    try {
      const list = parseProxies(text);
      await update(() => list);
      setTouched(false);
      setStatus(`🟢 Guardado: ${list.length} proxy(s) en .depof/proxies.json`);
      void logActivity(spaceId, userName, "actualizó los proxies de Depof models", ".depof/proxies.json");
    } catch (e) { setStatus(`🔴 ${e instanceof Error ? e.message : "No se pudo guardar."}`); }
  };
  return (
    <div className="space-y-3 text-sm">
      <p className="text-muted-foreground">Añade tus propios proxies en JSON. Cada uno aparece como modelo <code>proxy/nombre</code> y responde con <code>chatdepofAi</code>. Los de <b>texto</b> deben ser compatibles con OpenAI (<code>/chat/completions</code>); los de imagen, video o audio reciben <code>{"{ model, prompt }"}</code> y devuelven <code>url</code>, <code>b64_json</code> o el archivo.</p>
      <p className="rounded-md border border-orange-500/40 bg-orange-500/10 p-2 text-xs">Los proxies se llaman desde el navegador de quien visita tu web: no pongas claves secretas en <code>headers</code>, porque cualquiera podría verlas.</p>
      {loading ? <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Cargando…</p> : (
        <textarea value={text} readOnly={!canEdit} onChange={(e) => { setText(e.target.value); setTouched(true); setStatus(""); }} rows={14} spellCheck={false} className="w-full resize-y rounded-md border bg-background p-2 font-mono text-xs" />
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void save()}><Check className="size-4" /><span>Guardar proxies</span></Button>
          <Button size="sm" variant="outline" onClick={() => { let cur: DepofProxy[] = []; try { cur = parseProxies(text); } catch { /* empieza de cero */ } setText(JSON.stringify([...cur, { ...PROXY_EXAMPLE[0], name: `mi-proxy-${cur.length + 1}` }], null, 2)); setTouched(true); }}><Plus className="size-4" /><span>Añadir ejemplo</span></Button>
        </div>
      )}
      {status && <p>{status}</p>}
    </div>
  );
}

const GENERATE_SNIPPET = `<p id="respuesta">…</p>
<script>
  GenerateDepofai.text("Escribe un saludo para mi web").then((t) => respuesta.textContent = t);
  // Conversación con memoria: GenerateDepofai.chat("Hola")
  // JSON: GenerateDepofai.json("3 ideas de nombres") · Imagen: GenerateDepofai.image("un gato")
</script>`;

function GenerateEditor() {
  const [cfg, setCfg] = useState<ServerGenerateConfig | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [prompt, setPrompt] = useState("Hola, ¿qué puedes hacer?");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => { loadServerGenerateConfig().then(setCfg).catch((e) => setLoadErr(e instanceof Error ? e.message : "No se pudo cargar.")); }, []);
  const test = async () => {
    if (!cfg) return;
    setBusy(true); setAnswer("");
    try { setAnswer(await testGenerate(cfg, prompt)); }
    catch (e) { setAnswer("⚠️ " + (e instanceof Error ? e.message : "No respondió.")); }
    finally { setBusy(false); }
  };
  const field = "w-full rounded-md border bg-background px-2 py-1.5 text-sm";
  if (loadErr) return <p className="text-sm text-red-500">{loadErr}</p>;
  if (!cfg) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Consultando Supabase Depof…</p>;
  const row = (k: string, v: string) => <div className="flex justify-between gap-3 border-b py-1 last:border-0"><span className="text-muted-foreground">{k}</span><span className="truncate font-medium">{v}</span></div>;
  return (
    <div className="space-y-3 text-sm">
      <p className="text-muted-foreground">La configuración de <code>GenerateDepofai</code> es automática: no hay que rellenar nada. Se consulta en Supabase Depof, que usa su <code>GEMINI_API_KEY</code>. Funciona en tu espacio, en el de colaboradores aprobados, en espacios públicos y en la web publicada.</p>
      <div className="rounded-md border p-2 text-xs">
        {row("Origen", cfg.gemini ? "Supabase Depof · GEMINI_API_KEY" : "Supabase Depof · respaldo gratis")}
        {row("Modelo", cfg.modeloActivo || "automático")}
        {row("Si falla", "otro modelo gratis de Depof")}
        {row("Imágenes", cfg.imagenActiva || "automático")}
        {row("Tono · idioma", `${cfg.tono} · ${cfg.idioma}`)}
      </div>
      <div className="space-y-2 rounded-md border p-2">
        <b className="text-xs">Probar</b>
        <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2} className={field} />
        <Button size="sm" className="w-full" disabled={busy || !prompt.trim()} onClick={() => void test()}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}<span>{busy ? "Pensando…" : "Enviar"}</span></Button>
        {answer && <p className="max-h-60 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-2">{answer}</p>}
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between"><b className="text-xs">Úsalo en tu web</b>
          <Button size="sm" variant="ghost" onClick={() => void navigator.clipboard.writeText(GENERATE_SNIPPET).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}<span>{copied ? "Copiado" : "Copiar"}</span></Button></div>
        <pre className="overflow-auto rounded-md bg-muted p-2 text-xs">{GENERATE_SNIPPET}</pre>
      </div>
    </div>
  );
}

export function DepofModelsDialog({ spaceId, userName, canEdit, onClose }: { spaceId: string; userName: string; canEdit: boolean; onClose: () => void }) {
  const [closing, setClosing] = useState(false);
  const close = () => { if (closing) return; setClosing(true); window.setTimeout(onClose, 360); };
  const [catalog, setCatalog] = useState<DepofModelsCatalog | null>(null);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState<Tab>("todos");
  const [query, setQuery] = useState("");
  const proxies = useMeta<DepofProxy[]>(spaceId, PROXIES_META, []);
  useEffect(() => { loadDepofModels().then(setCatalog).catch((e) => setLoadError(e instanceof Error ? e.message : "No se pudo cargar.")); }, []);
  const proxyList = useMemo(() => { try { return parseProxies(JSON.stringify(proxies.value ?? [])); } catch { return []; } }, [proxies.value]);
  const all = useMemo(() => [...(catalog?.models ?? []), ...proxyList.map(proxyAsModel)], [catalog, proxyList]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (tab === "generate") return [];
    return all.filter((m) => (tab === "todos" || tab === "proxies" || m.categories.includes(tab)) && (!q || `${m.name} ${m.id} ${m.provider} ${m.description}`.toLowerCase().includes(q)));
  }, [all, tab, query]);
  const count = (t: Tab) => t === "generate" ? "IA" : t === "todos" ? all.length : t === "proxies" ? proxyList.length : all.filter((m) => m.categories.includes(t)).length;
  return (
    <>
      <style>{`@keyframes depofModelsBackdropIn{from{opacity:0}to{opacity:1}}@keyframes depofModelsBackdropOut{from{opacity:1}to{opacity:0}}@keyframes depofModelsPanelIn{0%{opacity:0;transform:translateY(28px) scale(.965);filter:blur(8px)}65%{opacity:1;transform:translateY(-3px) scale(1.008);filter:blur(0)}100%{opacity:1;transform:translateY(0) scale(1)}}@keyframes depofModelsPanelOut{from{opacity:1;transform:translateY(0) scale(1);filter:blur(0)}to{opacity:0;transform:translateY(18px) scale(.975);filter:blur(6px)}}.depof-models-backdrop{animation:depofModelsBackdropIn .32s ease-out both}.depof-models-backdrop.is-closing{animation:depofModelsBackdropOut .34s ease-in both}.depof-models-panel{animation:depofModelsPanelIn .55s cubic-bezier(.2,.8,.2,1) both}.depof-models-panel.is-closing{animation:depofModelsPanelOut .34s cubic-bezier(.4,0,1,1) both}@media(prefers-reduced-motion:reduce){.depof-models-backdrop,.depof-models-backdrop.is-closing,.depof-models-panel,.depof-models-panel.is-closing{animation-duration:.01ms!important}}`}</style>
      <div className={`fixed inset-0 z-50 flex items-stretch justify-center bg-black/60 p-0 sm:p-4 depof-models-backdrop${closing ? " is-closing" : ""}`} role="dialog" aria-modal="true" aria-label="Depof models">
      <div className={`flex min-h-0 w-full max-w-6xl flex-col overflow-hidden border bg-background text-foreground sm:rounded-xl depof-models-panel${closing ? " is-closing" : ""}`}>
        <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
          <Cpu className="size-5 text-primary" />
          <b className="font-mono text-primary">depof</b>
          <span className="min-w-0 flex-1 truncate font-semibold">Depof models</span>
          <Button variant="ghost" size="icon" onClick={close} aria-label="Cerrar"><X /></Button>
        </div>
        <div className="shrink-0 space-y-2 border-b px-3 py-2">
          <p className="text-xs text-muted-foreground">Todos los modelos funcionan sin API key: los servidores de Depof los gestionan. Úsalos en tu web con <code className="rounded bg-muted px-1">await chatdepofAi("Hola")</code> o <code className="rounded bg-muted px-1">await chatdepofAi.image("un gato")</code>.</p>
          <div className="flex gap-1 overflow-x-auto pb-1">
            {TABS.map((t) => <Button key={t.id} size="sm" variant={tab === t.id ? "default" : "outline"} className="shrink-0" onClick={() => setTab(t.id)}>{t.label} <span className="ml-1 text-[10px] opacity-70">{count(t.id)}</span></Button>)}
          </div>
          {tab !== "proxies" && tab !== "generate" && <label className="flex items-center gap-2 rounded-md border bg-background px-2"><Search className="size-4 text-muted-foreground" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar modelo, proveedor…" className="h-8 flex-1 bg-transparent text-sm outline-none" /></label>}
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-4">
          {tab === "generate" ? <GenerateEditor /> : tab === "proxies" ? <ProxiesEditor spaceId={spaceId} userName={userName} canEdit={canEdit} /> : loadError ? <p className="text-sm text-red-500">{loadError}</p> : !catalog ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Cargando modelos…</p>
          ) : (
            <>
              {tab === "video" && <p className="mb-3 rounded-md border bg-muted/40 p-2 text-xs text-muted-foreground">Estos modelos entienden videos. Para generar videos, añade un proxy JSON de tipo «video».</p>}
              {tab === "audio" && <p className="mb-3 rounded-md border bg-muted/40 p-2 text-xs text-muted-foreground">Estos modelos escuchan audio. Para generar voz o música, añade un proxy JSON de tipo «audio».</p>}
              {shown.length ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{shown.map((m) => <ModelCard key={m.id} model={m} proxies={proxyList} />)}</div> : <p className="text-sm text-muted-foreground">No hay modelos aquí todavía.</p>}
            </>
          )}
        </div>
      </div>
      </div>
    </>
  );
}
