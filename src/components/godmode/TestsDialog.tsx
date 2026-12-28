import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, CircleDot, ListChecks, Loader2, Play, Plus, Trash2, XCircle, MousePointerClick, Eye, Type, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildPreview } from "@/lib/preview";
import { newId, readMeta, writeMeta } from "@/lib/depofMeta";
import { GodShell, htmlFiles, type GodFile } from "./Shell";
import { buildRecorderHtml, buildTestHtml, STEP_LABEL, type DepofTest, type TestRun, type TestStep } from "./testRunner";

type Store = { tests: DepofTest[]; runs: Record<string, TestRun> };
const STEP_KINDS = Object.keys(STEP_LABEL) as TestStep["do"][];
const needsSel = (k: TestStep["do"]) => k === "click" || k === "type" || k === "expectVisible";
const needsValue = (k: TestStep["do"]) => k === "type" || k === "wait" || k === "expectText";

function runInFrame(html: string, steps: TestStep[], timeoutMs = 25000): Promise<TestRun> {
  return new Promise((resolve) => {
    const token = newId();
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts allow-forms");
    frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1280px;height:800px;border:0;opacity:0;pointer-events:none";
    frame.setAttribute("aria-hidden", "true");
    let done = false;
    const finish = (run: TestRun) => { if (done) return; done = true; window.removeEventListener("message", onMsg); window.clearTimeout(timer); frame.remove(); resolve(run); };
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.contentWindow || e.data?.__depofTest !== token) return;
      const results = Array.isArray(e.data.results) ? e.data.results : [];
      finish({ results, errors: e.data.errors ?? [], ok: results.length === steps.length && results.every((r: { ok: boolean }) => r.ok), at: new Date().toISOString() });
    };
    const timer = window.setTimeout(() => finish({ results: [{ ok: false, error: "La página tardó demasiado o se bloqueó." }], errors: [], ok: false, at: new Date().toISOString() }), timeoutMs);
    window.addEventListener("message", onMsg);
    frame.srcdoc = buildTestHtml(html, steps, token);
    document.body.appendChild(frame);
  });
}

export function TestsDialog({ spaceId, files, onClose }: { spaceId: string; files: GodFile[]; onClose: () => void }) {
  const pages = useMemo(() => htmlFiles(files), [files]);
  const [store, setStore] = useState<Store>({ tests: [], runs: {} });
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState<DepofTest | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => { void readMeta<Store>(spaceId, "tests", { tests: [], runs: {} }).then((s) => { setStore({ tests: s.tests ?? [], runs: s.runs ?? {} }); setLoaded(true); }).catch((e) => { setMsg(String(e?.message ?? e)); setLoaded(true); }); }, [spaceId]);

  const persist = async (next: Store) => { setStore(next); try { await writeMeta(spaceId, "tests", next); } catch (e) { setMsg("No se pudo guardar: " + (e instanceof Error ? e.message : String(e))); } };
  const htmlFor = (page: string) => {
    const file = files.find((f) => f.path === page) ?? pages[0];
    return buildPreview(files.filter((f) => !f.is_folder), file, { spaceId });
  };
  const runOne = async (t: DepofTest, runs: Record<string, TestRun>) => {
    setRunning(t.id);
    const r = await runInFrame(htmlFor(t.page), t.steps);
    runs[t.id] = r;
    return r;
  };
  const runAll = async () => {
    const runs = { ...store.runs };
    for (const t of store.tests) await runOne(t, runs);
    setRunning(null);
    await persist({ ...store, runs });
    const ok = store.tests.filter((t) => runs[t.id]?.ok).length;
    setMsg(`${ok} de ${store.tests.length} tests pasaron ${ok === store.tests.length ? "✅" : "⚠️"}`);
  };
  const runSingle = async (t: DepofTest) => { const runs = { ...store.runs }; await runOne(t, runs); setRunning(null); await persist({ ...store, runs }); };

  if (editing) return <TestEditor test={editing} pages={pages.map((p) => p.path)} htmlFor={htmlFor} onCancel={() => setEditing(null)} onSave={async (t) => {
    const tests = store.tests.some((x) => x.id === t.id) ? store.tests.map((x) => (x.id === t.id ? t : x)) : [...store.tests, t];
    const runs = { ...store.runs }; delete runs[t.id];
    await persist({ tests, runs }); setEditing(null);
  }} onClose={onClose} />;

  const passed = store.tests.filter((t) => store.runs[t.id]?.ok).length;
  return (
    <GodShell title="Depof Tests" icon={<ListChecks className="size-5 text-green-500" />} onClose={onClose} wide>
      <p className="mb-3 text-sm text-muted-foreground">Graba lo que haría un visitante (clics, formularios, textos que deben verse) y Depof lo repite solo para avisarte si algo se rompe. Se ejecuta en una vista previa aislada; no toca tus archivos ni tu base de datos.</p>
      {!pages.length && <p className="rounded border p-3 text-sm">Este espacio no tiene páginas HTML para probar.</p>}
      <div className="mb-3 flex flex-wrap gap-2">
        <Button size="sm" disabled={!pages.length} onClick={() => setEditing({ id: newId(), name: `Test ${store.tests.length + 1}`, page: pages[0]?.path ?? "index.html", steps: [{ do: "expectNoErrors" }] })}><Plus className="size-4" />Nuevo test</Button>
        <Button size="sm" variant="outline" disabled={!store.tests.length || !!running} onClick={() => void runAll()}>{running ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}Ejecutar todos</Button>
        {store.tests.length > 0 && <span className="self-center text-xs text-muted-foreground">{passed}/{store.tests.length} pasando</span>}
      </div>
      {msg && <p className="mb-2 text-sm">{msg}</p>}
      {!loaded ? <p className="text-sm text-muted-foreground">Cargando…</p> : (
        <ul className="space-y-2">
          {store.tests.map((t) => {
            const r = store.runs[t.id];
            const failIdx = r ? r.results.findIndex((x) => !x.ok) : -1;
            return (
              <li key={t.id} className="rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  {running === t.id ? <Loader2 className="size-4 animate-spin" /> : !r ? <CircleDot className="size-4 text-muted-foreground" /> : r.ok ? <CheckCircle2 className="size-4 text-green-500" /> : <XCircle className="size-4 text-red-500" />}
                  <button type="button" className="min-w-0 flex-1 truncate text-left font-medium hover:underline" onClick={() => setEditing(t)}>{t.name}</button>
                  <span className="hidden font-mono text-xs text-muted-foreground sm:inline">{t.page}</span>
                  <Button size="icon" variant="ghost" className="size-7" disabled={!!running} onClick={() => void runSingle(t)} aria-label="Ejecutar"><Play className="size-4" /></Button>
                  <Button size="icon" variant="ghost" className="size-7" onClick={() => { if (confirm(`¿Eliminar «${t.name}»?`)) { const runs = { ...store.runs }; delete runs[t.id]; void persist({ tests: store.tests.filter((x) => x.id !== t.id), runs }); } }} aria-label="Eliminar"><Trash2 className="size-4" /></Button>
                </div>
                {r && !r.ok && (
                  <div className="mt-2 rounded bg-red-500/10 p-2 text-xs">
                    <p><b>Paso {failIdx + 1}</b> ({failIdx >= 0 && t.steps[failIdx] ? STEP_LABEL[t.steps[failIdx]!.do] : "?"}): {r.results[failIdx]?.error ?? "falló"}</p>
                    {r.errors.length > 0 && <ul className="mt-1 list-disc pl-4 text-muted-foreground">{r.errors.slice(0, 5).map((e, i) => <li key={i} className="break-all">{e}</li>)}</ul>}
                    <button type="button" className="mt-1 underline" onClick={() => void navigator.clipboard?.writeText(`Test «${t.name}» (${t.page}) falló en el paso ${failIdx + 1}: ${r.results[failIdx]?.error}\n${r.errors.join("\n")}`)}>Copiar error</button>
                  </div>
                )}
                {r && <p className="mt-1 text-[11px] text-muted-foreground">Última ejecución: {new Date(r.at).toLocaleString("es-PE")}</p>}
              </li>
            );
          })}
          {loaded && !store.tests.length && pages.length > 0 && <li className="py-6 text-center text-sm text-muted-foreground">Aún no hay tests. Crea uno y grábalo usando tu web.</li>}
        </ul>
      )}
    </GodShell>
  );
}

function TestEditor({ test, pages, htmlFor, onSave, onCancel, onClose }: {
  test: DepofTest; pages: string[]; htmlFor: (page: string) => string; onSave: (t: DepofTest) => Promise<void>; onCancel: () => void; onClose: () => void;
}) {
  const [t, setT] = useState<DepofTest>(test);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const token = useMemo(() => newId(), [t.page, recording]);
  useEffect(() => {
    if (!recording) return;
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frameRef.current?.contentWindow || e.data?.__depofRec !== token) return;
      const step = e.data.step as TestStep;
      if (!step?.do || !STEP_KINDS.includes(step.do)) return;
      setT((cur) => {
        const last = cur.steps[cur.steps.length - 1];
        // Un mismo campo escrito varias veces: queda solo el último valor.
        if (step.do === "type" && last?.do === "type" && last.sel === step.sel) return { ...cur, steps: [...cur.steps.slice(0, -1), step] };
        const clean: TestStep = { do: step.do };
        if (step.sel) clean.sel = step.sel;
        if (step.value !== undefined) clean.value = step.value;
        return { ...cur, steps: [...cur.steps, clean] };
      });
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [recording, token]);
  const recHtml = useMemo(() => (recording ? buildRecorderHtml(htmlFor(t.page), token) : ""), [recording, t.page, token]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (kind: "expectVisible" | "expectText") => frameRef.current?.contentWindow?.postMessage({ __depofPick: token, kind }, "*");
  const setStep = (i: number, patch: Partial<TestStep>) => setT((c) => ({ ...c, steps: c.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));

  return (
    <GodShell title={`Editar test`} icon={<ListChecks className="size-5 text-green-500" />} onClose={onClose} wide>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <input className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm" value={t.name} maxLength={60} onChange={(e) => setT({ ...t, name: e.target.value })} aria-label="Nombre del test" />
          <select className="h-9 rounded-md border bg-background px-2 text-sm" value={t.page} onChange={(e) => setT({ ...t, page: e.target.value })} aria-label="Página">{pages.map((p) => <option key={p}>{p}</option>)}</select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={recording ? "destructive" : "default"} onClick={() => setRecording(!recording)}>{recording ? <><Square className="size-4" />Parar grabación</> : <><MousePointerClick className="size-4" />Grabar usando la web</>}</Button>
          {recording && <>
            <Button size="sm" variant="outline" onClick={() => pick("expectVisible")}><Eye className="size-4" />Comprobar que se ve…</Button>
            <Button size="sm" variant="outline" onClick={() => pick("expectText")}><Type className="size-4" />Comprobar texto…</Button>
          </>}
        </div>
        {recording && (
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Usa tu web aquí abajo: cada clic y lo que escribas se añade como paso. Para comprobar algo, toca «Comprobar…» y luego el elemento.</p>
            <iframe ref={frameRef} key={token} title="Grabador de tests" sandbox="allow-scripts allow-forms" className="h-72 w-full rounded border bg-white" srcDoc={recHtml} />
          </div>
        )}
        <ol className="space-y-1.5">
          {t.steps.map((s, i) => (
            <li key={i} className="flex flex-wrap items-center gap-1.5 rounded border p-1.5 text-sm">
              <span className="w-5 text-center text-xs text-muted-foreground">{i + 1}</span>
              <select className="h-8 rounded border bg-background px-1 text-xs" value={s.do} onChange={(e) => setStep(i, { do: e.target.value as TestStep["do"] })}>{STEP_KINDS.map((k) => <option key={k} value={k}>{STEP_LABEL[k]}</option>)}</select>
              {(needsSel(s.do) || s.do === "expectText") && <input className="h-8 min-w-0 flex-1 rounded border bg-background px-2 font-mono text-xs" placeholder={s.do === "expectText" ? "Dónde (opcional, CSS)" : "Selector CSS, ej. #enviar"} value={s.sel ?? ""} onChange={(e) => setStep(i, { sel: e.target.value })} />}
              {needsValue(s.do) && <input className="h-8 min-w-0 flex-1 rounded border bg-background px-2 text-xs" placeholder={s.do === "wait" ? "500" : "Texto"} value={s.value ?? ""} onChange={(e) => setStep(i, { value: e.target.value })} />}
              <Button size="icon" variant="ghost" className="size-7" onClick={() => setT({ ...t, steps: t.steps.filter((_, j) => j !== i) })} aria-label="Quitar paso"><Trash2 className="size-3.5" /></Button>
            </li>
          ))}
        </ol>
        <Button size="sm" variant="outline" onClick={() => setT({ ...t, steps: [...t.steps, { do: "click", sel: "" }] })}><Plus className="size-4" />Añadir paso</Button>
        <div className="flex justify-end gap-2 border-t pt-3">
          <Button variant="ghost" onClick={onCancel}>Cancelar</Button>
          <Button disabled={busy || !t.steps.length || !t.name.trim() || t.steps.some((s) => needsSel(s.do) && !s.sel?.trim())} onClick={async () => { setBusy(true); await onSave({ ...t, name: t.name.trim() }); setBusy(false); }}>{busy ? "Guardando…" : "Guardar test"}</Button>
        </div>
      </div>
    </GodShell>
  );
}
