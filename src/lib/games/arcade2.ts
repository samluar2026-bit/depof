// Más juegos 2D de Depof: laberinto (come-cocos), asteroides, básquet y buscaminas.
export const LABERINTO_JS = String.raw`
const MAP = [
  "###################",
  "#........#........#",
  "#o##.###.#.###.##o#",
  "#.................#",
  "#.##.#.#####.#.##.#",
  "#....#...#...#....#",
  "####.###.#.###.####",
  "   #.#.......#.#   ",
  "####.#.##-##.#.####",
  "    ...#   #...    ",
  "####.#.#####.#.####",
  "   #.#.......#.#   ",
  "####.#.#####.#.####",
  "#........#........#",
  "#.##.###.#.###.##.#",
  "#o.#.....P.....#.o#",
  "##.#.#.#####.#.#.##",
  "#....#...#...#....#",
  "#.######.#.######.#",
  "#.................#",
  "###################",
];
const COLS = 19, ROWS = 21, S = 20, W = COLS * S, H = ROWS * S + 30;
const cv = $("[data-canvas]"), ctx = setupCanvas(cv, W, H);
const GCOL = ["#ef4444", "#f472b6", "#22d3ee", "#fb923c"];
const CORNERS = [[17, 1], [1, 1], [17, 19], [1, 19]];
let grid, dots, pac, ghosts, fright = 0, frightMax = 1, lives = 3, level = 1, score = 0, readyT = 0, chain = 0, modeT = 0, scatter = true, tm = 0;
const blocked = (c, r) => { if (r < 0 || r >= ROWS) return true; c = (c + COLS) % COLS; const ch = MAP[r][c]; if (ch === "#" || ch === "-") return true; if (ch === " " && r !== 9) return true; if (r === 9 && c >= 8 && c <= 10) return true; return false; };
function resetMap() { grid = MAP.map((row) => row.split("")); dots = 0; for (const row of grid) for (const ch of row) if (ch === "." || ch === "o") dots++; }
function resetActors() {
  pac = { c: 9, r: 15, dx: 0, dy: 0, p: 0, want: [-1, 0], sp: 7.2 + level * 0.25 };
  ghosts = GCOL.map((color, i) => ({ i, color, c: 9, r: 7, dx: i % 2 ? 1 : -1, dy: 0, p: 0, homeT: i * 2.5, dead: false, scared: false }));
  fright = 0; readyT = 1.6; modeT = 0; scatter = true;
}
function start() { lives = 3; level = 1; score = 0; resetMap(); resetActors(); setScore(0); setLevel(1); }
function eat() {
  const ch = grid[pac.r][pac.c];
  if (ch === ".") { grid[pac.r][pac.c] = " "; dots--; score += 10; setScore(score); if ((dots & 1) === 0) beep(560, 0.03, "square", 0.015); }
  else if (ch === "o") { grid[pac.r][pac.c] = " "; dots--; score += 50; setScore(score); frightMax = Math.max(2, 7 - level * 0.6); fright = frightMax; chain = 0; for (const g of ghosts) if (!g.dead && g.homeT <= 0) { g.scared = true; if (g.p > 0) { g.c = (g.c + g.dx + COLS) % COLS; g.r += g.dy; g.p = 1 - g.p; } g.dx = -g.dx; g.dy = -g.dy; if (g.p === 0 && blocked(g.c + g.dx, g.r + g.dy)) { g.dx = 0; g.dy = 0; } } beep(300, 0.2, "triangle"); }
  if (dots <= 0) { level++; setLevel(level); score += 500; setScore(score); confetti(); beep(1000, 0.3, "triangle"); resetMap(); resetActors(); }
}
const DIRS = [[0, -1], [-1, 0], [0, 1], [1, 0]];
function step(e, dist, choose) {
  let guard = 0;
  while (dist > 1e-6 && guard++ < 8) {
    if (e.dx === 0 && e.dy === 0) { const d = choose(e); if (!d) return; e.dx = d[0]; e.dy = d[1]; if (blocked(e.c + e.dx, e.r + e.dy)) { e.dx = 0; e.dy = 0; return; } }
    const m = Math.min(1 - e.p, dist); e.p += m; dist -= m;
    if (e.p >= 1 - 1e-6) { e.c = (e.c + e.dx + COLS) % COLS; e.r += e.dy; e.p = 0; if (e.onTile) e.onTile(); const d = choose(e); if (d) { e.dx = d[0]; e.dy = d[1]; } if (blocked(e.c + e.dx, e.r + e.dy)) { e.dx = 0; e.dy = 0; return; } }
  }
}
const pacChoose = (e) => { const w = e.want; if (w && !blocked(e.c + w[0], e.r + w[1])) return w; if ((e.dx || e.dy) && !blocked(e.c + e.dx, e.r + e.dy)) return [e.dx, e.dy]; return null; };
function ghostChoose(g) {
  const opts = DIRS.filter(([dx, dy]) => !blocked(g.c + dx, g.r + dy) && !(dx === -g.dx && dy === -g.dy));
  const list = opts.length ? opts : DIRS.filter(([dx, dy]) => !blocked(g.c + dx, g.r + dy));
  if (!list.length) return null;
  if (g.scared) return list[rand(list.length)];
  let tx = pac.c, ty = pac.r;
  if (scatter) { tx = CORNERS[g.i][0]; ty = CORNERS[g.i][1]; }
  else if (g.i === 1) { tx = pac.c + pac.dx * 4; ty = pac.r + pac.dy * 4; }
  else if (g.i === 2) { const b = ghosts[0]; tx = pac.c * 2 - b.c; ty = pac.r * 2 - b.r; }
  else if (g.i === 3 && Math.hypot(pac.c - g.c, pac.r - g.r) < 7) { tx = CORNERS[3][0]; ty = CORNERS[3][1]; }
  let best = list[0], bd = 1e9; for (const d of list) { const v = Math.hypot(g.c + d[0] - tx, g.r + d[1] - ty); if (v < bd) { bd = v; best = d; } }
  return best;
}
pac = null;
const setWant = (d) => { if (state !== "play" || !pac) return; pac.want = d; if (pac.p > 0 && d[0] === -pac.dx && d[1] === -pac.dy) { pac.c = (pac.c + pac.dx + COLS) % COLS; pac.r += pac.dy; pac.p = 1 - pac.p; pac.dx = d[0]; pac.dy = d[1]; } };
const DK = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
addEventListener("keydown", (e) => { const k = { ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down", ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" }[e.key]; if (k) { e.preventDefault(); setWant(DK[k]); } });
onSwipe(ui.stage, (k) => setWant(DK[k]));
$$("[data-dir]").forEach((b) => b.addEventListener("pointerdown", (e) => { e.preventDefault(); setWant(DK[b.dataset.dir]); }));
const posOf = (e) => ({ x: (e.c + e.dx * e.p) * S + S / 2, y: (e.r + e.dy * e.p) * S + S / 2 });
function update(dt) {
  tm += dt;
  if (readyT > 0) { readyT -= dt; return; }
  modeT += dt; const cycle = scatter ? 6 : 20; if (modeT > cycle) { modeT = 0; scatter = !scatter; }
  if (fright > 0) { fright -= dt; if (fright <= 0) for (const g of ghosts) g.scared = false; }
  pac.onTile = eat; step(pac, pac.sp * dt, pacChoose);
  for (const g of ghosts) {
    if (g.homeT > 0) { g.homeT -= dt; continue; }
    if (g.dead) { g.dead = false; g.scared = false; g.c = 9; g.r = 7; g.p = 0; g.dx = 1; g.dy = 0; }
    const sp = g.scared ? 4.2 : (g.r === 9 && (g.c < 4 || g.c > 14)) ? 4 : 6.4 + level * 0.3;
    step(g, sp * dt, ghostChoose);
    const a = posOf(pac), b = posOf(g);
    if (Math.hypot(a.x - b.x, a.y - b.y) < S * 0.7) {
      if (g.scared) { chain++; const pts = 200 * Math.pow(2, chain - 1); score += pts; setScore(score); burst(b.x, b.y, g.color, 18, 3); beep(900, 0.15, "triangle"); g.dead = true; g.homeT = 3; g.scared = false; }
      else { lives--; vibrate(150); beep(140, 0.5, "sawtooth", 0.05); burst(a.x, a.y, "#facc15", 30, 4); if (lives <= 0) { gameOver(score, "Te atraparon los fantasmas 👻"); return; } resetActors(); return; }
    }
  }
}
const walls = document.createElement("canvas");
function paintWalls() {
  walls.width = W * 2; walls.height = ROWS * S * 2; const g = walls.getContext("2d"); g.scale(2, 2);
  g.strokeStyle = "#3b82f6"; g.lineWidth = 2.5; g.shadowBlur = 8; g.shadowColor = "#3b82f6"; g.lineCap = "round";
  const w = (c, r) => r >= 0 && r < ROWS && c >= 0 && c < COLS && MAP[r][c] === "#";
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (MAP[r][c] === "-") { g.strokeStyle = "#f9a8d4"; g.beginPath(); g.moveTo(c * S, r * S + S / 2); g.lineTo(c * S + S, r * S + S / 2); g.stroke(); g.strokeStyle = "#3b82f6"; continue; }
    if (!w(c, r)) continue; const x = c * S, y = r * S, i = 5;
    g.fillStyle = "#0b1a4a"; g.fillRect(x, y, S, S);
    g.beginPath();
    if (!w(c, r - 1)) { g.moveTo(x, y + i); g.lineTo(x + S, y + i); }
    if (!w(c, r + 1)) { g.moveTo(x, y + S - i); g.lineTo(x + S, y + S - i); }
    if (!w(c - 1, r)) { g.moveTo(x + i, y); g.lineTo(x + i, y + S); }
    if (!w(c + 1, r)) { g.moveTo(x + S - i, y); g.lineTo(x + S - i, y + S); }
    g.stroke();
  }
}
paintWalls();
function drawGhost(g) {
  if (g.homeT > 0 && g.dead) return;
  const p = g.homeT > 0 ? { x: (8 + (g.i % 3)) * S + S / 2, y: 9 * S + S / 2 + Math.sin(tm * 6 + g.i) * 2 } : posOf(g), x = p.x, y = p.y, r = S * 0.46;
  const blink = g.scared && fright < 2 && Math.floor(tm * 8) % 2;
  ctx.fillStyle = g.scared ? (blink ? "#f8fafc" : "#1d4ed8") : g.color;
  ctx.beginPath(); ctx.arc(x, y - 1, r, Math.PI, 0); ctx.lineTo(x + r, y + r);
  for (let i = 0; i < 4; i++) { const xx = x + r - (i + 0.5) * (r / 2); ctx.lineTo(xx, y + r - (i % 2 ? 0 : 4) + Math.sin(tm * 14) * 1.2); }
  ctx.lineTo(x - r, y + r); ctx.closePath(); ctx.fill();
  if (g.scared) { ctx.fillStyle = blink ? "#ef4444" : "#fde68a"; ctx.fillRect(x - 4, y - 3, 2, 3); ctx.fillRect(x + 2, y - 3, 2, 3); return; }
  for (const s of [-1, 1]) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x + s * 3.5, y - 2, 3, 0, 7); ctx.fill(); ctx.fillStyle = "#1e3a8a"; ctx.beginPath(); ctx.arc(x + s * 3.5 + g.dx * 1.4, y - 2 + g.dy * 1.4, 1.5, 0, 7); ctx.fill(); }
}
function draw() {
  ctx.fillStyle = "#020617"; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(walls, 0, 0, W, ROWS * S);
  if (!grid) return;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const ch = grid[r][c]; if (ch === ".") { ctx.fillStyle = "#fde68a"; ctx.fillRect(c * S + S / 2 - 1.5, r * S + S / 2 - 1.5, 3, 3); } else if (ch === "o") { ctx.fillStyle = "#fde68a"; ctx.beginPath(); ctx.arc(c * S + S / 2, r * S + S / 2, 4.5 + Math.sin(tm * 8) * 1.2, 0, 7); ctx.fill(); } }
  if (pac) { const p = posOf(pac), m = (Math.sin(tm * 18) + 1) / 2 * 0.35 + 0.05, a = Math.atan2(pac.dy || (pac.dx ? 0 : pac.want[1]), pac.dx || (pac.dy ? 0 : pac.want[0])); ctx.fillStyle = "#facc15"; ctx.shadowBlur = 10; ctx.shadowColor = "#facc15"; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.arc(p.x, p.y, S * 0.46, a + m * Math.PI, a - m * Math.PI + Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; }
  if (ghosts) for (const g of ghosts) drawGhost(g);
  drawParts(ctx);
  ctx.fillStyle = "#facc15"; for (let i = 0; i < lives; i++) { ctx.beginPath(); ctx.moveTo(16 + i * 22, ROWS * S + 15); ctx.arc(16 + i * 22, ROWS * S + 15, 7, 0.6, Math.PI * 2 - 0.6); ctx.fill(); }
  if (state === "play" && readyT > 0) { ctx.fillStyle = "#facc15"; ctx.font = "bold 16px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("¡LISTO!", W / 2, 11 * S + S / 2); }
}
start();
let last = 0;
function loop(now) { const dt = Math.min(0.04, (now - (last || now)) / 1000); last = now; if (state === "play") update(dt); draw(); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
`;

export const ASTEROIDES_JS = String.raw`
const cv = $("[data-canvas]"), W = 480, H = 640, ctx = setupCanvas(cv, W, H);
let ship, bullets = [], rocks = [], lives = 3, wave = 0, score = 0, fireT = 0, inv = 0, tm = 0, msg = "", msgT = 0;
const hold = {};
const stars = Array.from({ length: 110 }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random() * 1.5 + 0.3 }));
addEventListener("keydown", (e) => { const k = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowUp: "up", w: "up", W: "up", " ": "fire" }[e.key]; if (k) { hold[k] = true; if (state === "play") e.preventDefault(); } });
addEventListener("keyup", (e) => { const k = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowUp: "up", w: "up", W: "up", " ": "fire" }[e.key]; if (k) hold[k] = false; });
$$("[data-hold]").forEach((b) => { const on = (e) => { e.preventDefault(); hold[b.dataset.hold] = true; }, off = () => { hold[b.dataset.hold] = false; }; b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointerleave", off); b.addEventListener("pointercancel", off); });
function rock(x, y, r) { const n = 10 + rand(4), pts = Array.from({ length: n }, () => 0.72 + Math.random() * 0.38); const a = Math.random() * Math.PI * 2, sp = (70 + Math.random() * 60) * (48 / r) ** 0.45 * (1 + wave * 0.05); return { x, y, r, pts, rot: 0, va: (Math.random() - 0.5) * 1.6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp }; }
function nextWave() { wave++; setLevel(wave); for (let i = 0; i < 2 + wave; i++) { let x, y; do { x = Math.random() * W; y = Math.random() * H; } while (Math.hypot(x - ship.x, y - ship.y) < 170); rocks.push(rock(x, y, 48)); } msg = "Oleada " + wave; msgT = 1.6; }
function start() { ship = { x: W / 2, y: H / 2, a: -Math.PI / 2, vx: 0, vy: 0 }; bullets = []; rocks = []; lives = 3; wave = 0; score = 0; inv = 2; setScore(0); nextWave(); }
const wrap = (o) => { if (o.x < -30) o.x += W + 60; if (o.x > W + 30) o.x -= W + 60; if (o.y < -30) o.y += H + 60; if (o.y > H + 30) o.y -= H + 60; };
function update(dt) {
  tm += dt; if (msgT > 0) msgT -= dt; inv = Math.max(0, inv - dt);
  if (hold.left) ship.a -= 4.6 * dt; if (hold.right) ship.a += 4.6 * dt;
  if (hold.up) { ship.vx += Math.cos(ship.a) * 360 * dt; ship.vy += Math.sin(ship.a) * 360 * dt; if (Math.random() < 0.6) parts.push({ x: ship.x - Math.cos(ship.a) * 14, y: ship.y - Math.sin(ship.a) * 14, vx: -Math.cos(ship.a) * 3 + (Math.random() - 0.5), vy: -Math.sin(ship.a) * 3 + (Math.random() - 0.5), life: 0.6, color: Math.random() < 0.5 ? "#f97316" : "#facc15", r: 2 }); }
  const f = Math.pow(0.45, dt); ship.vx *= f; ship.vy *= f; ship.x += ship.vx * dt; ship.y += ship.vy * dt; wrap(ship);
  fireT -= dt; if (hold.fire && fireT <= 0) { fireT = 0.17; bullets.push({ x: ship.x + Math.cos(ship.a) * 16, y: ship.y + Math.sin(ship.a) * 16, vx: Math.cos(ship.a) * 560 + ship.vx, vy: Math.sin(ship.a) * 560 + ship.vy, life: 0.9 }); beep(880, 0.03, "square", 0.02); }
  for (const b of bullets) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; wrap(b); }
  for (const r of rocks) { r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.va * dt; wrap(r); }
  const born = [];
  for (const r of rocks) for (const b of bullets) { if (b.life > 0 && !r.dead && Math.hypot(b.x - r.x, b.y - r.y) < r.r * 0.9) { b.life = 0; r.dead = true; score += r.r > 40 ? 20 : r.r > 20 ? 50 : 100; setScore(score); burst(r.x, r.y, "#cbd5e1", r.r > 40 ? 24 : 12, 3); beep(r.r > 40 ? 110 : 180, 0.12, "sawtooth", 0.035); if (r.r > 16) { const nr = r.r > 40 ? 26 : 14; born.push(rock(r.x, r.y, nr), rock(r.x, r.y, nr)); } } }
  rocks = rocks.filter((r) => !r.dead).concat(born); bullets = bullets.filter((b) => b.life > 0);
  if (inv <= 0) for (const r of rocks) if (Math.hypot(r.x - ship.x, r.y - ship.y) < r.r * 0.85 + 10) { lives--; vibrate(160); burst(ship.x, ship.y, C.primary, 40, 5); beep(90, 0.5, "sawtooth", 0.06); if (lives <= 0) { gameOver(score, "Tu nave fue destruida 💥"); return; } ship = { x: W / 2, y: H / 2, a: -Math.PI / 2, vx: 0, vy: 0 }; inv = 2.5; msg = "Vidas: " + lives; msgT = 1.2; break; }
  if (!rocks.length) { score += 250 * wave; setScore(score); nextWave(); }
}
function draw() {
  ctx.fillStyle = "#030712"; ctx.fillRect(0, 0, W, H);
  for (const s of stars) { s.y += s.z * 0.3; if (s.y > H) s.y = 0; ctx.fillStyle = "rgba(255,255,255," + s.z * 0.5 + ")"; ctx.fillRect(s.x, s.y, s.z, s.z); }
  ctx.lineWidth = 2; ctx.shadowBlur = 10;
  for (const r of rocks) { ctx.strokeStyle = "#cbd5e1"; ctx.shadowColor = "#94a3b8"; ctx.beginPath(); r.pts.forEach((k, i) => { const a = r.rot + i / r.pts.length * Math.PI * 2; const x = r.x + Math.cos(a) * r.r * k, y = r.y + Math.sin(a) * r.r * k; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.fillStyle = "#1e293b"; ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = "#fde047"; ctx.shadowColor = "#fde047"; for (const b of bullets) { ctx.beginPath(); ctx.arc(b.x, b.y, 2.6, 0, 7); ctx.fill(); }
  if (ship && (inv <= 0 || Math.floor(tm * 10) % 2)) { ctx.save(); ctx.translate(ship.x, ship.y); ctx.rotate(ship.a); ctx.strokeStyle = C.primary || "#22d3ee"; ctx.shadowColor = C.primary || "#22d3ee"; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-11, -10); ctx.lineTo(-6, 0); ctx.lineTo(-11, 10); ctx.closePath(); ctx.fillStyle = "#0f172a"; ctx.fill(); ctx.stroke(); if (hold.up) { ctx.strokeStyle = "#f97316"; ctx.beginPath(); ctx.moveTo(-7, -5); ctx.lineTo(-16 - Math.random() * 8, 0); ctx.lineTo(-7, 5); ctx.stroke(); } ctx.restore(); }
  ctx.shadowBlur = 0; ctx.lineWidth = 1;
  drawParts(ctx);
  ctx.fillStyle = "#fff"; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText("🚀".repeat(Math.max(0, lives)), 12, 20);
  if (msgT > 0) { ctx.globalAlpha = Math.min(1, msgT); ctx.fillStyle = "#fff"; ctx.font = "900 28px sans-serif"; ctx.textAlign = "center"; ctx.fillText(msg, W / 2, H / 2 - 80); ctx.globalAlpha = 1; }
}
ship = { x: W / 2, y: H / 2, a: -Math.PI / 2, vx: 0, vy: 0 };
let last = 0;
function loop(now) { const dt = Math.min(0.04, (now - (last || now)) / 1000); last = now; if (state === "play") update(dt); draw(); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
`;

export const BASKET_JS = String.raw`
const cv = $("[data-canvas]"), W = 420, H = 640, ctx = setupCanvas(cv, W, H);
const G = 1500, BR = 19, RIM = 36;
let ball, hoop, score = 0, level = 1, timeLeft = 45, streak = 0, aim = null, msg = "", msgT = 0, tm = 0, netT = 0, baskets = 0;
function newBall() { ball = { x: 80 + Math.random() * 260, y: H - 80, vx: 0, vy: 0, fly: false, touched: false, rot: 0, t: 0, scored: false }; }
function start() { score = 0; level = 1; timeLeft = 45; streak = 0; baskets = 0; hoop = { x: W / 2, y: 210, vx: 0 }; newBall(); setScore(0); setLevel(1); msg = "Arrastra hacia atrás y suelta 🏀"; msgT = 2.2; }
cv.addEventListener("pointerdown", (e) => { e.preventDefault(); if (state !== "play" || ball.fly) return; const p = toWorld(cv, W, H, e); if (Math.hypot(p.x - ball.x, p.y - ball.y) < 90) { aim = { sx: p.x, sy: p.y, x: p.x, y: p.y }; cv.setPointerCapture(e.pointerId); } });
cv.addEventListener("pointermove", (e) => { if (aim) { const p = toWorld(cv, W, H, e); aim.x = p.x; aim.y = p.y; } });
const vel = () => { const dx = aim.sx - aim.x, dy = aim.sy - aim.y, k = 7.6; let vx = dx * k, vy = dy * k; const m = Math.hypot(vx, vy); if (m > 1350) { vx *= 1350 / m; vy *= 1350 / m; } return [vx, vy]; };
addEventListener("pointerup", () => { if (!aim) return; const [vx, vy] = vel(); if (vy < -200) { ball.vx = vx; ball.vy = vy; ball.fly = true; beep(300, 0.06, "triangle"); } aim = null; });
function rimHit(rx, ry) { const dx = ball.x - rx, dy = ball.y - ry, d = Math.hypot(dx, dy), min = BR + 4; if (d < min && d > 0) { const nx = dx / d, ny = dy / d; ball.x = rx + nx * min; ball.y = ry + ny * min; const vn = ball.vx * nx + ball.vy * ny; if (vn < 0) { ball.vx -= 1.6 * vn * nx; ball.vy -= 1.6 * vn * ny; ball.vx *= 0.85; ball.vy *= 0.85; } ball.touched = true; beep(220, 0.04, "square", 0.025); } }
function update(dt) {
  tm += dt; if (msgT > 0) msgT -= dt; netT = Math.max(0, netT - dt);
  timeLeft -= dt; if (timeLeft <= 0) { timeLeft = 0; gameOver(score, baskets + " canastas 🏀"); return; }
  if (level >= 2) { const sp = 60 + level * 25; if (!hoop.vx) hoop.vx = sp; hoop.x += hoop.vx * dt; if (hoop.x < 90) { hoop.x = 90; hoop.vx = Math.abs(sp); } if (hoop.x > W - 90) { hoop.x = W - 90; hoop.vx = -Math.abs(sp); } }
  if (!ball.fly) return;
  const n = 3, h = dt / n;
  for (let i = 0; i < n; i++) {
    const py = ball.y; ball.vy += G * h; ball.x += ball.vx * h; ball.y += ball.vy * h; ball.rot += ball.vx * h * 0.04;
    rimHit(hoop.x - RIM, hoop.y); rimHit(hoop.x + RIM, hoop.y);
    const bx = hoop.x + RIM + 14; if (ball.y < hoop.y + 6 && ball.y > hoop.y - 96 && Math.abs(ball.x - bx) < BR && ball.vx > 0) { ball.vx = -Math.abs(ball.vx) * 0.6; ball.touched = true; beep(160, 0.05, "square", 0.02); }
    if (!ball.scored && py < hoop.y && ball.y >= hoop.y && Math.abs(ball.x - hoop.x) < RIM - 6 && ball.vy > 0) {
      ball.scored = true; baskets++; streak++; const swish = !ball.touched, pts = (swish ? 3 : 2) * (streak >= 3 ? 2 : 1);
      score += pts; setScore(score); timeLeft = Math.min(60, timeLeft + 2); netT = 0.5;
      msg = (swish ? "¡Swish! +" : "¡Canasta! +") + pts + (streak >= 3 ? " 🔥" : ""); msgT = 1.2; beep(swish ? 1040 : 820, 0.15, "triangle"); vibrate(25); burst(hoop.x, hoop.y + 20, streak >= 3 ? "#f97316" : "#facc15", 22, 3);
      const nl = 1 + Math.floor(baskets / 5); if (nl !== level) { level = nl; setLevel(level); msg = "¡Nivel " + level + "! El aro se mueve"; msgT = 1.6; }
    }
  }
  if (ball.x < BR) { ball.x = BR; ball.vx = Math.abs(ball.vx) * 0.7; } if (ball.x > W - BR) { ball.x = W - BR; ball.vx = -Math.abs(ball.vx) * 0.7; }
  ball.t += dt;
  if (ball.y > H + 60 || ball.t > 4) { if (!ball.scored) streak = 0; newBall(); }
}
function drawBall(x, y, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  const g = ctx.createRadialGradient(-6, -7, 3, 0, 0, BR); g.addColorStop(0, "#fdba74"); g.addColorStop(1, "#c2410c"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, BR, 0, 7); ctx.fill();
  ctx.strokeStyle = "#431407"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-BR, 0); ctx.lineTo(BR, 0); ctx.moveTo(0, -BR); ctx.lineTo(0, BR); ctx.stroke(); ctx.beginPath(); ctx.arc(-BR * 1.15, 0, BR * 0.8, -0.9, 0.9); ctx.stroke(); ctx.beginPath(); ctx.arc(BR * 1.15, 0, BR * 0.8, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
  ctx.restore(); ctx.lineWidth = 1;
}
function draw() {
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#1e1b4b"); bg.addColorStop(1, "#7c2d12"); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffffff08"; for (let i = 0; i < 8; i++) ctx.fillRect(0, H - 150 + i * 20, W, 10);
  ctx.fillStyle = "#b45309"; ctx.fillRect(0, H - 40, W, 40); ctx.strokeStyle = "#fde68a55"; ctx.beginPath(); ctx.arc(W / 2, H - 40, 90, Math.PI, 0); ctx.stroke();
  if (!hoop) return;
  const bx = hoop.x + RIM + 14;
  ctx.fillStyle = "#f8fafc"; rr(ctx, hoop.x - 70, hoop.y - 110, 140, 96, 8); ctx.fill(); ctx.strokeStyle = "#ef4444"; ctx.lineWidth = 3; ctx.strokeRect(hoop.x - 26, hoop.y - 62, 52, 40); ctx.lineWidth = 1;
  ctx.fillStyle = "#94a3b8"; ctx.fillRect(bx - 2, hoop.y - 96, 4, 100);
  ctx.strokeStyle = "#f97316"; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(hoop.x, hoop.y, RIM, 7, 0, Math.PI, 0); ctx.stroke();
  if (ball && ball.y < hoop.y) drawBall(ball.x, ball.y, ball.rot);
  const sway = netT > 0 ? Math.sin(netT * 30) * 4 : 0;
  ctx.strokeStyle = "#f1f5f9cc"; ctx.lineWidth = 1.4; for (let i = 0; i <= 6; i++) { const t = i / 6, x1 = hoop.x - RIM + t * RIM * 2, x2 = hoop.x - RIM * 0.6 + t * RIM * 1.2 + sway; ctx.beginPath(); ctx.moveTo(x1, hoop.y); ctx.lineTo(x2, hoop.y + 44); ctx.stroke(); } for (let j = 1; j <= 3; j++) { const y = hoop.y + j * 13, w = RIM * (1 - j * 0.13); ctx.beginPath(); ctx.moveTo(hoop.x - w + sway * j / 3, y); ctx.lineTo(hoop.x + w + sway * j / 3, y); ctx.stroke(); }
  ctx.strokeStyle = "#f97316"; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(hoop.x, hoop.y, RIM, 7, 0, 0, Math.PI); ctx.stroke(); ctx.lineWidth = 1;
  if (ball && ball.y >= hoop.y) drawBall(ball.x, ball.y, ball.rot);
  if (aim && ball) { const [vx, vy] = vel(); let x = ball.x, y = ball.y, sx = vx, sy = vy; ctx.fillStyle = "#ffffffaa"; for (let i = 0; i < 18; i++) { for (let k = 0; k < 3; k++) { sy += G * 0.012; x += sx * 0.012; y += sy * 0.012; } ctx.globalAlpha = 1 - i / 18; ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; ctx.strokeStyle = "#ffffff55"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(ball.x, ball.y); ctx.lineTo(aim.x, aim.y); ctx.stroke(); ctx.setLineDash([]); }
  drawParts(ctx);
  ctx.fillStyle = "#00000055"; rr(ctx, 12, 12, W - 24, 12, 6); ctx.fill(); ctx.fillStyle = timeLeft < 10 ? "#ef4444" : "#22c55e"; rr(ctx, 12, 12, (W - 24) * Math.min(1, timeLeft / 45), 12, 6); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("⏱ " + Math.ceil(timeLeft) + " s" + (streak >= 3 ? "   🔥 x2" : ""), W / 2, 38);
  if (msgT > 0) { ctx.globalAlpha = Math.min(1, msgT); ctx.fillStyle = "#fff"; ctx.strokeStyle = "#0009"; ctx.lineWidth = 5; ctx.font = "900 26px sans-serif"; ctx.strokeText(msg, W / 2, H / 2 + 40); ctx.fillText(msg, W / 2, H / 2 + 40); ctx.globalAlpha = 1; ctx.lineWidth = 1; }
}
start();
let last = 0;
function loop(now) { const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now; if (state === "play") update(dt); draw(); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
`;

export const BUSCAMINAS_JS = String.raw`
const cv = $("[data-canvas]"), W = 420, H = 470, TOP = 50, ctx = setupCanvas(cv, W, H);
const LEVELS = [[9, 10], [10, 15], [12, 24], [14, 36], [16, 50]];
let N = 9, M = 10, S = W / N, cells = [], first = true, flagMode = false, level = 1, score = 0, opened = 0, flags = 0, timeT = 0, done = false, press = null, tm = 0;
function setup() { const L = LEVELS[Math.min(level - 1, LEVELS.length - 1)]; N = L[0]; M = L[1] + Math.max(0, level - LEVELS.length) * 6; S = W / N; cells = Array.from({ length: N * N }, () => ({ mine: false, n: 0, open: false, flag: false, pop: 0 })); first = true; opened = 0; flags = 0; timeT = 0; done = false; }
function start() { level = 1; score = 0; setScore(0); setLevel(1); setup(); }
const nb = (i) => { const r = Math.floor(i / N), c = i % N, out = []; for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if ((y !== r || x !== c) && y >= 0 && x >= 0 && y < N && x < N) out.push(y * N + x); return out; };
function plant(safe) { const bad = new Set([safe, ...nb(safe)]); let k = 0; while (k < M) { const i = rand(N * N); if (bad.has(i) || cells[i].mine) continue; cells[i].mine = true; k++; } cells.forEach((c, i) => { c.n = nb(i).filter((j) => cells[j].mine).length; }); }
function open(i) {
  const c = cells[i]; if (c.open || c.flag) return;
  if (first) { plant(i); first = false; }
  if (c.mine) { c.open = true; lose(i); return; }
  const stack = [i];
  while (stack.length) { const j = stack.pop(), d = cells[j]; if (d.open || d.flag) continue; d.open = true; d.pop = 1; opened++; score++; if (d.n === 0) for (const k of nb(j)) if (!cells[k].open && !cells[k].mine) stack.push(k); }
  setScore(score); beep(600 + Math.min(500, opened * 3), 0.03, "triangle", 0.02);
  if (opened === N * N - M) win();
}
function chord(i) { const c = cells[i]; if (!c.open || !c.n) return; const around = nb(i); if (around.filter((j) => cells[j].flag).length !== c.n) return; for (const j of around) if (!cells[j].flag && !cells[j].open) open(j); }
function toggleFlag(i) { const c = cells[i]; if (c.open) return; c.flag = !c.flag; flags += c.flag ? 1 : -1; beep(c.flag ? 900 : 400, 0.04, "square", 0.02); vibrate(12); }
function lose(i) { done = true; cells.forEach((c) => { if (c.mine) c.open = true; }); const r = Math.floor(i / N), c = i % N; burst(c * S + S / 2, TOP + r * S + S / 2, "#ef4444", 40, 5); beep(90, 0.6, "sawtooth", 0.06); vibrate(200); ui.stage.classList.add("shake"); setTimeout(() => gameOver(score, "¡Boom! Pisaste una mina 💣"), 700); }
function win() { done = true; const bonus = Math.max(0, Math.round(N * N * level - timeT)); score += bonus; setScore(score); confetti(); beep(1040, 0.3, "triangle"); setTimeout(() => { if (state !== "play") return; level++; setLevel(level); setup(); }, 1400); }
const cellAt = (p) => { if (p.y < TOP) return -1; const c = Math.floor(p.x / S), r = Math.floor((p.y - TOP) / S); return c >= 0 && r >= 0 && c < N && r < N ? r * N + c : -1; };
cv.addEventListener("contextmenu", (e) => e.preventDefault());
cv.addEventListener("pointerdown", (e) => {
  e.preventDefault(); if (state !== "play" || done) return;
  const p = toWorld(cv, W, H, e);
  if (p.y < TOP) { if (p.x > W - 130) { flagMode = !flagMode; beep(700, 0.04); } return; }
  const i = cellAt(p); if (i < 0) return;
  if (e.button === 2) { toggleFlag(i); return; }
  press = { i, t: setTimeout(() => { if (press) { toggleFlag(press.i); press = null; } }, 380) };
});
addEventListener("pointerup", () => { if (!press) return; clearTimeout(press.t); const i = press.i; press = null; if (state !== "play" || done) return; const c = cells[i]; if (c.open) chord(i); else if (flagMode) toggleFlag(i); else open(i); });
cv.addEventListener("pointerleave", () => { if (press) { clearTimeout(press.t); press = null; } });
const NUM = ["", "#2563eb", "#16a34a", "#dc2626", "#7c3aed", "#b45309", "#0891b2", "#111827", "#6b7280"];
function update(dt) { tm += dt; if (!first && !done) timeT += dt; for (const c of cells) c.pop = Math.max(0, c.pop - dt * 4); }
function draw() {
  ctx.fillStyle = C.surface; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.bg; rr(ctx, 6, 6, W - 12, TOP - 12, 10); ctx.fill();
  ctx.fillStyle = C.text; ctx.font = "bold 15px sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText("💣 " + (M - flags) + "   ⏱ " + Math.floor(timeT), 18, TOP / 2);
  ctx.fillStyle = flagMode ? C.primary : C.surface; rr(ctx, W - 126, 11, 114, 28, 14); ctx.fill(); ctx.fillStyle = flagMode ? "#fff" : C.text; ctx.textAlign = "center"; ctx.fillText(flagMode ? "🚩 Banderas" : "⛏️ Excavar", W - 69, TOP / 2);
  ctx.font = "bold " + Math.floor(S * 0.55) + "px sans-serif";
  cells.forEach((c, i) => {
    const r = Math.floor(i / N), col = i % N, x = col * S, y = TOP + r * S;
    if (!c.open) { ctx.fillStyle = (r + col) % 2 ? C.primary : C.accent; ctx.globalAlpha = press && press.i === i ? 0.7 : 1; rr(ctx, x + 1.5, y + 1.5, S - 3, S - 3, 5); ctx.fill(); ctx.fillStyle = "#ffffff30"; rr(ctx, x + 3, y + 3, S - 6, S * 0.28, 4); ctx.fill(); ctx.globalAlpha = 1; if (c.flag) { ctx.font = Math.floor(S * 0.6) + "px serif"; ctx.textAlign = "center"; ctx.fillText("🚩", x + S / 2, y + S / 2 + 1); ctx.font = "bold " + Math.floor(S * 0.55) + "px sans-serif"; } return; }
    ctx.fillStyle = c.mine ? "#fecaca" : (r + col) % 2 ? "#f1f5f9" : "#e2e8f0"; ctx.fillRect(x + 0.5, y + 0.5, S - 1, S - 1);
    if (c.mine) { ctx.font = Math.floor(S * 0.62) + "px serif"; ctx.textAlign = "center"; ctx.fillText("💣", x + S / 2, y + S / 2 + 1); ctx.font = "bold " + Math.floor(S * 0.55) + "px sans-serif"; }
    else if (c.n) { ctx.fillStyle = NUM[c.n]; ctx.textAlign = "center"; ctx.save(); ctx.translate(x + S / 2, y + S / 2 + 1); ctx.scale(1 + c.pop * 0.5, 1 + c.pop * 0.5); ctx.fillText(c.n, 0, 0); ctx.restore(); }
  });
  drawParts(ctx);
}
start();
let last = 0;
function loop(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; if (state === "play") update(dt); draw(); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
`;
