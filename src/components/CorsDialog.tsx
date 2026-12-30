import { useState } from "react";
import { X, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CORS_PROXY } from "@/lib/depofGateway";

// Icono propio de CORS: dos webs conectadas por una flecha que va y vuelve.
export function CorsIcon({ className = "size-[15px]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2.5" y="4" width="7" height="7" rx="1.5" /><rect x="14.5" y="13" width="7" height="7" rx="1.5" />
      <path d="M9.5 7.5h5a3 3 0 0 1 3 3V13" /><path d="M15.5 11l2 2 2-2" />
      <path d="M14.5 16.5h-5a3 3 0 0 1-3-3V11" /><path d="M8.5 13l-2-2-2 2" />
    </svg>
  );
}

export const CORS_SNIPPET = `// Proxy CORS gratis de Depof 🎄
// Pon delante de cualquier URL: ${CORS_PROXY}?url=
const CORS = "${CORS_PROXY}?url=";

// GET
const res = await fetch(CORS + encodeURIComponent("https://api.ejemplo.com/datos"));
const data = await res.json();

// POST (también PUT, PATCH y DELETE)
await fetch(CORS + encodeURIComponent("https://api.ejemplo.com/enviar"), {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ hola: "mundo" }),
});

// Límites: 60 peticiones por minuto, cuerpos hasta 2 MB, respuestas hasta 15 MB.
// No pongas claves secretas en el navegador: cualquiera puede verlas.`;

export function CorsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  if (!open) return null;
  const copy = async () => { await navigator.clipboard.writeText(CORS_SNIPPET); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-2 sm:p-4" role="dialog" aria-label="Proxy CORS gratis">
      <div className="relative flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border bg-background shadow-lg">
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2 className="flex items-center gap-2 font-mono text-lg font-bold"><CorsIcon className="size-5 text-primary" /> CORS</h2>
          <button onClick={onClose} className="text-muted-foreground" aria-label="Cerrar"><X className="size-5" /></button>
        </div>
        <div className="space-y-4 overflow-y-auto p-5">
          <pre className="max-h-[50vh] overflow-auto rounded-md bg-muted p-3 text-[11px] leading-relaxed"><code>{CORS_SNIPPET}</code></pre>
          <Button className="w-full" onClick={() => void copy()}>{copied ? <><Check /> ¡Copiado!</> : <><Copy /> Copiar código</>}</Button>
          <p className="rounded-md border border-red-500/30 bg-gradient-to-r from-red-500/10 via-green-600/10 to-red-500/10 p-4 text-center text-sm leading-relaxed">
            🎄 Te regalamos este proxy CORS gratis por Navidad. ¡Feliz Navidad! 🎁<br />
            Levanta tus webs de afuera sin tener que montar tu propio servidor. ✨
          </p>
        </div>
      </div>
    </div>
  );
}
