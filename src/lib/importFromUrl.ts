// Importar una web desde una URL: descarga el HTML por el proxy público de depof,
// mete su CSS y JS dentro del index.html, guarda sus imágenes en public/assets/
// y devuelve los avisos de lo que la vista previa de depof no puede ejecutar.

export const ALLOWED_URL_ENDINGS = [".com", ".pe", ".app"];
const MAX_ASSETS = 60;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  gif: "image/gif", avif: "image/avif", svg: "image/svg+xml", ico: "image/x-icon",
};
const SERVER_EXTENSIONS = /\.(php|asp|aspx|jsp|cgi|py|rb|pl)(?:$|[?#])/i;

export type ImportedAsset = { path: string; content: string };
export type UrlImportResult = { html: string; host: string; pageUrl: string; assets: ImportedAsset[]; warnings: string[] };

export function normalizeImportUrl(input: string): { url: URL } | { error: string } {
  const raw = input.trim();
  if (!raw) return { error: "Escribe la URL de la web, por ejemplo hola.com" };
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return { error: "La URL no es válida. Ejemplo: hola.com" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { error: "Solo se permiten webs http o https." };
  const host = url.hostname.toLowerCase();
  if (!ALLOWED_URL_ENDINGS.some((ending) => host.endsWith(ending) && host.length > ending.length)) {
    return { error: "Solo se pueden importar webs .com, .pe o .app." };
  }
  url.hash = "";
  return { url };
}

const proxied = (target: string) => `/api/public/proxy?url=${encodeURIComponent(target)}`;

async function fetchThroughProxy(target: string) {
  const response = await fetch(proxied(target), { method: "GET" });
  if (!response.ok) {
    let message = `error ${response.status}`;
    try { const body = await response.clone().json(); if (body?.error) message = body.error; } catch { /* sin cuerpo JSON */ }
    throw new Error(message);
  }
  return response;
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(binary);
}

function absolutize(value: string, base: string) {
  const trimmed = value.trim();
  if (!trimmed || /^(data:|blob:|javascript:|mailto:|tel:|#)/i.test(trimmed)) return trimmed;
  try { return new URL(trimmed, base).toString(); } catch { return trimmed; }
}

// Las rutas relativas dentro del CSS (fondos, fuentes) apuntan a la web original.
function absolutizeCss(css: string, base: string) {
  return css
    .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (_m, quote: string, value: string) => `url(${quote}${absolutize(value, base)}${quote})`)
    .replace(/@import\s+(['"])([^'"]+)\1/gi, (_m, quote: string, value: string) => `@import ${quote}${absolutize(value, base)}${quote}`);
}

function safeAssetName(url: URL, used: Set<string>, mime: string) {
  const fromPath = decodeURIComponent(url.pathname.split("/").pop() || "").normalize("NFKC");
  let name = fromPath.replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^\.+/, "").slice(0, 120);
  const extension = Object.entries(IMAGE_TYPES).find(([, type]) => type === mime)?.[0] ?? "png";
  if (!name) name = `imagen.${extension}`;
  if (!/\.[a-z0-9]+$/i.test(name)) name = `${name}.${extension}`;
  let candidate = name;
  let copy = 1;
  const dot = name.lastIndexOf(".");
  while (used.has(candidate)) candidate = `${name.slice(0, dot)}-${copy++}${name.slice(dot)}`;
  used.add(candidate);
  return candidate;
}

const escapeStyle = (css: string) => css.replace(/<\/style/gi, "<\\/style");
const escapeScript = (js: string) => js.replace(/<\/script/gi, "<\\/script");

export async function importWebFromUrl(pageUrl: URL, existingAssetNames: Set<string>): Promise<UrlImportResult> {
  const warnings: string[] = [];
  const pageResponse = await fetchThroughProxy(pageUrl.toString()).catch((error: unknown) => {
    throw new Error(`No se pudo abrir ${pageUrl.hostname}: ${error instanceof Error ? error.message : "error de conexión"}.`);
  });
  const contentType = pageResponse.headers.get("content-type") ?? "";
  const source = await pageResponse.text();
  if (!/html/i.test(contentType) && !/<html|<body|<!doctype/i.test(source)) {
    throw new Error("Esa URL no devuelve una página web (HTML).");
  }

  const doc = new DOMParser().parseFromString(source, "text/html");
  const base = doc.querySelector("base[href]")?.getAttribute("href");
  const baseUrl = base ? absolutize(base, pageUrl.toString()) : pageUrl.toString();
  doc.querySelectorAll("base, meta[http-equiv='Content-Security-Policy' i]").forEach((el) => el.remove());

  let budget = MAX_ASSETS;
  const takeBudget = () => budget-- > 0;
  const fileLabel = (url: string) => { try { const u = new URL(url); return u.pathname.split("/").pop() || u.hostname; } catch { return url; } };

  // CSS: <link rel="stylesheet"> se convierte en <style> dentro del HTML.
  for (const link of Array.from(doc.querySelectorAll<HTMLLinkElement>("link[rel~='stylesheet' i][href]"))) {
    const href = absolutize(link.getAttribute("href") ?? "", baseUrl);
    if (!href || !takeBudget()) { link.setAttribute("href", href); continue; }
    try {
      const css = await (await fetchThroughProxy(href)).text();
      const style = doc.createElement("style");
      style.setAttribute("data-depof-origen", href);
      if (link.media) style.media = link.media;
      style.textContent = escapeStyle(absolutizeCss(css, href));
      link.replaceWith(style);
    } catch {
      link.setAttribute("href", href);
      warnings.push(`No se pudo descargar el estilo ${fileLabel(href)}; se dejó enlazado a la web original y puede no verse en la vista previa.`);
    }
  }
  doc.querySelectorAll("style").forEach((style) => { if (!style.hasAttribute("data-depof-origen")) style.textContent = absolutizeCss(style.textContent ?? "", baseUrl); });

  // JS: <script src> se convierte en <script> con el código dentro, en el mismo orden.
  for (const script of Array.from(doc.querySelectorAll<HTMLScriptElement>("script[src]"))) {
    const src = absolutize(script.getAttribute("src") ?? "", baseUrl);
    const isModule = script.type === "module";
    if (!src || !takeBudget()) { script.setAttribute("src", src); continue; }
    try {
      const code = await (await fetchThroughProxy(src)).text();
      if (isModule && /(^|[\s;])(import\s[^;]*?from\s*['"]\.{0,2}\/|import\s*\(\s*['"]\.{0,2}\/)/m.test(code)) {
        script.setAttribute("src", src);
        warnings.push(`El módulo ${fileLabel(src)} carga otros archivos de la web original; depof no puede ejecutarlo en la vista previa.`);
        continue;
      }
      const inline = doc.createElement("script");
      for (const attr of Array.from(script.attributes)) if (!["src", "integrity", "crossorigin", "async", "defer"].includes(attr.name)) inline.setAttribute(attr.name, attr.value);
      inline.setAttribute("data-depof-origen", src);
      inline.textContent = escapeScript(code);
      script.replaceWith(inline);
    } catch {
      script.setAttribute("src", src);
      warnings.push(`No se pudo descargar el script ${fileLabel(src)}; se dejó enlazado a la web original y puede no funcionar en la vista previa.`);
    }
  }

  // Imágenes: se guardan en public/assets/ y el HTML usa /assets/<nombre>.
  const assets: ImportedAsset[] = [];
  const used = new Set(existingAssetNames);
  const downloaded = new Map<string, string>();
  const saveImage = async (raw: string) => {
    const absolute = absolutize(raw, baseUrl);
    if (!absolute || absolute.startsWith("data:")) return absolute;
    const known = downloaded.get(absolute);
    if (known) return known;
    if (!takeBudget()) return absolute;
    try {
      const response = await fetchThroughProxy(absolute);
      const url = new URL(absolute);
      const extension = url.pathname.split(".").pop()?.toLowerCase() ?? "";
      const headerType = (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
      const mime = Object.values(IMAGE_TYPES).includes(headerType) ? headerType : IMAGE_TYPES[extension];
      if (!mime) return absolute;
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength > MAX_IMAGE_BYTES) { warnings.push(`La imagen ${fileLabel(absolute)} pesa más de 5 MB; se dejó enlazada a la web original.`); return absolute; }
      const name = safeAssetName(url, used, mime);
      assets.push({ path: `public/assets/${name}`, content: `data:${mime};base64,${toBase64(bytes)}` });
      downloaded.set(absolute, `/assets/${name}`);
      return `/assets/${name}`;
    } catch {
      warnings.push(`No se pudo descargar la imagen ${fileLabel(absolute)}; se dejó enlazada a la web original.`);
      return absolute;
    }
  };
  for (const img of Array.from(doc.querySelectorAll<HTMLElement>("img[src], link[rel~='icon' i][href], link[rel='apple-touch-icon' i][href], video[poster]"))) {
    const attr = img.hasAttribute("src") ? "src" : img.hasAttribute("poster") ? "poster" : "href";
    img.setAttribute(attr, await saveImage(img.getAttribute(attr) ?? ""));
  }
  // Lo demás (srcset, audio, video, enlaces) apunta a la web original con URL completa.
  doc.querySelectorAll<HTMLElement>("[srcset]").forEach((el) => {
    el.setAttribute("srcset", (el.getAttribute("srcset") ?? "").split(",").map((part) => { const [u, ...rest] = part.trim().split(/\s+/); return [absolutize(u ?? "", baseUrl), ...rest].join(" "); }).join(", "));
  });
  doc.querySelectorAll<HTMLElement>("source[src], audio[src], video[src], iframe[src], a[href], form[action]").forEach((el) => {
    const attr = el.hasAttribute("src") ? "src" : el.hasAttribute("action") ? "action" : "href";
    el.setAttribute(attr, absolutize(el.getAttribute(attr) ?? "", baseUrl));
  });

  // Avisos de lo que la vista previa no puede ejecutar.
  if (Array.from(doc.querySelectorAll("form[action]")).some((form) => SERVER_EXTENSIONS.test(form.getAttribute("action") ?? ""))) {
    warnings.push("La web tiene formularios que usan código de servidor (PHP, ASP…); depof no puede ejecutarlos en la vista previa.");
  }
  if (doc.querySelector("iframe")) warnings.push("La web tiene iframes de otras webs; algunos pueden no mostrarse en la vista previa.");
  if (/\/_next\/|__NEXT_DATA__|__NUXT__|ng-version|data-reactroot|id=["']__nuxt/i.test(source)) {
    warnings.push("La web está hecha con un framework (Next, Nuxt, Angular o React compilado); las partes dinámicas pueden no funcionar en la vista previa.");
  }
  if (budget < 0) warnings.push(`La web tiene muchos archivos; se importaron los primeros ${MAX_ASSETS} y el resto quedó enlazado a la web original.`);

  const doctype = doc.doctype ? `<!DOCTYPE ${doc.doctype.name}>` : "<!DOCTYPE html>";
  const header = `<!-- Importado por depof desde ${pageUrl.toString()} el ${new Date().toLocaleString()} -->`;
  return { html: `${doctype}\n${header}\n${doc.documentElement.outerHTML}`, host: pageUrl.hostname, pageUrl: pageUrl.toString(), assets, warnings: Array.from(new Set(warnings)) };
}
