export type DefSection = { name: string; content: string };

export function parseDefSections(source: string): DefSection[] {
  const marker = /^%% SECTION: ([^\r\n]+) %%\r?\n/gm;
  const starts = Array.from(source.matchAll(marker));
  return starts.map((match, index) => {
    const from = (match.index ?? 0) + match[0].length;
    const to = starts[index + 1]?.index ?? source.length;
    const block = source.slice(from, to);
    const end = block.search(/(?:^|\r?\n)%% END %%\s*$/);
    return { name: (match[1] ?? "").trim(), content: (end < 0 ? block : block.slice(0, end)).replace(/^\r?\n|\r?\n$/g, "") };
  });
}

export function serializeDefSections(sections: DefSection[]): string {
  return sections.map(({ name, content }) => `%% SECTION: ${name.replace(/[\r\n]/g, " ").trim()} %%\n${content}\n%% END %%`).join("\n\n");
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export function buildDefPreview(source: string): string {
  const sections = parseDefSections(source);
  const styles = sections.filter((s) => s.name.toUpperCase() === "ESTILOS").map((s) => s.content).join("\n");
  const scripts = sections.filter((s) => ["JAVASCRIPT", "JS"].includes(s.name.toUpperCase())).map((s) => s.content).join("\n");
  const html = sections.filter((s) => s.name.toUpperCase() === "HTML").map((s) => s.content).join("\n");
  const visible = sections.filter((s) => !["ESTILOS", "JAVASCRIPT", "JS", "HTML"].includes(s.name.toUpperCase()));
  const cards = visible.map((s) => `<section class="def-section"><h2>${escapeHtml(s.name)}</h2><pre>${escapeHtml(s.content)}</pre></section>`).join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vista previa .def</title><style>
  *{box-sizing:border-box}body{margin:0;padding:24px;background:#0d1117;color:#e6edf3;font:14px system-ui,sans-serif}
  main{max-width:900px;margin:auto}h1{font-size:22px;margin:0 0 18px}.def-section{margin:12px 0;padding:16px;border:1px solid #30363d;border-radius:12px;background:#161b22}
  .def-section h2{font:700 12px ui-monospace,monospace;letter-spacing:.08em;color:#8bceae;margin:0 0 10px}
  pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;font:13px/1.6 ui-monospace,monospace;color:#d7e2ee}
  ${styles.replace(/<\/style/gi, "<\\/style")}
  </style></head><body><main><h1>Documento .def</h1>${html || cards}</main><script>${scripts.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;
}
