// Enlaces de acciones de Depof: https://depof.lovable.app/accion/<acción>?...
//   crear-espacio?nombre=Mi tienda[&icono=globe][&decoracion=banner][&oculto=1]
//   abrir-espacio?id=<id del espacio>
// Si la persona no ha entrado, el enlace se guarda y se retoma al iniciar sesión.
export const PENDING_ACTION_KEY = "depof-pending-action";
export const ACTIONS = ["crear-espacio", "abrir-espacio"] as const;
export type DepofAction = (typeof ACTIONS)[number];

export function createSpaceLink(name: string, opts: { icono?: string; decoracion?: string; oculto?: boolean } = {}, origin = typeof window !== "undefined" ? window.location.origin : "https://depof.lovable.app") {
  const q = new URLSearchParams({ nombre: name.trim() });
  if (opts.icono && opts.icono !== "none") q.set("icono", opts.icono);
  if (opts.decoracion && opts.decoracion !== "clean") q.set("decoracion", opts.decoracion);
  if (opts.oculto) q.set("oculto", "1");
  return `${origin}/accion/crear-espacio?${q.toString()}`;
}

export function openSpaceLink(id: string, origin = typeof window !== "undefined" ? window.location.origin : "https://depof.lovable.app") {
  return `${origin}/accion/abrir-espacio?id=${encodeURIComponent(id)}`;
}

export function rememberPendingAction(path: string) {
  if (!path.startsWith("/accion/")) return;
  try { sessionStorage.setItem(PENDING_ACTION_KEY, path); } catch { /* */ }
}

/** Devuelve (y borra) el enlace de acción pendiente, solo si es de Depof. */
export function takePendingAction(): string | null {
  try {
    const p = sessionStorage.getItem(PENDING_ACTION_KEY);
    sessionStorage.removeItem(PENDING_ACTION_KEY);
    return p && p.startsWith("/accion/") && !p.startsWith("//") ? p : null;
  } catch { return null; }
}
