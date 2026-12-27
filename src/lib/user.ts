import { useEffect, useState } from "react";
const KEY = "depof-name";
export function useUserName() {
  const [name, setName] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { setName(localStorage.getItem(KEY)); setReady(true); }, []);
  const save = (n: string | null) => { if (n) localStorage.setItem(KEY, n); else localStorage.removeItem(KEY); setName(n); };
  return { name, ready, save };
}
