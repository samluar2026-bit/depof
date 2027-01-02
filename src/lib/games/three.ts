// Juegos 3D de Depof con Three.js (se carga solo desde la CDN, versión fija): carrera, torre apilable y explorador.
export const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js";

// Base común: renderizador nítido pero ligero (máx. 1.75× de píxeles), sombras suaves, tamaño automático y bucle.
export const T3_CORE = String.raw`
const cv = $("[data-canvas3d]");
let T3 = null, renderer = null, scene = null, camera = null, pendingStart = false, t3ready = false;
function start() { if (!t3ready) { pendingStart = true; return; } reset(); }
const fit3 = () => { if (!renderer) return; const r = ui.stage.getBoundingClientRect(), w = Math.max(1, Math.floor(r.width)), h = Math.max(1, Math.floor(r.height)); renderer.setSize(w, h, false); cv.style.width = w + "px"; cv.style.height = h + "px"; camera.aspect = w / h; camera.updateProjectionMatrix(); };
function boot3(setup, frame) {
  import(THREE_URL).then((m) => {
    T3 = m;
    renderer = new T3.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFShadowMap;
    renderer.outputColorSpace = T3.SRGBColorSpace; renderer.toneMapping = T3.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    scene = new T3.Scene(); camera = new T3.PerspectiveCamera(60, 1, 0.1, 600);
    setup(); fit3(); new ResizeObserver(fit3).observe(ui.stage); addEventListener("resize", fit3);
    t3ready = true; if (pendingStart) { pendingStart = false; reset(); }
    let last = 0;
    renderer.setAnimationLoop((now) => { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; frame(dt); renderer.render(scene, camera); });
  }).catch((e) => { console.error(e); showOverlay("Sin conexión", "No se pudo cargar el motor 3D (Three.js). Revisa tu internet y vuelve a intentarlo.", "↻ Recargar"); ui.play.onclick = () => location.reload(); });
}
`;

export const CARRERA3D_JS = String.raw`
let car, roadTex, traffic = [], coins = [], lamps = [], speed = 0, dist = 0, px = 0, pvx = 0, score = 0, level = 1, coinsN = 0, spawnT = 0, coinT = 0, shake = 0, tm = 0, shown = -1, crashT = 0;
const keys = {}, G = {}, LANES = [-3.3, 0, 3.3];
addEventListener("keydown", (e) => { const k = e.key.toLowerCase(); keys[k] = true; if (state === "play" && ["arrowleft", "arrowright", "arrowup", "arrowdown"].includes(k)) e.preventDefault(); });
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
let touch = 0;
const side = (e) => { const r = cv.getBoundingClientRect(); return e.clientX < r.left + r.width / 2 ? -1 : 1; };
cv.addEventListener("pointerdown", (e) => { touch = side(e); try { cv.setPointerCapture(e.pointerId); } catch {} });
cv.addEventListener("pointermove", (e) => { if (touch) touch = side(e); });
const endTouch = () => { touch = 0; }; cv.addEventListener("pointerup", endTouch); cv.addEventListener("pointercancel", endTouch);
function makeCar(color, player) {
  const g = new T3.Group();
  const body = new T3.Mesh(G.body, new T3.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.3 })); body.position.y = 0.62; body.castShadow = true; g.add(body);
  const nose = new T3.Mesh(G.nose, body.material); nose.position.set(0, 0.5, -1.95); nose.castShadow = true; g.add(nose);
  const cab = new T3.Mesh(G.cab, G.glass); cab.position.set(0, 1.15, 0.2); cab.castShadow = true; g.add(cab);
  for (const [wx, wz] of [[-0.98, 1.25], [0.98, 1.25], [-0.98, -1.3], [0.98, -1.3]]) { const w = new T3.Mesh(G.wheel, G.tire); w.position.set(wx, 0.4, wz); g.add(w); }
  for (const s of [-0.62, 0.62]) { const l = new T3.Mesh(G.lamp, G.tail); l.position.set(s, 0.72, 1.96); g.add(l); }
  if (player) { for (const s of [-0.62, 0.62]) { const l = new T3.Mesh(G.lamp, G.head); l.position.set(s, 0.62, -2.2); g.add(l); } const spoiler = new T3.Mesh(G.spoiler, G.glass); spoiler.position.set(0, 1.05, 1.8); g.add(spoiler); }
  return g;
}
function setup() {
  scene.background = new T3.Color(0x0b1026); scene.fog = new T3.Fog(0x0b1026, 45, 175);
  scene.add(new T3.HemisphereLight(0x9bb4ff, 0x20123a, 1.15));
  const sun = new T3.DirectionalLight(0xffffff, 1.7); sun.position.set(-8, 18, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 }); scene.add(sun); sun.target.position.set(0, 0, -4); scene.add(sun.target);
  G.body = new T3.BoxGeometry(1.95, 0.62, 3.9); G.nose = new T3.BoxGeometry(1.8, 0.35, 0.5); G.cab = new T3.BoxGeometry(1.6, 0.55, 1.9); G.wheel = new T3.CylinderGeometry(0.4, 0.4, 0.34, 18).rotateZ(Math.PI / 2); G.lamp = new T3.BoxGeometry(0.46, 0.16, 0.06); G.spoiler = new T3.BoxGeometry(1.9, 0.08, 0.4);
  G.glass = new T3.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.9, roughness: 0.12 }); G.tire = new T3.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
  G.tail = new T3.MeshBasicMaterial({ color: 0xff2d55 }); G.head = new T3.MeshBasicMaterial({ color: 0xfff7cc });
  const c = document.createElement("canvas"); c.width = 256; c.height = 256; const g = c.getContext("2d");
  g.fillStyle = "#22263a"; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { g.fillStyle = "rgba(255,255,255," + Math.random() * 0.06 + ")"; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  g.fillStyle = "#f8fafc"; g.fillRect(8, 0, 7, 256); g.fillRect(241, 0, 7, 256); g.fillStyle = "#facc15"; for (const x of [83, 168]) g.fillRect(x, 0, 5, 128);
  roadTex = new T3.CanvasTexture(c); roadTex.wrapS = roadTex.wrapT = T3.RepeatWrapping; roadTex.repeat.set(1, 24); roadTex.colorSpace = T3.SRGBColorSpace; roadTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const road = new T3.Mesh(new T3.PlaneGeometry(10.6, 240), new T3.MeshStandardMaterial({ map: roadTex, roughness: 0.8 })); road.rotation.x = -Math.PI / 2; road.position.z = -100; road.receiveShadow = true; scene.add(road);
  const grass = new T3.Mesh(new T3.PlaneGeometry(500, 500), new T3.MeshStandardMaterial({ color: 0x0d2a1c, roughness: 1 })); grass.rotation.x = -Math.PI / 2; grass.position.set(0, -0.03, -120); scene.add(grass);
  const postG = new T3.CylinderGeometry(0.08, 0.1, 5, 8), armG = new T3.BoxGeometry(1.2, 0.08, 0.08), bulbG = new T3.SphereGeometry(0.26, 12, 8), postM = new T3.MeshStandardMaterial({ color: 0x475569, metalness: 0.6 }), bulbM = new T3.MeshBasicMaterial({ color: 0x7dd3fc });
  for (let i = 0; i < 16; i++) for (const s of [-1, 1]) { const l = new T3.Group(); const p = new T3.Mesh(postG, postM); p.position.y = 2.5; const a = new T3.Mesh(armG, postM); a.position.set(-s * 0.55, 5, 0); const b = new T3.Mesh(bulbG, bulbM); b.position.set(-s * 1.1, 4.9, 0); l.add(p, a, b); l.position.set(s * 6.3, 0, -i * 14); scene.add(l); lamps.push(l); }
  const city = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1), new T3.MeshStandardMaterial({ color: 0x1e1b4b, emissive: 0x4c1d95, emissiveIntensity: 0.45, roughness: 0.6 }), 80);
  const mt = new T3.Matrix4(), q = new T3.Quaternion(); for (let i = 0; i < 80; i++) { const s = i % 2 ? 1 : -1, h = 6 + Math.random() * 30; mt.compose(new T3.Vector3(s * (18 + Math.random() * 40), h / 2, -10 - Math.random() * 190), q, new T3.Vector3(4 + Math.random() * 7, h, 4 + Math.random() * 7)); city.setMatrixAt(i, mt); } scene.add(city);
  car = makeCar(0x22d3ee, true); scene.add(car);
  const colors = [0xf43f5e, 0xf59e0b, 0xa855f7, 0x10b981, 0xe5e7eb, 0x3b82f6];
  for (let i = 0; i < 10; i++) { const t = makeCar(colors[i % colors.length], false); t.visible = false; scene.add(t); traffic.push({ m: t, on: false, z: 0, lane: 0, v: 0, passed: false }); }
  const coinG = new T3.TorusGeometry(0.5, 0.17, 10, 24), coinM = new T3.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.25, emissive: 0x7c5a00, emissiveIntensity: 0.7 });
  for (let i = 0; i < 14; i++) { const k = new T3.Mesh(coinG, coinM); k.visible = false; k.castShadow = true; scene.add(k); coins.push({ m: k, on: false }); }
  camera.position.set(0, 3.4, 8); camera.lookAt(0, 1, -8);
}
function reset() { speed = 24; dist = 0; px = 0; pvx = 0; score = 0; level = 1; coinsN = 0; spawnT = 1.2; coinT = 0.6; shake = 0; crashT = 0; car.rotation.set(0, 0, 0); car.position.set(0, 0, 0); for (const t of traffic) { t.on = false; t.m.visible = false; } for (const k of coins) { k.on = false; k.m.visible = false; } setScore(0); setLevel(1); }
const camPos = { x: 0, y: 3.4, z: 8 };
function crash() { crashT = 1; shake = 0.6; vibrate(220); beep(80, 0.6, "sawtooth", 0.07); beep(140, 0.3, "square", 0.05); gameOver(score + Math.floor(dist / 5), "¡Choque a " + Math.round(speed * 3.6) + " km/h! 💥"); }
function frame(dt) {
  tm += dt;
  if (!car) return;
  if (state !== "play") {
    if (crashT > 0) { crashT -= dt; car.rotation.y += dt * 6 * crashT; car.position.y = Math.sin(crashT * Math.PI) * 0.6; }
    else { roadTex.offset.y += dt * 0.8; for (const l of lamps) { l.position.z += dt * 8; if (l.position.z > 12) l.position.z -= 16 * 14; } }
    camera.position.set(Math.sin(tm * 0.4) * 1.5, 3.6, 8.5); camera.lookAt(0, 1, -8); shake = 0; return;
  }
  const steer = (keys["arrowleft"] || keys["a"] ? -1 : 0) + (keys["arrowright"] || keys["d"] ? 1 : 0) + touch;
  const brake = keys["arrowdown"] || keys["s"], turbo = keys["arrowup"] || keys["w"];
  const maxV = Math.min(80, 32 + level * 5) + (turbo ? 8 : 0);
  speed += ((brake ? 14 : maxV) - speed) * Math.min(1, dt * (brake ? 2.4 : 0.32));
  pvx += (Math.sign(steer) * 13.5 - pvx) * Math.min(1, dt * 7.5); px += pvx * dt; if (px < -4.25 || px > 4.25) { px = Math.max(-4.25, Math.min(4.25, px)); pvx *= -0.3; shake = Math.max(shake, 0.15); beep(200, 0.03, "square", 0.02); }
  car.position.x = px; car.rotation.y = -pvx * 0.025; car.rotation.z = pvx * 0.012; car.position.y = Math.sin(tm * 30) * 0.015;
  roadTex.offset.y += speed * dt / 10; dist += speed * dt;
  for (const l of lamps) { l.position.z += speed * dt; if (l.position.z > 12) l.position.z -= 16 * 14; }
  if ((spawnT -= dt) <= 0) {
    spawnT = Math.max(0.42, 1.45 - level * 0.12) * (0.6 + Math.random() * 0.7);
    const t = traffic.find((x) => !x.on);
    if (t) { const lane = rand(3), near = traffic.filter((o) => o.on && o.z < -130); const lanes = new Set(near.map((o) => o.lane)); lanes.add(lane);
      if (lanes.size < 3 && !near.some((o) => o.lane === lane)) { t.on = true; t.lane = lane; t.z = -175; t.v = 10 + Math.random() * 10; t.passed = false; t.m.visible = true; t.m.position.set(LANES[lane], 0, t.z); } }
  }
  if ((coinT -= dt) <= 0) { coinT = 2 + Math.random() * 2; const lane = rand(3); let n = 0; for (const k of coins) if (!k.on && n < 5) { k.on = true; k.m.visible = true; k.m.position.set(LANES[lane], 1, -175 - n * 5); n++; } }
  for (const t of traffic) if (t.on) {
    t.z += (speed - t.v) * dt; t.m.position.z = t.z; t.m.position.x += (LANES[t.lane] - t.m.position.x) * Math.min(1, dt * 3);
    if (t.z > 14) { t.on = false; t.m.visible = false; }
    const dx = Math.abs(t.m.position.x - px);
    if (dx < 1.8 && Math.abs(t.z) < 3.75) { crash(); return; }
    if (!t.passed && t.z > 2.5) { t.passed = true; if (dx < 2.9) { score += 15; shake = Math.max(shake, 0.12); beep(1200, 0.05, "triangle", 0.03); } }
  }
  for (const k of coins) if (k.on) { k.m.position.z += speed * dt; k.m.rotation.y += dt * 5; if (k.m.position.z > 10) { k.on = false; k.m.visible = false; } else if (Math.abs(k.m.position.x - px) < 1.4 && Math.abs(k.m.position.z) < 1.8) { k.on = false; k.m.visible = false; coinsN++; score += 25; beep(1320, 0.06, "triangle", 0.04); vibrate(8); } }
  const total = score + Math.floor(dist / 5);
  if (total !== shown) { shown = total; ui.score.textContent = total; }
  const nl = 1 + Math.floor(dist / 900); if (nl !== level) { level = nl; setLevel(level); beep(880, 0.2, "triangle"); }
  const k = 1 - Math.exp(-dt * 6); camPos.x += (px * 0.55 - camPos.x) * k;
  camera.position.set(camPos.x + (Math.random() - 0.5) * shake, 3.2 + (Math.random() - 0.5) * shake, 7.6 - (speed - 24) * 0.02);
  camera.fov = 58 + (speed - 24) * 0.33; camera.updateProjectionMatrix(); camera.lookAt(px * 0.8, 1, -10);
  shake = Math.max(0, shake - dt * 1.5);
}
boot3(setup, frame);
`;

export const STACK3D_JS = String.raw`
let stack = [], falls = [], cur = null, axis = "x", dirS = 1, spd = 6, score = 0, combo = 0, camY = 2, boxG = null, baseHue = 0, light = null, tm = 0, rings = [];
const col = (i) => new T3.Color().setHSL(((baseHue + i * 6) % 360) / 360, 0.62, 0.58);
function block(w, d, x, y, z, i) { const m = new T3.Mesh(boxG, new T3.MeshStandardMaterial({ color: col(i), roughness: 0.5, metalness: 0.05 })); m.scale.set(w, 1, d); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m); return { m, w, d }; }
function kill(b) { scene.remove(b.m); b.m.material.dispose(); }
function setup() {
  scene.background = new T3.Color(0x0f172a);
  scene.add(new T3.HemisphereLight(0xffffff, 0x334155, 1.25));
  light = new T3.DirectionalLight(0xffffff, 1.9); light.position.set(8, 20, 12); light.castShadow = true; light.shadow.mapSize.set(1024, 1024); Object.assign(light.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 80 }); scene.add(light); scene.add(light.target);
  boxG = new T3.BoxGeometry(1, 1, 1);
  const pedestal = new T3.Mesh(new T3.BoxGeometry(6, 30, 6), new T3.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })); pedestal.position.y = -15.5; pedestal.receiveShadow = true; scene.add(pedestal);
  baseHue = rand(360); stack = [block(6, 6, 0, 0, 0, 0)];
  camera.fov = 38; camera.position.set(14, 14, 14); camera.lookAt(0, 0, 0);
}
function reset() {
  for (const b of stack) kill(b); for (const f of falls) kill(f); if (cur) kill(cur); for (const r of rings) { scene.remove(r.m); r.m.material.dispose(); }
  stack = []; falls = []; rings = []; baseHue = rand(360); score = 0; combo = 0; spd = 6; camY = 2; stack.push(block(6, 6, 0, 0, 0, 0)); next(); setScore(0); setLevel(1);
}
function next() { const top = stack[stack.length - 1]; axis = stack.length % 2 ? "x" : "z"; const i = stack.length; cur = block(top.w, top.d, axis === "x" ? -9 : top.m.position.x, top.m.position.y + 1, axis === "z" ? -9 : top.m.position.z, i); dirS = 1; }
function ring(x, y, z, w, d) { const g = new T3.EdgesGeometry(new T3.BoxGeometry(w + 0.3, 0.05, d + 0.3)); const m = new T3.LineSegments(g, new T3.LineBasicMaterial({ color: 0xffffff, transparent: true })); m.position.set(x, y - 0.5, z); scene.add(m); rings.push({ m, t: 0 }); }
function place() {
  if (state !== "play" || !cur) return;
  const top = stack[stack.length - 1], a = axis, size = a === "x" ? top.w : top.d;
  const delta = cur.m.position[a] - top.m.position[a], over = size - Math.abs(delta);
  if (over <= 0) { falls.push(Object.assign(cur, { vy: 0, spin: (Math.random() - 0.5) * 4 })); cur = null; beep(140, 0.4, "sawtooth", 0.05); vibrate(120); gameOver(score, "¡Se cayó la torre! " + score + " pisos"); return; }
  if (Math.abs(delta) < 0.2) {
    cur.m.position[a] = top.m.position[a]; combo++;
    if (combo >= 3) { if (a === "x" && cur.w < 6) { cur.w = Math.min(6, cur.w + 0.35); cur.m.scale.x = cur.w; } if (a === "z" && cur.d < 6) { cur.d = Math.min(6, cur.d + 0.35); cur.m.scale.z = cur.d; } }
    beep(440 * Math.pow(1.06, Math.min(combo, 14)), 0.14, "triangle", 0.05); vibrate(10); ring(cur.m.position.x, cur.m.position.y, cur.m.position.z, cur.w, cur.d);
  } else {
    combo = 0; const cut = Math.abs(delta), sign = Math.sign(delta);
    if (a === "x") { cur.w = over; cur.m.scale.x = over; } else { cur.d = over; cur.m.scale.z = over; }
    cur.m.position[a] = top.m.position[a] + delta / 2;
    const fp = top.m.position[a] + sign * size / 2 + delta / 2;
    const f = block(a === "x" ? cut : cur.w, a === "z" ? cut : cur.d, a === "x" ? fp : cur.m.position.x, cur.m.position.y, a === "z" ? fp : cur.m.position.z, stack.length);
    f.m.material.color.copy(cur.m.material.color); falls.push(Object.assign(f, { vy: 0, spin: sign * (1 + Math.random() * 2), ax: a }));
    beep(300, 0.06, "square", 0.03);
  }
  stack.push(cur); score++; setScore(score); setLevel(1 + Math.floor(score / 10)); spd = Math.min(14, 6 + score * 0.17); next();
}
cv.addEventListener("pointerdown", (e) => { e.preventDefault(); place(); });
addEventListener("keydown", (e) => { if (e.key === " " && state === "play") { e.preventDefault(); place(); } });
function frame(dt) {
  tm += dt;
  if (cur && state === "play") { const top = stack[stack.length - 1], p = cur.m.position; p[axis] += dirS * spd * dt; const off = p[axis] - top.m.position[axis]; if (off > 9) { p[axis] = top.m.position[axis] + 9; dirS = -1; } if (off < -9) { p[axis] = top.m.position[axis] - 9; dirS = 1; } }
  for (const f of falls) { f.vy -= 28 * dt; f.m.position.y += f.vy * dt; if (f.ax === "z") f.m.rotation.x += f.spin * dt; else f.m.rotation.z -= f.spin * dt; }
  for (const f of falls) if (f.m.position.y < camY - 40) { kill(f); f.gone = true; } falls = falls.filter((f) => !f.gone);
  for (const r of rings) { r.t += dt; r.m.scale.setScalar(1 + r.t * 1.4); r.m.material.opacity = Math.max(0, 1 - r.t * 2); if (r.t > 0.5) { scene.remove(r.m); r.m.material.dispose(); r.gone = true; } } rings = rings.filter((r) => !r.gone);
  const topY = stack.length ? stack[stack.length - 1].m.position.y : 0; camY += (topY + 2 - camY) * (1 - Math.exp(-dt * 4));
  const orbit = state === "play" ? 0.78 : 0.78 + tm * 0.25;
  camera.position.set(Math.cos(orbit) * 19, camY + 12, Math.sin(orbit) * 19); camera.lookAt(0, camY - 1.5, 0);
  light.position.set(8, camY + 20, 12); light.target.position.set(0, camY - 2, 0);
  scene.background.setHSL(((baseHue + stack.length * 6) % 360) / 360, 0.35, 0.12);
}
boot3(setup, frame);
`;

export const EXPLORADOR3D_JS = String.raw`
let player, body, trees = [], gems = [], foes = [], hearts = 3, timeLeft = 60, lvl = 1, score = 0, yaw = 0.7, pitch = 0.5, camDist = 12, vy = 0, py = 0, inv = 0, got = 0, face = 0, tm = 0, vel = { x: 0, z: 0 }, hudEl, joyEl, hudT = 0, water, gemG, gemM, foeG, foeM;
const keys = {}, joy = { id: null, sx: 0, sy: 0, x: 0, y: 0 }, look = { id: null, lx: 0, ly: 0 };
addEventListener("keydown", (e) => { const k = e.key.toLowerCase(); keys[k] = true; if (state === "play" && ["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault(); });
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
const st = document.createElement("style"); st.textContent = ".joy{position:absolute;width:110px;height:110px;margin:-55px 0 0 -55px;border-radius:50%;background:#ffffff22;border:2px solid #ffffff55;pointer-events:none;display:none;z-index:3}.joy i{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:#ffffffcc;box-shadow:0 4px 14px #0006}.hud3d{position:absolute;left:10px;top:10px;z-index:3;display:flex;gap:8px;font:700 14px/1 system-ui,sans-serif;color:#fff;pointer-events:none}.hud3d span{background:#0008;padding:8px 10px;border-radius:999px;backdrop-filter:blur(4px)}"; document.head.appendChild(st);
joyEl = document.createElement("div"); joyEl.className = "joy"; joyEl.innerHTML = "<i></i>"; ui.stage.appendChild(joyEl);
hudEl = document.createElement("div"); hudEl.className = "hud3d"; ui.stage.appendChild(hudEl);
cv.addEventListener("pointerdown", (e) => {
  const r = ui.stage.getBoundingClientRect();
  if (e.pointerType !== "mouse" && e.clientX < r.left + r.width / 2 && joy.id === null) { joy.id = e.pointerId; joy.sx = e.clientX; joy.sy = e.clientY; joy.x = 0; joy.y = 0; joyEl.style.display = "block"; joyEl.style.left = e.clientX - r.left + "px"; joyEl.style.top = e.clientY - r.top + "px"; joyEl.firstChild.style.transform = ""; }
  else if (look.id === null) { look.id = e.pointerId; look.lx = e.clientX; look.ly = e.clientY; }
  try { cv.setPointerCapture(e.pointerId); } catch {}
});
cv.addEventListener("pointermove", (e) => {
  if (e.pointerId === joy.id) { let dx = e.clientX - joy.sx, dy = e.clientY - joy.sy; const d = Math.hypot(dx, dy); if (d > 45) { dx *= 45 / d; dy *= 45 / d; } joy.x = dx / 45; joy.y = dy / 45; joyEl.firstChild.style.transform = "translate(" + dx + "px," + dy + "px)"; }
  else if (e.pointerId === look.id) { yaw -= (e.clientX - look.lx) * 0.006; pitch = Math.max(0.12, Math.min(1.2, pitch + (e.clientY - look.ly) * 0.004)); look.lx = e.clientX; look.ly = e.clientY; }
});
const up = (e) => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; joyEl.style.display = "none"; } if (e.pointerId === look.id) look.id = null; };
cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
cv.addEventListener("wheel", (e) => { e.preventDefault(); camDist = Math.max(6, Math.min(20, camDist + e.deltaY * 0.01)); }, { passive: false });
function setup() {
  scene.background = new T3.Color(0x87ceeb); scene.fog = new T3.Fog(0x87ceeb, 50, 140);
  scene.add(new T3.HemisphereLight(0xffffff, 0x3f6212, 1.3));
  const sun = new T3.DirectionalLight(0xfff4e0, 2.2); sun.position.set(20, 30, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 90 }); sun.shadow.bias = -0.0005; scene.add(sun);
  water = new T3.Mesh(new T3.CircleGeometry(300, 48), new T3.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.92 })); water.rotation.x = -Math.PI / 2; water.position.y = -0.6; scene.add(water);
  const sand = new T3.Mesh(new T3.CylinderGeometry(30, 32, 1.2, 64), new T3.MeshStandardMaterial({ color: 0xf5deb3, roughness: 1 })); sand.position.y = -0.7; sand.receiveShadow = true; scene.add(sand);
  const grass = new T3.Mesh(new T3.CylinderGeometry(27, 28.5, 1, 64), new T3.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.95 })); grass.position.y = -0.5; grass.receiveShadow = true; scene.add(grass);
  const N = 42, trunk = new T3.InstancedMesh(new T3.CylinderGeometry(0.25, 0.35, 1.6, 8), new T3.MeshStandardMaterial({ color: 0x92400e, roughness: 1 }), N), leaf = new T3.InstancedMesh(new T3.ConeGeometry(1.4, 3.2, 9), new T3.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9, flatShading: true }), N);
  trunk.castShadow = leaf.castShadow = true; const m = new T3.Matrix4(), q = new T3.Quaternion();
  for (let i = 0; i < N; i++) { let x, z; do { const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 19; x = Math.cos(a) * r; z = Math.sin(a) * r; } while (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 3)); const s = 0.8 + Math.random() * 0.6; trees.push({ x, z, r: 0.7 * s }); m.compose(new T3.Vector3(x, 0.8 * s, z), q, new T3.Vector3(s, s, s)); trunk.setMatrixAt(i, m); m.compose(new T3.Vector3(x, 3 * s, z), q, new T3.Vector3(s, s, s)); leaf.setMatrixAt(i, m); }
  scene.add(trunk, leaf);
  player = new T3.Group(); body = new T3.Mesh(new T3.CapsuleGeometry(0.55, 0.8, 6, 14), new T3.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 })); body.position.y = 0.95; body.castShadow = true; player.add(body);
  const eyeG = new T3.SphereGeometry(0.12, 10, 8), eyeM = new T3.MeshStandardMaterial({ color: 0xffffff }), pupM = new T3.MeshBasicMaterial({ color: 0x111827 });
  for (const s of [-0.2, 0.2]) { const e = new T3.Mesh(eyeG, eyeM); e.position.set(s, 0.35, 0.47); const p = new T3.Mesh(new T3.SphereGeometry(0.06, 8, 6), pupM); p.position.set(0, 0, 0.09); e.add(p); body.add(e); }
  const cap = new T3.Mesh(new T3.ConeGeometry(0.45, 0.6, 12), new T3.MeshStandardMaterial({ color: 0x2563eb })); cap.position.y = 0.95; body.add(cap); scene.add(player);
  gemG = new T3.OctahedronGeometry(0.5); gemM = new T3.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.15, flatShading: true });
  foeG = new T3.IcosahedronGeometry(0.75, 0); foeM = new T3.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.5, flatShading: true, roughness: 0.5 });
  camera.position.set(12, 10, 12); camera.lookAt(0, 0, 0);
}
function freeSpot(minR) { for (let k = 0; k < 200; k++) { const a = Math.random() * Math.PI * 2, r = minR + Math.random() * (24 - minR), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!trees.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 1.4)) return [x, z]; } return [0, 5]; }
function newLevel() {
  for (const g of gems) scene.remove(g.m); for (const f of foes) scene.remove(f.m); gems = []; foes = [];
  const n = Math.min(14, 6 + lvl * 2); for (let i = 0; i < n; i++) { const [x, z] = freeSpot(4); const m = new T3.Mesh(gemG, gemM); m.castShadow = true; m.position.set(x, 1, z); scene.add(m); gems.push({ m, x, z, ph: Math.random() * 6 }); }
  const f = Math.min(8, lvl + 1); for (let i = 0; i < f; i++) { const [x, z] = freeSpot(10); const m = new T3.Mesh(foeG, foeM); m.castShadow = true; m.position.set(x, 0.8, z); scene.add(m); foes.push({ m, hx: x, hz: z, a: Math.random() * 6, x, z }); }
  got = 0; timeLeft = 40 + n * 3; player.position.set(0, 0, 0); vel.x = vel.z = 0;
}
function reset() { lvl = 1; hearts = 3; score = 0; inv = 0; setScore(0); setLevel(1); newLevel(); }
function hurtMe(f) { hearts--; inv = 1.6; vibrate(140); beep(150, 0.3, "sawtooth", 0.05); const dx = player.position.x - f.x, dz = player.position.z - f.z, d = Math.hypot(dx, dz) || 1; vel.x = dx / d * 14; vel.z = dz / d * 14; vy = 6; if (hearts <= 0) gameOver(score, "Te atraparon los bichos 👾"); }
function frame(dt) {
  tm += dt; if (!player) return;
  water.position.y = -0.6 + Math.sin(tm * 0.8) * 0.05;
  for (const g of gems) { g.m.rotation.y += dt * 2; g.m.position.y = 1 + Math.sin(tm * 3 + g.ph) * 0.25; }
  for (const f of foes) { f.m.rotation.x += dt * 2; f.m.rotation.y += dt * 3; }
  if (state !== "play") { yaw += dt * 0.15; }
  else {
    let ix = (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0) + joy.x, iz = (keys["s"] || keys["arrowdown"] ? 1 : 0) - (keys["w"] || keys["arrowup"] ? 1 : 0) + joy.y;
    const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const mx = rx * ix + fx * -iz, mz = rz * ix + fz * -iz, spd = 8.5;
    const k = 1 - Math.exp(-dt * 10); vel.x += (mx * spd - vel.x) * k; vel.z += (mz * spd - vel.z) * k;
    const p = player.position; p.x += vel.x * dt; p.z += vel.z * dt;
    for (const t of trees) { const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz), m = t.r + 0.55 - d; if (m > 0 && d > 0) { p.x += dx / d * m; p.z += dz / d * m; } }
    const rr2 = Math.hypot(p.x, p.z); if (rr2 > 26) { p.x *= 26 / rr2; p.z *= 26 / rr2; }
    if ((keys[" "]) && py <= 0.001) { vy = 7.5; beep(520, 0.06, "triangle"); }
    vy -= 22 * dt; py = Math.max(0, py + vy * dt); if (py === 0) vy = Math.max(0, vy); p.y = py;
    const moving = Math.hypot(vel.x, vel.z) > 0.6;
    if (moving) { const target = Math.atan2(vel.x, vel.z); let d = target - face; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; face += d * Math.min(1, dt * 12); }
    player.rotation.y = face; body.position.y = 0.95 + (moving && py === 0 ? Math.abs(Math.sin(tm * 12)) * 0.15 : 0); body.rotation.x = moving ? 0.12 : 0;
    inv = Math.max(0, inv - dt); body.visible = inv <= 0 || Math.floor(tm * 12) % 2 === 0;
    for (const g of gems) if (!g.got && Math.hypot(g.m.position.x - p.x, g.m.position.z - p.z) < 1.2 && py < 2) { g.got = true; scene.remove(g.m); got++; score += 10 * lvl; setScore(score); beep(880 + got * 40, 0.08, "triangle", 0.05); vibrate(10); }
    gems = gems.filter((g) => !g.got);
    const chase = 3.4 + lvl * 0.45;
    for (const f of foes) { const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz); if (d < 10) { f.x += dx / d * chase * dt; f.z += dz / d * chase * dt; } else { f.a += dt * 0.7; const tx = f.hx + Math.cos(f.a) * 4, tz = f.hz + Math.sin(f.a) * 4; f.x += (tx - f.x) * dt; f.z += (tz - f.z) * dt; } const fr = Math.hypot(f.x, f.z); if (fr > 25) { f.x *= 25 / fr; f.z *= 25 / fr; } f.m.position.set(f.x, 0.8 + Math.abs(Math.sin(tm * 6 + f.a)) * 0.3, f.z); if (inv <= 0 && d < 1.3 && py < 1.2) { hurtMe(f); if (state !== "play") return; } }
    timeLeft -= dt; if (timeLeft <= 0) { timeLeft = 0; gameOver(score, "Se acabó el tiempo ⏱️"); return; }
    if (!gems.length) { score += Math.ceil(timeLeft) * 5; setScore(score); lvl++; setLevel(lvl); confetti(); beep(1040, 0.3, "triangle"); newLevel(); }
  }
  if ((hudT -= dt) <= 0) { hudT = 0.1; hudEl.innerHTML = "<span>" + "❤️".repeat(Math.max(0, hearts)) + "</span><span>💎 " + got + "/" + (got + gems.length) + "</span><span>⏱ " + Math.ceil(timeLeft) + "</span>"; hudEl.style.display = state === "play" ? "flex" : "none"; }
  const p = player.position, cx = p.x + Math.sin(yaw) * Math.cos(pitch) * camDist, cy = p.y + 1 + Math.sin(pitch) * camDist, cz = p.z + Math.cos(yaw) * Math.cos(pitch) * camDist;
  const k = 1 - Math.exp(-dt * 9); camera.position.x += (cx - camera.position.x) * k; camera.position.y += (cy - camera.position.y) * k; camera.position.z += (cz - camera.position.z) * k; camera.lookAt(p.x, p.y + 1.2, p.z);
}
boot3(setup, frame);
`;
