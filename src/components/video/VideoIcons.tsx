// Iconos propios de «Generar Un vídeo» (pintados con los colores de Depof) y «Gestionar los vídeos».
export function DepofVideoIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`depof-video-icon ${className}`} aria-hidden="true">
      <path className="depof-video-speed" d="M1 11h3M0.5 14h3.5M1.5 17h2.5" stroke="#facc15" strokeWidth="1.4" strokeLinecap="round" />
      <g className="depof-video-reel r1"><circle cx="8.5" cy="5" r="3.2" fill="var(--primary)" /><circle cx="8.5" cy="5" r="1" fill="var(--card)" /><path d="M8.5 2.3v1.2M8.5 6.5v1.2M5.8 5h1.2M10 5h1.2" stroke="var(--card)" strokeWidth=".9" strokeLinecap="round" /></g>
      <g className="depof-video-reel r2"><circle cx="15" cy="5.5" r="2.6" fill="#a855f7" /><circle cx="15" cy="5.5" r=".8" fill="var(--card)" /><path d="M15 3.3v1M15 6.7v1M12.8 5.5h1M16.2 5.5h1" stroke="var(--card)" strokeWidth=".8" strokeLinecap="round" /></g>
      <rect x="5" y="9" width="13" height="10" rx="2.4" fill="var(--primary)" />
      <rect x="5" y="9" width="13" height="3" rx="1.5" fill="#fff" opacity=".22" />
      <path d="M18 12.5l4.5-2.6v8.2L18 15.5z" fill="#a855f7" />
      <path className="depof-video-play" d="M10 11.8v4.4l3.6-2.2z" fill="var(--card)" />
      <circle className="depof-video-rec" cx="16.2" cy="10.9" r=".9" fill="#ef4444" />
    </svg>
  );
}

export function ManageVideosIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`depof-video-gear ${className}`} aria-hidden="true">
      <g className="depof-video-gear-spin">
        <path d="M12 2.5l1.4 2.3 2.6-.7.6 2.6 2.6.6-.7 2.6 2.3 1.4-2.3 1.4.7 2.6-2.6.6-.6 2.6-2.6-.7L12 21.5l-1.4-2.3-2.6.7-.6-2.6-2.6-.6.7-2.6L3.2 12l2.3-1.4-.7-2.6 2.6-.6.6-2.6 2.6.7z" fill="var(--primary)" />
        <circle cx="12" cy="12" r="4.6" fill="var(--card)" />
      </g>
      <path d="M10.6 10v4l3.2-2z" fill="var(--primary)" />
    </svg>
  );
}
