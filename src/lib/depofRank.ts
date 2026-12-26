// Sistema de puntuación de Depof: revisa los archivos de cada espacio y le da una nota de 0 a 100.
// Con esa nota se ordena el ranking «TOP en el Mundo» y se calculan los DPS que gana cada creador.
// Es una función pura: la usan el servidor (ranking y compras) y las pruebas.

export type RankFile = { space_id?: string; path: string; is_folder: boolean; content: string };
export type RankSpace = { id: string; name: string; owner_name: string; domain: string | null; created_at: string; web_version?: number | string | null };
export type RankCheck = { id: string; label: string; points: number; max: number };
export type SpaceScore = {
  id: string; name: string; owner_name: string; domain: string | null; created_at: string;
  score: number; dps: number; rank: number; checks: RankCheck[];
};

/** Nota mínima para que una web cuente como «web buena» y dé DPS. */
export const GOOD_WEB_SCORE = 50;
/** Precio del Plan Pro en DPS. */
export const PRO_PRICE_DPS = 100;

const IGNORED = /^(\.depof(\/|$)|save(\/|$))|(^|\/)(readme|license|licence)(\.[a-z]+)?$/i;
const ENTRY = /^(index\.html?|app\/page\.(t|j)sx?|pages\/index\.(t|j)sx?|src\/(main|index|app)\.(t|j)sx?|src\/app\.(t|j)sx?|app\.(t|j)sx?)$/i;

function visibleText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Devuelve la nota (0-100) de un espacio y el detalle de cada revisión. */
export function scoreFiles(files: RankFile[], published: boolean, webVersion: number | string | null = 1): { score: number; checks: RankCheck[] } {
  const real = files.filter((f) => !f.is_folder && !IGNORED.test(f.path));
  const byExt = (re: RegExp) => real.filter((f) => re.test(f.path));
  const html = byExt(/\.html?$/i);
  const markup = [...html, ...byExt(/\.(jsx|tsx|vue|svelte)$/i)];
  const allMarkup = markup.map((f) => f.content).join("\n");
  const css = byExt(/\.(css|scss|sass|less)$/i).map((f) => f.content).join("\n") + (allMarkup.match(/<style[\s\S]*?<\/style>/gi) ?? []).join("\n");
  const inlineJs = (allMarkup.match(/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/gi) ?? []).join("\n");
  const js = byExt(/\.(m?js|cjs|ts|jsx|tsx|vue|svelte)$/i).map((f) => f.content).join("\n") + inlineJs;
  const text = visibleText(allMarkup);
  const semantic = new Set((allMarkup.match(/<(header|nav|main|section|article|footer|aside)\b/gi) ?? []).map((t) => t.toLowerCase())).size;
  const imgs = allMarkup.match(/<img\b[^>]*>/gi) ?? [];
  const imgsWithAlt = imgs.filter((t) => /\balt\s*=\s*["'{][^"'}]+/i.test(t)).length;

  const version = Math.max(1, Number(webVersion) || 1);
  // Rendimiento decreciente: hacen falta más versiones para cada punto adicional, con tope de 5.
  const updatePoints = published ? Math.min(5, Math.floor(Math.log2(version))) : 0;

  const checks: RankCheck[] = [
    { id: "inicio", label: "Página principal", max: 15, points: real.some((f) => ENTRY.test(f.path)) ? 15 : html.length ? 8 : 0 },
    { id: "titulo", label: "Título de la página", max: 10, points: /<title>\s*[^<\s][^<]*<\/title>|metadata\s*[:=][\s\S]{0,200}title\s*:/i.test(allMarkup) ? 10 : 0 },
    { id: "descripcion", label: "Descripción para buscadores", max: 10, points: /<meta[^>]+name=["']description["'][^>]+content=["'][^"']{10,}/i.test(allMarkup) || /description\s*:\s*["'`][^"'`]{10,}/i.test(allMarkup) ? 10 : 0 },
    { id: "movil", label: "Adaptada a móvil", max: 10, points: (/name=["']viewport["']/i.test(allMarkup) ? 5 : 0) + (/@media[^{]*\(/i.test(css) || /\b(sm|md|lg):[a-z]/.test(allMarkup) ? 5 : 0) },
    { id: "estilos", label: "Diseño con estilos", max: 10, points: Math.min(10, Math.round(css.replace(/\s+/g, "").length / 120)) },
    { id: "interactiva", label: "Interactividad", max: 10, points: Math.min(10, Math.round(js.replace(/\s+/g, "").length / 150)) },
    { id: "contenido", label: "Contenido real", max: 10, points: Math.min(10, Math.round(text.length / 80)) },
    { id: "estructura", label: "Estructura ordenada", max: 5, points: Math.min(5, semantic * 2) },
    { id: "imagenes", label: "Imágenes accesibles", max: 5, points: imgs.length === 0 ? 0 : Math.round((imgsWithAlt / imgs.length) * 5) },
    { id: "publicada", label: "Publicada", max: 5, points: published ? 5 : 0 },
    { id: "actualizaciones", label: "Mejoras y actualizaciones", max: 5, points: updatePoints },
    { id: "archivos", label: "Proyecto organizado", max: 5, points: Math.min(5, Math.max(0, real.length - 1) * 2) },
  ];
  const qualityBeforeUpdates = checks.reduce((sum, check) => sum + (check.id === "actualizaciones" ? 0 : check.points), 0);
  if (qualityBeforeUpdates < GOOD_WEB_SCORE) {
    const updates = checks.find((check) => check.id === "actualizaciones");
    if (updates) updates.points = 0;
  }
  const score = Math.max(0, Math.min(100, checks.reduce((sum, c) => sum + c.points, 0)));
  return { score, checks };
}

/** DPS que da una web: solo las webs buenas (nota ≥ 50) dan DPS, la mitad de su nota. */
export function dpsForScore(score: number) {
  return score >= GOOD_WEB_SCORE ? Math.round(score / 2) : 0;
}

/** Ordena todos los espacios. Empates: gana la web más antigua. */
export function rankSpaces(spaces: RankSpace[], files: RankFile[]): SpaceScore[] {
  const bySpace = new Map<string, RankFile[]>();
  for (const f of files) {
    if (!f.space_id) continue;
    const list = bySpace.get(f.space_id) ?? [];
    list.push(f);
    bySpace.set(f.space_id, list);
  }
  const scored = spaces.map((s) => {
    const { score, checks } = scoreFiles(bySpace.get(s.id) ?? [], !!s.domain, s.web_version);
    return { ...s, score, dps: dpsForScore(score), rank: 0, checks };
  });
  scored.sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at));
  scored.forEach((s, i) => { s.rank = i + 1; });
  return scored;
}

export function sameName(a: string | null | undefined, b: string | null | undefined) {
  return !!a && !!b && a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
}

/** DPS ganados por un creador: suma de los DPS de sus espacios. */
export function earnedDps(ranking: SpaceScore[], owner: string) {
  return ranking.filter((s) => sameName(s.owner_name, owner)).reduce((sum, s) => sum + s.dps, 0);
}
