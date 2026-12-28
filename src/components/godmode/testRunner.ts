// Depof Tests: pruebas automáticas que se ejecutan dentro de la vista previa (iframe aislado).
export type TestStep = { do: "click" | "type" | "wait" | "expectVisible" | "expectText" | "expectNoErrors"; sel?: string; value?: string };
export type DepofTest = { id: string; name: string; page: string; steps: TestStep[] };
export type StepResult = { ok: boolean; error?: string; ms?: number };
export type TestRun = { results: StepResult[]; errors: string[]; ok: boolean; at: string };

export const STEP_LABEL: Record<TestStep["do"], string> = {
  click: "Clic en", type: "Escribir en", wait: "Esperar (ms)", expectVisible: "Debe verse", expectText: "Debe aparecer el texto", expectNoErrors: "Sin errores JS ni de red",
};

const safeJson = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

const ERRORS_SCRIPT = `<script>(function(){var E=window.__depofErrs=[];window.addEventListener('error',function(e){var t=e.target;if(t&&t!==window&&(t.src||t.href)){E.push('No cargó el recurso: '+(t.src||t.href));}else{E.push(String(e.message||'Error JS')+(e.lineno?' (línea '+e.lineno+')':''));}},true);window.addEventListener('unhandledrejection',function(e){E.push('Promesa rechazada: '+String(e.reason&&e.reason.message||e.reason));});var ce=console.error;console.error=function(){try{E.push('console.error: '+[].map.call(arguments,function(a){return a&&a.message||String(a)}).join(' '));}catch(x){}return ce.apply(console,arguments);};var f=window.fetch;if(f){window.fetch=function(){return f.apply(this,arguments).then(function(r){if(r.status>=400)E.push('Red '+r.status+': '+r.url);return r;},function(err){E.push('Red falló: '+(err&&err.message||err));throw err;});};}})();</script>`;

function inject(html: string, head: string, tail: string) {
  let out = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + head) : head + html;
  out = /<\/body>/i.test(out) ? out.replace(/<\/body>(?![\s\S]*<\/body>)/i, tail + "</body>") : out + tail;
  return out;
}

export function buildTestHtml(html: string, steps: TestStep[], token: string) {
  const runner = `<script>(function(){var S=${safeJson(steps)},T=${safeJson(token)},E=window.__depofErrs||[];
function q(s){try{return document.querySelector(s)}catch(e){throw new Error('Selector no válido: '+s)}}
function sleep(ms){return new Promise(function(r){setTimeout(r,ms)})}
function vis(el){var r=el.getBoundingClientRect(),c=getComputedStyle(el);return r.width>0&&r.height>0&&c.visibility!=='hidden'&&c.display!=='none'&&c.opacity!=='0'}
function waitFor(fn,ms,msg){return new Promise(function(res,rej){var t0=Date.now();(function tick(){var v;try{v=fn()}catch(e){return rej(e)}if(v)return res(v);if(Date.now()-t0>ms)return rej(new Error(msg));setTimeout(tick,80)})()})}
async function step(s){
 if(s.do==='wait'){await sleep(Math.min(Number(s.value)||500,10000));return}
 if(s.do==='expectNoErrors'){await sleep(200);if(E.length)throw new Error(E.length+' error(es): '+E.slice(0,3).join(' | '));return}
 if(s.do==='expectText'){await waitFor(function(){var e=s.sel?q(s.sel):document.body;return e&&((e.innerText||e.textContent||'').indexOf(s.value||'')>=0)},3000,'No aparece el texto «'+(s.value||'')+'»'+(s.sel?' en '+s.sel:''));return}
 var el=await waitFor(function(){return q(s.sel||'')},3000,'No se encontró '+s.sel);
 if(s.do==='expectVisible'){await waitFor(function(){return vis(el)},3000,s.sel+' existe pero no se ve');return}
 if(s.do==='click'){el.scrollIntoView&&el.scrollIntoView({block:'center'});el.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));el.click();await sleep(120);return}
 if(s.do==='type'){el.focus();var proto=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;var d=Object.getOwnPropertyDescriptor(proto,'value');if(d&&d.set)d.set.call(el,s.value||'');else el.value=s.value||'';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));await sleep(60);return}
 throw new Error('Paso desconocido')}
async function run(){var out=[];for(var i=0;i<S.length;i++){var t=performance.now();try{await step(S[i]);out.push({ok:true,ms:Math.round(performance.now()-t)})}catch(e){out.push({ok:false,error:String(e&&e.message||e),ms:Math.round(performance.now()-t)});break}}parent.postMessage({__depofTest:T,results:out,errors:E.slice(0,20)},'*')}
if(document.readyState==='complete')setTimeout(run,300);else window.addEventListener('load',function(){setTimeout(run,300)});})();</script>`;
  return inject(html, ERRORS_SCRIPT, runner);
}

export function buildRecorderHtml(html: string, token: string) {
  const rec = `<script>(function(){var T=${safeJson(token)};
function sel(el){if(!el||el.nodeType!==1)return'';if(el.id)return'#'+CSS.escape(el.id);var t=el.getAttribute('data-testid');if(t)return'[data-testid='+JSON.stringify(t)+']';var parts=[];while(el&&el.nodeType===1&&el!==document.body&&parts.length<6){if(el.id){parts.unshift('#'+CSS.escape(el.id));break}var tag=el.tagName.toLowerCase(),p=el.parentElement;if(p){var same=[].filter.call(p.children,function(c){return c.tagName===el.tagName});if(same.length>1)tag+=':nth-of-type('+(same.indexOf(el)+1)+')'}parts.unshift(tag);el=p}return parts.join(' > ')||'body'}
function send(step){parent.postMessage({__depofRec:T,step:step},'*')}
var picking=null;
window.addEventListener('message',function(e){if(e.data&&e.data.__depofPick===T){picking=e.data.kind;document.documentElement.style.cursor='crosshair'}});
document.addEventListener('click',function(e){
 if(picking){e.preventDefault();e.stopPropagation();var k=picking;picking=null;document.documentElement.style.cursor='';send({do:k,sel:sel(e.target),value:k==='expectText'?(e.target.innerText||'').trim().slice(0,80):undefined});return}
 var el=e.target.closest('a,button,input,select,textarea,label,[role=button],[onclick]')||e.target;
 if(/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)&&el.type!=='checkbox'&&el.type!=='radio'&&el.type!=='submit'&&el.type!=='button')return;
 send({do:'click',sel:sel(el)});
 if(el.tagName==='A'&&el.getAttribute('href')&&el.getAttribute('href')[0]!=='#')e.preventDefault()},true);
document.addEventListener('change',function(e){var el=e.target;if(/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)&&el.type!=='checkbox'&&el.type!=='radio')send({do:'type',sel:sel(el),value:el.value})},true);
})();</script>`;
  return inject(html, "", rec);
}
