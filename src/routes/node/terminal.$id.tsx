// Terminal con Node.js REAL dentro de Depof (WebContainer): npm i, npx, npm run, node… todo de verdad.
// Vive bajo /node/* porque src/server.ts añade COOP/COEP ahí (WebContainer los necesita).
// Los archivos del espacio se montan al arrancar; «Guardar en el espacio» manda lo cambiado
// a Publish Changes (sin node_modules), así nada se escribe sin pasar por la revisión de siempre.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, Loader2, Save, SquareTerminal } from "lucide-react";
import type { WebContainer, WebContainerProcess } from "@webcontainer/api";
import "@xterm/xterm/css/xterm.css";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { isBlocked } from "@/lib/spaceRoles";
import { Blocked404 } from "@/components/roles/SadRobot404";
import { bootWebContainer, toFileTree, type NodeFile } from "@/lib/webcontainer";
import { submitSpaceChangeResult, type ChangeOperation } from "@/lib/spaceChanges";

export const Route = createFileRoute("/node/terminal/$id")({
  head: () => ({ meta: [{ title: "Terminal Node.js — depof" }, { name: "robots", content: "noindex" }] }),
  component: NodeTerminalPage,
});

// Carpetas que no se guardan nunca en el espacio.
const SKIP_DIRS = new Set(["node_modules", ".git", ".depof", ".next", ".cache", ".npm", "dist", ".vercel", ".turbo"]);
const MAX_SAVE_BYTES = 3 * 1024 * 1024;
const TEXT_FILE = /\.(?:[cm]?[jt]sx?|json|md|txt|html?|css|scss|less|svg|ya?ml|toml|env\.example|gitignore|npmrc|xml|csv|vue|svelte|astro|sh|py|rb|go|rs|sql|graphql|ini|lock)$/i;

async function walk(wc: WebContainer, dir: string, out: Map<string, string>) {
  const entries = await wc.fs.readdir(dir || ".", { withFileTypes: true });
  for (const entry of entries) {
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) await walk(wc, path, out); continue; }
    if (!TEXT_FILE.test(entry.name) && !/^[^.]+$/.test(entry.name)) continue;
    const text = await wc.fs.readFile(path, "utf-8").catch(() => null);
    if (text !== null && text.length <= MAX_SAVE_BYTES && !text.includes("\u0000")) out.set(path, text);
  }
}

function NodeTerminalPage() {
  const { id } = Route.useParams();
  const hostRef = useRef<HTMLDivElement>(null);
  const wcRef = useRef<WebContainer | null>(null);
  const originalRef = useRef<Map<string, string>>(new Map());
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "denied">("loading");
  const [stepText, setStepText] = useState("Leyendo los archivos del espacio…");
  const [error, setError] = useState("");
  const [spaceName, setSpaceName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    // Sin las cabeceras COOP/COEP (navegación sin recargar) se recarga una vez.
    if (!window.crossOriginIsolated && !sessionStorage.getItem("depof-node-term-reload")) {
      sessionStorage.setItem("depof-node-term-reload", "1");
      window.location.reload();
      return;
    }
    sessionStorage.removeItem("depof-node-term-reload");

    let cancelled = false;
    let shell: WebContainerProcess | null = null;
    let dispose: (() => void) | null = null;

    void (async () => {
      try {
        const [space, filesRes] = await Promise.all([
          supabase.from("spaces").select("name").eq("id", id).maybeSingle(),
          fetchAllRows((from, to) => supabase.from("files").select("path, content, is_folder").eq("space_id", id).not("path", "like", ".depof/%").order("path").range(from, to)),
        ]);
        if (cancelled) return;
        if (space.error || !space.data) throw new Error("No encontramos este espacio.");
        if (await isBlocked(id, "block_server")) { if (!cancelled) setStatus("denied"); return; }
        setSpaceName(space.data.name ?? "");
        const files = (filesRes.data ?? []) as NodeFile[];
        originalRef.current = new Map(files.filter((f) => !f.is_folder).map((f) => [f.path, f.content ?? ""]));

        setStepText("Arrancando Node.js real…");
        const wc = await bootWebContainer();
        if (cancelled) return;
        wcRef.current = wc;
        await wc.mount(toFileTree(files));
        // toFileTree puede ajustar package.json para WebContainer: se toma como punto de partida.
        const mounted = new Map<string, string>();
        await walk(wc, "", mounted).catch(() => {});
        for (const [path, text] of mounted) if (originalRef.current.has(path)) originalRef.current.set(path, text);

        setStepText("Abriendo la terminal…");
        const [{ Terminal }, { FitAddon }] = await Promise.all([import("@xterm/xterm"), import("@xterm/addon-fit")]);
        if (cancelled || !hostRef.current) return;
        const term = new Terminal({ convertEol: true, cursorBlink: true, fontSize: window.innerWidth < 640 ? 12 : 13, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", theme: { background: "#09090b", foreground: "#f4f4f5", cursor: "#4ade80" } });
        const fit = new FitAddon();
        term.loadAddon(fit);
        term.open(hostRef.current);
        fit.fit();
        term.writeln(`\x1b[32mdepof\x1b[0m · ${space.data.name ?? ""} — Node.js real en tu navegador.`);
        term.writeln("Prueba: \x1b[36mnpm i dayjs\x1b[0m, \x1b[36mnpx cowsay hola\x1b[0m, \x1b[36mnpm run dev\x1b[0m, \x1b[36mnode -v\x1b[0m");
        term.writeln("Lo que cambies se guarda con el botón «Guardar en el espacio» (sin node_modules).\r\n");

        shell = await wc.spawn("jsh", { terminal: { cols: term.cols, rows: term.rows } });
        const writer = shell.input.getWriter();
        void shell.output.pipeTo(new WritableStream({ write: (data) => { term.write(data); } }));
        const onData = term.onData((data) => { void writer.write(data); });
        const onResize = () => { fit.fit(); shell?.resize({ cols: term.cols, rows: term.rows }); };
        window.addEventListener("resize", onResize);
        dispose = () => { onData.dispose(); window.removeEventListener("resize", onResize); term.dispose(); };
        setStatus("ready");
        term.focus();
      } catch (cause) {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : "No se pudo arrancar Node.js.");
        setStatus("error");
      }
    })();

    return () => { cancelled = true; shell?.kill(); dispose?.(); };
  }, [id]);

  const save = async () => {
    const wc = wcRef.current;
    if (!wc || saving) return;
    setSaving(true); setSaveMsg(null);
    try {
      const now = new Map<string, string>();
      await walk(wc, "", now);
      const operations: ChangeOperation[] = [];
      for (const [path, text] of now) {
        const before = originalRef.current.get(path);
        if (before === undefined) operations.push({ action: "create", path, content: text });
        else if (before !== text) operations.push({ action: "update", path, content: text });
      }
      if (!operations.length) { setSaveMsg({ ok: true, text: "No hay cambios para guardar." }); return; }
      if (operations.length > 500) { setSaveMsg({ ok: false, text: `Son ${operations.length} archivos; guarda como máximo 500 de una vez.` }); return; }
      let author = "";
      try { author = localStorage.getItem("depof-name") ?? ""; } catch { /* */ }
      const { error: submitError } = await submitSpaceChangeResult(id, author, `Terminal Node.js: ${operations.length} archivo(s) (${operations.slice(0, 3).map((o) => o.path).join(", ")}${operations.length > 3 ? "…" : ""})`, operations);
      if (submitError) { setSaveMsg({ ok: false, text: submitError.message }); return; }
      for (const op of operations) originalRef.current.set(op.path, op.content ?? "");
      setSaveMsg({ ok: true, text: `Listo: ${operations.length} archivo(s) enviados a Publish Changes.` });
    } catch (cause) {
      setSaveMsg({ ok: false, text: cause instanceof Error ? cause.message : "No se pudo guardar." });
    } finally { setSaving(false); }
  };

  if (status === "denied") return <Blocked404 />;

  return (
    <div className="flex h-dvh flex-col bg-zinc-950 text-zinc-100">
      <header className="flex flex-wrap items-center gap-2 border-b border-zinc-800 bg-zinc-900 px-3 py-2">
        <Link to="/space/$id" params={{ id }} className="rounded p-1 text-zinc-400 hover:text-white" aria-label="Volver al espacio"><ArrowLeft className="size-5" /></Link>
        <SquareTerminal className="size-4 text-green-400" />
        <span className="min-w-0 flex-1 truncate font-mono text-sm">Node.js real · {spaceName || "espacio"}</span>
        {saveMsg && <span className={`max-w-full text-xs ${saveMsg.ok ? "text-green-400" : "text-red-400"}`}>{saveMsg.text}</span>}
        <button type="button" onClick={() => void save()} disabled={status !== "ready" || saving} className="flex items-center gap-1 rounded border border-zinc-700 px-2 py-1 text-xs text-zinc-200 hover:border-green-500 disabled:opacity-50">
          {saving ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}Guardar en el espacio
        </button>
      </header>
      {status === "loading" && <div className="flex items-center gap-2 px-4 py-3 text-sm text-zinc-400"><Loader2 className="size-4 animate-spin text-green-400" />{stepText}</div>}
      {status === "error" && (
        <div className="m-4 flex gap-2 rounded border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <div><p>{error}</p><p className="mt-1 text-xs text-zinc-400">Node.js real funciona en Chrome, Edge y navegadores Chromium de escritorio y Android. En iPhone/Safari puede no arrancar; ahí usa la terminal normal del espacio.</p></div>
        </div>
      )}
      <div ref={hostRef} className="min-h-0 flex-1 p-2" />
    </div>
  );
}
