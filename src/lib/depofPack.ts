// Formato .depof («Depof Pack»): un solo archivo que guarda otros archivos dentro y una historia
// (registro de entradas con fecha). Ejemplos: logs.depof, mi-web.depof, diario.depof.
//
//   { "depof": 1, "name": "logs", "files": [{ "path": "index.html", "content": "…" }],
//     "history": [{ "at": "2026-12-30T10:00:00Z", "author": "Ana", "title": "Inicio", "text": "…" }] }
//
// También vale texto simple: cada línea es una entrada de la historia ([fecha] texto, o solo texto).
// La vista previa de Depof lo abre: ejecuta la web que lleva dentro, lista sus archivos y muestra su historia.

export type PackFile = { path: string; content: string };
export type PackEntry = { id: string; at: string; author?: string | undefined; title?: string | undefined; text: string };
export type DepofPack = { depof: 1; name: string; created: string; updated: string; files: PackFile[]; history: PackEntry[] };

const now = () => new Date().toISOString();
const rid = () => Math.random().toString(36).slice(2, 10);
const safePath = (p: string) => !!p && p.length <= 240 && !p.startsWith("/") && !p.includes("\\") && p.split("/").every((part) => part && part !== "." && part !== "..");

export function packNameFromPath(path: string) {
  return (path.split("/").pop() ?? path).replace(/\.depof$/i, "") || "depof";
}

export function newDepofPack(name: string): DepofPack {
  const at = now();
  return { depof: 1, name, created: at, updated: at, files: [], history: [{ id: rid(), at, title: "Creado", text: `Se creó ${name}.depof` }] };
}

/** Lee un .depof (JSON o texto simple). Nunca lanza error: lo que no entiende queda como historia. */
export function parseDepofPack(source: string, fallbackName = "depof"): { pack: DepofPack; format: "json" | "texto" | "vacio"; error?: string } {
  const text = source.replace(/^\uFEFF/, "");
  if (!text.trim()) return { pack: { ...newDepofPack(fallbackName), history: [] }, format: "vacio" };
  if (text.trim().startsWith("{")) {
    try {
      const raw = JSON.parse(text) as Record<string, unknown>;
      const rawFiles = raw["files"];
      const filesList: PackFile[] = Array.isArray(rawFiles)
        ? rawFiles.flatMap((f) => (f && typeof f === "object" && typeof (f as PackFile).path === "string" ? [{ path: (f as PackFile).path, content: String((f as PackFile).content ?? "") }] : []))
        : rawFiles && typeof rawFiles === "object"
          ? Object.entries(rawFiles as Record<string, unknown>).map(([path, content]) => ({ path, content: typeof content === "string" ? content : JSON.stringify(content, null, 2) }))
          : [];
      const rawHistory = Array.isArray(raw["history"]) ? raw["history"] : Array.isArray(raw["historia"]) ? raw["historia"] : Array.isArray(raw["logs"]) ? raw["logs"] : [];
      const history: PackEntry[] = rawHistory.flatMap((h) => {
        if (typeof h === "string") return [{ id: rid(), at: "", text: h }];
        if (!h || typeof h !== "object") return [];
        const e = h as Record<string, unknown>;
        return [{ id: String(e["id"] ?? rid()), at: String(e["at"] ?? e["fecha"] ?? e["date"] ?? ""), author: e["author"] || e["autor"] ? String(e["author"] ?? e["autor"]) : undefined, title: e["title"] || e["titulo"] ? String(e["title"] ?? e["titulo"]) : undefined, text: String(e["text"] ?? e["texto"] ?? e["message"] ?? "") }];
      });
      return {
        pack: { depof: 1, name: String(raw["name"] ?? raw["nombre"] ?? fallbackName), created: String(raw["created"] ?? ""), updated: String(raw["updated"] ?? ""), files: filesList.filter((f) => safePath(f.path)), history },
        format: "json",
      };
    } catch (error) {
      return { pack: { ...newDepofPack(fallbackName), history: [] }, format: "json", error: error instanceof Error ? error.message : "JSON no válido" };
    }
  }
  const history = text.split(/\r?\n/).filter((l) => l.trim() && !/^\s*(\/\/|#)/.test(l)).map((line) => {
    const m = line.match(/^\s*\[([^\]]{4,40})\]\s*(.*)$/);
    return { id: rid(), at: m ? m[1]! : "", text: m ? m[2]! : line.trim() };
  });
  return { pack: { depof: 1, name: fallbackName, created: "", updated: "", files: [], history }, format: "texto" };
}

export function serializeDepofPack(pack: DepofPack) {
  return JSON.stringify({ ...pack, depof: 1, updated: now() }, null, 2) + "\n";
}

export function addHistory(pack: DepofPack, text: string, author?: string, title?: string): DepofPack {
  return { ...pack, history: [...pack.history, { id: rid(), at: now(), author, title: title?.trim() || undefined, text: text.trim() }] };
}

export function putFile(pack: DepofPack, path: string, content: string): DepofPack {
  const files = pack.files.some((f) => f.path === path) ? pack.files.map((f) => (f.path === path ? { path, content } : f)) : [...pack.files, { path, content }];
  return { ...pack, files };
}

export function removeFile(pack: DepofPack, path: string): DepofPack {
  return { ...pack, files: pack.files.filter((f) => f.path !== path) };
}

/** Comprueba que un texto sea un .depof válido antes de importarlo. */
export function validateDepofImport(source: string, fileName: string): { ok: true; pack: DepofPack } | { ok: false; error: string } {
  if (!/\.depof$/i.test(fileName)) return { ok: false, error: "Elige un archivo que termine en .depof." };
  if (source.length > 8_000_000) return { ok: false, error: "El archivo .depof es demasiado grande (máximo 8 MB)." };
  if (source.includes("\u0000")) return { ok: false, error: "Ese archivo no es texto: un .depof debe ser texto o JSON." };
  const parsed = parseDepofPack(source, packNameFromPath(fileName));
  if (parsed.error) return { ok: false, error: "El .depof tiene un JSON roto: " + parsed.error };
  return { ok: true, pack: parsed.pack };
}

const esc = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fmt = (iso: string) => { if (!iso) return ""; const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("es", { dateStyle: "medium", timeStyle: "short" }); };

/**
 * Vista previa de un .depof. `run` construye la web de los archivos de dentro con el mismo motor de la
 * vista previa de Depof (HTML, React, Vue, Python, Markdown…).
 */
export function buildDepofPreview(source: string, path: string, run: (files: PackFile[]) => string): string {
  const name = packNameFromPath(path);
  const { pack, format, error } = parseDepofPack(source, name);
  const runnable = pack.files.length > 0;
  let app = "";
  if (runnable) { try { app = run(pack.files); } catch (e) { app = `<pre style="color:#f87171;padding:16px">No se pudo ejecutar: ${esc(e instanceof Error ? e["message"] : String(e))}</pre>`; } }
  const filesTab: [string, string] = ["files", `📁 Archivos (${pack.files.length})`];
  const historyTab: [string, string] = ["history", `📖 Historia (${pack.history.length})`];
  // Sin archivos dentro (p. ej. logs.depof de texto), se abre directamente en la historia.
  const tabs: [string, string][] = runnable ? [["run", "▶ Ejecutar"], filesTab, historyTab] : [historyTab, filesTab];
  const first = tabs[0]![0];
  const filesHtml = pack.files.length
    ? pack.files.map((f) => `<details class="file"><summary><span>📄 ${esc(f.path)}</span><small>${(f.content.length / 1024).toFixed(1)} KB</small></summary><pre>${esc(f.content.slice(0, 200_000))}</pre></details>`).join("")
    : `<p class="empty">Este .depof todavía no guarda archivos. En el editor de Depof usa «Guardar archivo dentro».</p>`;
  const historyHtml = pack.history.length
    ? `<ol class="timeline">${[...pack.history].reverse().map((h, i) => `<li style="animation-delay:${Math.min(i, 12) * 45}ms"><span class="dot"></span><div><div class="meta">${esc(fmt(h.at))}${h.author ? " · " + esc(h.author) : ""}</div>${h.title ? `<b>${esc(h.title)}</b>` : ""}<p>${esc(h.text)}</p></div></li>`).join("")}</ol>`
    : `<p class="empty">Sin historias todavía. En el editor de Depof usa «Añadir historia».</p>`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)}.depof</title><style>
*{box-sizing:border-box}html,body{margin:0;height:100%}body{background:#0f1420;color:#e8edf5;font:14px/1.5 system-ui,sans-serif;display:flex;flex-direction:column}
header{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid #243047;background:#141b2b}
.logo{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:linear-gradient(135deg,#35d6a0,#1e9c74);color:#06261b;font:800 16px ui-monospace,monospace;box-shadow:0 0 0 0 #35d6a066;animation:pulse 2.6s ease-in-out infinite}
@keyframes pulse{50%{box-shadow:0 0 0 7px #35d6a000}}
h1{font-size:15px;margin:0}header small{color:#8a97ad}.tabs{margin-left:auto;display:flex;gap:4px;flex-wrap:wrap}
.tabs button{border:1px solid #2a3650;background:#18213a;color:#c9d4e6;border-radius:999px;padding:5px 11px;font:600 12px system-ui;cursor:pointer;transition:transform .15s,background .15s}
.tabs button:hover{transform:translateY(-1px)}.tabs button[aria-selected=true]{background:#35d6a0;color:#06261b;border-color:#35d6a0}
main{flex:1;min-height:0;position:relative}section{position:absolute;inset:0;overflow:auto;padding:16px;opacity:0;pointer-events:none;transform:translateY(6px);transition:opacity .22s,transform .22s}
section.on{opacity:1;pointer-events:auto;transform:none}#run{padding:0}#run iframe{border:0;width:100%;height:100%;background:#fff}
.file{border:1px solid #243047;border-radius:10px;margin:0 0 8px;background:#141b2b}.file summary{cursor:pointer;display:flex;justify-content:space-between;padding:9px 12px;font:13px ui-monospace,monospace}
.file small{color:#8a97ad}.file pre{margin:0;padding:12px;border-top:1px solid #243047;white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.55 ui-monospace,monospace;color:#cfd9e8;max-height:60vh;overflow:auto}
.timeline{list-style:none;margin:0;padding:0 0 0 6px;border-left:2px solid #243047}.timeline li{position:relative;display:flex;gap:10px;padding:0 0 16px 16px;animation:in .4s ease-out both}
@keyframes in{from{opacity:0;transform:translateX(-6px)}to{opacity:1;transform:none}}.dot{position:absolute;left:-7px;top:6px;width:12px;height:12px;border-radius:50%;background:#35d6a0;box-shadow:0 0 0 3px #0f1420}
.meta{color:#8a97ad;font-size:12px}.timeline p{margin:2px 0 0;white-space:pre-wrap}.empty{color:#8a97ad}.warn{margin:10px 14px 0;padding:8px 12px;border-radius:8px;background:#3b2a10;color:#fbbf24;font-size:13px}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style></head><body>
<header><span class="logo">d</span><div><h1>${esc(name)}.depof</h1><small>${pack.files.length} archivos · ${pack.history.length} historias${format === "texto" ? " · texto simple" : ""}</small></div>
<nav class="tabs" role="tablist">${tabs.map(([id, label]) => `<button role="tab" data-t="${id}" aria-selected="${id === first}">${label}</button>`).join("")}</nav></header>
${error ? `<div class="warn">⚠️ JSON no válido: ${esc(error)}</div>` : ""}
<main>${runnable ? `<section id="run"${first === "run" ? ' class="on"' : ""}><iframe title="Web dentro de ${esc(name)}.depof" sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads" srcdoc="${esc(app)}"></iframe></section>` : ""}
<section id="files"${first === "files" ? ' class="on"' : ""}>${filesHtml}</section>
<section id="history"${first === "history" ? ' class="on"' : ""}>${historyHtml}</section></main>
<script>document.querySelectorAll("[data-t]").forEach(function(b){b.onclick=function(){document.querySelectorAll("[data-t]").forEach(function(x){x.setAttribute("aria-selected",String(x===b))});document.querySelectorAll("main>section").forEach(function(s){s.classList.toggle("on",s.id===b.dataset.t)})}})</script>
</body></html>`;
}
