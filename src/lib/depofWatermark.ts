// Depof · Marca de agua de las webs de cada espacio.
// Se muestra abajo a la derecha en la vista previa, en la Vista real, en /p/<dominio> y en
// "Publicar con servidor" / Netlify. No toca el código del usuario: se añade al mostrar o publicar.
// Plan Free: siempre «Creado por <dueño> · desarrollado por Depof» con el icono de Depof.
// Plan Pro: el dueño o un colaborador aprobado puede cambiar el texto y el icono, o quitarla.
// La configuración real la decide el servidor (/api/public/watermark), así que la web publicada
// se actualiza sola cuando alguien la cambia, sin volver a publicar.

export const WATERMARK_FILE = ".depof/marca-de-agua.json";
export const DEPOF_ORIGIN = "https://depof.lovable.app";
// Icono incrustado: se ve aunque la web publicada esté en otro dominio o sin conexión a Depof.
export const DEFAULT_WATERMARK_ICON = "data:image/png;base64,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";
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
  return `<script data-depof="marca-de-agua">(function(){try{var C=${data};if(window.__depofMarca)return;window.__depofMarca=1;var host,root,drag=null,moved=false,skipClick=false;var posKey="depof-watermark-pos:"+C.id,dismissKey="depof-watermark-dismissed:"+C.id;
function restorePosition(){try{var p=JSON.parse(localStorage.getItem(posKey)||"null");if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)){host.style.left=Math.max(0,Math.min(innerWidth-host.offsetWidth,p.x))+"px";host.style.top=Math.max(0,Math.min(innerHeight-host.offsetHeight,p.y))+"px";host.style.right="auto";host.style.bottom="auto"}}catch(e){}}
function draw(w){if(!w){return}try{if(localStorage.getItem(dismissKey)==="1"){if(host){host.remove();host=null}return}}catch(e){}if(!w.show){if(host){host.remove();host=null}return}
if(!host){host=document.createElement("depof-marca");host.setAttribute("aria-label","Marca de agua de Depof");host.style.cssText="all:initial;position:fixed;right:56px;bottom:10px;z-index:2147483000;display:block;touch-action:none;user-select:none;cursor:grab";root=host.attachShadow?host.attachShadow({mode:"open"}):host;(document.body||document.documentElement).appendChild(host);restorePosition();host.addEventListener("pointerdown",function(e){if(e.button!==0&&e.pointerType!=="touch")return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:host.getBoundingClientRect().left,top:host.getBoundingClientRect().top};moved=false;try{host.setPointerCapture(e.pointerId)}catch(err){} });host.addEventListener("pointermove",function(e){if(!drag||drag.id!==e.pointerId)return;var dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)moved=true;if(!moved)return;var x=Math.max(0,Math.min(innerWidth-host.offsetWidth,drag.left+dx)),y=Math.max(0,Math.min(innerHeight-host.offsetHeight,drag.top+dy));host.style.left=x+"px";host.style.top=y+"px";host.style.right="auto";host.style.bottom="auto";host.style.cursor="grabbing";e.preventDefault()});function endDrag(e){if(!drag||drag.id!==e.pointerId)return;if(moved){skipClick=true;try{localStorage.setItem(posKey,JSON.stringify({x:parseFloat(host.style.left)||0,y:parseFloat(host.style.top)||0}))}catch(err){}}drag=null;host.style.cursor="grab"}host.addEventListener("pointerup",endDrag);host.addEventListener("pointercancel",endDrag);host.addEventListener("click",function(e){if(skipClick){e.preventDefault();e.stopPropagation();skipClick=false}},true)}
root.innerHTML='<style>.bar{all:initial;box-sizing:border-box;display:flex;align-items:center;gap:3px;max-width:min(320px,calc(100vw - 20px));padding:3px 4px 3px 5px;border-radius:999px;background:rgba(9,12,16,.78);border:1px solid rgba(255,255,255,.12);box-shadow:0 2px 10px rgba(0,0,0,.25);color:#e8fff4;font:500 11px/1.25 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;opacity:.88;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}a{all:initial;box-sizing:border-box;display:flex;align-items:center;gap:6px;min-width:0;max-width:280px;color:#e8fff4;font:inherit;cursor:pointer}a:hover{opacity:1}img{width:18px;height:18px;border-radius:5px;object-fit:cover;flex:none}span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}button{all:initial;box-sizing:border-box;display:grid;place-items:center;flex:none;width:22px;height:22px;border-radius:50%;color:rgba(255,255,255,.75);font:18px/1 system-ui;cursor:pointer}button:hover{background:rgba(255,255,255,.14);color:white}</style><div class="bar"><a target="_blank" rel="noopener"><img alt=""><span></span></a><button type="button" aria-label="Cerrar marca de agua" title="Cerrar">×</button></div>';
var a=root.querySelector("a");a.href=C.home;a.title=w.text;root.querySelector("img").src=w.icon;root.querySelector("span").textContent=w.text;root.querySelector("button").addEventListener("click",function(e){e.preventDefault();e.stopPropagation();try{localStorage.setItem(dismissKey,"1")}catch(err){}if(host){host.remove();host=null}})}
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
