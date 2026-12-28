// Pantalla 404 para colaboradores sin permiso: robot propio (SVG dibujado a mano), gris y triste.
export function SadRobot({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} role="img" aria-label="Robot triste">
      <defs>
        <linearGradient id="dr-body" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#a3a8b3" /><stop offset="1" stopColor="#6b7280" /></linearGradient>
        <linearGradient id="dr-head" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#c2c6ce" /><stop offset="1" stopColor="#868b96" /></linearGradient>
      </defs>
      <ellipse cx="100" cy="188" rx="58" ry="7" fill="#000" opacity=".18" />
      <line x1="100" y1="34" x2="100" y2="16" stroke="#7b808b" strokeWidth="4" strokeLinecap="round" />
      <circle cx="100" cy="13" r="6" fill="#9ca3af" />
      <rect x="44" y="34" width="112" height="78" rx="22" fill="url(#dr-head)" stroke="#5b606b" strokeWidth="3" />
      <rect x="32" y="60" width="12" height="26" rx="5" fill="#7b808b" />
      <rect x="156" y="60" width="12" height="26" rx="5" fill="#7b808b" />
      <rect x="58" y="48" width="84" height="50" rx="14" fill="#3f434c" />
      <path d="M70 66 q9 -8 18 0" stroke="#d1d5db" strokeWidth="4" fill="none" strokeLinecap="round" transform="rotate(12 79 64)" />
      <path d="M112 66 q9 -8 18 0" stroke="#d1d5db" strokeWidth="4" fill="none" strokeLinecap="round" transform="rotate(-12 121 64)" />
      <circle cx="80" cy="74" r="5" fill="#d1d5db" />
      <circle cx="120" cy="74" r="5" fill="#d1d5db" />
      <path d="M79 82 q2 8 0 10 q-2 -2 0 -10" fill="#93c5fd" opacity=".9" />
      <path d="M86 92 q14 -10 28 0" stroke="#d1d5db" strokeWidth="4" fill="none" strokeLinecap="round" />
      <rect x="88" y="112" width="24" height="8" fill="#5b606b" />
      <rect x="56" y="120" width="88" height="58" rx="16" fill="url(#dr-body)" stroke="#5b606b" strokeWidth="3" />
      <rect x="78" y="134" width="44" height="24" rx="6" fill="#4b5059" />
      <text x="100" y="151" textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="12" fontWeight="700" fill="#9ca3af">404</text>
      <path d="M56 132 q-22 14 -18 42" stroke="#7b808b" strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M144 132 q22 14 18 42" stroke="#7b808b" strokeWidth="9" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Blocked404({ onExit }: { onExit?: () => void }) {
  const exit = onExit ?? (() => { window.location.href = "/"; });
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-zinc-100 px-6 text-center text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
      <SadRobot className="w-44 grayscale" />
      <h1 className="font-mono text-5xl font-bold tracking-tight text-zinc-500">Error 404</h1>
      <p className="max-w-sm text-sm text-zinc-500">No encontramos esta página. El propietario del espacio no te dio permiso para verla.</p>
      <button type="button" onClick={exit} className="mt-2 rounded-full bg-zinc-600 px-6 py-2 text-sm font-semibold text-white shadow hover:bg-zinc-700 focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-zinc-400">Salir</button>
    </main>
  );
}
