import { useEffect, useRef, useState } from "react";
import { Loader2, SquareTerminal, X } from "lucide-react";

type Line = { kind: "cmd" | "out" | "err" | "info"; text: string; cwd?: string };

export function TerminalDialog({ spaceId, spaceName, userName, canEdit, onClose, onFilesChanged }: { spaceId: string; spaceName: string; userName: string; canEdit: boolean; onClose: () => void; onFilesChanged?: () => void }) {
  const [lines, setLines] = useState<Line[]>([
    { kind: "info", text: `depof · ${spaceName}\nTerminal bash con node y npm integrados. Prueba: node -v, npm -v, ls, npm init -y, npm i dayjs.\nPara ejecutar paquetes de verdad (npx, npm run dev…) toca «Node.js real (npm/npx)».\nComandos propios: depof help.\nEscribe «clear» para limpiar.` },
    ...(!canEdit ? [{ kind: "info" as const, text: "Modo lectura: puedes ejecutar comandos, pero los cambios en archivos no se guardan. Pide unirte al espacio para guardarlos." }] : []),
  ]);
  const [input, setInput] = useState("");
  const [cwd, setCwd] = useState("/");
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [lines, running]);
  useEffect(() => { inputRef.current?.focus(); }, [running]);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !running) onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose, running]);

  const run = async (raw: string) => {
    const command = raw.trim();
    if (!command || running) return;
    setInput(""); setHistIdx(null);
    setHistory((h) => (h[h.length - 1] === command ? h : [...h, command].slice(-100)));
    if (command === "clear" || command === "cls" || command === "depof clear") { setLines([]); return; }
    if (command === "exit") { onClose(); return; }
    const depofCommand = command.match(/^depof(?:\s+(.*))?$/i);
    if (depofCommand) {
      const subcommand = (depofCommand[1] ?? "help").trim().toLowerCase();
      const messages: Record<string, string> = {
        help: "Comandos de Depof:\n  depof help     Mostrar esta ayuda\n  depof info     Información del espacio\n  depof files    Listar archivos (ls)\n  depof version  Versión de Depof\n  depof status   Estado de tu sesión y espacio\n  depof clear    Limpiar la terminal",
        info: `Depof · ${spaceName}\nID: ${spaceId}\nUsuario: ${userName}`,
        version: "Depof 1.70.99",
        status: `Espacio: ${spaceName}\nUsuario: ${userName}\nPermisos: ${canEdit ? "Puede editar" : "Solo lectura"}\nDirectorio: ${cwd}`,
      };
      if (subcommand === "files") {
        setLines((l) => [...l, { kind: "cmd", text: command, cwd }]);
        setRunning(true);
        try {
          const res = await fetch("/api/public/terminal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ space_id: spaceId, command: "ls", user_name: userName, cwd: cwd === "/" ? undefined : cwd.replace(/^\//, "") }) });
          const data = await res.json().catch(() => ({ error: "Respuesta no válida" }));
          if (data.error) setLines((l) => [...l, { kind: "err", text: data.error }]);
          else setLines((l) => [...l, ...(data.output ? [{ kind: (data.exit_code ? "err" : "out") as Line["kind"], text: String(data.output).replace(/\n$/, "") }] : [])]);
        } catch { setLines((l) => [...l, { kind: "err", text: "Sin conexión. Revisa tu internet e inténtalo otra vez." }]); }
        finally { setRunning(false); }
        return;
      }
      setLines((l) => [...l, { kind: "cmd", text: command, cwd }, { kind: messages[subcommand] ? "out" : "err", text: messages[subcommand] ?? "Comando de Depof desconocido. Escribe «depof help» para ver los comandos." }]);
      return;
    }
    if (command === "exit") { onClose(); return; }
    setLines((l) => [...l, { kind: "cmd", text: command, cwd }]);
    setRunning(true);
    try {
      const res = await fetch("/api/public/terminal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ space_id: spaceId, command, user_name: userName, cwd: cwd === "/" ? undefined : cwd.replace(/^\//, "") }) });
      const data = await res.json().catch(() => ({ error: "Respuesta no válida" }));
      if (data.error) { setLines((l) => [...l, { kind: "err", text: data.error }]); return; }
      const out = String(data.output ?? "").replace(/\n$/, "");
      setLines((l) => [...l, ...(out ? [{ kind: (data.exit_code ? "err" : "out") as Line["kind"], text: out }] : []), ...(data.note ? [{ kind: "info" as const, text: data.note }] : [])]);
      if (typeof data.cwd === "string" && data.cwd) setCwd(data.cwd.startsWith("/") ? data.cwd : `/${data.cwd}`);
      if (data.changes && canEdit) onFilesChanged?.();
    } catch {
      setLines((l) => [...l, { kind: "err", text: "Sin conexión. Revisa tu internet e inténtalo otra vez." }]);
    } finally { setRunning(false); }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); void run(input); }
    else if (e.key === "ArrowUp" && history.length) { e.preventDefault(); const i = histIdx === null ? history.length - 1 : Math.max(0, histIdx - 1); setHistIdx(i); setInput(history[i] ?? ""); }
    else if (e.key === "ArrowDown" && histIdx !== null) { e.preventDefault(); const i = histIdx + 1; if (i >= history.length) { setHistIdx(null); setInput(""); } else { setHistIdx(i); setInput(history[i] ?? ""); } }
    else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); setLines([]); }
  };

  const prompt = (dir: string) => <span className="text-green-400">{userName}<span className="text-zinc-500">@depof</span>:<span className="text-sky-400">{dir}</span>$ </span>;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-2 sm:p-4" role="dialog" aria-modal="true" aria-label="Terminal">
      <div className="flex h-[85dvh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-zinc-700 bg-zinc-950 text-zinc-100 shadow-2xl">
        <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-900 px-3 py-2">
          <SquareTerminal className="size-4 text-green-400" />
          <span className="truncate font-mono text-sm">Terminal · {spaceName}</span>
          {running && <span className="flex items-center gap-1 text-xs text-zinc-400"><Loader2 className="size-3 animate-spin" />ejecutando…</span>}
          <a href={`/node/terminal/${spaceId}`} target="_blank" rel="noopener" className="ml-auto rounded border border-green-700 px-2 py-0.5 text-xs text-green-300 hover:bg-green-950" title="Abre una terminal con Node.js real: npm i, npx, npm run dev…">Node.js real (npm/npx)</a>
          <button type="button" onClick={onClose} className=" rounded p-1 text-zinc-400 hover:text-white" aria-label="Cerrar terminal"><X className="size-5" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 font-mono text-[13px] leading-relaxed" onClick={() => inputRef.current?.focus()} role="log" aria-live="polite">
          {lines.map((line, i) => (
            <pre key={i} className={`whitespace-pre-wrap break-words ${line.kind === "err" ? "text-red-400" : line.kind === "info" ? "text-zinc-400" : "text-zinc-100"}`}>
              {line.kind === "cmd" ? <>{prompt(line.cwd ?? "/")}{line.text}</> : line.text}
            </pre>
          ))}
          <div className="flex items-center">
            {prompt(cwd)}
            <input ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKeyDown} disabled={running} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} aria-label="Comando" className="min-w-0 flex-1 bg-transparent text-zinc-100 caret-green-400 outline-none disabled:opacity-50" />
          </div>
          <div ref={endRef} />
        </div>
        <div className="flex gap-1 overflow-x-auto border-t border-zinc-800 bg-zinc-900 p-2 sm:hidden">
          {["ls", "node -v", "npm -v", "npm init -y", "clear"].map((c) => <button key={c} type="button" disabled={running} onClick={() => void run(c)} className="shrink-0 rounded border border-zinc-700 px-2 py-1 font-mono text-xs text-zinc-300">{c}</button>)}
        </div>
      </div>
    </div>
  );
}
