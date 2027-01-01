import type { BranchSpeed } from "@/lib/depofBranches";

// Iconos SVG propios de las ramas. La animación va según la actividad de la rama:
// rápido (se usó hace poco), natural (en los últimos días) o lento (rama tranquila).
export function BranchIcon({ speed = "natural", main = false, className = "" }: { speed?: BranchSpeed; main?: boolean; className?: string }) {
  if (main) {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={`depof-branch-icon depof-branch-${speed} ${className}`} aria-hidden="true">
        <path className="depof-branch-trunk" d="M12 21V6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path className="depof-branch-flow" d="M12 21V6" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 15" />
        <circle cx="12" cy="4.5" r="2.5" fill="currentColor" />
        <path className="depof-branch-crown" d="M8.5 1.8 10 3.2 12 1.2l2 2 1.5-1.4" stroke="#facc15" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="12" cy="20.5" r="2" fill="currentColor" opacity=".55" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`depof-branch-icon depof-branch-${speed} ${className}`} aria-hidden="true">
      <path d="M6 20V4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".55" />
      <path className="depof-branch-arm" d="M6 15c0-5 12-3 12-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path className="depof-branch-flow" d="M6 15c0-5 12-3 12-9" stroke="#a855f7" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 18" />
      <circle cx="6" cy="20" r="2" fill="currentColor" opacity=".55" />
      <circle className="depof-branch-leaf" cx="18" cy="5" r="2.6" fill="currentColor" />
    </svg>
  );
}
