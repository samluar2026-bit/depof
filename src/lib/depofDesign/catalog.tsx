// Catálogo de Depof Design: más de 900.000 objetos generados por combinación
// (bases × paletas × fuentes × estilos). Nada se guarda: cada objeto se crea al vuelo
// a partir de su índice, así la biblioteca es enorme sin pesar en la descarga.
import type { CSSProperties, ReactNode } from "react";
import { icons } from "lucide-react";

export type Tokens = {
  bg: string; fg: string; muted: string; accent: string; accent2: string; card: string; border: string;
  font: string; radius: number; btnRadius: number; shadow: string; cardBorder: string; glass: boolean; dark: boolean;
};

export type CategoryId = "sections" | "themes" | "interfaces" | "blocks" | "icons" | "text" | "glyphs" | "pro";

export type DesignItem = {
  key: string; category: CategoryId; name: string; pro: boolean; w: number; h: number;
  level: "Simple" | "Professional" | "Enterprise" | "Pro";
  render: (text: string) => ReactNode;
};

// ---------- Ejes de combinación ----------
const PALETTES: { name: string; hue: number; dark: boolean; sat: number; hue2: number | undefined }[] = ([
  ["Ocean", 205, false, 80], ["Sunset", 18, false, 90, 330], ["Forest", 140, false, 55], ["Midnight", 230, true, 70],
  ["Rose", 345, false, 75], ["Lemon", 50, false, 95], ["Slate", 215, false, 18], ["Coffee", 28, false, 40],
  ["Lavender", 265, false, 65], ["Mint", 160, false, 60], ["Coral", 8, false, 80], ["Royal", 250, true, 75],
  ["Cyber", 290, true, 95, 180], ["Sand", 38, false, 45], ["Ruby", 355, true, 80], ["Arctic", 195, false, 60],
  ["Mono", 0, false, 0], ["Gold", 44, true, 85], ["Neon", 120, true, 100, 300], ["Peach", 24, false, 85],
  ["Teal", 178, false, 70], ["Plum", 300, true, 50], ["Olive", 75, false, 40], ["Sky", 200, false, 90],
  ["Crimson", 350, false, 85], ["Steel", 210, true, 25], ["Candy", 320, false, 90, 190], ["Ember", 12, true, 90],
  ["Jade", 155, true, 60], ["Ink", 225, true, 15], ["Blush", 340, false, 55], ["Cobalt", 220, false, 90],
  ["Moss", 95, true, 45], ["Dusk", 275, true, 45, 20], ["Ivory", 45, false, 25], ["Lime", 85, false, 85],
  ["Wine", 335, true, 60], ["Glacier", 190, true, 55], ["Volcano", 5, true, 95, 35], ["Corporate", 212, false, 65],
] as (string | number | boolean)[][]).map(([name, hue, dark, sat, hue2]) => ({ name: name as string, hue: hue as number, dark: dark as boolean, sat: sat as number, hue2: hue2 as number | undefined }));

const FONTS: { name: string; stack: string }[] = [
  { name: "Modern Sans", stack: "Inter, ui-sans-serif, system-ui, sans-serif" },
  { name: "Classic Serif", stack: "Georgia, 'Times New Roman', serif" },
  { name: "Geometric", stack: "'Trebuchet MS', 'Segoe UI', sans-serif" },
  { name: "Humanist", stack: "'Gill Sans', 'Gill Sans MT', Calibri, sans-serif" },
  { name: "Mono Code", stack: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace" },
  { name: "Elegant", stack: "'Palatino Linotype', Palatino, 'Book Antiqua', serif" },
  { name: "Wide", stack: "Verdana, Geneva, sans-serif" },
  { name: "Heavy", stack: "'Arial Black', 'Helvetica Neue', Arial, sans-serif" },
  { name: "Grotesk", stack: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { name: "Typewriter", stack: "'Courier New', Courier, monospace" },
  { name: "Rounded", stack: "ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, sans-serif" },
  { name: "Playful", stack: "'Comic Sans MS', 'Chalkboard SE', 'Comic Neue', cursive" },
];

const STYLES: { name: string; radius: number; btn: number; shadow: string; border: string; glass?: boolean }[] = [
  { name: "Soft", radius: 14, btn: 10, shadow: "0 8px 24px rgba(0,0,0,.08)", border: "1px solid rgba(127,127,127,.15)" },
  { name: "Sharp", radius: 0, btn: 0, shadow: "none", border: "1px solid rgba(127,127,127,.35)" },
  { name: "Rounded", radius: 22, btn: 16, shadow: "0 6px 18px rgba(0,0,0,.08)", border: "1px solid rgba(127,127,127,.12)" },
  { name: "Pill", radius: 26, btn: 999, shadow: "0 4px 14px rgba(0,0,0,.07)", border: "1px solid rgba(127,127,127,.12)" },
  { name: "Flat", radius: 8, btn: 6, shadow: "none", border: "none" },
  { name: "Elevated", radius: 16, btn: 12, shadow: "0 20px 50px rgba(0,0,0,.18)", border: "none" },
  { name: "Outline", radius: 10, btn: 8, shadow: "none", border: "2px solid currentColor" },
  { name: "Glass", radius: 18, btn: 12, shadow: "0 10px 30px rgba(0,0,0,.12)", border: "1px solid rgba(255,255,255,.35)", glass: true },
  { name: "Brutal", radius: 0, btn: 0, shadow: "6px 6px 0 #111", border: "3px solid #111" },
  { name: "Minimal", radius: 4, btn: 4, shadow: "none", border: "1px solid rgba(127,127,127,.18)" },
  { name: "Corporate", radius: 6, btn: 6, shadow: "0 2px 6px rgba(0,0,0,.08)", border: "1px solid rgba(127,127,127,.2)" },
  { name: "Bubbly", radius: 30, btn: 999, shadow: "0 12px 30px rgba(0,0,0,.1)", border: "none" },
];

const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${Math.round(h)}, ${s}%, ${l}%, ${a})`;
export function tokens(paletteIdx: number, fontIdx: number, styleIdx: number): Tokens {
  const p = PALETTES[paletteIdx % PALETTES.length]!;
  const f = FONTS[fontIdx % FONTS.length]!;
  const s = STYLES[styleIdx % STYLES.length]!;
  const h2 = p.hue2 ?? (p.hue + 40) % 360;
  return {
    bg: p.dark ? hsl(p.hue, Math.min(p.sat, 40), 8) : hsl(p.hue, Math.min(p.sat, 50), 98),
    fg: p.dark ? hsl(p.hue, 20, 96) : hsl(p.hue, 30, 12),
    muted: p.dark ? hsl(p.hue, 15, 68) : hsl(p.hue, 12, 42),
    accent: hsl(p.hue, p.sat, p.dark ? 60 : 48),
    accent2: hsl(h2, Math.max(p.sat, 40), p.dark ? 58 : 55),
    card: s.glass ? (p.dark ? "rgba(255,255,255,.08)" : "rgba(255,255,255,.6)") : p.dark ? hsl(p.hue, Math.min(p.sat, 35), 13) : "#ffffff",
    border: p.dark ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.1)",
    font: f.stack, radius: s.radius, btnRadius: s.btn, shadow: s.name === "Brutal" && p.dark ? "6px 6px 0 #fff" : s.shadow,
    cardBorder: s.name === "Brutal" && p.dark ? "3px solid #fff" : s.border, glass: !!s.glass, dark: p.dark,
  };
}

// ---------- Piezas pequeñas reutilizables ----------
const box = (t: Tokens, extra: CSSProperties = {}): CSSProperties => ({ background: t.card, borderRadius: t.radius, boxShadow: t.shadow, border: t.cardBorder, color: t.fg, backdropFilter: t.glass ? "blur(12px)" : undefined, ...extra });
const btn = (t: Tokens, solid = true, extra: CSSProperties = {}): CSSProperties => ({ display: "inline-block", padding: "12px 22px", borderRadius: t.btnRadius, fontWeight: 700, fontSize: 15, background: solid ? t.accent : "transparent", color: solid ? "#fff" : t.fg, border: solid ? "none" : `2px solid ${t.accent}`, ...extra });
const root = (t: Tokens, extra: CSSProperties = {}): CSSProperties => ({ width: "100%", height: "100%", background: t.bg, color: t.fg, fontFamily: t.font, boxSizing: "border-box", overflow: "hidden", ...extra });
const Line = ({ w, t, h = 10, op = 1 }: { w: string | number; t: Tokens; h?: number; op?: number }) => <div style={{ width: w, height: h, borderRadius: 99, background: t.muted, opacity: 0.35 * op }} />;
const Img = ({ t, h, r }: { t: Tokens; h: number | string; r?: number }) => <div style={{ height: h, borderRadius: r ?? t.radius, background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})`, opacity: 0.85 }} />;
const Logo = ({ t, label = "Brand" }: { t: Tokens; label?: string }) => <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 800, fontSize: 20 }}><span style={{ width: 28, height: 28, borderRadius: Math.min(t.radius, 9), background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})` }} />{label}</div>;
const H = ({ children, size = 40, style }: { children: ReactNode; size?: number; style?: CSSProperties }) => <div style={{ fontSize: size, fontWeight: 800, lineHeight: 1.1, letterSpacing: -0.5, ...style }}>{children}</div>;
const P = ({ children, t, size = 16, style }: { children: ReactNode; t: Tokens; size?: number; style?: CSSProperties }) => <div style={{ fontSize: size, color: t.muted, lineHeight: 1.5, ...style }}>{children}</div>;
const Ico = ({ name, size = 22, color, stroke = 2 }: { name: string | undefined; size?: number; color: string | undefined; stroke?: number }) => { const C = (icons as Record<string, typeof icons.Star>)[name ?? "Star"] ?? icons.Star; return <C size={size} color={color} strokeWidth={stroke} />; };
const row = (gap = 16, extra: CSSProperties = {}): CSSProperties => ({ display: "flex", gap, alignItems: "center", ...extra });
const grid = (cols: number, gap = 16): CSSProperties => ({ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, gap });

type Base = { name: string; w: number; h: number; level: DesignItem["level"]; r: (t: Tokens, text: string) => ReactNode };

// ---------- Secciones ----------
const SECTIONS: Base[] = [
  { name: "Navbar Simple", w: 768, h: 72, level: "Simple", r: (t) => <div style={root(t, { ...row(24), padding: "0 28px", justifyContent: "space-between", borderBottom: `1px solid ${t.border}` })}><Logo t={t} /><div style={row(22, { fontSize: 15, color: t.muted })}><span>Home</span><span>Features</span><span>Pricing</span><span>About</span></div><span style={btn(t, true, { padding: "9px 16px", fontSize: 14 })}>Sign up</span></div> },
  { name: "Navbar Centered", w: 768, h: 80, level: "Professional", r: (t) => <div style={root(t, { display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", padding: "0 28px" })}><div style={row(18, { fontSize: 14, color: t.muted })}><span>Shop</span><span>Stories</span></div><Logo t={t} /><div style={row(12, { justifyContent: "flex-end" })}><Ico name="Search" color={t.fg} /><Ico name="ShoppingBag" color={t.fg} /></div></div> },
  { name: "Hero Centered", w: 768, h: 420, level: "Simple", r: (t, x) => <div style={root(t, { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 48, gap: 18 })}><span style={{ fontSize: 13, fontWeight: 700, color: t.accent, letterSpacing: 2, textTransform: "uppercase" }}>New release</span><H size={46}>{x || "Build something people love"}</H><P t={t} size={18} style={{ maxWidth: 520 }}>A clean starting point for your next website. Fast, beautiful and ready for any device.</P><div style={row(12)}><span style={btn(t)}>Get started</span><span style={btn(t, false)}>Learn more</span></div></div> },
  { name: "Hero Split", w: 768, h: 420, level: "Professional", r: (t, x) => <div style={root(t, { display: "grid", gridTemplateColumns: "1.1fr 1fr", gap: 32, alignItems: "center", padding: 44 })}><div style={{ display: "grid", gap: 18 }}><H size={40}>{x || "Grow your business faster"}</H><P t={t}>Everything your team needs to launch, sell and scale in one place.</P><div style={row(12)}><span style={btn(t)}>Start free</span><span style={btn(t, false)}>Book a demo</span></div></div><Img t={t} h={300} /></div> },
  { name: "Hero Enterprise", w: 768, h: 480, level: "Enterprise", r: (t, x) => <div style={root(t, { padding: 44, display: "grid", gap: 26 })}><div style={{ display: "grid", gap: 14, textAlign: "center", justifyItems: "center" }}><span style={{ ...box(t), padding: "6px 14px", fontSize: 13 }}>Trusted by 4,000+ companies</span><H size={42}>{x || "The platform for modern enterprises"}</H><P t={t} style={{ maxWidth: 540 }}>Security, compliance and performance at global scale.</P><div style={row(12)}><span style={btn(t)}>Contact sales</span><span style={btn(t, false)}>See platform</span></div></div><div style={grid(4, 12)}>{["99.99% uptime", "SOC 2", "150 countries", "24/7 support"].map((s) => <div key={s} style={{ ...box(t), padding: 16, textAlign: "center", fontWeight: 700, fontSize: 14 }}>{s}</div>)}</div></div> },
  { name: "Features 3 Columns", w: 768, h: 340, level: "Simple", r: (t, x) => <div style={root(t, { padding: 40, display: "grid", gap: 26 })}><H size={30} style={{ textAlign: "center" }}>{x || "Why choose us"}</H><div style={grid(3, 18)}>{[["Zap", "Fast"], ["Shield", "Secure"], ["Heart", "Loved"]].map(([i, n]) => <div key={n} style={{ ...box(t), padding: 22, display: "grid", gap: 10 }}><span style={{ width: 44, height: 44, borderRadius: t.btnRadius === 999 ? 99 : 12, background: t.accent, display: "grid", placeItems: "center" }}><Ico name={i} color="#fff" /></span><b style={{ fontSize: 18 }}>{n}</b><P t={t} size={14}>Short description of this great feature.</P></div>)}</div></div> },
  { name: "Features List", w: 768, h: 380, level: "Professional", r: (t) => <div style={root(t, { padding: 40, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 28, alignItems: "center" })}><Img t={t} h={290} /><div style={{ display: "grid", gap: 16 }}><H size={30}>All you need</H>{["Unlimited projects", "Real-time analytics", "Team permissions", "Priority support"].map((s) => <div key={s} style={row(10)}><Ico name="CircleCheck" color={t.accent} />{s}</div>)}</div></div> },
  { name: "Pricing 3 Tiers", w: 768, h: 460, level: "Professional", r: (t) => <div style={root(t, { padding: 36, display: "grid", gap: 22 })}><H size={30} style={{ textAlign: "center" }}>Simple pricing</H><div style={grid(3, 14)}>{[["Starter", "$9"], ["Pro", "$29"], ["Business", "$79"]].map(([n, p], i) => <div key={n} style={{ ...box(t), padding: 22, display: "grid", gap: 12, outline: i === 1 ? `3px solid ${t.accent}` : undefined }}><b>{n}</b><div style={{ fontSize: 36, fontWeight: 800 }}>{p}<span style={{ fontSize: 14, color: t.muted }}>/mo</span></div>{["Projects", "Storage", "Support"].map((f) => <div key={f} style={row(8, { fontSize: 14 })}><Ico name="Check" size={16} color={t.accent} />{f}</div>)}<span style={btn(t, i === 1, { textAlign: "center" })}>Choose</span></div>)}</div></div> },
  { name: "Pricing Enterprise Table", w: 768, h: 400, level: "Enterprise", r: (t) => <div style={root(t, { padding: 36 })}><H size={28} style={{ marginBottom: 18 }}>Compare plans</H><div style={{ ...box(t), overflow: "hidden" }}>{[["Feature", "Team", "Enterprise"], ["SSO & SAML", "—", "✓"], ["Audit logs", "30 days", "Unlimited"], ["SLA", "99.9%", "99.99%"], ["Dedicated manager", "—", "✓"], ["Price", "$49", "Custom"]].map((r, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", padding: "14px 18px", borderTop: i ? `1px solid ${t.border}` : "none", fontWeight: i === 0 ? 800 : 400, fontSize: 15 }}>{r.map((c, j) => <span key={j} style={{ color: j && c === "✓" ? t.accent : undefined }}>{c}</span>)}</div>)}</div></div> },
  { name: "Testimonials", w: 768, h: 320, level: "Professional", r: (t) => <div style={root(t, { padding: 36, display: "grid", gap: 20 })}><H size={28} style={{ textAlign: "center" }}>What customers say</H><div style={grid(3, 14)}>{["Ana", "Luis", "Mia"].map((n) => <div key={n} style={{ ...box(t), padding: 20, display: "grid", gap: 12 }}><div style={{ color: t.accent }}>★★★★★</div><P t={t} size={14}>“Amazing product. It changed how our team works every day.”</P><div style={row(10)}><span style={{ width: 34, height: 34, borderRadius: 99, background: t.accent2 }} /><b style={{ fontSize: 14 }}>{n}</b></div></div>)}</div></div> },
  { name: "Single Quote", w: 768, h: 260, level: "Simple", r: (t, x) => <div style={root(t, { display: "grid", placeItems: "center", textAlign: "center", padding: 40 })}><div style={{ display: "grid", gap: 14, justifyItems: "center" }}><Ico name="Quote" size={36} color={t.accent} /><H size={26} style={{ fontWeight: 600, maxWidth: 560 }}>{x || "Design is not just what it looks like. Design is how it works."}</H><P t={t}>— Steve, Founder</P></div></div> },
  { name: "CTA Banner", w: 768, h: 200, level: "Simple", r: (t, x) => <div style={root(t, { padding: 24 })}><div style={{ height: "100%", borderRadius: t.radius, background: `linear-gradient(120deg, ${t.accent}, ${t.accent2})`, color: "#fff", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 36px" }}><H size={28}>{x || "Ready to start?"}</H><span style={{ ...btn(t), background: "#fff", color: t.accent }}>Get started</span></div></div> },
  { name: "Newsletter", w: 768, h: 220, level: "Simple", r: (t) => <div style={root(t, { display: "grid", placeItems: "center", padding: 32, textAlign: "center" })}><div style={{ display: "grid", gap: 14, justifyItems: "center" }}><H size={26}>Join our newsletter</H><P t={t}>One email a week. No spam.</P><div style={row(8)}><span style={{ ...box(t), padding: "12px 16px", width: 260, textAlign: "left", color: t.muted, fontSize: 14 }}>you@email.com</span><span style={btn(t)}>Subscribe</span></div></div></div> },
  { name: "Stats Row", w: 768, h: 170, level: "Professional", r: (t) => <div style={root(t, { ...grid(4, 12), padding: 28, alignItems: "center" })}>{[["12k", "Users"], ["98%", "Satisfaction"], ["140", "Countries"], ["24/7", "Support"]].map(([n, l]) => <div key={l} style={{ textAlign: "center" }}><div style={{ fontSize: 38, fontWeight: 800, color: t.accent }}>{n}</div><P t={t} size={14}>{l}</P></div>)}</div> },
  { name: "Logo Cloud", w: 768, h: 150, level: "Professional", r: (t) => <div style={root(t, { padding: 26, display: "grid", gap: 16, textAlign: "center" })}><P t={t} size={13}>TRUSTED BY TEAMS AT</P><div style={{ ...row(30), justifyContent: "center", opacity: 0.75 }}>{["Nova", "Pixel", "Orbit", "Vertex", "Flux"].map((n) => <b key={n} style={{ fontSize: 22 }}>{n}</b>)}</div></div> },
  { name: "Team Grid", w: 768, h: 330, level: "Professional", r: (t) => <div style={root(t, { padding: 36, display: "grid", gap: 20 })}><H size={28} style={{ textAlign: "center" }}>Meet the team</H><div style={grid(4, 14)}>{["Sara", "Diego", "Lena", "Omar"].map((n) => <div key={n} style={{ textAlign: "center", display: "grid", gap: 8, justifyItems: "center" }}><span style={{ width: 96, height: 96, borderRadius: t.btnRadius === 0 ? 0 : 99, background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})` }} /><b>{n}</b><P t={t} size={13}>Designer</P></div>)}</div></div> },
  { name: "FAQ", w: 768, h: 360, level: "Simple", r: (t) => <div style={root(t, { padding: 36, display: "grid", gap: 12 })}><H size={28}>Frequently asked questions</H>{["How does it work?", "Can I cancel anytime?", "Do you offer refunds?", "Is my data secure?"].map((q) => <div key={q} style={{ ...box(t), padding: "14px 18px", display: "flex", justifyContent: "space-between", fontWeight: 600 }}>{q}<Ico name="ChevronDown" color={t.muted} /></div>)}</div> },
  { name: "Contact Form", w: 768, h: 420, level: "Professional", r: (t) => <div style={root(t, { padding: 36, display: "grid", gridTemplateColumns: "1fr 1.2fr", gap: 28 })}><div style={{ display: "grid", gap: 14, alignContent: "start" }}><H size={30}>Get in touch</H><P t={t}>We reply within one business day.</P>{[["Mail", "hello@brand.com"], ["Phone", "+1 555 0100"], ["MapPin", "Lima, Peru"]].map(([i, v]) => <div key={v} style={row(10)}><Ico name={i} color={t.accent} />{v}</div>)}</div><div style={{ ...box(t), padding: 22, display: "grid", gap: 12 }}>{["Name", "Email", "Message"].map((f) => <div key={f} style={{ border: `1px solid ${t.border}`, borderRadius: Math.min(t.radius, 10), padding: f === "Message" ? "12px 14px 60px" : "12px 14px", color: t.muted, fontSize: 14 }}>{f}</div>)}<span style={btn(t, true, { textAlign: "center" })}>Send message</span></div></div> },
  { name: "Footer Simple", w: 768, h: 110, level: "Simple", r: (t) => <div style={root(t, { ...row(20), justifyContent: "space-between", padding: "0 28px", borderTop: `1px solid ${t.border}` })}><Logo t={t} /><P t={t} size={14}>© 2026 Brand. All rights reserved.</P><div style={row(12)}>{["Twitter", "Instagram", "Github"].map((i) => <Ico key={i} name={i} color={t.muted} />)}</div></div> },
  { name: "Footer Enterprise", w: 768, h: 280, level: "Enterprise", r: (t) => <div style={root(t, { padding: 36, display: "grid", gap: 24 })}><div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr 1fr", gap: 20 }}><div style={{ display: "grid", gap: 10, alignContent: "start" }}><Logo t={t} /><P t={t} size={13}>Enterprise-grade tools for teams everywhere.</P></div>{[["Product", "Platform", "Security", "Pricing"], ["Company", "About", "Careers", "Press"], ["Legal", "Privacy", "Terms", "Cookies"]].map(([h, ...l]) => <div key={h} style={{ display: "grid", gap: 8, alignContent: "start", fontSize: 14 }}><b>{h}</b>{l.map((x) => <span key={x} style={{ color: t.muted }}>{x}</span>)}</div>)}</div><div style={{ borderTop: `1px solid ${t.border}`, paddingTop: 16, display: "flex", justifyContent: "space-between" }}><P t={t} size={13}>© 2026 Brand Inc.</P><P t={t} size={13}>ISO 27001 · SOC 2 · GDPR</P></div></div> },
  { name: "Gallery Grid", w: 768, h: 400, level: "Simple", r: (t) => <div style={root(t, { padding: 24, display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gridTemplateRows: "1fr 1fr", gap: 12 })}><div style={{ gridRow: "span 2" }}><Img t={t} h="100%" /></div><Img t={t} h="100%" /><Img t={t} h="100%" /><div style={{ gridColumn: "span 2" }}><Img t={t} h="100%" /></div></div> },
  { name: "Blog Cards", w: 768, h: 380, level: "Professional", r: (t) => <div style={root(t, { padding: 32, display: "grid", gap: 18 })}><H size={28}>Latest articles</H><div style={grid(3, 14)}>{["Design tips", "Grow online", "Launch day"].map((n) => <div key={n} style={{ ...box(t), overflow: "hidden" }}><Img t={t} h={120} r={0} /><div style={{ padding: 14, display: "grid", gap: 8 }}><P t={t} size={12}>MAY 12 · 4 MIN</P><b>{n}</b><Line w="80%" t={t} /></div></div>)}</div></div> },
  { name: "Timeline", w: 768, h: 360, level: "Professional", r: (t) => <div style={root(t, { padding: 36, display: "grid", gap: 16 })}><H size={28}>Our journey</H>{["2019 · Founded", "2021 · 1M users", "2024 · Global launch", "2026 · Today"].map((s) => <div key={s} style={row(14)}><span style={{ width: 14, height: 14, borderRadius: 99, background: t.accent, boxShadow: `0 0 0 6px ${t.accent}33` }} /><b>{s}</b></div>)}</div> },
  { name: "How It Works", w: 768, h: 300, level: "Simple", r: (t) => <div style={root(t, { padding: 36, display: "grid", gap: 22 })}><H size={28} style={{ textAlign: "center" }}>How it works</H><div style={grid(3, 16)}>{["Sign up", "Customize", "Launch"].map((s, i) => <div key={s} style={{ textAlign: "center", display: "grid", gap: 10, justifyItems: "center" }}><span style={{ width: 54, height: 54, borderRadius: 99, background: t.accent, color: "#fff", display: "grid", placeItems: "center", fontSize: 22, fontWeight: 800 }}>{i + 1}</span><b>{s}</b><P t={t} size={14}>Quick and easy step.</P></div>)}</div></div> },
  { name: "Login Card", w: 420, h: 440, level: "Professional", r: (t) => <div style={root(t, { padding: 28, display: "grid", placeItems: "center" })}><div style={{ ...box(t), width: "100%", padding: 26, display: "grid", gap: 14 }}><Logo t={t} /><H size={24}>Welcome back</H>{["Email", "Password"].map((f) => <div key={f} style={{ border: `1px solid ${t.border}`, borderRadius: Math.min(t.radius, 10), padding: "12px 14px", color: t.muted, fontSize: 14 }}>{f}</div>)}<span style={btn(t, true, { textAlign: "center" })}>Sign in</span><P t={t} size={13} style={{ textAlign: "center" }}>No account? Create one</P></div></div> },
  { name: "Dashboard Header", w: 768, h: 260, level: "Enterprise", r: (t) => <div style={root(t, { padding: 26, display: "grid", gap: 16 })}><div style={{ display: "flex", justifyContent: "space-between" }}><H size={24}>Overview</H><span style={btn(t, true, { padding: "8px 14px", fontSize: 13 })}>Export</span></div><div style={grid(4, 12)}>{[["Revenue", "$48.2k", "+12%"], ["Orders", "1,284", "+8%"], ["Visitors", "32k", "+21%"], ["Churn", "1.2%", "-3%"]].map(([l, v, d]) => <div key={l} style={{ ...box(t), padding: 16, display: "grid", gap: 6 }}><P t={t} size={13}>{l}</P><b style={{ fontSize: 24 }}>{v}</b><span style={{ color: t.accent, fontSize: 13, fontWeight: 700 }}>{d}</span></div>)}</div><div style={{ ...box(t), height: 70, display: "flex", alignItems: "flex-end", gap: 6, padding: 10 }}>{[30, 50, 40, 70, 55, 85, 65, 90, 75, 100, 80, 95].map((v, i) => <span key={i} style={{ flex: 1, height: `${v}%`, background: t.accent, borderRadius: 3, opacity: 0.4 + v / 170 }} />)}</div></div> },
  { name: "Product Cards", w: 768, h: 360, level: "Professional", r: (t) => <div style={root(t, { padding: 28, ...grid(3, 14) })}>{["Sneaker", "Backpack", "Watch"].map((n, i) => <div key={n} style={{ ...box(t), padding: 12, display: "grid", gap: 10, alignContent: "start" }}><Img t={t} h={170} /><b>{n}</b><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><b style={{ color: t.accent }}>${49 + i * 30}</b><span style={btn(t, true, { padding: "7px 12px", fontSize: 13 })}>Add</span></div></div>)}</div> },
  { name: "Announcement Bar", w: 768, h: 48, level: "Simple", r: (t, x) => <div style={root(t, { background: t.accent, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, fontSize: 14, fontWeight: 600 })}><Ico name="Sparkles" size={16} color="#fff" />{x || "Free shipping on orders over $50"}</div> },
  { name: "Comparison", w: 768, h: 320, level: "Enterprise", r: (t) => <div style={root(t, { padding: 32, ...grid(2, 16) })}>{[["Before", "X", t.muted], ["After", "Check", t.accent]].map(([h, i, c]) => <div key={h} style={{ ...box(t), padding: 22, display: "grid", gap: 12, alignContent: "start" }}><H size={22}>{h}</H>{["Manual work", "Slow reports", "Scattered data"].map((s) => <div key={s} style={row(10)}><Ico name={i} color={c} />{s}</div>)}</div>)}</div> },
  { name: "Video Hero", w: 768, h: 420, level: "Professional", r: (t, x) => <div style={root(t, { position: "relative", background: `linear-gradient(160deg, ${t.accent2}, ${t.accent})`, color: "#fff", display: "grid", placeItems: "center", textAlign: "center" })}><div style={{ display: "grid", gap: 18, justifyItems: "center" }}><span style={{ width: 80, height: 80, borderRadius: 99, background: "rgba(255,255,255,.25)", display: "grid", placeItems: "center" }}><Ico name="Play" size={34} color="#fff" /></span><H size={40}>{x || "Watch the story"}</H></div></div> },
];

// ---------- Interfaces ----------
const INTERFACES: Base[] = [
  { name: "Primary Button", w: 200, h: 60, level: "Simple", r: (t, x) => <div style={{ ...root(t, { background: "transparent" }), display: "grid", placeItems: "center" }}><span style={btn(t)}>{x || "Get started"}</span></div> },
  { name: "Outline Button", w: 200, h: 60, level: "Simple", r: (t, x) => <div style={{ ...root(t, { background: "transparent" }), display: "grid", placeItems: "center" }}><span style={btn(t, false)}>{x || "Learn more"}</span></div> },
  { name: "Button Group", w: 340, h: 64, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", ...row(0), justifyContent: "center" })}>{["Day", "Week", "Month"].map((s, i) => <span key={s} style={{ padding: "10px 18px", background: i === 1 ? t.accent : t.card, color: i === 1 ? "#fff" : t.fg, border: `1px solid ${t.border}`, fontWeight: 600, borderRadius: i === 0 ? `${t.btnRadius}px 0 0 ${t.btnRadius}px` : i === 2 ? `0 ${t.btnRadius}px ${t.btnRadius}px 0` : 0 }}>{s}</span>)}</div> },
  { name: "Input Field", w: 320, h: 90, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", display: "grid", gap: 6, padding: 8 })}><b style={{ fontSize: 13 }}>Email</b><div style={{ ...box(t, { boxShadow: "none" }), border: `1px solid ${t.border}`, padding: "12px 14px", color: t.muted, fontSize: 14 }}>you@example.com</div></div> },
  { name: "Search Bar", w: 400, h: 64, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", padding: 6 })}><div style={{ ...box(t), ...row(10), padding: "12px 16px", borderRadius: t.btnRadius === 999 ? 999 : t.radius }}><Ico name="Search" size={18} color={t.muted} /><span style={{ color: t.muted, fontSize: 15 }}>Search anything…</span></div></div> },
  { name: "Toggle Switch", w: 220, h: 60, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", ...row(12), justifyContent: "center" })}><span style={{ width: 52, height: 30, borderRadius: 99, background: t.accent, position: "relative" }}><span style={{ position: "absolute", right: 3, top: 3, width: 24, height: 24, borderRadius: 99, background: "#fff" }} /></span><b>Notifications</b></div> },
  { name: "Checkbox List", w: 260, h: 150, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", display: "grid", gap: 10, padding: 12 })}>{["Design", "Develop", "Launch"].map((s, i) => <div key={s} style={row(10)}><span style={{ width: 20, height: 20, borderRadius: Math.min(t.radius, 6), background: i < 2 ? t.accent : "transparent", border: `2px solid ${t.accent}`, display: "grid", placeItems: "center" }}>{i < 2 && <Ico name="Check" size={14} color="#fff" stroke={3} />}</span>{s}</div>)}</div> },
  { name: "Badge Set", w: 360, h: 60, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", ...row(8), justifyContent: "center" })}>{["New", "Popular", "Sale", "Beta"].map((s, i) => <span key={s} style={{ padding: "5px 12px", borderRadius: t.btnRadius === 0 ? 0 : 99, fontSize: 13, fontWeight: 700, background: i % 2 ? `${t.accent2}` : t.accent, color: "#fff" }}>{s}</span>)}</div> },
  { name: "Avatar Stack", w: 240, h: 70, level: "Professional", r: (t) => <div style={root(t, { background: "transparent", ...row(0), justifyContent: "center" })}>{[0, 1, 2, 3].map((i) => <span key={i} style={{ width: 46, height: 46, marginLeft: i ? -14 : 0, borderRadius: 99, border: `3px solid ${t.bg}`, background: i % 2 ? t.accent2 : t.accent }} />)}<span style={{ marginLeft: 10, fontWeight: 700 }}>+12</span></div> },
  { name: "Progress Bar", w: 340, h: 70, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", display: "grid", gap: 8, padding: 12 })}><div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, fontWeight: 600 }}><span>Uploading</span><span>72%</span></div><div style={{ height: 10, borderRadius: 99, background: t.border }}><div style={{ width: "72%", height: "100%", borderRadius: 99, background: `linear-gradient(90deg, ${t.accent}, ${t.accent2})` }} /></div></div> },
  { name: "Basic Card", w: 300, h: 300, level: "Simple", r: (t, x) => <div style={root(t, { background: "transparent", padding: 8 })}><div style={{ ...box(t), height: "100%", overflow: "hidden", display: "grid", gridTemplateRows: "150px auto" }}><Img t={t} h={150} r={0} /><div style={{ padding: 16, display: "grid", gap: 8, alignContent: "start" }}><b style={{ fontSize: 18 }}>{x || "Card title"}</b><P t={t} size={14}>Some text that describes this card.</P></div></div></div> },
  { name: "Profile Card", w: 300, h: 320, level: "Professional", r: (t) => <div style={root(t, { background: "transparent", padding: 8 })}><div style={{ ...box(t), height: "100%", display: "grid", justifyItems: "center", alignContent: "center", gap: 10, textAlign: "center", padding: 18 }}><span style={{ width: 90, height: 90, borderRadius: 99, background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})` }} /><b style={{ fontSize: 19 }}>Valeria Ruiz</b><P t={t} size={14}>Product Designer</P><span style={btn(t, true, { padding: "8px 18px", fontSize: 14 })}>Follow</span></div></div> },
  { name: "Notification Toast", w: 360, h: 90, level: "Professional", r: (t) => <div style={root(t, { background: "transparent", padding: 6 })}><div style={{ ...box(t), ...row(12), padding: 14 }}><span style={{ width: 38, height: 38, borderRadius: 99, background: `${t.accent}22`, display: "grid", placeItems: "center" }}><Ico name="Bell" size={18} color={t.accent} /></span><div><b style={{ fontSize: 14 }}>New message</b><P t={t} size={13}>You have 3 unread notifications</P></div></div></div> },
  { name: "Modal Dialog", w: 400, h: 260, level: "Professional", r: (t) => <div style={root(t, { background: "rgba(0,0,0,.35)", display: "grid", placeItems: "center", padding: 20 })}><div style={{ ...box(t, { background: t.dark ? t.card : "#fff" }), padding: 22, display: "grid", gap: 12, width: "100%" }}><b style={{ fontSize: 18 }}>Delete project?</b><P t={t} size={14}>This action cannot be undone.</P><div style={{ ...row(8), justifyContent: "flex-end" }}><span style={btn(t, false, { padding: "8px 14px", fontSize: 14 })}>Cancel</span><span style={btn(t, true, { padding: "8px 14px", fontSize: 14, background: "#e11d48" })}>Delete</span></div></div></div> },
  { name: "Tabs", w: 400, h: 70, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", ...row(22), borderBottom: `1px solid ${t.border}`, padding: "0 12px" })}>{["Overview", "Activity", "Settings"].map((s, i) => <span key={s} style={{ padding: "18px 0", fontWeight: 600, color: i === 0 ? t.accent : t.muted, borderBottom: i === 0 ? `3px solid ${t.accent}` : "3px solid transparent" }}>{s}</span>)}</div> },
  { name: "Breadcrumbs", w: 360, h: 50, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", ...row(8), fontSize: 14, color: t.muted, padding: "0 10px" })}><span>Home</span><Ico name="ChevronRight" size={14} color={t.muted} /><span>Products</span><Ico name="ChevronRight" size={14} color={t.muted} /><b style={{ color: t.fg }}>Shoes</b></div> },
  { name: "Pagination", w: 320, h: 60, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", ...row(6), justifyContent: "center" })}>{["‹", "1", "2", "3", "…", "9", "›"].map((s, i) => <span key={i} style={{ minWidth: 34, height: 34, display: "grid", placeItems: "center", borderRadius: Math.min(t.btnRadius, 10), background: s === "2" ? t.accent : t.card, color: s === "2" ? "#fff" : t.fg, border: `1px solid ${t.border}`, fontWeight: 600, fontSize: 14 }}>{s}</span>)}</div> },
  { name: "Dropdown Menu", w: 240, h: 230, level: "Professional", r: (t) => <div style={root(t, { background: "transparent", padding: 8 })}><div style={{ ...box(t), padding: 6 }}>{[["User", "Profile"], ["Settings", "Settings"], ["CreditCard", "Billing"], ["LogOut", "Log out"]].map(([i, s], k) => <div key={s} style={{ ...row(10), padding: "10px 12px", borderRadius: Math.min(t.radius, 8), background: k === 0 ? `${t.accent}1f` : "transparent", fontSize: 14 }}><Ico name={i} size={16} color={t.muted} />{s}</div>)}</div></div> },
  { name: "Rating Stars", w: 220, h: 50, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", ...row(4), justifyContent: "center" })}>{[0, 1, 2, 3, 4].map((i) => <Ico key={i} name="Star" size={28} color={i < 4 ? t.accent : t.muted} />)}</div> },
  { name: "Chip Tags", w: 360, h: 80, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", display: "flex", flexWrap: "wrap", gap: 8, padding: 10, alignContent: "center" })}>{["React", "Design", "Web", "Mobile", "AI"].map((s) => <span key={s} style={{ ...row(6), padding: "6px 12px", borderRadius: 99, border: `1px solid ${t.border}`, background: t.card, fontSize: 13 }}>{s}<Ico name="X" size={12} color={t.muted} /></span>)}</div> },
  { name: "Tooltip", w: 220, h: 100, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", display: "grid", justifyItems: "center", alignContent: "center", gap: 6 })}><span style={{ background: t.fg, color: t.bg, padding: "6px 12px", borderRadius: 8, fontSize: 13 }}>Copied to clipboard</span><span style={btn(t, true, { padding: "8px 16px", fontSize: 14 })}>Copy</span></div> },
  { name: "Stepper", w: 420, h: 80, level: "Professional", r: (t) => <div style={root(t, { background: "transparent", ...row(0), padding: "0 14px" })}>{["Cart", "Shipping", "Payment"].map((s, i) => <div key={s} style={{ ...row(8), flex: 1 }}><span style={{ width: 30, height: 30, borderRadius: 99, display: "grid", placeItems: "center", background: i < 2 ? t.accent : t.border, color: "#fff", fontWeight: 700, fontSize: 13 }}>{i + 1}</span><span style={{ fontSize: 14, fontWeight: 600 }}>{s}</span>{i < 2 && <span style={{ flex: 1, height: 2, background: i < 1 ? t.accent : t.border, marginRight: 8 }} />}</div>)}</div> },
  { name: "Range Slider", w: 320, h: 60, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", display: "grid", alignItems: "center", padding: "0 16px" })}><div style={{ height: 6, borderRadius: 99, background: t.border, position: "relative" }}><div style={{ width: "60%", height: "100%", borderRadius: 99, background: t.accent }} /><span style={{ position: "absolute", left: "60%", top: -8, width: 22, height: 22, marginLeft: -11, borderRadius: 99, background: "#fff", border: `3px solid ${t.accent}` }} /></div></div> },
  { name: "Price Tag", w: 220, h: 120, level: "Simple", r: (t) => <div style={root(t, { background: "transparent", padding: 8 })}><div style={{ ...box(t), height: "100%", display: "grid", placeItems: "center", textAlign: "center" }}><div><P t={t} size={13}>Only</P><div style={{ fontSize: 40, fontWeight: 800, color: t.accent }}>$19.99</div></div></div></div> },
  { name: "Chat Bubbles", w: 340, h: 200, level: "Professional", r: (t) => <div style={root(t, { background: "transparent", display: "grid", gap: 10, padding: 12, alignContent: "center" })}><span style={{ justifySelf: "start", background: t.card, border: `1px solid ${t.border}`, padding: "10px 14px", borderRadius: 16, fontSize: 14 }}>Hi! How can I help?</span><span style={{ justifySelf: "end", background: t.accent, color: "#fff", padding: "10px 14px", borderRadius: 16, fontSize: 14 }}>I want a new website</span><span style={{ justifySelf: "start", background: t.card, border: `1px solid ${t.border}`, padding: "10px 14px", borderRadius: 16, fontSize: 14 }}>Great, let's start ✨</span></div> },
  { name: "Mini Calendar", w: 300, h: 300, level: "Professional", r: (t) => <div style={root(t, { background: "transparent", padding: 8 })}><div style={{ ...box(t), padding: 14, height: "100%", boxSizing: "border-box" }}><b>December 2026</b><div style={{ ...grid(7, 4), marginTop: 10, fontSize: 12, textAlign: "center" }}>{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} style={{ color: t.muted }}>{d}</span>)}{Array.from({ length: 31 }, (_, i) => <span key={i} style={{ padding: "5px 0", borderRadius: 6, background: i === 24 ? t.accent : "transparent", color: i === 24 ? "#fff" : t.fg }}>{i + 1}</span>)}</div></div></div> },
  { name: "Bar Chart", w: 360, h: 220, level: "Enterprise", r: (t) => <div style={root(t, { background: "transparent", padding: 8 })}><div style={{ ...box(t), height: "100%", boxSizing: "border-box", padding: 16, display: "grid", gridTemplateRows: "auto 1fr", gap: 10 }}><b>Monthly sales</b><div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>{[40, 65, 50, 80, 60, 95, 75].map((v, i) => <span key={i} style={{ flex: 1, height: `${v}%`, borderRadius: `${Math.min(t.radius, 6)}px ${Math.min(t.radius, 6)}px 0 0`, background: i === 5 ? t.accent : `${t.accent}66` }} />)}</div></div></div> },
  { name: "Donut Chart", w: 240, h: 240, level: "Enterprise", r: (t) => <div style={root(t, { background: "transparent", display: "grid", placeItems: "center" })}><div style={{ width: 180, height: 180, borderRadius: 99, background: `conic-gradient(${t.accent} 0 62%, ${t.accent2} 62% 84%, ${t.border} 84% 100%)`, display: "grid", placeItems: "center" }}><div style={{ width: 120, height: 120, borderRadius: 99, background: t.bg, display: "grid", placeItems: "center", fontSize: 28, fontWeight: 800 }}>62%</div></div></div> },
  { name: "KPI Card", w: 260, h: 140, level: "Enterprise", r: (t) => <div style={root(t, { background: "transparent", padding: 8 })}><div style={{ ...box(t), height: "100%", boxSizing: "border-box", padding: 16, display: "grid", gap: 6 }}><div style={{ display: "flex", justifyContent: "space-between" }}><P t={t} size={13}>Revenue</P><Ico name="TrendingUp" size={18} color={t.accent} /></div><b style={{ fontSize: 30 }}>$84,320</b><span style={{ color: t.accent, fontSize: 13, fontWeight: 700 }}>+18.2% vs last month</span></div></div> },
  { name: "Data Table", w: 520, h: 260, level: "Enterprise", r: (t) => <div style={root(t, { background: "transparent", padding: 8 })}><div style={{ ...box(t), overflow: "hidden" }}>{[["Customer", "Status", "Amount"], ["Acme Inc.", "Paid", "$1,200"], ["Globex", "Pending", "$860"], ["Initech", "Paid", "$2,430"], ["Umbrella", "Overdue", "$310"]].map((r, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", padding: "12px 16px", borderTop: i ? `1px solid ${t.border}` : "none", fontSize: 14, fontWeight: i ? 400 : 700, background: i ? "transparent" : `${t.accent}14` }}>{r.map((c, j) => <span key={j} style={{ color: j === 1 && i ? (c === "Paid" ? t.accent : c === "Overdue" ? "#e11d48" : t.muted) : undefined }}>{c}</span>)}</div>)}</div></div> },
];

// ---------- Bloques ----------
const BLOCKS: Base[] = [
  { name: "Rectangle", w: 300, h: 180, level: "Simple", r: (t) => <div style={{ width: "100%", height: "100%", background: t.accent, borderRadius: t.radius, boxShadow: t.shadow }} /> },
  { name: "Circle", w: 200, h: 200, level: "Simple", r: (t) => <div style={{ width: "100%", height: "100%", background: t.accent, borderRadius: "50%" }} /> },
  { name: "Card Box", w: 300, h: 200, level: "Simple", r: (t) => <div style={{ ...box(t), width: "100%", height: "100%", boxSizing: "border-box" }} /> },
  { name: "Divider Line", w: 600, h: 20, level: "Simple", r: (t) => <div style={{ width: "100%", height: "100%", display: "grid", alignItems: "center" }}><div style={{ height: 2, background: t.border }} /></div> },
  { name: "Gradient Panel", w: 400, h: 240, level: "Professional", r: (t) => <div style={{ width: "100%", height: "100%", borderRadius: t.radius, background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})` }} /> },
  { name: "Image Placeholder", w: 320, h: 220, level: "Simple", r: (t) => <div style={{ width: "100%", height: "100%", borderRadius: t.radius, background: t.card, border: `2px dashed ${t.muted}`, display: "grid", placeItems: "center", boxSizing: "border-box" }}><Ico name="Image" size={40} color={t.muted} /></div> },
  { name: "Blob", w: 260, h: 240, level: "Professional", r: (t) => <div style={{ width: "100%", height: "100%", background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})`, borderRadius: "42% 58% 63% 37% / 41% 44% 56% 59%" }} /> },
  { name: "Triangle", w: 220, h: 200, level: "Simple", r: (t) => <div style={{ width: "100%", height: "100%", background: t.accent, clipPath: "polygon(50% 0, 100% 100%, 0 100%)" }} /> },
  { name: "Star Shape", w: 220, h: 220, level: "Simple", r: (t) => <div style={{ width: "100%", height: "100%", background: t.accent, clipPath: "polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)" }} /> },
  { name: "Ring", w: 200, h: 200, level: "Simple", r: (t) => <div style={{ width: "100%", height: "100%", borderRadius: "50%", border: `14px solid ${t.accent}`, boxSizing: "border-box" }} /> },
  { name: "Dotted Grid", w: 300, h: 200, level: "Professional", r: (t) => <div style={{ width: "100%", height: "100%", backgroundImage: `radial-gradient(${t.accent} 2px, transparent 2px)`, backgroundSize: "18px 18px" }} /> },
  { name: "Wave", w: 768, h: 120, level: "Professional", r: (t) => <svg viewBox="0 0 768 120" preserveAspectRatio="none" width="100%" height="100%"><path d="M0 60 C 128 0, 256 120, 384 60 S 640 0, 768 60 V120 H0 Z" fill={t.accent} /></svg> },
  { name: "Arrow", w: 240, h: 90, level: "Simple", r: (t) => <div style={{ width: "100%", height: "100%", background: t.accent, clipPath: "polygon(0 30%, 70% 30%, 70% 0, 100% 50%, 70% 100%, 70% 70%, 0 70%)" }} /> },
  { name: "Frame", w: 320, h: 220, level: "Simple", r: (t) => <div style={{ width: "100%", height: "100%", border: `6px solid ${t.accent}`, borderRadius: t.radius, boxSizing: "border-box" }} /> },
  { name: "Pill Shape", w: 260, h: 80, level: "Simple", r: (t) => <div style={{ width: "100%", height: "100%", borderRadius: 999, background: t.accent2 }} /> },
];

// ---------- Pro: extremadamente profesionales (14 bases × 50 = 700 objetos) ----------
export const PRO_COUNT = 700;
const PRO_VARIANTS = 50;
const PRO: Base[] = [
  { name: "Aurora Hero", w: 768, h: 480, level: "Pro", r: (t, x) => <div style={root(t, { position: "relative", background: "#05050c", color: "#fff", display: "grid", placeItems: "center", textAlign: "center" })}><div className="dpd-aurora" style={{ position: "absolute", inset: "-30%", background: `radial-gradient(40% 40% at 30% 30%, ${t.accent}, transparent), radial-gradient(40% 40% at 70% 60%, ${t.accent2}, transparent), radial-gradient(30% 30% at 50% 80%, #7c3aed, transparent)`, filter: "blur(40px)", opacity: 0.9 }} /><div style={{ position: "relative", display: "grid", gap: 18, justifyItems: "center", padding: 40 }}><span style={{ padding: "6px 14px", borderRadius: 99, border: "1px solid rgba(255,255,255,.3)", background: "rgba(255,255,255,.08)", fontSize: 13, backdropFilter: "blur(10px)" }}>✦ Introducing v2.0</span><H size={54} style={{ background: "linear-gradient(180deg,#fff,rgba(255,255,255,.6))", WebkitBackgroundClip: "text", color: "transparent" }}>{x || "The future of the web, today"}</H><P t={t} size={18} style={{ color: "rgba(255,255,255,.75)", maxWidth: 520 }}>Breathtaking experiences, engineered for performance.</P><div style={row(12)}><span style={{ ...btn(t), background: "#fff", color: "#000", boxShadow: `0 0 40px ${t.accent}` }}>Start building</span><span style={{ ...btn(t, false), color: "#fff", borderColor: "rgba(255,255,255,.4)" }}>Watch demo</span></div></div></div> },
  { name: "Glass Dashboard", w: 768, h: 460, level: "Pro", r: (t) => <div style={root(t, { background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})`, padding: 28, display: "grid", gridTemplateColumns: "160px 1fr", gap: 16 })}>{[0, 1].map((k) => <div key={k} style={{ background: "rgba(255,255,255,.16)", border: "1px solid rgba(255,255,255,.35)", borderRadius: 22, backdropFilter: "blur(16px)", color: "#fff", padding: 18, display: "grid", gap: 12, alignContent: "start" }}>{k === 0 ? ["Home", "BarChart3", "Users", "Settings"].map((i) => <div key={i} style={row(10)}><Ico name={i} size={18} color="#fff" /><span style={{ fontSize: 14 }}>{i === "BarChart3" ? "Analytics" : i}</span></div>) : <><b style={{ fontSize: 22 }}>Good morning ✦</b><div style={grid(3, 10)}>{["$92k", "8,410", "4.9★"].map((v) => <div key={v} style={{ background: "rgba(255,255,255,.18)", borderRadius: 16, padding: 14, fontSize: 24, fontWeight: 800 }}>{v}</div>)}</div><div style={{ height: 180, display: "flex", alignItems: "flex-end", gap: 8 }}>{[45, 60, 52, 78, 66, 92, 84, 100].map((v, i) => <span key={i} style={{ flex: 1, height: `${v}%`, borderRadius: 10, background: "rgba(255,255,255,.75)" }} />)}</div></>}</div>)}</div> },
  { name: "Neon Pricing", w: 768, h: 460, level: "Pro", r: (t) => <div style={root(t, { background: "#07070d", color: "#fff", padding: 32, display: "grid", gap: 20 })}><H size={34} style={{ textAlign: "center", textShadow: `0 0 18px ${t.accent}` }}>Pricing that glows</H><div style={grid(3, 16)}>{["Basic", "Ultra", "Infinity"].map((n, i) => <div key={n} style={{ borderRadius: 20, padding: 22, border: `1px solid ${i === 1 ? t.accent : "rgba(255,255,255,.15)"}`, boxShadow: i === 1 ? `0 0 30px ${t.accent}, inset 0 0 30px ${t.accent}55` : "none", background: "rgba(255,255,255,.03)", display: "grid", gap: 12 }}><b style={{ color: i === 1 ? t.accent : "#fff" }}>{n}</b><div style={{ fontSize: 40, fontWeight: 800 }}>${[19, 49, 99][i]}</div>{["Unlimited", "Priority", "AI tools"].map((f) => <div key={f} style={row(8, { fontSize: 14 })}><Ico name="Sparkle" size={14} color={t.accent} />{f}</div>)}<span style={{ ...btn(t), textAlign: "center", boxShadow: `0 0 20px ${t.accent}` }}>Choose</span></div>)}</div></div> },
  { name: "Holographic Card", w: 360, h: 460, level: "Pro", r: (t) => <div style={root(t, { background: "transparent", display: "grid", placeItems: "center", padding: 16 })}><div className="dpd-holo" style={{ width: "100%", height: "100%", borderRadius: 28, padding: 3, background: `linear-gradient(120deg, ${t.accent}, #f0abfc, ${t.accent2}, #67e8f9, ${t.accent})`, backgroundSize: "300% 300%" }}><div style={{ height: "100%", borderRadius: 25, background: "#0b0b14", color: "#fff", padding: 24, display: "grid", alignContent: "space-between" }}><Logo t={t} label="HOLO" /><div><div style={{ fontFamily: "ui-monospace, monospace", fontSize: 22, letterSpacing: 3 }}>4242 •••• •••• 2026</div><P t={t} style={{ color: "rgba(255,255,255,.6)" }}>Premium member</P></div></div></div></div> },
  { name: "Bento Grid", w: 768, h: 520, level: "Pro", r: (t) => <div style={root(t, { padding: 24, display: "grid", gridTemplateColumns: "repeat(4,1fr)", gridTemplateRows: "repeat(3,1fr)", gap: 14 })}>{[["span 2", "span 2", "Lightning fast", "Zap"], ["span 2", "span 1", "Secure", "Lock"], ["span 1", "span 1", "AI", "Brain"], ["span 1", "span 2", "Global", "Globe"], ["span 2", "span 1", "Analytics", "ChartLine"], ["span 1", "span 1", "Teams", "Users"]].map(([c, r, n, i], k) => <div key={n} style={{ gridColumn: c, gridRow: r, borderRadius: 24, padding: 18, display: "grid", alignContent: "space-between", background: k === 0 ? `linear-gradient(135deg, ${t.accent}, ${t.accent2})` : t.card, color: k === 0 ? "#fff" : t.fg, border: `1px solid ${t.border}`, boxShadow: "0 20px 40px rgba(0,0,0,.08)" }}><Ico name={i} size={k === 0 ? 40 : 26} color={k === 0 ? "#fff" : t.accent} /><b style={{ fontSize: k === 0 ? 30 : 17 }}>{n}</b></div>)}</div> },
  { name: "Spotlight CTA", w: 768, h: 300, level: "Pro", r: (t, x) => <div style={root(t, { background: "#000", color: "#fff", display: "grid", placeItems: "center", textAlign: "center", position: "relative" })}><div style={{ position: "absolute", inset: 0, background: `radial-gradient(50% 80% at 50% 0%, ${t.accent}aa, transparent 70%)` }} /><div style={{ position: "relative", display: "grid", gap: 16, justifyItems: "center" }}><H size={40}>{x || "Ship your best work"}</H><span className="dpd-pulse" style={{ ...btn(t), background: "#fff", color: "#000", boxShadow: `0 0 0 8px ${t.accent}44, 0 0 60px ${t.accent}` }}>Get early access →</span></div></div> },
  { name: "Cyber Stats", w: 768, h: 220, level: "Pro", r: (t) => <div style={root(t, { background: "#020617", color: "#e2e8f0", padding: 24, ...grid(4, 12), fontFamily: "ui-monospace, monospace" })}>{[["LATENCY", "4ms"], ["UPTIME", "99.999%"], ["NODES", "1,024"], ["THREATS", "0"]].map(([l, v]) => <div key={l} style={{ border: `1px solid ${t.accent}`, borderRadius: 4, padding: 16, display: "grid", gap: 8, boxShadow: `inset 0 0 24px ${t.accent}33`, background: `repeating-linear-gradient(0deg, transparent 0 3px, ${t.accent}10 3px 4px)` }}><span style={{ fontSize: 11, color: t.accent, letterSpacing: 2 }}>{l}</span><b style={{ fontSize: 30, textShadow: `0 0 12px ${t.accent}` }}>{v}</b></div>)}</div> },
  { name: "Luxury Footer", w: 768, h: 300, level: "Pro", r: (t) => <div style={root(t, { background: "#0c0a09", color: "#e7e5e4", padding: 40, display: "grid", gap: 26, fontFamily: "'Palatino Linotype', Palatino, serif" })}><div style={{ textAlign: "center", fontSize: 40, letterSpacing: 12, background: "linear-gradient(90deg,#a16207,#fde68a,#a16207)", WebkitBackgroundClip: "text", color: "transparent" }}>MAISON</div><div style={{ ...row(36), justifyContent: "center", fontSize: 13, letterSpacing: 4, color: "#a8a29e" }}>{["COLLECTIONS", "ATELIER", "BOUTIQUES", "CONTACT"].map((s) => <span key={s}>{s}</span>)}</div><div style={{ height: 1, background: "linear-gradient(90deg,transparent,#a16207,transparent)" }} /><div style={{ textAlign: "center", fontSize: 12, letterSpacing: 3, color: "#78716c" }}>PARIS · MILANO · TOKYO · LIMA</div></div> },
  { name: "Mesh Features", w: 768, h: 420, level: "Pro", r: (t) => <div style={root(t, { padding: 34, background: `radial-gradient(at 10% 10%, ${t.accent}55, transparent 50%), radial-gradient(at 90% 20%, ${t.accent2}55, transparent 50%), radial-gradient(at 50% 100%, #f472b655, transparent 50%), ${t.bg}`, display: "grid", gap: 22 })}><H size={34} style={{ textAlign: "center" }}>Crafted for excellence</H><div style={grid(3, 16)}>{[["Cpu", "Performance"], ["Palette", "Design"], ["Rocket", "Launch"], ["ShieldCheck", "Security"], ["Workflow", "Automation"], ["Infinity", "Scale"]].map(([i, n]) => <div key={n} style={{ borderRadius: 20, padding: 18, background: "rgba(255,255,255,.45)", border: "1px solid rgba(255,255,255,.6)", backdropFilter: "blur(14px)", boxShadow: "0 10px 30px rgba(0,0,0,.08)", ...row(12), color: "#111" }}><span style={{ width: 42, height: 42, borderRadius: 14, background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})`, display: "grid", placeItems: "center" }}><Ico name={i} size={20} color="#fff" /></span><b>{n}</b></div>)}</div></div> },
  { name: "Liquid Buttons", w: 460, h: 120, level: "Pro", r: (t) => <div style={root(t, { background: "transparent", ...row(16), justifyContent: "center" })}><span className="dpd-holo" style={{ ...btn(t), borderRadius: 999, padding: "16px 30px", background: `linear-gradient(90deg, ${t.accent}, ${t.accent2}, ${t.accent})`, backgroundSize: "200% 100%", boxShadow: `0 12px 30px ${t.accent}66, inset 0 2px 0 rgba(255,255,255,.4)` }}>Liquid action</span><span style={{ ...btn(t, false), borderRadius: 999, padding: "16px 30px", background: "rgba(255,255,255,.1)", backdropFilter: "blur(10px)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.5)" }}>Glass</span></div> },
  { name: "Orbit Showcase", w: 520, h: 520, level: "Pro", r: (t) => <div style={root(t, { background: "#050510", display: "grid", placeItems: "center", position: "relative" })}>{[420, 300, 180].map((s, i) => <div key={s} className="dpd-spin" style={{ position: "absolute", width: s, height: s, borderRadius: "50%", border: `1px dashed ${i % 2 ? t.accent2 : t.accent}`, animationDuration: `${14 + i * 6}s` }}><span style={{ position: "absolute", top: -9, left: "50%", width: 18, height: 18, borderRadius: 99, background: i % 2 ? t.accent2 : t.accent, boxShadow: `0 0 20px ${t.accent}` }} /></div>)}<div style={{ width: 90, height: 90, borderRadius: 28, background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})`, display: "grid", placeItems: "center", boxShadow: `0 0 60px ${t.accent}` }}><Ico name="Sparkles" size={40} color="#fff" /></div></div> },
  { name: "3D Device Mockup", w: 600, h: 440, level: "Pro", r: (t) => <div style={root(t, { display: "grid", placeItems: "center", perspective: "1200px", background: `linear-gradient(180deg, ${t.bg}, ${t.accent}22)` })}><div style={{ width: 420, height: 280, borderRadius: 18, background: "#111", padding: 10, transform: "rotateX(14deg) rotateY(-18deg) rotateZ(2deg)", boxShadow: `30px 40px 60px rgba(0,0,0,.35), 0 0 0 2px #333` }}><div style={{ width: "100%", height: "100%", borderRadius: 10, background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})`, display: "grid", placeItems: "center", color: "#fff", fontFamily: t.font, fontSize: 28, fontWeight: 800 }}>Your app</div></div></div> },
  { name: "Marquee Logos", w: 768, h: 120, level: "Pro", r: (t) => <div style={root(t, { display: "flex", alignItems: "center", overflow: "hidden", maskImage: "linear-gradient(90deg,transparent,#000 15%,#000 85%,transparent)" })}><div className="dpd-marquee" style={{ ...row(48), whiteSpace: "nowrap", fontWeight: 800, fontSize: 26, color: t.muted }}>{["Nova", "Pixel", "Orbit", "Vertex", "Flux", "Quanta", "Helix", "Nova", "Pixel", "Orbit", "Vertex", "Flux", "Quanta", "Helix"].map((n, i) => <span key={i} style={row(8)}><Ico name="Hexagon" size={24} color={t.accent} />{n}</span>)}</div></div> },
  { name: "Command Palette", w: 520, h: 340, level: "Pro", r: (t) => <div style={root(t, { background: "rgba(0,0,0,.5)", padding: 22, display: "grid", placeItems: "center" })}><div style={{ width: "100%", borderRadius: 18, background: t.dark ? "#0f0f17" : "#fff", color: t.dark ? "#fff" : "#111", boxShadow: "0 30px 80px rgba(0,0,0,.45)", overflow: "hidden", border: "1px solid rgba(127,127,127,.25)" }}><div style={{ ...row(10), padding: 16, borderBottom: "1px solid rgba(127,127,127,.2)" }}><Ico name="Search" size={18} color={t.accent} /><span style={{ opacity: 0.6 }}>Type a command…</span><span style={{ marginLeft: "auto", fontSize: 12, padding: "2px 8px", borderRadius: 6, border: "1px solid rgba(127,127,127,.3)" }}>⌘K</span></div>{[["FilePlus", "New file"], ["Rocket", "Deploy"], ["Palette", "Change theme"], ["Users", "Invite team"]].map(([i, s], k) => <div key={s} style={{ ...row(12), padding: "12px 16px", background: k === 0 ? `${t.accent}22` : "transparent" }}><Ico name={i} size={18} color={t.accent} />{s}</div>)}</div></div> },
];

// ---------- Texto, letras/números, iconos y temas ----------
const TEXT_STYLES: { name: string; s: (t: Tokens) => CSSProperties }[] = [
  { name: "Heading Bold", s: (t) => ({ fontWeight: 800, fontSize: 48, color: t.fg }) },
  { name: "Subtitle", s: (t) => ({ fontWeight: 500, fontSize: 26, color: t.muted }) },
  { name: "Paragraph", s: (t) => ({ fontSize: 18, lineHeight: 1.6, color: t.fg }) },
  { name: "Gradient Title", s: (t) => ({ fontWeight: 900, fontSize: 52, background: `linear-gradient(90deg, ${t.accent}, ${t.accent2})`, WebkitBackgroundClip: "text", color: "transparent" }) },
  { name: "Neon Glow", s: (t) => ({ fontWeight: 800, fontSize: 46, color: "#fff", textShadow: `0 0 8px ${t.accent}, 0 0 24px ${t.accent}, 0 0 48px ${t.accent}` }) },
  { name: "Outline Text", s: (t) => ({ fontWeight: 900, fontSize: 54, color: "transparent", WebkitTextStroke: `2px ${t.accent}` }) },
  { name: "Shadow 3D", s: (t) => ({ fontWeight: 900, fontSize: 50, color: t.accent, textShadow: `3px 3px 0 ${t.accent2}, 6px 6px 0 ${t.fg}` }) },
  { name: "Uppercase Label", s: (t) => ({ fontWeight: 700, fontSize: 16, letterSpacing: 4, textTransform: "uppercase", color: t.accent }) },
  { name: "Elegant Italic", s: (t) => ({ fontStyle: "italic", fontSize: 40, color: t.fg, fontWeight: 400 }) },
  { name: "Highlighted", s: (t) => ({ fontWeight: 800, fontSize: 40, color: t.fg, background: `linear-gradient(transparent 55%, ${t.accent}66 55%)` }) },
  { name: "Badge Text", s: (t) => ({ fontWeight: 700, fontSize: 18, color: "#fff", background: t.accent, padding: "6px 16px", borderRadius: t.btnRadius }) },
  { name: "Quote", s: (t) => ({ fontSize: 30, fontStyle: "italic", color: t.fg, borderLeft: `5px solid ${t.accent}`, paddingLeft: 18 }) },
  { name: "Code Text", s: (t) => ({ fontFamily: "ui-monospace, monospace", fontSize: 18, color: t.accent, background: t.dark ? "#111" : "#f4f4f5", padding: "8px 14px", borderRadius: 8 }) },
  { name: "Retro", s: (t) => ({ fontWeight: 900, fontSize: 48, color: t.accent2, textShadow: `4px 4px 0 ${t.accent}`, letterSpacing: 2 }) },
  { name: "Thin Display", s: (t) => ({ fontWeight: 200, fontSize: 58, color: t.fg, letterSpacing: -1 }) },
  { name: "Underline Link", s: (t) => ({ fontWeight: 600, fontSize: 22, color: t.accent, textDecoration: "underline", textUnderlineOffset: 6 }) },
  { name: "Caption", s: (t) => ({ fontSize: 14, color: t.muted }) },
  { name: "Stamp", s: (t) => ({ fontWeight: 900, fontSize: 30, color: t.accent, border: `4px solid ${t.accent}`, padding: "4px 14px", transform: "rotate(-6deg)", textTransform: "uppercase", display: "inline-block" }) },
  { name: "Glass Text", s: (t) => ({ fontWeight: 800, fontSize: 40, color: t.fg, background: "rgba(255,255,255,.25)", backdropFilter: "blur(8px)", padding: "8px 18px", borderRadius: 16, border: "1px solid rgba(255,255,255,.4)" }) },
  { name: "Mega Number", s: (t) => ({ fontWeight: 900, fontSize: 80, color: t.accent, lineHeight: 1 }) },
  { name: "Soft Pill", s: (t) => ({ fontWeight: 600, fontSize: 18, color: t.accent, background: `${t.accent}1f`, padding: "8px 18px", borderRadius: 999 }) },
  { name: "Double Shadow", s: (t) => ({ fontWeight: 900, fontSize: 46, color: t.fg, textShadow: `-3px -3px 0 ${t.accent}, 3px 3px 0 ${t.accent2}` }) },
  { name: "Wide Spaced", s: (t) => ({ fontWeight: 600, fontSize: 26, letterSpacing: 14, color: t.fg, textTransform: "uppercase" }) },
  { name: "Handwritten", s: (t) => ({ fontFamily: "'Segoe Script', 'Brush Script MT', cursive", fontSize: 46, color: t.accent }) },
  { name: "Price Big", s: (t) => ({ fontWeight: 800, fontSize: 56, color: t.fg }) },
  { name: "Warning Text", s: () => ({ fontWeight: 700, fontSize: 20, color: "#b45309", background: "#fef3c7", padding: "8px 14px", borderRadius: 8 }) },
  { name: "Success Text", s: () => ({ fontWeight: 700, fontSize: 20, color: "#047857", background: "#d1fae5", padding: "8px 14px", borderRadius: 8 }) },
  { name: "Inverted", s: (t) => ({ fontWeight: 800, fontSize: 36, color: t.bg, background: t.fg, padding: "6px 16px" }) },
  { name: "Blurred Glow", s: (t) => ({ fontWeight: 800, fontSize: 44, color: t.accent, filter: `drop-shadow(0 0 12px ${t.accent})` }) },
  { name: "Small Caps", s: (t) => ({ fontVariant: "small-caps", fontSize: 32, color: t.fg, fontWeight: 600 }) },
];
const GLYPHS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const GLYPH_STYLES = ["Solid", "Outline", "Badge", "Gradient"];
const ICON_NAMES = Object.keys(icons);
const ICON_STYLES = ["Plain", "Circle", "Square", "Ring", "Gradient", "Glow"];
const spaced = (s: string) => s.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2");

function iconRender(name: string, t: Tokens, style: number) {
  const s = ICON_STYLES[style]!;
  const wrap: CSSProperties = { width: "100%", height: "100%", display: "grid", placeItems: "center" };
  if (s === "Plain") return <div style={wrap}><Ico name={name} size={72} color={t.accent} /></div>;
  if (s === "Glow") return <div style={{ ...wrap, filter: `drop-shadow(0 0 10px ${t.accent})` }}><Ico name={name} size={72} color={t.accent} /></div>;
  const shape: CSSProperties = { width: 104, height: 104, display: "grid", placeItems: "center", borderRadius: s === "Square" ? 24 : 999 };
  if (s === "Ring") return <div style={wrap}><span style={{ ...shape, border: `4px solid ${t.accent}` }}><Ico name={name} size={52} color={t.accent} /></span></div>;
  if (s === "Gradient") return <div style={wrap}><span style={{ ...shape, borderRadius: 30, background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})`, boxShadow: `0 10px 24px ${t.accent}55` }}><Ico name={name} size={52} color="#fff" /></span></div>;
  return <div style={wrap}><span style={{ ...shape, background: t.accent }}><Ico name={name} size={52} color="#fff" /></span></div>;
}

// ---------- Categorías ----------
export type Category = { id: CategoryId; label: string; english: string; total: number };
const V = PALETTES.length * FONTS.length * STYLES.length; // 5.760 variantes por base
const variantOf = (v: number) => ({ p: v % PALETTES.length, f: Math.floor(v / PALETTES.length) % FONTS.length, s: Math.floor(v / (PALETTES.length * FONTS.length)) % STYLES.length });
const variantName = (v: number) => { const { p, f, s } = variantOf(v); return `${PALETTES[p]!.name} · ${FONTS[f]!.name} · ${STYLES[s]!.name}`; };

export const CATEGORIES: Category[] = [
  { id: "sections", label: "Secciones", english: "Sections", total: SECTIONS.length * V },
  { id: "themes", label: "Temas", english: "Themes", total: PALETTES.length * FONTS.length },
  { id: "interfaces", label: "Interfaces", english: "Interfaces", total: INTERFACES.length * V },
  { id: "blocks", label: "Bloques", english: "Blocks", total: BLOCKS.length * V },
  { id: "icons", label: "Iconos", english: "Icons", total: ICON_NAMES.length * PALETTES.length * ICON_STYLES.length },
  { id: "text", label: "Textos", english: "Text", total: TEXT_STYLES.length * FONTS.length * PALETTES.length },
  { id: "glyphs", label: "Números y letras", english: "Numbers & Letters", total: GLYPHS.length * GLYPH_STYLES.length * FONTS.length * PALETTES.length },
  { id: "pro", label: "Pro", english: "Pro", total: PRO_COUNT },
];
export const TOTAL_ITEMS = CATEGORIES.reduce((n, c) => n + c.total, 0);

function themeRender(t: Tokens, label: string) {
  return <div style={root(t, { display: "grid", gridTemplateRows: "64px 1fr 150px" })}>
    <div style={{ ...row(20), justifyContent: "space-between", padding: "0 24px", borderBottom: `1px solid ${t.border}` }}><Logo t={t} label={label} /><span style={btn(t, true, { padding: "8px 14px", fontSize: 13 })}>Start</span></div>
    <div style={{ display: "grid", placeItems: "center", textAlign: "center", padding: 30, gap: 14 }}><div style={{ display: "grid", gap: 14, justifyItems: "center" }}><H size={40}>{label} theme</H><P t={t}>A complete look for your website.</P><span style={btn(t)}>Explore</span></div></div>
    <div style={{ ...grid(3, 12), padding: "0 24px 24px" }}>{[0, 1, 2].map((i) => <div key={i} style={{ ...box(t), padding: 14, display: "grid", gap: 8 }}><span style={{ width: 30, height: 30, borderRadius: 9, background: i === 1 ? t.accent2 : t.accent }} /><Line w="70%" t={t} /><Line w="45%" t={t} op={0.6} /></div>)}</div>
  </div>;
}

/** Genera objetos de una categoría a partir de un cursor (para el scroll infinito) y un filtro de búsqueda. */
export function* iterate(category: CategoryId, query: string): Generator<DesignItem> {
  const q = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (name: string) => q.length === 0 || q.some((w) => name.toLowerCase().includes(w));
  const palHit = PALETTES.map((p, i) => (q.some((w) => p.name.toLowerCase().includes(w)) ? i : -1)).filter((i) => i >= 0);
  const palOk = (p: number) => palHit.length === 0 || palHit.includes(p);
  const fullHit = (base: string, v: string) => q.length === 0 || q.every((w) => `${base} ${v}`.toLowerCase().includes(w)) || (hit(base) && palHit.length === 0);

  const fromBases = function* (bases: Base[], cat: CategoryId, pro: boolean) {
    const count = pro ? PRO_VARIANTS : V;
    const list = bases.filter((b) => fullHit(b.name, "") || palHit.length > 0 || q.length === 0);
    for (let v = 0; v < count; v++) {
      // Orden mezclado (1777 es primo con 5.760) para que cada página muestre colores, fuentes y estilos distintos.
      const mixed = pro ? v : (v * 1777) % V;
      const { p, f, s } = pro ? { p: (v * 7) % PALETTES.length, f: v % 3 === 0 ? 0 : v % 3 === 1 ? 8 : 5, s: [5, 7, 3, 0][v % 4]! } : variantOf(mixed);
      if (!palOk(p)) continue;
      const vName = pro ? `${PALETTES[p]!.name} Edition` : variantName(mixed);
      for (const b of list) {
        if (!fullHit(b.name, vName)) continue;
        const t = tokens(p, f, s);
        yield { key: `${cat}:${b.name}:${mixed}`, category: cat, name: `${b.name} · ${vName}`, pro, w: b.w, h: b.h, level: b.level, render: (text: string) => b.r(t, text) };
      }
    }
  };

  if (category === "sections") yield* fromBases(SECTIONS, "sections", false);
  else if (category === "interfaces") yield* fromBases(INTERFACES, "interfaces", false);
  else if (category === "blocks") yield* fromBases(BLOCKS, "blocks", false);
  else if (category === "pro") yield* fromBases(PRO, "pro", true);
  else if (category === "themes") {
    for (let f = 0; f < FONTS.length; f++) for (let p = 0; p < PALETTES.length; p++) {
      const name = `${PALETTES[p]!.name} ${FONTS[f]!.name}`;
      if (!hit(name) && !(q.length && q.every((w) => name.toLowerCase().includes(w)))) { if (q.length) continue; }
      const t = tokens(p, f, (p + f) % STYLES.length);
      yield { key: `themes:${p}:${f}`, category: "themes", name: `${name} Theme`, pro: false, w: 768, h: 560, level: p % 3 === 0 ? "Enterprise" : p % 3 === 1 ? "Professional" : "Simple", render: () => themeRender(t, PALETTES[p]!.name) };
    }
  } else if (category === "icons") {
    const names = ICON_NAMES.filter((n) => q.length === 0 || q.some((w) => n.toLowerCase().includes(w) || spaced(n).toLowerCase().includes(w)) || palHit.length > 0);
    const combos = ICON_STYLES.length * PALETTES.length;
    for (let r = 0; r < combos; r++) for (let i = 0; i < names.length; i++) {
      const n = names[i]!; const c = (r + i * 7) % combos; const s = Math.floor(c / PALETTES.length), p = c % PALETTES.length;
      if (!palOk(p)) continue;
      const t = tokens(p, 0, 0);
      yield { key: `icons:${n}:${p}:${s}`, category: "icons", name: `${spaced(n)} · ${ICON_STYLES[s]!} · ${PALETTES[p]!.name}`, pro: false, w: 140, h: 140, level: "Simple", render: () => iconRender(n, t, s) };
    }
  } else if (category === "text") {
    const styles = TEXT_STYLES.filter((s) => hit(s.name) || palHit.length > 0);
    for (let f = 0; f < FONTS.length; f++) for (let p0 = 0; p0 < PALETTES.length; p0++) for (let k = 0; k < styles.length; k++) {
      const st = styles[k]!; const p = (p0 + k * 3) % PALETTES.length;
      if (!palOk(p)) continue;
      const t = tokens(p, f, 0);
      yield { key: `text:${st.name}:${p}:${f}`, category: "text", name: `${st.name} · ${FONTS[f]!.name} · ${PALETTES[p]!.name}`, pro: false, w: 520, h: 120, level: "Simple", render: (text: string) => <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", fontFamily: t.font }}><span style={st.s(t)}>{text || "Your text here"}</span></div> };
    }
  } else if (category === "glyphs") {
    const glyphs = q.length ? GLYPHS.filter((g) => q.some((w) => w.toUpperCase() === g)) : [];
    const list = glyphs.length ? glyphs : GLYPHS;
    for (let p0 = 0; p0 < PALETTES.length; p0++) for (let f = 0; f < FONTS.length; f++) for (let s = 0; s < GLYPH_STYLES.length; s++) for (let gi = 0; gi < list.length; gi++) {
      const g = list[gi]!; const p = (p0 + gi * 11) % PALETTES.length;
      if (!palOk(p)) continue;
      const t = tokens(p, f, 0);
      const style = GLYPH_STYLES[s]!;
      yield { key: `glyphs:${g}:${p}:${f}:${s}`, category: "glyphs", name: `${/\d/.test(g) ? "Number" : "Letter"} ${g} · ${style} · ${FONTS[f]!.name} · ${PALETTES[p]!.name}`, pro: false, w: 160, h: 160, level: "Simple", render: () => {
        const base: CSSProperties = { fontFamily: t.font, fontWeight: 900, fontSize: 110, lineHeight: 1 };
        const inner = style === "Outline" ? <span style={{ ...base, color: "transparent", WebkitTextStroke: `3px ${t.accent}` }}>{g}</span>
          : style === "Badge" ? <span style={{ ...base, fontSize: 80, color: "#fff", background: t.accent, width: 130, height: 130, borderRadius: 30, display: "grid", placeItems: "center" }}>{g}</span>
          : style === "Gradient" ? <span style={{ ...base, background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})`, WebkitBackgroundClip: "text", color: "transparent" }}>{g}</span>
          : <span style={{ ...base, color: t.accent }}>{g}</span>;
        return <div style={{ width: "100%", height: "100%", display: "grid", placeItems: "center" }}>{inner}</div>;
      } };
    }
  }
}

/** CSS de las animaciones de los objetos Pro (se incluye también en la web exportada). */
export const DESIGN_CSS = `
@keyframes dpd-aurora{0%{transform:translate(-4%,-2%) rotate(0)}50%{transform:translate(4%,3%) rotate(8deg)}100%{transform:translate(-4%,-2%) rotate(0)}}
@keyframes dpd-holo{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
@keyframes dpd-spin{to{transform:rotate(360deg)}}
@keyframes dpd-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}
@keyframes dpd-marquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}
.dpd-aurora{animation:dpd-aurora 12s ease-in-out infinite}
.dpd-holo{animation:dpd-holo 6s ease infinite}
.dpd-spin{animation:dpd-spin 20s linear infinite}
.dpd-pulse{animation:dpd-pulse 2.4s ease-in-out infinite}
.dpd-marquee{animation:dpd-marquee 18s linear infinite}
`;
