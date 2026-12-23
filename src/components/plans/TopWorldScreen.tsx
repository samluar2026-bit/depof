import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ExternalLink, Loader2, X } from "lucide-react";
import { getMyWebsites, getTopWebsites } from "@/lib/depofPlan.functions";
import type { SpaceScore } from "@/lib/depofRank";

function Trophy() {
  return (
    <svg viewBox="0 0 240 240" className="depof-trophy mx-auto h-56 w-56 overflow-visible sm:h-72 sm:w-72" role="img" aria-label="Trofeo de oro">
      <defs>
        <linearGradient id="tg-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff4b0" /><stop offset=".35" stopColor="#ffd34d" /><stop offset=".7" stopColor="#e9a412" /><stop offset="1" stopColor="#a8670a" />
        </linearGradient>
        <linearGradient id="tg-gold-dark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d99a12" /><stop offset="1" stopColor="#8a5206" />
        </linearGradient>
        <linearGradient id="tg-base" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b4566" /><stop offset="1" stopColor="#1b2033" />
        </linearGradient>
        <radialGradient id="tg-glow" cx=".5" cy=".45" r=".5">
          <stop offset="0" stopColor="#ffd34d" stopOpacity=".55" /><stop offset="1" stopColor="#ffd34d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="120" cy="105" r="110" fill="url(#tg-glow)" className="depof-trophy__glow" />
      <path d="M62 52H34c0 34 14 56 40 62" fill="none" stroke="url(#tg-gold-dark)" strokeWidth="12" strokeLinecap="round" />
      <path d="M178 52h28c0 34-14 56-40 62" fill="none" stroke="url(#tg-gold-dark)" strokeWidth="12" strokeLinecap="round" />
      <path d="M58 36h124v34c0 42-27 72-62 72S58 112 58 70z" fill="url(#tg-gold)" stroke="#8a5206" strokeWidth="2" />
      <path d="M76 46c0 40 8 70 34 84-26-6-42-32-42-62V46z" fill="#fff8d0" opacity=".55" />
      <ellipse cx="120" cy="36" rx="62" ry="9" fill="#ffe892" stroke="#8a5206" strokeWidth="2" />
      <path d="M108 142h24l-4 30h-16z" fill="url(#tg-gold-dark)" />
      <rect x="86" y="170" width="68" height="14" rx="4" fill="url(#tg-gold)" stroke="#8a5206" strokeWidth="2" />
      <rect x="70" y="184" width="100" height="34" rx="6" fill="url(#tg-base)" stroke="#11152a" strokeWidth="2" />
      <rect x="92" y="194" width="56" height="14" rx="3" fill="url(#tg-gold)" />
      <path d="m120 62 7 14 15 2-11 10 3 15-14-7-14 7 3-15-11-10 15-2z" fill="#fff6c2" stroke="#c4860c" strokeWidth="1.5" />
      <g className="depof-trophy__sparkles" fill="#fff6c2">
        <path d="m40 24 3 7 7 3-7 3-3 7-3-7-7-3 7-3z" /><path d="m204 96 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" /><path d="m196 18 2 4 4 2-4 2-2 4-2-4-4-2 4-2z" />
      </g>
    </svg>
  );
}

const medal = (rank: number) => (rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `#${rank}`);

function Row({ s, mine }: { s: SpaceScore; mine: boolean }) {
  const best = [...s.checks].filter((c) => c.points === c.max && c.max > 0).slice(0, 3).map((c) => c.label);
  return (
    <li className={`depof-rise flex items-center gap-3 rounded-2xl border bg-card p-3 sm:p-4 ${mine ? "border-primary/60" : ""} ${s.rank <= 3 ? "shadow-[0_0_30px_rgba(250,204,21,0.12)]" : ""}`} style={{ animationDelay: `${Math.min(s.rank, 20) * 40}ms` }}>
      <span className={`w-12 shrink-0 text-center font-mono font-bold ${s.rank <= 3 ? "text-2xl" : "text-muted-foreground"}`}>{medal(s.rank)}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <Link to="/space/$id" params={{ id: s.id }} className="truncate font-mono font-semibold hover:text-primary">{s.name}</Link>
          {mine && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">tuya</span>}
        </div>
        <p className="truncate text-xs text-muted-foreground">de {s.owner_name}{best.length ? ` · ${best.join(" · ")}` : ""}</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-gradient-to-r from-yellow-500 to-yellow-300" style={{ width: `${s.score}%` }} /></div>
      </div>
      <div className="shrink-0 text-right">
        <div className="font-mono text-lg font-bold">{s.score}</div>
        <div className="text-[11px] text-muted-foreground">puntos</div>
      </div>
      {s.domain && <a href={`/p/${s.domain}`} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-lg border p-2 text-muted-foreground hover:text-primary" aria-label={`Abrir ${s.name}`}><ExternalLink className="size-4" /></a>}
    </li>
  );
}

export function TopWorldScreen({ userName, onClose }: { userName: string; onClose: () => void }) {
  const [items, setItems] = useState<SpaceScore[] | null>(null);
  const [mine, setMine] = useState<SpaceScore[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);

  useEffect(() => {
    let alive = true;
    Promise.all([getTopWebsites({ data: { limit: 50 } }), getMyWebsites({ data: { name: userName } })])
      .then(([top, own]) => { if (!alive) return; setItems(top.items); setTotal(top.total); setMine(own); })
      .catch((cause: unknown) => {
        if (!alive) return;
        const message = cause instanceof Error ? cause.message : cause && typeof cause === "object" && "message" in cause && typeof cause.message === "string" ? cause.message : String(cause);
        setError(message || "Error desconocido al cargar el TOP.");
      });
    return () => { alive = false; };
  }, [userName]);

  const myBest = mine[0];
  const isMine = (s: SpaceScore) => s.owner_name.trim().toLocaleLowerCase() === userName.trim().toLocaleLowerCase();

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="top-title" className="depof-screen fixed inset-0 z-50 overflow-y-auto bg-background text-foreground">
      <div className="depof-screen__aurora depof-screen__aurora--gold" aria-hidden="true" />
      <button onClick={onClose} className="fixed right-4 top-4 z-10 rounded-full border bg-card/80 p-2 text-muted-foreground backdrop-blur hover:text-foreground" aria-label="Cerrar TOP"><X className="size-5" /></button>
      <div className="relative mx-auto max-w-3xl px-5 pb-16 pt-10">
        <div className="depof-rise text-center">
          <Trophy />
          <h1 id="top-title" className="mt-2 text-3xl font-bold tracking-tight sm:text-5xl">TOP en el Mundo</h1>
          <p className="mx-auto mt-3 max-w-lg text-muted-foreground">Depof revisa todas las webs creadas en los espacios y las ordena por rendimiento y calidad.</p>
        </div>

        {myBest && (
          <div className="depof-rise mt-8 rounded-2xl border border-primary/40 bg-primary/10 p-4 text-center text-sm" style={{ animationDelay: "150ms" }}>
            Tu mejor web, <b className="font-mono">{myBest.name}</b>, está en el puesto <b className="text-primary">#{myBest.rank}</b> de {total} con <b>{myBest.score}</b> puntos.
          </div>
        )}

        <h2 className="mt-10 text-center text-xl font-bold tracking-tight sm:text-2xl">TOPS de Websites</h2>
        {error && <p role="alert" className="mt-6 text-center text-red-400">{error}</p>}
        {!items && !error && <p className="mt-8 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Revisando las webs…</p>}
        {items && items.length === 0 && <p className="mt-8 text-center text-muted-foreground">Aún no hay webs en el TOP.</p>}
        {items && items.length > 0 && <ol className="mt-5 space-y-2.5">{items.map((s) => <Row key={s.id} s={s} mine={isMine(s)} />)}</ol>}
        {items && <p className="mt-6 text-center text-xs text-muted-foreground">Mostrando {items.length} de {total} webs. El TOP se actualiza cada pocos minutos.</p>}
      </div>
    </div>
  );
}
