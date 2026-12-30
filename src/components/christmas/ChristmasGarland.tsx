const COLORS = ["#ef4444", "#facc15", "#22c55e", "#38bdf8", "#f472b6", "#fb923c"];

/**
 * Guirnalda navideña de Depof: cable con focos que parpadean, estrellas y esferas. Solo SVG/CSS, sin emojis.
 * Ocupa su propia franja (no se superpone a los botones) y no recibe clics.
 */
export function ChristmasGarland({ bulbs = 64, className = "" }: { bulbs?: number; className?: string }) {
  const width = bulbs * 40;
  const points = Array.from({ length: bulbs }, (_, i) => {
    const x = 20 + i * 40;
    const y = 6 + (i % 2 === 0 ? 0 : 5);
    return { x, y };
  });
  const wire = points.reduce((d, p, i) => (i === 0 ? `M0 4 Q10 ${p.y + 2} ${p.x} ${p.y}` : `${d} Q${p.x - 20} ${p.y + 6} ${p.x} ${p.y}`), "") + ` Q${width - 10} 10 ${width} 4`;
  return (
    <div className={`depof-garland ${className}`} aria-hidden="true">
      <svg viewBox={`0 0 ${width} 26`} width={width} height={26} className="depof-garland__svg">
        <path d={wire} stroke="#1f3b2b" strokeWidth="1.6" fill="none" />
        {points.map((p, i) => {
          const color = COLORS[i % COLORS.length];
          if (i % 7 === 3) {
            return (
              <g key={i} className="depof-garland__star" style={{ animationDelay: `${(i % 5) * 0.35}s` }} transform={`translate(${p.x} ${p.y + 9})`}>
                <path d="M0-6 1.8-1.9 6.2-1.9 2.7.9 4 5.3 0 2.7-4 5.3-2.7.9-6.2-1.9-1.8-1.9z" fill="#fde68a" stroke="#d4a017" strokeWidth=".6" />
              </g>
            );
          }
          if (i % 7 === 6) {
            return (
              <g key={i} className="depof-garland__ornament" transform={`translate(${p.x} ${p.y})`}>
                <rect x="-1.8" y="0" width="3.6" height="2.6" rx=".6" fill="#c9a227" />
                <circle cx="0" cy="8" r="5.4" fill={color} />
                <path d="M-3.6 7.2a4 4 0 0 1 7.2 0" stroke="#fff" strokeOpacity=".55" strokeWidth=".9" fill="none" />
              </g>
            );
          }
          return (
            <g key={i} transform={`translate(${p.x} ${p.y})`}>
              <rect x="-1.6" y="0" width="3.2" height="3" rx=".6" fill="#4b5563" />
              <ellipse className="depof-garland__bulb" style={{ color, animationDelay: `${(i % 6) * 0.27}s` }} cx="0" cy="8" rx="3.3" ry="5" fill="currentColor" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
