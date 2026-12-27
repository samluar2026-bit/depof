// Scripts que se guardan dentro del espacio. Son IIFE autónomas porque la vista previa
// junta todos los .js del espacio en un solo <script>.

const safe = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, "");

export const I18N_PATH = "depof-i18n.js";
export const A11Y_PATH = "depof-a11y.js";
export const SEARCH_PATH = "depof-search.js";

export type I18nData = { base: string; langs: string[]; entries: Record<string, string>[] };
export const LANG_NAMES: Record<string, string> = { es: "Español", en: "English", pt: "Português", fr: "Français", it: "Italiano", de: "Deutsch", zh: "中文", ja: "日本語", ko: "한국어", ar: "العربية", ru: "Русский", hi: "हिन्दी" };

export function readI18n(content: string | undefined): I18nData | null {
  const m = /\/\*DEPOF_I18N\*\/(.*?)\/\*END\*\//s.exec(content ?? "");
  if (!m) return null;
  try { return JSON.parse(m[1] ?? ""); } catch { return null; }
}

export function i18nRuntime(data: I18nData) {
  const names = Object.fromEntries(data.langs.map((l) => [l, LANG_NAMES[l] ?? l]));
  return `// Depof Multidioma — edita las traducciones desde el botón "Multidioma" de Depof.
(function(){var D=/*DEPOF_I18N*/${safe(data)}/*END*/;var N=${safe(names)};
if(typeof document==="undefined"||window.__depofI18n)return;window.__depofI18n=1;
var map={};D.entries.forEach(function(e){var k=(e[D.base]||"").trim();if(k)map[k]=e;});
var KEY="depof-lang",cur=null;try{cur=localStorage.getItem(KEY);}catch(_){}
if(!cur){var nav=(navigator.language||D.base).slice(0,2);cur=D.langs.indexOf(nav)>=0?nav:D.base;}
var orig=new WeakMap();
function tr(text){var k=text.trim();var e=map[k];if(!e)return null;var v=e[cur];return v&&v.trim()?text.replace(k,v):(cur===D.base?text:null);}
function walk(root){var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:function(n){var p=n.parentNode;return p&&!/^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|CODE|PRE)$/.test(p.nodeName)&&!(p.closest&&p.closest("[data-no-translate],#depof-lang")) ?1:2;}});var n;while(n=w.nextNode()){if(!orig.has(n))orig.set(n,n.nodeValue);var o=orig.get(n);var t=tr(o);n.nodeValue=t==null?o:t;}
(root.querySelectorAll?root.querySelectorAll("[placeholder],[title],[alt],[aria-label]"):[]).forEach(function(el){["placeholder","title","alt","aria-label"].forEach(function(a){if(!el.hasAttribute(a))return;var key="data-depof-o-"+a;if(!el.hasAttribute(key))el.setAttribute(key,el.getAttribute(a));var o=el.getAttribute(key);var t=tr(o);el.setAttribute(a,t==null?o:t);});});}
function apply(){document.documentElement.lang=cur;document.documentElement.dir=cur==="ar"?"rtl":"ltr";walk(document.body);var s=document.querySelector("#depof-lang select");if(s)s.value=cur;}
function ui(){if(D.langs.length<2||document.getElementById("depof-lang"))return;var b=document.createElement("div");b.id="depof-lang";b.setAttribute("data-no-translate","");b.style.cssText="position:fixed;left:14px;bottom:14px;z-index:2147483000;background:rgba(17,17,27,.85);backdrop-filter:blur(8px);color:#fff;border-radius:999px;padding:6px 10px;font:600 13px system-ui;box-shadow:0 6px 24px rgba(0,0,0,.25);display:flex;align-items:center;gap:6px";
var sel='<span aria-hidden="true">🌐</span><select aria-label="Idioma" style="background:transparent;color:#fff;border:0;font:inherit;cursor:pointer;outline:none">'+D.langs.map(function(l){return '<option style="color:#000" value="'+l+'">'+N[l]+'</option>';}).join("")+'</select>';b.innerHTML=sel;document.body.appendChild(b);
b.querySelector("select").addEventListener("change",function(e){cur=e.target.value;try{localStorage.setItem(KEY,cur);}catch(_){}apply();});}
var t;function start(){ui();apply();new MutationObserver(function(){clearTimeout(t);t=setTimeout(function(){walk(document.body);},120);}).observe(document.body,{childList:true,subtree:true,characterData:false});}
window.depofI18n={set:function(l){cur=l;try{localStorage.setItem(KEY,l);}catch(_){}apply();},get lang(){return cur;},langs:D.langs};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();})();
`;
}

export function a11yRuntime() {
  return `// Depof Accesibilidad — botón ♿ con texto grande, contraste, enlaces, sin animaciones y lectura en voz alta.
(function(){if(typeof document==="undefined"||window.__depofA11y)return;window.__depofA11y=1;
var KEY="depof-a11y",s={};try{s=JSON.parse(localStorage.getItem(KEY)||"{}");}catch(_){}
var st=document.createElement("style");st.id="depof-a11y-style";
function save(){try{localStorage.setItem(KEY,JSON.stringify(s));}catch(_){}}
function apply(){var z=s.size||100;st.textContent=(z!==100?"html{font-size:"+z+"%!important}":"")+(s.contrast?"html{filter:contrast(1.35)}body,body *{text-shadow:none!important}":"")+(s.links?"a{text-decoration:underline!important;outline:2px solid currentColor;outline-offset:2px}":"")+(s.motion?"*,*:before,*:after{animation:none!important;transition:none!important;scroll-behavior:auto!important}":"")+(s.spacing?"body *{letter-spacing:.04em!important;word-spacing:.12em!important;line-height:1.7!important}":"")+(s.cursor?"*{cursor:url(\\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Cpath d='M4 2l28 16-12 3-6 13z' fill='%23000' stroke='%23fff' stroke-width='2'/%3E%3C/svg%3E\\") 4 2,auto!important}":"");
document.querySelectorAll("#depof-a11y-panel [data-k]").forEach(function(b){b.setAttribute("aria-pressed",s[b.dataset.k]?"true":"false");b.style.background=s[b.dataset.k]?"#6d5efc":"rgba(255,255,255,.08)";});var zl=document.getElementById("depof-a11y-z");if(zl)zl.textContent=(s.size||100)+"%";}
function speak(){if(!("speechSynthesis" in window))return;speechSynthesis.cancel();var t=String(getSelection()||"").trim()||(document.querySelector("main")||document.body).innerText.slice(0,4000);var u=new SpeechSynthesisUtterance(t);u.lang=document.documentElement.lang||navigator.language;speechSynthesis.speak(u);}
function start(){document.head.appendChild(st);var btn=document.createElement("button");btn.type="button";btn.id="depof-a11y-btn";btn.setAttribute("aria-label","Opciones de accesibilidad");btn.setAttribute("data-no-translate","");btn.textContent="♿";
btn.style.cssText="position:fixed;right:14px;bottom:64px;z-index:2147483001;width:48px;height:48px;border-radius:50%;border:0;background:#6d5efc;color:#fff;font-size:24px;cursor:pointer;box-shadow:0 8px 28px rgba(109,94,252,.45)";
var p=document.createElement("div");p.id="depof-a11y-panel";p.setAttribute("role","dialog");p.setAttribute("aria-label","Accesibilidad");p.setAttribute("data-no-translate","");p.hidden=true;
p.style.cssText="position:fixed;right:14px;bottom:122px;z-index:2147483001;width:250px;max-height:calc(100dvh - 140px);overflow-y:auto;background:rgba(17,17,27,.95);backdrop-filter:blur(10px);color:#fff;border-radius:16px;padding:12px;font:500 13px system-ui;box-shadow:0 14px 40px rgba(0,0,0,.35);display:grid;gap:6px";
var b=function(k,l){return '<button type="button" data-k="'+k+'" style="text-align:left;border:0;color:#fff;border-radius:10px;padding:9px 10px;cursor:pointer;font:inherit">'+l+'</button>';};
p.innerHTML='<b style="font-size:14px">♿ Accesibilidad</b><div style="display:flex;align-items:center;gap:6px"><button type="button" data-z="-10" aria-label="Texto más pequeño" style="flex:1;border:0;border-radius:10px;padding:8px;background:rgba(255,255,255,.08);color:#fff;cursor:pointer;font:700 15px system-ui">A−</button><span id="depof-a11y-z" style="min-width:44px;text-align:center"></span><button type="button" data-z="10" aria-label="Texto más grande" style="flex:1;border:0;border-radius:10px;padding:8px;background:rgba(255,255,255,.08);color:#fff;cursor:pointer;font:700 15px system-ui">A+</button></div>'+b("contrast","◐ Alto contraste")+b("links","🔗 Resaltar enlaces")+b("motion","⏸ Sin animaciones")+b("spacing","↔ Más espacio en el texto")+b("cursor","🖱 Cursor grande")+'<button type="button" data-speak style="border:0;border-radius:10px;padding:9px;background:#22c55e;color:#04210f;font:700 13px system-ui;cursor:pointer">🔊 Leer en voz alta</button><button type="button" data-reset style="border:0;background:none;color:#aaa;cursor:pointer;font:inherit;text-decoration:underline">Restablecer</button>';
p.addEventListener("click",function(e){var el=e.target.closest("button");if(!el)return;if(el.dataset.k){s[el.dataset.k]=!s[el.dataset.k];}else if(el.dataset.z){s.size=Math.max(80,Math.min(180,(s.size||100)+Number(el.dataset.z)));}else if(el.hasAttribute("data-speak")){speak();return;}else if(el.hasAttribute("data-reset")){s={};if(window.speechSynthesis)speechSynthesis.cancel();}save();apply();});
btn.addEventListener("click",function(){p.hidden=!p.hidden;});document.addEventListener("keydown",function(e){if(e.key==="Escape")p.hidden=true;});document.body.appendChild(p);document.body.appendChild(btn);apply();}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();})();
`;
}

export type SearchEntry = { page: string; title: string; heading: string; text: string };
export function searchRuntime(index: SearchEntry[]) {
  return `// Depof Buscador — búsqueda instantánea en toda la web (Ctrl+K o botón 🔍). Regenera el índice desde Depof.
(function(){var I=${safe(index)};if(typeof document==="undefined"||window.__depofSearch)return;window.__depofSearch=1;
function norm(t){return String(t||"").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"");}
I.forEach(function(e){e._=norm(e.title+" "+e.heading+" "+e.text);});
function esc(t){return String(t).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
function find(q){var w=norm(q).split(/\\s+/).filter(Boolean);if(!w.length)return[];return I.map(function(e){var s=0;for(var i=0;i<w.length;i++){var p=e._.indexOf(w[i]);if(p<0)return null;s+=(norm(e.heading).indexOf(w[i])>=0?5:0)+(norm(e.title).indexOf(w[i])>=0?3:0)+1;}return{e:e,s:s};}).filter(Boolean).sort(function(a,b){return b.s-a.s;}).slice(0,12).map(function(r){return r.e;});}
function snippet(e,q){var t=e.text,w=norm(q).split(/\\s+/)[0]||"",p=Math.max(0,norm(t).indexOf(w)-50);return(p>0?"…":"")+esc(t.slice(p,p+150))+"…";}
function go(e){var here=(location.pathname.split("/").pop()||"index.html");if(e.page===here||(e.page==="index.html"&&!/\\.html?$/.test(here))){close();var hs=document.querySelectorAll("h1,h2,h3,h4,h5,h6");for(var i=0;i<hs.length;i++){if(hs[i].textContent.trim()===e.heading){hs[i].scrollIntoView({behavior:"smooth",block:"start"});return;}}window.scrollTo({top:0,behavior:"smooth"});}else{location.href=e.page;}}
var box,input,list;function close(){if(box)box.style.display="none";}
function open(){if(!box)build();box.style.display="flex";input.value="";render("");setTimeout(function(){input.focus();},10);}
function render(q){var r=find(q);list.innerHTML=q?(r.length?r.map(function(e,i){return '<button type="button" data-i="'+i+'" style="display:block;width:100%;text-align:left;border:0;background:rgba(255,255,255,.05);color:#fff;border-radius:12px;padding:10px 12px;margin-top:6px;cursor:pointer;font:400 13px system-ui"><b style="font-size:14px">'+esc(e.heading||e.title)+'</b><span style="float:right;opacity:.55;font-size:11px">'+esc(e.page)+'</span><br><span style="opacity:.75">'+snippet(e,q)+'</span></button>';}).join(""):'<p style="opacity:.6;padding:14px;text-align:center">Sin resultados 😅</p>'):'<p style="opacity:.6;padding:14px;text-align:center">Escribe para buscar en toda la web</p>';list._r=r;}
function build(){box=document.createElement("div");box.id="depof-search";box.setAttribute("data-no-translate","");box.style.cssText="position:fixed;inset:0;z-index:2147483002;background:rgba(0,0,0,.55);backdrop-filter:blur(4px);display:none;align-items:flex-start;justify-content:center;padding:10vh 14px 14px";
box.innerHTML='<div role="dialog" aria-label="Buscar" style="width:100%;max-width:560px;background:rgba(17,17,27,.97);color:#fff;border-radius:18px;padding:12px;box-shadow:0 20px 60px rgba(0,0,0,.5)"><input type="search" placeholder="🔍 Buscar en la web…" aria-label="Buscar" style="width:100%;box-sizing:border-box;border:0;border-radius:12px;padding:12px 14px;background:rgba(255,255,255,.08);color:#fff;font:500 16px system-ui;outline:none"><div data-list style="max-height:55vh;overflow:auto"></div></div>';
input=box.querySelector("input");list=box.querySelector("[data-list]");input.addEventListener("input",function(){render(input.value);});
input.addEventListener("keydown",function(e){if(e.key==="Enter"&&list._r&&list._r[0])go(list._r[0]);});
list.addEventListener("click",function(e){var b=e.target.closest("button");if(b)go(list._r[Number(b.dataset.i)]);});
box.addEventListener("mousedown",function(e){if(e.target===box)close();});document.body.appendChild(box);}
function start(){var b=document.createElement("button");b.type="button";b.setAttribute("aria-label","Buscar en la web");b.setAttribute("data-no-translate","");b.textContent="🔍";b.style.cssText="position:fixed;right:14px;top:14px;z-index:2147483000;width:42px;height:42px;border-radius:50%;border:0;background:rgba(17,17,27,.85);backdrop-filter:blur(8px);color:#fff;font-size:18px;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.25)";b.addEventListener("click",open);document.body.appendChild(b);
document.addEventListener("keydown",function(e){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();open();}else if(e.key==="Escape")close();});}
window.depofSearch={open:open,find:find};if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();})();
`;
}
