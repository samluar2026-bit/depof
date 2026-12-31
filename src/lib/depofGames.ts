// Depof · Plantillas de juegos: 8 juegos completos × 6 estilos = 48 plantillas.
// Cada juego genera index.html + style.css + script.js: menú de inicio, puntos, récord guardado,
// pausa, sonido, controles de teclado y táctiles (celular/tablet), animaciones y fin de partida.
import type { DepofTemplate, TemplateFiles, TemplateKind } from "@/lib/depofTemplates";

export type GameId = "snake" | "breakout" | "shooter" | "flappy" | "g2048" | "memoria" | "runner" | "tetris";
type GameInfo = { id: GameId; name: string; emoji: string; brand: string; tagline: string; hero: string; howto: string; keys: string; canvas?: [number, number]; pad?: string };

export const GAMES: GameInfo[] = [
  { id: "snake", name: "Serpiente Neón", emoji: "🐍", brand: "Neon Snake", tagline: "Come, crece y no te muerdas", hero: "El clásico de la serpiente con luces neón, comida dorada y velocidad que sube por nivel.", howto: "Come los puntos para crecer. La comida dorada vale 5. No choques con las paredes ni contigo.", keys: "Flechas / WASD · desliza el dedo", canvas: [420, 420], pad: "dirs" },
  { id: "breakout", name: "Rompe Bloques", emoji: "🧱", brand: "Brick Blast", tagline: "Rompe todos los bloques", hero: "Arcade de ladrillos con niveles, vidas y rebotes con efecto según dónde golpees.", howto: "Mueve la barra y no dejes caer la bola. Rompe todos los bloques para subir de nivel.", keys: "Ratón / dedo · flechas · espacio para lanzar", canvas: [420, 600] },
  { id: "shooter", name: "Galaxia Invasora", emoji: "🚀", brand: "Star Defender", tagline: "Defiende la galaxia", hero: "Shooter espacial con oleadas de enemigos, explosiones y estrellas en movimiento.", howto: "Tu nave dispara sola. Esquiva y destruye las naves enemigas. Tienes 3 vidas.", keys: "Arrastra el dedo / ratón · flechas", canvas: [420, 640] },
  { id: "flappy", name: "Vuelo Pixel", emoji: "🐤", brand: "Sky Flap", tagline: "Vuela entre los tubos", hero: "Toca para aletear y pasa entre los tubos. Fácil de aprender, difícil de dominar.", howto: "Toca la pantalla o pulsa espacio para volar. Cada tubo que pasas suma 1 punto.", keys: "Toca · espacio · clic", canvas: [400, 600] },
  { id: "g2048", name: "2048", emoji: "🔢", brand: "2048 Pro", tagline: "Une los números hasta 2048", hero: "El puzzle de números con animaciones suaves, deshacer y récord guardado.", howto: "Desliza para mover las fichas. Dos fichas iguales se unen. ¡Llega a 2048!", keys: "Flechas / WASD · desliza el dedo" },
  { id: "memoria", name: "Memoria Emoji", emoji: "🧠", brand: "Memory Match", tagline: "Encuentra todas las parejas", hero: "Juego de memoria con cartas que giran en 3D, niveles y tiempo límite.", howto: "Voltea dos cartas por turno y encuentra las parejas antes de que se acabe el tiempo.", keys: "Toca o haz clic en las cartas" },
  { id: "runner", name: "Carrera Infinita", emoji: "🏃", brand: "Dash Runner", tagline: "Corre y salta sin parar", hero: "Runner infinito con paisaje en movimiento y velocidad que no deja de subir.", howto: "Salta los obstáculos. Mantén pulsado para saltar más alto. ¡Llega lo más lejos posible!", keys: "Toca · espacio · flecha arriba", canvas: [640, 300] },
  { id: "tetris", name: "Bloques Caídos", emoji: "🟪", brand: "Block Drop", tagline: "Completa líneas y sube de nivel", hero: "Puzzle de bloques que caen con pieza siguiente, caída rápida y niveles.", howto: "Gira y coloca las piezas para completar líneas. Cada 10 líneas subes de nivel.", keys: "Flechas · ↑ girar · espacio caída rápida", canvas: [300, 600], pad: "tetris" },
];

export const GAME_KINDS: TemplateKind[] = GAMES.map((g) => ({
  id: `juego-${g.id}`, name: g.name, group: "Juegos", emoji: g.emoji, brand: g.brand, tagline: g.tagline, hero: g.hero, cta: "Jugar", feature: "game", game: g.id, items: [],
}));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const CORE = String.raw`
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const C = { bg: css("--bg"), surface: css("--surface"), text: css("--text"), muted: css("--muted"), primary: css("--primary"), accent: css("--accent") };
const rand = (n) => Math.floor(Math.random() * n);
const ui = { score: $("[data-score]"), best: $("[data-best]"), level: $("[data-level]"), overlay: $("[data-overlay]"), title: $("[data-ov-title]"), text: $("[data-ov-text]"), final: $("[data-final]"), play: $("[data-play]"), stage: $("[data-stage]") };
const KEY = "depof-game-" + GAME_ID;
let best = +localStorage.getItem(KEY) || 0; ui.best.textContent = best;
let muted = localStorage.getItem("depof-game-muted") === "1";
let actx;
const beep = (f = 440, d = 0.08, type = "square", v = 0.04) => { if (muted) return; try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + d); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + d); } catch {} };
const vibrate = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };
const setScore = (n) => { ui.score.textContent = n; const b = ui.score.parentElement; b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); };
const setLevel = (n) => { if (ui.level) ui.level.textContent = n; };
let state = "menu";
const showOverlay = (title, text, btn, final) => { ui.title.textContent = title; ui.text.textContent = text; ui.play.textContent = btn; ui.final.hidden = !final; ui.final.innerHTML = final || ""; ui.overlay.classList.add("show"); };
const hideOverlay = () => ui.overlay.classList.remove("show");
const confetti = () => { for (let i = 0; i < 70; i++) { const c = document.createElement("i"); c.className = "confetti"; c.style.left = Math.random() * 100 + "%"; c.style.background = [C.primary, C.accent, "#facc15", "#f472b6"][i % 4]; c.style.animationDelay = Math.random() * 0.6 + "s"; c.style.setProperty("--dx", Math.random() * 220 - 110 + "px"); document.body.appendChild(c); setTimeout(() => c.remove(), 3000); } };
const gameOver = (score, title) => {
  if (state === "over") return; state = "over";
  const rec = score > best; if (rec) { best = score; localStorage.setItem(KEY, best); ui.best.textContent = best; }
  beep(150, 0.45, "sawtooth", 0.05); vibrate(140); ui.stage.classList.add("shake"); setTimeout(() => ui.stage.classList.remove("shake"), 450);
  setTimeout(() => showOverlay(rec ? "¡Nuevo récord! 🏆" : (title || "Fin del juego"), rec ? "Superaste tu mejor marca." : "Inténtalo otra vez, ¡tú puedes!", "↻ Reintentar", '<div><span>Puntos</span><b>' + score + '</b></div><div><span>Récord</span><b>' + best + '</b></div>'), 350);
  if (rec && score > 0) confetti();
};
let onResume = null;
const pause = () => { if (state === "play") { state = "pause"; showOverlay("Pausa", "Tómate un respiro.", "▶ Continuar"); } else if (state === "pause") { state = "play"; hideOverlay(); } };
$("[data-pause]").addEventListener("click", pause);
const sb = $("[data-sound]"); const syncSound = () => (sb.textContent = muted ? "🔇" : "🔊"); syncSound();
sb.addEventListener("click", () => { muted = !muted; localStorage.setItem("depof-game-muted", muted ? "1" : "0"); syncSound(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && state === "play") pause(); });
ui.play.addEventListener("click", () => { if (state === "pause") { if (onResume) { const next = onResume; onResume = null; hideOverlay(); state = "play"; next(); return; } pause(); return; } hideOverlay(); state = "play"; start(); beep(660, 0.1, "triangle"); });
addEventListener("keydown", (e) => { if (e.key === "p" || e.key === "P" || e.key === "Escape") pause(); else if (e.key === "Enter" && (state === "menu" || state === "over")) ui.play.click(); });
// Lienzo nítido en cualquier pantalla: mundo fijo W×H que se escala para caber en el escenario.
const setupCanvas = (cv, W, H) => {
  const ctx = cv.getContext("2d");
  const fit = () => { const r = ui.stage.getBoundingClientRect(); const s = Math.min((r.width - 16) / W, (r.height - 16) / H); const dpr = Math.min(window.devicePixelRatio || 1, 2); cv.style.width = W * s + "px"; cv.style.height = H * s + "px"; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  fit(); addEventListener("resize", fit); new ResizeObserver(fit).observe(ui.stage);
  return ctx;
};
const toWorld = (cv, W, H, e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
const onSwipe = (el, cb) => { let sx = 0, sy = 0, on = false; el.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; on = true; }); el.addEventListener("pointerup", (e) => { if (!on) return; on = false; const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; Math.abs(dx) > Math.abs(dy) ? cb(dx > 0 ? "right" : "left") : cb(dy > 0 ? "down" : "up"); }); };
const parts = [];
const burst = (x, y, color, n = 14, sp = 3) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = Math.random() * sp + 1; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color, r: Math.random() * 3 + 1.5 }); } };
const drawParts = (ctx) => { for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= 0.025; if (p.life <= 0) { parts.splice(i, 1); continue; } ctx.globalAlpha = p.life; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; };
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); };
$$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
`;

const GAME_JS: Record<GameId, string> = {
  snake: String.raw`
const cv = $("[data-canvas]"), W = 420, H = 420, ctx = setupCanvas(cv, W, H), N = 21, S = W / N;
let snake = [], dir = { x: 1, y: 0 }, queue = [], food = { x: 5, y: 5, gold: false }, score = 0, level = 1, step = 140, acc = 0, last = 0, t = 0;
function placeFood() { do { food = { x: rand(N), y: rand(N), gold: Math.random() < 0.15 }; } while (snake.some((p) => p.x === food.x && p.y === food.y)); }
function start() { snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }]; dir = { x: 1, y: 0 }; queue = []; score = 0; level = 1; step = 140; acc = 0; placeFood(); setScore(0); setLevel(1); }
const turn = (x, y) => { const ref = queue.length ? queue[queue.length - 1] : dir; if ((x === -ref.x && y === -ref.y) || (x === ref.x && y === ref.y)) return; if (queue.length < 3) queue.push({ x, y }); };
const D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
addEventListener("keydown", (e) => { const k = { ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down", ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" }[e.key]; if (k && state === "play") { e.preventDefault(); turn(...D[k]); } });
onSwipe(ui.stage, (k) => state === "play" && turn(...D[k]));
$$("[data-dir]").forEach((b) => b.addEventListener("pointerdown", (e) => { e.preventDefault(); if (state === "play") turn(...D[b.dataset.dir]); }));
function tick() {
  if (queue.length) dir = queue.shift();
  const h = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
  if (h.x < 0 || h.y < 0 || h.x >= N || h.y >= N || snake.some((p) => p.x === h.x && p.y === h.y)) { burst(snake[0].x * S + S / 2, snake[0].y * S + S / 2, C.primary, 30, 4); gameOver(score); return; }
  snake.unshift(h);
  if (h.x === food.x && h.y === food.y) { score += food.gold ? 5 : 1; setScore(score); burst(h.x * S + S / 2, h.y * S + S / 2, food.gold ? "#facc15" : C.accent, 18); beep(food.gold ? 980 : 720, 0.07, "triangle"); vibrate(15); const nl = 1 + Math.floor(score / 8); if (nl !== level) { level = nl; setLevel(level); beep(1200, 0.15, "triangle"); } step = Math.max(55, 140 - (level - 1) * 10); placeFood(); }
  else snake.pop();
}
function draw() {
  ctx.fillStyle = C.surface; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.text + "0d"; for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if ((x + y) % 2 === 0) ctx.fillRect(x * S, y * S, S, S);
  const pulse = 1 + Math.sin(t / 150) * 0.12, fx = food.x * S + S / 2, fy = food.y * S + S / 2;
  ctx.shadowBlur = 18; ctx.shadowColor = food.gold ? "#facc15" : C.accent; ctx.fillStyle = food.gold ? "#facc15" : C.accent; ctx.beginPath(); ctx.arc(fx, fy, (S / 2.6) * pulse, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  snake.forEach((p, i) => { const k = 1 - i / (snake.length + 6); ctx.globalAlpha = 0.45 + k * 0.55; ctx.fillStyle = i === 0 ? C.primary : C.primary; ctx.shadowBlur = i === 0 ? 16 : 6; ctx.shadowColor = C.primary; rr(ctx, p.x * S + 1.5, p.y * S + 1.5, S - 3, S - 3, 6); ctx.fill(); });
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  if (snake[0]) { const h = snake[0], ex = h.x * S + S / 2 + dir.x * 4, ey = h.y * S + S / 2 + dir.y * 4; ctx.fillStyle = "#fff"; [[-dir.y, dir.x], [dir.y, -dir.x]].forEach(([ox, oy]) => { ctx.beginPath(); ctx.arc(ex + ox * 4, ey + oy * 4, 2.6, 0, 7); ctx.fill(); }); }
  drawParts(ctx);
}
function loop(now) { const dt = Math.min(100, now - (last || now)); last = now; t = now; if (state === "play") { acc += dt; while (acc >= step && state === "play") { acc -= step; tick(); } } draw(); requestAnimationFrame(loop); }
start(); requestAnimationFrame(loop);
`,
  breakout: String.raw`
const cv = $("[data-canvas]"), W = 420, H = 600, ctx = setupCanvas(cv, W, H);
const COLS = 8, BW = (W - 20) / COLS;
let pad, ball, bricks = [], score = 0, level = 1, lives = 3, stuck = true, keys = {};
function build() { bricks = []; const rows = Math.min(4 + level, 9); for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) bricks.push({ x: 10 + c * BW, y: 70 + r * 24, w: BW - 4, h: 18, hp: r < level - 1 ? 2 : 1, hue: (r * 38 + level * 25) % 360 }); }
function reset() { pad = { x: W / 2 - 45, w: 90, y: H - 40 }; ball = { x: W / 2, y: H - 52, vx: 0, vy: 0, r: 7 }; stuck = true; }
function start() { score = 0; level = 1; lives = 3; setScore(0); setLevel(1); build(); reset(); }
const launch = () => { if (state !== "play" || !stuck) return; stuck = false; const sp = 5 + level * 0.4; ball.vx = sp * 0.55 * (Math.random() < 0.5 ? -1 : 1); ball.vy = -sp; beep(520, 0.06, "triangle"); };
cv.addEventListener("pointermove", (e) => { if (state === "play") pad.x = Math.max(0, Math.min(W - pad.w, toWorld(cv, W, H, e).x - pad.w / 2)); });
cv.addEventListener("pointerdown", (e) => { if (state === "play") { pad.x = Math.max(0, Math.min(W - pad.w, toWorld(cv, W, H, e).x - pad.w / 2)); launch(); } });
addEventListener("keydown", (e) => { keys[e.key] = true; if (e.key === " ") { e.preventDefault(); launch(); } });
addEventListener("keyup", (e) => (keys[e.key] = false));
function update() {
  if (keys.ArrowLeft || keys.a) pad.x = Math.max(0, pad.x - 8); if (keys.ArrowRight || keys.d) pad.x = Math.min(W - pad.w, pad.x + 8);
  if (stuck) { ball.x = pad.x + pad.w / 2; ball.y = pad.y - ball.r - 2; return; }
  ball.x += ball.vx; ball.y += ball.vy;
  if (ball.x < ball.r || ball.x > W - ball.r) { ball.vx *= -1; ball.x = Math.max(ball.r, Math.min(W - ball.r, ball.x)); beep(300, 0.03); }
  if (ball.y < 50 + ball.r) { ball.vy = Math.abs(ball.vy); beep(300, 0.03); }
  if (ball.vy > 0 && ball.y + ball.r >= pad.y && ball.y < pad.y + 14 && ball.x > pad.x - 4 && ball.x < pad.x + pad.w + 4) { const hit = (ball.x - (pad.x + pad.w / 2)) / (pad.w / 2); const sp = Math.hypot(ball.vx, ball.vy) * 1.01; const a = hit * 1.05; ball.vx = sp * Math.sin(a); ball.vy = -sp * Math.cos(a); beep(440, 0.05, "triangle"); vibrate(8); }
  for (const b of bricks) { if (b.hp <= 0) continue; if (ball.x + ball.r > b.x && ball.x - ball.r < b.x + b.w && ball.y + ball.r > b.y && ball.y - ball.r < b.y + b.h) { const ox = Math.min(ball.x + ball.r - b.x, b.x + b.w - (ball.x - ball.r)), oy = Math.min(ball.y + ball.r - b.y, b.y + b.h - (ball.y - ball.r)); ox < oy ? (ball.vx *= -1) : (ball.vy *= -1); b.hp--; if (b.hp <= 0) { score += 10 * level; setScore(score); burst(b.x + b.w / 2, b.y + b.h / 2, "hsl(" + b.hue + ",85%,60%)", 16); beep(660 + Math.random() * 300, 0.05, "square"); } else beep(250, 0.05); break; } }
  if (!bricks.some((b) => b.hp > 0)) { level++; setLevel(level); beep(1046, 0.25, "triangle"); confetti(); build(); reset(); }
  if (ball.y > H + 20) { lives--; vibrate(80); beep(180, 0.25, "sawtooth"); if (lives <= 0) gameOver(score); else reset(); }
}
function draw() {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, C.surface); g.addColorStop(1, C.bg); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.text; ctx.font = "600 15px system-ui"; ctx.fillText("❤".repeat(Math.max(0, lives)), 12, 32); ctx.textAlign = "right"; ctx.fillText("Nivel " + level, W - 12, 32); ctx.textAlign = "left";
  for (const b of bricks) { if (b.hp <= 0) continue; ctx.fillStyle = "hsl(" + b.hue + "," + (b.hp > 1 ? 60 : 85) + "%," + (b.hp > 1 ? 42 : 58) + "%)"; rr(ctx, b.x, b.y, b.w, b.h, 5); ctx.fill(); ctx.fillStyle = "#ffffff30"; rr(ctx, b.x + 2, b.y + 2, b.w - 4, 5, 3); ctx.fill(); }
  ctx.shadowBlur = 16; ctx.shadowColor = C.primary; ctx.fillStyle = C.primary; rr(ctx, pad.x, pad.y, pad.w, 12, 6); ctx.fill();
  ctx.shadowColor = C.accent; ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  if (stuck && state === "play") { ctx.fillStyle = C.muted; ctx.textAlign = "center"; ctx.font = "600 14px system-ui"; ctx.fillText("Toca o pulsa espacio para lanzar", W / 2, H / 2 + 80); ctx.textAlign = "left"; }
  drawParts(ctx);
}
function loop() { if (state === "play") update(); draw(); requestAnimationFrame(loop); }
start(); requestAnimationFrame(loop);
`,
  shooter: String.raw`
const cv = $("[data-canvas]"), W = 420, H = 640, ctx = setupCanvas(cv, W, H);
const stars = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random() * 2 + 0.5 }));
let ship, shots = [], foes = [], bombs = [], score = 0, lives = 3, wave = 1, fireT = 0, spawnT = 0, inv = 0, target = null, keys = {}, frame = 0;
function start() { ship = { x: W / 2, y: H - 80 }; shots = []; foes = []; bombs = []; score = 0; lives = 3; wave = 1; inv = 60; setScore(0); setLevel(1); }
const move = (e) => { if (state === "play") target = toWorld(cv, W, H, e); };
cv.addEventListener("pointerdown", move); cv.addEventListener("pointermove", (e) => { if (e.buttons || e.pointerType === "mouse") move(e); }); cv.addEventListener("pointerup", () => (target = null));
addEventListener("keydown", (e) => { keys[e.key] = true; if (e.key.startsWith("Arrow")) e.preventDefault(); }); addEventListener("keyup", (e) => (keys[e.key] = false));
function hit() { if (inv > 0) return; lives--; inv = 90; burst(ship.x, ship.y, C.primary, 40, 5); beep(120, 0.4, "sawtooth", 0.06); vibrate(120); ui.stage.classList.add("shake"); setTimeout(() => ui.stage.classList.remove("shake"), 400); if (lives <= 0) gameOver(score); }
function update() {
  frame++; const sp = 6;
  if (keys.ArrowLeft || keys.a) ship.x -= sp; if (keys.ArrowRight || keys.d) ship.x += sp; if (keys.ArrowUp || keys.w) ship.y -= sp; if (keys.ArrowDown || keys.s) ship.y += sp;
  if (target) { ship.x += (target.x - ship.x) * 0.2; ship.y += (target.y - 40 - ship.y) * 0.2; }
  ship.x = Math.max(20, Math.min(W - 20, ship.x)); ship.y = Math.max(H * 0.35, Math.min(H - 30, ship.y)); if (inv > 0) inv--;
  if (++fireT > 11) { fireT = 0; shots.push({ x: ship.x - 8, y: ship.y - 18 }, { x: ship.x + 8, y: ship.y - 18 }); beep(880, 0.03, "square", 0.015); }
  shots.forEach((s) => (s.y -= 11)); shots = shots.filter((s) => s.y > -10);
  if (++spawnT > Math.max(16, 55 - wave * 4)) { spawnT = 0; const big = Math.random() < 0.15; foes.push({ x: 30 + Math.random() * (W - 60), y: -30, ox: Math.random() * 6, hp: big ? 4 : 1, r: big ? 24 : 15, v: 1.4 + wave * 0.18 + Math.random(), big }); }
  for (const f of foes) { f.y += f.v; f.x += Math.sin((frame + f.ox * 40) / 30) * 1.4; if (Math.random() < 0.004 + wave * 0.0012) bombs.push({ x: f.x, y: f.y + f.r, vy: 3.6 + wave * 0.15 }); }
  bombs.forEach((b) => (b.y += b.vy)); bombs = bombs.filter((b) => b.y < H + 10);
  for (const f of foes) for (const s of shots) if (!s.dead && Math.hypot(f.x - s.x, f.y - s.y) < f.r + 3) { s.dead = true; f.hp--; burst(s.x, s.y, C.accent, 4, 2); if (f.hp <= 0) { f.dead = true; score += f.big ? 50 : 10; setScore(score); burst(f.x, f.y, f.big ? "#f97316" : C.accent, f.big ? 36 : 20, 4); beep(f.big ? 160 : 260, 0.12, "sawtooth", 0.04); const nw = 1 + Math.floor(score / 250); if (nw !== wave) { wave = nw; setLevel(wave); beep(1046, 0.25, "triangle"); } } }
  for (const f of foes) if (!f.dead && Math.hypot(f.x - ship.x, f.y - ship.y) < f.r + 14) { f.dead = true; burst(f.x, f.y, C.accent, 20); hit(); }
  for (const b of bombs) if (Math.hypot(b.x - ship.x, b.y - ship.y) < 14) { b.y = H + 99; hit(); }
  foes = foes.filter((f) => !f.dead && f.y < H + 40); shots = shots.filter((s) => !s.dead);
}
function drawShip(x, y) { ctx.save(); ctx.translate(x, y); ctx.shadowBlur = 18; ctx.shadowColor = C.primary; ctx.fillStyle = C.primary; ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(16, 14); ctx.lineTo(5, 9); ctx.lineTo(0, 16); ctx.lineTo(-5, 9); ctx.lineTo(-16, 14); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(0, -4, 4, 7, 0, 0, 7); ctx.fill(); ctx.fillStyle = "#fb923c"; ctx.globalAlpha = 0.7 + Math.random() * 0.3; ctx.beginPath(); ctx.moveTo(-5, 14); ctx.lineTo(0, 24 + Math.random() * 8); ctx.lineTo(5, 14); ctx.fill(); ctx.restore(); }
function draw() {
  ctx.fillStyle = "#05060c"; ctx.fillRect(0, 0, W, H);
  for (const s of stars) { s.y += s.z * (state === "play" ? 1.6 : 0.5); if (s.y > H) { s.y = 0; s.x = Math.random() * W; } ctx.fillStyle = "rgba(255,255,255," + s.z / 2.5 + ")"; ctx.fillRect(s.x, s.y, s.z, s.z * 2); }
  ctx.fillStyle = C.accent; ctx.shadowBlur = 10; ctx.shadowColor = C.accent; shots.forEach((s) => ctx.fillRect(s.x - 1.5, s.y - 8, 3, 12));
  ctx.fillStyle = "#f43f5e"; ctx.shadowColor = "#f43f5e"; bombs.forEach((b) => { ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, 7); ctx.fill(); });
  for (const f of foes) { ctx.save(); ctx.translate(f.x, f.y); ctx.shadowColor = f.big ? "#f97316" : "#a855f7"; ctx.fillStyle = f.big ? "#f97316" : "#a855f7"; ctx.beginPath(); ctx.moveTo(0, f.r); ctx.lineTo(f.r, -f.r * 0.4); ctx.lineTo(f.r * 0.4, -f.r * 0.8); ctx.lineTo(-f.r * 0.4, -f.r * 0.8); ctx.lineTo(-f.r, -f.r * 0.4); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, -f.r * 0.1, f.r * 0.25, 0, 7); ctx.fill(); ctx.restore(); }
  ctx.shadowBlur = 0; if (ship && (inv === 0 || Math.floor(inv / 5) % 2 === 0)) drawShip(ship.x, ship.y);
  ctx.fillStyle = "#fff"; ctx.font = "600 15px system-ui"; ctx.fillText("❤".repeat(Math.max(0, lives)), 12, 26); ctx.textAlign = "right"; ctx.fillText("Oleada " + wave, W - 12, 26); ctx.textAlign = "left";
  drawParts(ctx);
}
function loop() { if (state === "play") update(); draw(); requestAnimationFrame(loop); }
start(); requestAnimationFrame(loop);
`,
  flappy: String.raw`
const cv = $("[data-canvas]"), W = 400, H = 600, ctx = setupCanvas(cv, W, H), GROUND = H - 70;
const clouds = Array.from({ length: 6 }, (_, i) => ({ x: i * 90, y: 40 + Math.random() * 180, s: 0.6 + Math.random() * 0.8 }));
let bird, pipes = [], score = 0, timer = 0, gx = 0, flash = 0;
function start() { bird = { x: 110, y: H / 2 - 40, vy: 0, rot: 0 }; pipes = []; score = 0; timer = 0; setScore(0); setLevel(1); }
const flap = () => { if (state !== "play") return; bird.vy = -7.6; beep(620, 0.06, "triangle"); burst(bird.x - 14, bird.y + 6, "#ffffffaa", 5, 1.5); };
cv.addEventListener("pointerdown", (e) => { e.preventDefault(); flap(); });
addEventListener("keydown", (e) => { if (e.key === " " || e.key === "ArrowUp" || e.key === "w") { e.preventDefault(); flap(); } });
function update() {
  bird.vy += 0.42; bird.y += bird.vy; bird.rot = Math.max(-0.5, Math.min(1.2, bird.vy / 10));
  const speed = 2.6 + Math.min(2, score * 0.05), gap = Math.max(125, 170 - score * 2);
  if (++timer > 95 - Math.min(30, score)) { timer = 0; const top = 70 + Math.random() * (GROUND - gap - 140); pipes.push({ x: W + 10, top, gap, passed: false }); }
  pipes.forEach((p) => (p.x -= speed)); pipes = pipes.filter((p) => p.x > -80); gx = (gx + speed) % 24;
  for (const p of pipes) { if (!p.passed && p.x + 60 < bird.x) { p.passed = true; score++; setScore(score); setLevel(1 + Math.floor(score / 10)); beep(880, 0.08, "square", 0.03); flash = 8; }
    if (bird.x + 15 > p.x && bird.x - 15 < p.x + 60 && (bird.y - 13 < p.top || bird.y + 13 > p.top + p.gap)) die(); }
  if (bird.y + 14 > GROUND || bird.y < -40) die();
}
function die() { burst(bird.x, bird.y, "#facc15", 30, 4); gameOver(score); }
function draw() {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, C.primary); g.addColorStop(1, C.accent); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffffff55"; for (const c of clouds) { if (state === "play") c.x -= c.s * 0.6; if (c.x < -90) c.x = W + 40; ctx.beginPath(); ctx.arc(c.x, c.y, 22 * c.s, 0, 7); ctx.arc(c.x + 24 * c.s, c.y - 8, 26 * c.s, 0, 7); ctx.arc(c.x + 50 * c.s, c.y, 20 * c.s, 0, 7); ctx.fill(); }
  for (const p of pipes) { ctx.fillStyle = "#16a34a"; rr(ctx, p.x, -10, 60, p.top + 10, 8); ctx.fill(); rr(ctx, p.x, p.top + p.gap, 60, GROUND - p.top - p.gap, 8); ctx.fill(); ctx.fillStyle = "#22c55e"; rr(ctx, p.x - 5, p.top - 26, 70, 26, 6); ctx.fill(); rr(ctx, p.x - 5, p.top + p.gap, 70, 26, 6); ctx.fill(); ctx.fillStyle = "#ffffff30"; ctx.fillRect(p.x + 8, 0, 8, p.top - 26); ctx.fillRect(p.x + 8, p.top + p.gap + 26, 8, GROUND - p.top - p.gap - 26); }
  ctx.fillStyle = "#a16207"; ctx.fillRect(0, GROUND, W, H - GROUND); ctx.fillStyle = "#65a30d"; ctx.fillRect(0, GROUND, W, 16); ctx.fillStyle = "#4d7c0f"; for (let x = -gx; x < W; x += 24) ctx.fillRect(x, GROUND + 16, 12, 6);
  if (bird) { ctx.save(); ctx.translate(bird.x, bird.y); ctx.rotate(bird.rot); ctx.fillStyle = "#facc15"; ctx.beginPath(); ctx.ellipse(0, 0, 18, 14, 0, 0, 7); ctx.fill(); ctx.fillStyle = "#fde68a"; ctx.beginPath(); ctx.ellipse(-4, 4 + Math.sin(Date.now() / 60) * 3, 9, 5, -0.3, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(7, -5, 5, 0, 7); ctx.fill(); ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(8.5, -5, 2.3, 0, 7); ctx.fill(); ctx.fillStyle = "#f97316"; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(24, 3); ctx.lineTo(14, 7); ctx.fill(); ctx.restore(); }
  if (flash > 0) { flash--; ctx.fillStyle = "rgba(255,255,255," + flash / 40 + ")"; ctx.fillRect(0, 0, W, H); }
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#0006"; ctx.lineWidth = 5; ctx.font = "900 54px system-ui"; ctx.textAlign = "center"; if (state === "play") { ctx.strokeText(score, W / 2, 90); ctx.fillText(score, W / 2, 90); } ctx.textAlign = "left";
  drawParts(ctx);
}
function loop() { if (state === "play") update(); draw(); requestAnimationFrame(loop); }
start(); requestAnimationFrame(loop);
`,
  g2048: String.raw`
const board = $("[data-board]"), N = 4;
let grid, score = 0, prev = null, won = false, idc = 0;
const empty = () => { const out = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!grid[r][c]) out.push([r, c]); return out; };
const add = () => { const e = empty(); if (!e.length) return; const [r, c] = e[rand(e.length)]; grid[r][c] = { v: Math.random() < 0.9 ? 2 : 4, id: ++idc, isNew: true }; };
function start() { grid = Array.from({ length: N }, () => Array(N).fill(null)); score = 0; won = false; prev = null; setScore(0); setLevel(2); add(); add(); render(); }
function render() {
  board.innerHTML = ""; for (let i = 0; i < N * N; i++) { const c = document.createElement("div"); c.className = "cell"; board.appendChild(c); }
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const t = grid[r][c]; if (!t) continue; const el = document.createElement("div"); el.className = "tile v" + Math.min(t.v, 4096) + (t.isNew ? " new" : "") + (t.merged ? " merged" : ""); el.style.setProperty("--r", r); el.style.setProperty("--c", c); el.textContent = t.v; board.appendChild(el); t.isNew = false; t.merged = false; }
  const max = Math.max(...grid.flat().map((t) => (t ? t.v : 0))); setLevel(max);
}
function slide(row) { const arr = row.filter(Boolean); let gained = 0; for (let i = 0; i < arr.length - 1; i++) if (arr[i].v === arr[i + 1].v) { arr[i] = { v: arr[i].v * 2, id: ++idc, merged: true }; gained += arr[i].v; arr.splice(i + 1, 1); } while (arr.length < N) arr.push(null); return { arr, gained }; }
function move(dir) {
  if (state !== "play") return; const before = JSON.stringify(grid.map((r) => r.map((t) => (t ? t.v : 0)))); const snapshot = { grid: grid.map((r) => r.map((t) => (t ? { ...t } : null))), score };
  let gained = 0;
  for (let i = 0; i < N; i++) {
    let line = dir === "left" || dir === "right" ? grid[i].slice() : grid.map((r) => r[i]);
    if (dir === "right" || dir === "down") line.reverse();
    const res = slide(line); gained += res.gained; let out = res.arr; if (dir === "right" || dir === "down") out.reverse();
    if (dir === "left" || dir === "right") grid[i] = out; else out.forEach((t, r) => (grid[r][i] = t));
  }
  if (JSON.stringify(grid.map((r) => r.map((t) => (t ? t.v : 0)))) === before) { board.classList.remove("nudge"); void board.offsetWidth; board.classList.add("nudge"); return; }
  prev = snapshot; score += gained; setScore(score); add(); render(); beep(gained ? 520 + Math.min(600, gained) : 300, 0.05, "triangle", 0.03); if (gained) vibrate(10);
  if (!won && grid.flat().some((t) => t && t.v >= 2048)) { won = true; confetti(); beep(1046, 0.3, "triangle"); }
  if (!empty().length && !canMerge()) gameOver(score);
}
const canMerge = () => { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const v = grid[r][c] && grid[r][c].v; if ((c < N - 1 && grid[r][c + 1] && grid[r][c + 1].v === v) || (r < N - 1 && grid[r + 1][c] && grid[r + 1][c].v === v)) return true; } return false; };
addEventListener("keydown", (e) => { const k = { ArrowUp: "up", w: "up", ArrowDown: "down", s: "down", ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right" }[e.key]; if (k) { e.preventDefault(); move(k); } if ((e.key === "z" || e.key === "u") && prev) undo(); });
onSwipe(ui.stage, move);
const undo = () => { if (!prev || state !== "play") return; grid = prev.grid; score = prev.score; prev = null; setScore(score); render(); beep(240, 0.06); };
$("[data-undo]")?.addEventListener("click", undo);
start();
`,
  memoria: String.raw`
const board = $("[data-board]"), timeBar = $("[data-time]");
const EMOJIS = ["🍓", "🚀", "🎧", "🐙", "🌈", "⚽", "🍕", "🦊", "🎲", "🌵", "🍩", "🐳", "👾", "🎸", "🦄", "🍉"];
let level = 1, score = 0, open = [], lock = false, found = 0, total = 0, timeLeft = 0, timeMax = 0, timerId = 0, streak = 0;
function deal() {
  const pairs = [6, 8, 10, 12][Math.min(level - 1, 3)]; total = pairs; found = 0; open = []; lock = false; streak = 0;
  const pick = EMOJIS.slice().sort(() => Math.random() - 0.5).slice(0, pairs); const cards = [...pick, ...pick].sort(() => Math.random() - 0.5);
  board.style.setProperty("--cols", pairs * 2 > 16 ? 6 : 4); board.innerHTML = "";
  cards.forEach((em, i) => { const b = document.createElement("button"); b.className = "mcard"; b.dataset.em = em; b.style.animationDelay = i * 25 + "ms"; b.innerHTML = '<span class="face back">?</span><span class="face front">' + em + "</span>"; b.addEventListener("click", () => flip(b)); board.appendChild(b); });
  timeMax = timeLeft = 30 + pairs * 4; clearInterval(timerId); timerId = setInterval(() => { if (state !== "play") return; timeLeft -= 0.1; timeBar.style.transform = "scaleX(" + Math.max(0, timeLeft / timeMax) + ")"; timeBar.classList.toggle("low", timeLeft < 8); if (timeLeft <= 0) { clearInterval(timerId); gameOver(score, "¡Se acabó el tiempo!"); } }, 100);
}
function start() { level = 1; score = 0; setScore(0); setLevel(1); deal(); }
function flip(b) {
  if (state !== "play" || lock || b.classList.contains("up")) return; b.classList.add("up"); beep(500, 0.04, "triangle", 0.03); open.push(b);
  if (open.length < 2) return; lock = true; const [a, c] = open;
  if (a.dataset.em === c.dataset.em) { streak++; score += 10 * level * streak; setScore(score); found++; beep(880, 0.1, "triangle"); vibrate(15); setTimeout(() => { a.classList.add("ok"); c.classList.add("ok"); open = []; lock = false; if (found === total) win(); }, 300); }
  else { streak = 0; setTimeout(() => { a.classList.remove("up"); c.classList.remove("up"); open = []; lock = false; beep(220, 0.08); }, 750); }
}
function win() { clearInterval(timerId); const bonus = Math.round(timeLeft) * 5; score += bonus; setScore(score); confetti(); beep(1046, 0.3, "triangle"); level++; setLevel(level); state = "pause"; onResume = deal; showOverlay("¡Nivel superado! 🎉", "Bonus de tiempo: +" + bonus + " puntos. El siguiente nivel tiene más cartas.", "▶ Siguiente nivel"); }
start(); clearInterval(timerId);
`,
  runner: String.raw`
const cv = $("[data-canvas]"), W = 640, H = 300, ctx = setupCanvas(cv, W, H), GROUND = H - 50;
let p, obs = [], dist = 0, speed = 6, spawn = 0, holding = false, hills = 0, frame = 0, milestone = 0;
function start() { p = { x: 80, y: GROUND - 34, vy: 0, h: 34, onG: true }; obs = []; dist = 0; milestone = 0; speed = 6; spawn = 60; setScore(0); setLevel(1); }
const jump = () => { if (state !== "play" || !p.onG) return; p.vy = -11.5; p.onG = false; beep(560, 0.08, "triangle"); burst(p.x + 12, GROUND, C.muted, 6, 1.5); };
cv.addEventListener("pointerdown", (e) => { e.preventDefault(); holding = true; jump(); }); addEventListener("pointerup", () => (holding = false));
addEventListener("keydown", (e) => { if (e.key === " " || e.key === "ArrowUp" || e.key === "w") { e.preventDefault(); holding = true; jump(); } }); addEventListener("keyup", () => (holding = false));
function update() {
  frame++; p.vy += holding && p.vy < 0 ? 0.42 : 0.8; p.y += p.vy; if (p.y >= GROUND - p.h) { if (!p.onG) burst(p.x + 12, GROUND, C.muted, 5, 1); p.y = GROUND - p.h; p.vy = 0; p.onG = true; }
  speed = 6 + dist / 900; dist += speed / 6; const sc = Math.floor(dist); ui.score.textContent = sc; if (Math.floor(sc / 100) > milestone) { milestone = Math.floor(sc / 100); setScore(sc); beep(990, 0.08, "square", 0.025); } setLevel(1 + Math.floor(dist / 500));
  if (--spawn <= 0) { const kind = Math.random(); const h = kind < 0.6 ? 30 + rand(26) : 22; const w = kind < 0.6 ? 18 + rand(16) : 52; obs.push({ x: W + 20, w, h, fly: kind > 0.85 && dist > 300, y: 0 }); spawn = 50 + rand(55) - Math.min(25, dist / 120); }
  obs.forEach((o) => { o.x -= speed; o.y = o.fly ? GROUND - 70 : GROUND - o.h; }); obs = obs.filter((o) => o.x > -80);
  for (const o of obs) if (p.x + 22 > o.x + 3 && p.x + 2 < o.x + o.w - 3 && p.y + p.h > o.y + 3 && p.y < o.y + o.h) { burst(p.x + 12, p.y + 16, C.primary, 30, 4); gameOver(Math.floor(dist)); }
  hills = (hills + speed * 0.3) % W;
}
function draw() {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, C.surface); g.addColorStop(1, C.bg); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.primary + "22"; for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.moveTo(0, GROUND); for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, GROUND - 60 - Math.sin((x + hills * (k + 1) + k * 200) / 90) * 30 - k * 25); ctx.lineTo(W, GROUND); ctx.fill(); }
  ctx.fillStyle = C.text + "22"; ctx.fillRect(0, GROUND, W, 2); for (let x = -(dist * 6) % 40; x < W; x += 40) ctx.fillRect(x, GROUND + 12, 18, 2);
  for (const o of obs) { ctx.fillStyle = o.fly ? "#f43f5e" : C.accent; ctx.shadowBlur = 12; ctx.shadowColor = ctx.fillStyle; rr(ctx, o.x, o.y, o.w, o.h, 6); ctx.fill(); }
  ctx.shadowBlur = 0;
  if (p) { ctx.save(); ctx.translate(p.x, p.y); ctx.fillStyle = C.primary; ctx.shadowBlur = 14; ctx.shadowColor = C.primary; rr(ctx, 0, 0, 24, p.h - 8, 8); ctx.fill(); ctx.shadowBlur = 0; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(17, 9, 3.5, 0, 7); ctx.fill(); ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(18, 9, 1.7, 0, 7); ctx.fill(); const leg = p.onG ? Math.sin(frame / 3) * 5 : 3; ctx.fillStyle = C.primary; ctx.fillRect(4 + leg, p.h - 9, 6, 9); ctx.fillRect(14 - leg, p.h - 9, 6, 9); ctx.restore(); }
  drawParts(ctx);
}
function loop() { if (state === "play") update(); draw(); requestAnimationFrame(loop); }
start(); requestAnimationFrame(loop);
`,
  tetris: String.raw`
const cv = $("[data-canvas]"), W = 300, H = 600, ctx = setupCanvas(cv, W, H), COLS = 10, ROWS = 20, S = 30;
const SHAPES = { I: [[1, 1, 1, 1]], O: [[1, 1], [1, 1]], T: [[0, 1, 0], [1, 1, 1]], S: [[0, 1, 1], [1, 1, 0]], Z: [[1, 1, 0], [0, 1, 1]], J: [[1, 0, 0], [1, 1, 1]], L: [[0, 0, 1], [1, 1, 1]] };
const COLORS = { I: "#22d3ee", O: "#facc15", T: "#a855f7", S: "#22c55e", Z: "#ef4444", J: "#3b82f6", L: "#f97316" };
let field, cur, next, score = 0, lines = 0, level = 1, dropT = 0, last = 0, clearing = [], bag = [];
const take = () => { if (!bag.length) bag = Object.keys(SHAPES).sort(() => Math.random() - 0.5); const k = bag.pop(); return { k, m: SHAPES[k].map((r) => r.slice()), x: 0, y: 0 }; };
const spawn = () => { cur = next || take(); next = take(); cur.x = Math.floor((COLS - cur.m[0].length) / 2); cur.y = -1; if (collide(cur.m, cur.x, cur.y + 1)) gameOver(score); };
const collide = (m, x, y) => m.some((row, r) => row.some((v, c) => v && (x + c < 0 || x + c >= COLS || y + r >= ROWS || (y + r >= 0 && field[y + r][x + c]))));
function start() { field = Array.from({ length: ROWS }, () => Array(COLS).fill(null)); score = 0; lines = 0; level = 1; next = null; bag = []; setScore(0); setLevel(1); spawn(); }
const rotate = () => { const m = cur.m[0].map((_, c) => cur.m.map((row) => row[c]).reverse()); for (const k of [0, -1, 1, -2, 2]) if (!collide(m, cur.x + k, cur.y)) { cur.m = m; cur.x += k; beep(600, 0.03, "triangle", 0.03); return; } };
const shift = (d) => { if (!collide(cur.m, cur.x + d, cur.y)) { cur.x += d; beep(300, 0.02, "square", 0.015); } };
const soft = () => { if (!collide(cur.m, cur.x, cur.y + 1)) { cur.y++; score += 1; setScore(score); } else lock(); };
const hard = () => { let n = 0; while (!collide(cur.m, cur.x, cur.y + 1)) { cur.y++; n++; } score += n * 2; setScore(score); burst(cur.x * S + S, (cur.y + 1) * S, COLORS[cur.k], 10, 2); vibrate(20); lock(); };
function lock() {
  cur.m.forEach((row, r) => row.forEach((v, c) => { if (v && cur.y + r >= 0) field[cur.y + r][cur.x + c] = COLORS[cur.k]; }));
  if (cur.y < 0) { gameOver(score); return; }
  const full = field.map((row, i) => (row.every(Boolean) ? i : -1)).filter((i) => i >= 0);
  if (full.length) { full.forEach((i) => { for (let c = 0; c < COLS; c++) burst(c * S + S / 2, i * S + S / 2, field[i][c], 3, 2.5); }); full.forEach((i) => { field.splice(i, 1); field.unshift(Array(COLS).fill(null)); }); lines += full.length; score += [0, 100, 300, 500, 800][full.length] * level; setScore(score); beep(700 + full.length * 150, 0.15, "triangle"); vibrate(30); const nl = 1 + Math.floor(lines / 10); if (nl !== level) { level = nl; setLevel(level); confetti(); } }
  else beep(180, 0.04, "square", 0.02);
  spawn();
}
const act = { left: () => shift(-1), right: () => shift(1), rotate, down: soft, drop: hard };
addEventListener("keydown", (e) => { if (state !== "play") return; const a = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", ArrowUp: "rotate", w: "rotate", x: "rotate", ArrowDown: "down", s: "down", " ": "drop" }[e.key]; if (a) { e.preventDefault(); act[a](); } });
$$("[data-act]").forEach((b) => { let rep; const go = () => state === "play" && act[b.dataset.act](); b.addEventListener("pointerdown", (e) => { e.preventDefault(); go(); if (["left", "right", "down"].includes(b.dataset.act)) rep = setInterval(go, 110); }); ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, () => clearInterval(rep))); });
onSwipe(cv, (d) => state === "play" && ({ left: () => shift(-1), right: () => shift(1), up: rotate, down: hard })[d]());
cv.addEventListener("click", () => state === "play" && rotate());
const cell = (x, y, color, a = 1) => { ctx.globalAlpha = a; ctx.fillStyle = color; rr(ctx, x * S + 1, y * S + 1, S - 2, S - 2, 5); ctx.fill(); ctx.fillStyle = "#ffffff38"; rr(ctx, x * S + 3, y * S + 3, S - 6, 6, 3); ctx.fill(); ctx.globalAlpha = 1; };
function draw() {
  ctx.fillStyle = "#0b0d14"; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = "#ffffff0d"; for (let x = 0; x <= COLS; x++) { ctx.beginPath(); ctx.moveTo(x * S, 0); ctx.lineTo(x * S, H); ctx.stroke(); } for (let y = 0; y <= ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * S); ctx.lineTo(W, y * S); ctx.stroke(); }
  if (!field) return; field.forEach((row, y) => row.forEach((v, x) => v && cell(x, y, v)));
  if (cur && state !== "over") { let gy = cur.y; while (!collide(cur.m, cur.x, gy + 1)) gy++; cur.m.forEach((row, r) => row.forEach((v, c) => { if (v) { if (gy + r >= 0) cell(cur.x + c, gy + r, COLORS[cur.k], 0.18); if (cur.y + r >= 0) cell(cur.x + c, cur.y + r, COLORS[cur.k]); } })); }
  if (next) { ctx.globalAlpha = 0.85; ctx.fillStyle = "#ffffff12"; rr(ctx, W - 78, 6, 72, 54, 8); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = "#ffffff99"; ctx.font = "600 10px system-ui"; ctx.fillText("SIGUIENTE", W - 70, 19); next.m.forEach((row, r) => row.forEach((v, c) => { if (v) { ctx.fillStyle = COLORS[next.k]; rr(ctx, W - 70 + c * 13, 26 + r * 13, 12, 12, 3); ctx.fill(); } })); }
  ctx.fillStyle = "#ffffff99"; ctx.font = "600 11px system-ui"; ctx.fillText("Líneas " + lines, 8, 18);
  drawParts(ctx);
}
function loop(now) { const dt = now - (last || now); last = now; if (state === "play") { dropT += dt; const iv = Math.max(80, 800 - (level - 1) * 70); if (dropT > iv) { dropT = 0; if (!collide(cur.m, cur.x, cur.y + 1)) cur.y++; else lock(); } } draw(); requestAnimationFrame(loop); }
start(); requestAnimationFrame(loop);
`,
};

function padHtml(g: GameInfo) {
  if (g.pad === "dirs") return `<div class="pad"><span></span><button data-dir="up" aria-label="Arriba">▲</button><span></span><button data-dir="left" aria-label="Izquierda">◀</button><button data-dir="down" aria-label="Abajo">▼</button><button data-dir="right" aria-label="Derecha">▶</button></div>`;
  if (g.pad === "tetris") return `<div class="pad pad-row"><button data-act="left" aria-label="Izquierda">◀</button><button data-act="rotate" aria-label="Girar">⟳</button><button data-act="right" aria-label="Derecha">▶</button><button data-act="down" aria-label="Bajar">▼</button><button data-act="drop" aria-label="Caída rápida">⤓</button></div>`;
  return "";
}

export function buildGame(t: DepofTemplate): TemplateFiles {
  const { kind: k, style: s } = t;
  const g = GAMES.find((x) => x.id === k.game) ?? GAMES[0]!;
  const stage = g.canvas ? `<canvas data-canvas aria-label="${esc(g.name)}"></canvas>`
    : g.id === "g2048" ? `<div class="board2048" data-board></div>`
    : `<div class="memo-wrap"><div class="timebar"><i data-time></i></div><div class="memo" data-board></div></div>`;
  const levelLabel = g.id === "g2048" ? "Máx." : g.id === "shooter" ? "Oleada" : "Nivel";
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<meta name="theme-color" content="${s.bg}">
<title>${esc(k.brand)} · ${esc(k.tagline)}</title>
<meta name="description" content="${esc(k.hero)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&family=Space+Grotesk:wght@600;700&family=Poppins:wght@400;600;800&family=Nunito:wght@400;700;900&family=Montserrat:wght@600;800&family=Playfair+Display:wght@600;800&family=Lato:wght@400;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="style.css">
</head>
<body>
<div class="app">
  <header class="hud">
    <div class="brand"><span class="brand-emoji">${k.emoji}</span><span>${esc(k.brand)}</span></div>
    <div class="stats"><div class="stat"><span>Puntos</span><b data-score>0</b></div><div class="stat"><span>Récord</span><b data-best>0</b></div><div class="stat"><span>${levelLabel}</span><b data-level>1</b></div></div>
    <div class="actions">${g.id === "g2048" ? `<button class="hbtn" data-undo aria-label="Deshacer" title="Deshacer">↶</button>` : ""}<button class="hbtn" data-sound aria-label="Sonido" title="Sonido">🔊</button><button class="hbtn" data-pause aria-label="Pausa" title="Pausa (P)">⏸</button></div>
  </header>
  <main class="stage" data-stage>
    ${stage}
    <div class="overlay show" data-overlay>
      <div class="panel">
        <div class="logo-big">${k.emoji}</div>
        <h1 data-ov-title>${esc(g.name)}</h1>
        <p data-ov-text>${esc(g.howto)}</p>
        <div class="final" data-final hidden></div>
        <button class="btn" data-play>▶ Jugar</button>
        <small class="hint">${esc(g.keys)}</small>
      </div>
    </div>
  </main>
  ${padHtml(g)}
  <footer class="foot">© <span data-year></span> ${esc(k.brand)} · Hecho con Depof</footer>
</div>
<script src="script.js"></script>
</body>
</html>
`;
  const onPrimary = s.id === "lujo" ? "#111" : "#fff";
  const css = `:root{--bg:${s.bg};--surface:${s.surface};--text:${s.text};--muted:${s.muted};--primary:${s.primary};--accent:${s.accent};--radius:${s.radius};--font:${s.font};--heading:${s.heading}}
*{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}
html,body{height:100%}body{font-family:var(--font);background:radial-gradient(900px 600px at 50% -10%,color-mix(in srgb,var(--primary) 28%,transparent),transparent),var(--bg);color:var(--text);overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:manipulation}
.app{height:100dvh;display:flex;flex-direction:column;max-width:900px;margin:auto;padding:max(10px,env(safe-area-inset-top)) 12px max(8px,env(safe-area-inset-bottom))}
.hud{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between;padding:6px 4px 10px}
.brand{display:flex;align-items:center;gap:8px;font-family:var(--heading);font-weight:800;font-size:1.1rem}.brand-emoji{font-size:1.5rem;animation:bob 2.4s ease-in-out infinite}
.stats{display:flex;gap:8px}.stat{background:var(--surface);border:1px solid color-mix(in srgb,var(--text) 10%,transparent);border-radius:calc(var(--radius) * .7);padding:6px 12px;min-width:68px;text-align:center;box-shadow:0 8px 20px -14px var(--primary)}
.stat span{display:block;font-size:.65rem;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);font-weight:700}.stat b{font-family:var(--heading);font-size:1.15rem;display:inline-block}
.stat.bump b{animation:bump .28s ease}
.actions{display:flex;gap:6px}.hbtn{width:40px;height:40px;border-radius:50%;border:1px solid color-mix(in srgb,var(--text) 14%,transparent);background:var(--surface);color:var(--text);font-size:1.05rem;cursor:pointer;transition:transform .15s}.hbtn:hover{transform:scale(1.08)}.hbtn:active{transform:scale(.92)}
.stage{position:relative;flex:1;min-height:0;display:grid;place-items:center;border-radius:calc(var(--radius) * 1.2);background:color-mix(in srgb,var(--surface) 70%,transparent);border:1px solid color-mix(in srgb,var(--text) 8%,transparent);overflow:hidden;touch-action:none}
canvas{display:block;border-radius:var(--radius);box-shadow:0 30px 60px -30px color-mix(in srgb,var(--primary) 70%,transparent);touch-action:none}
.stage.shake{animation:shake .4s}
.overlay{position:absolute;inset:0;display:grid;place-items:center;padding:16px;background:color-mix(in srgb,var(--bg) 62%,transparent);backdrop-filter:blur(8px);opacity:0;pointer-events:none;transition:opacity .3s}
.overlay.show{opacity:1;pointer-events:auto}.overlay.show .panel{animation:pop .45s cubic-bezier(.2,.9,.3,1.3)}
.panel{width:min(360px,100%);text-align:center;background:var(--surface);border:1px solid color-mix(in srgb,var(--text) 10%,transparent);border-radius:calc(var(--radius) * 1.2);padding:26px 22px;box-shadow:0 30px 80px -30px #000a}
.logo-big{font-size:3.6rem;line-height:1;animation:float 3s ease-in-out infinite;filter:drop-shadow(0 10px 18px color-mix(in srgb,var(--primary) 60%,transparent))}
.panel h1{font-family:var(--heading);font-size:clamp(1.6rem,6vw,2.2rem);margin:12px 0 6px}.panel p{color:var(--muted);line-height:1.5;margin-bottom:16px}
.final{display:flex;justify-content:center;gap:10px;margin-bottom:16px}.final div{background:var(--bg);border-radius:12px;padding:10px 16px;min-width:96px}.final span{display:block;font-size:.7rem;color:var(--muted);text-transform:uppercase;font-weight:700}.final b{font-family:var(--heading);font-size:1.6rem;color:var(--primary)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;background:linear-gradient(135deg,var(--primary),color-mix(in srgb,var(--primary) 60%,var(--accent)));color:${onPrimary};border:0;border-radius:999px;padding:14px 24px;font:inherit;font-weight:800;font-size:1.05rem;cursor:pointer;box-shadow:0 14px 30px -12px var(--primary);animation:glow 2s ease-in-out infinite;transition:transform .15s}
.btn:hover{transform:translateY(-2px)}.btn:active{transform:scale(.97)}.hint{display:block;margin-top:12px;color:var(--muted);font-size:.78rem}
.pad{display:grid;grid-template-columns:repeat(3,64px);gap:8px;justify-content:center;padding:10px 0 4px}.pad-row{grid-template-columns:repeat(5,56px)}
.pad button{height:56px;border-radius:16px;border:1px solid color-mix(in srgb,var(--text) 14%,transparent);background:var(--surface);color:var(--text);font-size:1.3rem;cursor:pointer;touch-action:none;box-shadow:0 6px 0 color-mix(in srgb,var(--text) 12%,transparent);transition:transform .08s,box-shadow .08s}
.pad button:active{transform:translateY(4px);box-shadow:0 2px 0 color-mix(in srgb,var(--text) 12%,transparent);background:var(--primary);color:${onPrimary}}
@media (hover:hover) and (pointer:fine){.pad{display:none}}
.foot{text-align:center;color:var(--muted);font-size:.72rem;padding-top:8px}
.board2048{--gap:10px;--size:min(88vw,calc(100dvh - 240px),460px);position:relative;width:var(--size);height:var(--size);display:grid;grid-template-columns:repeat(4,1fr);gap:var(--gap);padding:var(--gap);background:color-mix(in srgb,var(--text) 10%,var(--surface));border-radius:var(--radius)}
.board2048.nudge{animation:shake .25s}.cell{background:color-mix(in srgb,var(--text) 6%,var(--bg));border-radius:calc(var(--radius) * .6)}
.tile{--cell:calc((var(--size) - var(--gap) * 5) / 4);position:absolute;left:0;top:0;width:var(--cell);height:var(--cell);transform:translate(calc(var(--gap) + var(--c) * (var(--cell) + var(--gap))),calc(var(--gap) + var(--r) * (var(--cell) + var(--gap))));display:grid;place-items:center;border-radius:calc(var(--radius) * .6);font-family:var(--heading);font-weight:900;font-size:calc(var(--cell) * .38);transition:transform .12s ease;color:#fff}
.tile.new{animation:appear .2s ease}.tile.merged{animation:merge .22s ease}
.v2{background:#eee4da;color:#776e65}.v4{background:#ede0c8;color:#776e65}.v8{background:#f2b179}.v16{background:#f59563}.v32{background:#f67c5f}.v64{background:#f65e3b}.v128{background:#edcf72;font-size:calc(var(--cell) * .32)}.v256{background:#edcc61;font-size:calc(var(--cell) * .32)}.v512{background:#edc850;font-size:calc(var(--cell) * .32)}.v1024{background:var(--primary);font-size:calc(var(--cell) * .26)}.v2048,.v4096{background:var(--accent);font-size:calc(var(--cell) * .26);box-shadow:0 0 30px var(--accent)}
.memo-wrap{width:min(100%,640px);padding:12px;display:grid;gap:12px}.timebar{height:8px;border-radius:99px;background:color-mix(in srgb,var(--text) 10%,transparent);overflow:hidden}.timebar i{display:block;height:100%;background:linear-gradient(90deg,var(--accent),var(--primary));transform-origin:left;transition:transform .1s linear}.timebar i.low{background:#ef4444;animation:blink .5s infinite}
.memo{display:grid;grid-template-columns:repeat(var(--cols,4),1fr);gap:10px;perspective:900px}
.mcard{aspect-ratio:3/4;max-height:calc((100dvh - 260px) / 4.2);border:0;background:none;padding:0;position:relative;cursor:pointer;transform-style:preserve-3d;transition:transform .45s cubic-bezier(.2,.8,.2,1);animation:deal .4s both}
.mcard.up{transform:rotateY(180deg)}.mcard.ok .front{box-shadow:0 0 0 3px var(--accent),0 0 24px var(--accent);animation:merge .35s}
.face{position:absolute;inset:0;display:grid;place-items:center;border-radius:calc(var(--radius) * .7);backface-visibility:hidden;font-size:clamp(1.5rem,6vw,2.6rem)}
.back{background:linear-gradient(135deg,var(--primary),var(--accent));color:${onPrimary};font-weight:900;font-family:var(--heading)}.front{background:var(--surface);border:1px solid color-mix(in srgb,var(--text) 12%,transparent);transform:rotateY(180deg)}
.confetti{position:fixed;top:-12px;width:9px;height:14px;border-radius:2px;z-index:99;pointer-events:none;animation:fall 2.4s cubic-bezier(.3,.6,.4,1) forwards}
@keyframes fall{to{transform:translate(var(--dx),105vh) rotate(720deg);opacity:.6}}
@keyframes pop{from{opacity:0;transform:translateY(16px) scale(.9)}to{opacity:1;transform:none}}
@keyframes float{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-10px) rotate(4deg)}}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes glow{0%,100%{box-shadow:0 14px 30px -12px var(--primary)}50%{box-shadow:0 14px 40px -6px var(--primary)}}
@keyframes bump{50%{transform:scale(1.35);color:var(--primary)}}
@keyframes shake{20%{transform:translateX(-6px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}
@keyframes appear{from{opacity:0;scale:.3}}@keyframes merge{50%{scale:1.18}}@keyframes blink{50%{opacity:.4}}
@keyframes deal{from{opacity:0;translate:0 20px;scale:.8}}
@media (max-width:520px){.brand span:last-child{display:none}.stat{min-width:58px;padding:5px 8px}.hbtn{width:36px;height:36px}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;
  const js = `// ${k.brand} · juego de Depof (${g.name})\nconst GAME_ID = "${g.id}";\n${CORE}\n${GAME_JS[g.id]}`;
  return { "index.html": html, "style.css": css, "script.js": js };
}
