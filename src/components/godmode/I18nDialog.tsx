import { useMemo, useState } from "react";
import { Languages, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GodShell, type GodFile } from "./Shell";

import { I18N_PATH, LANG_NAMES, i18nRuntime, readI18n, type I18nData } from "./runtimes";
import { collectTexts } from "./texts";

export function I18nDialog({ spaceId, files, onClose, onDone, onStageChanges }: { spaceId: string; files: GodFile[]; onClose: () => void; onDone: () => void; onStageChanges: (ops: ({ action: "create" | "update"; path: string; content: string } | { action: "delete"; path: string })[]) => void }) {
  const existing = useMemo(() => readI18n(files.find((f) => f.path === I18N_PATH)?.content), [files]);
  const [data, setData] = useState<I18nData>(() => existing ?? { base: "es", langs: ["es", "en"], entries: collectTexts(files).map((t) => ({ es: t })) });
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const others = data.langs.filter((l) => l !== data.base);

  const rescan = () => {
    const known = new Set(data.entries.map((e) => (e[data.base] ?? "").trim()));
    const fresh = collectTexts(files).filter((t) => !known.has(t)).map((t) => ({ [data.base]: t }));
    setData((d) => ({ ...d, entries: [...d.entries, ...fresh] }));
    setMsg(fresh.length ? `➕ ${fresh.length} textos nuevos encontrados.` : "No hay textos nuevos.");
  };
  const toggleLang = (l: string) => setData((d) => l === d.base ? d : ({ ...d, langs: d.langs.includes(l) ? d.langs.filter((x) => x !== l) : [...d.langs, l] }));
  const setBase = (l: string) => setData((d) => ({ ...d, base: l, langs: d.langs.includes(l) ? d.langs : [l, ...d.langs], entries: d.entries.map((e) => ({ ...e, [l]: e[l] ?? e[d.base] ?? "" })) }));
  const edit = (i: number, l: string, v: string) => setData((d) => ({ ...d, entries: d.entries.map((e, j) => j === i ? { ...e, [l]: v } : e) }));
  const done = data.entries.length ? Math.round(100 * data.entries.reduce((s, e) => s + others.filter((l) => (e[l] ?? "").trim()).length, 0) / Math.max(1, data.entries.length * others.length)) : 0;
  const save = async () => { setBusy(true); setMsg(""); try { onStageChanges([{ action: files.some((f) => f.path === I18N_PATH) ? "update" : "create", path: I18N_PATH, content: i18nRuntime(data) }]); setMsg("Multidioma preparado. Pulsa «Publish Changes» para enviarlo a revisión."); } catch (e) { setMsg(e instanceof Error ? e.message : "Error"); } finally { setBusy(false); } };
  const remove = async () => { setBusy(true); try { onStageChanges([{ action: "delete", path: I18N_PATH }]); setMsg("Multidioma preparado para quitarse. Pulsa «Publish Changes» para enviarlo a revisión."); } catch (e) { setMsg(e instanceof Error ? e.message : "Error"); } finally { setBusy(false); } };
  const visible = data.entries.map((e, i) => ({ e, i })).filter(({ e }) => !filter || Object.values(e).some((v) => v.toLowerCase().includes(filter.toLowerCase())));

  return (
    <GodShell title="Multidioma" icon={<Languages className="size-5 text-emerald-500" />} onClose={onClose} wide>
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Depof encuentra todos los textos de tus páginas. Escribe la traducción de cada uno y tu web tendrá un selector 🌐 de idioma (recuerda el idioma de cada visitante). No tienes que cambiar tu HTML. Def también puede traducir el archivo <code>{I18N_PATH}</code> por ti.</p>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-medium">Idioma original:</span>
          <select value={data.base} onChange={(e) => setBase(e.target.value)} className="rounded border bg-background px-1.5 py-1">{Object.entries(LANG_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <span className="ml-2 font-medium">Traducir a:</span>
          {Object.entries(LANG_NAMES).filter(([k]) => k !== data.base).map(([k, v]) => <button key={k} type="button" onClick={() => toggleLang(k)} className={`rounded-full border px-2 py-0.5 ${data.langs.includes(k) ? "border-primary bg-primary/10 font-semibold" : ""}`}>{v}</button>)}
        </div>
        <div className="flex items-center gap-2">
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrar textos…" className="flex-1 rounded-md border bg-background px-2 py-1.5 text-sm" />
          <Button size="sm" variant="outline" onClick={rescan}><RefreshCw className="size-4" />Buscar textos nuevos</Button>
          <span className="text-xs tabular-nums text-muted-foreground">{data.entries.length} textos · {done}% traducido</span>
        </div>
        <div className="max-h-[45dvh] overflow-auto rounded-md border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted"><tr><th className="p-2 text-left">{LANG_NAMES[data.base]}</th>{others.map((l) => <th key={l} className="p-2 text-left">{LANG_NAMES[l]}</th>)}</tr></thead>
            <tbody>{visible.map(({ e, i }) => <tr key={i} className="border-t align-top"><td className="max-w-[220px] p-2">{e[data.base]}</td>{others.map((l) => <td key={l} className="p-1"><textarea value={e[l] ?? ""} onChange={(ev) => edit(i, l, ev.target.value)} rows={1} className="w-full min-w-[140px] resize-y rounded border bg-background p-1" /></td>)}</tr>)}</tbody>
          </table>
        </div>
        {msg && <p className="text-sm">{msg}</p>}
        <div className="flex gap-2"><Button className="flex-1" onClick={() => void save()} disabled={busy || data.langs.length < 2}>{busy && <Loader2 className="size-4 animate-spin" />}Guardar multidioma</Button>{existing && <Button variant="outline" onClick={() => void remove()} disabled={busy}><Trash2 className="size-4" /></Button>}</div>
      </div>
    </GodShell>
  );
}
