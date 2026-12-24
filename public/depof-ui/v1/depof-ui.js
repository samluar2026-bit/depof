/*!
 * Depof UI 1V — motor de interfaz de Depof
 * Botones reales, textos, apartados, sonidos, bloques 2D/3D/4D, personajes animados,
 * iconos profesionales, interfaces de IA y animaciones naturales.
 * Uso: <script src="https://depof.lovable.app/depof-ui/v1/depof-ui.js"></script>
 */
(function () {
  "use strict";
  if (window.DepofUI) return;

  var VERSION = "1V";
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------------ */
  /* Paleta                                                              */
  /* ------------------------------------------------------------------ */
  var COLORS = {
    fire: ["#ff6a3d", "#e8430f", "255,106,61"],
    ocean: ["#3d8bff", "#1f5fd6", "61,139,255"],
    mint: ["#2fd39a", "#14a874", "47,211,154"],
    gold: ["#ffc23d", "#e09a0b", "255,194,61"],
    violet: ["#8b5cf6", "#6d3fe0", "139,92,246"],
    rose: ["#ff4f7b", "#d92b58", "255,79,123"],
    night: ["#2a2d3a", "#14161f", "42,45,58"],
    snow: ["#ffffff", "#e6e8ee", "255,255,255"]
  };
  function tone(name) { return COLORS[name] || COLORS.fire; }
  function attr(el, name, def) { var v = el.getAttribute(name); return v === null ? def : v; }
  function flag(el, name) { return el.hasAttribute(name) && el.getAttribute(name) !== "false"; }

  /* ------------------------------------------------------------------ */
  /* Sonidos simples (sintetizados, sin archivos)                        */
  /* ------------------------------------------------------------------ */
  var ctx = null;
  function audio() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function tone1(ac, opts) {
    var t = ac.currentTime + (opts.delay || 0);
    var o = ac.createOscillator();
    var g = ac.createGain();
    o.type = opts.type || "sine";
    o.frequency.setValueAtTime(opts.from, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + opts.dur);
    var vol = (opts.vol || 1) * sound.volume;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t); o.stop(t + opts.dur + 0.02);
  }
  function noise(ac, dur, freq, vol) {
    var len = Math.floor(ac.sampleRate * dur);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ac.createBufferSource(); src.buffer = buf;
    var f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 0.8;
    var g = ac.createGain(); g.gain.value = vol * sound.volume;
    src.connect(f); f.connect(g); g.connect(ac.destination); src.start();
  }
  var SOUNDS = {
    click: function (ac) { tone1(ac, { from: 1400, to: 700, dur: 0.06, vol: 0.5, type: "triangle" }); },
    pop: function (ac) { tone1(ac, { from: 500, to: 1100, dur: 0.09, vol: 0.55 }); },
    hover: function (ac) { tone1(ac, { from: 2200, to: 2000, dur: 0.035, vol: 0.12 }); },
    tap: function (ac) { noise(ac, 0.04, 3000, 0.5); },
    success: function (ac) {
      [523.25, 659.25, 783.99].forEach(function (f, i) { tone1(ac, { from: f, dur: 0.18, vol: 0.4, delay: i * 0.08, type: "triangle" }); });
    },
    error: function (ac) { tone1(ac, { from: 220, to: 150, dur: 0.22, vol: 0.35, type: "square" }); },
    whoosh: function (ac) { noise(ac, 0.3, 900, 0.6); },
    coin: function (ac) { tone1(ac, { from: 988, dur: 0.07, vol: 0.35, type: "square" }); tone1(ac, { from: 1319, dur: 0.25, vol: 0.3, delay: 0.07, type: "square" }); },
    jump: function (ac) { tone1(ac, { from: 300, to: 900, dur: 0.16, vol: 0.35, type: "square" }); }
  };
  var sound = {
    enabled: true,
    volume: 0.25,
    list: Object.keys(SOUNDS),
    play: function (name) {
      if (!sound.enabled || !name || name === "none") return;
      var fn = SOUNDS[name]; if (!fn) return;
      var ac = audio(); if (!ac) return;
      try { fn(ac); } catch (e) { /* audio no disponible */ }
    }
  };

  /* ------------------------------------------------------------------ */
  /* Estilos globales (textos, apartados, efectos)                       */
  /* ------------------------------------------------------------------ */
  var GLOBAL_CSS = [
    ":root{--dui-font:'Inter','SF Pro Display','Segoe UI',system-ui,-apple-system,sans-serif}",
    ".dui-white{color:#fff;font-family:var(--dui-font);font-weight:600;letter-spacing:-.01em;text-shadow:0 1px 0 rgba(0,0,0,.25),0 8px 24px rgba(0,0,0,.35)}",
    ".dui-black{color:#0a0a0c;font-family:var(--dui-font);font-weight:900;letter-spacing:-.045em;line-height:.92;font-size:clamp(44px,9vw,132px);text-shadow:0 1px 0 rgba(255,255,255,.55)}",
    ".dui-glow-text{text-shadow:0 0 18px rgba(255,140,80,.45),0 0 2px rgba(255,255,255,.6)}",
    "depof-button,depof-block,depof-character{display:inline-block;vertical-align:middle}",
    "depof-hero,depof-section{display:block}",
    ".dui-confetti{position:fixed;pointer-events:none;z-index:2147483646;width:9px;height:14px;border-radius:2px;will-change:transform,opacity}",
    ".dui-toast-wrap{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);display:flex;flex-direction:column;gap:8px;z-index:2147483647;pointer-events:none}",
    ".dui-toast{font:600 14px/1.3 var(--dui-font);color:#fff;background:rgba(20,22,30,.86);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.12);padding:12px 18px;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.35);animation:dui-toast-in .35s cubic-bezier(.2,1.4,.4,1) both}",
    ".dui-toast.ok{border-color:rgba(47,211,154,.5)}.dui-toast.bad{border-color:rgba(255,79,123,.5)}",
    "@keyframes dui-toast-in{from{opacity:0;transform:translateY(14px) scale(.96)}to{opacity:1;transform:none}}",
    "@keyframes dui-bounce{0%,100%{transform:translateY(0)}30%{transform:translateY(-22px) scaleY(1.04)}55%{transform:translateY(0) scaleY(.92) scaleX(1.06)}75%{transform:translateY(-6px)}}",
    "@keyframes dui-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-7px)}40%,80%{transform:translateX(7px)}}",
    "@keyframes dui-pop{0%{transform:scale(1)}40%{transform:scale(1.14)}70%{transform:scale(.96)}100%{transform:scale(1)}}",
    "@keyframes dui-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}",
    "@keyframes dui-spin{to{transform:rotate(360deg)}}",
    "@keyframes dui-dance{0%,100%{transform:rotate(0) translateY(0)}25%{transform:rotate(-8deg) translateY(-6px)}50%{transform:rotate(0) translateY(0)}75%{transform:rotate(8deg) translateY(-6px)}}",
    "@keyframes dui-pulse{0%,100%{filter:drop-shadow(0 0 0 rgba(255,106,61,0))}50%{filter:drop-shadow(0 0 18px rgba(255,106,61,.7))}}",
    "@media (prefers-reduced-motion: reduce){.dui-confetti{display:none}}"
  ].join("\n");
  var styleEl = document.createElement("style");
  styleEl.id = "depof-ui-1v";
  styleEl.textContent = GLOBAL_CSS;
  (document.head || document.documentElement).appendChild(styleEl);

  /* ------------------------------------------------------------------ */
  /* Efectos y animaciones de juego                                      */
  /* ------------------------------------------------------------------ */
  var ANIMS = { bounce: ".7s", shake: ".45s", pop: ".4s", float: "2.4s", spin: "1s", dance: ".8s", pulse: "1.4s" };
  function animate(el, name, opts) {
    if (typeof el === "string") el = document.querySelector(el);
    if (!el || !ANIMS[name] || reduced) return Promise.resolve();
    opts = opts || {};
    var loop = opts.loop ? "infinite" : String(opts.times || 1);
    return new Promise(function (res) {
      el.style.animation = "none"; void el.offsetWidth;
      el.style.animation = "dui-" + name + " " + (opts.duration || ANIMS[name]) + " cubic-bezier(.3,.7,.4,1) " + loop;
      if (!opts.loop) el.addEventListener("animationend", function done() { el.removeEventListener("animationend", done); el.style.animation = ""; res(); });
      else res();
    });
  }
  function confetti(opts) {
    opts = opts || {};
    if (reduced) return;
    var x = opts.x != null ? opts.x : innerWidth / 2;
    var y = opts.y != null ? opts.y : innerHeight / 2;
    var n = opts.count || 80;
    var palette = opts.colors || ["#ff6a3d", "#ffc23d", "#2fd39a", "#3d8bff", "#8b5cf6", "#ff4f7b", "#ffffff"];
    for (var i = 0; i < n; i++) (function () {
      var p = document.createElement("i");
      p.className = "dui-confetti";
      p.style.background = palette[(Math.random() * palette.length) | 0];
      p.style.left = x + "px"; p.style.top = y + "px";
      document.body.appendChild(p);
      var ang = Math.random() * Math.PI * 2, spd = 6 + Math.random() * 9;
      var vx = Math.cos(ang) * spd, vy = Math.sin(ang) * spd - 7, rot = Math.random() * 360, vr = (Math.random() - .5) * 24;
      var px = 0, py = 0, life = 0, max = 70 + Math.random() * 40, last = 0;
      // Física por tiempo (no por fotograma): igual de rápida a 60, 90, 120 o 144 Hz.
      (function step(now) {
        var f = last ? Math.min(3, (now - last) / 16.667) : 1; last = now || performance.now();
        life += f; vy += 0.35 * f; vx *= Math.pow(0.985, f); px += vx * f; py += vy * f; rot += vr * f;
        p.style.transform = "translate(" + px + "px," + py + "px) rotate(" + rot + "deg) rotateX(" + rot * 2 + "deg)";
        p.style.opacity = String(Math.max(0, 1 - life / max));
        if (life < max) requestAnimationFrame(step); else p.remove();
      })(performance.now());
    })();
  }
  var toastWrap = null;
  function toast(msg, type) {
    if (!toastWrap) { toastWrap = document.createElement("div"); toastWrap.className = "dui-toast-wrap"; document.body.appendChild(toastWrap); }
    var t = document.createElement("div");
    t.className = "dui-toast" + (type === "ok" ? " ok" : type === "bad" ? " bad" : "");
    t.textContent = msg;
    toastWrap.appendChild(t);
    sound.play(type === "bad" ? "error" : type === "ok" ? "success" : "pop");
    setTimeout(function () { t.style.transition = "opacity .3s, transform .3s"; t.style.opacity = "0"; t.style.transform = "translateY(8px)"; setTimeout(function () { t.remove(); }, 320); }, 2600);
  }

  function define(name, cls) { if (!customElements.get(name)) customElements.define(name, cls); }

  /* ------------------------------------------------------------------ */
  /* <depof-button>                                                      */
  /* ------------------------------------------------------------------ */
  var BUTTON_CSS = [
    ":host{display:inline-block;--c1:#ff6a3d;--c2:#e8430f;--rgb:255,106,61;--h:48px;--px:24px;--fs:15px;-webkit-tap-highlight-color:transparent}",
    ":host([size=sm]){--h:38px;--px:16px;--fs:13px}:host([size=lg]){--h:58px;--px:32px;--fs:17px}:host([size=xl]){--h:70px;--px:42px;--fs:20px}",
    ":host([block]){display:block}:host([block]) button{width:100%}",
    "button{all:unset;box-sizing:border-box;position:relative;display:inline-flex;align-items:center;justify-content:center;gap:10px;height:var(--h);padding:0 var(--px);border-radius:calc(var(--h)/3);font:700 var(--fs)/1 var(--dui-font,'Inter',system-ui,sans-serif);letter-spacing:.01em;color:#fff;cursor:pointer;user-select:none;overflow:hidden;isolation:isolate;transform-style:preserve-3d;",
    "background:linear-gradient(180deg,var(--c1),var(--c2));",
    "box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -2px 0 rgba(0,0,0,.18),0 1px 2px rgba(0,0,0,.25),0 8px 22px -6px rgba(var(--rgb),.55);",
    "transition:transform .18s cubic-bezier(.3,1.5,.5,1),box-shadow .25s ease,filter .2s ease;transform:perspective(600px) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg)) translateY(var(--ty,0))}",
    "button::before{content:'';position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.28),rgba(255,255,255,0) 52%);pointer-events:none;z-index:-1}",
    ".shine{position:absolute;top:0;left:-60%;width:45%;height:100%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.45),transparent);transform:skewX(-20deg);pointer-events:none;opacity:0}",
    "button:hover{--ty:-2px;filter:saturate(1.08) brightness(1.04);box-shadow:inset 0 1px 0 rgba(255,255,255,.4),inset 0 -2px 0 rgba(0,0,0,.18),0 2px 4px rgba(0,0,0,.2),0 14px 30px -8px rgba(var(--rgb),.65)}",
    "button:hover .shine{animation:shine .9s ease forwards}",
    "@keyframes shine{0%{left:-60%;opacity:0}20%{opacity:1}100%{left:130%;opacity:0}}",
    "button:active,button.down{--ty:1px;transition-duration:.06s;box-shadow:inset 0 2px 6px rgba(0,0,0,.25),0 1px 2px rgba(0,0,0,.2),0 4px 12px -6px rgba(var(--rgb),.5)}",
    "button:focus-visible{outline:3px solid rgba(var(--rgb),.55);outline-offset:3px}",
    ".ripple{position:absolute;border-radius:50%;background:rgba(255,255,255,.45);transform:scale(0);animation:ripple .6s ease-out forwards;pointer-events:none}",
    "@keyframes ripple{to{transform:scale(1);opacity:0}}",
    /* glow */
    ":host([glow]) button{box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 0 0 1px rgba(var(--rgb),.4),0 0 22px rgba(var(--rgb),.45),0 10px 30px -8px rgba(var(--rgb),.6)}",
    ":host([glow]) button:hover{box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 0 0 1px rgba(var(--rgb),.55),0 0 34px rgba(var(--rgb),.6),0 16px 36px -8px rgba(var(--rgb),.7)}",
    /* variantes */
    ":host([variant=glass]) button{color:#fff;background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,.08));backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4);border:1px solid rgba(255,255,255,.28);box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 10px 30px -10px rgba(0,0,0,.45)}",
    ":host([variant=outline]) button{color:var(--c1);background:transparent;box-shadow:inset 0 0 0 2px var(--c1)}:host([variant=outline]) button::before{display:none}",
    ":host([variant=outline]) button:hover{background:rgba(var(--rgb),.1)}",
    ":host([variant=ghost]) button{color:inherit;background:transparent;box-shadow:none}:host([variant=ghost]) button::before{display:none}:host([variant=ghost]) button:hover{background:rgba(127,127,127,.12)}",
    ":host([variant=neon]) button{color:#fff;background:#0b0c12;box-shadow:inset 0 0 0 1.5px rgba(var(--rgb),.9),0 0 14px rgba(var(--rgb),.55),inset 0 0 14px rgba(var(--rgb),.25);text-shadow:0 0 8px rgba(var(--rgb),.9)}",
    ":host([variant=neon]) button::before{display:none}",
    ":host([variant=neon]) button:hover{box-shadow:inset 0 0 0 1.5px rgba(var(--rgb),1),0 0 26px rgba(var(--rgb),.75),inset 0 0 20px rgba(var(--rgb),.35)}",
    ":host([variant='3d']) button{border-radius:14px;box-shadow:0 6px 0 var(--c2),0 6px 0 1px rgba(0,0,0,.25),0 14px 24px -6px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.35);--ty:-3px}",
    ":host([variant='3d']) button:hover{--ty:-5px;box-shadow:0 8px 0 var(--c2),0 8px 0 1px rgba(0,0,0,.25),0 18px 28px -6px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.35)}",
    ":host([variant='3d']) button:active,:host([variant='3d']) button.down{--ty:3px;box-shadow:0 0 0 var(--c2),0 0 0 1px rgba(0,0,0,.25),0 4px 8px -4px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.25)}",
    ":host([variant=white]) button{color:#111;background:linear-gradient(180deg,#fff,#eceef2);box-shadow:inset 0 1px 0 #fff,inset 0 -1px 0 rgba(0,0,0,.06),0 1px 2px rgba(0,0,0,.15),0 8px 22px -8px rgba(0,0,0,.35)}",
    ":host([variant=black]) button{color:#fff;background:linear-gradient(180deg,#2a2b31,#0b0b0e);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 1px 2px rgba(0,0,0,.4),0 10px 24px -8px rgba(0,0,0,.6)}",
    ":host([pill]) button{border-radius:999px}",
    /* estados */
    ":host([disabled]) button{opacity:.5;cursor:not-allowed;filter:grayscale(.3);pointer-events:none}",
    ".spin{width:1.1em;height:1.1em;border-radius:50%;border:2.5px solid rgba(255,255,255,.35);border-top-color:#fff;animation:sp .7s linear infinite;display:none}",
    ":host([loading]) .spin{display:inline-block}:host([loading]) button{pointer-events:none}:host([loading]) .label{opacity:.75}",
    "@keyframes sp{to{transform:rotate(360deg)}}",
    ".label{display:inline-flex;align-items:center;gap:8px;position:relative}",
    "@media (prefers-reduced-motion: reduce){button,button:hover{transition:none;--rx:0deg!important;--ry:0deg!important}.shine{display:none}}"
  ].join("");

  function DepofButton() { return Reflect.construct(HTMLElement, [], DepofButton); }
  DepofButton.prototype = Object.create(HTMLElement.prototype);
  DepofButton.prototype.constructor = DepofButton;
  Object.setPrototypeOf(DepofButton, HTMLElement);
  DepofButton.observedAttributes = ["color", "disabled", "loading"];
  DepofButton.prototype.connectedCallback = function () {
    if (this._ready) return; this._ready = true;
    var self = this;
    var root = this.attachShadow({ mode: "open" });
    root.innerHTML = "<style>" + BUTTON_CSS + "</style><button part=\"button\" type=\"button\"><span class=\"shine\"></span><span class=\"spin\"></span><span class=\"label\"><slot></slot></span></button>";
    var btn = root.querySelector("button");
    this._btn = btn;
    this._paint();
    btn.addEventListener("pointerenter", function () { if (flag(self, "hover-sound")) sound.play("hover"); });
    btn.addEventListener("pointermove", function (e) {
      if (reduced || self.getAttribute("variant") === "3d") return;
      var r = btn.getBoundingClientRect();
      var dx = (e.clientX - r.left) / r.width - 0.5, dy = (e.clientY - r.top) / r.height - 0.5;
      btn.style.setProperty("--ry", (dx * 8).toFixed(2) + "deg");
      btn.style.setProperty("--rx", (-dy * 8).toFixed(2) + "deg");
    });
    btn.addEventListener("pointerleave", function () { btn.style.setProperty("--rx", "0deg"); btn.style.setProperty("--ry", "0deg"); btn.classList.remove("down"); });
    btn.addEventListener("pointerdown", function (e) {
      btn.classList.add("down");
      var r = btn.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2.2;
      var rp = document.createElement("span");
      rp.className = "ripple";
      rp.style.width = rp.style.height = size + "px";
      rp.style.left = (e.clientX - r.left - size / 2) + "px";
      rp.style.top = (e.clientY - r.top - size / 2) + "px";
      btn.appendChild(rp);
      setTimeout(function () { rp.remove(); }, 650);
      sound.play(attr(self, "sound", "click"));
    });
    btn.addEventListener("pointerup", function () { btn.classList.remove("down"); });
    btn.addEventListener("click", function (e) {
      if (flag(self, "confetti")) confetti({ x: e.clientX, y: e.clientY, count: 60 });
      var fx = self.getAttribute("effect"); if (fx) animate(self, fx);
      var href = self.getAttribute("href"); if (href) location.href = href;
    });
  };
  DepofButton.prototype.attributeChangedCallback = function () { if (this._btn) this._paint(); };
  DepofButton.prototype._paint = function () {
    var c = this.getAttribute("color") || "fire";
    var t = COLORS[c];
    if (!t && /^#|rgb|hsl/.test(c)) t = [c, c, "255,106,61"];
    t = t || COLORS.fire;
    this.style.setProperty("--c1", t[0]); this.style.setProperty("--c2", t[1]); this.style.setProperty("--rgb", t[2]);
    this._btn.setAttribute("aria-busy", flag(this, "loading") ? "true" : "false");
    if (flag(this, "disabled")) this._btn.setAttribute("aria-disabled", "true"); else this._btn.removeAttribute("aria-disabled");
  };
  DepofButton.prototype.focus = function () { if (this._btn) this._btn.focus(); };
  define("depof-button", DepofButton);

  /* ------------------------------------------------------------------ */
  /* <depof-hero>  textos blancos reales + texto negro grande            */
  /* ------------------------------------------------------------------ */
  var HERO_CSS = [
    ":host{display:block;font-family:var(--dui-font,'Inter',system-ui,sans-serif)}",
    ".wrap{position:relative;overflow:hidden;border-radius:var(--radius,28px);min-height:var(--h,min(88vh,760px));display:flex;flex-direction:column;justify-content:space-between;",
    "background:radial-gradient(120% 60% at 20% 0%,rgba(255,106,61,.35),transparent 60%),radial-gradient(90% 50% at 90% 10%,rgba(61,139,255,.28),transparent 60%),linear-gradient(180deg,#0b0b10 0%,#17151c 46%,#d9d4cc 76%,#f3efe8 100%)}",
    ".grain{position:absolute;inset:0;opacity:.07;pointer-events:none;background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")}",
    ".top{position:relative;padding:clamp(28px,6vw,72px) clamp(22px,6vw,72px) 0}",
    ".kicker{display:inline-flex;align-items:center;gap:8px;color:rgba(255,255,255,.85);font-weight:600;font-size:13px;letter-spacing:.14em;text-transform:uppercase;padding:8px 14px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(10px)}",
    ".kicker i{width:8px;height:8px;border-radius:50%;background:#ff6a3d;box-shadow:0 0 12px #ff6a3d}",
    ".light{margin:22px 0 0;color:#fff;font-weight:600;font-size:clamp(22px,3.4vw,40px);line-height:1.15;letter-spacing:-.02em;max-width:22ch;text-shadow:0 1px 0 rgba(0,0,0,.3),0 10px 30px rgba(0,0,0,.4)}",
    ".sub{margin:14px 0 0;color:rgba(255,255,255,.72);font-size:clamp(15px,1.5vw,18px);line-height:1.55;max-width:46ch}",
    ".actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:26px}",
    ".bottom{position:relative;padding:0 clamp(18px,5vw,64px) clamp(18px,4vw,48px)}",
    ".dark{margin:0;color:#09090b;font-weight:900;font-size:clamp(46px,10.5vw,160px);line-height:.9;letter-spacing:-.055em;text-shadow:0 1px 0 rgba(255,255,255,.6);word-break:break-word}",
    ".dark span{display:inline-block;opacity:0;transform:translateY(40px);animation:up .9s cubic-bezier(.2,.9,.2,1) forwards}",
    "@keyframes up{to{opacity:1;transform:none}}",
    ".light,.sub,.kicker,.actions{opacity:0;animation:fade .9s ease forwards}.light{animation-delay:.1s}.sub{animation-delay:.2s}.actions{animation-delay:.3s}",
    "@keyframes fade{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}",
    "@media (prefers-reduced-motion: reduce){.dark span,.light,.sub,.kicker,.actions{animation:none;opacity:1;transform:none}}"
  ].join("");
  function DepofHero() { return Reflect.construct(HTMLElement, [], DepofHero); }
  DepofHero.prototype = Object.create(HTMLElement.prototype);
  DepofHero.prototype.constructor = DepofHero;
  Object.setPrototypeOf(DepofHero, HTMLElement);
  DepofHero.prototype.connectedCallback = function () {
    if (this._ready) return; this._ready = true;
    var root = this.attachShadow({ mode: "open" });
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
    var words = attr(this, "dark", "tu VIDA · tu vecina · familias").split("·");
    var dark = words.map(function (w, i) { return "<span style=\"animation-delay:" + (0.25 + i * 0.12) + "s\">" + esc(w.trim()) + "</span>"; }).join(" ");
    var kicker = this.getAttribute("kicker");
    root.innerHTML = "<style>" + HERO_CSS + "</style><section class=\"wrap\" part=\"hero\"><div class=\"grain\"></div><div class=\"top\">" +
      (kicker ? "<span class=\"kicker\"><i></i>" + esc(kicker) + "</span>" : "") +
      "<p class=\"light\">" + esc(attr(this, "light", "Crea, comparte y vive en Depof")) + "</p>" +
      (this.getAttribute("sub") ? "<p class=\"sub\">" + esc(this.getAttribute("sub")) + "</p>" : "") +
      "<div class=\"actions\"><slot></slot></div></div><div class=\"bottom\"><h1 class=\"dark\">" + dark + "</h1></div></section>";
  };
  define("depof-hero", DepofHero);

  /* ------------------------------------------------------------------ */
  /* <depof-section>  apartados bien hechos                              */
  /* ------------------------------------------------------------------ */
  var SECTION_CSS = [
    ":host{display:block;--rgb:255,106,61;font-family:var(--dui-font,'Inter',system-ui,sans-serif)}",
    ".card{position:relative;border-radius:24px;padding:clamp(20px,3vw,32px);color:#f5f5f7;background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.03)),#121318;border:1px solid rgba(255,255,255,.09);box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 20px 50px -20px rgba(0,0,0,.6);transition:transform .35s cubic-bezier(.2,.9,.2,1),box-shadow .35s ease,border-color .35s;transform:perspective(900px) rotateX(var(--rx,0)) rotateY(var(--ry,0));overflow:hidden}",
    ":host([theme=light]) .card{color:#0b0b0e;background:linear-gradient(180deg,#fff,#f6f6f8);border-color:rgba(0,0,0,.06);box-shadow:inset 0 1px 0 #fff,0 20px 50px -24px rgba(0,0,0,.25)}",
    ":host([theme=glass]) .card{background:rgba(255,255,255,.08);backdrop-filter:blur(22px) saturate(1.5);-webkit-backdrop-filter:blur(22px) saturate(1.5);border-color:rgba(255,255,255,.18)}",
    ".spot{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .3s;background:radial-gradient(420px circle at var(--mx,50%) var(--my,50%),rgba(var(--rgb),.16),transparent 60%)}",
    ".card:hover .spot{opacity:1}",
    ":host([glow]) .card{border-color:rgba(var(--rgb),.35);box-shadow:0 0 0 1px rgba(var(--rgb),.15),0 0 40px -6px rgba(var(--rgb),.35),0 20px 50px -20px rgba(0,0,0,.6)}",
    ".head{display:flex;align-items:center;gap:12px;margin-bottom:12px}",
    ".icon{width:42px;height:42px;border-radius:12px;display:grid;place-items:center;font-size:20px;background:linear-gradient(180deg,rgba(var(--rgb),.28),rgba(var(--rgb),.12));box-shadow:inset 0 1px 0 rgba(255,255,255,.2)}",
    "h3{margin:0;font-size:clamp(18px,2vw,22px);font-weight:700;letter-spacing:-.02em}",
    ".body{font-size:15px;line-height:1.6;opacity:.82}",
    "@media (prefers-reduced-motion: reduce){.card{transition:none;transform:none!important}}"
  ].join("");
  function DepofSection() { return Reflect.construct(HTMLElement, [], DepofSection); }
  DepofSection.prototype = Object.create(HTMLElement.prototype);
  DepofSection.prototype.constructor = DepofSection;
  Object.setPrototypeOf(DepofSection, HTMLElement);
  DepofSection.prototype.connectedCallback = function () {
    if (this._ready) return; this._ready = true;
    var t = tone(this.getAttribute("color")); this.style.setProperty("--rgb", t[2]);
    var root = this.attachShadow({ mode: "open" });
    var title = this.getAttribute("title"), icon = this.getAttribute("icon");
    if (title) this.removeAttribute("title"), this.setAttribute("data-title", title);
    root.innerHTML = "<style>" + SECTION_CSS + "</style><div class=\"card\" part=\"card\"><div class=\"spot\"></div>" +
      (title || icon ? "<div class=\"head\">" + (icon ? "<div class=\"icon\"></div>" : "") + (title ? "<h3></h3>" : "") + "</div>" : "") +
      "<div class=\"body\"><slot></slot></div></div>";
    if (icon) root.querySelector(".icon").textContent = icon;
    if (title) root.querySelector("h3").textContent = title;
    var card = root.querySelector(".card");
    var tilt = !flag(this, "no-tilt");
    card.addEventListener("pointermove", function (e) {
      var r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty("--mx", x * 100 + "%"); card.style.setProperty("--my", y * 100 + "%");
      if (tilt && !reduced) { card.style.setProperty("--ry", ((x - .5) * 5).toFixed(2) + "deg"); card.style.setProperty("--rx", ((.5 - y) * 5).toFixed(2) + "deg"); }
    });
    card.addEventListener("pointerleave", function () { card.style.setProperty("--rx", "0deg"); card.style.setProperty("--ry", "0deg"); });
  };
  define("depof-section", DepofSection);

  /* ------------------------------------------------------------------ */
  /* <depof-block mode="2d|3d|4d">                                      */
  /* ------------------------------------------------------------------ */
  function shade(hex, amt) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return hex;
    var n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    var f = function (c) { return Math.max(0, Math.min(255, Math.round(amt > 0 ? c + (255 - c) * amt : c * (1 + amt)))); };
    return "rgb(" + f(r) + "," + f(g) + "," + f(b) + ")";
  }
  function blockColor(el) { var c = el.getAttribute("color") || "fire"; return COLORS[c] ? COLORS[c][0] : c; }

  function DepofBlock() { return Reflect.construct(HTMLElement, [], DepofBlock); }
  DepofBlock.prototype = Object.create(HTMLElement.prototype);
  DepofBlock.prototype.constructor = DepofBlock;
  Object.setPrototypeOf(DepofBlock, HTMLElement);
  DepofBlock.prototype.connectedCallback = function () {
    if (this._ready) return; this._ready = true;
    var mode = attr(this, "mode", "3d").toLowerCase();
    var size = parseInt(attr(this, "size", "120"), 10) || 120;
    var col = blockColor(this);
    var root = this.attachShadow({ mode: "open" });
    if (mode === "4d") return this._tesseract(root, size, col);
    if (mode === "2d") {
      root.innerHTML = "<style>:host{display:inline-block}.t{width:" + size + "px;height:" + size + "px;border-radius:" + Math.round(size * .18) + "px;background:linear-gradient(160deg," + shade(col, .25) + "," + col + " 55%," + shade(col, -.2) + ");box-shadow:inset 0 2px 0 rgba(255,255,255,.4),inset 0 -" + Math.round(size * .07) + "px 0 " + shade(col, -.32) + ",0 " + Math.round(size * .12) + "px " + Math.round(size * .2) + "px -" + Math.round(size * .06) + "px rgba(0,0,0,.45);transition:transform .25s cubic-bezier(.3,1.6,.5,1);cursor:pointer;display:grid;place-items:center;color:#fff;font:800 " + Math.round(size * .3) + "px var(--dui-font,system-ui);text-shadow:0 2px 0 rgba(0,0,0,.2)}.t:hover{transform:translateY(-6px) rotate(-3deg)}.t:active{transform:translateY(2px) scale(.96)}</style><div class=\"t\" part=\"block\"><slot></slot></div>";
      var self2 = this;
      root.querySelector(".t").addEventListener("click", function () { sound.play(attr(self2, "sound", "pop")); animate(self2, "bounce"); });
      return;
    }
    var h = size / 2;
    var faces = [
      ["front", "translateZ(" + h + "px)", 0],
      ["back", "rotateY(180deg) translateZ(" + h + "px)", -.35],
      ["right", "rotateY(90deg) translateZ(" + h + "px)", -.18],
      ["left", "rotateY(-90deg) translateZ(" + h + "px)", -.28],
      ["top", "rotateX(90deg) translateZ(" + h + "px)", .22],
      ["bottom", "rotateX(-90deg) translateZ(" + h + "px)", -.5]
    ];
    var faceHtml = faces.map(function (f) {
      var c = shade(col, f[2]);
      return "<div class=\"f " + f[0] + "\" style=\"transform:" + f[1] + ";background:linear-gradient(145deg," + shade(col, f[2] + .12) + "," + c + " 60%," + shade(col, f[2] - .12) + ")\"></div>";
    }).join("");
    root.innerHTML = "<style>:host{display:inline-block;touch-action:none}" +
      ".stage{width:" + size * 1.8 + "px;height:" + size * 1.9 + "px;perspective:" + size * 7 + "px;display:grid;place-items:center;position:relative;cursor:grab}" +
      ".stage:active{cursor:grabbing}" +
      ".cube{width:" + size + "px;height:" + size + "px;position:relative;transform-style:preserve-3d;transform:rotateX(var(--x,-24deg)) rotateY(var(--y,34deg))}" +
      ".f{position:absolute;inset:0;border-radius:" + Math.round(size * .08) + "px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12),inset 0 0 " + Math.round(size * .25) + "px rgba(0,0,0,.18);backface-visibility:hidden}" +
      ".f.top::after{content:'';position:absolute;inset:0;border-radius:inherit;background:linear-gradient(135deg,rgba(255,255,255,.4),transparent 55%)}" +
      ".floor{position:absolute;bottom:" + size * .12 + "px;width:" + size * 1.2 + "px;height:" + size * .28 + "px;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.45),transparent);filter:blur(4px)}" +
      "</style><div class=\"stage\" part=\"block\"><div class=\"floor\"></div><div class=\"cube\">" + faceHtml + "</div></div>";
    var cube = root.querySelector(".cube"), stage = root.querySelector(".stage");
    var rx = -24, ry = 34, vx = 0, vy = flag(this, "spin") && !reduced ? 0.6 : 0, drag = false, lx = 0, ly = 0, self = this;
    var spinBase = vy;
    stage.addEventListener("pointerdown", function (e) { drag = true; lx = e.clientX; ly = e.clientY; stage.setPointerCapture(e.pointerId); sound.play(attr(self, "sound", "tap")); });
    stage.addEventListener("pointermove", function (e) { if (!drag) return; vy = (e.clientX - lx) * .5; vx = -(e.clientY - ly) * .5; lx = e.clientX; ly = e.clientY; });
    stage.addEventListener("pointerup", function () { drag = false; });
    var lastT = 0;
    function loop(now) {
      if (!self.isConnected) return;
      var f = lastT ? Math.min(3, (now - lastT) / 16.667) : 1; lastT = now;
      ry += vy * f; rx = Math.max(-80, Math.min(80, rx + vx * f));
      if (!drag) { var k = Math.pow(.93, f); vx *= k; vy = spinBase + (vy - spinBase) * k; }
      cube.style.setProperty("--x", rx + "deg"); cube.style.setProperty("--y", ry + "deg");
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  };
  DepofBlock.prototype._tesseract = function (root, size, col) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), W = Math.round(size * 1.8);
    root.innerHTML = "<style>:host{display:inline-block}canvas{width:" + W + "px;height:" + W + "px;display:block}</style><canvas part=\"block\"></canvas>";
    var cv = root.querySelector("canvas"), g = cv.getContext("2d"), self = this;
    cv.width = cv.height = W * dpr; g.scale(dpr, dpr);
    var V = []; for (var i = 0; i < 16; i++) V.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
    var E = []; for (var a = 0; a < 16; a++) for (var b = a + 1; b < 16; b++) { var d = a ^ b; if ((d & (d - 1)) === 0) E.push([a, b]); }
    var t = 0, rgb = /^#?([0-9a-f]{6})$/i.exec(col) ? (function (n) { return [n >> 16, (n >> 8) & 255, n & 255]; })(parseInt(col.replace("#", ""), 16)) : [255, 106, 61];
    function rot(p, i, j, ang) { var c = Math.cos(ang), s = Math.sin(ang), x = p[i], y = p[j]; p[i] = x * c - y * s; p[j] = x * s + y * c; }
    var lastT = 0;
    function frame(now) {
      if (!self.isConnected) return;
      var f = lastT ? Math.min(3, (now - lastT) / 16.667) : 1; lastT = now;
      if (!reduced) t += 0.012 * f;
      g.clearRect(0, 0, W, W);
      var P = V.map(function (v) {
        var p = v.slice(); rot(p, 0, 3, t); rot(p, 1, 2, t * .7); rot(p, 0, 1, t * .4);
        var w = 1 / (2.6 - p[3]); var x = p[0] * w, y = p[1] * w, z = p[2] * w;
        var k = 1 / (2.4 - z); return [W / 2 + x * k * size * 1.25, W / 2 + y * k * size * 1.25, p[3]];
      });
      g.lineCap = "round";
      E.forEach(function (e) {
        var A = P[e[0]], B = P[e[1]], depth = (A[2] + B[2] + 2) / 4;
        g.strokeStyle = "rgba(" + rgb.join(",") + "," + (0.35 + depth * .65) + ")";
        g.lineWidth = 1.2 + depth * 2.2; g.shadowColor = "rgba(" + rgb.join(",") + ",.8)"; g.shadowBlur = 10 * depth;
        g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
      });
      g.shadowBlur = 0;
      P.forEach(function (p) { var d = (p[2] + 1) / 2; g.fillStyle = "rgba(255,255,255," + (0.5 + d * .5) + ")"; g.beginPath(); g.arc(p[0], p[1], 1.8 + d * 2.6, 0, 7); g.fill(); });
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };
  define("depof-block", DepofBlock);

  /* ------------------------------------------------------------------ */
  /* <depof-character animation="idle|dance|wave|jump|run|celebrate">   */
  /* ------------------------------------------------------------------ */
  var CHAR_CSS = [
    ":host{display:inline-block}svg{display:block;overflow:visible}",
    "g,ellipse,path,circle{transform-box:view-box}",
    ".body{transform-origin:100px 300px}.head{transform-origin:100px 108px}",
    ".armL{transform-origin:66px 122px}.armR{transform-origin:134px 122px}",
    ".foreL{transform-origin:58px 166px}.foreR{transform-origin:142px 166px}",
    ".legL{transform-origin:86px 196px}.legR{transform-origin:114px 196px}",
    ".shinL{transform-origin:84px 246px}.shinR{transform-origin:116px 246px}",
    ".shadow{transform-origin:100px 304px}",
    ".lid{transform-origin:100px 76px;animation:blink 4.2s infinite}",
    "@keyframes blink{0%,94%,100%{transform:scaleY(0)}96%{transform:scaleY(1)}}",
    /* idle */
    ".idle .body{animation:breathe 3s ease-in-out infinite}.idle .armL{animation:swayL 3s ease-in-out infinite}.idle .armR{animation:swayR 3s ease-in-out infinite}.idle .head{animation:look 6s ease-in-out infinite}",
    "@keyframes breathe{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.012) translateY(-1px)}}",
    "@keyframes swayL{0%,100%{transform:rotate(6deg)}50%{transform:rotate(9deg)}}@keyframes swayR{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(-9deg)}}",
    "@keyframes look{0%,40%,100%{transform:rotate(0)}50%,70%{transform:rotate(-5deg)}80%,90%{transform:rotate(4deg)}}",
    /* wave */
    ".wave .armR{animation:waveUp 1.4s ease-in-out infinite}.wave .foreR{animation:waveHand .35s ease-in-out infinite alternate}.wave .armL{transform:rotate(8deg)}.wave .head{animation:tilt 1.4s ease-in-out infinite}",
    "@keyframes waveUp{0%,100%{transform:rotate(-150deg)}50%{transform:rotate(-140deg)}}@keyframes waveHand{from{transform:rotate(-25deg)}to{transform:rotate(25deg)}}@keyframes tilt{0%,100%{transform:rotate(4deg)}50%{transform:rotate(-2deg)}}",
    /* dance */
    ".dance .body{animation:dBody .8s ease-in-out infinite}.dance .head{animation:dHead .4s ease-in-out infinite alternate}",
    ".dance .armL{animation:dArmL .8s ease-in-out infinite}.dance .armR{animation:dArmR .8s ease-in-out infinite}",
    ".dance .foreL{animation:dFore .4s ease-in-out infinite alternate}.dance .foreR{animation:dFore .4s ease-in-out infinite alternate-reverse}",
    ".dance .legL{animation:dLegL .8s ease-in-out infinite}.dance .legR{animation:dLegR .8s ease-in-out infinite}",
    ".dance .shinL{animation:dShin .8s ease-in-out infinite}.dance .shinR{animation:dShin .8s ease-in-out infinite .4s}",
    ".dance .shadow{animation:dShadow .4s ease-in-out infinite alternate}",
    "@keyframes dBody{0%,100%{transform:translateY(0) rotate(-4deg)}25%{transform:translateY(-10px) rotate(0)}50%{transform:translateY(0) rotate(4deg)}75%{transform:translateY(-10px) rotate(0)}}",
    "@keyframes dHead{from{transform:rotate(-8deg)}to{transform:rotate(8deg)}}",
    "@keyframes dArmL{0%,100%{transform:rotate(40deg)}50%{transform:rotate(150deg)}}@keyframes dArmR{0%,100%{transform:rotate(-150deg)}50%{transform:rotate(-40deg)}}",
    "@keyframes dFore{from{transform:rotate(-30deg)}to{transform:rotate(30deg)}}",
    "@keyframes dLegL{0%,100%{transform:rotate(0)}25%{transform:rotate(18deg)}50%{transform:rotate(0)}}@keyframes dLegR{0%,50%,100%{transform:rotate(0)}75%{transform:rotate(-18deg)}}",
    "@keyframes dShin{0%,50%,100%{transform:rotate(0)}25%{transform:rotate(-22deg)}}",
    "@keyframes dShadow{from{transform:scaleX(1)}to{transform:scaleX(.82);opacity:.7}}",
    /* jump */
    ".jump .body{animation:jBody 1s cubic-bezier(.3,.7,.4,1) infinite}.jump .armL{animation:jArmL 1s ease infinite}.jump .armR{animation:jArmR 1s ease infinite}.jump .legL,.jump .legR{animation:jLeg 1s ease infinite}.jump .shinL,.jump .shinR{animation:jShin 1s ease infinite}.jump .shadow{animation:jShadow 1s ease infinite}",
    "@keyframes jBody{0%,100%{transform:translateY(0) scaleY(1)}15%{transform:translateY(6px) scaleY(.94)}45%{transform:translateY(-70px) scaleY(1.03)}75%{transform:translateY(0) scaleY(.96)}}",
    "@keyframes jArmL{0%,100%{transform:rotate(10deg)}15%{transform:rotate(-20deg)}45%{transform:rotate(160deg)}}@keyframes jArmR{0%,100%{transform:rotate(-10deg)}15%{transform:rotate(20deg)}45%{transform:rotate(-160deg)}}",
    "@keyframes jLeg{0%,100%{transform:rotate(0)}15%{transform:rotate(-14deg)}45%{transform:rotate(10deg)}}@keyframes jShin{0%,100%{transform:rotate(0)}15%{transform:rotate(26deg)}45%{transform:rotate(-30deg)}}",
    "@keyframes jShadow{0%,100%{transform:scale(1)}45%{transform:scale(.55);opacity:.4}}",
    /* run */
    ".run .body{animation:rBody .5s ease-in-out infinite}.run .armL{animation:rArm .5s ease-in-out infinite alternate}.run .armR{animation:rArm .5s ease-in-out infinite alternate-reverse}",
    ".run .foreL,.run .foreR{transform:rotate(-70deg)}.run .legL{animation:rLeg .5s ease-in-out infinite alternate}.run .legR{animation:rLeg .5s ease-in-out infinite alternate-reverse}",
    ".run .shinL{animation:rShin .5s ease-in-out infinite alternate}.run .shinR{animation:rShin .5s ease-in-out infinite alternate-reverse}",
    "@keyframes rBody{0%,100%{transform:translateY(0) rotate(6deg)}50%{transform:translateY(-8px) rotate(6deg)}}",
    "@keyframes rArm{from{transform:rotate(-50deg)}to{transform:rotate(50deg)}}@keyframes rLeg{from{transform:rotate(-38deg)}to{transform:rotate(38deg)}}@keyframes rShin{from{transform:rotate(10deg)}to{transform:rotate(60deg)}}",
    /* celebrate */
    ".celebrate .body{animation:cBody .6s ease-in-out infinite}.celebrate .armL{animation:cArmL .3s ease-in-out infinite alternate}.celebrate .armR{animation:cArmR .3s ease-in-out infinite alternate}",
    "@keyframes cBody{0%,100%{transform:translateY(0)}50%{transform:translateY(-16px)}}@keyframes cArmL{from{transform:rotate(140deg)}to{transform:rotate(165deg)}}@keyframes cArmR{from{transform:rotate(-140deg)}to{transform:rotate(-165deg)}}",
    "@media (prefers-reduced-motion: reduce){*{animation:none!important}}"
  ].join("");
  var SKINS = { light: ["#f7d2b6", "#e2a98a"], tan: ["#e0aa82", "#c2845e"], brown: ["#a8704c", "#86522f"], dark: ["#6e4329", "#4f2c17"] };
  var HAIRS = { black: "#1d1a1a", brown: "#5a3622", blonde: "#e2b75a", red: "#b2401f", white: "#e9e6e0", blue: "#3d6bff", pink: "#ff6fa8" };
  function DepofCharacter() { return Reflect.construct(HTMLElement, [], DepofCharacter); }
  DepofCharacter.prototype = Object.create(HTMLElement.prototype);
  DepofCharacter.prototype.constructor = DepofCharacter;
  Object.setPrototypeOf(DepofCharacter, HTMLElement);
  DepofCharacter.observedAttributes = ["animation"];
  DepofCharacter.prototype.connectedCallback = function () {
    if (this._ready) return; this._ready = true;
    var size = parseInt(attr(this, "size", "260"), 10) || 260;
    var shirt = blockColor(this);
    var skin = SKINS[attr(this, "skin", "tan")] || SKINS.tan;
    var hair = HAIRS[attr(this, "hair", "black")] || attr(this, "hair", "#1d1a1a");
    var pants = attr(this, "pants", "#2b3550");
    var root = this.attachShadow({ mode: "open" });
    var limb = function (x1, y1, x2, y2, w, c) { return "<path d=\"M" + x1 + " " + y1 + " L" + x2 + " " + y2 + "\" stroke=\"" + c + "\" stroke-width=\"" + w + "\" stroke-linecap=\"round\"/>"; };
    root.innerHTML = "<style>" + CHAR_CSS + "</style>" +
      "<svg part=\"character\" viewBox=\"0 0 200 320\" width=\"" + size * 0.625 + "\" height=\"" + size + "\" role=\"img\" aria-label=\"Personaje Depof\">" +
      "<defs>" +
      "<radialGradient id=\"sk\" cx=\".38\" cy=\".32\" r=\".75\"><stop offset=\"0\" stop-color=\"" + shade(skin[0], .12) + "\"/><stop offset=\".7\" stop-color=\"" + skin[0] + "\"/><stop offset=\"1\" stop-color=\"" + skin[1] + "\"/></radialGradient>" +
      "<linearGradient id=\"sh\" x1=\"0\" x2=\"1\"><stop offset=\"0\" stop-color=\"" + shade(shirt, .18) + "\"/><stop offset=\".55\" stop-color=\"" + shirt + "\"/><stop offset=\"1\" stop-color=\"" + shade(shirt, -.3) + "\"/></linearGradient>" +
      "<linearGradient id=\"pa\" x1=\"0\" x2=\"1\"><stop offset=\"0\" stop-color=\"" + shade(pants, .15) + "\"/><stop offset=\"1\" stop-color=\"" + shade(pants, -.25) + "\"/></linearGradient>" +
      "<linearGradient id=\"ha\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"" + shade(hair, .25) + "\"/><stop offset=\"1\" stop-color=\"" + shade(hair, -.2) + "\"/></linearGradient>" +
      "</defs>" +
      "<ellipse class=\"shadow\" cx=\"100\" cy=\"304\" rx=\"52\" ry=\"9\" fill=\"rgba(0,0,0,.28)\"/>" +
      "<g class=\"rig " + attr(this, "animation", "idle") + "\"><g class=\"body\">" +
      /* piernas */
      "<g class=\"legL\">" + limb(86, 198, 84, 246, 24, pants) + "<g class=\"shinL\">" + limb(84, 246, 84, 288, 21, pants) + "<path d=\"M70 284 h26 a8 8 0 0 1 8 8 v4 h-40 v-4 a8 8 0 0 1 6 -8z\" fill=\"#f4f4f6\"/><path d=\"M64 296 h40 v4 h-40z\" fill=\"#cfd2d9\"/></g></g>" +
      "<g class=\"legR\">" + limb(114, 198, 116, 246, 24, pants) + "<g class=\"shinR\">" + limb(116, 246, 116, 288, 21, pants) + "<path d=\"M104 284 h26 a8 8 0 0 1 6 8 v4 h-40 v-4 a8 8 0 0 1 8 -8z\" fill=\"#f4f4f6\"/><path d=\"M96 296 h40 v4 h-40z\" fill=\"#cfd2d9\"/></g></g>" +
      /* brazo trasero */
      "<g class=\"armL\">" + limb(66, 124, 58, 166, 19, shirt) + "<g class=\"foreL\">" + limb(58, 166, 56, 200, 15, skin[0]) + "<circle cx=\"56\" cy=\"204\" r=\"9\" fill=\"url(#sk)\"/></g></g>" +
      /* torso */
      "<path d=\"M70 112 Q100 104 130 112 Q140 116 140 130 L136 200 Q100 210 64 200 L60 130 Q60 116 70 112z\" fill=\"url(#sh)\"/>" +
      "<path d=\"M64 196 Q100 206 136 196 L137 206 Q100 216 63 206z\" fill=\"" + shade(pants, -.3) + "\"/>" +
      "<path d=\"M86 110 Q100 124 114 110\" fill=\"none\" stroke=\"" + shade(shirt, -.35) + "\" stroke-width=\"3\" stroke-linecap=\"round\"/>" +
      "<path d=\"M78 134 Q100 128 122 134\" fill=\"none\" stroke=\"rgba(255,255,255,.18)\" stroke-width=\"2\"/>" +
      "<text x=\"100\" y=\"168\" text-anchor=\"middle\" font-family=\"system-ui\" font-weight=\"900\" font-size=\"22\" fill=\"rgba(255,255,255,.9)\">D</text>" +
      /* brazo delantero */
      "<g class=\"armR\">" + limb(134, 124, 142, 166, 19, shirt) + "<g class=\"foreR\">" + limb(142, 166, 144, 200, 15, skin[0]) + "<circle cx=\"144\" cy=\"204\" r=\"9\" fill=\"url(#sk)\"/></g></g>" +
      /* cabeza */
      "<g class=\"head\">" +
      "<rect x=\"92\" y=\"96\" width=\"16\" height=\"16\" rx=\"6\" fill=\"" + skin[1] + "\"/>" +
      "<ellipse cx=\"65\" cy=\"76\" rx=\"7\" ry=\"10\" fill=\"" + skin[1] + "\"/><ellipse cx=\"135\" cy=\"76\" rx=\"7\" ry=\"10\" fill=\"" + skin[1] + "\"/>" +
      "<ellipse cx=\"100\" cy=\"70\" rx=\"35\" ry=\"38\" fill=\"url(#sk)\"/>" +
      "<path d=\"M64 66 Q62 30 100 28 Q140 28 137 66 Q130 46 112 44 Q96 54 72 50 Q66 56 64 66z\" fill=\"url(#ha)\"/>" +
      "<ellipse cx=\"86\" cy=\"76\" rx=\"5.2\" ry=\"6.4\" fill=\"#1b1b1f\"/><ellipse cx=\"114\" cy=\"76\" rx=\"5.2\" ry=\"6.4\" fill=\"#1b1b1f\"/>" +
      "<circle cx=\"88\" cy=\"74\" r=\"1.8\" fill=\"#fff\"/><circle cx=\"116\" cy=\"74\" r=\"1.8\" fill=\"#fff\"/>" +
      "<g class=\"lid\"><rect x=\"79\" y=\"68\" width=\"14\" height=\"15\" rx=\"6\" fill=\"" + skin[0] + "\"/><rect x=\"107\" y=\"68\" width=\"14\" height=\"15\" rx=\"6\" fill=\"" + skin[0] + "\"/></g>" +
      "<path d=\"M80 64 q6 -4 12 -1 M108 63 q6 -3 12 1\" stroke=\"" + shade(hair, -.1) + "\" stroke-width=\"2.6\" stroke-linecap=\"round\" fill=\"none\"/>" +
      "<ellipse cx=\"78\" cy=\"88\" rx=\"6\" ry=\"3.4\" fill=\"rgba(255,90,90,.22)\"/><ellipse cx=\"122\" cy=\"88\" rx=\"6\" ry=\"3.4\" fill=\"rgba(255,90,90,.22)\"/>" +
      "<path d=\"M98 80 q2 6 -1 8\" stroke=\"" + skin[1] + "\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/>" +
      "<path d=\"M88 92 Q100 102 112 92\" stroke=\"#6b2b22\" stroke-width=\"3\" fill=\"none\" stroke-linecap=\"round\"/>" +
      "</g></g></g></svg>";
    this._rig = root.querySelector(".rig");
    var self = this;
    this._rig.addEventListener("click", function () { if (flag(self, "interactive")) { self.play("jump"); sound.play("jump"); setTimeout(function () { self.play(attr(self, "animation", "idle")); }, 1000); } });
  };
  DepofCharacter.prototype.attributeChangedCallback = function (n, o, v) { if (this._rig) this.play(v); };
  DepofCharacter.prototype.play = function (name) {
    if (!this._rig) return;
    this._rig.setAttribute("class", "rig " + (name || "idle"));
  };
  DepofCharacter.animations = ["idle", "wave", "dance", "jump", "run", "celebrate"];
  define("depof-character", DepofCharacter);

  /* ================================================================== */
  /* INTERFACES DE IA                                                    */
  /* ================================================================== */
  function hexRgb(h) { var m = /^#?([0-9a-f]{6})$/i.exec(h || ""); if (!m) return "120,100,255"; var n = parseInt(m[1], 16); return (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255); }
  function escHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* ================================================================== */
  /* ICONOS PROFESIONALES  <depof-icon name variant color size animate> */
  /* ================================================================== */
  var SPARK = "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z";
  var CHAT = "M21 12a8.5 8.5 0 0 1-12.3 7.6L3.5 21l1.4-4.6A8.5 8.5 0 1 1 21 12z";
  var ICONS = {
    /* IA */
    "sparkles": [SPARK, "M19 2.5v4M17 4.5h4", "M5 16.5v4M3 18.5h4"],
    "ai": ["r:3,3,18,18,5", "M7.5 16l2.5-8 2.5 8M8.4 13.5h3.2", "M16 8v8"],
    "brain": ["M9.5 2.5A2.5 2.5 0 0 0 7 5v.3A3 3 0 0 0 4.5 9a3 3 0 0 0 .6 4.8A3 3 0 0 0 7 18.5a3 3 0 0 0 5 1.6V5a2.5 2.5 0 0 0-2.5-2.5z", "M14.5 2.5A2.5 2.5 0 0 1 17 5v.3A3 3 0 0 1 19.5 9a3 3 0 0 1-.6 4.8 3 3 0 0 1-1.9 4.7 3 3 0 0 1-5 1.6", "M7 9.5h2M17 9.5h-2M8 14h2M16 14h-2"],
    "chip": ["r:5,5,14,14,2.5", "r:9,9,6,6,1", "M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"],
    "robot": ["r:4,8,16,12,4", "M12 4.5V8", "f:12,3.2,1.5", "f:9,13.5,1.4", "f:15,13.5,1.4", "M9.5 17h5", "M2 12.5v3M22 12.5v3"],
    "wand": ["M4 20L15 9", "M13.5 7.5l3 3", "M18 2.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z", "M9 3.5v2M8 4.5h2", "M20 13.5v2M19 14.5h2"],
    "bolt": ["M13 2L4.5 13.5H11L10 22l8.5-11.5H12z"],
    "ai-chat": [CHAT, "M12 8l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z"],
    "chat": [CHAT, "M8 10.5h8M8 14h5"],
    "mic": ["r:9,2.5,6,12,3", "M5 11a7 7 0 0 0 14 0", "M12 18v3.5M8.5 21.5h7"],
    "voice": ["M3 10.5v3M7 7v10M11 3.5v17M15 8v8M19 6v12M23 10.5v3"],
    "eye": ["M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z", "c:12,12,3"],
    "atom": ["f:12,12,1.6", "e:12,12,10,4,0", "e:12,12,10,4,60", "e:12,12,10,4,120"],
    "network": ["c:12,4.5,2", "c:4.5,19,2", "c:19.5,19,2", "c:12,13,2.2", "M12 6.5v4.3M10.2 14.3L6.2 17.7M13.8 14.3l4 3.4M6.5 19h11"],
    "agent": ["c:10,8,4", "M3 21a7 7 0 0 1 14 0", "M19 2.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"],
    "prompt": ["r:2.5,4,19,16,3.5", "M7 9.5l3 2.5-3 2.5M12.5 15h4.5"],
    "code": ["M8.5 6l-6 6 6 6M15.5 6l6 6-6 6", "M13.5 4l-3 16"],
    "image-ai": ["r:3,3,18,18,4", "c:9,9,2", "M21 15.5l-5-5L4.5 21", "M18 3v0"],
    "ai-search": ["c:10.5,10.5,7", "M21 21l-5.5-5.5", "M10.5 7l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z"],
    "translate": ["M3 5h9M7.5 3v2M5 5c.5 3.5 3 6.5 7 8M11 5c-.5 3.5-3 6.5-7 8.5", "M13 21l4-9 4 9M14.4 18h5.2"],
    "layers": ["M12 2.5l9.5 5-9.5 5-9.5-5z", "M2.5 12l9.5 5 9.5-5", "M2.5 16.5l9.5 5 9.5-5"],
    "cube": ["M12 2.5l8.5 4.8v9.4L12 21.5l-8.5-4.8V7.3z", "M3.5 7.3l8.5 4.9 8.5-4.9M12 12.2v9.3"],
    "target": ["c:12,12,9.5", "c:12,12,6", "f:12,12,2.4"],
    /* general */
    "home": ["M3 11l9-8 9 8", "M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"],
    "search": ["c:11,11,7", "M20.5 20.5l-4.5-4.5"],
    "user": ["c:12,8,4", "M4 21a8 8 0 0 1 16 0"],
    "users": ["c:9,8,4", "M2 21a7 7 0 0 1 14 0", "M16 4.2a4 4 0 0 1 0 7.6", "M18 14.4a6.5 6.5 0 0 1 4 6.6"],
    "heart": ["M12 20.5s-8.5-5.3-8.5-11.2A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 8.5 2.9c0 5.9-8.5 11.2-8.5 11.2z"],
    "star": ["M12 2.8l2.85 5.9 6.5.9-4.7 4.55 1.15 6.45L12 17.5l-5.8 3.1 1.15-6.45L2.65 9.6l6.5-.9z"],
    "bell": ["M6 8.5a6 6 0 0 1 12 0c0 6.5 2.8 8.5 2.8 8.5H3.2S6 15 6 8.5z", "M10 20.5a2.2 2.2 0 0 0 4 0"],
    "settings": ["M4 6h9M18 6h2M4 12h3M12 12h8M4 18h11M19.5 18h.5", "c:15.5,6,2.2", "c:9.5,12,2.2", "c:17.3,18,2.2"],
    "mail": ["r:2.5,5,19,14,3", "M3.5 7.5l8.5 6 8.5-6"],
    "camera": ["M4 7.5h3l2-3h6l2 3h3a1.5 1.5 0 0 1 1.5 1.5v9.5A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5V9A1.5 1.5 0 0 1 4 7.5z", "c:12,13.5,3.6"],
    "image": ["r:3,3,18,18,4", "c:9,9,2", "M21 15.5l-5-5L4.5 21"],
    "music": ["M9 18V5.5l12-2.5v13", "c:6,18,3", "c:18,16,3"],
    "play": ["M7.5 4.8v14.4a1 1 0 0 0 1.5.9l11.5-7.2a1 1 0 0 0 0-1.8L9 3.9a1 1 0 0 0-1.5.9z"],
    "pause": ["r:6,4.5,4,15,1.5", "r:14,4.5,4,15,1.5"],
    "cart": ["M2.5 3h2.2l2.5 12.3a2 2 0 0 0 2 1.6h8.3a2 2 0 0 0 1.9-1.5L21.2 7.5H5.6", "f:9.5,20.8,1.4", "f:17.5,20.8,1.4"],
    "bag": ["M5 7.5h14l-1.2 12.1a1.5 1.5 0 0 1-1.5 1.4H7.7a1.5 1.5 0 0 1-1.5-1.4z", "M8.5 10V6.5a3.5 3.5 0 0 1 7 0V10"],
    "card": ["r:2,5,20,14,3", "M2 10h20M6 15h4"],
    "lock": ["r:4,10.5,16,10.5,3", "M8 10.5V7a4 4 0 0 1 8 0v3.5", "f:12,15.5,1.4"],
    "shield": ["M12 21.5s8-3.8 8-10V5.2L12 2.5 4 5.2v6.3c0 6.2 8 10 8 10z", "M8.8 12l2.2 2.2 4.3-4.4"],
    "cloud": ["M17.5 19.5a4.5 4.5 0 0 0 .6-9 6.2 6.2 0 0 0-12 1.6A3.8 3.8 0 0 0 6.5 19.5z"],
    "upload": ["M12 15V3.5M7 8.5l5-5 5 5", "M4 15v3.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V15"],
    "download": ["M12 3.5V15M7 10l5 5 5-5", "M4 15v3.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V15"],
    "trash": ["M3.5 6.5h17M9 6.5V4.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2", "M6 6.5l.9 13.1A1.5 1.5 0 0 0 8.4 21h7.2a1.5 1.5 0 0 0 1.5-1.4L18 6.5", "M10 11v5.5M14 11v5.5"],
    "edit": ["M4 20h4.2L19.5 8.7a2.1 2.1 0 0 0 0-3l-1.2-1.2a2.1 2.1 0 0 0-3 0L4 15.8z", "M13.8 6l4.2 4.2"],
    "check": ["M4.5 12.5l5 5L19.5 7"],
    "x": ["M6.5 6.5l11 11M17.5 6.5l-11 11"],
    "plus": ["M12 5v14M5 12h14"],
    "arrow-right": ["M4.5 12h15M13.5 6l6 6-6 6"],
    "send": ["M21.5 2.5L10.5 13.5", "M21.5 2.5l-6.8 19-4.2-8-8-4.2z"],
    "globe": ["c:12,12,9.5", "M2.5 12h19", "M12 2.5c3.2 3 3.2 16 0 19-3.2-3-3.2-16 0-19z"],
    "pin": ["M12 21.5s7-6.3 7-11.5a7 7 0 0 0-14 0c0 5.2 7 11.5 7 11.5z", "c:12,10,2.6"],
    "calendar": ["r:3,4.5,18,16.5,3.5", "M3 10h18M8 2.5v4M16 2.5v4", "f:8,14.5,1.1", "f:12,14.5,1.1", "f:16,14.5,1.1"],
    "clock": ["c:12,12,9.5", "M12 7v5l3.2 2"],
    "phone": ["M5 3h3.5l2 5-2.5 1.6a11 11 0 0 0 6.4 6.4L16 13.5l5 2V19a2 2 0 0 1-2.1 2A17 17 0 0 1 3 5.1 2 2 0 0 1 5 3z"],
    "video": ["r:2,6,14,12,3.5", "M16 10.2l5.2-3v9.6l-5.2-3"],
    "folder": ["M3 7a2 2 0 0 1 2-2h4.2l2 2.2H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"],
    "file": ["M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z", "M14 2.5V8h5.5", "M8.5 13h7M8.5 17h4.5"],
    "chart": ["M3 3v18h18", "M7 15l4-4.5 3 3L20 7", "M16 7h4v4"],
    "bars": ["r:4.5,11,3.5,9,1.2", "r:10.25,4,3.5,16,1.2", "r:16,8,3.5,12,1.2"],
    "rocket": ["M5.2 15.3c-1.6 1.4-2.2 5.5-2.2 5.5s4.1-.6 5.5-2.2", "M9 15l-3-3c1.2-4.6 4.6-8.4 10.8-9.3.8-.1 2.5-.2 2.5-.2s-.1 1.7-.2 2.5C18.3 11.2 14.6 14.6 9 15z", "c:15,9,1.7", "M6 12l-2.5-.5L6 8.5h3.5M12 18l.5 2.5 3-2.5v-3.5"],
    "fire": ["M12 21.5c3.9 0 7-2.8 7-6.8 0-4.2-3.1-6.6-4.2-10.2-2 1.9-3 3.9-3 6-1.4-.9-2.4-2.4-2.6-4C6.6 9 5 11.9 5 14.7c0 4 3.1 6.8 7 6.8z", "M12 21.5c-1.7 0-3-1.2-3-2.9 0-1.6 1.5-2.7 3-4.9 1.5 2.2 3 3.3 3 4.9 0 1.7-1.3 2.9-3 2.9z"],
    "sun": ["c:12,12,4.2", "M12 2v2.3M12 19.7V22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2 12h2.3M19.7 12H22M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"],
    "moon": ["M20.5 14.3A8.7 8.7 0 1 1 9.7 3.5a7 7 0 0 0 10.8 10.8z"],
    "gift": ["r:3,8,18,4.5,1.2", "M4.5 12.5V20a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-7.5M12 8v13", "M12 8S10.6 3 8 3a2.5 2.5 0 0 0 0 5M12 8s1.4-5 4-5a2.5 2.5 0 0 1 0 5"],
    "crown": ["M3 8l4.6 4.2L12 5l4.4 7.2L21 8l-1.8 10.5H4.8z", "M5 21.5h14"],
    "trophy": ["M7 3.5h10V9a5 5 0 0 1-10 0z", "M7 5.5H4.2A3 3 0 0 0 7 10M17 5.5h2.8A3 3 0 0 1 17 10", "M12 14v3.5M8 21h8M9 17.5h6v3.5H9z"],
    "game": ["M6.5 7.5h11a4.5 4.5 0 0 1 4.5 4.5v1.2a3.8 3.8 0 0 1-6.9 2.2l-.8-1.1h-4.6l-.8 1.1A3.8 3.8 0 0 1 2 13.2V12a4.5 4.5 0 0 1 4.5-4.5z", "M7.5 10.2v3.6M5.7 12h3.6", "f:15.5,11,1", "f:17.8,13.2,1"],
    "palette": ["M12 21.5a9.5 9.5 0 1 1 9.5-9.5c0 2.4-1.9 3.9-4.3 3.9H15a2 2 0 0 0-1.5 3.3 1.5 1.5 0 0 1-1.5 2.3z", "f:7.5,11,1.3", "f:10,7,1.3", "f:15,7,1.3", "f:17.5,11,1.3"],
    "bookmark": ["M6 4a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 4v17l-6-4-6 4z"],
    "link": ["M10 14a4.8 4.8 0 0 0 6.8 0l3-3a4.8 4.8 0 0 0-6.8-6.8l-1.1 1.1", "M14 10a4.8 4.8 0 0 0-6.8 0l-3 3a4.8 4.8 0 0 0 6.8 6.8l1.1-1.1"],
    "share": ["c:18,5,2.8", "c:6,12,2.8", "c:18,19,2.8", "M8.5 13.4l7 4.2M15.5 6.4l-7 4.2"],
    "wifi": ["M2 8.6a15 15 0 0 1 20 0M5.2 12.1a10.4 10.4 0 0 1 13.6 0M8.6 15.6a5.5 5.5 0 0 1 6.8 0", "f:12,19.2,1.3"],
    "leaf": ["M11 20A7 7 0 0 1 4 13c0-6 5-9 16-9 0 11-3 16-9 16z", "M4 20.5c2.8-4.8 6.8-8 11-10"],
    "drop": ["M12 2.5S5 10 5 14.5a7 7 0 0 0 14 0C19 10 12 2.5 12 2.5z", "M9 15a3 3 0 0 0 3 3"],
    "coffee": ["M4 8.5h13v5.5a5.5 5.5 0 0 1-5.5 5.5h-2A5.5 5.5 0 0 1 4 14z", "M17 10.5h1.5a2.5 2.5 0 0 1 0 5H17", "M8 2.5v3M12 2.5v3", "M3 22h15"],
    "refresh": ["M20.5 12a8.5 8.5 0 0 1-14.8 5.7L3.5 15.5", "M3.5 12a8.5 8.5 0 0 1 14.8-5.7l2.2 2.2", "M20.5 3.5v5h-5M3.5 20.5v-5h5"],
    "menu": ["M4 6.5h16M4 12h16M4 17.5h16"],
    "copy": ["r:8,8,13,13,3", "M16 8V5.5A2.5 2.5 0 0 0 13.5 3h-8A2.5 2.5 0 0 0 3 5.5v8A2.5 2.5 0 0 0 5.5 16H8"],
    "info": ["c:12,12,9.5", "M12 11v5.5", "f:12,7.6,1.3"],
    "alert": ["M10.3 3.8L2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0z", "M12 9v4.5", "f:12,17,1.2"]
  };
  var ICON_TONES = { ai: ["#a78bfa", "#3d6bff", "120,100,255"] };
  function iconTone(c) {
    if (!c || c === "ai") return ICON_TONES.ai;
    if (COLORS[c]) return COLORS[c];
    return [c, shade(c, -.3), hexRgb(c)];
  }
  function glyph(name, extra) {
    var parts = ICONS[name] || ICONS.sparkles;
    return parts.map(function (p) {
      var k = p.slice(0, 2), v = p.slice(2).split(",").map(Number);
      if (k === "c:") return "<circle cx=\"" + v[0] + "\" cy=\"" + v[1] + "\" r=\"" + v[2] + "\"" + (extra || "") + "/>";
      if (k === "f:") return "<circle cx=\"" + v[0] + "\" cy=\"" + v[1] + "\" r=\"" + v[2] + "\" fill=\"currentColor\" stroke=\"none\"/>";
      if (k === "r:") return "<rect x=\"" + v[0] + "\" y=\"" + v[1] + "\" width=\"" + v[2] + "\" height=\"" + v[3] + "\" rx=\"" + (v[4] || 0) + "\"" + (extra || "") + "/>";
      if (k === "e:") return "<ellipse cx=\"" + v[0] + "\" cy=\"" + v[1] + "\" rx=\"" + v[2] + "\" ry=\"" + v[3] + "\" transform=\"rotate(" + v[4] + " " + v[0] + " " + v[1] + ")\"/>";
      return "<path d=\"" + p + "\"" + (extra || "") + "/>";
    }).join("");
  }
  var uid = 0;
  /** Devuelve el SVG de un icono como texto. variant: line | duo | gradient */
  function iconSVG(name, opts) {
    opts = opts || {};
    var sw = opts.stroke || 1.8, t = iconTone(opts.color), id = "dg" + (++uid);
    var variant = opts.variant || "line";
    var stroke = variant === "gradient" ? "url(#" + id + ")" : "currentColor";
    var defs = variant === "gradient" ? "<defs><linearGradient id=\"" + id + "\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"" + shade(t[0], .2) + "\"/><stop offset=\"1\" stop-color=\"" + t[1] + "\"/></linearGradient></defs>" : "";
    var duo = variant === "duo" ? "<g fill=\"" + t[0] + "\" fill-opacity=\".22\" stroke=\"none\">" + glyph(name) + "</g>" : "";
    return "<svg viewBox=\"0 0 24 24\" width=\"" + (opts.size || 24) + "\" height=\"" + (opts.size || 24) + "\" fill=\"none\" stroke=\"" + stroke + "\" stroke-width=\"" + sw + "\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"" + (variant === "duo" ? " style=\"color:" + t[1] + "\"" : variant === "gradient" ? " style=\"color:" + t[1] + "\"" : "") + ">" + defs + duo + glyph(name) + "</svg>";
  }
  var ICON_CSS = [
    ":host{display:inline-grid;place-items:center;vertical-align:middle;--s:48px;line-height:0}",
    ".i{width:var(--s);height:var(--s);display:grid;place-items:center;position:relative;transition:transform .35s cubic-bezier(.3,1.6,.5,1)}",
    ".i svg{width:100%;height:100%;overflow:visible}",
    /* glass: azulejo brillante tipo app */
    ".glass,.glow,.soft{border-radius:calc(var(--s)*.28)}",
    ".glass{background:linear-gradient(150deg,var(--a) 0%,var(--b) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -2px 6px rgba(0,0,0,.18),0 1px 2px rgba(0,0,0,.2),0 calc(var(--s)*.18) calc(var(--s)*.4) calc(var(--s)*-.12) rgba(var(--rgb),.7);color:#fff}",
    ".glass::before{content:'';position:absolute;inset:1px;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.42),rgba(255,255,255,0) 48%);pointer-events:none}",
    ".glass::after{content:'';position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(255,255,255,.22);pointer-events:none}",
    ".glass svg,.glow svg,.soft svg{width:56%;height:56%;position:relative;z-index:1}",
    ".glass svg{filter:drop-shadow(0 1.5px 1.5px rgba(0,0,0,.25))}",
    /* glow: neón sobre oscuro */
    ".glow{background:radial-gradient(120% 120% at 30% 20%,#1d1e2b,#0b0b12);box-shadow:inset 0 0 0 1px rgba(var(--rgb),.45),0 0 calc(var(--s)*.4) rgba(var(--rgb),.35);color:var(--a)}",
    ".glow svg{filter:drop-shadow(0 0 4px rgba(var(--rgb),.9))}",
    /* soft: pastilla suave */
    ".soft{background:rgba(var(--rgb),.14);box-shadow:inset 0 0 0 1px rgba(var(--rgb),.22);color:var(--b)}",
    ".line,.duo,.gradient{color:currentColor}",
    ":host(:hover) .i{transform:translateY(-3px) scale(1.06) rotate(-3deg)}",
    ":host([animate=none]:hover) .i{transform:none}",
    ".pulse{animation:ip 2s ease-in-out infinite}@keyframes ip{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}",
    ".spin svg{animation:is 2.4s linear infinite}@keyframes is{to{transform:rotate(360deg)}}",
    ".float{animation:if 3s ease-in-out infinite}@keyframes if{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}",
    ".beat{animation:ib 1.2s ease-in-out infinite}@keyframes ib{0%,100%{transform:scale(1)}15%{transform:scale(1.16)}30%{transform:scale(1)}45%{transform:scale(1.1)}}",
    ".wiggle{animation:iw 1.6s ease-in-out infinite}@keyframes iw{0%,60%,100%{transform:rotate(0)}70%{transform:rotate(-10deg)}80%{transform:rotate(10deg)}90%{transform:rotate(-5deg)}}",
    ".shine::before{background:linear-gradient(115deg,rgba(255,255,255,0) 30%,rgba(255,255,255,.55) 45%,rgba(255,255,255,0) 60%) ,linear-gradient(180deg,rgba(255,255,255,.42),rgba(255,255,255,0) 48%);background-size:250% 100%,100% 100%;animation:ish 3s ease-in-out infinite}",
    "@keyframes ish{0%{background-position:150% 0,0 0}60%,100%{background-position:-100% 0,0 0}}",
    "@media (prefers-reduced-motion: reduce){.i,.i svg{animation:none!important;transition:none}}"
  ].join("");
  class DepofIcon extends HTMLElement {
    static get observedAttributes() { return ["name", "variant", "color", "size", "animate"]; }
    connectedCallback() { if (!this.shadowRoot) this.attachShadow({ mode: "open" }); this.render(); }
    attributeChangedCallback() { if (this.shadowRoot) this.render(); }
    render() {
      var variant = attr(this, "variant", "glass"), t = iconTone(this.getAttribute("color"));
      var size = parseInt(attr(this, "size", "48"), 10) || 48;
      var anim = attr(this, "animate", "");
      var svg = iconSVG(attr(this, "name", "sparkles"), { variant: /line|duo|gradient/.test(variant) ? variant : "line", color: this.getAttribute("color"), stroke: variant === "glass" ? 2.1 : 1.8 });
      this.style.setProperty("--s", size + "px");
      this.shadowRoot.innerHTML = "<style>" + ICON_CSS + "</style><span part=\"icon\" class=\"i " + variant + " " + anim + "\" style=\"--a:" + t[0] + ";--b:" + t[1] + ";--rgb:" + t[2] + "\">" + svg + "</span>";
      if (!this.hasAttribute("aria-label")) this.setAttribute("aria-hidden", "true");
    }
  }
  define("depof-icon", DepofIcon);
  /* ---- <depof-ai-orb state="idle|listening|thinking|speaking"> ---- */
  var ORB_CSS = [
    ":host{display:inline-block;--s:180px;--rgb:139,92,246}",
    ".o{position:relative;width:var(--s);height:var(--s);border-radius:50%;transition:transform .6s cubic-bezier(.3,1.4,.5,1)}",
    ".o::before{content:'';position:absolute;inset:-18%;border-radius:50%;background:radial-gradient(closest-side,rgba(var(--rgb),.45),transparent);filter:blur(10px);opacity:.8;animation:halo 4s ease-in-out infinite;z-index:-1}",
    "@keyframes halo{0%,100%{transform:scale(.92);opacity:.6}50%{transform:scale(1.05);opacity:.95}}",
    "canvas{width:100%;height:100%;border-radius:50%;display:block}",
    ".gloss{position:absolute;inset:0;border-radius:50%;pointer-events:none;background:radial-gradient(60% 45% at 35% 22%,rgba(255,255,255,.55),rgba(255,255,255,0) 60%),radial-gradient(80% 80% at 50% 110%,rgba(0,0,0,.35),transparent 60%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18),inset 0 -10px 30px rgba(0,0,0,.25)}",
    ".ring{position:absolute;inset:-6%;border-radius:50%;opacity:0;transition:opacity .4s;background:conic-gradient(from 0deg,transparent 0 60%,rgba(255,255,255,.9) 80%,transparent 100%);-webkit-mask:radial-gradient(closest-side,transparent calc(100% - 3px),#000 calc(100% - 2px));mask:radial-gradient(closest-side,transparent calc(100% - 3px),#000 calc(100% - 2px));animation:spin 1.1s linear infinite}",
    ".thinking .ring{opacity:1}@keyframes spin{to{transform:rotate(360deg)}}",
    ".listening{transform:scale(1.04)}.speaking{transform:scale(1.02)}",
    "@media (prefers-reduced-motion: reduce){.o::before,.ring{animation:none}}"
  ].join("");
  class DepofAiOrb extends HTMLElement {
    static get observedAttributes() { return ["state"]; }
    connectedCallback() {
      if (this.shadowRoot) return;
      var size = parseInt(attr(this, "size", "180"), 10) || 180;
      var cols = attr(this, "colors", "#8b5cf6,#3d8bff,#2fd39a,#ff4f7b").split(",").map(function (c) { return c.trim(); });
      this.style.setProperty("--s", size + "px"); this.style.setProperty("--rgb", hexRgb(cols[0]));
      var root = this.attachShadow({ mode: "open" });
      root.innerHTML = "<style>" + ORB_CSS + "</style><div class=\"o\" part=\"orb\"><canvas></canvas><div class=\"ring\"></div><div class=\"gloss\"></div></div>";
      this._o = root.querySelector(".o"); this.level = 0;
      var cv = root.querySelector("canvas"), g = cv.getContext("2d"), dpr = Math.min(window.devicePixelRatio || 1, 2), self = this;
      cv.width = cv.height = Math.round(size * dpr); g.scale(dpr, dpr);
      var R = size / 2, t = Math.random() * 10, last = performance.now(), amp = 0;
      this._apply();
      function frame(now) {
        if (!self.isConnected) return;
        var dt = Math.min(0.05, (now - last) / 1000); last = now;
        var st = self.getAttribute("state") || "idle";
        var speed = { idle: .45, listening: 1, thinking: 2.4, speaking: 1.5 }[st] || .45;
        var target = st === "speaking" ? .5 + .5 * Math.abs(Math.sin(now / 160)) * (0.6 + Math.random() * .4) : st === "listening" ? (self.level || .3) : st === "thinking" ? .35 : .12;
        amp += (target - amp) * (1 - Math.pow(.88, dt * 60));
        if (!reduced) t += dt * speed;
        g.clearRect(0, 0, size, size);
        g.save(); g.beginPath(); g.arc(R, R, R, 0, 7); g.clip();
        var base = g.createRadialGradient(R, R * .8, 0, R, R, R);
        base.addColorStop(0, "#3a2a78"); base.addColorStop(1, "#120d2c");
        g.fillStyle = base; g.fillRect(0, 0, size, size);
        g.globalCompositeOperation = "screen";
        for (var i = 0; i < cols.length; i++) {
          var a = t * (.55 + i * .21) + i * 1.9;
          var dist = R * (.28 + .2 * Math.sin(t * .7 + i * 1.3)) * (1 + amp * .4);
          var x = R + Math.cos(a) * dist, y = R + Math.sin(a * 1.13) * dist;
          var rad = R * (.7 + .14 * Math.sin(t * 1.4 + i * 2.1) + amp * .25);
          var gr = g.createRadialGradient(x, y, 0, x, y, rad);
          gr.addColorStop(0, cols[i] + "d0"); gr.addColorStop(.5, cols[i] + "60"); gr.addColorStop(1, cols[i] + "00");
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
        }
        g.globalCompositeOperation = "source-over";
        if (st === "speaking" || st === "listening") {
          g.strokeStyle = "rgba(255,255,255," + (.35 + amp * .4) + ")"; g.lineWidth = 2;
          for (var k = 0; k < 3; k++) {
            g.beginPath();
            for (var px = 0; px <= size; px += 3) {
              var yy = R + Math.sin(px / size * Math.PI * (2 + k) + t * (3 + k)) * R * .22 * amp * Math.sin(px / size * Math.PI);
              px ? g.lineTo(px, yy) : g.moveTo(px, yy);
            }
            g.stroke();
          }
        }
        g.restore();
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }
    attributeChangedCallback() { this._apply(); }
    _apply() { if (this._o) this._o.className = "o " + (this.getAttribute("state") || "idle"); }
    setState(s) { this.setAttribute("state", s); }
  }
  define("depof-ai-orb", DepofAiOrb);

  /* ---- <depof-ai-thinking text="Pensando"> ---- */
  class DepofAiThinking extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      var root = this.attachShadow({ mode: "open" });
      root.innerHTML = "<style>:host{display:inline-flex}" +
        ".w{display:inline-flex;align-items:center;gap:10px;font:500 14px/1 var(--dui-font,system-ui);color:inherit}" +
        ".dots{display:inline-flex;gap:4px}.dots i{width:7px;height:7px;border-radius:50%;background:linear-gradient(180deg,#a78bfa,#3d8bff);animation:b 1.2s ease-in-out infinite}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}" +
        "@keyframes b{0%,60%,100%{transform:translateY(0);opacity:.45}30%{transform:translateY(-5px);opacity:1}}" +
        ".t{background:linear-gradient(90deg,rgba(150,150,170,.75) 0%,#fff 50%,rgba(150,150,170,.75) 100%);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:s 1.8s linear infinite}" +
        "@keyframes s{from{background-position:100% 0}to{background-position:-100% 0}}</style>" +
        "<span class=\"w\" part=\"thinking\"><span class=\"dots\"><i></i><i></i><i></i></span><span class=\"t\"></span></span>";
      root.querySelector(".t").textContent = attr(this, "text", "Pensando…");
    }
  }
  define("depof-ai-thinking", DepofAiThinking);

  /* ---- <depof-ai-prompt placeholder> caja de prompt con borde vivo ---- */
  var PROMPT_CSS = [
    ":host{display:block;font-family:var(--dui-font,'Inter',system-ui,sans-serif)}",
    ".box{position:relative;border-radius:22px;padding:1.5px;background:rgba(255,255,255,.1);isolation:isolate}",
    ".box::before{content:'';position:absolute;inset:0;border-radius:inherit;padding:1.5px;background:conic-gradient(from var(--a,0deg),#8b5cf6,#3d8bff,#2fd39a,#ffc23d,#ff4f7b,#8b5cf6);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;opacity:.35;transition:opacity .4s;animation:rot 6s linear infinite;z-index:-1}",
    ".box::after{content:'';position:absolute;inset:8px;border-radius:inherit;background:conic-gradient(from var(--a,0deg),#8b5cf6,#3d8bff,#2fd39a,#ff4f7b,#8b5cf6);filter:blur(22px);opacity:0;transition:opacity .4s;z-index:-2;animation:rot 6s linear infinite}",
    ".box.on::before{opacity:1}.box.on::after{opacity:.45}",
    "@property --a{syntax:'<angle>';inherits:false;initial-value:0deg}@keyframes rot{to{--a:360deg}}",
    ".in{display:flex;align-items:flex-end;gap:10px;background:#111219;border-radius:21px;padding:10px 10px 10px 16px}",
    ":host([theme=light]) .in{background:#fff}",
    ".lead{display:grid;place-items:center;color:#a78bfa;height:40px}",
    "textarea{all:unset;flex:1;min-height:24px;max-height:180px;padding:8px 0;font-size:15px;line-height:1.5;color:#f4f4f7;white-space:pre-wrap;overflow-y:auto}",
    ":host([theme=light]) textarea{color:#0b0b0e}",
    "textarea::placeholder{color:rgba(160,160,180,.8)}",
    ".send{all:unset;flex:none;width:40px;height:40px;border-radius:14px;display:grid;place-items:center;cursor:pointer;color:#fff;background:linear-gradient(150deg,#a78bfa,#3d6bff);box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 6px 18px -6px rgba(110,90,255,.8);transition:transform .2s cubic-bezier(.3,1.6,.5,1),opacity .2s}",
    ".send:hover{transform:translateY(-1px) scale(1.05)}.send:active{transform:scale(.94)}.send[disabled]{opacity:.35;pointer-events:none}",
    ".send svg{width:19px;height:19px}",
    "@media (prefers-reduced-motion: reduce){.box::before,.box::after{animation:none}}"
  ].join("");
  class DepofAiPrompt extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      var root = this.attachShadow({ mode: "open" }), self = this;
      root.innerHTML = "<style>" + PROMPT_CSS + "</style><div class=\"box\" part=\"prompt\"><div class=\"in\"><span class=\"lead\">" + iconSVG("sparkles", { size: 20 }) + "</span><textarea rows=\"1\"></textarea><button class=\"send\" type=\"button\" aria-label=\"Enviar\" disabled>" + iconSVG("arrow-right", { size: 19, stroke: 2.2 }) + "</button></div></div>";
      var ta = root.querySelector("textarea"), btn = root.querySelector(".send"), box = root.querySelector(".box");
      ta.placeholder = attr(this, "placeholder", "Pregunta lo que quieras…");
      this._ta = ta;
      var fit = function () { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 180) + "px"; btn.disabled = !ta.value.trim(); };
      ta.addEventListener("input", fit);
      ta.addEventListener("focus", function () { box.classList.add("on"); });
      ta.addEventListener("blur", function () { box.classList.remove("on"); });
      var submit = function () {
        var v = ta.value.trim(); if (!v) return;
        sound.play("pop");
        self.dispatchEvent(new CustomEvent("submit", { detail: { text: v }, bubbles: true, composed: true }));
        ta.value = ""; fit();
      };
      ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } });
      btn.addEventListener("click", submit);
    }
    get value() { return this._ta ? this._ta.value : ""; }
    set value(v) { if (this._ta) { this._ta.value = v; this._ta.dispatchEvent(new Event("input")); } }
    focus() { if (this._ta) this._ta.focus(); }
  }
  define("depof-ai-prompt", DepofAiPrompt);

  /* ---- <depof-ai-chat> chat de IA completo ---- */
  var CHAT_CSS = [
    ":host{display:block;font-family:var(--dui-font,'Inter',system-ui,sans-serif);--h:600px}",
    ".c{height:var(--h);display:flex;flex-direction:column;border-radius:26px;overflow:hidden;color:#f4f4f7;background:radial-gradient(120% 60% at 50% -10%,rgba(139,92,246,.18),transparent 60%),#0d0e14;border:1px solid rgba(255,255,255,.08);box-shadow:0 30px 80px -30px rgba(0,0,0,.7)}",
    ":host([theme=light]) .c{color:#0b0b0e;background:radial-gradient(120% 60% at 50% -10%,rgba(139,92,246,.12),transparent 60%),#fafafc;border-color:rgba(0,0,0,.06);box-shadow:0 30px 80px -40px rgba(30,20,80,.35)}",
    ".hd{display:flex;align-items:center;gap:12px;padding:16px 18px;border-bottom:1px solid rgba(127,127,127,.14);backdrop-filter:blur(12px)}",
    ".hd b{display:block;font-size:15px;font-weight:700;letter-spacing:-.01em}.hd small{display:flex;align-items:center;gap:6px;font-size:12px;opacity:.65;margin-top:2px}",
    ".hd small i{width:7px;height:7px;border-radius:50%;background:#2fd39a;box-shadow:0 0 8px #2fd39a}",
    ".list{flex:1;overflow-y:auto;padding:22px 18px;display:flex;flex-direction:column;gap:14px;scroll-behavior:smooth}",
    ".empty{margin:auto;text-align:center;display:grid;justify-items:center;gap:14px;animation:in .7s cubic-bezier(.2,.9,.2,1) both}",
    ".empty h2{margin:6px 0 0;font-size:24px;font-weight:800;letter-spacing:-.03em}.empty p{margin:0;opacity:.6;font-size:14px}",
    ".m{display:flex;gap:10px;max-width:86%;animation:in .5s cubic-bezier(.2,.9,.2,1) both}",
    "@keyframes in{from{opacity:0;transform:translateY(10px);filter:blur(4px)}to{opacity:1;transform:none;filter:none}}",
    ".m.u{align-self:flex-end;flex-direction:row-reverse}",
    ".av{flex:none;width:30px;height:30px}",
    ".b{padding:11px 15px;border-radius:18px;font-size:15px;line-height:1.55;white-space:pre-wrap;word-break:break-word}",
    ".u .b{color:#fff;background:linear-gradient(150deg,#8b5cf6,#3d6bff);border-bottom-right-radius:6px;box-shadow:0 8px 24px -10px rgba(100,80,255,.7)}",
    ".a .b{background:rgba(127,127,140,.12);border:1px solid rgba(127,127,140,.14);border-bottom-left-radius:6px}",
    ".w{opacity:0;animation:w .35s ease forwards}@keyframes w{from{opacity:0;filter:blur(3px)}to{opacity:1;filter:none}}",
    ".chips{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:0 18px 12px}",
    ".chip{all:unset;cursor:pointer;font-size:13px;padding:8px 13px;border-radius:999px;background:rgba(127,127,140,.12);border:1px solid rgba(127,127,140,.18);transition:background .2s,transform .2s}",
    ".chip:hover{background:rgba(139,92,246,.2);transform:translateY(-1px)}",
    ".ft{padding:0 14px 14px}",
    "@media (prefers-reduced-motion: reduce){.m,.w,.empty{animation:none;opacity:1}}"
  ].join("");
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  class DepofAiChat extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      var root = this.attachShadow({ mode: "open" }), self = this;
      if (this.getAttribute("height")) this.style.setProperty("--h", this.getAttribute("height"));
      var light = this.getAttribute("theme") === "light" ? " theme=\"light\"" : "";
      root.innerHTML = "<style>" + CHAT_CSS + "</style><div class=\"c\" part=\"chat\">" +
        "<div class=\"hd\"><depof-ai-orb size=\"38\" class=\"horb\"></depof-ai-orb><div><b></b><small><i></i><span>En línea</span></small></div></div>" +
        "<div class=\"list\"><div class=\"empty\"><depof-ai-orb size=\"96\"></depof-ai-orb><h2></h2><p></p></div></div>" +
        "<div class=\"chips\"></div><div class=\"ft\"><depof-ai-prompt" + light + "></depof-ai-prompt></div></div>";
      root.querySelector(".hd b").textContent = attr(this, "title", "Depof IA");
      root.querySelector(".empty h2").textContent = attr(this, "greeting", "¿En qué te ayudo hoy?");
      root.querySelector(".empty p").textContent = attr(this, "subtitle", "Escribe una pregunta o elige una idea.");
      this._list = root.querySelector(".list"); this._orb = root.querySelector(".horb"); this._chips = root.querySelector(".chips");
      this._prompt = root.querySelector("depof-ai-prompt");
      this._prompt.setAttribute("placeholder", attr(this, "placeholder", "Pregunta lo que quieras…"));
      attr(this, "suggestions", "").split("|").filter(Boolean).forEach(function (s) {
        var c = document.createElement("button"); c.className = "chip"; c.textContent = s.trim();
        c.addEventListener("click", function () { self.send(s.trim()); });
        self._chips.appendChild(c);
      });
      this._prompt.addEventListener("submit", function (e) { e.stopPropagation(); self.send(e.detail.text); });
    }
    _clearEmpty() { var e = this._list.querySelector(".empty"); if (e) e.remove(); this._chips.style.display = "none"; }
    _scroll() { this._list.scrollTop = this._list.scrollHeight; }
    addMessage(role, text) {
      this._clearEmpty();
      var m = document.createElement("div"); m.className = "m " + (role === "user" ? "u" : "a");
      m.innerHTML = (role === "user" ? "" : "<depof-ai-orb class=\"av\" size=\"30\"></depof-ai-orb>") + "<div class=\"b\"></div>";
      var b = m.querySelector(".b"); if (text) b.textContent = text;
      this._list.appendChild(m); this._scroll();
      return b;
    }
    async stream(text) {
      var b = this.addMessage("assistant", "");
      this._orb.setState("speaking");
      var words = String(text).split(/(\s+)/);
      for (var i = 0; i < words.length; i++) {
        if (/^\s+$/.test(words[i])) { b.appendChild(document.createTextNode(words[i])); continue; }
        var s = document.createElement("span"); s.className = "w"; s.textContent = words[i]; b.appendChild(s);
        this._scroll(); await sleep(reduced ? 0 : 28 + Math.random() * 40);
      }
      this._orb.setState("idle");
      return b;
    }
    async send(text) {
      if (!text || this._busy) return;
      this._busy = true;
      this.addMessage("user", text);
      this.dispatchEvent(new CustomEvent("message", { detail: { text: text }, bubbles: true, composed: true }));
      var think = document.createElement("div"); think.className = "m a";
      think.innerHTML = "<depof-ai-orb class=\"av\" size=\"30\" state=\"thinking\"></depof-ai-orb><div class=\"b\"><depof-ai-thinking></depof-ai-thinking></div>";
      this._list.appendChild(think); this._scroll(); this._orb.setState("thinking");
      var reply;
      try {
        reply = typeof this.onMessage === "function" ? await this.onMessage(text, this) : (await sleep(900), "Soy la IA de demostración de Depof UI 1V. Conecta tu propia IA con chat.onMessage = async (texto) => 'respuesta'. Me preguntaste: «" + text + "».");
      } catch (err) { reply = "Hubo un error: " + (err && err.message || err); }
      think.remove();
      if (reply != null && reply !== false) await this.stream(String(reply));
      sound.play("pop");
      this._busy = false;
    }
  }
  define("depof-ai-chat", DepofAiChat);
  /* ================================================================== */
  /* ANIMACIONES NATURALES PARA COSAS                                    */
  /* ================================================================== */
  var MOTION_CSS = [
    "[data-dui]{transition:opacity .9s cubic-bezier(.2,.8,.2,1),transform .9s cubic-bezier(.2,.8,.2,1),filter .9s cubic-bezier(.2,.8,.2,1);transition-delay:var(--dui-d,0ms)}",
    "[data-dui]:not(.dui-in){opacity:0}",
    "[data-dui=fade-up]:not(.dui-in){transform:translateY(28px)}",
    "[data-dui=fade-down]:not(.dui-in){transform:translateY(-28px)}",
    "[data-dui=slide-left]:not(.dui-in){transform:translateX(-40px)}",
    "[data-dui=slide-right]:not(.dui-in){transform:translateX(40px)}",
    "[data-dui=zoom]:not(.dui-in){transform:scale(.92)}",
    "[data-dui=blur-in]:not(.dui-in){filter:blur(12px);transform:scale(1.03)}",
    "[data-dui=flip]:not(.dui-in){transform:perspective(800px) rotateX(18deg) translateY(20px)}",
    "[data-dui=rise]:not(.dui-in){transform:translateY(60px) scale(.97);filter:blur(4px)}",
    "@media (prefers-reduced-motion: reduce){[data-dui]{transition:none!important;opacity:1!important;transform:none!important;filter:none!important}}"
  ].join("\n");
  styleEl.textContent += "\n" + MOTION_CSS;

  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("dui-in"); if (!e.target.hasAttribute("data-dui-repeat")) io.unobserve(e.target); } else if (e.target.hasAttribute("data-dui-repeat")) e.target.classList.remove("dui-in"); });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }) : null;
  function scanMotion(rootNode) {
    var scope = rootNode && rootNode.querySelectorAll ? rootNode : document;
    scope.querySelectorAll("[data-dui-stagger]").forEach(function (p) {
      var step = parseInt(p.getAttribute("data-dui-stagger"), 10) || 90, kind = p.getAttribute("data-dui-type") || "fade-up";
      Array.prototype.forEach.call(p.children, function (ch, i) { if (!ch.hasAttribute("data-dui")) ch.setAttribute("data-dui", kind); ch.style.setProperty("--dui-d", i * step + "ms"); });
    });
    scope.querySelectorAll("[data-dui]").forEach(function (el) {
      if (el._duiSeen) return; el._duiSeen = true;
      var d = el.getAttribute("data-dui-delay"); if (d) el.style.setProperty("--dui-d", parseInt(d, 10) + "ms");
      if (io && !reduced) io.observe(el); else el.classList.add("dui-in");
    });
    scope.querySelectorAll("[data-dui-magnetic]").forEach(function (el) { if (!el._duiMag) magnetic(el, parseFloat(el.getAttribute("data-dui-magnetic")) || 0.3); });
    parallaxEls = Array.prototype.slice.call(document.querySelectorAll("[data-dui-parallax]"));
  }
  var parallaxEls = [], ticking = false;
  function onScroll() {
    if (ticking || reduced) return; ticking = true;
    requestAnimationFrame(function () {
      parallaxEls.forEach(function (el) {
        var r = el.getBoundingClientRect(), k = parseFloat(el.getAttribute("data-dui-parallax")) || .15;
        var off = (r.top + r.height / 2 - innerHeight / 2) * -k;
        el.style.transform = "translate3d(0," + off.toFixed(1) + "px,0)";
      });
      ticking = false;
    });
  }
  addEventListener("scroll", onScroll, { passive: true });
  function magnetic(el, strength) {
    if (typeof el === "string") el = document.querySelector(el);
    if (!el || reduced) return; el._duiMag = true; strength = strength || .3;
    el.style.transition = (el.style.transition ? el.style.transition + "," : "") + "transform .45s cubic-bezier(.2,.9,.2,1)";
    el.addEventListener("pointermove", function (e) { var r = el.getBoundingClientRect(); el.style.transform = "translate(" + (e.clientX - r.left - r.width / 2) * strength + "px," + (e.clientY - r.top - r.height / 2) * strength + "px)"; });
    el.addEventListener("pointerleave", function () { el.style.transform = ""; });
  }
  function startMotion() {
    scanMotion(document);
    if ("MutationObserver" in window) new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.hasAttribute("data-dui") || n.hasAttribute("data-dui-magnetic") || n.hasAttribute("data-dui-parallax")) n = n.parentNode || n; scanMotion(n); } }); }); }).observe(document.documentElement, { childList: true, subtree: true });
    onScroll();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startMotion); else startMotion();

  /* ---- <depof-aurora> fondo vivo ---- */
  class DepofAurora extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      var cols = attr(this, "colors", "#8b5cf6,#3d8bff,#2fd39a,#ff6a3d").split(",").map(function (c) { return c.trim(); });
      var fixed = flag(this, "fixed");
      var root = this.attachShadow({ mode: "open" });
      var blobs = cols.map(function (c, i) {
        return "<i style=\"background:radial-gradient(closest-side," + c + ",transparent);left:" + [5, 55, 25, 65][i % 4] + "%;top:" + [0, 10, 45, 50][i % 4] + "%;animation-duration:" + (18 + i * 5) + "s;animation-delay:-" + i * 3 + "s\"></i>";
      }).join("");
      root.innerHTML = "<style>:host{position:" + (fixed ? "fixed" : "absolute") + ";inset:0;z-index:" + attr(this, "z", "-1") + ";pointer-events:none;overflow:hidden;display:block;background:" + attr(this, "base", "#07070c") + "}" +
        "i{position:absolute;width:60%;height:70%;border-radius:50%;filter:blur(60px);opacity:" + attr(this, "intensity", ".55") + ";mix-blend-mode:screen;animation:m 20s ease-in-out infinite alternate}" +
        "@keyframes m{0%{transform:translate(0,0) scale(1) rotate(0)}33%{transform:translate(12%,8%) scale(1.15) rotate(40deg)}66%{transform:translate(-10%,14%) scale(.9) rotate(-30deg)}100%{transform:translate(6%,-10%) scale(1.08) rotate(20deg)}}" +
        ".grain{position:absolute;inset:0;opacity:.06;background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")}" +
        "@media (prefers-reduced-motion: reduce){i{animation:none}}</style>" + blobs + "<div class=\"grain\"></div>";
    }
  }
  define("depof-aurora", DepofAurora);

  /* ---- <depof-counter to="1200" prefix suffix duration> ---- */
  class DepofCounter extends HTMLElement {
    connectedCallback() {
      if (this._ready) return; this._ready = true;
      var self = this, to = parseFloat(attr(this, "to", "100")), from = parseFloat(attr(this, "from", "0"));
      var dur = parseInt(attr(this, "duration", "1800"), 10), dec = (String(to).split(".")[1] || "").length;
      var fmt = function (v) { return attr(self, "prefix", "") + v.toLocaleString("es", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + attr(self, "suffix", ""); };
      this.textContent = fmt(from); this.style.fontVariantNumeric = "tabular-nums";
      var run = function () {
        var t0 = performance.now();
        (function step(now) { var p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 4); self.textContent = fmt(from + (to - from) * e); if (p < 1) requestAnimationFrame(step); })(t0);
      };
      if (reduced || !("IntersectionObserver" in window)) { this.textContent = fmt(to); return; }
      var ob = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { ob.disconnect(); run(); } }, { threshold: .4 });
      ob.observe(this);
    }
  }
  define("depof-counter", DepofCounter);

  /* ---- <depof-typewriter words="Diseña|Crea|Lanza"> ---- */
  class DepofTypewriter extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      var root = this.attachShadow({ mode: "open" }), self = this;
      root.innerHTML = "<style>:host{display:inline}.c{display:inline-block;width:.08em;height:1em;margin-left:.06em;vertical-align:-.12em;background:currentColor;border-radius:2px;animation:bl 1s steps(1) infinite}@keyframes bl{50%{opacity:0}}</style><span class=\"t\" part=\"text\"></span><span class=\"c\"></span>";
      var t = root.querySelector(".t"), words = attr(this, "words", "Diseña|Crea|Lanza").split("|"), speed = parseInt(attr(this, "speed", "70"), 10);
      if (reduced) { t.textContent = words[0]; return; }
      var w = 0, i = 0, del = false;
      (function tick() {
        if (!self.isConnected) return;
        var word = words[w]; i += del ? -1 : 1; t.textContent = word.slice(0, i);
        var wait = del ? speed / 2 : speed;
        if (!del && i === word.length) { del = true; wait = 1500; }
        else if (del && i === 0) { del = false; w = (w + 1) % words.length; wait = 350; }
        setTimeout(tick, wait);
      })();
    }
  }
  define("depof-typewriter", DepofTypewriter);

  /* ---- <depof-marquee speed="30"> cinta infinita ---- */
  class DepofMarquee extends HTMLElement {
    connectedCallback() {
      if (this._ready) return;
      if (document.readyState === "loading") { var me = this; document.addEventListener("DOMContentLoaded", function () { me.connectedCallback(); }, { once: true }); return; }
      this._ready = true;
      var sp = parseFloat(attr(this, "speed", "30")), html = this.innerHTML;
      this.style.cssText += ";display:block;overflow:hidden;-webkit-mask:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent);mask:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent)";
      this.innerHTML = "<div style=\"display:flex;width:max-content;gap:" + attr(this, "gap", "48px") + ";animation:dui-mq " + sp + "s linear infinite" + (flag(this, "reverse") ? " reverse" : "") + "\"><div style=\"display:flex;gap:inherit;align-items:center\">" + html + "</div><div aria-hidden=\"true\" style=\"display:flex;gap:inherit;align-items:center\">" + html + "</div></div>";
      if (!document.getElementById("dui-mq")) { var s = document.createElement("style"); s.id = "dui-mq"; s.textContent = "@keyframes dui-mq{to{transform:translateX(calc(-50% - " + attr(this, "gap", "48px") + "/2))}}depof-marquee:hover>div{animation-play-state:paused}@media (prefers-reduced-motion: reduce){depof-marquee>div{animation:none!important}}"; document.head.appendChild(s); }
    }
  }
  define("depof-marquee", DepofMarquee);

  /* ---- <depof-skeleton lines="3"> carga elegante ---- */
  class DepofSkeleton extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      var n = parseInt(attr(this, "lines", "3"), 10), root = this.attachShadow({ mode: "open" }), rows = "";
      for (var i = 0; i < n; i++) rows += "<i style=\"width:" + (i === n - 1 ? 60 : 100 - i * 6) + "%\"></i>";
      root.innerHTML = "<style>:host{display:block}.s{display:grid;gap:10px}i{display:block;height:" + attr(this, "height", "14px") + ";border-radius:8px;background:linear-gradient(90deg,rgba(127,127,140,.14) 25%,rgba(127,127,140,.32) 50%,rgba(127,127,140,.14) 75%);background-size:300% 100%;animation:sk 1.6s ease-in-out infinite}@keyframes sk{from{background-position:100% 0}to{background-position:-100% 0}}" + (flag(this, "avatar") ? ".a{width:48px;height:48px;border-radius:50%;margin-bottom:6px}" : "") + "</style><div class=\"s\" part=\"skeleton\">" + (flag(this, "avatar") ? "<i class=\"a\"></i>" : "") + rows + "</div>";
    }
  }
  define("depof-skeleton", DepofSkeleton);

  /* ---- <depof-gradient-text> texto con degradado vivo ---- */
  class DepofGradientText extends HTMLElement {
    connectedCallback() {
      if (this._ready) return; this._ready = true;
      var cols = attr(this, "colors", "#a78bfa,#3d8bff,#2fd39a,#a78bfa");
      this.style.cssText += ";display:inline;background:linear-gradient(90deg," + cols + ");background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent" + (reduced ? "" : ";animation:dui-gt 6s ease-in-out infinite alternate");
      if (!document.getElementById("dui-gt")) { var s = document.createElement("style"); s.id = "dui-gt"; s.textContent = "@keyframes dui-gt{from{background-position:0% 50%}to{background-position:100% 50%}}"; document.head.appendChild(s); }
    }
  }
  define("depof-gradient-text", DepofGradientText);

  /* ================================================================== */
  /* DISEÑO PROFESIONAL                                                  */
  /* ================================================================== */
  /* ---- <depof-navbar brand="Depof"> ---- */
  class DepofNavbar extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      var root = this.attachShadow({ mode: "open" }), self = this;
      root.innerHTML = "<style>:host{display:block;position:sticky;top:12px;z-index:50;font-family:var(--dui-font,'Inter',system-ui,sans-serif)}" +
        "nav{margin:0 auto;max-width:var(--w,1100px);display:flex;align-items:center;gap:18px;padding:10px 12px 10px 18px;border-radius:18px;color:#fff;background:rgba(18,18,26,.55);backdrop-filter:blur(18px) saturate(1.6);-webkit-backdrop-filter:blur(18px) saturate(1.6);border:1px solid rgba(255,255,255,.1);box-shadow:0 10px 40px -12px rgba(0,0,0,.5);transition:background .3s,box-shadow .3s}" +
        ":host([theme=light]) nav{color:#0b0b0e;background:rgba(255,255,255,.7);border-color:rgba(0,0,0,.06)}" +
        ":host(.scrolled) nav{background:rgba(14,14,20,.82)}:host([theme=light].scrolled) nav{background:rgba(255,255,255,.9)}" +
        ".brand{display:flex;align-items:center;gap:10px;font-weight:800;letter-spacing:-.02em;font-size:17px}" +
        ".links{display:flex;gap:4px;margin-left:12px;flex:1}::slotted(a){color:inherit;text-decoration:none;opacity:.75;font-size:14px;font-weight:500;padding:8px 12px;border-radius:10px;transition:opacity .2s,background .2s}::slotted(a:hover){opacity:1;background:rgba(127,127,140,.14)}" +
        ".act{display:flex;gap:8px;align-items:center}@media (max-width:720px){.links{display:none}.act{margin-left:auto}}</style>" +
        "<nav part=\"nav\"><span class=\"brand\"><depof-icon name=\"" + attr(this, "icon", "fire") + "\" color=\"" + attr(this, "color", "fire") + "\" size=\"30\" animate=\"none\"></depof-icon><span class=\"bn\"></span></span><span class=\"links\"><slot></slot></span><span class=\"act\"><slot name=\"actions\"></slot></span></nav>";
      root.querySelector(".bn").textContent = attr(this, "brand", "Depof");
      addEventListener("scroll", function () { self.classList.toggle("scrolled", scrollY > 20); }, { passive: true });
    }
  }
  define("depof-navbar", DepofNavbar);

  /* ---- <depof-feature icon title color> tarjeta de característica ---- */
  class DepofFeature extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      var t = iconTone(this.getAttribute("color")), root = this.attachShadow({ mode: "open" });
      root.innerHTML = "<style>:host{display:block;font-family:var(--dui-font,'Inter',system-ui,sans-serif);--rgb:" + t[2] + "}" +
        ".f{position:relative;height:100%;box-sizing:border-box;padding:26px;border-radius:24px;color:#f4f4f7;background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.02)),#111219;border:1px solid rgba(255,255,255,.08);overflow:hidden;transition:transform .5s cubic-bezier(.2,.9,.2,1),border-color .4s,box-shadow .5s}" +
        ":host([theme=light]) .f{color:#0b0b0e;background:#fff;border-color:rgba(0,0,0,.06);box-shadow:0 20px 50px -30px rgba(20,20,60,.3)}" +
        ".f::before{content:'';position:absolute;inset:0;background:radial-gradient(380px circle at var(--mx,50%) var(--my,0%),rgba(var(--rgb),.18),transparent 55%);opacity:0;transition:opacity .4s}" +
        ".f:hover{transform:translateY(-6px);border-color:rgba(var(--rgb),.4);box-shadow:0 30px 60px -30px rgba(var(--rgb),.55)}.f:hover::before{opacity:1}" +
        "h3{position:relative;margin:18px 0 8px;font-size:19px;font-weight:700;letter-spacing:-.02em}p{position:relative;margin:0;font-size:15px;line-height:1.6;opacity:.7}depof-icon{position:relative}</style>" +
        "<div class=\"f\" part=\"feature\"><depof-icon size=\"52\"></depof-icon><h3></h3><p><slot></slot></p></div>";
      var ic = root.querySelector("depof-icon"); ic.setAttribute("name", attr(this, "icon", "sparkles")); ic.setAttribute("color", attr(this, "color", "ai")); ic.setAttribute("variant", attr(this, "variant", "glass"));
      var ttl = attr(this, "title", ""); this.removeAttribute("title"); root.querySelector("h3").textContent = ttl;
      var f = root.querySelector(".f");
      f.addEventListener("pointermove", function (e) { var r = f.getBoundingClientRect(); f.style.setProperty("--mx", e.clientX - r.left + "px"); f.style.setProperty("--my", e.clientY - r.top + "px"); });
    }
  }
  define("depof-feature", DepofFeature);

  var EXTRA_API = {
    icon: iconSVG,
    icons: Object.keys(ICONS),
    magnetic: magnetic,
    reveal: scanMotion
  };
  /* ------------------------------------------------------------------ */
  /* API pública                                                         */
  /* ------------------------------------------------------------------ */
  // Bucle de animación a la frecuencia real de la pantalla (60/90/120/144 Hz) con delta de tiempo.
  // DepofUI.loop(function (dt, now) { ... }) → devuelve stop(). dt en segundos.
  function loop(fn) {
    var on = true, last = 0;
    function tick(now) { if (!on) return; var dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60; last = now; if (fn(dt, now) === false) on = false; else requestAnimationFrame(tick); }
    requestAnimationFrame(tick);
    return function () { on = false; };
  }
  // Mide los FPS reales de la pantalla: DepofUI.fps().then(n => ...)
  function fps(ms) {
    return new Promise(function (res) { var n = 0, t0 = 0; loop(function (dt, now) { if (!t0) t0 = now; n++; if (now - t0 >= (ms || 1000)) { res(Math.round(n * 1000 / (now - t0))); return false; } }); });
  }
  window.DepofUI = {
    version: VERSION,
    loop: loop,
    fps: fps,
    colors: Object.keys(COLORS),
    sound: sound,
    animate: animate,
    confetti: confetti,
    toast: toast,
    animations: Object.keys(ANIMS),
    characters: DepofCharacter.animations,
    info: function () {
      return "Depof UI " + VERSION + " · " + Object.keys(ICONS).length + " iconos · <depof-button> <depof-hero> <depof-section> <depof-block> <depof-character> <depof-icon> <depof-ai-orb> <depof-ai-chat> <depof-ai-prompt> <depof-ai-thinking> <depof-aurora> <depof-counter> <depof-typewriter> <depof-marquee> <depof-skeleton> <depof-gradient-text> <depof-navbar> <depof-feature>";
    }
  };
  Object.assign(window.DepofUI, EXTRA_API);
  if (window.depof) window.depof.ui = window.DepofUI;
  try { console.info("%cDepof UI " + VERSION + " listo 🔥", "color:#ff6a3d;font-weight:700"); } catch (e) {}
})();
