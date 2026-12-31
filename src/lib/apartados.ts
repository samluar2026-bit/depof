// Apartados de la pista previa: cada parte de la web (sección o página) recibe un nombre propio
// generado por Depof y un ID estable, para poder saltar a ella desde la barra de abajo o desde un botón.

export type Apartado = { id: string; name: string; kind: "section" | "page"; target: string };

/** ID corto y estable a partir de una semilla (selector, ruta o id del objeto). */
export function apartadoId(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `ap-${(h >>> 0).toString(36).padStart(6, "0").slice(-6)}`;
}

const KNOWN: [RegExp, string][] = [
  [/hero|inicio|home|bienvenid|welcome/i, "Inicio"], [/pric|precio|plan/i, "Precios"], [/feature|funci|caracter|servic/i, "Funciones"],
  [/contact|contacto/i, "Contacto"], [/about|nosotros|sobre/i, "Sobre nosotros"], [/faq|pregunt/i, "Preguntas"],
  [/testimon|opini|review/i, "Opiniones"], [/gallery|galer|portfolio/i, "Galería"], [/team|equipo/i, "Equipo"],
  [/blog|news|noticia/i, "Blog"], [/footer|pie/i, "Pie de página"], [/nav|header|menu|cabecera/i, "Cabecera"],
  [/login|sign ?in|registr|cuenta/i, "Cuenta"], [/shop|tienda|product|cart|carrito/i, "Tienda"],
];

/** Nombre propio que Depof le pone a un apartado según su texto, su id o su tipo. */
export function apartadoName(hints: (string | null | undefined)[], index: number, used: Set<string>) {
  const clean = hints.map((h) => (h ?? "").replace(/\s+/g, " ").trim()).filter(Boolean);
  let base = "";
  for (const h of clean) { const k = KNOWN.find(([re]) => re.test(h)); if (k) { base = k[1]; break; } }
  if (!base) {
    // Texto humano (título, aria-label) antes que un id o clase convertidos en palabras.
    const human = clean.find((h) => /\s|[A-ZÁÉÍÓÚÑ]|[^\x00-\x7f]/.test(h) && h.length <= 60);
    const code = clean.find((h) => /^[a-z][\w-]{2,30}$/i.test(h) && !/^(div|section|header|footer|nav|main|article|aside|container|wrapper|row|col|flex|grid|block|root|app)$/i.test(h));
    const t = human ?? code?.replace(/[-_]+/g, " ");
    if (t) base = t.length > 28 ? `${t.slice(0, 26)}…` : t;
  }
  if (!base) base = `Apartado ${index + 1}`;
  base = base.charAt(0).toUpperCase() + base.slice(1);
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`;
  used.add(name.toLowerCase());
  return name;
}

/** Busca los apartados (secciones grandes) dentro de un documento de la pista previa. */
export function findSectionApartados(doc: Document, selectorFor: (el: Element) => string): Apartado[] {
  const body = doc.body; if (!body) return [];
  const out: Apartado[] = []; const used = new Set<string>();
  const seen = new Set<Element>();
  const candidates = Array.from(body.querySelectorAll("header, nav, main > *, section, article, footer, [id], body > div > *, #root > * > *, #root > *"));
  for (const el of candidates) {
    if (out.length >= 40 || seen.has(el)) continue;
    if (/^(SCRIPT|STYLE|LINK|META|TEMPLATE|NOSCRIPT|BR|SPAN|A|BUTTON|INPUT|LABEL|IMG|SVG|PATH|LI|P|H1|H2|H3|H4|H5|H6)$/i.test(el.tagName)) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 120 || r.width < 200) continue;
    // Si ya hay un apartado que lo contiene o al que contiene casi igual, no lo repetimos.
    if (out.some((a) => { const o = doc.querySelector(a.target); return !!o && (o.contains(el) || el.contains(o)); })) continue;
    seen.add(el);
    const heading = el.querySelector("h1, h2, h3")?.textContent;
    const name = apartadoName([el.getAttribute("aria-label"), el.id, el.getAttribute("class")?.split(/\s+/)[0], heading, el.tagName.toLowerCase()], out.length, used);
    const target = selectorFor(el);
    out.push({ id: apartadoId(`section:${target}`), name, kind: "section", target });
  }
  return out;
}

/** Páginas HTML del espacio como apartados. */
export function pageApartados(paths: string[]): Apartado[] {
  const used = new Set<string>();
  return paths.filter((p) => /\.html?$/i.test(p) && !p.startsWith(".depof/")).sort((a, b) => (a === "index.html" ? -1 : b === "index.html" ? 1 : a.localeCompare(b))).slice(0, 40)
    .map((p, i) => ({ id: apartadoId(`page:${p}`), name: p === "index.html" ? apartadoName(["Inicio"], i, used) : apartadoName([p.replace(/\.html?$/i, "").split("/").pop()?.replace(/[-_]+/g, " ")], i, used), kind: "page" as const, target: p }));
}
