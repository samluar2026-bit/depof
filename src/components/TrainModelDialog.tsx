import { useEffect, useMemo, useRef, useState } from "react";
import { BrainCircuit, Check, Download, ImagePlus, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { logActivity } from "@/lib/depofMeta";
import {
  BASE_MODELS, MAX_PETICIONES, MAX_TOKENS, TOKENIZERS_FILE, TRANSFORMERS_FILE,
  buildTokenizersJs, buildTransformersJs, chunkKnowledge, normalizeConfig, planImport, readConfig, type ModelConfig, type ModelExample,
} from "@/lib/depofModel";

type SpaceFile = { id: string; path: string; is_folder: boolean; content: string };
const bytes = (s: string | null | undefined) => new Blob([s ?? ""]).size;
const TEXT_FILE = /\.(txt|md|markdown|json|csv|html?|css|m?[jt]sx?|py|yml|yaml|xml|sql)$/i;
const MAX_KNOWLEDGE = 200_000;

/** Reduce la imagen del icono a 96×96 para que quepa en el archivo del modelo. */
async function iconFromFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error("No se pudo leer la imagen.")); i.src = url; });
    const c = document.createElement("canvas"); c.width = c.height = 96;
    const ctx = c.getContext("2d")!; const s = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 96, 96);
    return c.toDataURL("image/webp", 0.85).startsWith("data:image/webp") ? c.toDataURL("image/webp", 0.85) : c.toDataURL("image/png");
  } finally { URL.revokeObjectURL(url); }
}

function ModelIcon({ icon, className = "size-10 text-3xl" }: { icon: string; className?: string }) {
  return /^(data:|https?:)/.test(icon)
    ? <img src={icon} alt="" className={`${className} shrink-0 rounded-full object-cover`} />
    : <span className={`${className} grid shrink-0 place-items-center rounded-full bg-muted leading-none`} aria-hidden="true">{icon || "🤖"}</span>;
}

/** «Entrenar modelo»: crea un modelo de texto propio (transformers.js + tokenizers.js) en el espacio y lo importa en la web. */
export function TrainModelDialog({ spaceId, userName, files, fitsInStorage, onSaved, onClose }: {
  spaceId: string;
  userName: string;
  files: SpaceFile[];
  fitsInStorage: (addedBytes: number) => boolean;
  onSaved: () => Promise<void> | void;
  onClose: () => void;
}) {
  const modelFile = files.find((f) => !f.is_folder && f.path === TRANSFORMERS_FILE);
  const tokenFile = files.find((f) => !f.is_folder && f.path === TOKENIZERS_FILE);
  const existing = useMemo(() => readConfig(modelFile?.content), [modelFile?.content]);
  const [mode, setMode] = useState<"home" | "form">(existing ? "home" : "form");
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState<"" | "save" | "import">("");
  const [error, setError] = useState("");
  const [imported, setImported] = useState("");
  const [chat, setChat] = useState(existing?.chat ?? true);

  const init = existing ?? normalizeConfig({});
  const [icono, setIcono] = useState(init.icono);
  const [nombre, setNombre] = useState(existing?.nombre ?? "");
  const [base, setBase] = useState(init.base.id);
  const [personalidad, setPersonalidad] = useState(init.personalidad);
  const [instrucciones, setInstrucciones] = useState(init.instrucciones);
  const [ejemplos, setEjemplos] = useState<ModelExample[]>(init.ejemplos.length ? init.ejemplos : [{ pregunta: "", respuesta: "" }]);
  const [conocimiento, setConocimiento] = useState(existing ? "" : "");
  const [archivos, setArchivos] = useState<string[]>(init.conocimientoArchivos);
  const [maxTokens, setMaxTokens] = useState(String(init.maxTokens));
  const [maxPeticiones, setMaxPeticiones] = useState(String(init.maxPeticiones));
  const [maxRespuesta, setMaxRespuesta] = useState(String(init.maxRespuesta));
  const [mantenerTareas, setMantenerTareas] = useState(init.mantenerTareas);
  const iconInput = useRef<HTMLInputElement>(null);
  // El conocimiento escrito a mano se guarda como trozos; al editar se recompone.
  useEffect(() => {
    if (!existing) return;
    const fromFiles = new Set(existing.conocimientoArchivos.flatMap((p) => chunkKnowledge(files.find((f) => f.path === p)?.content ?? "")));
    setConocimiento(existing.conocimiento.filter((c) => !fromFiles.has(c)).join("\n\n"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.id]);

  const textFiles = files.filter((f) => !f.is_folder && TEXT_FILE.test(f.path) && f.path !== TRANSFORMERS_FILE && f.path !== TOKENIZERS_FILE && !f.path.startsWith(".depof/"));
  const close = () => { if (busy) return; setClosing(true); window.setTimeout(onClose, 420); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); });

  const writeFile = async (path: string, content: string, current?: SpaceFile) => {
    if (current) {
      const { error: e } = await supabase.rpc("save_file_version", { p_file_id: current.id, p_space_id: spaceId, p_content: content });
      if (e) throw new Error(`No se pudo guardar ${path}: ${e.message}`);
    } else {
      const { error: e } = await supabase.from("files").insert({ space_id: spaceId, path, is_folder: false, content, version_initialized: true });
      if (e) throw new Error(`No se pudo crear ${path}: ${e.message}`);
    }
  };

  const save = async () => {
    setError("");
    if (!nombre.trim()) { setError("Ponle un nombre a tu modelo."); return; }
    const tokens = Number(maxTokens), peticiones = Number(maxPeticiones);
    if (!Number.isFinite(tokens) || tokens < 1000 || tokens > MAX_TOKENS) { setError(`Tokens máximos: entre 1.000 y ${MAX_TOKENS.toLocaleString("es")}.`); return; }
    if (!Number.isFinite(peticiones) || peticiones < 1 || peticiones > MAX_PETICIONES) { setError(`Peticiones máximas: entre 1 y ${MAX_PETICIONES.toLocaleString("es")}.`); return; }
    const knowledgeText = [conocimiento, ...archivos.map((p) => files.find((f) => f.path === p)?.content ?? "")].join("\n\n");
    if (knowledgeText.length > MAX_KNOWLEDGE) { setError(`El conocimiento es demasiado grande (${knowledgeText.length.toLocaleString("es")} caracteres, máximo ${MAX_KNOWLEDGE.toLocaleString("es")}). Quita algún archivo.`); return; }
    const config: ModelConfig = normalizeConfig({
      ...(existing ?? {}), nombre, icono, base: { id: base, nombre: "", dtypeWasm: "" }, personalidad, instrucciones, ejemplos,
      conocimiento: chunkKnowledge(knowledgeText), conocimientoArchivos: archivos,
      maxTokens: tokens, maxPeticiones: peticiones, maxRespuesta: Number(maxRespuesta), mantenerTareas, chat,
    });
    const tjs = buildTransformersJs(config), kjs = buildTokenizersJs(config);
    if (!fitsInStorage(bytes(tjs) - bytes(modelFile?.content) + bytes(kjs) - bytes(tokenFile?.content))) return;
    setBusy("save");
    try {
      await writeFile(TOKENIZERS_FILE, kjs, tokenFile);
      await writeFile(TRANSFORMERS_FILE, tjs, modelFile);
      void logActivity(spaceId, userName, existing ? "editó el modelo" : "entrenó el modelo", TRANSFORMERS_FILE, config.nombre);
      await onSaved();
      setBusy(""); setClosing(true); window.setTimeout(onClose, 650);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); setBusy(""); }
  };

  const doImport = async () => {
    if (!existing || !modelFile) return;
    setError(""); setImported(""); setBusy("import");
    try {
      if (existing.chat !== chat) await writeFile(TRANSFORMERS_FILE, buildTransformersJs({ ...existing, chat }), modelFile);
      const plan = planImport(files);
      if ("error" in plan) throw new Error(plan.error);
      if (plan.how !== "ya estaba importado") {
        const target = files.find((f) => !f.is_folder && f.path === plan.path);
        if (!fitsInStorage(bytes(plan.content) - bytes(target?.content))) { setBusy(""); return; }
        await writeFile(plan.path, plan.content, target);
        void logActivity(spaceId, userName, "importó el modelo en", plan.path, existing.nombre);
      }
      await onSaved();
      setImported(plan.how === "ya estaba importado" ? `Ya estaba importado en ${plan.path}.` : `Listo: ${plan.how}.`);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setBusy("");
  };

  const label = "mb-1.5 block text-sm font-medium";
  const hint = "mt-1 text-xs text-muted-foreground";
  return (
    <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4 ${closing ? "animate-out fade-out duration-500 fill-mode-forwards" : "animate-in fade-in duration-200"}`} onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div role="dialog" aria-modal="true" aria-label="Entrenar modelo"
        className={`flex max-h-[100dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border bg-background shadow-2xl sm:max-h-[92vh] sm:rounded-2xl ${closing ? "animate-out zoom-out-75 slide-out-to-bottom-8 fade-out duration-500 fill-mode-forwards" : "animate-in zoom-in-95 slide-in-from-bottom-4 duration-300"}`}>
        <header className="flex items-center gap-3 border-b px-4 py-3">
          <BrainCircuit className="size-6 text-primary" />
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold leading-tight">Entrenar modelo</h2>
            <p className="truncate text-xs text-muted-foreground">Modelo de texto propio, gratis, que corre en el navegador sin GPU ni API key</p>
          </div>
          <button onClick={close} disabled={!!busy} className="rounded-md p-1 text-muted-foreground hover:bg-muted disabled:opacity-40" aria-label="Cerrar"><X className="size-5" /></button>
        </header>

        {mode === "home" && existing ? (
          <div className="space-y-5 overflow-y-auto p-5">
            <div className="flex items-center gap-4 rounded-xl border p-4">
              <ModelIcon icon={existing.icono} className="size-14 text-4xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-semibold">{existing.nombre}</p>
                <p className="truncate text-sm text-muted-foreground">{BASE_MODELS.find((m) => m.id === existing.base.id)?.nombre ?? existing.base.id}</p>
                <p className="text-xs text-muted-foreground">{existing.maxTokens.toLocaleString("es")} tokens · {existing.maxPeticiones.toLocaleString("es")} peticiones{existing.mantenerTareas ? " · mantiene tareas" : ""}</p>
              </div>
            </div>
            <label className="flex items-start justify-between gap-4 rounded-lg border p-3">
              <span><span className="block text-sm font-medium">Chat flotante en la web</span><span className={hint}>Un botón con el icono de tu modelo abajo a la derecha. Sin él, úsalo en tu código con <code>import {"{ modelo }"} from "./transformers.js"</code>.</span></span>
              <Switch checked={chat} onCheckedChange={setChat} aria-label="Chat flotante en la web" />
            </label>
            {imported && <p className="flex items-center gap-2 rounded-md bg-green-600/10 p-3 text-sm text-green-700 dark:text-green-400"><Check className="size-4" />{imported}</p>}
            {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="flex-1" onClick={() => void doImport()} disabled={!!busy}>{busy === "import" ? <Loader2 className="animate-spin" /> : <Download />}Importar</Button>
              <Button variant="outline" className="flex-1" onClick={() => { setMode("form"); setImported(""); setError(""); }} disabled={!!busy}><Pencil />Editar modelo</Button>
            </div>
            <p className={hint}>Importar conecta <code>{TRANSFORMERS_FILE}</code> a la web de este espacio para usarlo en la vista previa y en la web publicada. La primera vez cada visitante descarga el modelo base (se guarda en su navegador).</p>
          </div>
        ) : (
          <>
            <div className="space-y-5 overflow-y-auto p-5">
              <div className="flex items-end gap-3">
                <div>
                  <span className={label}>Icono</span>
                  <button type="button" onClick={() => iconInput.current?.click()} className="group relative rounded-full" aria-label="Subir imagen del icono" title="Subir imagen">
                    <ModelIcon icon={icono} className="size-14 text-4xl" />
                    <span className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full border bg-background"><ImagePlus className="size-3.5" /></span>
                  </button>
                  <input ref={iconInput} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setIcono(await iconFromFile(f).catch(() => icono)); e.target.value = ""; }} />
                </div>
                <div className="w-20">
                  <label className={label} htmlFor="tm-emoji">Emoji</label>
                  <Input id="tm-emoji" value={/^data:/.test(icono) ? "" : icono} maxLength={8} placeholder="🤖" onChange={(e) => setIcono(e.target.value || "🤖")} className="text-center text-lg" />
                </div>
                <div className="min-w-0 flex-1">
                  <label className={label} htmlFor="tm-name">Nombre</label>
                  <Input id="tm-name" value={nombre} maxLength={60} placeholder="Ej.: Luna" onChange={(e) => setNombre(e.target.value)} autoFocus={!existing} />
                </div>
              </div>

              <div>
                <span className={label}>Modelo base (solo texto, gratis)</span>
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Modelo base">
                  {BASE_MODELS.map((m) => (
                    <button key={m.id} type="button" role="radio" aria-checked={base === m.id} onClick={() => setBase(m.id)}
                      className={`rounded-lg border p-3 text-left transition-colors ${base === m.id ? "border-primary bg-primary/10" : "hover:bg-muted"}`}>
                      <span className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">{m.nombre}</span><span className="shrink-0 text-xs text-muted-foreground">{m.tamano}</span></span>
                      <span className="block text-xs text-muted-foreground">{m.autor} · {m.licencia}</span>
                      <span className="block text-xs">{m.nota}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={label} htmlFor="tm-pers">Personalidad</label>
                <Textarea id="tm-pers" value={personalidad} maxLength={2000} rows={2} placeholder="Ej.: Alegre, cercana y paciente. Usa emojis con moderación." onChange={(e) => setPersonalidad(e.target.value)} />
              </div>
              <div>
                <label className={label} htmlFor="tm-inst">Instrucciones</label>
                <Textarea id="tm-inst" value={instrucciones} maxLength={4000} rows={3} placeholder="Ej.: Eres la asistente de mi tienda. Responde dudas de pedidos y envíos. Si no sabes algo, dilo." onChange={(e) => setInstrucciones(e.target.value)} />
              </div>

              <div>
                <span className={label}>Ejemplos</span>
                <div className="space-y-2">
                  {ejemplos.map((ex, i) => (
                    <div key={i} className="flex gap-2 rounded-lg border p-2">
                      <div className="min-w-0 flex-1 space-y-2">
                        <Input value={ex.pregunta} maxLength={1000} placeholder="Si alguien dice…" aria-label={`Ejemplo ${i + 1}: pregunta`} onChange={(e) => setEjemplos((l) => l.map((x, j) => (j === i ? { ...x, pregunta: e.target.value } : x)))} />
                        <Textarea value={ex.respuesta} maxLength={2000} rows={2} placeholder="…tu modelo responde:" aria-label={`Ejemplo ${i + 1}: respuesta`} onChange={(e) => setEjemplos((l) => l.map((x, j) => (j === i ? { ...x, respuesta: e.target.value } : x)))} />
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => setEjemplos((l) => (l.length > 1 ? l.filter((_, j) => j !== i) : [{ pregunta: "", respuesta: "" }]))} aria-label={`Quitar ejemplo ${i + 1}`}><Trash2 className="size-4" /></Button>
                    </div>
                  ))}
                  {ejemplos.length < 20 && <Button variant="outline" size="sm" onClick={() => setEjemplos((l) => [...l, { pregunta: "", respuesta: "" }])}><Plus />Añadir ejemplo</Button>}
                </div>
              </div>

              <div>
                <label className={label} htmlFor="tm-know">Conocimiento</label>
                <Textarea id="tm-know" value={conocimiento} rows={4} placeholder="Pega aquí lo que tu modelo debe saber: horarios, precios, preguntas frecuentes…" onChange={(e) => setConocimiento(e.target.value)} />
                {textFiles.length > 0 && (
                  <details className="mt-2 rounded-lg border p-2 text-sm">
                    <summary className="cursor-pointer select-none">Usar archivos del espacio ({archivos.length} elegidos)</summary>
                    <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                      {textFiles.map((f) => (
                        <label key={f.id} className="flex items-center gap-2">
                          <input type="checkbox" checked={archivos.includes(f.path)} onChange={(e) => setArchivos((l) => (e.target.checked ? [...l, f.path] : l.filter((p) => p !== f.path)))} />
                          <span className="truncate">{f.path}</span>
                        </label>
                      ))}
                    </div>
                  </details>
                )}
                <p className={hint}>Al responder, tu modelo busca los trozos que más se parecen a la pregunta.</p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className={label} htmlFor="tm-tok">Tokens máximo</label>
                  <Input id="tm-tok" type="number" inputMode="numeric" min={1000} max={MAX_TOKENS} value={maxTokens} onChange={(e) => setMaxTokens(e.target.value)} />
                  <p className={hint}>Hasta {MAX_TOKENS.toLocaleString("es")}</p>
                </div>
                <div>
                  <label className={label} htmlFor="tm-req">Peticiones máximo</label>
                  <Input id="tm-req" type="number" inputMode="numeric" min={1} max={MAX_PETICIONES} value={maxPeticiones} onChange={(e) => setMaxPeticiones(e.target.value)} />
                  <p className={hint}>Hasta {MAX_PETICIONES.toLocaleString("es")}</p>
                </div>
                <div>
                  <label className={label} htmlFor="tm-len">Tokens por respuesta</label>
                  <Input id="tm-len" type="number" inputMode="numeric" min={16} max={1024} value={maxRespuesta} onChange={(e) => setMaxRespuesta(e.target.value)} />
                  <p className={hint}>Entre 16 y 1.024</p>
                </div>
              </div>
              <p className={hint + " -mt-3"}>Los cuenta <code>{TOKENIZERS_FILE}</code> con el tokenizer real del modelo. Cada visitante tiene su propio contador en su navegador.</p>

              <label className="flex items-start justify-between gap-4 rounded-lg border p-3">
                <span><span className="block text-sm font-medium">Mantener tareas</span><span className={hint}>Recuerda la conversación y una lista de tareas entre visitas. Escribe «tarea: …» para anotar y «hecho 1» para completar.</span></span>
                <Switch checked={mantenerTareas} onCheckedChange={setMantenerTareas} aria-label="Mantener tareas" />
              </label>
              {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
            </div>
            <footer className="flex gap-2 border-t p-3">
              {existing && <Button variant="outline" onClick={() => { setMode("home"); setError(""); }} disabled={!!busy}>Volver</Button>}
              <Button className="flex-1" size="lg" onClick={() => void save()} disabled={!!busy}>{busy === "save" ? <><Loader2 className="animate-spin" />Creando {TRANSFORMERS_FILE} y {TOKENIZERS_FILE}…</> : <><Check />Listo</>}</Button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
