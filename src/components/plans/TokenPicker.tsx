// Selector de tokens de los agentes (Def y Agente). Solo se puede elegir con el Plan Pro.
import { useEffect, useState } from "react";
import { Lock } from "lucide-react";

export const TOKEN_OPTIONS = [
  { value: 2048, label: "Rápida · 2K", hint: "Respuestas cortas y veloces" },
  { value: 4096, label: "Normal · 4K", hint: "Para la mayoría de tareas" },
  { value: 8192, label: "Amplia · 8K", hint: "Archivos y cambios más largos" },
  { value: 16384, label: "Máxima · 16K", hint: "Webs grandes de una vez" },
] as const;

export function useAgentTokens(agent: "def" | "agente", isPro: boolean, fallback: number) {
  const storage = `depof:tokens:${agent}`;
  const [tokens, setTokens] = useState(fallback);
  useEffect(() => {
    const saved = Number(typeof localStorage !== "undefined" ? localStorage.getItem(storage) : 0);
    if (TOKEN_OPTIONS.some((o) => o.value === saved)) setTokens(saved);
  }, [storage]);
  const choose = (value: number) => { setTokens(value); try { localStorage.setItem(storage, String(value)); } catch { /* sin espacio */ } };
  return { tokens: isPro ? tokens : fallback, choose };
}

export function TokenPicker({ isPro, value, onChange, dark = false }: { isPro: boolean; value: number; onChange: (v: number) => void; dark?: boolean }) {
  const base = dark ? "border-white/10 bg-white/[0.04] text-white/70" : "border bg-background text-muted-foreground";
  if (!isPro) return (
    <p className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] ${base}`} title="Consigue el Plan Pro con DPS en Planes, en el inicio de Depof">
      <Lock className="size-3" aria-hidden="true" /> Elegir tokens: Plan Pro
    </p>
  );
  return (
    <label className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${base}`}>
      Tokens
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label="Tokens por respuesta" className={`bg-transparent font-semibold outline-none ${dark ? "text-yellow-300 [&>option]:bg-[#0b0c10]" : "text-primary"}`}>
        {TOKEN_OPTIONS.map((o) => <option key={o.value} value={o.value} title={o.hint}>{o.label}</option>)}
      </select>
    </label>
  );
}
