// Hook del plan de Depof (Free o Pro) y los DPS del usuario.
// Guarda una copia en localStorage para que el editor, Def y Publicar sepan el plan al instante.
import { useCallback, useEffect, useState } from "react";
import { buyProPlan, getDepofAccount, type DepofAccount } from "@/lib/depofPlan.functions";

const key = (name: string) => `depof:plan:${name.trim().toLocaleLowerCase()}`;

export function cachedPlan(name: string | null | undefined): "free" | "pro" {
  if (!name || typeof localStorage === "undefined") return "free";
  try { return (JSON.parse(localStorage.getItem(key(name)) || "null") as DepofAccount | null)?.plan === "pro" ? "pro" : "free"; } catch { return "free"; }
}

export function useDepofPlan(name: string | null | undefined) {
  const [account, setAccount] = useState<DepofAccount | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!name) { setAccount(null); return; }
    try { const saved = localStorage.getItem(key(name)); if (saved) setAccount(JSON.parse(saved)); } catch { /* copia dañada */ }
  }, [name]);

  const store = (a: DepofAccount) => { setAccount(a); try { localStorage.setItem(key(a.name), JSON.stringify(a)); } catch { /* sin espacio */ } };

  const refresh = useCallback(async () => {
    if (!name) return;
    setLoading(true); setError("");
    try { store(await getDepofAccount({ data: { name } })); }
    catch { setError("No se pudieron cargar tus DPS."); }
    finally { setLoading(false); }
  }, [name]);

  useEffect(() => { void refresh(); }, [refresh]);

  const buyPro = async () => {
    if (!name) return { ok: false, error: "Entra con tu nombre primero." };
    setLoading(true); setError("");
    try {
      const r = await buyProPlan({ data: { name } });
      store(r.account);
      if (!r.ok) setError(r.error ?? "No se pudo comprar.");
      return r;
    } catch { setError("No se pudo comprar. Inténtalo de nuevo."); return { ok: false, error: "No se pudo comprar." }; }
    finally { setLoading(false); }
  };

  const plan = account?.plan ?? cachedPlan(name);
  return { account, plan, isPro: plan === "pro", loading, error, refresh, buyPro };
}
