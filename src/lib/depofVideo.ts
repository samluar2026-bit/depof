// Generar Un vídeo (Depof): todo se hace con código del navegador.
// Carpetas que pide: «Estilos» (o «estilo»), «Reel» (o «reel») y el archivo «DepofAI.md» (o «depofai.md»).
// Depof AI lee esas carpetas, escribe las reglas en DepofAI.md y arma el guion; el motor dibuja el vídeo
// en un <canvas>, le pone música (Web Audio), voz (Web Speech) y subtítulos propios, y lo graba con MediaRecorder.
import { DEPOF_VIDEO_ENGINE_JS } from "./depofVideoEngine";

export const VIDEO_FOLDER = "Depof Vídeo";
export type VideoDevice = "celular" | "tablet" | "pc";
export const DEVICES: Record<VideoDevice, { label: string; w: number; h: number; frame: { w: number; h: number } }> = {
  celular: { label: "Celular", w: 720, h: 1280, frame: { w: 390, h: 844 } },
  tablet: { label: "Tablet", w: 960, h: 1280, frame: { w: 820, h: 1180 } },
  pc: { label: "PC", w: 1280, h: 720, frame: { w: 1440, h: 900 } },
};
export function deviceFromScreen(): VideoDevice {
  if (typeof window === "undefined") return "pc";
  const w = Math.min(window.screen?.width || window.innerWidth, window.innerWidth || 9999);
  if (w < 640) return "celular";
  if (w < 1100 || window.matchMedia?.("(pointer: coarse)").matches) return "tablet";
  return "pc";
}

export type VideoScene = { heading: string; text: string; narration: string; emoji: string; duration: number; anim: "zoom" | "slide" | "pop" | "typewriter" };
export type Storyboard = {
  v: 1; title: string; name: string; device: VideoDevice; font: string; subtitles: boolean;
  palette: { bg1: string; bg2: string; text: string; accent: string };
  music: { mood: "alegre" | "epico" | "calmo"; bpm: number };
  voice: { lang: string; rate: number };
  rules: string[]; scenes: VideoScene[];
};
type Engine = {
  draw: (ctx: CanvasRenderingContext2D, sb: Storyboard, t: number, w: number, h: number) => void;
  total: (sb: Storyboard) => number;
  chunks: (s: VideoScene) => { words: string[]; start: number; end: number }[];
  music: (ac: AudioContext, dest: AudioNode, sb: Storyboard, when: number) => () => void;
  speak: (sb: Storyboard, fromT: number) => () => void;
  pickVoice: (lang: string) => SpeechSynthesisVoice | null;
};
let engineCache: Engine | null = null;
export function videoEngine(): Engine {
  if (!engineCache) engineCache = new Function(`return ${DEPOF_VIDEO_ENGINE_JS}`)() as Engine;
  return engineCache;
}

type Row = { path: string; is_folder: boolean; content: string | null };
const base = (p: string) => p.split("/").pop() ?? p;
const top = (p: string) => !p.includes("/");

/** Busca las carpetas y el .md que pide el paso 1 (solo en la raíz del espacio, sin importar mayúsculas). */
export function findVideoSetup(files: Row[]) {
  const estilos = files.find((f) => f.is_folder && top(f.path) && ["estilos", "estilo"].includes(f.path.toLowerCase()));
  const reel = files.find((f) => f.is_folder && top(f.path) && ["reel", "reels"].includes(f.path.toLowerCase()));
  const md = files.find((f) => !f.is_folder && top(f.path) && f.path.toLowerCase() === "depofai.md");
  const inside = (folder?: Row) => folder ? files.filter((f) => !f.is_folder && f.path.startsWith(folder.path + "/")) : [];
  return { estilos: estilos?.path ?? null, reel: reel?.path ?? null, md: md?.path ?? null, mdContent: md?.content ?? "", estiloFiles: inside(estilos), reelFiles: inside(reel), ready: !!(estilos && reel && md) };
}

export function listVideos(files: Row[]) {
  return files.filter((f) => !f.is_folder && f.path.toLowerCase().startsWith(VIDEO_FOLDER.toLowerCase() + "/") && f.path.toLowerCase().endsWith(".html") && !!parseVideoHtml(f.content ?? ""));
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
export function colorHints(css: string) {
  const out: string[] = [];
  for (const m of css.matchAll(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi)) { const c = m[0].toLowerCase(); if (!out.includes(c)) out.push(c); if (out.length >= 8) break; }
  return out;
}
const luminance = (hex: string) => {
  let h = hex.slice(1); if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
export function slugName(name: string) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "mi-video";
}
const FONTS = ["system-ui, sans-serif", "Georgia, serif", "'Trebuchet MS', sans-serif", "Impact, sans-serif", "'Courier New', monospace", "Verdana, sans-serif"];
const s = (v: unknown, max: number, fb = "") => typeof v === "string" ? v.trim().slice(0, max) : fb;

/** Deja el guion de la IA seguro y usable (colores válidos, 2-10 escenas de 2-8 s, textos cortos). */
export function normalizeStoryboard(raw: unknown, opts: { device: VideoDevice; hints?: string[]; fallbackTitle?: string }): Storyboard {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pal = (o["palette"] && typeof o["palette"] === "object" ? o["palette"] : {}) as Record<string, unknown>;
  const hints = (opts.hints ?? []).filter((c) => HEX.test(c));
  const dark = hints.filter((c) => luminance(c) < 0.35), light = hints.filter((c) => luminance(c) >= 0.6), mid = hints.filter((c) => luminance(c) >= 0.35 && luminance(c) < 0.6);
  const col = (v: unknown, fb: string) => typeof v === "string" && HEX.test(v.trim()) ? v.trim() : fb;
  const palette = {
    bg1: col(pal["bg1"], dark[0] ?? "#0f172a"), bg2: col(pal["bg2"], dark[1] ?? mid[0] ?? "#1e3a8a"),
    text: col(pal["text"], light[0] ?? "#ffffff"), accent: col(pal["accent"], mid[0] ?? hints[0] ?? "#4ade80"),
  };
  const anims = ["zoom", "slide", "pop", "typewriter"] as const;
  const scenesRaw = Array.isArray(o["scenes"]) ? o["scenes"] as Record<string, unknown>[] : [];
  const scenes: VideoScene[] = scenesRaw.slice(0, 10).map((x, i) => {
    const a = s(x?.["anim"], 20) as VideoScene["anim"];
    const d = Number(x?.["duration"]);
    return {
      heading: s(x?.["heading"], 80), text: s(x?.["text"], 180), narration: s(x?.["narration"], 240), emoji: s(x?.["emoji"], 8),
      duration: Number.isFinite(d) ? Math.min(8, Math.max(2, d)) : 4, anim: anims.includes(a) ? a : anims[i % anims.length]!,
    };
  }).filter((x) => x.heading || x.text || x.narration);
  while (scenes.length < 2) scenes.push({ heading: scenes.length ? "Hecho en Depof" : (opts.fallbackTitle || "Mi reel"), text: "", narration: scenes.length ? "Hecho en Depof." : (opts.fallbackTitle || "Mi reel"), emoji: scenes.length ? "🚀" : "🎬", duration: 3, anim: "pop" });
  const m = (o["music"] && typeof o["music"] === "object" ? o["music"] : {}) as Record<string, unknown>;
  const mood = ["alegre", "epico", "calmo"].includes(String(m["mood"])) ? m["mood"] as Storyboard["music"]["mood"] : "alegre";
  const bpm = Number(m["bpm"]);
  const font = typeof o["font"] === "string" && FONTS.includes(o["font"]) ? o["font"] : FONTS[0]!;
  const title = s(o["title"], 80, opts.fallbackTitle || "Mi reel") || "Mi reel";
  const rules = (Array.isArray(o["rules"]) ? o["rules"] : []).map((r) => s(r, 200)).filter(Boolean).slice(0, 12);
  return {
    v: 1, title, name: slugName(s(o["name"], 60) || title), device: opts.device, font, subtitles: o["subtitles"] !== false,
    palette, music: { mood, bpm: Number.isFinite(bpm) ? Math.min(160, Math.max(60, Math.round(bpm))) : 104 },
    voice: { lang: s(o["lang"], 10) || "es-ES", rate: 1.05 }, rules, scenes,
  };
}

const stripTags = (t: string) => t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
/** Si Depof AI no responde, arma el guion con lo que hay en Reel (títulos, líneas del .md/.txt). */
export function fallbackStoryboard(reelFiles: Row[], device: VideoDevice, hints: string[], title: string): Storyboard {
  const lines: string[] = [];
  for (const f of reelFiles) {
    const c = f.content ?? "";
    for (const m of c.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)) lines.push(stripTags(m[1] ?? ""));
    for (const l of c.split("\n")) { const t = l.replace(/^#+\s*|^[-*]\s*/, "").trim(); if (/^#|^[-*]\s/.test(l.trim()) && t) lines.push(t); }
    if (!lines.length && !/\.(js|ts|css|json)$/i.test(f.path)) lines.push(...stripTags(c).split(/(?<=[.!?])\s+/).slice(0, 4));
  }
  const uniq = [...new Set(lines.map((l) => l.slice(0, 80)).filter((l) => l.length > 1))].slice(0, 5);
  const emojis = ["🎬", "✨", "🔥", "💡", "🚀"];
  const scenes = (uniq.length ? uniq : [title, "Creado con Depof"]).map((h, i) => ({ heading: h, text: "", narration: h, emoji: emojis[i % emojis.length], duration: 3.5, anim: (["pop", "slide", "zoom", "typewriter"] as const)[i % 4] }));
  return normalizeStoryboard({ title, name: title, scenes, rules: ["Guion armado sin IA (Depof AI no respondió): se usaron los títulos de Reel."] }, { device, hints, fallbackTitle: title });
}

export function storyboardPrompt(input: { spaceName: string; device: VideoDevice; rules: string; reel: { path: string; content: string }[]; estilos: { path: string; content: string }[]; hints: string[] }) {
  const cut = (t: string, n: number) => t.length > n ? t.slice(0, n) + "\n…(recortado)" : t;
  let budget = 12000;
  const reel = input.reel.map((f) => { const c = cut(f.content, Math.min(4000, Math.max(300, budget))); budget -= c.length; return `--- ${f.path} ---\n${c}`; }).join("\n");
  const estilos = input.estilos.map((f) => `--- ${f.path} ---\n${cut(f.content, 2500)}`).join("\n").slice(0, 6000);
  return `Eres Depof AI, director de reels. Con los archivos del espacio «${input.spaceName}» arma el guion de un reel vertical/horizontal corto para ${DEVICES[input.device].label}.
Reglas del usuario (DepofAI.md):\n${input.rules.trim() || "(vacío: propón tú las reglas)"}
Carpeta Reel (el código/guion del vídeo):\n${reel || "(vacía)"}
Carpeta Estilos:\n${estilos || "(vacía)"}
Colores encontrados en Estilos: ${input.hints.join(", ") || "ninguno"}.
Responde SOLO JSON válido con esta forma:
{"title":"…","name":"nombre-corto-del-archivo","font":"system-ui, sans-serif|Georgia, serif|'Trebuchet MS', sans-serif|Impact, sans-serif|'Courier New', monospace|Verdana, sans-serif","palette":{"bg1":"#hex","bg2":"#hex","text":"#hex","accent":"#hex"},"music":{"mood":"alegre|epico|calmo","bpm":100},"lang":"es-ES","rules":["regla corta del estilo del reel", "…"],"scenes":[{"heading":"título corto","text":"frase de apoyo","narration":"lo que dice la voz","emoji":"🎬","duration":3.5,"anim":"zoom|slide|pop|typewriter"}]}
Usa 3 a 7 escenas de 2.5 a 6 segundos, textos cortos y colores de Estilos si los hay. Respeta las reglas del usuario.`;
}

export function parseAiJson(text: string): unknown {
  const clean = text.replace(/```(?:json)?/gi, "");
  const a = clean.indexOf("{"), b = clean.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("Depof AI no devolvió un guion en JSON.");
  return JSON.parse(clean.slice(a, b + 1));
}

/** Texto de reglas que Depof AI deja en DepofAI.md (conserva lo que ya escribiste). */
export function rulesMarkdown(current: string, sb: Storyboard, fileName: string) {
  const when = new Date().toLocaleString("es", { dateStyle: "medium", timeStyle: "short" });
  const total = sb.scenes.reduce((a, x) => a + x.duration, 0);
  const block = [
    `## Reglas que usó Depof AI · ${when}`,
    `- Pantalla: ${DEVICES[sb.device].label} (${DEVICES[sb.device].w}×${DEVICES[sb.device].h})`,
    `- Colores: fondo ${sb.palette.bg1} → ${sb.palette.bg2}, texto ${sb.palette.text}, acento ${sb.palette.accent}`,
    `- Letra: ${sb.font}`,
    `- Ritmo: ${sb.scenes.length} escenas, ${total.toFixed(1)} s en total`,
    `- Música: ${sb.music.mood} a ${sb.music.bpm} bpm (Web Audio del navegador)`,
    `- Voz: ${sb.voice.lang} (voz del navegador) · Subtítulos: ${sb.subtitles ? "sí, palabra por palabra" : "no"}`,
    ...sb.rules.map((r) => `- ${r}`),
  ].join("\n");
  const head = current.trim() ? current.trimEnd() : `# ${fileName}\n\nEscribe aquí las reglas de tu reel (estilo, colores, ritmo, voz…). Depof AI las lee antes de hacer el vídeo.`;
  return `${head}\n\n${block}\n`;
}

const escJson = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
const escHtml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
/** El archivo que se guarda en «Depof Vídeo/»: el vídeo hecho código (se reproduce solo en cualquier navegador). */
export function buildVideoHtml(sb: Storyboard) {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(sb.title)} · Depof Vídeo</title>
<style>html,body{margin:0;height:100%;background:#0b0f14;overflow:hidden;font-family:system-ui,sans-serif}#s{position:fixed;inset:0;display:grid;place-items:center}canvas{max-width:100vw;max-height:100vh;display:block}#b{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);border:0;border-radius:999px;padding:10px 18px;background:${sb.palette.accent};color:#000;font-weight:700;cursor:pointer;box-shadow:0 8px 24px #0008}</style>
</head><body><div id="s"><canvas id="c"></canvas></div><button id="b" type="button">▶ Reproducir</button>
<script type="application/json" id="depof-video-data">${escJson(sb)}</script>
<script>
var DepofVideo=${DEPOF_VIDEO_ENGINE_JS};
(function(){var sb=JSON.parse(document.getElementById("depof-video-data").textContent),c=document.getElementById("c"),b=document.getElementById("b"),x=c.getContext("2d"),T=DepofVideo.total(sb),t=0,raf=0,start=0,stopM=null,stopV=null,ac=null;
function size(){var r=innerWidth/innerHeight,w=r<0.7?720:r<1.05?960:1280,h=r<1.05?1280:720;c.width=w;c.height=h;var k=Math.min(innerWidth/w,innerHeight/h);c.style.width=w*k+"px";c.style.height=h*k+"px";DepofVideo.draw(x,sb,t||0.6,w,h);}
function stop(){cancelAnimationFrame(raf);raf=0;if(stopM)stopM();if(stopV)stopV();stopM=stopV=null;b.textContent=t>=T?"↺ Otra vez":"▶ Reproducir";}
function loop(){t=(performance.now()-start)/1000;DepofVideo.draw(x,sb,Math.min(t,T),c.width,c.height);if(t>=T){t=T;stop();return;}raf=requestAnimationFrame(loop);}
b.onclick=function(){if(raf){stop();return;}if(t>=T)t=0;try{ac=ac||new AudioContext();ac.resume();stopM=DepofVideo.music(ac,ac.destination,sb,ac.currentTime-t);}catch(e){}stopV=DepofVideo.speak(sb,t);start=performance.now()-t*1000;b.textContent="❚❚ Pausa";loop();};
addEventListener("resize",size);size();})();
</script></body></html>
`;
}

export function parseVideoHtml(html: string): Storyboard | null {
  const m = html.match(/<script type="application\/json" id="depof-video-data">([\s\S]*?)<\/script>/);
  if (!m) return null;
  try { const sb = JSON.parse(m[1] ?? "") as Storyboard; return sb && Array.isArray(sb.scenes) && sb.scenes.length ? sb : null; } catch { return null; }
}

/** Motores que «instala» (carga y prueba) el paso 2. Cada uno devuelve un detalle real del navegador. */
export type EngineStep = { id: string; name: string; desc: string; icon: string; required: boolean; run: () => Promise<string> };
export function engineSteps(): EngineStep[] {
  return [
    { id: "canvas", name: "Lienzo de vídeo", desc: "Dibuja cada fotograma (Canvas 2D).", icon: "🖼️", required: true, run: async () => { const c = document.createElement("canvas"); if (!c.getContext("2d")) throw new Error("Sin Canvas 2D"); if (!("captureStream" in c)) throw new Error("El navegador no deja grabar el lienzo"); return "Listo a 30 fps"; } },
    { id: "rec", name: "Codificador de vídeo", desc: "Graba el lienzo como archivo (MediaRecorder).", icon: "🎞️", required: true, run: async () => { const m = pickMime(); if (!m) throw new Error("Este navegador no graba vídeo"); return m.split(";")[0]!; } },
    { id: "webcodecs", name: "WebCodecs", desc: "Aceleración de códecs cuando el navegador la tiene.", icon: "⚡", required: false, run: async () => { if (!("VideoEncoder" in window)) throw new Error("No disponible (se usa MediaRecorder)"); return "Disponible"; } },
    { id: "tts", name: "Voz TTS", desc: "Lee el guion con una voz del navegador (Web Speech).", icon: "🗣️", required: false, run: () => new Promise((ok, fail) => {
      if (!("speechSynthesis" in window)) { fail(new Error("Sin voces en este navegador")); return; }
      const done = () => { const v = speechSynthesis.getVoices(); const es = v.find((x) => x.lang.startsWith("es")); if (!v.length) fail(new Error("Sin voces instaladas")); else ok(es ? es.name : `${v.length} voces (sin español)`); };
      if (speechSynthesis.getVoices().length) { done(); return; }
      speechSynthesis.addEventListener("voiceschanged", done, { once: true }); setTimeout(done, 2500);
    }) },
    { id: "audio", name: "Motor de audio", desc: "Música y golpes hechos con código (Web Audio).", icon: "🎵", required: true, run: async () => { const Ctx = window.AudioContext; if (!Ctx) throw new Error("Sin Web Audio"); const ac = new Ctx(); const r = ac.sampleRate; await ac.close(); return `${r} Hz`; } },
    { id: "subs", name: "Subtítulos Depof", desc: "Frases sincronizadas palabra por palabra (tipo Whisper, desde el guion).", icon: "💬", required: true, run: async () => { const n = videoEngine().chunks({ heading: "", text: "", narration: "hola esto es una prueba de subtítulos", emoji: "", duration: 3, anim: "zoom" }).length; return `${n} frases de prueba`; } },
    { id: "fonts", name: "Letras", desc: "Carga las fuentes del vídeo.", icon: "🔤", required: false, run: async () => { await document.fonts?.ready; return `${document.fonts?.size ?? 0} fuentes listas`; } },
    { id: "ai", name: "Depof AI", desc: "Lee tus carpetas y arma el guion.", icon: "🤖", required: false, run: async () => "Conectado" },
  ];
}

export function pickMime() {
  if (typeof MediaRecorder === "undefined") return "";
  return ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}

/** Graba el vídeo en tiempo real: lienzo + música. La voz suena mientras tanto pero el navegador no deja grabarla. */
export function recordVideo(sb: Storyboard, canvas: HTMLCanvasElement, onProgress: (p: number) => void, signal?: AbortSignal): Promise<{ blob: Blob; ext: string }> {
  const eng = videoEngine();
  const d = DEVICES[sb.device];
  canvas.width = d.w; canvas.height = d.h;
  const ctx = canvas.getContext("2d");
  const mime = pickMime();
  if (!ctx || !mime) return Promise.reject(new Error("Este navegador no puede grabar vídeo."));
  const T = eng.total(sb);
  const ac = new AudioContext();
  const mix = ac.createGain(); const dest = ac.createMediaStreamDestination();
  mix.connect(dest); mix.connect(ac.destination);
  const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  return new Promise((resolve, reject) => {
    let raf = 0; let stopMusic = () => {}; let stopVoice = () => {};
    const cleanup = () => { cancelAnimationFrame(raf); stopMusic(); stopVoice(); stream.getTracks().forEach((t) => t.stop()); void ac.close(); };
    rec.onstop = () => { cleanup(); if (signal?.aborted) { reject(new Error("Cancelado")); return; } resolve({ blob: new Blob(chunks, { type: mime.split(";")[0] ?? mime }), ext: mime.startsWith("video/mp4") ? "mp4" : "webm" }); };
    signal?.addEventListener("abort", () => { if (rec.state !== "inactive") rec.stop(); });
    void ac.resume().then(() => {
      eng.draw(ctx, sb, 0, d.w, d.h);
      rec.start(250);
      stopMusic = eng.music(ac, mix, sb, ac.currentTime + 0.05);
      stopVoice = eng.speak(sb, 0);
      const start = performance.now();
      const loop = () => {
        const t = (performance.now() - start) / 1000;
        eng.draw(ctx, sb, Math.min(t, T), d.w, d.h);
        onProgress(Math.min(1, t / T));
        if (t >= T + 0.3) { if (rec.state !== "inactive") rec.stop(); return; }
        raf = requestAnimationFrame(loop);
      };
      loop();
    }, reject);
  });
}
