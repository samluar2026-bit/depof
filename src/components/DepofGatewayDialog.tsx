import { useEffect, useMemo, useState } from "react";
import { X, Loader2, Copy, Check, AlertTriangle, Ban, Wrench, Eye, Brain, Braces, AudioLines, Film, Type, KeyRound, ImagePlus, Clapperboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GatewayIcon } from "@/components/GatewayIcon";
import { useUserName } from "@/lib/user";
import {
  GATEWAY_MAX_DAILY, GATEWAY_MAX_TOKENS, GATEWAY_PUBLIC_BASE, createGatewayKey, gatewayConfigText, loadGatewayCatalog, providerLogo, revokeGatewayKey,
  type GatewayCatalog, type GatewayFeatures, type GatewayKey, type GatewayModel,
} from "@/lib/depofGateway";
import { EXTERNAL_MODELS, VIDEO_NOTE, externalConfigText, type ExternalModel } from "@/lib/pollinations";

const FEATURE_INFO: { key: keyof GatewayFeatures; label: string; icon: typeof Wrench; toggle: boolean }[] = [
  { key: "tools", label: "Tools", icon: Wrench, toggle: true },
  { key: "vision", label: "Imágenes", icon: Eye, toggle: true },
  { key: "reasoning", label: "Razonamiento", icon: Brain, toggle: true },
  { key: "json", label: "JSON", icon: Braces, toggle: true },
  { key: "audio", label: "Audio", icon: AudioLines, toggle: false },
  { key: "video", label: "Vídeo", icon: Film, toggle: false },
];
// Etiquetas de lo que el modelo GENERA (según output_modalities de OpenRouter).
const OUTPUT_TAGS: { key: string; label: string; icon: typeof Wrench }[] = [
  { key: "image", label: "Genera imágenes", icon: ImagePlus },
  { key: "video", label: "Genera vídeo", icon: Clapperboard },
];
const fmt = (n: number) => n.toLocaleString("es");

function Logo({ provider, size = 20 }: { provider: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const src = providerLogo(provider);
  if (!src || failed) return <span className="grid shrink-0 place-items-center rounded bg-primary/15 font-mono text-[10px] font-bold uppercase text-primary" style={{ width: size, height: size }}>{provider.slice(0, 2)}</span>;
  return <img src={src} alt="" width={size} height={size} className="shrink-0 rounded bg-white p-0.5" onError={() => setFailed(true)} />;
}

const EXTERNAL_PROVIDER = "pollinations";

export function DepofGatewayDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { name } = useUserName();
  const [catalog, setCatalog] = useState<GatewayCatalog | null>(null);
  const [loadError, setLoadError] = useState("");
  const [provider, setProvider] = useState("");
  const [model, setModel] = useState<GatewayModel | null>(null);
  const [label, setLabel] = useState("Mi web");
  const [features, setFeatures] = useState<Partial<GatewayFeatures>>({});
  const [daily, setDaily] = useState(100);
  const [tokens, setTokens] = useState("4096");
  const [reserve, setReserve] = useState(20);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [result, setResult] = useState<GatewayKey | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [ext, setExt] = useState<ExternalModel | null>(null);
  const [copiedExt, setCopiedExt] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const [revokeError, setRevokeError] = useState("");
  const [manualKey, setManualKey] = useState("");
  const [manualMsg, setManualMsg] = useState("");

  useEffect(() => {
    if (!open || catalog) return;
    setLoadError("");
    loadGatewayCatalog().then((c) => { setCatalog(c); setProvider(Object.keys(c.providers)[0] ?? ""); }).catch((e) => setLoadError(e instanceof Error ? e.message : "No se pudo cargar."));
  }, [open, catalog]);

  const providers = useMemo(() => {
    if (!catalog) return [];
    const list = Object.entries(catalog.providers).map(([id, label]) => ({ id, label, count: catalog.models.filter((m) => m.provider === id).length, noKey: false }));
    return [...list, { id: EXTERNAL_PROVIDER, label: "Pollinations", count: EXTERNAL_MODELS.length, noKey: true }];
  }, [catalog]);
  const models = useMemo(() => catalog?.models.filter((m) => m.provider === provider) ?? [], [catalog, provider]);

  const modelMax = Math.min(GATEWAY_MAX_TOKENS, model?.maxOutput ?? GATEWAY_MAX_TOKENS);
  const tokensNum = Number(tokens);
  const tokensError = !Number.isFinite(tokensNum) || tokensNum < 1 ? "Pon un número de tokens."
    : tokensNum > GATEWAY_MAX_TOKENS ? `No se puede: el máximo es ${fmt(GATEWAY_MAX_TOKENS)} tokens.`
    : tokensNum > modelMax ? `Este modelo responde como máximo ${fmt(modelMax)} tokens.` : "";

  const pick = (m: GatewayModel) => {
    setModel(m); setResult(null); setSaveError("");
    setFeatures({ tools: m.features.tools, vision: m.features.vision, reasoning: m.features.reasoning, json: m.features.json });
    const max = Math.min(GATEWAY_MAX_TOKENS, m.maxOutput ?? GATEWAY_MAX_TOKENS);
    if (Number(tokens) > max) setTokens(String(Math.min(4096, max)));
  };
  const setDailyClamped = (v: number) => { const d = Math.min(Math.max(Math.round(v) || 1, 1), GATEWAY_MAX_DAILY); setDaily(d); setReserve((r) => Math.min(r, d)); };

  const create = async () => {
    if (!model || tokensError || !name) return;
    setSaving(true); setSaveError("");
    setRevoked(false); setRevokeError("");
    try { setResult(await createGatewayKey({ owner: name, label, model: model.id, features, max_tokens: tokensNum, daily_requests: daily, task_reserve: reserve })); }
    catch (e) { setSaveError(e instanceof Error ? e.message : "No se pudo crear."); }
    finally { setSaving(false); }
  };
  const copy = async () => { if (!result) return; await navigator.clipboard.writeText(gatewayConfigText(result)); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const copyExt = async () => { if (!ext) return; await navigator.clipboard.writeText(externalConfigText(ext, GATEWAY_PUBLIC_BASE)); setCopiedExt(true); setTimeout(() => setCopiedExt(false), 2000); };
  const copyApiKey = async () => { if (!result) return; await navigator.clipboard.writeText(result.key); setCopiedKey(true); setTimeout(() => setCopiedKey(false), 2000); };

  const revokeResult = async () => {
    if (!result || !window.confirm("¿Revocar esta API key? Dejará de funcionar para siempre en todas las webs que la usen. No se puede deshacer.")) return;
    setRevoking(true); setRevokeError("");
    try { await revokeGatewayKey(result.key); setRevoked(true); }
    catch (e) { setRevokeError(e instanceof Error ? e.message : "No se pudo revocar."); }
    finally { setRevoking(false); }
  };
  const revokeManual = async () => {
    const key = manualKey.trim();
    if (!/^dgw_[a-f0-9]{48}$/.test(key)) { setManualMsg("Pega una clave completa que empiece por dgw_."); return; }
    if (!window.confirm("¿Revocar esta API key? Dejará de funcionar para siempre. No se puede deshacer.")) return;
    setRevoking(true); setManualMsg("");
    try { const r = await revokeGatewayKey(key); setManualMsg(`✅ Clave revocada${r.label ? ` («${r.label}»)` : ""}. Ya no funciona.`); setManualKey(""); }
    catch (e) { setManualMsg(e instanceof Error ? e.message : "No se pudo revocar."); }
    finally { setRevoking(false); }
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-2 sm:p-4" role="dialog" aria-label="Modelos de Depof Gateway">
      <div className="relative flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border bg-background shadow-lg">
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2 className="flex items-center gap-2 font-mono text-lg font-bold"><GatewayIcon className="size-5 text-primary" /> Depof Gateway</h2>
          <button onClick={onClose} className="text-muted-foreground" aria-label="Cerrar"><X className="size-5" /></button>
        </div>
        <div className="space-y-5 overflow-y-auto p-5">
          {loadError && <p className="text-sm text-destructive">{loadError}</p>}
          {!catalog && !loadError && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Buscando los modelos disponibles…</p>}
          {catalog && <>
            <p className="text-xs text-muted-foreground">{catalog.models.length + EXTERNAL_MODELS.length} modelos gratis disponibles ahora mismo (la lista se actualiza sola y no muestra modelos retirados). Endpoint compatible con OpenAI: <span className="font-mono">{GATEWAY_PUBLIC_BASE}/chat/completions</span></p>
            {!catalog.configured && <p className="flex items-start gap-2 rounded-md border border-orange-400/50 bg-orange-400/10 p-2 text-xs text-orange-600 dark:text-orange-300"><AlertTriangle className="mt-0.5 size-4 shrink-0" /> Puedes crear tu configuración, pero las respuestas empezarán a funcionar cuando Depof active su conexión con OpenRouter.</p>}

            <section>
              <h3 className="mb-2 text-sm font-semibold">1. Proveedor</h3>
              <div className="flex flex-wrap gap-2">
                {providers.map((p) => (
                  <button key={p.id} onClick={() => { setProvider(p.id); setModel(null); setResult(null); setExt(null); }} className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm transition ${provider === p.id ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"}`}>
                    <Logo provider={p.id} /> {p.label} <span className="text-xs text-muted-foreground">{p.count}</span>{p.noKey && <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] text-primary">Sin API key</span>}
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-sm font-semibold">2. Modelo</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {models.map((m) => (
                  <button key={m.id} onClick={() => pick(m)} className={`rounded-md border p-3 text-left transition ${model?.id === m.id ? "border-primary bg-primary/10" : "hover:bg-muted"}`}>
                    <div className="flex items-center gap-2"><Logo provider={m.provider} size={24} /><span className="min-w-0 truncate font-medium">{m.name}</span></div>
                    <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">{m.id}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      <span className="flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px]"><Type className="size-3" />Texto</span>
                      {FEATURE_INFO.filter((f) => m.features[f.key]).map((f) => <span key={f.key} className="flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px]"><f.icon className="size-3" />{f.label}</span>)}
                      {OUTPUT_TAGS.filter((t) => m.output.includes(t.key)).map((t) => <span key={t.key} className="flex items-center gap-1 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] text-primary"><t.icon className="size-3" />{t.label}</span>)}
                    </div>
                    <p className="mt-2 text-[11px] text-muted-foreground">Contexto {fmt(m.context)}{m.maxOutput ? ` · respuesta máx. ${fmt(m.maxOutput)}` : ""}{m.expires ? ` · se retira el ${m.expires}` : ""}</p>
                  </button>
                ))}
                {provider === EXTERNAL_PROVIDER && EXTERNAL_MODELS.map((m) => (
                  <button key={m.id} onClick={() => { setExt(m); setCopiedExt(false); }} className={`rounded-md border p-3 text-left transition ${ext?.id === m.id ? "border-primary bg-primary/10" : "hover:bg-muted"}`}>
                    <div className="flex items-center gap-2"><Logo provider={EXTERNAL_PROVIDER} size={24} /><span className="min-w-0 truncate font-medium">{m.name}</span></div>
                    <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">{m.id}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {m.kind === "imagen"
                        ? <span className="flex items-center gap-1 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] text-primary"><ImagePlus className="size-3" />Genera imágenes</span>
                        : <span className="flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px]"><Type className="size-3" />Texto</span>}
                      {m.tags.filter((t) => t !== "Texto" && t !== "Genera imágenes").map((t) => <span key={t} className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] ${t === "Sin API key" ? "bg-primary/15 text-primary" : "bg-muted"}`}>{t === "Tools" && <Wrench className="size-3" />}{t}</span>)}
                    </div>
                    <p className="mt-2 text-[11px] text-muted-foreground">{m.description}</p>
                  </button>
                ))}
              </div>
              {provider === EXTERNAL_PROVIDER && <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground"><Clapperboard className="size-3.5" /> {VIDEO_NOTE}</p>}
            </section>

            {ext && provider === EXTERNAL_PROVIDER && (
              <section className="space-y-3 rounded-md border p-4">
                <h3 className="text-sm font-semibold">3. Usar {ext.name}</h3>
                <p className="text-xs text-muted-foreground">Gratis y sin API key: no hace falta crear configuración ni clave. Límites de Pollinations: ritmo bajo{ext.kind === "imagen" ? " e imágenes de hasta 768×768" : ""}. Endpoint: <span className="font-mono">{GATEWAY_PUBLIC_BASE}/{ext.kind === "imagen" ? "images/generations" : "chat/completions"}</span></p>
                <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-[11px] leading-relaxed"><code>{externalConfigText(ext, GATEWAY_PUBLIC_BASE)}</code></pre>
                <Button className="w-full" onClick={() => void copyExt()}>{copiedExt ? <><Check /> ¡Copiado!</> : <><Copy /> Copiar código</>}</Button>
              </section>
            )}

            {model && !result && (
              <section className="space-y-4 rounded-md border p-4">
                <h3 className="text-sm font-semibold">3. Gestión de {model.name}</h3>
                <label className="block text-sm">Nombre de la configuración
                  <input value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" />
                </label>
                {FEATURE_INFO.some((f) => f.toggle && model.features[f.key]) && (
                  <div>
                    <p className="mb-2 text-sm">Funciones del modelo</p>
                    <div className="flex flex-wrap gap-2">
                      {FEATURE_INFO.filter((f) => f.toggle && model.features[f.key]).map((f) => (
                        <button key={f.key} type="button" onClick={() => setFeatures((x) => ({ ...x, [f.key]: !x[f.key] }))} aria-pressed={!!features[f.key]} className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${features[f.key] ? "border-green-600 bg-green-600/10 text-green-700 dark:text-green-400" : "text-muted-foreground"}`}>
                          <f.icon className="size-3" /> {f.label}: {features[f.key] ? "activado" : "desactivado"}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <label className="block text-sm">Cuota: peticiones por día <b>{fmt(daily)}</b> <span className="text-xs text-muted-foreground">(máx. {GATEWAY_MAX_DAILY})</span>
                  <input type="range" min={1} max={GATEWAY_MAX_DAILY} value={daily} onChange={(e) => setDailyClamped(Number(e.target.value))} className="mt-1 w-full accent-primary" />
                </label>
                <label className="block text-sm">Tokens máximos por respuesta
                  <input type="number" min={1} max={modelMax} value={tokens} onChange={(e) => setTokens(e.target.value)} className={`mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm ${tokensError ? "border-destructive" : ""}`} />
                  <span className={`mt-1 block text-xs ${tokensError ? "text-destructive" : "text-muted-foreground"}`}>{tokensError || `Puedes elegir hasta ${fmt(modelMax)}.`}</span>
                </label>
                <label className="block text-sm">Reserva para tareas <b>{fmt(reserve)}</b> peticiones
                  <input type="range" min={0} max={daily} value={reserve} onChange={(e) => setReserve(Number(e.target.value))} className="mt-1 w-full accent-primary" />
                  <span className="mt-1 block text-xs text-muted-foreground">Las peticiones normales nunca gastan esta parte. Queda guardada para las tareas de la IA (peticiones con tools o con la cabecera X-Depof-Task: 1), así tu web no se queda sin cuota a mitad de una tarea.</span>
                </label>
                <p className="text-xs text-muted-foreground">Ritmo máximo: {catalog.limits.perMinute} peticiones por minuto. La cuota se reinicia cada día a las 00:00 UTC.</p>
                {saveError && <p className="text-sm text-destructive">{saveError}</p>}
                <Button className="w-full" disabled={saving || !!tokensError || !name} onClick={() => void create()}>{saving ? <><Loader2 className="animate-spin" /> Creando…</> : <><KeyRound /> Crear configuración</>}</Button>
              </section>
            )}

            {result && (
              <section className="space-y-3 rounded-md border border-green-600/50 p-4">
                <h3 className="font-semibold text-green-700 dark:text-green-400">✅ Configuración lista</h3>
                <p className="text-xs text-muted-foreground">Copia la configuración ahora: la clave solo se muestra esta vez. Guárdala en un secreto del servidor de tu web.</p>
                <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-[11px] leading-relaxed"><code>{gatewayConfigText(result)}</code></pre>
                <Button className="w-full" onClick={() => void copy()}>{copied ? <><Check /> ¡Copiado!</> : <><Copy /> Copiar configuración</>}</Button>
                <Button variant="outline" className="w-full" onClick={() => void copyApiKey()}>{copiedKey ? <><Check /> ¡API Key copiada!</> : <><KeyRound /> Copiar API Key</>}</Button>
                <Button variant="outline" className="w-full" onClick={() => { setResult(null); setModel(null); setRevoked(false); }}>Configurar otro modelo</Button>
                <div className="space-y-2 border-t pt-3">
                  <p className="text-xs text-muted-foreground">CORS ya está configurado: puedes llamar al Gateway desde cualquier dominio. Si la clave se filtra o ya no la usas, revócala.</p>
                  {revoked
                    ? <p className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-center text-sm font-medium text-destructive">🚫 API key revocada. Ya no funciona en ninguna web.</p>
                    : <Button variant="destructive" className="w-full" disabled={revoking} onClick={() => void revokeResult()}>{revoking ? <><Loader2 className="animate-spin" /> Revocando…</> : <><Ban /> Revocar clave API key DGW</>}</Button>}
                  {revokeError && <p className="text-sm text-destructive">{revokeError}</p>}
                </div>
              </section>
            )}

            <details className="rounded-md border p-3 text-sm">
              <summary className="cursor-pointer font-medium">¿Ya cerraste la configuración? Revoca una clave pegándola aquí</summary>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input value={manualKey} onChange={(e) => { setManualKey(e.target.value); setManualMsg(""); }} placeholder="dgw_…" autoComplete="off" spellCheck={false} className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 font-mono text-xs" />
                <Button variant="destructive" disabled={revoking || !manualKey.trim()} onClick={() => void revokeManual()}><Ban /> Revocar</Button>
              </div>
              {manualMsg && <p className="mt-2 text-xs">{manualMsg}</p>}
            </details>
          </>}
        </div>
      </div>
    </div>
  );
}
