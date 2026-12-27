// Depof · transformers.js — tu modelo de texto creado con «Entrenar modelo».
// Corre gratis en el navegador de cada visitante con Transformers.js oficial de Hugging Face
// (WebGPU si hay, si no WebAssembly). No necesita servidor, GPU propia ni API key.
//
// Úsalo así desde cualquier archivo:
//   import { modelo } from "./transformers.js";
//   const respuesta = await modelo.preguntar("Hola", { onToken: (t) => console.log(t) });
// o desde la consola / HTML: window.depofModelo.preguntar("Hola")
import { contarTokens, puedePedir, registrar, uso, reiniciarUso, LIMITES } from "./tokenizers.js";

/* DEPOF_CONFIG */ const CONFIG = {}; /* FIN_DEPOF_CONFIG */

const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";
const CONTEXTO = 2048; // tokens de entrada máximos por petición (memoria + conocimiento + pregunta)
const MEMORIA = "depof-modelo-memoria:" + CONFIG.id;

// ---------- Memoria de tareas ----------
function leerMemoria() {
  try { const m = JSON.parse(localStorage.getItem(MEMORIA) || "null"); if (m && Array.isArray(m.historial)) return m; } catch { /* nada */ }
  return { historial: [], tareas: [] };
}
let memoria = CONFIG.mantenerTareas ? leerMemoria() : { historial: [], tareas: [] };
function guardarMemoria() { if (CONFIG.mantenerTareas) try { localStorage.setItem(MEMORIA, JSON.stringify(memoria)); } catch { /* nada */ } }

const tareas = {
  listar: () => memoria.tareas.slice(),
  agregar(texto) { const t = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), texto: String(texto).trim().slice(0, 300), hecha: false, creada: new Date().toISOString() }; if (t.texto) { memoria.tareas.push(t); guardarMemoria(); } return t; },
  completar(id) { const t = memoria.tareas.find((x) => x.id === id || String(memoria.tareas.indexOf(x) + 1) === String(id)); if (t) { t.hecha = true; guardarMemoria(); } return t ?? null; },
  borrar(id) { memoria.tareas = memoria.tareas.filter((x) => x.id !== id); guardarMemoria(); },
};

// ---------- Conocimiento: busca los trozos que más se parecen a la pregunta ----------
const normal = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const palabras = (s) => normal(s).match(/[a-z0-9ñ]{3,}/g) ?? [];
function conocimientoPara(pregunta, max = 3) {
  const q = new Set(palabras(pregunta));
  if (!q.size || !CONFIG.conocimiento?.length) return [];
  return CONFIG.conocimiento
    .map((trozo) => { const w = palabras(trozo); let s = 0; for (const p of w) if (q.has(p)) s++; return { trozo, s: s / Math.sqrt(w.length + 1) }; })
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, max).map((x) => x.trozo);
}

function sistema(pregunta) {
  const partes = [`Eres ${CONFIG.nombre}, un asistente de texto creado en Depof.`];
  if (CONFIG.personalidad) partes.push("Personalidad: " + CONFIG.personalidad);
  if (CONFIG.instrucciones) partes.push("Instrucciones: " + CONFIG.instrucciones);
  const saber = conocimientoPara(pregunta);
  if (saber.length) partes.push("Usa esta información si sirve para responder:\n" + saber.map((s) => "- " + s).join("\n"));
  if (CONFIG.mantenerTareas) {
    const pendientes = memoria.tareas.filter((t) => !t.hecha);
    partes.push(pendientes.length ? "Tareas pendientes del usuario:\n" + pendientes.map((t, i) => `${i + 1}. ${t.texto}`).join("\n") : "El usuario no tiene tareas pendientes.");
  }
  partes.push("Always answer in the same language the user writes in. Be clear and brief.");
  return partes.join("\n\n");
}

// ---------- Carga del modelo ----------
let cargando = null;
async function cargar(onProgreso) {
  if (!cargando) cargando = (async () => {
    const { pipeline, env } = await import(/* @vite-ignore */ TRANSFORMERS_URL);
    env.allowLocalModels = false;
    const archivos = new Map();
    const progreso = (p) => {
      if (!onProgreso || !p?.file) return;
      if (p.total) archivos.set(p.file, { cargado: p.loaded ?? 0, total: p.total });
      if (p.status === "done" && archivos.has(p.file)) archivos.get(p.file).cargado = archivos.get(p.file).total;
      let c = 0, t = 0; for (const a of archivos.values()) { c += a.cargado; t += a.total; }
      onProgreso({ estado: p.status, archivo: p.file, porcentaje: t ? Math.min(100, Math.round((c / t) * 100)) : 0 });
    };
    const gpu = typeof navigator !== "undefined" && navigator.gpu ? await navigator.gpu.requestAdapter().catch(() => null) : null;
    if (gpu) {
      try { return await pipeline("text-generation", CONFIG.base.id, { device: "webgpu", dtype: "q4f16", progress_callback: progreso }); }
      catch (e) { console.warn("[Depof modelo] WebGPU falló, uso WebAssembly:", e); }
    }
    try { if (env.backends?.onnx?.wasm) env.backends.onnx.wasm.proxy = true; } catch { /* opcional */ }
    return await pipeline("text-generation", CONFIG.base.id, { device: "wasm", dtype: CONFIG.base.dtypeWasm || "q4", progress_callback: progreso });
  })().catch((e) => { cargando = null; throw e; });
  return cargando;
}

const limpiar = (t) => t.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/<think>[\s\S]*$/, "").trim();

// ---------- Preguntar ----------
let ocupado = false;
async function preguntar(texto, opciones = {}) {
  const pregunta = String(texto ?? "").trim();
  if (!pregunta) throw new Error("Escribe algo para preguntar.");
  if (ocupado) throw new Error(`${CONFIG.nombre} todavía está respondiendo.`);
  ocupado = true;
  try {
    // Atajos de tareas: «tarea: comprar pan» y «hecho 2»
    if (CONFIG.mantenerTareas) {
      const nueva = pregunta.match(/^\/?tarea[:\s]+(.+)/i);
      if (nueva) { const t = tareas.agregar(nueva[1]); return responderFijo(`Anotado ✅ Tarea ${memoria.tareas.length}: ${t.texto}`, pregunta, opciones); }
      const hecha = pregunta.match(/^\/?hech[oa]\s+(\d+)/i);
      if (hecha) { const t = tareas.completar(hecha[1]); return responderFijo(t ? `Hecho ✅ ${t.texto}` : "No encuentro esa tarea.", pregunta, opciones); }
    }
    const maxNuevos = Math.max(16, Math.min(Number(opciones.maxTokens) || CONFIG.maxRespuesta || 256, 1024));
    const generador = await cargar(opciones.onProgreso);

    const qwen3 = /qwen3/i.test(CONFIG.base.id);
    const fijo = [{ role: "system", content: sistema(pregunta) }];
    for (const e of CONFIG.ejemplos ?? []) fijo.push({ role: "user", content: e.pregunta }, { role: "assistant", content: e.respuesta });
    const final = { role: "user", content: qwen3 ? pregunta + " /no_think" : pregunta };
    const cuenta = async (ms) => (await contarTokens(ms.map((m) => m.content).join("\n"))) + ms.length * 4;
    // Memoria: se meten los mensajes más recientes que quepan en el contexto.
    let recuerdos = CONFIG.mantenerTareas ? memoria.historial.slice(-20) : [];
    let mensajes = [...fijo, ...recuerdos, final];
    let entrada = await cuenta(mensajes);
    while (entrada > CONTEXTO && recuerdos.length) { recuerdos = recuerdos.slice(2); mensajes = [...fijo, ...recuerdos, final]; entrada = await cuenta(mensajes); }
    if (entrada > CONTEXTO * 2) throw new Error("La pregunta es demasiado larga.");

    const permiso = puedePedir(entrada + maxNuevos);
    if (!permiso.ok) throw new Error(permiso.motivo);

    const { TextStreamer } = await import(/* @vite-ignore */ TRANSFORMERS_URL);
    let salida = "";
    const streamer = new TextStreamer(generador.tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: (t) => { salida += t; if (!/<think>(?![\s\S]*<\/think>)/.test(salida)) opciones.onToken?.(t); } });
    const r = await generador(mensajes, { max_new_tokens: maxNuevos, do_sample: true, temperature: CONFIG.temperatura ?? 0.7, top_p: 0.9, repetition_penalty: 1.1, streamer });
    const ultimo = r?.[0]?.generated_text;
    const respuesta = limpiar(Array.isArray(ultimo) ? String(ultimo.at(-1)?.content ?? salida) : salida);
    const total = entrada + (await contarTokens(respuesta));
    const gasto = registrar(total);
    if (CONFIG.mantenerTareas) { memoria.historial.push({ role: "user", content: pregunta }, { role: "assistant", content: respuesta }); memoria.historial = memoria.historial.slice(-40); guardarMemoria(); }
    opciones.onUso?.(gasto);
    return respuesta;
  } finally { ocupado = false; }
}
function responderFijo(texto, pregunta, opciones) {
  opciones.onToken?.(texto);
  if (CONFIG.mantenerTareas) { memoria.historial.push({ role: "user", content: pregunta }, { role: "assistant", content: texto }); guardarMemoria(); }
  return texto;
}

export const modelo = {
  nombre: CONFIG.nombre, icono: CONFIG.icono, base: CONFIG.base, limites: LIMITES,
  cargar, preguntar, uso, reiniciarUso, tareas,
  historial: () => memoria.historial.slice(),
  olvidar() { memoria = { historial: [], tareas: memoria.tareas }; guardarMemoria(); },
};
export default modelo;
if (typeof window !== "undefined") window.depofModelo = modelo;

// ---------- Chat flotante (si lo activaste al importar) ----------
function montarChat() {
  const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  if (document.getElementById("depof-modelo-chat")) return;
  const host = document.createElement("div"); host.id = "depof-modelo-chat"; document.body.appendChild(host);
  const root = host.attachShadow({ mode: "open" });
  const icono = (cls) => /^(data:|https?:)/.test(CONFIG.icono || "") ? `<img class="${cls}" src="${esc(CONFIG.icono)}" alt="">` : `<span class="${cls}">${esc(CONFIG.icono || "🤖")}</span>`;
  root.innerHTML = `<style>
  :host{all:initial;font-family:system-ui,-apple-system,Segoe UI,sans-serif}
  .b{position:fixed;right:20px;bottom:20px;width:58px;height:58px;border-radius:50%;border:0;background:#111827;color:#fff;box-shadow:0 8px 24px #0005;cursor:pointer;display:grid;place-items:center;z-index:2147483000;transition:transform .2s}
  .b:hover{transform:scale(1.07)} .b .i{width:34px;height:34px;font-size:28px;line-height:34px;text-align:center;border-radius:50%;object-fit:cover}
  .p{position:fixed;right:20px;bottom:90px;width:min(370px,calc(100vw - 32px));height:min(540px,calc(100vh - 120px));background:#fff;color:#111;border-radius:16px;box-shadow:0 16px 48px #0006;display:none;flex-direction:column;overflow:hidden;z-index:2147483000;animation:e .25s ease-out}
  .p.o{display:flex} @keyframes e{from{opacity:0;transform:translateY(12px) scale(.97)}}
  .h{display:flex;align-items:center;gap:10px;padding:12px 14px;background:#111827;color:#fff} .h .i{width:32px;height:32px;font-size:24px;line-height:32px;text-align:center;border-radius:50%;object-fit:cover}
  .h b{font-size:15px} .h small{display:block;opacity:.7;font-size:11px} .h .x{margin-left:auto;background:none;border:0;color:#fff;font-size:20px;cursor:pointer}
  .m{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:8px;background:#f6f7f9}
  .u,.a{max-width:85%;padding:8px 12px;border-radius:14px;font-size:14px;line-height:1.4;white-space:pre-wrap;word-wrap:break-word}
  .u{align-self:flex-end;background:#111827;color:#fff;border-bottom-right-radius:4px} .a{align-self:flex-start;background:#fff;border:1px solid #e5e7eb;border-bottom-left-radius:4px}
  .err{color:#b91c1c} .bar{height:4px;background:#e5e7eb;border-radius:4px;overflow:hidden;margin-top:6px} .bar i{display:block;height:100%;background:#22c55e;width:0;transition:width .3s}
  .f{display:flex;gap:6px;padding:10px;border-top:1px solid #e5e7eb;background:#fff} .f input{flex:1;border:1px solid #d1d5db;border-radius:10px;padding:9px 11px;font-size:14px;outline:none}
  .f button{border:0;border-radius:10px;background:#111827;color:#fff;padding:0 14px;font-size:14px;cursor:pointer} .f button:disabled,.f input:disabled{opacity:.55}
  .s{font-size:11px;color:#6b7280;padding:0 12px 8px;background:#fff}
  </style>
  <button class="b" aria-label="Abrir ${esc(CONFIG.nombre)}">${icono("i")}</button>
  <div class="p" role="dialog" aria-label="${esc(CONFIG.nombre)}"><div class="h">${icono("i")}<div><b></b><small>Modelo de texto · corre en tu navegador</small></div><button class="x" aria-label="Cerrar">×</button></div>
  <div class="m"></div><form class="f"><input placeholder="Escribe un mensaje…" maxlength="2000" aria-label="Mensaje"><button>Enviar</button></form><div class="s"></div></div>`;
  const $ = (s) => root.querySelector(s);
  $(".h b").textContent = CONFIG.nombre;
  const panel = $(".p"), lista = $(".m"), input = $(".f input"), boton = $(".f button"), estado = $(".s");
  const pintarUso = () => { const u = uso(); estado.textContent = `Tokens ${u.tokens.toLocaleString("es")} / ${u.maxTokens.toLocaleString("es")} · Peticiones ${u.peticiones.toLocaleString("es")} / ${u.maxPeticiones.toLocaleString("es")}`; };
  const burbuja = (cls, texto) => { const d = document.createElement("div"); d.className = cls; d.textContent = texto; lista.appendChild(d); lista.scrollTop = lista.scrollHeight; return d; };
  if (CONFIG.mantenerTareas) for (const m of memoria.historial.slice(-12)) burbuja(m.role === "user" ? "u" : "a", m.content);
  if (!lista.children.length) burbuja("a", CONFIG.saludo || `¡Hola! Soy ${CONFIG.nombre}. ¿En qué te ayudo?`);
  pintarUso();
  $(".b").onclick = () => { panel.classList.toggle("o"); if (panel.classList.contains("o")) input.focus(); };
  $(".x").onclick = () => panel.classList.remove("o");
  $(".f").onsubmit = async (e) => {
    e.preventDefault(); const texto = input.value.trim(); if (!texto) return;
    input.value = ""; input.disabled = boton.disabled = true; burbuja("u", texto);
    const r = burbuja("a", "Pensando…"); let primero = true; let barra = null;
    try {
      await preguntar(texto, {
        onProgreso: (p) => { if (!barra) { r.textContent = "Descargando el modelo (solo la primera vez)…"; barra = document.createElement("div"); barra.className = "bar"; barra.innerHTML = "<i></i>"; r.appendChild(barra); } barra.firstChild.style.width = p.porcentaje + "%"; },
        onToken: (t) => { if (primero) { r.textContent = ""; primero = false; } r.textContent += t; lista.scrollTop = lista.scrollHeight; },
      }).then((final) => { r.textContent = final || r.textContent; });
    } catch (err) { r.classList.add("err"); r.textContent = err?.message || String(err); }
    finally { input.disabled = boton.disabled = false; input.focus(); pintarUso(); }
  };
}
if (CONFIG.chat && typeof document !== "undefined") {
  if (document.body) montarChat(); else document.addEventListener("DOMContentLoaded", montarChat);
}
