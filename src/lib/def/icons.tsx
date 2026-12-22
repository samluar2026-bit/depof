// Iconos SVG pintados de Def. La IA elige cuál usar en cada paso.
import { useId, type ReactElement } from "react";

type P = { size?: number; className?: string };
const G = ({ id, a, b }: { id: string; a: string; b: string }) => (
  <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
);

const ICONS: Record<string, (id: string) => ReactElement> = {
  buscar: (id) => (<><defs><G id={id} a="#7dd3fc" b="#2563eb" /></defs><circle cx="10.5" cy="10.5" r="6.5" fill={`url(#${id})`} opacity=".25" /><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke={`url(#${id})`} strokeWidth="2.4" /><path d="m15.5 15.5 5 5" stroke="#1d4ed8" strokeWidth="3" strokeLinecap="round" /><path d="M8 8.5a3.5 3.5 0 0 1 3-1.6" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" opacity=".8" /></>),
  carpeta: (id) => (<><defs><G id={id} a="#fde68a" b="#f59e0b" /></defs><path d="M2.5 6.5a2 2 0 0 1 2-2h4.2l2 2.2h8.8a2 2 0 0 1 2 2v9.8a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z" fill={`url(#${id})`} /><path d="M2.5 9.5h19" stroke="#b45309" strokeWidth="1.2" opacity=".5" /></>),
  archivo: (id) => (<><defs><G id={id} a="#f1f5f9" b="#94a3b8" /></defs><path d="M6 2.5h8l5 5v13a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20.5v-16A2 2 0 0 1 6 2.5z" fill={`url(#${id})`} /><path d="M14 2.5v5h5" fill="#cbd5e1" /><path d="M8 12h8M8 15h8M8 18h5" stroke="#475569" strokeWidth="1.4" strokeLinecap="round" /></>),
  codigo: (id) => (<><defs><G id={id} a="#a78bfa" b="#6d28d9" /></defs><rect x="2" y="3.5" width="20" height="17" rx="3.5" fill={`url(#${id})`} /><path d="m9 9-3 3 3 3M15 9l3 3-3 3M13 8l-2 8" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></>),
  editar: (id) => (<><defs><G id={id} a="#fdba74" b="#ea580c" /></defs><path d="M15.5 3.8a2.4 2.4 0 0 1 3.4 0l1.3 1.3a2.4 2.4 0 0 1 0 3.4L9.3 19.4 4 20.5l1.1-5.3z" fill={`url(#${id})`} /><path d="m13.8 5.5 4.7 4.7" stroke="#7c2d12" strokeWidth="1.3" /><path d="M5.1 15.2 8.8 18.9" stroke="#fff" strokeWidth="1.2" opacity=".6" /></>),
  crear: (id) => (<><defs><G id={id} a="#6ee7b7" b="#059669" /></defs><circle cx="12" cy="12" r="9.5" fill={`url(#${id})`} /><path d="M12 7.5v9M7.5 12h9" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></>),
  borrar: (id) => (<><defs><G id={id} a="#fca5a5" b="#dc2626" /></defs><path d="M5.5 7.5h13l-1.1 12a2 2 0 0 1-2 1.8H8.6a2 2 0 0 1-2-1.8z" fill={`url(#${id})`} /><rect x="3.5" y="4.5" width="17" height="3" rx="1.5" fill="#b91c1c" /><path d="M9.5 3h5" stroke="#b91c1c" strokeWidth="2" strokeLinecap="round" /><path d="M10 11v6M14 11v6" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" /></>),
  renombrar: (id) => (<><defs><G id={id} a="#67e8f9" b="#0891b2" /></defs><rect x="2" y="6" width="20" height="12" rx="3" fill={`url(#${id})`} /><path d="M6 10h6M6 14h4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" /><path d="M16 8v8M14.5 8h3M14.5 16h3" stroke="#083344" strokeWidth="1.5" strokeLinecap="round" /></>),
  cohete: (id) => (<><defs><G id={id} a="#c4b5fd" b="#db2777" /></defs><path d="M14.5 3.5c3 .2 5.8 3 6 6l-7.3 7.3-6-6z" fill={`url(#${id})`} /><circle cx="15.5" cy="8.5" r="1.8" fill="#fff" /><path d="m7.2 10.8-3.5.6 2.6-3.6h3.6zM13.2 16.8l-.6 3.5 3.6-2.6v-3.6z" fill="#7c3aed" /><path d="M6 15.5c-1.6 1-2.3 3.2-2.5 5 1.8-.2 4-.9 5-2.5z" fill="#f59e0b" /></>),
  seo: (id) => (<><defs><G id={id} a="#86efac" b="#16a34a" /></defs><rect x="3" y="3" width="18" height="18" rx="4" fill={`url(#${id})`} /><path d="M7 16.5V13M11 16.5V9.5M15 16.5v-5M19 7l-4 3-3-2-5 3.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></>),
  espacio: (id) => (<><defs><G id={id} a="#5eead4" b="#4f46e5" /></defs><rect x="2.5" y="2.5" width="19" height="19" rx="5" fill={`url(#${id})`} /><rect x="6" y="6" width="5" height="5" rx="1.3" fill="#fff" opacity=".95" /><rect x="13" y="6" width="5" height="5" rx="1.3" fill="#fff" opacity=".6" /><rect x="6" y="13" width="5" height="5" rx="1.3" fill="#fff" opacity=".6" /><rect x="13" y="13" width="5" height="5" rx="1.3" fill="#fff" opacity=".95" /></>),
  escudo: (id) => (<><defs><G id={id} a="#fde047" b="#ca8a04" /></defs><path d="M12 2.5 20 5.5v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z" fill={`url(#${id})`} /><path d="m8.5 12 2.4 2.4 4.6-4.8" stroke="#422006" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></>),
  rayo: (id) => (<><defs><G id={id} a="#fef08a" b="#f97316" /></defs><path d="M13.5 2 4.5 13.5h6.5L9.5 22l9.5-12h-6.6z" fill={`url(#${id})`} stroke="#c2410c" strokeWidth=".8" strokeLinejoin="round" /></>),
  cerebro: (id) => (<><defs><G id={id} a="#f9a8d4" b="#a21caf" /></defs><path d="M9 3.5a3 3 0 0 0-3 2.8 3 3 0 0 0-2 4.7 3.2 3.2 0 0 0 1 5 3 3 0 0 0 4 3.5V3.5zM15 3.5a3 3 0 0 1 3 2.8 3 3 0 0 1 2 4.7 3.2 3.2 0 0 1-1 5 3 3 0 0 1-4 3.5V3.5z" fill={`url(#${id})`} /><path d="M12 4v16M7 9.5c1.5 0 2.5 1 2.5 2.5M17 9.5c-1.5 0-2.5 1-2.5 2.5" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" opacity=".85" /></>),
  reloj: (id) => (<><defs><G id={id} a="#93c5fd" b="#4338ca" /></defs><circle cx="12" cy="12" r="9.5" fill={`url(#${id})`} /><circle cx="12" cy="12" r="7" fill="#eef2ff" /><path d="M12 7.5V12l3 2" stroke="#3730a3" strokeWidth="2" strokeLinecap="round" /></>),
  check: (id) => (<><defs><G id={id} a="#4ade80" b="#15803d" /></defs><circle cx="12" cy="12" r="9.5" fill={`url(#${id})`} /><path d="m7.5 12.3 3 3 6-6.3" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></>),
  lista: (id) => (<><defs><G id={id} a="#e0e7ff" b="#818cf8" /></defs><rect x="3" y="3" width="18" height="18" rx="4" fill={`url(#${id})`} /><circle cx="7.5" cy="8" r="1.3" fill="#3730a3" /><circle cx="7.5" cy="12" r="1.3" fill="#3730a3" /><circle cx="7.5" cy="16" r="1.3" fill="#3730a3" /><path d="M10.5 8h6M10.5 12h6M10.5 16h4" stroke="#3730a3" strokeWidth="1.6" strokeLinecap="round" /></>),
  pincel: (id) => (<><defs><G id={id} a="#f0abfc" b="#e11d48" /></defs><path d="M20.5 3.5c-3 1-8 5.5-10 8.5l1.5 1.5c3-2 7.5-7 8.5-10z" fill="#78350f" /><path d="M9.5 13c-2.5 0-4 1.8-4 3.8 0 1.6-1 2.4-2 2.9 4 1.2 8.2-.1 8-4.7z" fill={`url(#${id})`} /></>),
  globo: (id) => (<><defs><G id={id} a="#67e8f9" b="#2563eb" /></defs><circle cx="12" cy="12" r="9.5" fill={`url(#${id})`} /><path d="M2.5 12h19M12 2.5c2.8 2.6 4 5.8 4 9.5s-1.2 6.9-4 9.5c-2.8-2.6-4-5.8-4-9.5s1.2-6.9 4-9.5z" stroke="#fff" strokeWidth="1.3" fill="none" opacity=".85" /></>),
  estrella: (id) => (<><defs><G id={id} a="#fde68a" b="#f59e0b" /></defs><path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z" fill={`url(#${id})`} stroke="#b45309" strokeWidth=".8" strokeLinejoin="round" /></>),
  herramienta: (id) => (<><defs><G id={id} a="#cbd5e1" b="#475569" /></defs><path d="M14.7 3.3a5 5 0 0 0-5.9 6.4L3.3 15.2a2.2 2.2 0 0 0 3.1 3.1l5.5-5.5a5 5 0 0 0 6.4-5.9l-3 3-2.7-.6-.6-2.7z" fill={`url(#${id})`} /><circle cx="5.2" cy="16.9" r="1" fill="#fff" /></>),
  ojo: (id) => (<><defs><G id={id} a="#a5f3fc" b="#0e7490" /></defs><path d="M1.8 12C4 7.5 7.7 5 12 5s8 2.5 10.2 7C20 16.5 16.3 19 12 19S4 16.5 1.8 12z" fill={`url(#${id})`} /><circle cx="12" cy="12" r="3.6" fill="#fff" /><circle cx="12" cy="12" r="1.8" fill="#164e63" /></>),
  bicho: (id) => (<><defs><G id={id} a="#fca5a5" b="#b91c1c" /></defs><ellipse cx="12" cy="13.5" rx="5.5" ry="6.5" fill={`url(#${id})`} /><circle cx="12" cy="6.5" r="3" fill="#7f1d1d" /><path d="M12 8v12M6.5 11 3 9.5M6.5 15H3M6.5 18.5 4 20.5M17.5 11 21 9.5M17.5 15H21M17.5 18.5 20 20.5" stroke="#7f1d1d" strokeWidth="1.4" strokeLinecap="round" /></>),
  paquete: (id) => (<><defs><G id={id} a="#fcd34d" b="#b45309" /></defs><path d="M12 2.5 21 7v10l-9 4.5L3 17V7z" fill={`url(#${id})`} /><path d="m3 7 9 4.5L21 7M12 11.5v10" stroke="#78350f" strokeWidth="1.3" strokeLinejoin="round" /><path d="m7.5 4.8 9 4.5" stroke="#fff" strokeWidth="1.3" opacity=".6" /></>),
};

export function DefIcon({ name, size = 18, className = "" }: P & { name?: string }) {
  const render = ICONS[name ?? ""] ?? ICONS["rayo"]!;
  const id = "defg" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">{render(id)}</svg>;
}

export const DEF_ICON_NAMES = Object.keys(ICONS);
