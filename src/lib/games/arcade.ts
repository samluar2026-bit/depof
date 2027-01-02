// Juegos 2D nuevos de Depof: hockey de mesa, defensa de torres, gemas (3 en raya), laberinto, asteroides, básquet y buscaminas.
export const HOCKEY_JS = String.raw`
const cv = $("[data-canvas]"), W = 420, H = 700, ctx = setupCanvas(cv, W, H);
const GOAL = 150, RP = 16, RM = 30, WIN = 7;
let puck, me, ai, sMe = 0, sAi = 0, level = 1, score = 0, serveT = 0, msg = "", msgT = 0, target = { x: W / 2, y: H - 110 }, trail = [];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function serve(toAi) { puck = { x: W / 2, y: toAi ? H / 2 - 70 : H / 2 + 70, vx: 0, vy: 0 }; serveT = 0.7; trail = []; }
function start() { me = { x: W / 2, y: H - 110, vx: 0, vy: 0 }; ai = { x: W / 2, y: 110, vx: 0, vy: 0 }; sMe = 0; sAi = 0; score = 0; level = 1; setScore(0); setLevel(1); serve(false); msg = "Primero en llegar a " + WIN + " goles"; msgT = 2; }
const aim = (e) => { if (state === "play") target = toWorld(cv, W, H, e); };
cv.addEventListener("pointerdown", (e) => { e.preventDefault(); aim(e); cv.setPointerCapture(e.pointerId); });
cv.addEventListener("pointermove", aim);
const keys = {}; addEventListener("keydown", (e) => { keys[e.key] = true; }); addEventListener("keyup", (e) => { keys[e.key] = false; });
function moveM(m, tx, ty, max, dt) { const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy); const st = Math.min(d, max * dt); m.vx = d ? dx / d * st / dt : 0; m.vy = d ? dy / d * st / dt : 0; m.x += m.vx * dt; m.y += m.vy * dt; }
function hit(m) {
  const dx = puck.x - m.x, dy = puck.y - m.y, d = Math.hypot(dx, dy);
  if (d >= RP + RM || d === 0) return;
  const nx = dx / d, ny = dy / d; puck.x = m.x + nx * (RP + RM); puck.y = m.y + ny * (RP + RM);
  const rel = (puck.vx - m.vx) * nx + (puck.vy - m.vy) * ny;
  if (rel < 0) { puck.vx -= 1.85 * rel * nx; puck.vy -= 1.85 * rel * ny; beep(420 + Math.min(500, Math.abs(rel)), 0.03, "square", 0.03); burst(puck.x, puck.y, "#e0f2fe", 5, 2); }
  const sp = Math.hypot(puck.vx, puck.vy); if (sp > 1500) { puck.vx *= 1500 / sp; puck.vy *= 1500 / sp; }
}
function goal(mine) {
  if (mine) { sMe++; score += 100 * level; setScore(score); msg = "¡GOOOL! 🎉"; beep(880, 0.25, "triangle"); confettiLite(); }
  else { sAi++; msg = "Gol de la máquina 😬"; beep(160, 0.3, "sawtooth", 0.04); vibrate(80); }
  msgT = 1.4;
  if (sMe >= WIN) { level++; setLevel(level); score += 300; setScore(score); sMe = 0; sAi = 0; msg = "¡Ganaste! Nivel " + level + " 🏆"; msgT = 2.2; confetti(); }
  else if (sAi >= WIN) { gameOver(score, "La máquina ganó " + WIN + "-" + sMe); return; }
  serve(mine);
}
const confettiLite = () => { burst(W / 2, 40, "#facc15", 30, 5); burst(W / 2, 40, C.primary, 20, 4); };
function update(dt) {
  if (msgT > 0) msgT -= dt;
  if (keys.ArrowLeft || keys.a) target.x -= 520 * dt; if (keys.ArrowRight || keys.d) target.x += 520 * dt; if (keys.ArrowUp || keys.w) target.y -= 520 * dt; if (keys.ArrowDown || keys.s) target.y += 520 * dt;
  target.x = clamp(target.x, RM + 8, W - RM - 8); target.y = clamp(target.y, H / 2 + RM, H - RM - 8);
  moveM(me, target.x, target.y, 1700, dt);
  const aiMax = 330 + level * 70;
  let tx, ty;
  if (puck.y < H / 2 + 20 && !(puck.vy < -60 && puck.y < ai.y)) { tx = puck.x + (puck.x - W / 2) * 0.15; ty = puck.y - 24; }
  else { tx = W / 2 + (puck.x - W / 2) * 0.45; ty = 92; }
  moveM(ai, clamp(tx, RM + 8, W - RM - 8), clamp(ty, RM + 8, H / 2 - RM), aiMax, dt);
  if (serveT > 0) { serveT -= dt; hit(me); hit(ai); return; }
  const n = 4, h = dt / n;
  for (let i = 0; i < n; i++) {
    puck.x += puck.vx * h; puck.y += puck.vy * h;
    if (puck.x < RP) { puck.x = RP; puck.vx = Math.abs(puck.vx) * 0.92; beep(300, 0.02, "square", 0.02); }
    if (puck.x > W - RP) { puck.x = W - RP; puck.vx = -Math.abs(puck.vx) * 0.92; beep(300, 0.02, "square", 0.02); }
    const inGoal = Math.abs(puck.x - W / 2) < GOAL / 2 - RP * 0.3;
    if (puck.y < RP && !inGoal) { puck.y = RP; puck.vy = Math.abs(puck.vy) * 0.92; }
    if (puck.y > H - RP && !inGoal) { puck.y = H - RP; puck.vy = -Math.abs(puck.vy) * 0.92; }
    if (puck.y < -RP) { goal(true); return; }
    if (puck.y > H + RP) { goal(false); return; }
    hit(me); hit(ai);
  }
  const f = Math.pow(0.55, dt); puck.vx *= f; puck.vy *= f;
  trail.push({ x: puck.x, y: puck.y }); if (trail.length > 12) trail.shift();
}
function mallet(m, color) {
  ctx.fillStyle = "#0000002e"; ctx.beginPath(); ctx.arc(m.x + 4, m.y + 6, RM, 0, 7); ctx.fill();
  const g = ctx.createRadialGradient(m.x - 8, m.y - 10, 4, m.x, m.y, RM); g.addColorStop(0, "#ffffff"); g.addColorStop(0.25, color); g.addColorStop(1, "#00000088");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(m.x, m.y, RM, 0, 7); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(m.x, m.y, RM * 0.45, 0, 7); ctx.fill(); ctx.strokeStyle = "#ffffff88"; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
}
function draw() {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#e0f2fe"); g.addColorStop(0.5, "#f8fafc"); g.addColorStop(1, "#e0f2fe"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#ef444488"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
  ctx.strokeStyle = "#3b82f688"; ctx.beginPath(); ctx.arc(W / 2, H / 2, 60, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, 0, 90, 0, Math.PI); ctx.stroke(); ctx.beginPath(); ctx.arc(W / 2, H, 90, Math.PI, 0); ctx.stroke(); ctx.lineWidth = 1;
  ctx.fillStyle = "#0f172a"; rr(ctx, W / 2 - GOAL / 2, -8, GOAL, 16, 6); ctx.fill(); rr(ctx, W / 2 - GOAL / 2, H - 8, GOAL, 16, 6); ctx.fill();
  ctx.fillStyle = "#0f172a14"; ctx.font = "900 120px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(sAi, W / 2, H / 4); ctx.fillText(sMe, W / 2, H * 0.75);
  if (puck) { trail.forEach((p, i) => { ctx.globalAlpha = i / trail.length * 0.3; ctx.fillStyle = C.primary; ctx.beginPath(); ctx.arc(p.x, p.y, RP * (i / trail.length), 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
    ctx.fillStyle = "#00000030"; ctx.beginPath(); ctx.arc(puck.x + 3, puck.y + 4, RP, 0, 7); ctx.fill(); ctx.fillStyle = "#111827"; ctx.beginPath(); ctx.arc(puck.x, puck.y, RP, 0, 7); ctx.fill(); ctx.strokeStyle = "#facc15"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(puck.x, puck.y, RP - 5, 0, 7); ctx.stroke(); ctx.lineWidth = 1; }
  if (ai) mallet(ai, "#ef4444"); if (me) mallet(me, C.primary || "#3b82f6");
  drawParts(ctx);
  if (msgT > 0) { ctx.globalAlpha = Math.min(1, msgT); ctx.fillStyle = "#000b"; rr(ctx, 40, H / 2 - 26, W - 80, 52, 14); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "bold 20px sans-serif"; ctx.fillText(msg, W / 2, H / 2); ctx.globalAlpha = 1; }
}
start();
let last = 0;
function loop(now) { const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now; if (state === "play") update(dt); draw(); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
`;

export const TORRES_JS = String.raw`
const cv = $("[data-canvas]"), W = 720, H = 480, ctx = setupCanvas(cv, W, H), S = 40, TOP = 40, COLS = 18, ROWS = 11;
const WP = [[-1, 2], [4, 2], [4, 7], [9, 7], [9, 3], [14, 3], [14, 8], [19, 8]];
const pts = WP.map(([c, r]) => ({ x: c * S + S / 2, y: TOP + r * S + S / 2 }));
const segs = []; let total = 0; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); segs.push({ a: pts[i - 1], b: pts[i], l, s: total }); total += l; }
const onPath = new Set(); for (let i = 1; i < WP.length; i++) { const [c1, r1] = WP[i - 1], [c2, r2] = WP[i]; for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) onPath.add(c + "," + r); }
const posAt = (d) => { for (const s of segs) if (d <= s.s + s.l) { const k = (d - s.s) / s.l; return { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.y + (s.b.y - s.a.y) * k }; } return pts[pts.length - 1]; };
const TYPES = {
  flecha: { n: "Arquero", e: "🏹", cost: 50, range: 110, rate: 0.55, dmg: 14, color: "#fbbf24" },
  canon: { n: "Cañón", e: "💣", cost: 90, range: 100, rate: 1.3, dmg: 34, splash: 46, color: "#f97316" },
  hielo: { n: "Hielo", e: "❄️", cost: 70, range: 95, rate: 0.9, dmg: 6, slow: 1.6, color: "#7dd3fc" },
  laser: { n: "Láser", e: "🔮", cost: 150, range: 140, rate: 0.12, dmg: 5, color: "#e879f9" },
};
const KEYS = Object.keys(TYPES);
const FOES = { normal: { e: "👾", hp: 1, spd: 46, gold: 6 }, rapido: { e: "🦇", hp: 0.55, spd: 88, gold: 5 }, tanque: { e: "🐢", hp: 3.2, spd: 30, gold: 14 }, jefe: { e: "👹", hp: 14, spd: 26, gold: 80 } };
let towers = [], foes = [], shots = [], beams = [], money = 0, lives = 0, wave = 0, toSpawn = 0, spawnT = 0, breakT = 0, pick = "flecha", selT = null, score = 0, msg = "", msgT = 0, tm = 0, fast = 1, hover = null;
function start() { towers = []; foes = []; shots = []; beams = []; money = 170; lives = 20; wave = 0; toSpawn = 0; breakT = 2.5; pick = "flecha"; selT = null; score = 0; fast = 1; setScore(0); setLevel(1); msg = "Coloca torres junto al camino 🏹"; msgT = 2.5; }
function nextWave() { wave++; setLevel(wave); toSpawn = 6 + wave * 2; spawnT = 0; msg = wave % 5 === 0 ? "¡Oleada " + wave + ": viene el JEFE! 👹" : "Oleada " + wave; msgT = 2; beep(440, 0.2, "sawtooth", 0.03); }
function spawnFoe() {
  let kind = "normal"; const r = Math.random();
  if (wave % 5 === 0 && toSpawn === 1) kind = "jefe"; else if (wave >= 2 && r < 0.3) kind = "rapido"; else if (wave >= 3 && r > 0.78) kind = "tanque";
  const f = FOES[kind], hp = 32 * Math.pow(1.19, wave - 1) * f.hp;
  foes.push({ kind, e: f.e, d: 0, hp, max: hp, spd: f.spd * (1 + wave * 0.012), gold: f.gold + Math.floor(wave / 3), slowT: 0, x: pts[0].x, y: pts[0].y });
}
const upCost = (t) => Math.round(TYPES[t.k].cost * 0.7 * t.lvl);
const range = (t) => TYPES[t.k].range * (1 + (t.lvl - 1) * 0.12);
const panel = () => selT ? { x: Math.min(W - 170, Math.max(10, selT.x - 80)), y: selT.y - 78 < TOP ? selT.y + 26 : selT.y - 78 } : null;
cv.addEventListener("pointerdown", (e) => {
  e.preventDefault(); if (state !== "play") return;
  const p = toWorld(cv, W, H, e);
  if (selT) { const pn = panel(); if (p.x >= pn.x && p.x <= pn.x + 160 && p.y >= pn.y && p.y <= pn.y + 52) {
    if (p.x < pn.x + 100) { if (selT.lvl >= 3) { msg = "Ya está al máximo ⭐⭐⭐"; msgT = 1; } else if (money >= upCost(selT)) { money -= upCost(selT); selT.lvl++; beep(900, 0.12, "triangle"); burst(selT.x, selT.y, "#facc15", 18, 3); } else { msg = "Te falta oro 💰"; msgT = 1; beep(150, 0.1); } }
    else { money += Math.round(TYPES[selT.k].cost * 0.6 * selT.lvl); towers = towers.filter((t) => t !== selT); selT = null; beep(300, 0.1); }
    return; } }
  if (p.y < TOP) { const i = Math.floor((p.x - 8) / 118); if (i >= 0 && i < KEYS.length) { pick = KEYS[i]; selT = null; beep(620, 0.04); } else if (p.x > 600) { fast = fast === 1 ? 2 : 1; beep(700, 0.05); } return; }
  const c = Math.floor(p.x / S), r = Math.floor((p.y - TOP) / S); if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return;
  const here = towers.find((t) => t.c === c && t.r === r);
  if (here) { selT = selT === here ? null : here; return; }
  selT = null;
  if (onPath.has(c + "," + r)) { msg = "No puedes construir en el camino"; msgT = 1; beep(150, 0.08); return; }
  const k = TYPES[pick]; if (money < k.cost) { msg = "Te falta oro 💰"; msgT = 1; beep(150, 0.1); return; }
  money -= k.cost; towers.push({ k: pick, c, r, x: c * S + S / 2, y: TOP + r * S + S / 2, lvl: 1, cd: 0, ang: 0 }); beep(700, 0.08, "triangle"); burst(c * S + S / 2, TOP + r * S + S / 2, k.color, 12, 2);
});
cv.addEventListener("pointermove", (e) => { hover = toWorld(cv, W, H, e); });
addEventListener("keydown", (e) => { const n = +e.key; if (n >= 1 && n <= 4) { pick = KEYS[n - 1]; selT = null; } });
function hurt(f, d) { if (f.hp <= 0) return; f.hp -= d; if (f.hp <= 0) { money += f.gold; score += f.gold * 3; setScore(score); burst(f.x, f.y, "#a3e635", 14, 3); beep(260, 0.06, "triangle"); } }
function update(dt) {
  tm += dt; if (msgT > 0) msgT -= dt;
  if (toSpawn === 0 && foes.length === 0) { breakT -= dt; if (breakT <= 0) { if (wave > 0) { const b = 20 + wave * 5; money += b; msg = "Oleada superada +" + b + " 💰"; msgT = 1.5; } nextWave(); breakT = 4; } }
  if (toSpawn > 0 && (spawnT -= dt) <= 0) { spawnFoe(); toSpawn--; spawnT = Math.max(0.35, 1.1 - wave * 0.03); }
  for (const f of foes) { f.slowT = Math.max(0, f.slowT - dt); f.d += f.spd * (f.slowT > 0 ? 0.5 : 1) * dt; const p = posAt(f.d); f.x = p.x; f.y = p.y; if (f.d >= total) { f.hp = 0; f.escaped = true; lives -= f.kind === "jefe" ? 5 : 1; vibrate(60); beep(120, 0.2, "sawtooth", 0.04); } }
  if (lives <= 0) { lives = 0; gameOver(score, "Invadieron tu reino en la oleada " + wave + " 🏰"); return; }
  for (const t of towers) {
    const k = TYPES[t.k]; t.cd -= dt; const rg = range(t);
    let best = null; for (const f of foes) if (f.hp > 0 && Math.hypot(f.x - t.x, f.y - t.y) < rg && (!best || f.d > best.d)) best = f;
    if (!best) continue; t.ang = Math.atan2(best.y - t.y, best.x - t.x);
    if (t.cd > 0) continue; t.cd = k.rate / (1 + (t.lvl - 1) * 0.25);
    const dmg = k.dmg * (1 + (t.lvl - 1) * 0.6);
    if (t.k === "laser") { hurt(best, dmg); beams.push({ x1: t.x, y1: t.y, x2: best.x, y2: best.y, life: 0.08 }); }
    else { shots.push({ x: t.x, y: t.y, f: best, k: t.k, dmg, splash: k.splash, slow: k.slow, color: k.color }); beep(t.k === "canon" ? 140 : 760, 0.03, "square", 0.015); }
  }
  for (const s of shots) {
    const dx = s.f.x - s.x, dy = s.f.y - s.y, d = Math.hypot(dx, dy), st = 440 * dt;
    if (d <= st || s.f.hp <= 0) { s.done = true; if (s.f.hp <= 0 && !s.splash) continue;
      if (s.splash) { for (const f of foes) if (Math.hypot(f.x - s.f.x, f.y - s.f.y) < s.splash) hurt(f, s.dmg); burst(s.f.x, s.f.y, "#f97316", 16, 3); }
      else { hurt(s.f, s.dmg); if (s.slow) s.f.slowT = s.slow; } continue; }
    s.x += dx / d * st; s.y += dy / d * st;
  }
  shots = shots.filter((s) => !s.done); foes = foes.filter((f) => f.hp > 0);
  for (const b of beams) b.life -= dt; beams = beams.filter((b) => b.life > 0);
}
const emoji = (e, x, y, size) => { ctx.font = size + "px serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(e, x, y); };
const bg = document.createElement("canvas");
(function paint() { bg.width = W * 2; bg.height = H * 2; const g = bg.getContext("2d"); g.scale(2, 2);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { g.fillStyle = (r + c) % 2 ? "#4d7c0f" : "#558b12"; g.fillRect(c * S, TOP + r * S, S, S); }
  for (const key of onPath) { const [c, r] = key.split(",").map(Number); if (c < 0 || c >= COLS) continue; g.fillStyle = "#c2a06b"; g.fillRect(c * S, TOP + r * S, S, S); g.fillStyle = "#a8875480"; g.fillRect(c * S + 4, TOP + r * S + 4, 6, 6); g.fillRect(c * S + 26, TOP + r * S + 22, 5, 5); }
  for (let i = 0; i < 26; i++) { const c = Math.floor(Math.random() * COLS), r = Math.floor(Math.random() * ROWS); if (!onPath.has(c + "," + r)) { g.font = "16px serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.globalAlpha = 0.5; g.fillText(Math.random() < 0.5 ? "🌿" : "🌼", c * S + 20, TOP + r * S + 20); g.globalAlpha = 1; } }
  g.font = "30px serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("🏰", W - 20, TOP + 8 * S + 20);
})();
function draw() {
  ctx.drawImage(bg, 0, 0, W, H);
  ctx.fillStyle = C.surface || "#111"; ctx.fillRect(0, 0, W, TOP);
  KEYS.forEach((key, i) => { const k = TYPES[key], x = 8 + i * 118, ok = money >= k.cost; ctx.globalAlpha = ok ? 1 : 0.5; ctx.fillStyle = pick === key ? C.primary : C.bg; rr(ctx, x, 4, 112, 32, 9); ctx.fill(); emoji(k.e, x + 16, 20, 18); ctx.fillStyle = pick === key ? "#fff" : C.text; ctx.font = "bold 12px sans-serif"; ctx.textAlign = "left"; ctx.fillText(k.n + " · " + k.cost, x + 30, 21); ctx.globalAlpha = 1; });
  ctx.fillStyle = C.text; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "left"; ctx.fillText("💰" + money + "  ❤️" + lives, 482, 21);
  ctx.fillStyle = fast === 2 ? C.accent : C.bg; rr(ctx, 640, 4, 74, 32, 9); ctx.fill(); ctx.fillStyle = fast === 2 ? "#fff" : C.text; ctx.textAlign = "center"; ctx.fillText(fast === 2 ? "⏩ x2" : "▶ x1", 677, 21);
  if (selT) { ctx.fillStyle = "#ffffff22"; ctx.strokeStyle = "#ffffff88"; ctx.beginPath(); ctx.arc(selT.x, selT.y, range(selT), 0, 7); ctx.fill(); ctx.stroke(); }
  else if (hover && hover.y > TOP && state === "play") { const c = Math.floor(hover.x / S), r = Math.floor((hover.y - TOP) / S); if (c >= 0 && c < COLS && r >= 0 && r < ROWS && !onPath.has(c + "," + r) && !towers.some((t) => t.c === c && t.r === r)) { ctx.strokeStyle = "#ffffff66"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(c * S + 20, TOP + r * S + 20, TYPES[pick].range, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = "#ffffff30"; ctx.fillRect(c * S, TOP + r * S, S, S); } }
  for (const t of towers) { const k = TYPES[t.k]; ctx.fillStyle = "#00000040"; ctx.beginPath(); ctx.ellipse(t.x, t.y + 12, 16, 6, 0, 0, 7); ctx.fill(); ctx.fillStyle = "#44403c"; ctx.beginPath(); ctx.arc(t.x, t.y, 16, 0, 7); ctx.fill(); ctx.strokeStyle = k.color; ctx.lineWidth = 3; ctx.stroke(); ctx.lineWidth = 1; ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.ang * 0.15); emoji(k.e, 0, 0, 20); ctx.restore(); ctx.fillStyle = "#facc15"; ctx.font = "9px sans-serif"; ctx.fillText("★".repeat(t.lvl), t.x, t.y - 20); }
  for (const f of foes) { const s = f.kind === "jefe" ? 34 : f.kind === "tanque" ? 26 : 22, b = Math.sin(tm * 12 + f.d) * 1.5; ctx.save(); if (f.slowT > 0) ctx.filter = "hue-rotate(160deg) brightness(1.2)"; emoji(f.e, f.x, f.y + b, s); ctx.restore(); ctx.fillStyle = "#0008"; ctx.fillRect(f.x - 14, f.y - s / 2 - 8, 28, 4); ctx.fillStyle = "#ef4444"; ctx.fillRect(f.x - 14, f.y - s / 2 - 8, 28 * f.hp / f.max, 4); }
  for (const s of shots) { ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, s.k === "canon" ? 6 : 3.5, 0, 7); ctx.fill(); }
  for (const b of beams) { ctx.strokeStyle = "#f0abfc"; ctx.lineWidth = 3; ctx.shadowBlur = 12; ctx.shadowColor = "#e879f9"; ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke(); ctx.shadowBlur = 0; ctx.lineWidth = 1; }
  drawParts(ctx);
  if (selT) { const pn = panel(), ok = money >= upCost(selT) && selT.lvl < 3; ctx.fillStyle = "#0f172aee"; rr(ctx, pn.x, pn.y, 160, 52, 12); ctx.fill(); ctx.fillStyle = ok ? "#16a34a" : "#475569"; rr(ctx, pn.x + 6, pn.y + 6, 92, 40, 9); ctx.fill(); ctx.fillStyle = "#b91c1c"; rr(ctx, pn.x + 104, pn.y + 6, 50, 40, 9); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center"; ctx.fillText(selT.lvl >= 3 ? "Máximo ⭐" : "Mejorar " + upCost(selT), pn.x + 52, pn.y + 26); ctx.fillText("Vender", pn.x + 129, pn.y + 26); }
  if (msgT > 0) { ctx.globalAlpha = Math.min(1, msgT); ctx.fillStyle = "#000b"; rr(ctx, W / 2 - 200, H / 2 - 22, 400, 44, 14); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "bold 18px sans-serif"; ctx.textAlign = "center"; ctx.fillText(msg, W / 2, H / 2); ctx.globalAlpha = 1; }
}
start();
let last = 0;
function loop(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; if (state === "play") { update(dt); if (fast === 2 && state === "play") update(dt); } draw(); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
`;

export const GEMAS_JS = String.raw`
const cv = $("[data-canvas]"), W = 448, H = 560, ctx = setupCanvas(cv, W, H), N = 8, S = 52, OX = (W - N * S) / 2, OY = 104;
const COLORS = ["#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#ec4899"];
let grid = [], base = 0, sel = null, phase = "idle", swapA = null, swapB = null, swapT = 0, swapBack = false, moves = 0, goal = 0, score = 0, level = 1, combo = 1, pops = [], drag = null, tm = 0;
const gem = (k) => ({ k, y: 0, vy: 0, sp: 0, pop: 0 });
function fill() { grid = []; for (let r = 0; r < N; r++) { grid.push([]); for (let c = 0; c < N; c++) { let k; do { k = rand(COLORS.length); } while ((c >= 2 && grid[r][c - 1].k === k && grid[r][c - 2].k === k) || (r >= 2 && grid[r - 1][c].k === k && grid[r - 2][c].k === k)); const g = gem(k); g.y = r - N - 1 - Math.random() * 2; grid[r].push(g); } } phase = "fall"; }
function start() { score = 0; base = 0; level = 1; moves = 24; goal = 1500; combo = 1; sel = null; pops = []; fill(); setScore(0); setLevel(1); }
function findMatches() {
  const out = new Set(), runs = [];
  for (let r = 0; r < N; r++) { let c = 0; while (c < N) { let e = c; while (e + 1 < N && grid[r][e + 1] && grid[r][c] && grid[r][e + 1].k === grid[r][c].k) e++; if (grid[r][c] && e - c >= 2) { runs.push({ cells: Array.from({ length: e - c + 1 }, (_, i) => [r, c + i]), dir: "h" }); } c = e + 1; } }
  for (let c = 0; c < N; c++) { let r = 0; while (r < N) { let e = r; while (e + 1 < N && grid[e + 1][c] && grid[r][c] && grid[e + 1][c].k === grid[r][c].k) e++; if (grid[r][c] && e - r >= 2) runs.push({ cells: Array.from({ length: e - r + 1 }, (_, i) => [r + i, c]), dir: "v" }); r = e + 1; } }
  for (const run of runs) for (const [r, c] of run.cells) out.add(r * N + c);
  return { out, runs };
}
function resolve(swapped) {
  const { out, runs } = findMatches();
  if (!out.size) { phase = "idle"; combo = 1; afterTurn(); return false; }
  const make = [];
  for (const run of runs) if (run.cells.length >= 4) { const pref = swapped && run.cells.find(([r, c]) => swapped.some((s) => s[0] === r && s[1] === c)); const [r, c] = pref || run.cells[Math.floor(run.cells.length / 2)]; make.push({ r, c, k: grid[r][c].k, sp: run.cells.length >= 5 ? 3 : run.dir === "h" ? 1 : 2 }); }
  const queue = [...out]; const seen = new Set(queue);
  while (queue.length) { const i = queue.pop(), r = Math.floor(i / N), c = i % N, g = grid[r][c]; if (!g || !g.sp) continue; const add = []; if (g.sp === 1) for (let x = 0; x < N; x++) add.push(r * N + x); if (g.sp === 2) for (let y = 0; y < N; y++) add.push(y * N + c); if (g.sp === 3) for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (y >= 0 && x >= 0 && y < N && x < N) add.push(y * N + x); g.sp = 0; burst(OX + c * S + S / 2, OY + r * S + S / 2, "#ffffff", 20, 4); beep(1200, 0.12, "triangle"); for (const a of add) if (!seen.has(a)) { seen.add(a); queue.push(a); } }
  const pts = seen.size * 10 * combo; score += pts; setScore(score);
  let cx = 0, cy = 0; for (const i of seen) { const r = Math.floor(i / N), c = i % N; cx += c; cy += r; burst(OX + c * S + S / 2, OY + r * S + S / 2, COLORS[grid[r][c].k], 6, 2.5); grid[r][c] = null; }
  pops.push({ x: OX + (cx / seen.size) * S + S / 2, y: OY + (cy / seen.size) * S + S / 2, t: 1, text: "+" + pts + (combo > 1 ? " x" + combo : "") });
  beep(500 + combo * 90, 0.08, "triangle"); if (combo > 2) vibrate(20);
  for (const m of make) { const g = gem(m.k); g.sp = m.sp; g.y = m.r; g.pop = 1; grid[m.r][m.c] = g; }
  for (let c = 0; c < N; c++) { let w = N - 1; for (let r = N - 1; r >= 0; r--) if (grid[r][c]) { const g = grid[r][c]; grid[r][c] = null; grid[w][c] = g; w--; } let k = 0; for (let r = w; r >= 0; r--) { const g = gem(rand(COLORS.length)); g.y = -1 - k++ - Math.random() * 0.3; grid[r][c] = g; } }
  combo++; phase = "fall"; return true;
}
function hasMove() { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) { const r2 = r + dr, c2 = c + dc; if (r2 >= N || c2 >= N) continue; swapCells([r, c], [r2, c2]); const ok = findMatches().out.size > 0; swapCells([r, c], [r2, c2]); if (ok) return true; } return false; }
function afterTurn() {
  if (score >= goal) { level++; setLevel(level); moves = 24; base = score; goal = score + 1500 + level * 600; confetti(); beep(1000, 0.3, "triangle"); pops.push({ x: W / 2, y: OY + 200, t: 1.6, text: "¡Nivel " + level + "!" }); }
  else if (moves <= 0) { gameOver(score, "Sin movimientos 💎"); return; }
  if (!hasMove()) { pops.push({ x: W / 2, y: OY + 200, t: 1.4, text: "Mezclando…" }); fill(); }
}
const swapCells = (a, b) => { const t = grid[a[0]][a[1]]; grid[a[0]][a[1]] = grid[b[0]][b[1]]; grid[b[0]][b[1]] = t; if (grid[a[0]][a[1]]) grid[a[0]][a[1]].y = a[0]; if (grid[b[0]][b[1]]) grid[b[0]][b[1]].y = b[0]; };
function trySwap(a, b) { if (phase !== "idle" || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return; swapA = a; swapB = b; swapT = 0; swapBack = false; phase = "swap"; sel = null; beep(520, 0.04); }
const cellAt = (p) => { const c = Math.floor((p.x - OX) / S), r = Math.floor((p.y - OY) / S); return r >= 0 && c >= 0 && r < N && c < N ? [r, c] : null; };
cv.addEventListener("pointerdown", (e) => { e.preventDefault(); if (state !== "play" || phase !== "idle") return; const p = toWorld(cv, W, H, e), cell = cellAt(p); if (!cell) return; drag = { cell, x: p.x, y: p.y }; if (sel && Math.abs(sel[0] - cell[0]) + Math.abs(sel[1] - cell[1]) === 1) { trySwap(sel, cell); drag = null; } else sel = cell; });
cv.addEventListener("pointermove", (e) => { if (!drag) return; const p = toWorld(cv, W, H, e), dx = p.x - drag.x, dy = p.y - drag.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return; const [r, c] = drag.cell; const to = Math.abs(dx) > Math.abs(dy) ? [r, c + Math.sign(dx)] : [r + Math.sign(dy), c]; drag = null; if (to[0] >= 0 && to[1] >= 0 && to[0] < N && to[1] < N) trySwap([r, c], to); });
addEventListener("pointerup", () => { drag = null; });
function update(dt) {
  tm += dt;
  for (const p of pops) { p.t -= dt; p.y -= 30 * dt; } pops = pops.filter((p) => p.t > 0);
  if (phase === "swap") { swapT += dt * 6; if (swapT >= 1) { if (swapBack) { phase = "idle"; swapA = swapB = null; return; } swapCells(swapA, swapB); if (findMatches().out.size) { moves--; combo = 1; phase = "idle"; resolve([swapA, swapB]); } else { swapCells(swapA, swapB); swapBack = true; swapT = 0; beep(200, 0.08); } } }
  if (phase === "fall") { let moving = false; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const g = grid[r][c]; if (!g) continue; g.pop = Math.max(0, g.pop - dt * 2); if (g.y < r) { g.vy += 40 * dt; g.y = Math.min(r, g.y + g.vy * dt); moving = true; } else g.vy = 0; } if (!moving) resolve(null); }
}
function shape(k, x, y, s) {
  ctx.beginPath(); const h = s / 2;
  if (k === 0) ctx.arc(x, y, h, 0, 7);
  else if (k === 1) { ctx.moveTo(x, y - h); ctx.lineTo(x + h, y); ctx.lineTo(x, y + h); ctx.lineTo(x - h, y); }
  else if (k === 2) rr(ctx, x - h * 0.85, y - h * 0.85, h * 1.7, h * 1.7, 6);
  else if (k === 3) { ctx.moveTo(x, y - h); ctx.lineTo(x + h, y + h * 0.8); ctx.lineTo(x - h, y + h * 0.8); }
  else if (k === 4) { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; ctx.lineTo(x + Math.cos(a) * h, y + Math.sin(a) * h); } }
  else { for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rad = i % 2 ? h * 0.45 : h; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); } }
  ctx.closePath();
}
function drawGem(g, x, y, scale) {
  const s = 38 * scale; const col = COLORS[g.k];
  const gr = ctx.createLinearGradient(x - s / 2, y - s / 2, x + s / 2, y + s / 2); gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.35, col); gr.addColorStop(1, "#00000099");
  ctx.shadowBlur = g.sp ? 14 + Math.sin(tm * 8) * 6 : 6; ctx.shadowColor = g.sp ? "#ffffff" : col; ctx.fillStyle = gr; shape(g.k, x, y, s); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = "#ffffff66"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 1;
  if (g.sp === 1 || g.sp === 2) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); if (g.sp === 1) { ctx.moveTo(x - s / 2, y); ctx.lineTo(x + s / 2, y); } else { ctx.moveTo(x, y - s / 2); ctx.lineTo(x, y + s / 2); } ctx.stroke(); ctx.lineWidth = 1; }
  if (g.sp === 3) { ctx.fillStyle = "#fff"; ctx.font = "16px serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("💥", x, y); }
}
function draw() {
  ctx.fillStyle = C.surface; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.bg; rr(ctx, 14, 14, W - 28, 74, 16); ctx.fill();
  ctx.fillStyle = C.text; ctx.font = "bold 15px sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText("Movimientos: " + moves, 30, 36);
  ctx.textAlign = "right"; ctx.fillText("Meta: " + goal, W - 30, 36);
  const k = Math.max(0, Math.min(1, (score - base) / Math.max(1, goal - base)));
  ctx.fillStyle = "#00000022"; rr(ctx, 30, 56, W - 60, 16, 8); ctx.fill(); const bg = ctx.createLinearGradient(30, 0, W - 30, 0); bg.addColorStop(0, C.primary); bg.addColorStop(1, C.accent); ctx.fillStyle = bg; rr(ctx, 30, 56, (W - 60) * k, 16, 8); ctx.fill();
  ctx.fillStyle = "#00000030"; rr(ctx, OX - 6, OY - 6, N * S + 12, N * S + 12, 14); ctx.fill();
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { ctx.fillStyle = (r + c) % 2 ? "#ffffff10" : "#ffffff1c"; ctx.fillRect(OX + c * S, OY + r * S, S, S); }
  if (sel) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; rr(ctx, OX + sel[1] * S + 3, OY + sel[0] * S + 3, S - 6, S - 6, 10); ctx.stroke(); ctx.lineWidth = 1; }
  ctx.save(); ctx.beginPath(); ctx.rect(OX, OY, N * S, N * S); ctx.clip();
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const g = grid[r] && grid[r][c]; if (!g) continue;
    let x = OX + c * S + S / 2, y = OY + g.y * S + S / 2;
    if (phase === "swap" && swapA && swapB) { const q = Math.min(1, swapT); let e = q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2; if (swapBack) e = 1 - e; if (r === swapA[0] && c === swapA[1]) { x += (swapB[1] - swapA[1]) * S * e; y += (swapB[0] - swapA[0]) * S * e; } else if (r === swapB[0] && c === swapB[1]) { x += (swapA[1] - swapB[1]) * S * e; y += (swapA[0] - swapB[0]) * S * e; } }
    const sc = (sel && sel[0] === r && sel[1] === c ? 1.08 + Math.sin(tm * 10) * 0.04 : 1) + g.pop * 0.3;
    drawGem(g, x, y, sc);
  }
  ctx.restore();
  drawParts(ctx);
  for (const p of pops) { ctx.globalAlpha = Math.min(1, p.t); ctx.fillStyle = "#fff"; ctx.strokeStyle = "#0008"; ctx.lineWidth = 4; ctx.font = "900 22px sans-serif"; ctx.textAlign = "center"; ctx.strokeText(p.text, p.x, p.y); ctx.fillText(p.text, p.x, p.y); ctx.globalAlpha = 1; ctx.lineWidth = 1; }
}
start();
let last = 0;
function loop(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; if (state === "play") update(dt); draw(); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
`;
