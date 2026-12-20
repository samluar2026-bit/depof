/*!
 * Depof UI 1V — motor de interfaz de Depof
 * Botones reales, textos, apartados, sonidos, bloques 2D/3D/4D y personajes animados.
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
      var px = 0, py = 0, life = 0, max = 70 + Math.random() * 40;
      (function step() {
        life++; vy += 0.35; vx *= 0.985; px += vx; py += vy; rot += vr;
        p.style.transform = "translate(" + px + "px," + py + "px) rotate(" + rot + "deg) rotateX(" + rot * 2 + "deg)";
        p.style.opacity = String(Math.max(0, 1 - life / max));
        if (life < max) requestAnimationFrame(step); else p.remove();
      })();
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
    function loop() {
      if (!self.isConnected) return;
      ry += vy; rx = Math.max(-80, Math.min(80, rx + vx));
      if (!drag) { vx *= .93; vy = spinBase + (vy - spinBase) * .93; }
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
    function frame() {
      if (!self.isConnected) return;
      if (!reduced) t += 0.012;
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

  /* ------------------------------------------------------------------ */
  /* API pública                                                         */
  /* ------------------------------------------------------------------ */
  window.DepofUI = {
    version: VERSION,
    colors: Object.keys(COLORS),
    sound: sound,
    animate: animate,
    confetti: confetti,
    toast: toast,
    animations: Object.keys(ANIMS),
    characters: DepofCharacter.animations,
    info: function () {
      return "Depof UI " + VERSION + " · <depof-button> <depof-hero> <depof-section> <depof-block mode=2d|3d|4d> <depof-character>";
    }
  };
  if (window.depof) window.depof.ui = window.DepofUI;
  try { console.info("%cDepof UI " + VERSION + " listo 🔥", "color:#ff6a3d;font-weight:700"); } catch (e) {}
})();
