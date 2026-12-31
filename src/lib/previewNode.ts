// Ayudas de la vista previa para .env, archivos de texto, scripts de Node, MCP y Auth.js.
type F = { path: string; content: string };

const ENV_RE = /(^|\/)\.env(?:\.[\w.-]+)?$/i;
export const isEnvFile = (path: string) => ENV_RE.test(path);

/** Archivos .env de menor a mayor prioridad (el último gana), como Vite y dotenv. */
export function envFileOrder<T extends F>(files: T[]): T[] {
  const rank = (p: string) => {
    const name = p.replace(/^\/+/, "");
    if (name.includes("/")) return -1; // solo los de la raíz
    if (/^\.env\.(example|sample|template|defaults?)$/i.test(name)) return 0;
    if (name === ".env") return 1;
    if (name === ".env.development") return 2;
    if (name === ".env.local") return 3;
    if (name === ".env.development.local") return 4;
    if (/^\.env\.(production|test|staging)(\.local)?$/i.test(name)) return -1;
    return isEnvFile(name) ? 1.5 : -1;
  };
  return files.filter((f) => rank(f.path) >= 0).sort((a, b) => rank(a.path) - rank(b.path));
}

const TEXT_NAMES = /(^|\/)(Dockerfile(\.[\w-]+)?|Containerfile|Makefile|GNUmakefile|Procfile|Gemfile|Rakefile|Brewfile|Vagrantfile|Caddyfile|Justfile|LICENSE|CHANGELOG|AUTHORS|CODEOWNERS|\.gitignore|\.gitattributes|\.dockerignore|\.npmignore|\.prettierignore|\.eslintignore|\.npmrc|\.nvmrc|\.node-version|\.editorconfig|\.htaccess|\.babelrc|\.prettierrc|\.eslintrc|\.browserslistrc|\.tool-versions)$/;
const TEXT_EXT = /\.(sh|bash|zsh|fish|bat|cmd|ps1|lock|rst|tex|bib|srt|vtt|diff|patch|nfo|plist|reg|desktop|service|tf|tfvars|hcl|nix|gradle|cmake|mk|pem|crt|pub|asc|ics|vcf|http|rest)$/i;
export const isPlainTextFile = (path: string) => TEXT_NAMES.test(path) || TEXT_EXT.test(path);

/** Un script pensado para Node (o un servidor MCP / Auth.js) que la vista previa debe ejecutar aunque haya index.html. */
export function isNodeScript(code: string) {
  return /^#!.*\bnode\b/.test(code)
    || /from\s*["'](?:node:[\w/]+|@modelcontextprotocol\/sdk[^"']*|next-auth[^"']*|@auth\/[^"']+|dotenv(?:\/config)?|fs(?:\/promises)?|child_process|http|https|os|readline)["']/.test(code)
    || /\brequire\s*\(\s*["'](?:node:)?(?:fs|path|os|http|https|child_process|dotenv|@modelcontextprotocol\/sdk)/.test(code)
    || /\bprocess\.(?:argv|stdin|exit)\b|\bmodule\.exports\b/.test(code);
}

/** Convierte cada require("x") con texto fijo en un import, para que funcione en el navegador. */
export function requirePrelude(code: string, _dir = "") {
  const specs = [...new Set([...code.matchAll(/\brequire\s*\(\s*(["'])([^"'\n]+)\1\s*\)/g)].map((m) => m[2]!))];
  const imports = specs.map((s, i) => `import * as __depof_req${i} from ${JSON.stringify(s)};`).join("\n");
  const table = specs.map((s, i) => `${JSON.stringify(s)}: __depof_req${i}`).join(", ");
  return imports + "\n" +
    "const __depof_reqs: Record<string, any> = { " + table + " };\n" +
    "const require = (name: string) => { const m = __depof_reqs[name]; if (!m) throw new Error('require(\"' + name + '\"): usa un texto fijo para que Depof lo cargue.'); return m.default !== undefined && Object.keys(m).every((k) => k === 'default' || k === '__esModule' || (m.default && k in m.default)) ? m.default : m; };\n" +
    "const module = { exports: {} as any }; const exports = module.exports;\n";
}
