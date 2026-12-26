// Depof · Marca de agua de las webs de cada espacio.
// Se muestra abajo a la derecha en la vista previa, en la Vista real, en /p/<dominio> y en
// "Publicar con servidor" / Netlify. No toca el código del usuario: se añade al mostrar o publicar.
// Plan Free: siempre «Creado por <dueño> · desarrollado por Depof» con el icono de Depof.
// Plan Pro: el dueño o un colaborador aprobado puede cambiar el texto y el icono, o quitarla.
// La configuración real la decide el servidor (/api/public/watermark), así que la web publicada
// se actualiza sola cuando alguien la cambia, sin volver a publicar.

export const WATERMARK_FILE = ".depof/marca-de-agua.json";
export const DEPOF_ORIGIN = "https://depof.lovable.app";
export const DEFAULT_WATERMARK_ICON = `${DEPOF_ORIGIN}/depof-watermark.png`;
export const WATERMARK_TEXT_MAX = 80;
/** Icono propio guardado como data URL (se reduce a 96 px en el navegador antes de guardar). */
export const WATERMARK_ICON_MAX = 200_000;

export type SavedWatermark = { text?: string | undefined; icon?: string | undefined; hidden?: boolean | undefined; updated_by?: string | undefined; updated_at?: string | undefined };
export type Watermark = {
  /** false solo si el dueño tiene Pro y la quitó. */
  show: boolean;
  text: string;
  icon: string;
  owner: string;
  /** El dueño del espacio tiene el Plan Pro (puede crear o quitar la marca de agua). */
  pro: boolean;
  /** Hay una marca de agua propia guardada y se está usando. */
  custom: boolean;
};

export const defaultWatermarkText = (owner: string) => `Creado por ${owner || "un creador"} · desarrollado por Depof`;

export function defaultWatermark(owner: string, pro = false): Watermark {
  return { show: true, text: defaultWatermarkText(owner), icon: DEFAULT_WATERMARK_ICON, owner, pro, custom: false };
}

export function cleanWatermarkText(value: unknown) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, WATERMARK_TEXT_MAX);
}

export function validWatermarkIcon(value: unknown): value is string {
  return typeof value === "string" && value.length <= WATERMARK_ICON_MAX &&
    /^data:image\/(?:png|jpe?g|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(value);
}

/** URL del endpoint público de la marca de agua de un espacio. */
export const watermarkUrl = (spaceId: string, origin = DEPOF_ORIGIN) => `${origin}/api/public/watermark?space_id=${encodeURIComponent(spaceId)}`;

/**
 * Script que pinta la marca de agua en una web publicada. Usa Shadow DOM para que el CSS de la web
 * no la rompa ni ella rompa la web, y vuelve a pedir la configuración al servidor para mostrar
 * siempre la versión guardada más reciente.
 */
export function watermarkScript(spaceId: string, initial: Watermark | null): string {
  const data = JSON.stringify({ id: spaceId, url: watermarkUrl(spaceId), wm: initial, home: DEPOF_ORIGIN }).replace(/</g, "\\u003c");
  return `<script data-depof="marca-de-agua">(function(){try{var C=${data};if(window.__depofMarca)return;window.__depofMarca=1;var host,root;
function draw(w){if(!w){return}if(!w.show){if(host){host.remove();host=null}return}
if(!host){host=document.createElement("depof-marca");host.setAttribute("aria-label","Marca de agua de Depof");host.style.cssText="all:initial;position:fixed;right:10px;bottom:10px;z-index:2147483000;display:block";root=host.attachShadow?host.attachShadow({mode:"open"}):host;(document.body||document.documentElement).appendChild(host)}
root.innerHTML='<style>a{all:initial;box-sizing:border-box;display:flex;align-items:center;gap:6px;max-width:min(320px,calc(100vw - 20px));padding:4px 10px 4px 5px;border-radius:999px;background:rgba(9,12,16,.78);border:1px solid rgba(255,255,255,.12);box-shadow:0 2px 10px rgba(0,0,0,.25);color:#e8fff4;font:500 11px/1.25 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer;opacity:.82;transition:opacity .2s;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}a:hover{opacity:1}img{width:18px;height:18px;border-radius:5px;object-fit:cover;flex:none}span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}</style><a target="_blank" rel="noopener"><img alt=""><span></span></a>';
var a=root.querySelector("a");a.href=C.home;a.title=w.text;root.querySelector("img").src=w.icon;root.querySelector("span").textContent=w.text}
function start(){draw(C.wm);try{fetch(C.url,{cache:"no-store"}).then(function(r){return r.ok?r.json():null}).then(function(w){if(w&&typeof w.show==="boolean")draw(w)}).catch(function(){})}catch(e){}}
if(document.body)start();else document.addEventListener("DOMContentLoaded",start)}catch(e){}})();</script>`;
}

/** Añade la marca de agua al HTML (antes de </body> si existe). */
export function withWatermark(html: string, spaceId: string | null | undefined, initial: Watermark | null): string {
  if (!spaceId || html.includes('data-depof="marca-de-agua"')) return html;
  const tag = watermarkScript(spaceId, initial);
  const at = html.search(/<\/body>(?![\s\S]*<\/body>)/i);
  return at >= 0 ? html.slice(0, at) + tag + html.slice(at) : html + tag;
}
