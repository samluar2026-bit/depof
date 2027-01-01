// Busca una etiqueta (<body>, <head>…) en el HTML real, saltando el contenido de <script>, <style>,
// <textarea>, <template> y comentarios. Así un texto como "<body>" dentro del código de un script
// no se confunde con la etiqueta de verdad (meter algo ahí rompía el script y salía como texto).
const RAW = /<!--[\s\S]*?(?:-->|$)|<(script|style|textarea|template|noscript)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi;

export function findTag(html: string, tag: RegExp): { index: number; match: string } | null {
  const re = new RegExp(tag.source, tag.flags.replace("g", "") + "g");
  const skips: [number, number][] = [];
  for (const m of html.matchAll(RAW)) skips.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  for (const m of html.matchAll(re)) {
    const i = m.index ?? 0;
    if (!skips.some(([a, b]) => i > a && i < b) && !skips.some(([a]) => i === a && !/^<!--/.test(m[0]))) return { index: i, match: m[0] };
  }
  return null;
}

/** Inserta `insert` justo después de la primera etiqueta real que cumpla `tag`. */
export function insertAfterTag(html: string, tag: RegExp, insert: string): string | null {
  const f = findTag(html, tag);
  return f ? html.slice(0, f.index + f.match.length) + insert + html.slice(f.index + f.match.length) : null;
}

/** Inserta `insert` justo antes de la última etiqueta real que cumpla `tag` (p. ej. </body>). */
export function insertBeforeLastTag(html: string, tag: RegExp, insert: string): string | null {
  const re = new RegExp(tag.source, tag.flags.replace("g", "") + "g");
  const skips: [number, number][] = [];
  for (const m of html.matchAll(RAW)) skips.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  let last = -1;
  for (const m of html.matchAll(re)) { const i = m.index ?? 0; if (!skips.some(([a, b]) => i > a && i < b)) last = i; }
  return last < 0 ? null : html.slice(0, last) + insert + html.slice(last);
}
