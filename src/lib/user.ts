// Nombre de Depof del usuario actual.
// Personas: sale de su cuenta real (sesión de Supabase Auth con Google). Sin sesión → hay que entrar.
// Bots/IA (navegador automatizado): pueden entrar solo con un nombre que no pertenezca a ninguna cuenta,
// sin credenciales.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { claimDepofName } from "@/lib/depofIdentity.functions";
import { isAutomatedClient } from "@/lib/depofEntry";

const KEY = "depof-name";
export const ACCOUNT_FLAG = "depof-account-session";

let resolving: Promise<string | null> | null = null;
const listeners = new Set<(n: string | null) => void>();

function publish(n: string | null) {
  try {
    if (n) localStorage.setItem(KEY, n); else localStorage.removeItem(KEY);
  } catch { /* */ }
  listeners.forEach((l) => l(n));
}

async function nameForSession(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) {
    try { localStorage.removeItem(ACCOUNT_FLAG); } catch { /* */ }
    // Sin cuenta: solo los bots/IA pueden seguir con el nombre guardado.
    let legacy: string | null = null;
    try { legacy = localStorage.getItem(KEY); } catch { /* */ }
    return legacy && isAutomatedClient() ? legacy : null;
  }
  const fromMeta = session.user.app_metadata?.["depof_name"];
  let name = typeof fromMeta === "string" && fromMeta.trim() ? fromMeta.trim() : null;
  if (!name) {
    let preferred: string | undefined;
    try { preferred = localStorage.getItem(KEY) ?? undefined; } catch { /* */ }
    const res = await claimDepofName({ data: { accessToken: session.access_token, preferred } });
    name = res.name;
    await supabase.auth.refreshSession().catch(() => {});
  }
  try { localStorage.setItem(ACCOUNT_FLAG, "1"); } catch { /* */ }
  return name;
}

export function resolveUserName(force = false): Promise<string | null> {
  if (!resolving || force) {
    resolving = nameForSession()
      .then((n) => { publish(n); return n; })
      .catch((e) => { resolving = null; throw e; });
  }
  return resolving;
}

/** Token de la sesión real (Google), o null si es un bot/IA o no hay sesión. */
export async function accountAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

if (typeof window !== "undefined") {
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT") void resolveUserName(true).catch(() => {});
  });
}

export function useUserName() {
  const [name, setName] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    const l = (n: string | null) => { if (alive) setName(n); };
    listeners.add(l);
    resolveUserName()
      .then((n) => { if (alive) { setName(n); setReady(true); } })
      .catch((e) => { if (alive) { setError(e instanceof Error ? e.message : "No se pudo abrir tu cuenta."); setName(null); setReady(true); } });
    return () => { alive = false; listeners.delete(l); };
  }, []);
  /** save(nombre): bots/IA o tras renombrar. save(null): cerrar sesión de verdad. */
  const save = (n: string | null) => {
    if (n) { publish(n); setName(n); return; }
    try { localStorage.removeItem(ACCOUNT_FLAG); } catch { /* */ }
    publish(null); setName(null);
    void supabase.auth.signOut({ scope: "local" }).catch(() => {});
  };
  // El correo real de Google no se muestra; Depof usa su dirección @depof_<id>.bit.
  return { name, displayName: name, email: null as string | null, ready, save, error };
}
