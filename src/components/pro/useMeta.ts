import { useCallback, useEffect, useState } from "react";
import { readMeta, writeMeta } from "@/lib/depofMeta";

// Lee y guarda un archivo .depof/<name>.json, refrescando cada 8 s para ver cambios de colaboradores.
export function useMeta<T>(spaceId: string, name: string, fallback: T) {
  const [value, setValue] = useState<T>(fallback);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try { setValue(await readMeta<T>(spaceId, name, fallback)); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo leer."); }
    finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceId, name]);
  useEffect(() => { void refresh(); const t = setInterval(() => void refresh(), 8000); return () => clearInterval(t); }, [refresh]);
  const update = useCallback(async (change: (current: T) => T) => {
    const latest = await readMeta<T>(spaceId, name, fallback);
    const next = change(latest);
    setValue(next);
    try { await writeMeta(spaceId, name, next); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar."); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceId, name]);
  return { value, loading, error, update, refresh };
}
