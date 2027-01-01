import { useMemo, type ReactElement, type ReactNode } from "react";
import { BookOpen, FileCode2, FileText, Folder, Image as ImageIcon, Lock, GitBranch, Clock3, Files, Users, Globe } from "lucide-react";

// Inicio del espacio al estilo GitHub: cabecera owner / espacio, barra de rama, tabla de archivos
// de la carpeta actual y el readme.md renderizado debajo. Se muestra cuando no hay ningún archivo abierto.
export type RepoEntry = { id: string; name: string; path: string; is_folder: boolean; date?: string | null; locked?: boolean; size?: number };

const ago = (iso?: string | null) => {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "hace un momento";
  const m = s / 60, h = m / 60, d = h / 24, mo = d / 30, y = d / 365;
  if (m < 60) return `hace ${Math.floor(m)} min`;
  if (h < 24) return `hace ${Math.floor(h)} h`;
  if (d < 30) return `hace ${Math.floor(d)} ${Math.floor(d) === 1 ? "día" : "días"}`;
  if (mo < 12) return `hace ${Math.floor(mo)} ${Math.floor(mo) === 1 ? "mes" : "meses"}`;
  return `hace ${Math.floor(y)} ${Math.floor(y) === 1 ? "año" : "años"}`;
};

const CODE = /\.(html?|css|s[ac]ss|less|[cm]?[jt]sx?|vue|svelte|astro|json|php|py|rb|lua|sql|go|rs|java|kt|c|cpp|h|cs|sh|ya?ml|toml|xml)$/i;
const IMG = /\.(png|jpe?g|gif|webp|avif|svg|ico|bmp)$/i;

function EntryIcon({ entry }: { entry: RepoEntry }) {
  if (entry.is_folder) return <Folder className="size-4 shrink-0 fill-sky-400/80 text-sky-500" aria-hidden="true" />;
  if (IMG.test(entry.name)) return <ImageIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />;
  if (CODE.test(entry.name)) return <FileCode2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />;
  return <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />;
}

// Markdown sencillo y seguro (sin HTML): títulos, listas, citas, código, negrita, cursiva y enlaces.
function inline(text: string, key: string) {
  const parts: (string | ReactElement)[] = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\((?:https?:\/\/|\/|#)[^)\s]*\))/g;
  let last = 0, i = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) parts.push(text.slice(last, m.index));
    const t = m[0];
    const k = `${key}-${i++}`;
    if (t.startsWith("`")) parts.push(<code key={k} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">{t.slice(1, -1)}</code>);
    else if (t.startsWith("**")) parts.push(<strong key={k}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("*")) parts.push(<em key={k}>{t.slice(1, -1)}</em>);
    else { const mm = t.match(/^\[([^\]]+)\]\(([^)]+)\)$/)!; parts.push(<a key={k} href={mm[2]} target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-2 hover:underline">{mm[1]}</a>); }
    last = m.index! + t.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function Markdown({ source }: { source: string }) {
  const blocks = useMemo(() => {
    const out: ReactElement[] = [];
    const lines = source.replace(/\r\n?/g, "\n").split("\n");
    let i = 0, n = 0;
    while (i < lines.length) {
      const line = lines[i]!;
      const key = `b${n++}`;
      if (/^```/.test(line)) {
        const body: string[] = []; i++;
        while (i < lines.length && !/^```/.test(lines[i]!)) body.push(lines[i++]!);
        i++;
        out.push(<pre key={key} className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs">{body.join("\n")}</pre>);
        continue;
      }
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        const level = h[1]!.length;
        const cls = level === 1 ? "border-b pb-1.5 text-2xl font-semibold" : level === 2 ? "border-b pb-1 text-xl font-semibold" : "text-base font-semibold";
        out.push(<p key={key} role="heading" aria-level={level} className={`mt-4 first:mt-0 ${cls}`}>{inline(h[2]!, key)}</p>);
        i++; continue;
      }
      if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
        const ordered = /^\s*\d/.test(line);
        const items: string[] = [];
        while (i < lines.length && (/^\s*[-*+]\s+/.test(lines[i]!) || /^\s*\d+[.)]\s+/.test(lines[i]!))) items.push(lines[i++]!.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ""));
        const List = ordered ? "ol" : "ul";
        out.push(<List key={key} className={`my-2 space-y-1 pl-6 ${ordered ? "list-decimal" : "list-disc"}`}>{items.map((it, j) => <li key={j}>{inline(it.replace(/^\[[ xX]\]\s*/, (m) => (/x/i.test(m) ? "✅ " : "⬜ ")), `${key}-${j}`)}</li>)}</List>);
        continue;
      }
      if (/^>\s?/.test(line)) {
        const q: string[] = [];
        while (i < lines.length && /^>\s?/.test(lines[i]!)) q.push(lines[i++]!.replace(/^>\s?/, ""));
        out.push(<blockquote key={key} className="my-2 border-l-4 pl-3 text-muted-foreground">{inline(q.join(" "), key)}</blockquote>);
        continue;
      }
      if (/^(-{3,}|\*{3,})$/.test(line.trim())) { out.push(<hr key={key} className="my-4" />); i++; continue; }
      if (!line.trim()) { i++; continue; }
      const para: string[] = [];
      while (i < lines.length && lines[i]!.trim() && !/^(#{1,6}\s|```|>\s?|\s*[-*+]\s+|\s*\d+[.)]\s+)/.test(lines[i]!)) para.push(lines[i++]!);
      out.push(<p key={key} className="my-2 leading-relaxed">{inline(para.join(" "), key)}</p>);
    }
    return out;
  }, [source]);
  return <div className="text-sm">{blocks}</div>;
}

export function SpaceRepoHome({ spaceName, ownerName, isPrivate, folder, entries, totalFiles, readme, lastChange, onOpen, onUp, branchSlot, branchCount = 0, branchName, collaborators = 0, lastActivity, about }: {
  spaceName: string; ownerName: string; isPrivate: boolean; folder: string; entries: RepoEntry[]; totalFiles: number;
  readme: { name: string; content: string } | null; lastChange?: string | null; onOpen: (entry: RepoEntry) => void; onUp?: () => void;
  branchSlot?: ReactNode; branchCount?: number; branchName?: string | null; collaborators?: number;
  lastActivity?: { user: string; text: string; at: string } | null; about?: string | null;
}) {
  const folders = entries.filter((e) => e.is_folder).length;
  return (
    <div className="depof-repo-home min-h-0 flex-1 overflow-auto p-3 sm:p-5">
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="flex flex-wrap items-center gap-2 border-b pb-3">
          <span className="flex min-w-0 items-center gap-1.5 text-lg">
            <BookOpen className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate text-primary">{ownerName}</span>
            <span className="text-muted-foreground">/</span>
            <span className="truncate font-semibold text-primary">{spaceName}</span>
          </span>
          <span className="rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground">{isPrivate ? "Privado" : "Público"}</span>
          {branchName && <span className="rounded-full border border-violet-500/40 bg-violet-500/10 px-2 py-0.5 text-xs font-medium text-violet-600 dark:text-violet-300">Rama: {branchName} · main no cambia</span>}
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {branchSlot ?? <span className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 font-medium"><GitBranch className="size-3.5" aria-hidden="true" />main</span>}
              <span className="inline-flex items-center gap-1 text-muted-foreground"><GitBranch className="size-3.5" aria-hidden="true" /><b className="text-foreground">{branchCount + 1}</b> {branchCount === 0 ? "rama" : "ramas"}</span>
              {folder && <span className="min-w-0 truncate font-mono text-muted-foreground">{spaceName}/{folder}</span>}
            </div>
            <div className="overflow-hidden rounded-md border">
              <div className="flex flex-wrap items-center gap-3 border-b bg-muted/40 px-3 py-2 text-xs">
                {lastActivity ? (
                  <span className="flex min-w-0 flex-1 items-center gap-1.5"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary/15 text-[10px] font-bold uppercase text-primary">{lastActivity.user.slice(0, 1)}</span><b className="shrink-0">{lastActivity.user}</b><span className="truncate text-muted-foreground">{lastActivity.text}</span></span>
                ) : <span className="flex-1" />}
                <span className="inline-flex items-center gap-1 text-muted-foreground"><Files className="size-3.5" aria-hidden="true" />{totalFiles} {totalFiles === 1 ? "archivo" : "archivos"}</span>
                {(lastActivity?.at ?? lastChange) && <span className="inline-flex items-center gap-1 text-muted-foreground"><Clock3 className="size-3.5" aria-hidden="true" />{ago(lastActivity?.at ?? lastChange)}</span>}
              </div>
              <ul className="divide-y text-sm">
                {folder && onUp && (
                  <li><button type="button" onClick={onUp} className="flex w-full items-center gap-3 px-3 py-2 text-left font-mono text-muted-foreground hover:bg-muted/50">..</button></li>
                )}
                {entries.map((e) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => onOpen(e)} title={e.path} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted/50">
                      <EntryIcon entry={e} />
                      <span className="min-w-0 flex-1 truncate hover:text-primary hover:underline">{e.name}</span>
                      {e.locked && <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label="Privado" />}
                      <span className="hidden shrink-0 text-xs text-muted-foreground tabular-nums sm:inline">{ago(e.date)}</span>
                    </button>
                  </li>
                ))}
                {entries.length === 0 && <li className="px-3 py-6 text-center text-muted-foreground">Esta carpeta está vacía. Crea un archivo con «Nuevo archivo».</li>}
              </ul>
            </div>

            {readme && (
              <div className="overflow-hidden rounded-md border">
                <div className="flex items-center gap-2 border-b px-3 py-2 text-sm font-medium"><BookOpen className="size-4" aria-hidden="true" />{readme.name}</div>
                <div className="p-4 sm:p-6"><Markdown source={readme.content} /></div>
              </div>
            )}
          </div>

          <aside className="space-y-4 text-sm lg:border-l lg:pl-5">
            <div>
              <p className="mb-2 font-semibold">Acerca de</p>
              <p className="text-muted-foreground">{about?.trim() || "Sin descripción. Escríbela en readme.md y saldrá aquí."}</p>
            </div>
            <ul className="space-y-2 text-muted-foreground">
              <li className="flex items-center gap-2"><BookOpen className="size-4" aria-hidden="true" />Readme{readme ? "" : " (falta)"}</li>
              <li className="flex items-center gap-2"><GitBranch className="size-4" aria-hidden="true" />{branchCount + 1} {branchCount === 0 ? "rama" : "ramas"}</li>
              <li className="flex items-center gap-2"><Files className="size-4" aria-hidden="true" />{totalFiles} archivos · {folders} carpetas aquí</li>
              <li className="flex items-center gap-2"><Users className="size-4" aria-hidden="true" />{collaborators + 1} {collaborators === 0 ? "persona" : "personas"} en el equipo</li>
              <li className="flex items-center gap-2">{isPrivate ? <Lock className="size-4" aria-hidden="true" /> : <Globe className="size-4" aria-hidden="true" />}{isPrivate ? "Privado" : "Público"}</li>
            </ul>
          </aside>
        </div>
      </div>
    </div>
  );
}
