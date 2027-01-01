// Diseñador visual de bases de datos: tablas como tarjetas que se arrastran, relaciones con líneas
// y un constructor de consultas sin escribir código. Usa la misma Base de datos Depof (depof.db).
import { useEffect, useMemo, useRef, useState } from "react";
import { Database, Link2, Loader2, Play, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { COLUMN_TYPES, NAME_RE, createTable, listRows, listTables, normalizeName, setDbEditor, updateTableColumns, type DbColumnType, type DbRow, type DbTable } from "@/lib/depofDb";
import { useMeta } from "./useMeta";
import type { ProContext } from "./types";

type Relation = { id: string; from: string; column: string; to: string };
type Layout = { pos: Record<string, { x: number; y: number }>; relations: Relation[] };
type Filter = { column: string; op: "=" | "!=" | ">" | "<" | "contiene"; value: string };
const CARD_W = 200;
const HIDDEN = new Set(["_kv", "_analytics"]);

export function DbDesigner({ ctx }: { ctx: ProContext }) {
  const [tables, setTables] = useState<DbTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const meta = useMeta<Layout>(ctx.spaceId, "db-diseno", { pos: {}, relations: [] });
  const layout = meta.value;
  const [drag, setDrag] = useState<{ name: string; dx: number; dy: number; x: number; y: number } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const [newTable, setNewTable] = useState("");
  const [addCol, setAddCol] = useState<Record<string, { name: string; type: DbColumnType }>>({});
  const [rel, setRel] = useState<{ from: string; column: string; to: string }>({ from: "", column: "", to: "" });
  // Consulta
  const [qTable, setQTable] = useState("");
  const [qCols, setQCols] = useState<string[]>([]);
  const [filters, setFilters] = useState<Filter[]>([]);
  const [order, setOrder] = useState<{ column: string; dir: "asc" | "desc" }>({ column: "", dir: "asc" });
  const [limit, setLimit] = useState(50);
  const [join, setJoin] = useState("");
  const [result, setResult] = useState<{ cols: string[]; rows: Record<string, unknown>[] } | null>(null);
  const [running, setRunning] = useState(false);

  const load = async () => {
    try { setDbEditor(ctx.spaceId, ctx.userName); setTables((await listTables(ctx.spaceId)).filter((t) => !HIDDEN.has(t.name))); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const posOf = (name: string, i: number) => (drag?.name === name ? { x: drag.x, y: drag.y } : layout.pos[name] ?? { x: 16 + (i % 3) * (CARD_W + 60), y: 16 + Math.floor(i / 3) * 220 });
  const byName = useMemo(() => new Map(tables.map((t) => [t.name, t])), [tables]);

  const onPointerDown = (e: React.PointerEvent, name: string, i: number) => {
    const p = posOf(name, i); const r = board.current!.getBoundingClientRect();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ name, dx: e.clientX - r.left - p.x, dy: e.clientY - r.top - p.y, x: p.x, y: p.y });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag || !board.current) return; const r = board.current.getBoundingClientRect();
    setDrag({ ...drag, x: Math.max(0, e.clientX - r.left - drag.dx), y: Math.max(0, e.clientY - r.top - drag.dy) });
  };
  const onPointerUp = () => { if (!drag) return; const d = drag; setDrag(null); if (ctx.canEdit) void meta.update((c) => ({ ...c, pos: { ...c.pos, [d.name]: { x: Math.round(d.x), y: Math.round(d.y) } } })); };

  const run = async (fn: () => Promise<unknown>) => { try { setError(""); await fn(); await load(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } };
  const makeTable = () => run(async () => {
    const name = normalizeName(newTable);
    if (!NAME_RE.test(name)) throw new Error("Nombre de tabla no válido (letras, números y _).");
    if (byName.has(name)) throw new Error(`Ya existe la tabla ${name}.`);
    await createTable(ctx.spaceId, name, [{ name: "nombre", type: "texto" }]); setNewTable("");
  });
  const addColumn = (t: DbTable) => run(async () => {
    const c = addCol[t.name]; const name = normalizeName(c?.name ?? "");
    if (!NAME_RE.test(name)) throw new Error("Nombre de columna no válido.");
    if (t.columns.some((x) => x.name === name)) throw new Error(`La columna ${name} ya existe.`);
    await updateTableColumns(t.id, [...t.columns, { name, type: c?.type ?? "texto" }]);
    setAddCol({ ...addCol, [t.name]: { name: "", type: "texto" } });
  });
  const dropColumn = (t: DbTable, col: string) => run(async () => { if (!confirm(`¿Quitar la columna ${col} de ${t.name}? Los datos de esa columna dejarán de verse.`)) return; await updateTableColumns(t.id, t.columns.filter((c) => c.name !== col)); });
  const addRelation = () => {
    if (!rel.from || !rel.column || !rel.to) return;
    void meta.update((c) => ({ ...c, relations: [...c.relations.filter((r) => !(r.from === rel.from && r.column === rel.column)), { id: crypto.randomUUID(), ...rel }] }));
    setRel({ from: "", column: "", to: "" });
  };

  const runQuery = async () => {
    const t = byName.get(qTable); if (!t) return;
    setRunning(true); setError("");
    try {
      let rows = (await listRows(t.id)).map((r) => ({ id: r.id, ...r.data }) as Record<string, unknown>);
      for (const f of filters) {
        if (!f.column) continue;
        rows = rows.filter((r) => {
          const v = r[f.column]; const n = Number(f.value); const num = typeof v === "number" && !Number.isNaN(n);
          if (f.op === "=") return String(v ?? "") === f.value;
          if (f.op === "!=") return String(v ?? "") !== f.value;
          if (f.op === ">") return num ? (v as number) > n : String(v ?? "") > f.value;
          if (f.op === "<") return num ? (v as number) < n : String(v ?? "") < f.value;
          return String(v ?? "").toLowerCase().includes(f.value.toLowerCase());
        });
      }
      let cols = qCols.length ? qCols : ["id", ...t.columns.map((c) => c.name)];
      const relation = layout.relations.find((r) => r.id === join);
      if (relation && byName.get(relation.to)) {
        const other = byName.get(relation.to)!;
        const otherRows: DbRow[] = await listRows(other.id);
        const map = new Map(otherRows.map((r) => [r.id, r.data]));
        // La columna puede guardar el id de la otra fila o el valor de su primera columna.
        const firstCol = other.columns[0]?.name;
        const byFirst = new Map(otherRows.map((r) => [String(firstCol ? r.data[firstCol] : ""), r.data]));
        rows = rows.map((r) => { const key = String(r[relation.column] ?? ""); const o = map.get(key) ?? byFirst.get(key) ?? {}; return { ...r, ...Object.fromEntries(other.columns.map((c) => [`${other.name}.${c.name}`, (o as Record<string, unknown>)[c.name]])) }; });
        cols = [...cols, ...other.columns.map((c) => `${other.name}.${c.name}`)];
      }
      if (order.column) rows.sort((a, b) => { const x = a[order.column], y = b[order.column]; const c = typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? "")); return order.dir === "asc" ? c : -c; });
      setResult({ cols, rows: rows.slice(0, limit) });
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setRunning(false); }
  };
  const sql = qTable ? `SELECT ${qCols.length ? qCols.join(", ") : "*"} FROM ${qTable}${(() => { const r = layout.relations.find((x) => x.id === join); return r ? ` JOIN ${r.to} ON ${qTable}.${r.column} = ${r.to}.id` : ""; })()}${filters.filter((f) => f.column).length ? " WHERE " + filters.filter((f) => f.column).map((f) => f.op === "contiene" ? `${f.column} LIKE '%${f.value}%'` : `${f.column} ${f.op} '${f.value}'`).join(" AND ") : ""}${order.column ? ` ORDER BY ${order.column} ${order.dir.toUpperCase()}` : ""} LIMIT ${limit}` : "";
  const qt = byName.get(qTable);
  const boardH = Math.max(360, ...tables.map((t, i) => posOf(t.name, i).y + 60 + t.columns.length * 24 + 60));

  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Database className="size-5 text-primary" /><b>Diseño de la base de datos</b>
        {ctx.canEdit && <span className="ml-auto flex gap-1"><input value={newTable} onChange={(e) => setNewTable(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void makeTable()} placeholder="nueva_tabla" className="w-36 rounded border bg-background px-2 py-1" aria-label="Nombre de la nueva tabla" /><Button size="sm" onClick={() => void makeTable()}><Plus />Tabla</Button></span>}
      </div>
      {error && <p className="rounded border border-destructive/50 bg-destructive/10 p-2 text-destructive">{error}</p>}
      {loading ? <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" />Cargando tablas…</p> : (
        <div ref={board} onPointerMove={onPointerMove} onPointerUp={onPointerUp} className="relative overflow-auto rounded-lg border bg-[radial-gradient(circle,color-mix(in_srgb,var(--muted-foreground)_25%,transparent)_1px,transparent_1px)] [background-size:18px_18px]" style={{ height: Math.min(boardH, 640) }}>
          <div className="relative" style={{ height: boardH, minWidth: 3 * (CARD_W + 60) + 40 }}>
            <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
              {layout.relations.map((r) => {
                const fi = tables.findIndex((t) => t.name === r.from), ti = tables.findIndex((t) => t.name === r.to);
                if (fi < 0 || ti < 0) return null;
                const a = posOf(r.from, fi), b = posOf(r.to, ti);
                const ci = tables[fi]!.columns.findIndex((c) => c.name === r.column);
                const y1 = a.y + 52 + Math.max(0, ci) * 24, y2 = b.y + 20;
                const x1 = a.x + (b.x > a.x ? CARD_W : 0), x2 = b.x + (b.x > a.x ? 0 : CARD_W);
                const mx = (x1 + x2) / 2;
                return <g key={r.id}><path d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`} fill="none" stroke="var(--primary)" strokeWidth="2" strokeDasharray="6 4" className="depof-branch-flow" /><circle cx={x2} cy={y2} r="4" fill="var(--primary)" /></g>;
              })}
            </svg>
            {tables.map((t, i) => { const p = posOf(t.name, i); return (
              <div key={t.id} className={`absolute rounded-lg border bg-card shadow-sm ${drag?.name === t.name ? "ring-2 ring-primary" : ""}`} style={{ left: p.x, top: p.y, width: CARD_W }}>
                <div onPointerDown={(e) => onPointerDown(e, t.name, i)} className="flex cursor-grab touch-none items-center gap-1 rounded-t-lg border-b bg-primary/10 px-2 py-1.5 font-mono text-xs font-bold active:cursor-grabbing"><Database className="size-3.5" />{t.name}<span className="ml-auto text-[10px] font-normal text-muted-foreground">{t.access ?? "publica"}</span></div>
                <ul className="text-xs">
                  <li className="flex h-6 items-center gap-1 px-2 font-mono text-muted-foreground">🔑 id</li>
                  {t.columns.map((c) => { const r = layout.relations.find((x) => x.from === t.name && x.column === c.name); return (
                    <li key={c.name} className="group flex h-6 items-center gap-1 px-2 font-mono">{r ? <Link2 className="size-3 text-primary" /> : null}<span className="truncate">{c.name}</span><span className="ml-auto text-[10px] text-muted-foreground">{c.type}{r ? ` → ${r.to}` : ""}</span>
                      {ctx.canEdit && <button type="button" onClick={() => void dropColumn(t, c.name)} className="hidden text-muted-foreground hover:text-destructive group-hover:inline" aria-label={`Quitar ${c.name}`}><Trash2 className="size-3" /></button>}</li>
                  ); })}
                </ul>
                {ctx.canEdit && <div className="flex gap-1 border-t p-1.5">
                  <input value={addCol[t.name]?.name ?? ""} onChange={(e) => setAddCol({ ...addCol, [t.name]: { type: addCol[t.name]?.type ?? "texto", name: e.target.value } })} onKeyDown={(e) => e.key === "Enter" && void addColumn(t)} placeholder="columna" className="w-0 min-w-0 flex-1 rounded border bg-background px-1 text-xs" aria-label={`Nueva columna en ${t.name}`} />
                  <select value={addCol[t.name]?.type ?? "texto"} onChange={(e) => setAddCol({ ...addCol, [t.name]: { name: addCol[t.name]?.name ?? "", type: e.target.value as DbColumnType } })} className="rounded border bg-background text-[10px]" aria-label="Tipo">{COLUMN_TYPES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
                  <button type="button" onClick={() => void addColumn(t)} className="rounded border px-1 hover:bg-muted" aria-label="Añadir columna"><Plus className="size-3" /></button>
                </div>}
              </div>
            ); })}
            {!tables.length && <p className="absolute inset-x-0 top-24 text-center text-muted-foreground">Aún no hay tablas. Crea la primera arriba.</p>}
          </div>
        </div>
      )}
      {ctx.canEdit && tables.length > 1 && <div className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
        <Link2 className="size-4 text-primary" /><b>Relación</b>
        <select value={rel.from} onChange={(e) => setRel({ from: e.target.value, column: "", to: rel.to })} className="rounded border bg-background px-1 py-0.5" aria-label="Tabla de origen"><option value="">tabla…</option>{tables.map((t) => <option key={t.id}>{t.name}</option>)}</select>
        <span>.</span>
        <select value={rel.column} onChange={(e) => setRel({ ...rel, column: e.target.value })} className="rounded border bg-background px-1 py-0.5" aria-label="Columna"><option value="">columna…</option>{byName.get(rel.from)?.columns.map((c) => <option key={c.name}>{c.name}</option>)}</select>
        <span>→</span>
        <select value={rel.to} onChange={(e) => setRel({ ...rel, to: e.target.value })} className="rounded border bg-background px-1 py-0.5" aria-label="Tabla relacionada"><option value="">tabla…</option>{tables.filter((t) => t.name !== rel.from).map((t) => <option key={t.id}>{t.name}</option>)}</select>
        <Button size="sm" variant="outline" onClick={addRelation} disabled={!rel.from || !rel.column || !rel.to}>Conectar</Button>
        {layout.relations.map((r) => <span key={r.id} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs">{r.from}.{r.column} → {r.to}<button type="button" onClick={() => void meta.update((c) => ({ ...c, relations: c.relations.filter((x) => x.id !== r.id) }))} aria-label="Quitar relación"><Trash2 className="size-3" /></button></span>)}
      </div>}
      <div className="space-y-2 rounded-lg border p-3">
        <b className="flex items-center gap-1"><Play className="size-4 text-primary" />Consulta visual</b>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select value={qTable} onChange={(e) => { setQTable(e.target.value); setQCols([]); setFilters([]); setOrder({ column: "", dir: "asc" }); setJoin(""); setResult(null); }} className="rounded border bg-background px-1 py-1" aria-label="Tabla a consultar"><option value="">Elige una tabla…</option>{tables.map((t) => <option key={t.id}>{t.name}</option>)}</select>
          {qt && <>
            {["id", ...qt.columns.map((c) => c.name)].map((c) => <label key={c} className="inline-flex items-center gap-1"><input type="checkbox" checked={qCols.includes(c)} onChange={(e) => setQCols(e.target.checked ? [...qCols, c] : qCols.filter((x) => x !== c))} />{c}</label>)}
            {layout.relations.some((r) => r.from === qTable) && <select value={join} onChange={(e) => setJoin(e.target.value)} className="rounded border bg-background px-1 py-1" aria-label="Unir con"><option value="">sin unir</option>{layout.relations.filter((r) => r.from === qTable).map((r) => <option key={r.id} value={r.id}>+ {r.to} (por {r.column})</option>)}</select>}
          </>}
        </div>
        {qt && <>
          {filters.map((f, i) => (
            <div key={i} className="flex flex-wrap items-center gap-1 text-xs">donde
              <select value={f.column} onChange={(e) => setFilters(filters.map((x, j) => j === i ? { ...x, column: e.target.value } : x))} className="rounded border bg-background px-1 py-0.5"><option value="">columna…</option>{qt.columns.map((c) => <option key={c.name}>{c.name}</option>)}</select>
              <select value={f.op} onChange={(e) => setFilters(filters.map((x, j) => j === i ? { ...x, op: e.target.value as Filter["op"] } : x))} className="rounded border bg-background px-1 py-0.5">{["=", "!=", ">", "<", "contiene"].map((o) => <option key={o}>{o}</option>)}</select>
              <input value={f.value} onChange={(e) => setFilters(filters.map((x, j) => j === i ? { ...x, value: e.target.value } : x))} className="rounded border bg-background px-1 py-0.5" aria-label="Valor" />
              <button type="button" onClick={() => setFilters(filters.filter((_, j) => j !== i))} aria-label="Quitar filtro"><Trash2 className="size-3" /></button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Button size="sm" variant="outline" onClick={() => setFilters([...filters, { column: "", op: "=", value: "" }])}><Plus />Filtro</Button>
            ordenar por <select value={order.column} onChange={(e) => setOrder({ ...order, column: e.target.value })} className="rounded border bg-background px-1 py-0.5"><option value="">—</option>{qt.columns.map((c) => <option key={c.name}>{c.name}</option>)}</select>
            <select value={order.dir} onChange={(e) => setOrder({ ...order, dir: e.target.value as "asc" | "desc" })} className="rounded border bg-background px-1 py-0.5"><option value="asc">↑ asc</option><option value="desc">↓ desc</option></select>
            límite <input type="number" min={1} max={1000} value={limit} onChange={(e) => setLimit(Math.min(1000, Math.max(1, Number(e.target.value) || 1)))} className="w-16 rounded border bg-background px-1 py-0.5" />
            <Button size="sm" onClick={() => void runQuery()} disabled={running}>{running ? <Loader2 className="animate-spin" /> : <Play />}Ejecutar</Button>
          </div>
          <code className="block overflow-x-auto rounded bg-muted px-2 py-1 text-[11px]">{sql}</code>
        </>}
        {result && <div className="max-h-72 overflow-auto rounded border"><table className="w-full text-xs"><thead className="sticky top-0 bg-muted"><tr>{result.cols.map((c) => <th key={c} className="px-2 py-1 text-left font-mono">{c}</th>)}</tr></thead>
          <tbody>{result.rows.map((r, i) => <tr key={i} className="border-t">{result.cols.map((c) => <td key={c} className="max-w-[14rem] truncate px-2 py-1">{String(r[c] ?? "")}</td>)}</tr>)}</tbody></table>
          {!result.rows.length && <p className="p-3 text-center text-muted-foreground">Sin resultados.</p>}</div>}
      </div>
    </div>
  );
}
