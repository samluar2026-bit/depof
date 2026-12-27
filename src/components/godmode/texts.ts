import { htmlFiles, type GodFile } from "./Shell";
import type { SearchEntry } from "./runtimes";

const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "CODE", "PRE", "SVG", "TEMPLATE"]);
const hasLetters = (t: string) => /\p{L}/u.test(t);

// Textos visibles de todas las páginas HTML (para traducir).
export function collectTexts(files: GodFile[]) {
  const out = new Set<string>();
  const parser = new DOMParser();
  for (const f of htmlFiles(files)) {
    const doc = parser.parseFromString(f.content, "text/html");
    const walker = doc.createTreeWalker(doc.body ?? doc.documentElement, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const parent = n.parentElement;
      if (!parent || SKIP.has(parent.nodeName.toUpperCase()) || parent.closest("[data-no-translate]")) continue;
      const t = (n.nodeValue ?? "").trim();
      if (t.length >= 1 && t.length <= 400 && hasLetters(t)) out.add(t);
    }
    doc.querySelectorAll("[placeholder],[title],[alt],[aria-label]").forEach((el) => {
      for (const a of ["placeholder", "title", "alt", "aria-label"]) { const v = el.getAttribute(a)?.trim(); if (v && hasLetters(v) && v.length <= 300) out.add(v); }
    });
    const title = doc.title.trim(); if (title) out.add(title);
  }
  return Array.from(out).slice(0, 2000);
}

// Índice de búsqueda: cada sección (por encabezado) de cada página HTML.
export function buildSearchIndex(files: GodFile[]): SearchEntry[] {
  const parser = new DOMParser();
  const out: SearchEntry[] = [];
  for (const f of htmlFiles(files)) {
    const doc = parser.parseFromString(f.content, "text/html");
    doc.querySelectorAll("script,style,noscript,template,svg").forEach((el) => el.remove());
    const title = doc.title.trim() || f.path;
    let heading = "";
    let buf: string[] = [];
    const flush = () => { const text = buf.join(" ").replace(/\s+/g, " ").trim(); if (text || heading) out.push({ page: f.path, title, heading, text: text.slice(0, 1200) }); buf = []; };
    const walker = doc.createTreeWalker(doc.body ?? doc.documentElement, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = walker.nextNode())) {
      if (n.nodeType === 1 && /^H[1-6]$/.test((n as Element).tagName)) { flush(); heading = (n.textContent ?? "").replace(/\s+/g, " ").trim(); continue; }
      if (n.nodeType === 3) { const p = n.parentElement; if (p && /^H[1-6]$/.test(p.tagName)) continue; const t = n.nodeValue?.trim(); if (t) buf.push(t); }
    }
    flush();
  }
  return out.slice(0, 3000);
}
