import { useMemo, useState } from "react";
import { ShieldAlert, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GodShell, isMeta, type GodFile } from "./Shell";

type Level = "crítico" | "alto" | "medio";
type Finding = { level: Level; title: string; fix: string; path: string; line: number; snippet: string };
type Rule = { level: Level; title: string; fix: string; re: RegExp; only?: RegExp };

// Reglas de la auditoría: claves expuestas, código peligroso y malas prácticas comunes.
const RULES: Rule[] = [
  { level: "crítico", title: "Clave secreta de Stripe expuesta", fix: "Bórrala del código y guárdala en Variables / Secrets del servidor.", re: /\b(sk|rk)_(live|test)_[A-Za-z0-9]{16,}/ },
  { level: "crítico", title: "Token de GitHub expuesto", fix: "Revoca el token en GitHub y guárdalo solo en el servidor.", re: /\b(ghp|gho|ghs|ghu)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}/ },
  { level: "crítico", title: "Clave de AWS expuesta", fix: "Revoca la clave en AWS y muévela al servidor.", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { level: "crítico", title: "Clave de OpenAI / Groq / Anthropic expuesta", fix: "Usa un proxy de servidor (Depof API Keys) en vez de poner la clave en la web.", re: /\b(sk-(proj-)?[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|sk-ant-[A-Za-z0-9_-]{20,})/ },
  { level: "crítico", title: "Clave privada en el código", fix: "Nunca subas claves privadas: bórrala y genera otra.", re: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { level: "crítico", title: "service_role de Supabase en la web", fix: "La service_role salta todos los permisos. Usa solo la clave pública (anon/publishable).", re: /service_role|sb_secret_[A-Za-z0-9_-]{10,}/ },
  { level: "alto", title: "eval() o new Function()", fix: "Ejecutar texto como código permite inyecciones. Usa JSON.parse o funciones normales.", re: /\beval\s*\(|new\s+Function\s*\(/, only: /\.(m?jsx?|tsx?|html?|vue|svelte)$/i },
  { level: "alto", title: "innerHTML con datos variables", fix: "Usa textContent o limpia el HTML antes (puede permitir XSS).", re: /\.innerHTML\s*[+]?=\s*(?!["'`][^"'`$]*["'`]\s*;?\s*$)[^;]*[a-zA-Z_$]/, only: /\.(m?jsx?|tsx?|html?)$/i },
  { level: "alto", title: "dangerouslySetInnerHTML", fix: "Asegúrate de limpiar el HTML (por ejemplo con DOMPurify).", re: /dangerouslySetInnerHTML/ },
  { level: "alto", title: "document.write", fix: "Usa createElement/appendChild; document.write puede inyectar código.", re: /document\.write\s*\(/ },
  { level: "medio", title: "Enlace externo sin rel=\"noopener\"", fix: "Añade rel=\"noopener noreferrer\" a los enlaces con target=\"_blank\".", re: /<a\b(?=[^>]*target=["']_blank["'])(?![^>]*rel=["'][^"']*noopener)[^>]*>/i },
  { level: "medio", title: "Recurso cargado por http://", fix: "Usa https:// para que el navegador no lo bloquee y nadie lo modifique.", re: /\b(src|href)=["']http:\/\/(?!localhost|127\.0\.0\.1)/i },
  { level: "medio", title: "Contraseña escrita en el código", fix: "No guardes contraseñas en el código; usa depof.auth o el servidor.", re: /\b(password|contraseña|passwd|pwd)\s*[:=]\s*["'][^"']{4,}["']/i },
  { level: "medio", title: "Formulario con método GET y contraseña", fix: "Usa method=\"post\" para que la contraseña no quede en la URL.", re: /<form\b(?![^>]*method=["']post)[^>]*>[\s\S]{0,800}type=["']password/i, only: /\.html?$/i },
  { level: "medio", title: "Script externo sin integrity", fix: "Añade integrity y crossorigin a scripts de CDN para evitar cambios maliciosos.", re: /<script\b(?=[^>]*src=["']https?:\/\/)(?![^>]*integrity=)[^>]*>/i },
];

function audit(files: GodFile[]): Finding[] {
  const out: Finding[] = [];
  for (const f of files) {
    if (f.is_folder || isMeta(f.path) || !f.content || /^data:/i.test(f.content) || f.content.length > 2_000_000) continue;
    const lines = f.content.split("\n");
    for (const rule of RULES) {
      if (rule.only && !rule.only.test(f.path)) continue;
      lines.forEach((text, i) => {
        if (rule.re.test(text)) out.push({ level: rule.level, title: rule.title, fix: rule.fix, path: f.path, line: i + 1, snippet: text.trim().slice(0, 160) });
      });
    }
  }
  const order: Record<Level, number> = { crítico: 0, alto: 1, medio: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]).slice(0, 300);
}

const COLORS: Record<Level, string> = { crítico: "bg-red-600 text-white", alto: "bg-orange-500 text-white", medio: "bg-amber-400 text-black" };

export function SecurityAuditDialog({ files, onClose }: { files: GodFile[]; onClose: () => void }) {
  const findings = useMemo(() => audit(files), [files]);
  const [copied, setCopied] = useState(false);
  const score = Math.max(0, 100 - findings.reduce((s, f) => s + (f.level === "crítico" ? 25 : f.level === "alto" ? 10 : 3), 0));
  const copyAll = async () => {
    await navigator.clipboard.writeText(findings.map((f) => `[${f.level}] ${f.title} — ${f.path}:${f.line}\n  ${f.snippet}\n  Arreglo: ${f.fix}`).join("\n\n"));
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  };
  return (
    <GodShell title="Auditoría de seguridad" icon={<ShieldAlert className="size-5 text-red-500" />} onClose={onClose} wide>
      <div className="mb-4 flex items-center gap-4 rounded-lg border p-3">
        <div className={`grid size-16 place-items-center rounded-full text-xl font-bold ${score >= 90 ? "bg-emerald-500/15 text-emerald-600" : score >= 60 ? "bg-amber-500/15 text-amber-600" : "bg-red-500/15 text-red-600"}`}>{score}</div>
        <div className="flex-1 text-sm">
          <p className="font-semibold">{findings.length === 0 ? "¡Todo limpio! 🛡️ No encontré problemas." : `${findings.length} posibles problemas`}</p>
          <p className="text-muted-foreground">Revisa claves expuestas, código peligroso (XSS, eval) y malas prácticas en todos los archivos.</p>
        </div>
        {findings.length > 0 && <Button size="sm" variant="outline" onClick={() => void copyAll()}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}Copiar</Button>}
      </div>
      <ul className="space-y-2">
        {findings.map((f, i) => (
          <li key={i} className="rounded-md border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2"><span className={`rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${COLORS[f.level]}`}>{f.level}</span><b>{f.title}</b><span className="ml-auto font-mono text-xs text-muted-foreground">{f.path}:{f.line}</span></div>
            <pre className="mt-2 overflow-x-auto rounded bg-muted p-2 text-xs">{f.snippet}</pre>
            <p className="mt-1 text-xs text-muted-foreground">🔧 {f.fix}</p>
          </li>
        ))}
      </ul>
    </GodShell>
  );
}
