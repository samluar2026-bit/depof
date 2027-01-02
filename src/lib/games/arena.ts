// Arena Royale: duelo de cartas en tiempo real estilo Clash Royale (2 carriles, río, puentes, elixir, torres y coronas).
export const ARENA_JS = String.raw`
const cv = $("[data-canvas]"), W = 420, H = 720, ctx = setupCanvas(cv, W, H);
const AH = 600, RY = 300, BX = [90, 330];
const CARDS = {
  caballero: { n: "Caballero", e: "🛡️", c: 3, hp: 1450, dmg: 165, rate: 1.2, range: 18, spd: 46, r: 13 },
  arqueras: { n: "Arqueras", e: "🏹", c: 3, count: 2, hp: 260, dmg: 92, rate: 1.1, range: 125, spd: 50, r: 10, proj: "#fbbf24" },
  gigante: { n: "Gigante", e: "🗿", c: 5, hp: 3300, dmg: 210, rate: 1.5, range: 18, spd: 32, r: 18, bOnly: true },
  pekka: { n: "Mini PEKKA", e: "🤖", c: 4, hp: 1150, dmg: 620, rate: 1.7, range: 18, spd: 58, r: 13 },
  duendes: { n: "Duendes", e: "👺", c: 2, count: 3, hp: 180, dmg: 105, rate: 1.0, range: 14, spd: 86, r: 9 },
  mosquetera: { n: "Mosquetera", e: "🔫", c: 4, hp: 620, dmg: 185, rate: 1.1, range: 150, spd: 46, r: 11, proj: "#f97316" },
  montapuercos: { n: "Montapuercos", e: "🐗", c: 4, hp: 1400, dmg: 265, rate: 1.5, range: 18, spd: 92, r: 14, bOnly: true },
  dragon: { n: "Bebé dragón", e: "🐉", c: 4, hp: 1050, dmg: 135, rate: 1.5, range: 95, spd: 62, r: 13, fly: true, splash: 42, proj: "#fb923c" },
  bola: { n: "Bola de fuego", e: "☄️", c: 4, spell: true, rad: 58, dmg: 580 },
  flechas: { n: "Flechas", e: "🎯", c: 3, spell: true, rad: 88, dmg: 260 },
};
const DECK = Object.keys(CARDS);
let units = [], towers = [], shots = [], fx = [], elixir = 5, aiElixir = 5, hand = [], queue = [], aiHand = [], aiQueue = [], sel = -1, timeLeft = 180, crowns = 0, aiCrowns = 0, score = 0, aiT = 0, hover = null, msg = "", msgT = 0, ending = false, endT = 0, tm = 0;
let arena = +localStorage.getItem("depof-arena-nivel") || 1;
const mkTower = (team, x, y, king) => ({ tower: true, team, x, y, king, hp: king ? 4000 : 2500, max: king ? 4000 : 2500, dmg: king ? 110 : 90, rate: king ? 1 : 0.8, range: king ? 140 : 150, cd: 0, r: king ? 26 : 21, active: !king, flash: 0 });
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function start() {
  units = []; shots = []; fx = []; elixir = 5; aiElixir = 5; sel = -1; timeLeft = 180; crowns = 0; aiCrowns = 0; score = 0; aiT = 2; ending = false; endT = 0;
  towers = [mkTower(-1, 90, 112, false), mkTower(-1, 330, 112, false), mkTower(-1, 210, 48, true), mkTower(1, 90, 488, false), mkTower(1, 330, 488, false), mkTower(1, 210, 552, true)];
  const d = shuffle(DECK.slice()); hand = d.slice(0, 4); queue = d.slice(4);
  const e = shuffle(DECK.slice()); aiHand = e.slice(0, 4); aiQueue = e.slice(4);
  msg = "Arena " + arena + " · ¡Derriba la torre del rey! 👑"; msgT = 2.6; setScore(0); setLevel(arena);
}
const boost = (team) => team === -1 ? 1 + (arena - 1) * 0.06 : 1;
function spawn(team, key, x, y) {
  const k = CARDS[key];
  if (k.spell) {
    fx.push({ x, y, rad: k.rad, t: 0, key });
    for (const u of units) if (u.team !== team && Math.hypot(u.x - x, u.y - y) < k.rad + u.r) hurt(u, k.dmg);
    for (const t of towers) if (t.team !== team && t.hp > 0 && Math.hypot(t.x - x, t.y - y) < k.rad + t.r) hurt(t, k.dmg * 0.35);
    beep(key === "bola" ? 110 : 760, 0.3, key === "bola" ? "sawtooth" : "triangle", 0.05); burst(x, y, key === "bola" ? "#f97316" : "#fde68a", 28, 4); vibrate(30);
    return;
  }
  const n = k.count || 1;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, ox = n > 1 ? Math.cos(a) * 15 : 0, oy = n > 1 ? Math.sin(a) * 15 : 0;
    const hp = k.hp * boost(team);
    units.push(Object.assign({}, k, { team, key, x: clamp(x + ox, 12, W - 12), y: clamp(y + oy, 12, AH - 12), hp, max: hp, cd: 0.5, target: null, retarget: 0, born: 1, flash: 0 }));
  }
  beep(team === 1 ? 540 : 300, 0.07, "triangle");
}
function hurt(o, d) {
  if (o.hp <= 0) return;
  o.hp -= d; o.flash = 0.12;
  if (!o.tower) { if (o.hp <= 0 && o.team === -1) { score += 10; setScore(score); } return; }
  if (o.king) o.active = true;
  if (o.hp > 0) return;
  o.hp = 0; burst(o.x, o.y, o.team === 1 ? "#60a5fa" : "#f87171", 44, 5); beep(90, 0.5, "sawtooth", 0.06); vibrate(120);
  const king = towers.find((t) => t.team === o.team && t.king); if (king) king.active = true;
  if (o.team === -1) { crowns = o.king ? 3 : Math.min(3, crowns + 1); score += o.king ? 500 : 150; setScore(score); msg = o.king ? "¡Torre del rey destruida! 👑👑👑" : "¡Corona para ti! 👑"; }
  else { aiCrowns = o.king ? 3 : Math.min(3, aiCrowns + 1); msg = o.king ? "Cayó tu torre del rey 💥" : "Perdiste una torre 😬"; }
  msgT = 2; if (o.king) finish();
}
function finish() { if (ending) return; ending = true; endT = 1.6; }
function findTarget(u) {
  let best = null, bd = 1e9;
  if (!u.bOnly) for (const o of units) {
    if (o.team === u.team || o.hp <= 0 || (o.fly && !u.proj && !u.fly)) continue;
    const d = Math.hypot(o.x - u.x, o.y - u.y); if (d < 170 && d < bd) { bd = d; best = o; }
  }
  if (best) return best;
  for (const t of towers) {
    if (t.team === u.team || t.hp <= 0) continue;
    const laneTower = towers.some((p) => p.team === t.team && !p.king && p.hp > 0 && Math.abs(p.x - u.x) < 120);
    const d = Math.hypot(t.x - u.x, t.y - u.y) + (t.king && laneTower ? 500 : 0);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
function goal(u, tx, ty) {
  if (u.fly) return [tx, ty];
  const uTop = u.y < RY, tTop = ty < RY; if (uTop === tTop) return [tx, ty];
  const bx = Math.abs(u.x - BX[0]) < Math.abs(u.x - BX[1]) ? BX[0] : BX[1];
  if (Math.abs(u.x - bx) > 6) return [bx, uTop ? RY - 24 : RY + 24];
  return [bx, uTop ? RY + 30 : RY - 30];
}
function attack(u, t) {
  if (u.proj) shots.push({ x: u.x, y: u.y, t, dmg: u.dmg, splash: u.splash || 0, color: u.proj, team: u.team, spd: 380 });
  else { hurt(t, u.dmg); burst(t.x, t.y, "#ffffff", 5, 2); beep(u.key === "pekka" ? 160 : 260, 0.04, "square", 0.02); }
}
function aiPlay() {
  const threats = units.filter((u) => u.team === 1 && u.y < RY + 50);
  const can = aiHand.map((k, i) => [k, i]).filter((p) => CARDS[p[0]].c <= aiElixir);
  if (!can.length) return;
  let pick = null, x = 0, y = 0;
  if (threats.length) {
    const spell = can.find((p) => CARDS[p[0]].spell);
    const cluster = threats.find((a) => threats.filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < 60).length >= 3);
    if (spell && cluster) { pick = spell; x = cluster.x; y = cluster.y; }
    else {
      const troops = can.filter((p) => !CARDS[p[0]].spell && !CARDS[p[0]].bOnly); if (!troops.length) return;
      pick = troops[rand(troops.length)]; const th = threats[0];
      x = clamp(th.x + Math.random() * 40 - 20, 20, W - 20); y = clamp(th.y - 60, 30, RY - 30);
    }
  } else {
    if (aiElixir < 6 + Math.random() * 3) return;
    const troops = can.filter((p) => !CARDS[p[0]].spell); if (!troops.length) return;
    pick = troops[rand(troops.length)];
    const mine = towers.filter((t) => t.team === 1 && !t.king);
    const lane = mine[0].hp <= 0 ? 0 : mine[1].hp <= 0 ? 1 : mine[0].hp < mine[1].hp ? 0 : mine[1].hp < mine[0].hp ? 1 : rand(2);
    x = BX[lane] + Math.random() * 30 - 15; y = CARDS[pick[0]].spd > 80 ? RY - 34 : 150 + Math.random() * 70;
  }
  aiElixir -= CARDS[pick[0]].c; aiQueue.push(pick[0]); aiHand[pick[1]] = aiQueue.shift(); spawn(-1, pick[0], x, y);
}
const canDeploy = (x, y) => (y > RY + 16 && y < AH - 8) || (y > 150 && y < RY - 16 && ((x < W / 2 && towers[0].hp <= 0) || (x >= W / 2 && towers[1].hp <= 0)));
const cardRect = (i) => ({ x: 88 + i * 82, y: 636, w: 76, h: 78 });
cv.addEventListener("pointerdown", (e) => {
  e.preventDefault(); if (state !== "play" || ending) return;
  const p = toWorld(cv, W, H, e);
  if (p.y > AH) { for (let i = 0; i < 4; i++) { const r = cardRect(i); if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) { sel = sel === i ? -1 : i; beep(620, 0.04, "triangle"); return; } } return; }
  if (sel < 0) { msg = "Elige una carta abajo 👇"; msgT = 1.2; return; }
  const key = hand[sel], k = CARDS[key];
  if (elixir < k.c) { msg = "Te falta elixir 💧"; msgT = 1; beep(150, 0.1); return; }
  if (!k.spell && !canDeploy(p.x, p.y)) { msg = "Solo en tu lado del campo"; msgT = 1; beep(150, 0.1); return; }
  elixir -= k.c; spawn(1, key, p.x, p.y); queue.push(key); hand[sel] = queue.shift(); sel = -1;
});
cv.addEventListener("pointermove", (e) => { hover = toWorld(cv, W, H, e); });
cv.addEventListener("pointerleave", () => { hover = null; });
addEventListener("keydown", (e) => { const n = +e.key; if (n >= 1 && n <= 4 && state === "play") sel = sel === n - 1 ? -1 : n - 1; });
function update(dt) {
  tm += dt;
  if (ending) { endT -= dt; if (endT <= 0) { ending = false; const win = crowns > aiCrowns; if (win) { arena++; localStorage.setItem("depof-arena-nivel", arena); score += 300; setScore(score); confetti(); } gameOver(score, win ? "¡Victoria! " + "👑".repeat(crowns) : crowns === aiCrowns ? "Empate 🤝 ¡Revancha!" : "Derrota 💔 ¡Tú puedes!"); return; } }
  else { timeLeft -= dt; if (timeLeft <= 0) { timeLeft = 0; finish(); } }
  const x2 = timeLeft < 60 ? 2 : 1;
  elixir = Math.min(10, elixir + dt / 2.8 * x2);
  aiElixir = Math.min(10, aiElixir + dt / 2.8 * x2 * (0.9 + arena * 0.07));
  if (msgT > 0) msgT -= dt;
  if ((aiT -= dt) <= 0) { aiT = 0.6 + Math.random() * 0.9; if (!ending) aiPlay(); }
  for (const u of units) {
    u.flash = Math.max(0, u.flash - dt);
    if (u.born > 0) { u.born -= dt * 3; continue; }
    if (!u.target || u.target.hp <= 0 || (u.retarget -= dt) <= 0) { u.target = findTarget(u); u.retarget = 0.4; }
    const t = u.target; if (!t) continue;
    const d = Math.hypot(t.x - u.x, t.y - u.y);
    if (d <= u.range + u.r + t.r) { u.cd -= dt; if (u.cd <= 0) { u.cd = u.rate; attack(u, t); } }
    else { const g = goal(u, t.x, t.y), dx = g[0] - u.x, dy = g[1] - u.y, l = Math.hypot(dx, dy) || 1; u.x += dx / l * u.spd * dt; u.y += dy / l * u.spd * dt; u.cd = Math.min(u.cd, u.rate * 0.5); }
  }
  for (let i = 0; i < units.length; i++) for (let j = i + 1; j < units.length; j++) {
    const a = units[i], b = units[j]; if (!!a.fly !== !!b.fly) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, m = a.r + b.r - d;
    if (m > 0) { const px = dx / d * m / 2, py = dy / d * m / 2; a.x -= px; a.y -= py; b.x += px; b.y += py; }
  }
  for (const u of units) {
    for (const t of towers) if (t.hp > 0) { const dx = u.x - t.x, dy = u.y - t.y, d = Math.hypot(dx, dy) || 0.01, m = u.r + t.r - d; if (m > 0 && !u.fly) { u.x += dx / d * m; u.y += dy / d * m; } }
    if (!u.fly && Math.abs(u.y - RY) < 15 && Math.abs(u.x - BX[0]) > 18 && Math.abs(u.x - BX[1]) > 18) u.y = u.y < RY ? RY - 15 : RY + 15;
    u.x = clamp(u.x, 10, W - 10); u.y = clamp(u.y, 10, AH - 10);
  }
  for (const tw of towers) {
    tw.flash = Math.max(0, tw.flash - dt);
    if (tw.hp <= 0 || !tw.active) continue;
    if ((tw.cd -= dt) > 0) continue;
    let best = null, bd = tw.range;
    for (const u of units) if (u.team !== tw.team && u.hp > 0) { const d = Math.hypot(u.x - tw.x, u.y - tw.y) - u.r; if (d < bd) { bd = d; best = u; } }
    if (best) { tw.cd = tw.rate; shots.push({ x: tw.x, y: tw.y - 12, t: best, dmg: tw.dmg * boost(tw.team), color: tw.team === 1 ? "#93c5fd" : "#fca5a5", team: tw.team, spd: 430, splash: 0 }); }
  }
  for (const s of shots) {
    const dx = s.t.x - s.x, dy = s.t.y - s.y, d = Math.hypot(dx, dy);
    if (d < 8 || s.t.hp <= 0) {
      s.done = true; if (s.t.hp <= 0) continue;
      if (s.splash) { for (const u of units) if (u.team !== s.team && Math.hypot(u.x - s.t.x, u.y - s.t.y) < s.splash) hurt(u, s.dmg); if (s.t.tower) hurt(s.t, s.dmg); burst(s.t.x, s.t.y, s.color, 10, 2.5); }
      else hurt(s.t, s.dmg);
      continue;
    }
    const st = Math.min(d, s.spd * dt); s.x += dx / d * st; s.y += dy / d * st;
  }
  shots = shots.filter((s) => !s.done);
  for (const u of units) if (u.hp <= 0 && !u.dead) { u.dead = true; burst(u.x, u.y, u.team === 1 ? "#60a5fa" : "#f87171", 14, 3); }
  units = units.filter((u) => !u.dead);
  for (const f of fx) f.t += dt; fx = fx.filter((f) => f.t < 0.5);
}
const emoji = (e, x, y, size) => { ctx.font = size + "px serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(e, x, y); };
const bar = (x, y, w, v, color) => { ctx.fillStyle = "#0009"; rr(ctx, x - w / 2, y, w, 5, 3); ctx.fill(); ctx.fillStyle = color; rr(ctx, x - w / 2, y, w * Math.max(0, v), 5, 3); ctx.fill(); };
const field = document.createElement("canvas");
(function paintField() {
  field.width = W * 2; field.height = AH * 2; const g = field.getContext("2d"); g.scale(2, 2);
  for (let y = 0; y < AH; y += 30) for (let x = 0; x < W; x += 30) { g.fillStyle = ((x + y) / 30) % 2 ? "#4f9d3c" : "#58a945"; g.fillRect(x, y, 30, 30); }
  g.fillStyle = "#d6b98033"; for (const bx of BX) g.fillRect(bx - 17, 70, 34, AH - 140);
  g.fillStyle = "#00000014"; g.fillRect(0, RY - 22, W, 44);
  const w = g.createLinearGradient(0, RY - 16, 0, RY + 16); w.addColorStop(0, "#38bdf8"); w.addColorStop(1, "#0369a1"); g.fillStyle = w; g.fillRect(0, RY - 16, W, 32);
  for (const bx of BX) { g.fillStyle = "#78350f"; g.fillRect(bx - 23, RY - 24, 46, 48); g.fillStyle = "#b45309"; for (let i = 0; i < 6; i++) g.fillRect(bx - 21, RY - 22 + i * 8, 42, 6); }
  g.strokeStyle = "#ffffff30"; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(0, RY + 17); g.lineTo(W, RY + 17); g.moveTo(0, RY - 17); g.lineTo(W, RY - 17); g.stroke();
})();
function drawTower(t) {
  const blue = t.team === 1, base = blue ? "#2563eb" : "#dc2626", dark = blue ? "#1e3a8a" : "#7f1d1d";
  if (t.hp <= 0) { ctx.fillStyle = "#57534e"; ctx.beginPath(); ctx.arc(t.x, t.y, t.r * 0.9, 0, 7); ctx.fill(); emoji("🪨", t.x, t.y, t.r); return; }
  ctx.fillStyle = "#00000040"; ctx.beginPath(); ctx.ellipse(t.x, t.y + t.r * 0.7, t.r * 1.1, t.r * 0.45, 0, 0, 7); ctx.fill();
  ctx.fillStyle = dark; rr(ctx, t.x - t.r, t.y - t.r * 0.8, t.r * 2, t.r * 1.8, 8); ctx.fill();
  ctx.fillStyle = t.flash > 0 ? "#fff" : base; rr(ctx, t.x - t.r + 3, t.y - t.r * 0.8 + 3, t.r * 2 - 6, t.r * 1.5, 7); ctx.fill();
  emoji(t.king ? "👑" : "🏰", t.x, t.y - 2, t.r * 1.05);
  if (t.king && !t.active) emoji("💤", t.x + t.r, t.y - t.r, 12);
  bar(t.x, t.y - t.r - 10, t.r * 2.2, t.hp / t.max, blue ? "#60a5fa" : "#f87171");
}
function drawUnit(u) {
  const s = u.r * 1.9, bob = u.born > 0 ? 0 : Math.sin(tm * 10 + u.x) * 1.2, y = u.y + bob - (u.fly ? 10 : 0);
  ctx.globalAlpha = u.born > 0 ? 0.5 : 1;
  ctx.fillStyle = "#00000035"; ctx.beginPath(); ctx.ellipse(u.x, u.y + u.r * 0.7, u.r, u.r * 0.4, 0, 0, 7); ctx.fill();
  ctx.fillStyle = u.flash > 0 ? "#ffffff" : u.team === 1 ? "#3b82f6" : "#ef4444"; ctx.beginPath(); ctx.arc(u.x, y, u.r + 2, 0, 7); ctx.fill();
  ctx.save(); if (u.team === -1) { ctx.translate(u.x, 0); ctx.scale(-1, 1); ctx.translate(-u.x, 0); } emoji(u.e, u.x, y, s); ctx.restore();
  ctx.globalAlpha = 1;
  if (u.hp < u.max) bar(u.x, y - u.r - 9, u.r * 2.4, u.hp / u.max, u.team === 1 ? "#60a5fa" : "#f87171");
}
function draw() {
  ctx.drawImage(field, 0, 0, W, AH);
  ctx.strokeStyle = "#ffffff22"; ctx.lineWidth = 2; for (let i = 0; i < 7; i++) { const wx = (i * 64 + tm * 24) % (W + 40) - 20; ctx.beginPath(); ctx.moveTo(wx, RY - 3); ctx.quadraticCurveTo(wx + 10, RY - 9, wx + 20, RY - 3); ctx.stroke(); } ctx.lineWidth = 1;
  if (state === "play" && sel >= 0 && hand[sel] && !CARDS[hand[sel]].spell) {
    ctx.fillStyle = "#ef444430"; ctx.fillRect(0, 0, W, RY + 16);
    if (towers[0] && towers[0].hp <= 0) { ctx.fillStyle = "#22c55e22"; ctx.fillRect(0, 150, W / 2, RY - 166); }
    if (towers[1] && towers[1].hp <= 0) { ctx.fillStyle = "#22c55e22"; ctx.fillRect(W / 2, 150, W / 2, RY - 166); }
  }
  const all = towers.concat(units.filter((u) => !u.fly)).sort((a, b) => a.y - b.y);
  for (const o of all) o.tower ? drawTower(o) : drawUnit(o);
  for (const u of units) if (u.fly) drawUnit(u);
  for (const s of shots) { ctx.fillStyle = s.color; ctx.shadowBlur = 8; ctx.shadowColor = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, 3.5, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
  for (const f of fx) { const k = f.t / 0.5; ctx.globalAlpha = 1 - k; ctx.strokeStyle = f.key === "bola" ? "#f97316" : "#fde68a"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(f.x, f.y, f.rad * (0.4 + k * 0.6), 0, 7); ctx.stroke(); ctx.fillStyle = f.key === "bola" ? "#f9731640" : "#fde68a30"; ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = 1; }
  drawParts(ctx);
  if (state === "play" && sel >= 0 && hover && hover.y < AH && hand[sel]) { const k = CARDS[hand[sel]]; const ok = k.spell || canDeploy(hover.x, hover.y); ctx.globalAlpha = 0.55; ctx.strokeStyle = ok ? "#fff" : "#ef4444"; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(hover.x, hover.y, k.spell ? k.rad : 18, 0, 7); ctx.stroke(); ctx.setLineDash([]); emoji(k.e, hover.x, hover.y, 24); ctx.globalAlpha = 1; }
  ctx.fillStyle = "#0b1220cc"; rr(ctx, 8, 8, 108, 30, 15); ctx.fill(); ctx.font = "bold 15px sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillStyle = "#93c5fd"; ctx.fillText("👑 " + crowns, 18, 23); ctx.fillStyle = "#fca5a5"; ctx.fillText("👑 " + aiCrowns, 66, 23);
  const mm = Math.floor(timeLeft / 60), ss = Math.floor(timeLeft % 60);
  ctx.fillStyle = timeLeft < 60 ? "#7e22cecc" : "#0b1220cc"; rr(ctx, W - 116, 8, 108, 30, 15); ctx.fill(); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText((timeLeft < 60 ? "x2 💧 " : "⏱ ") + mm + ":" + String(ss).padStart(2, "0"), W - 62, 23);
  const pg = ctx.createLinearGradient(0, AH, 0, H); pg.addColorStop(0, "#1e1b4b"); pg.addColorStop(1, "#0f0a2e"); ctx.fillStyle = pg; ctx.fillRect(0, AH, W, H - AH);
  ctx.fillStyle = "#00000066"; rr(ctx, 10, AH + 10, W - 20, 18, 9); ctx.fill();
  const el = elixir || 0; for (let i = 0; i < 10; i++) { const f = Math.max(0, Math.min(1, el - i)); ctx.fillStyle = "#3b0764"; rr(ctx, 14 + i * 39.2, AH + 13, 36, 12, 6); ctx.fill(); if (f > 0) { ctx.fillStyle = "#d946ef"; rr(ctx, 14 + i * 39.2, AH + 13, 36 * f, 12, 6); ctx.fill(); } }
  ctx.fillStyle = "#fff"; ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center"; ctx.fillText("💧 " + Math.floor(el), W / 2, AH + 19);
  ctx.fillStyle = "#ffffff99"; ctx.font = "bold 10px sans-serif"; ctx.fillText("Siguiente", 44, 644);
  if (queue[0]) { ctx.fillStyle = "#312e81"; rr(ctx, 14, 652, 60, 60, 10); ctx.fill(); emoji(CARDS[queue[0]].e, 44, 682, 30); }
  for (let i = 0; i < 4; i++) {
    const key = hand[i]; if (!key) continue; const k = CARDS[key], r = cardRect(i), up = sel === i ? -8 : 0, ok = el >= k.c;
    ctx.globalAlpha = ok ? 1 : 0.5;
    if (sel === i) { ctx.shadowBlur = 16; ctx.shadowColor = "#facc15"; }
    ctx.fillStyle = sel === i ? "#facc15" : "#4338ca"; rr(ctx, r.x, r.y + up, r.w, r.h, 10); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = sel === i ? "#fff7d6" : "#eef2ff"; rr(ctx, r.x + 3, r.y + 3 + up, r.w - 6, r.h - 6, 8); ctx.fill();
    emoji(k.e, r.x + r.w / 2, r.y + 32 + up, 32);
    ctx.fillStyle = "#1e1b4b"; ctx.font = "bold 10px sans-serif"; ctx.fillText(k.n, r.x + r.w / 2, r.y + r.h - 12 + up);
    ctx.fillStyle = "#c026d3"; ctx.beginPath(); ctx.arc(r.x + 10, r.y + 10 + up, 11, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "bold 13px sans-serif"; ctx.fillText(k.c, r.x + 10, r.y + 11 + up);
    ctx.globalAlpha = 1;
  }
  if (msgT > 0 && msg) { ctx.globalAlpha = Math.min(1, msgT); ctx.fillStyle = "#000b"; rr(ctx, 30, RY - 24, W - 60, 48, 14); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "bold 17px sans-serif"; ctx.textAlign = "center"; ctx.fillText(msg, W / 2, RY); ctx.globalAlpha = 1; }
}
start(); state = "menu";
let last = 0;
function loop(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; if (state === "play") update(dt); draw(); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
`;
