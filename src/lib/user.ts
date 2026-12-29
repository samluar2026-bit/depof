import { useEffect, useState } from "react";
const KEY = "depof-name";
const DISPLAY_KEY = "depof-display-name";
const EMAIL_KEY = "depof-email";
export const DEPOF_ACCOUNTS_FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-accounts";

export type DepofSession = { identity: string; displayName?: string | null; email?: string | null };

/**
 * `name` es la identidad de la cuenta (la que usan espacios y permisos).
 * Si varias cuentas comparten nombre, la identidad de las nuevas es su correo @depof.bit,
 * así no se mezclan; `displayName` es el nombre que se muestra.
 */
export function useUserName() {
  const [name, setName] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const stored = localStorage.getItem(KEY);
    setName(stored);
    setDisplayName(localStorage.getItem(DISPLAY_KEY) || stored);
    setEmail(localStorage.getItem(EMAIL_KEY));
    setReady(true);
    if (stored && !localStorage.getItem(EMAIL_KEY)) {
      void fetch(DEPOF_ACCOUNTS_FN, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "whoami", identity: stored }) })
        .then((r) => r.ok ? r.json() : null)
        .then((d: DepofSession | null) => {
          if (!d?.email || localStorage.getItem(KEY) !== stored) return;
          localStorage.setItem(EMAIL_KEY, d.email); setEmail(d.email);
          if (d.displayName) { localStorage.setItem(DISPLAY_KEY, d.displayName); setDisplayName(d.displayName); }
        })
        .catch(() => { /* sin conexión: se muestra el nombre */ });
    }
  }, []);
  const save = (n: string | DepofSession | null) => {
    if (!n) {
      localStorage.removeItem(KEY); localStorage.removeItem(DISPLAY_KEY); localStorage.removeItem(EMAIL_KEY);
      setName(null); setDisplayName(null); setEmail(null);
      return;
    }
    const s: DepofSession = typeof n === "string" ? { identity: n, displayName: n } : n;
    localStorage.setItem(KEY, s.identity);
    localStorage.setItem(DISPLAY_KEY, s.displayName || s.identity);
    if (s.email) localStorage.setItem(EMAIL_KEY, s.email); else localStorage.removeItem(EMAIL_KEY);
    setName(s.identity); setDisplayName(s.displayName || s.identity); setEmail(s.email ?? null);
  };
  return { name, displayName: displayName ?? name, email, ready, save };
}
