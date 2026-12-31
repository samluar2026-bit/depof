/** Icono propio de Depof Browser (no es de lucide): órbita de colores con el cohete-motor de Depof al centro. */
export function DepofBrowserIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={`depof-browser-icon ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <g className="depof-browser-icon__orbit">
      <path d="M12 2.5a9.5 9.5 0 0 1 8.6 5.5" stroke="#4285F4" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M20.9 9.6a9.5 9.5 0 0 1-3.4 10" stroke="#34A853" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M15.6 20.8a9.5 9.5 0 0 1-11-4.2" stroke="#FBBC05" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M3.4 14.6A9.5 9.5 0 0 1 10 2.7" stroke="#EA4335" strokeWidth="2.2" strokeLinecap="round" />
      </g>
      <g className="depof-browser-icon__rocket">
        <path d="M12 6.2c1.9 1.4 2.8 3.4 2.8 5.8v2.6H9.2V12c0-2.4.9-4.4 2.8-5.8z" fill="currentColor" />
        <circle cx="12" cy="10.6" r="1.1" fill="#fff" />
        <path d="M9.2 13.2l-1.4 1.8v.9h1.4zM14.8 13.2l1.4 1.8v.9h-1.4z" fill="currentColor" />
        <path className="depof-browser-icon__flame" d="M10.6 15.2h2.8L12 18.3z" fill="#FF8A1F" />
      </g>
    </svg>
  );
}
