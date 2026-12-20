import { useEffect, useState, type FormEvent } from "react";
import { LockKeyhole, X } from "lucide-react";
import { setSitePassword, sitePasswordEnabled } from "@/lib/depofSite";

// Solo lo abre el propietario del espacio. La contraseña se pide en la web publicada (/p/<dominio>), no en la vista previa.
export function SitePasswordDialog({ spaceId, domain, onClose, onChanged }: { spaceId: string; domain: string | null; onClose: () => void; onChanged: (on: boolean) => void }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  useEffect(() => { void sitePasswordEnabled(spaceId).then(setEnabled).catch(() => setEnabled(false)); }, [spaceId]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(""); setDone("");
    if (password.length < 4) { setError("La contraseña debe tener mínimo 4 caracteres."); return; }
    if (password !== confirm) { setError("Las contraseñas no coinciden."); return; }
    setBusy(true);
    try {
      await setSitePassword(spaceId, current, password);
      setEnabled(true); onChanged(true);
      setCurrent(""); setPassword(""); setConfirm("");
      setDone("✅ Contraseña guardada. Tu web publicada ahora la pedirá para entrar.");
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    setError(""); setDone("");
    if (!current) { setError("Escribe la contraseña actual para quitarla."); return; }
    setBusy(true);
    try {
      await setSitePassword(spaceId, current, "");
      setEnabled(false); onChanged(false);
      setCurrent("");
      setDone("Contraseña quitada. Tu web publicada ya es libre para todos.");
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const field = "w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary";
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Contraseña de web">
      <form onSubmit={(e) => void save(e)} className="relative w-full max-w-sm space-y-3 rounded-lg border bg-background p-5 shadow-lg">
        <button type="button" onClick={onClose} className="absolute right-3 top-3 rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
        <div className="text-center">
          <LockKeyhole className="mx-auto mb-2 size-10 text-primary" />
          <h2 className="font-mono text-lg font-bold">Contraseña de web</h2>
          <p className="text-sm text-muted-foreground">
            {enabled === null ? "Cargando…" : enabled ? "Tu web publicada está protegida con contraseña." : "Pon una contraseña y solo quien la sepa podrá entrar a tu web publicada."}
          </p>
          {!domain && <p className="mt-1 text-xs text-orange-600">Aún no has publicado este espacio: la contraseña se aplicará cuando lo publiques.</p>}
        </div>
        {enabled && <input className={field} type="password" placeholder="Contraseña actual" value={current} onChange={(e) => setCurrent(e.target.value)} maxLength={72} autoComplete="current-password" />}
        <input className={field} type="password" placeholder={enabled ? "Nueva contraseña" : "Contraseña"} value={password} onChange={(e) => setPassword(e.target.value)} minLength={4} maxLength={72} autoComplete="new-password" />
        <input className={field} type="password" placeholder="Repite la contraseña" value={confirm} onChange={(e) => setConfirm(e.target.value)} maxLength={72} autoComplete="new-password" />
        {error && <p className="text-sm text-destructive">{error}</p>}
        {done && <p className="text-sm text-green-700">{done}</p>}
        <button type="submit" disabled={busy || enabled === null} className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">{busy ? "Guardando…" : enabled ? "Cambiar contraseña" : "Guardar contraseña"}</button>
        {enabled && <button type="button" disabled={busy} onClick={() => void remove()} className="w-full rounded-md border px-4 py-2 text-sm font-medium text-destructive disabled:opacity-60">Quitar contraseña</button>}
        <p className="text-center text-[11px] text-muted-foreground">Solo se pide en la web publicada, no en la vista previa.</p>
      </form>
    </div>
  );
}
