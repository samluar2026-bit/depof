import { useMemo, useState } from "react";
import { isCodeFile } from "@/lib/depofMeta";
import type { ProContext } from "./types";

type Location = { path: string; line: number };
type Block = { key: string; lines: string[]; locations: Location[] };

function normalize(line: string) {
  return line.trim().replace(/\s+/g, " ");
}
function trivial(line: string) {
  return line.length < 4 || /^[{}()[\];,<>/\s]*$/.test(line) || /^(\/\/|\*|\/\*|<!--)/.test(line);
}

export function findDuplicates(files: ProContext["files"], minLines: number): Block[] {
  const windows = new Map<string, Location[]>();
  const sample = new Map<string, string[]>();
  for (const file of files.filter(isCodeFile)) {
    const raw = file.content.split("\n");
    const meaningful = raw.map((text, index) => ({ text: normalize(text), line: index + 1 })).filter((row) => !trivial(row.text) && row.text.length < 400);
    for (let i = 0; i + minLines <= meaningful.length; i++) {
      const slice = meaningful.slice(i, i + minLines);
      const key = slice.map((row) => row.text).join("\n");
      const list = windows.get(key) ?? [];
      const first = slice[0];
      if (!first) continue;
      if (!list.some((loc) => loc.path === file.path && Math.abs(loc.line - first.line) < minLines)) list.push({ path: file.path, line: first.line });
      windows.set(key, list);
      if (!sample.has(key)) sample.set(key, slice.map((row) => row.text));
    }
  }
  const blocks: Block[] = [];
  for (const [key, locations] of windows) if (locations.length > 1) blocks.push({ key, lines: sample.get(key) ?? [], locations });
  // Une ventanas solapadas: nos quedamos con un bloque por grupo de ubicaciones.
  const seen = new Set<string>();
  return blocks.filter((block) => {
    const signature = block.locations.map((loc) => `${loc.path}:${Math.floor(loc.line / (minLines * 2))}`).sort().join("|");
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  }).sort((a, b) => b.locations.length - a.locations.length).slice(0, 100);
}

export function DuplicateCode({ ctx }: { ctx: ProContext }) {
  const [minLines, setMinLines] = useState(4);
  const blocks = useMemo(() => findDuplicates(ctx.files, minLines), [ctx.files, minLines]);
  const checked = ctx.files.filter(isCodeFile).length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="dup-min">Líneas mínimas repetidas</label>
        <select id="dup-min" value={minLines} onChange={(e) => setMinLines(Number(e.target.value))} className="rounded border bg-background px-2 py-1">
          {[3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <span className="text-muted-foreground">{checked} archivos revisados · {blocks.length} fragmentos repetidos</span>
      </div>
      {blocks.length === 0 && <p className="rounded border p-4 text-sm text-muted-foreground">🟢 No se encontró código duplicado con {minLines} o más líneas.</p>}
      {blocks.map((block) => (
        <div key={block.key} className="rounded-lg border bg-card p-3">
          <p className="mb-2 text-sm font-medium">🔴 Repetido {block.locations.length} veces</p>
          <ul className="mb-2 space-y-0.5 font-mono text-xs text-primary">
            {block.locations.map((loc) => <li key={`${loc.path}:${loc.line}`}>{loc.path} · línea {loc.line}</li>)}
          </ul>
          <pre className="max-h-40 overflow-auto rounded bg-muted p-2 text-xs">{block.lines.join("\n")}</pre>
        </div>
      ))}
    </div>
  );
}
