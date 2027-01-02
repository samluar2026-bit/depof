import { useEffect, useMemo, useState } from "react";

type Props = { path: string; content: string };
type SheetCell = string | number | boolean | null;

export function isSpreadsheetFile(path: string) {
  return /\.(csv|xlsx|xls)$/i.test(path);
}

function parseCsv(source: string): SheetCell[][] {
  const text = source.replace(/^\uFEFF/, "");
  const sample = text.split(/\r?\n/, 5).join("\n");
  const counts = [",", ";", "\t"].map((delimiter) => ({
    delimiter,
    count: (sample.match(new RegExp(delimiter === "\t" ? "\\t" : delimiter === ";" ? ";" : ",", "g")) ?? []).length,
  }));
  const delimiter = counts.sort((a, b) => b.count - a.count)[0]?.delimiter ?? ",";
  const rows: SheetCell[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      row.push(cell); cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else {
      cell += char;
    }
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function decodeBase64DataUrl(value: string) {
  const match = value.match(/^data:[^;,]+;base64,([\s\S]+)$/i);
  if (!match?.[1]) throw new Error("El archivo Excel no está guardado en formato binario compatible.");
  const binary = atob(match[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function SpreadsheetPreview({ path, content }: Props) {
  const [rows, setRows] = useState<SheetCell[][]>([]);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const isExcel = /\.(xlsx|xls)$/i.test(path);

  useEffect(() => {
    let cancelled = false;
    setError("");
    setRows([]);
    setSheetNames([]);
    setActiveSheet(0);
    if (!isExcel) {
      try { setRows(parseCsv(content)); }
      catch { setError("No se pudo leer el archivo CSV."); }
      return;
    }
    setLoading(true);
    void (async () => {
      try {
        const XLSX_URL = "https://esm.sh/xlsx@0.18.5";
        const XLSX = await import(/* @vite-ignore */ XLSX_URL) as {
          read: (data: Uint8Array, options: { type: "array" }) => { SheetNames: string[]; Sheets: Record<string, unknown> };
          utils: { sheet_to_json: (sheet: unknown, options: { header: 1; defval: string; raw: false }) => unknown[][] };
        };
        const workbook = XLSX.read(decodeBase64DataUrl(content), { type: "array" });
        const names = workbook.SheetNames ?? [];
        const firstName = names[0];
        const nextRows = firstName !== undefined ? XLSX.utils.sheet_to_json(workbook.Sheets[firstName], { header: 1, defval: "", raw: false }) : [];
        if (!cancelled) { setSheetNames(names); setRows(nextRows.slice(0, 500) as SheetCell[][]); }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "No se pudo abrir el archivo Excel.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [content, isExcel]);

  const visibleRows = useMemo(() => rows.slice(0, 500).map((row) => row.slice(0, 80)), [rows]);
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-background">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2 text-sm">
        <strong className="min-w-0 flex-1 truncate">{path.split("/").pop()}</strong>
        <span className="text-xs text-muted-foreground">{isExcel ? "Excel" : "CSV"} · {rows.length} filas</span>
        {sheetNames.length > 1 && (
          <select aria-label="Hoja de Excel" value={activeSheet} onChange={(event) => {
            const next = Number(event.target.value);
            setActiveSheet(next);
            setLoading(true);
            void (async () => {
              try {
                const XLSX_URL = "https://esm.sh/xlsx@0.18.5";
                const XLSX = await import(/* @vite-ignore */ XLSX_URL) as {
                  read: (data: Uint8Array, options: { type: "array" }) => { SheetNames: string[]; Sheets: Record<string, unknown> };
                  utils: { sheet_to_json: (sheet: unknown, options: { header: 1; defval: string; raw: false }) => unknown[][] };
                };
                const workbook = XLSX.read(decodeBase64DataUrl(content), { type: "array" });
                const sheetName = workbook.SheetNames[next];
                if (sheetName === undefined) throw new Error("La hoja seleccionada no existe.");
                setRows((XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: "", raw: false }).slice(0, 500)) as SheetCell[][]);
              } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo cambiar de hoja."); }
              finally { setLoading(false); }
            })();
          }} className="max-w-40 rounded-md border bg-background px-2 py-1 text-xs">
            {sheetNames.map((sheet, index) => <option key={sheet} value={index}>{sheet}</option>)}
          </select>
        )}
      </div>
      {loading ? <div className="grid flex-1 place-items-center text-sm text-muted-foreground">Abriendo hoja de cálculo…</div>
        : error ? <div role="alert" className="p-4 text-sm text-destructive">{error}</div>
        : <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-xs">
            <tbody>
              {visibleRows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  <th className="sticky left-0 z-10 border border-border bg-muted px-2 py-1 text-right font-medium text-muted-foreground">{rowIndex + 1}</th>
                  {row.map((value, colIndex) => rowIndex === 0
                    ? <th key={colIndex} className="min-w-24 border border-border bg-muted px-2 py-1 text-left font-semibold">{String(value ?? "")}</th>
                    : <td key={colIndex} className="min-w-24 max-w-64 border border-border px-2 py-1 align-top">{String(value ?? "")}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {!visibleRows.length && <p className="p-4 text-sm text-muted-foreground">La hoja está vacía.</p>}
          {rows.length > 500 && <p className="p-2 text-xs text-muted-foreground">Vista limitada a las primeras 500 filas y 80 columnas.</p>}
        </div>}
    </div>
  );
}
