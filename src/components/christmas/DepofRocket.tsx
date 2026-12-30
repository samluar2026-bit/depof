/**
 * Cohete propio de Depof (no es de lucide): cuerpo, ventana, aletas y llama del motor animada.
 * Se usa en las decoraciones navideñas.
 */
export function DepofRocket({ className = "", title }: { className?: string; title?: string }) {
  return (
    <svg className={`depof-rocket ${className}`} viewBox="0 0 32 64" fill="none" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <defs>
        <linearGradient id="depof-rocket-body" x1="0" x2="1">
          <stop offset="0" stopColor="#e9f8ee" />
          <stop offset=".55" stopColor="#ffffff" />
          <stop offset="1" stopColor="#b9d8c4" />
        </linearGradient>
        <linearGradient id="depof-rocket-flame" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6c2" />
          <stop offset=".45" stopColor="#ffb534" />
          <stop offset="1" stopColor="#ff5a2a" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g className="depof-rocket__flame">
        <path d="M11 45c0 7 2.4 12 5 17 2.6-5 5-10 5-17z" fill="url(#depof-rocket-flame)" />
        <path d="M13.5 45c0 4 1.1 7 2.5 9.6 1.4-2.6 2.5-5.6 2.5-9.6z" fill="#fffbe6" opacity=".9" />
      </g>
      <path d="M16 2c-6 6-8.5 15-8.5 26v14h17V28C24.5 17 22 8 16 2z" fill="url(#depof-rocket-body)" stroke="#1f6f43" strokeWidth="1.2" />
      <path d="M16 2c-2.4 2.4-4.2 5.4-5.4 9h10.8C20.2 7.4 18.4 4.4 16 2z" fill="#d93636" />
      <circle cx="16" cy="21" r="4.2" fill="#0b2a1a" stroke="#22c55e" strokeWidth="1.6" />
      <circle cx="14.8" cy="19.8" r="1.2" fill="#9cf2bd" />
      <path d="M7.5 30 2 40v5l5.5-3z" fill="#22c55e" stroke="#1f6f43" strokeWidth="1" />
      <path d="M24.5 30 30 40v5l-5.5-3z" fill="#22c55e" stroke="#1f6f43" strokeWidth="1" />
      <rect x="11" y="41.5" width="10" height="4" rx="1.2" fill="#3f4a44" />
      <path d="M10 34h12" stroke="#d93636" strokeWidth="1.6" />
    </svg>
  );
}

/** Cielo con cohetes Depof que despegan y explotan en fuegos artificiales dorados. */
export function DepofRocketSky({ count = 3, className = "" }: { count?: number; className?: string }) {
  return (
    <div className={`depof-rocket-sky ${className}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="depof-rocket-sky__lane">
          <DepofRocket className="depof-rocket-sky__rocket" />
          <i className="depof-rocket-sky__burst" />
        </span>
      ))}
    </div>
  );
}
