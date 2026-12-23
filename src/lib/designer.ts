// Advanced Designer de Depof: estilos visuales por breakpoint (PC, tablet y móvil), al estilo Webflow Designer.
// El diseño se guarda en dos archivos del espacio:
//   depof-designer.json → estado editable del diseñador
//   depof-designer.css  → CSS generado que usan la vista previa, la web publicada y Next.js
export type Breakpoint = "pc" | "tablet" | "mobile";
export type StyleProps = Record<string, string>;
export type DesignerRule = Partial<Record<Breakpoint, StyleProps>>;
export type KeyframeStep = { offset: number; props: StyleProps };
export type DesignerData = {
  version: 1;
  rules: Record<string, DesignerRule>;
  keyframes: Record<string, KeyframeStep[]>;
};

export const DESIGNER_JSON = "depof-designer.json";
export const DESIGNER_CSS = "depof-designer.css";

export const BREAKPOINTS: { id: Breakpoint; label: string; width: number; media: string | null }[] = [
  { id: "pc", label: "PC", width: 1280, media: null },
  { id: "tablet", label: "Tablet", width: 768, media: "(max-width: 991px)" },
  { id: "mobile", label: "Móvil", width: 375, media: "(max-width: 767px)" },
];

export const emptyDesigner = (): DesignerData => ({ version: 1, rules: {}, keyframes: {} });

const PROP_RE = /^-{0,2}[a-z][a-z0-9-]*$/i;
const NAME_RE = /^[a-zA-Z][\w-]{0,40}$/;

export const cleanValue = (value: string) => value.replace(/[{}<>;\\]/g, "").replace(/\/\*|\*\//g, "").trim().slice(0, 400);
export const validProp = (prop: string) => PROP_RE.test(prop);
export const validName = (name: string) => NAME_RE.test(name);

export function parseDesigner(text: string | undefined | null): DesignerData {
  if (!text) return emptyDesigner();
  try {
    const raw = JSON.parse(text);
    const data = emptyDesigner();
    for (const [key, rule] of Object.entries(raw?.rules ?? {})) {
      if (typeof key !== "string" || /[{}<>;]/.test(key)) continue;
      const out: DesignerRule = {};
      for (const bp of ["pc", "tablet", "mobile"] as Breakpoint[]) {
        const props = (rule as DesignerRule)?.[bp];
        if (!props || typeof props !== "object") continue;
        const clean: StyleProps = {};
        for (const [p, v] of Object.entries(props)) if (validProp(p) && typeof v === "string" && cleanValue(v)) clean[p] = cleanValue(v);
        if (Object.keys(clean).length) out[bp] = clean;
      }
      if (Object.keys(out).length) data.rules[key] = out;
    }
    for (const [name, steps] of Object.entries(raw?.keyframes ?? {})) {
      if (!validName(name) || !Array.isArray(steps)) continue;
      data.keyframes[name] = steps
        .filter((s) => typeof s?.offset === "number" && s.props && typeof s.props === "object")
        .map((s) => ({ offset: Math.max(0, Math.min(100, Math.round(s.offset))), props: Object.fromEntries(Object.entries(s.props as StyleProps).filter(([p, v]) => validProp(p) && typeof v === "string").map(([p, v]) => [p, cleanValue(v)])) }));
    }
    return data;
  } catch {
    return emptyDesigner();
  }
}

const decl = (props: StyleProps, indent: string) => Object.entries(props).filter(([p, v]) => validProp(p) && cleanValue(v)).map(([p, v]) => `${indent}${p}: ${cleanValue(v)};`).join("\n");

export function generateCss(data: DesignerData) {
  const parts: string[] = ["/* Generado por Advanced Designer de Depof. Edítalo desde el botón Advanced Designer del espacio. */"];
  for (const [name, steps] of Object.entries(data.keyframes)) {
    if (!validName(name) || !steps.length) continue;
    const body = [...steps].sort((a, b) => a.offset - b.offset).map((s) => `  ${s.offset}% {\n${decl(s.props, "    ")}\n  }`).join("\n");
    parts.push(`@keyframes ${name} {\n${body}\n}`);
  }
  for (const bp of BREAKPOINTS) {
    const blocks = Object.entries(data.rules)
      .map(([selector, rule]) => {
        const props = rule[bp.id];
        if (!props || !Object.keys(props).length) return "";
        const ind = bp.media ? "    " : "  ";
        return `${bp.media ? "  " : ""}${selector} {\n${decl(props, ind)}\n${bp.media ? "  " : ""}}`;
      })
      .filter(Boolean);
    if (!blocks.length) continue;
    parts.push(bp.media ? `@media ${bp.media} {\n${blocks.join("\n")}\n}` : blocks.join("\n"));
  }
  return parts.join("\n\n") + "\n";
}

// Selector estable de un elemento de la vista previa (misma estructura que la web publicada).
export function selectorFor(el: Element): string {
  const id = el.getAttribute("id");
  if (id && /^[A-Za-z][\w-]*$/.test(id)) return `#${id}#${id}`;
  const parts: string[] = [];
  let node: Element | null = el;
  while (node && node.tagName !== "HTML") {
    if (node.tagName === "BODY") { parts.unshift("body"); break; }
    const tag = node.tagName.toLowerCase();
    let index = 1;
    let sib = node.previousElementSibling;
    while (sib) { if (sib.tagName === node.tagName) index++; sib = sib.previousElementSibling; }
    parts.unshift(`${tag}:nth-of-type(${index})`);
    node = node.parentElement;
  }
  return "html > " + parts.join(" > ");
}

export const ruleKey = (selector: string, state: "" | ":hover") => selector + state;

// Presets de animación (keyframes de varios pasos).
export const ANIMATION_PRESETS: Record<string, KeyframeStep[]> = {
  "dp-aparecer": [{ offset: 0, props: { opacity: "0" } }, { offset: 100, props: { opacity: "1" } }],
  "dp-subir": [{ offset: 0, props: { opacity: "0", transform: "translateY(40px)" } }, { offset: 100, props: { opacity: "1", transform: "translateY(0)" } }],
  "dp-entrar-izquierda": [{ offset: 0, props: { opacity: "0", transform: "translateX(-60px)" } }, { offset: 100, props: { opacity: "1", transform: "translateX(0)" } }],
  "dp-zoom": [{ offset: 0, props: { opacity: "0", transform: "scale(0.8)" } }, { offset: 100, props: { opacity: "1", transform: "scale(1)" } }],
  "dp-rebote": [{ offset: 0, props: { transform: "translateY(0)" } }, { offset: 20, props: { transform: "translateY(-18px)" } }, { offset: 40, props: { transform: "translateY(0)" } }, { offset: 60, props: { transform: "translateY(-8px)" } }, { offset: 100, props: { transform: "translateY(0)" } }],
  "dp-pulso": [{ offset: 0, props: { transform: "scale(1)" } }, { offset: 50, props: { transform: "scale(1.06)" } }, { offset: 100, props: { transform: "scale(1)" } }],
  "dp-girar": [{ offset: 0, props: { transform: "rotate(0deg)" } }, { offset: 100, props: { transform: "rotate(360deg)" } }],
  "dp-sacudir": [{ offset: 0, props: { transform: "translateX(0)" } }, { offset: 25, props: { transform: "translateX(-8px)" } }, { offset: 50, props: { transform: "translateX(8px)" } }, { offset: 75, props: { transform: "translateX(-4px)" } }, { offset: 100, props: { transform: "translateX(0)" } }],
  "dp-flotar": [{ offset: 0, props: { transform: "translateY(0)" } }, { offset: 50, props: { transform: "translateY(-12px)" } }, { offset: 100, props: { transform: "translateY(0)" } }],
  "dp-voltear": [{ offset: 0, props: { transform: "perspective(600px) rotateY(90deg)", opacity: "0" } }, { offset: 100, props: { transform: "perspective(600px) rotateY(0deg)", opacity: "1" } }],
};

export function parseDeclarations(text: string): StyleProps {
  const out: StyleProps = {};
  for (const part of text.split(/[;\n]/)) {
    const i = part.indexOf(":");
    if (i < 1) continue;
    const prop = part.slice(0, i).trim().toLowerCase();
    const value = cleanValue(part.slice(i + 1));
    if (validProp(prop) && value) out[prop] = value;
  }
  return out;
}

export const declarationsText = (props: StyleProps) => Object.entries(props).map(([p, v]) => `${p}: ${v}`).join(";\n");

type SpaceFile = { path: string; content: string; is_folder?: boolean };

// En proyectos Next.js, el CSS global se importa desde _app (pages/) o layout (app/).
export function nextImportChange(files: SpaceFile[]): { path: string; content: string } | null {
  const pkg = files.find((f) => f.path === "package.json" && !f.is_folder);
  let isNext = false;
  try { const json = JSON.parse(pkg?.content ?? "{}"); isNext = !!(json.dependencies?.next || json.devDependencies?.next); } catch { /* package.json no válido */ }
  if (!isNext) return null;
  const find = (paths: string[]) => paths.map((p) => files.find((f) => f.path === p && !f.is_folder)).find(Boolean);
  const hasImport = (content: string) => /depof-designer\.css/.test(content);
  const layout = find(["app/layout.tsx", "app/layout.jsx", "app/layout.js", "src/app/layout.tsx", "src/app/layout.jsx", "src/app/layout.js"]);
  const app = find(["pages/_app.tsx", "pages/_app.jsx", "pages/_app.js", "src/pages/_app.tsx", "src/pages/_app.jsx", "src/pages/_app.js"]);
  const target = layout ?? app;
  if (target) {
    if (hasImport(target.content)) return null;
    const rel = target.path.startsWith("src/") ? "../../depof-designer.css" : "../depof-designer.css";
    return { path: target.path, content: `import "${rel}";\n${target.content}` };
  }
  const usesSrc = files.some((f) => f.path.startsWith("src/pages/"));
  const usesPages = usesSrc || files.some((f) => f.path.startsWith("pages/"));
  if (!usesPages) return null;
  const base = usesSrc ? "src/pages" : "pages";
  return {
    path: `${base}/_app.js`,
    content: `import "${usesSrc ? "../../" : "../"}depof-designer.css";\n\nexport default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />;\n}\n`,
  };
}

export function isNextProject(files: SpaceFile[]) {
  const pkg = files.find((f) => f.path === "package.json" && !f.is_folder);
  try { const json = JSON.parse(pkg?.content ?? "{}"); return !!(json.dependencies?.next || json.devDependencies?.next); } catch { return false; }
}
