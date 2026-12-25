// Depof · Variables del servidor para "Publicar con servidor".
// El dueño guarda NOMBRE + VALOR en Depof (tabla space_secrets, solo servidor). Depof enseña el nombre y un ID
// creado por Depof, nunca el valor. Al compilar en Vercel, el script depof-env.mjs pide las variables a Depof
// demostrando con el token OIDC de Vercel (firmado por Vercel) que la compilación es de ESE proyecto.
// Así no hay que entrar a Vercel → Settings → Environment Variables ni subir claves a GitHub.

export const ENV_PREFIX = "__env:";
export const ENV_PROJECTS_NAME = "__env_vercel"; // proyectos de Vercel autorizados para este espacio
export const ENV_NAME_RE = /^[A-Z_][A-Z0-9_]{0,63}$/;
export const ENV_MAX_VALUE = 8000;
export const ENV_MAX_VARS = 50;
export const DEPOF_ENV_ENDPOINT = "https://depof.lovable.app/api/public/vercel-env";
export const ENV_SCRIPT_PATH = "depof-env.mjs";

export type EnvVarInfo = { id: string; name: string; created_at: string | null };

export function envNameError(name: string): string | null {
  if (!ENV_NAME_RE.test(name)) return "El nombre solo puede tener MAYÚSCULAS, números y _ (por ejemplo DEPOF_GATEWAY_KEY).";
  if (/^(VERCEL|NOW|NODE_|NEXT_RUNTIME|PORT$|PATH$|HOME$|CI$)/.test(name)) return "Ese nombre lo reserva Vercel o Node; usa otro.";
  return null;
}

export const newEnvId = () => "denv_" + crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);

// Línea .env segura: comillas invertidas (sin \n mágicos) o dobles si el valor trae `; $ escapado para que
// Next.js no lo expanda como otra variable.
export function envLine(name: string, value: string) {
  const v = value.replace(/\$/g, "\\$");
  if (!v.includes("`")) return `${name}=\`${v}\``;
  return `${name}="${v.replace(/\r?\n/g, "\\n").replace(/"/g, "'")}"`;
}

// Script que corre en Vercel antes de "next build". No imprime ningún valor.
export function envScript(spaceId: string) {
  return `// Depof · trae las variables del servidor guardadas en Depof (no hay claves en este repositorio).
// Vercel firma un token OIDC para cada compilación; Depof lo comprueba y solo entrega las variables de este proyecto.
import { writeFileSync } from "node:fs";

const SPACE = ${JSON.stringify(spaceId)};
const ENDPOINT = ${JSON.stringify(DEPOF_ENV_ENDPOINT)};
function envLine(name, value) {
  const v = value.replace(/\\$/g, "\\\\$");
  if (!v.includes("\`")) return name + "=\`" + v + "\`";
  return name + '="' + v.replace(/\\r?\\n/g, "\\\\n").replace(/"/g, "'") + '"';
}

const token = process.env.VERCEL_OIDC_TOKEN;
if (!token) {
  console.warn("[depof] Vercel no dio un token OIDC (Settings → Security → Secure backend access with OIDC federation). Las variables de Depof no se cargaron.");
  process.exit(0);
}
let last = "";
for (let attempt = 0; attempt < 8; attempt++) {
  try {
    const res = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ space: SPACE }) });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body && typeof body.env === "object") {
      const names = Object.keys(body.env);
      writeFileSync(".env.production.local", names.map((n) => envLine(n, String(body.env[n]))).join("\\n") + "\\n");
      console.log("[depof] Variables del servidor listas: " + (names.join(", ") || "ninguna"));
      process.exit(0);
    }
    last = (body && body.error) || "HTTP " + res.status;
    if (res.status !== 409 && res.status < 500) break; // 409 = Depof aún no registró este proyecto: reintenta
  } catch (error) { last = String(error); }
  await new Promise((ok) => setTimeout(ok, 5000));
}
console.warn("[depof] No se pudieron traer las variables del servidor: " + last);
`;
}

// Añade el script al package.json: "build": "node depof-env.mjs && <build anterior>".
export function withEnvBuild(manifest: Record<string, any>) {
  const scripts = { ...(manifest["scripts"] ?? {}) };
  const current = typeof scripts.build === "string" && scripts.build.trim() ? scripts.build : "next build";
  if (current.includes(ENV_SCRIPT_PATH)) return manifest;
  scripts.build = `node ${ENV_SCRIPT_PATH} && ${current}`;
  return { ...manifest, scripts };
}
