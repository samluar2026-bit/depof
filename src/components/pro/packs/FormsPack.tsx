// Pack Formularios: crea formularios para tu web y recibe las respuestas en una tabla propia
// de la base de datos del espacio (depof_db_tables / depof_db_rows). Cada formulario es una
// tabla independiente llamada form_<nombre>, visible también en «Base de datos».
import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Download, FileInput, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createTable, deleteRows, deleteTable, listRows, listTables, normalizeName, type DbColumnType, type DbRow, type DbTable } from "@/lib/depofDb";
import { formatDate, logActivity, saveProjectFile } from "@/lib/depofMeta";
import { deleteFormFields, listFormFields, saveFormFields } from "@/lib/packsDb";
import type { ProContext } from "../types";

type FieldType = "texto" | "email" | "largo" | "numero" | "si_no" | "fecha";
type Field = { name: string; type: FieldType; required: boolean };
const FIELD_TYPES: { value: FieldType; label: string; db: DbColumnType }[] = [
  { value: "texto", label: "Texto corto", db: "texto" },
  { value: "email", label: "Correo", db: "texto" },
  { value: "largo", label: "Texto largo", db: "texto" },
  { value: "numero", label: "Número", db: "numero" },
  { value: "si_no", label: "Casilla sí/no", db: "si_no" },
  { value: "fecha", label: "Fecha", db: "fecha" },
];
const PREFIX = "form_";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const label = (name: string) => name.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export function snippetFor(table: string, fields: Field[]) {
  const inputs = fields.map((f) => {
    const req = f.required ? " required" : "";
    const id = `${table}-${f.name}`;
    if (f.type === "largo") return `  <label for="${id}">${esc(label(f.name))}</label>\n  <textarea id="${id}" name="${f.name}" rows="4"${req}></textarea>`;
    if (f.type === "si_no") return `  <label><input type="checkbox" name="${f.name}"${req}> ${esc(label(f.name))}</label>`;
    const type = f.type === "email" ? "email" : f.type === "numero" ? "number" : f.type === "fecha" ? "date" : "text";
    return `  <label for="${id}">${esc(label(f.name))}</label>\n  <input id="${id}" type="${type}" name="${f.name}"${req}>`;
  }).join("\n");
  return `<!-- Formulario depof: ${table} -->
<form data-depof-form="${table}" style="display:grid;gap:8px;max-width:420px">
${inputs}
  <button type="submit">Enviar</button>
  <p data-depof-status role="status"></p>
</form>
<script>
document.querySelectorAll('form[data-depof-form="${table}"]').forEach(function (form) {
  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    var status = form.querySelector("[data-depof-status]");
    var data = {};
    form.querySelectorAll("[name]").forEach(function (el) { data[el.name] = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? null : Number(el.value)) : el.value; });
    var button = form.querySelector('button[type="submit"]'); button.disabled = true; status.textContent = "Enviando…";
    try { await window.depof.db.add("${table}", data); form.reset(); status.textContent = "¡Gracias! Hemos recibido tu respuesta."; }
    catch (err) { status.textContent = "No se pudo enviar: " + (err && err.message ? err.message : err); }
    finally { button.disabled = false; }
  });
});
</script>`;
}

function toCsv(columns: string[], rows: DbRow[]) {
  const cell = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [["fecha", ...columns].join(","), ...rows.map((r) => [r.created_at, ...columns.map((c) => r.data[c])].map(cell).join(","))].join("\n");
}

export function FormsPack({ ctx }: { ctx: ProContext }) {
  const [tables, setTables] = useState<DbTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [rows, setRows] = useState<DbRow[]>([]);
  const [formName, setFormName] = useState("contacto");
  const [fields, setFields] = useState<Field[]>([{ name: "nombre", type: "texto", required: true }, { name: "correo", type: "email", required: true }, { name: "mensaje", type: "largo", required: false }]);
  const [types, setTypes] = useState<Record<string, Field[]>>({});

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try { setTables((await listTables(ctx.spaceId)).filter((t) => t.name.startsWith(PREFIX))); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setLoading(false); }
  }, [ctx.spaceId]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { listFormFields<Field>(ctx.spaceId).then(setTypes).catch(() => setTypes({})); }, [ctx.spaceId]);

  const current = tables.find((t) => t.id === selected) ?? null;
  const loadRows = useCallback(async (id: string) => { try { setRows(await listRows(id)); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } }, []);
  useEffect(() => { if (selected) void loadRows(selected); }, [selected, loadRows]);

  const fieldsOf = (t: DbTable): Field[] => types[t.name] ?? t.columns.map((c) => ({ name: c.name, type: c.type === "texto" ? "texto" : (c.type as FieldType), required: false }));
  const cleanFields = useMemo(() => fields.map((f) => ({ ...f, name: normalizeName(f.name) })).filter((f) => f.name), [fields]);
  const tableName = PREFIX + normalizeName(formName).slice(0, 34);
  const valid = normalizeName(formName) && cleanFields.length > 0 && new Set(cleanFields.map((f) => f.name)).size === cleanFields.length;

  const create = async () => {
    setError(""); setStatus("");
    try {
      const t = await createTable(ctx.spaceId, tableName, cleanFields.map((f) => ({ name: f.name, type: FIELD_TYPES.find((x) => x.value === f.type)!.db })));
      if (!t) throw new Error("No se recibió la tabla creada.");
      const next = { ...types, [tableName]: cleanFields };
      setTypes(next); await saveFormFields(ctx.spaceId, tableName, cleanFields);
      void logActivity(ctx.spaceId, ctx.userName, "creó el formulario", undefined, tableName);
      await refresh(); setSelected(t.id); setStatus("✓ Formulario creado. Ahora insértalo en tu web.");
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  const insertInto = async (t: DbTable) => {
    const index = ctx.files.find((f) => !f.is_folder && /^index\.html?$/i.test(f.path)) ?? ctx.files.find((f) => !f.is_folder && /\.html?$/i.test(f.path));
    if (!index) { setError("No hay ningún archivo HTML en el espacio. Copia el código y pégalo donde quieras."); return; }
    if (index.content.includes(`data-depof-form="${t.name}"`)) { setStatus(`Este formulario ya está en ${index.path}.`); return; }
    const code = snippetFor(t.name, fieldsOf(t));
    const html = /<\/body>/i.test(index.content) ? index.content.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${code}\n</body>`) : `${index.content}\n${code}`;
    try { await saveProjectFile(ctx.spaceId, ctx.files, index.path, html, ctx.stageChanges); await ctx.reload(); setStatus(`✓ Insertado al final de ${index.path} (la versión anterior queda en el historial).`); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  const removeForm = async (t: DbTable) => {
    if (!confirm(`¿Borrar el formulario «${t.name}» y todas sus respuestas?`)) return;
    try { await deleteTable(t.id); void deleteFormFields(ctx.spaceId, t.name).catch(() => {}); setSelected(null); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  const download = (t: DbTable) => {
    const blob = new Blob(["\uFEFF" + toCsv(t.columns.map((c) => c.name), rows)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${t.name}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4 text-sm">
      <p className="text-muted-foreground">Crea un formulario, insértalo en tu web y recibe las respuestas en una tabla propia de la base de datos del espacio.</p>
      {error && <p className="rounded border border-destructive/50 bg-destructive/10 p-2 text-destructive">{error}</p>}
      {status && <p className="rounded border border-green-600/40 bg-green-600/10 p-2">{status}</p>}
      {ctx.canEdit && (
        <div className="space-y-2 rounded-lg border bg-card p-3">
          <b>Nuevo formulario</b>
          <label className="flex items-center gap-2">Nombre <input value={formName} onChange={(e) => setFormName(e.target.value)} className="flex-1 rounded border bg-background px-2 py-1" /></label>
          <p className="text-xs text-muted-foreground">Tabla: <code>{tableName}</code></p>
          {fields.map((f, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <input value={f.name} onChange={(e) => setFields(fields.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="campo" className="min-w-28 flex-1 rounded border bg-background px-2 py-1" aria-label="Nombre del campo" />
              <select value={f.type} onChange={(e) => setFields(fields.map((x, j) => (j === i ? { ...x, type: e.target.value as FieldType } : x)))} className="rounded border bg-background px-2 py-1" aria-label="Tipo">
                {FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={f.required} onChange={(e) => setFields(fields.map((x, j) => (j === i ? { ...x, required: e.target.checked } : x)))} />Obligatorio</label>
              <button onClick={() => setFields(fields.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-destructive" aria-label="Quitar campo"><Trash2 className="size-4" /></button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setFields([...fields, { name: "", type: "texto", required: false }])} disabled={fields.length >= 20}><Plus />Campo</Button>
            <Button size="sm" onClick={() => void create()} disabled={!valid}><FileInput />Crear formulario</Button>
          </div>
        </div>
      )}
      <div className="flex items-center gap-2"><b className="flex-1">Tus formularios</b><Button size="sm" variant="ghost" onClick={() => void refresh()} aria-label="Actualizar"><RefreshCw className="size-4" /></Button></div>
      {loading ? <p className="text-muted-foreground">Cargando…</p> : tables.length === 0 ? <p className="text-muted-foreground">Aún no hay formularios.</p> : (
        <div className="flex flex-wrap gap-2">{tables.map((t) => <Button key={t.id} size="sm" variant={t.id === selected ? "default" : "outline"} onClick={() => setSelected(t.id)}>{t.name.slice(PREFIX.length)}</Button>)}</div>
      )}
      {current && (
        <div className="space-y-2 rounded-lg border p-3">
          <div className="flex flex-wrap gap-2">
            {ctx.canEdit && <Button size="sm" onClick={() => void insertInto(current)}>Insertar en mi web</Button>}
            <Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(snippetFor(current.name, fieldsOf(current))).then(() => setStatus("✓ Código copiado."))}><Copy />Copiar código</Button>
            <Button size="sm" variant="outline" onClick={() => download(current)} disabled={!rows.length}><Download />Exportar CSV</Button>
            <Button size="sm" variant="ghost" onClick={() => void loadRows(current.id)}><RefreshCw />Respuestas</Button>
            {ctx.canEdit && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void removeForm(current)}><Trash2 />Borrar</Button>}
          </div>
          <p className="font-semibold">{rows.length} respuesta{rows.length === 1 ? "" : "s"}</p>
          {rows.length > 0 && (
            <div className="overflow-auto rounded border">
              <table className="w-full text-xs">
                <thead className="bg-muted"><tr><th className="p-1 text-left">Fecha</th>{current.columns.map((c) => <th key={c.name} className="p-1 text-left">{c.name}</th>)}{ctx.canEdit && <th />}</tr></thead>
                <tbody>{[...rows].reverse().map((r) => (
                  <tr key={r.id} className="border-t align-top">
                    <td className="whitespace-nowrap p-1">{formatDate(r.created_at)}</td>
                    {current.columns.map((c) => <td key={c.name} className="max-w-64 whitespace-pre-wrap break-words p-1">{r.data[c.name] === true ? "Sí" : r.data[c.name] === false ? "No" : String(r.data[c.name] ?? "")}</td>)}
                    {ctx.canEdit && <td className="p-1"><button onClick={() => void deleteRows([r.id]).then(() => loadRows(current.id))} aria-label="Borrar respuesta" className="text-muted-foreground hover:text-destructive"><Trash2 className="size-3.5" /></button></td>}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-muted-foreground">Funciona en la vista previa y en tu web publicada en /p/{ctx.domain ?? "tu-dominio"}. Fuera de Depof (GitHub, Netlify) el formulario no podrá enviar respuestas.</p>
        </div>
      )}
    </div>
  );
}
