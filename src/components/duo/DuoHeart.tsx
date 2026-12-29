import { useCallback, useEffect, useState } from "react";
import { Check, Heart, Loader2, Send, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { DUO_EDIT_DPS, DUO_FILE, decideDuo, normName, parseDuo, sendDuoRequest, type DuoRequest } from "@/lib/depofDuo";

type DuoSpace = { id: string; name: string; owner_name: string };

/** Corazón rojo de Duo. */
export function RedHeart({ className = "size-5" }: { className?: string }) {
  return <Heart className={`${className} fill-red-500 text-red-500`} aria-hidden="true" />;
}

/** Aviso arriba con animación de abrir. Se cierra solo. */
export function DuoTopNotice({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 5000); return () => clearTimeout(t); }, [text, onDone]);
  return (
    <div role="status" aria-live="polite" className="duo-notice fixed left-1/2 top-4 z-[90] flex w-[min(92vw,440px)] items-start gap-3 rounded-2xl border border-red-500/30 bg-card px-4 py-3 shadow-2xl">
      <RedHeart className="mt-0.5 size-5 shrink-0" />
      <p className="flex-1 text-sm font-medium">{text}</p>
      <button type="button" onClick={onDone} aria-label="Cerrar aviso" className="text-muted-foreground hover:text-foreground"><X className="size-4" /></button>
    </div>
  );
}

function Overlay({ children, onClose, label }: { children: React.ReactNode; onClose?: (() => void) | undefined; label: string }) {
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}>
      <div className="duo-pop w-full max-w-md rounded-3xl border bg-card p-6 shadow-2xl sm:p-7" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

/** Botón gris (icono de avión de papel, sin texto) de la tarjeta del espacio para colaboradores aprobados. */
export function DuoCardButton({ status, className = "", onClick, spaceName }: { status?: DuoRequest["status"] | undefined; className?: string; onClick: () => void; spaceName: string }) {
  if (status === "accepted") return <span title="Sois Duo ❤️" aria-label={`Eres Duo en ${spaceName}`} className={`absolute top-2 inline-flex size-9 items-center justify-center rounded-md bg-muted ${className}`}><RedHeart className="size-5" /></span>;
  return (
    <button type="button" onClick={onClick} title="Duo de corazón" aria-label={`Enviar un corazón de Amigo al propietario de ${spaceName}`}
      className={`absolute top-2 inline-flex size-9 items-center justify-center rounded-md bg-muted text-muted-foreground transition hover:bg-muted/70 hover:text-foreground ${className}`}>
      <Send className="size-[18px]" />
    </button>
  );
}

/** Colaborador: «¿Deseas darle un corazón de Amigo?» Sí / No. */
export function DuoAskDialog({ space, userName, onClose, onNotice }: { space: DuoSpace; userName: string; onClose: () => void; onNotice: (t: string) => void }) {
  const [busy, setBusy] = useState(false);
  const yes = async () => {
    setBusy(true);
    try {
      const r = await sendDuoRequest(space.id, userName);
      onNotice(r === "sent" ? "De acuerdo, lo hemos enviado al propietario del espacio." : r === "pending" ? `Ya se lo enviaste a ${space.owner_name}. Espera a que lo acepte.` : `Ya eres Duo de ${space.owner_name}.`);
    } catch (e) { onNotice("No se pudo enviar el corazón: " + (e instanceof Error ? e.message : "inténtalo de nuevo.")); }
    finally { setBusy(false); onClose(); }
  };
  return (
    <Overlay onClose={busy ? undefined : onClose} label="Corazón de Amigo">
      <div className="text-center">
        <RedHeart className="duo-beat mx-auto size-16" />
        <h2 className="mt-4 text-2xl font-bold leading-tight">¿Deseas darle un corazón de Amigo?</h2>
        <p className="mt-2 text-sm text-muted-foreground">Se lo enviaremos a <b className="text-foreground">{space.owner_name}</b>, propietario de «{space.name}».</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-xl border px-4 py-3 font-semibold hover:bg-muted disabled:opacity-50">No</button>
          <button type="button" onClick={() => void yes()} disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-500 px-4 py-3 font-semibold text-white hover:bg-red-600 disabled:opacity-60">{busy ? <Loader2 className="size-4 animate-spin" /> : <Heart className="size-4 fill-white" />}Sí</button>
        </div>
      </div>
    </Overlay>
  );
}

const STEPS = ["Conoce a tu Duo", "Elige su rol", "Hazlo oficial"];

/** Propietario: pasos de aprobación del Duo. */
function DuoStepsDialog({ request, space, onClose, onDone }: { request: DuoRequest; space: DuoSpace; onClose: () => void; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [role, setRole] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const finish = async () => {
    setBusy(true); setErr("");
    try { await decideDuo(space.id, request.id, true); onDone(); }
    catch (e) { setErr(e instanceof Error ? e.message : "No se pudo terminar."); setBusy(false); }
  };
  return (
    <Overlay onClose={busy ? undefined : onClose} label="Pasos para aceptar el Duo">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xl font-bold"><RedHeart />Aceptar Duo</h2>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Cerrar" className="text-muted-foreground hover:text-foreground"><X className="size-5" /></button>
      </div>
      <ol className="mt-4 flex gap-2" aria-label="Pasos">
        {STEPS.map((label, i) => (
          <li key={label} className="flex-1">
            <div className={`h-1.5 rounded-full ${i <= step ? "bg-red-500" : "bg-muted"}`} />
            <p className={`mt-1.5 text-[11px] font-medium ${i === step ? "text-foreground" : "text-muted-foreground"}`}>{i + 1}. {label}</p>
          </li>
        ))}
      </ol>
      <div className="mt-5 min-h-28">
        {step === 0 && <div className="duo-pop space-y-2 text-sm"><p><b className="text-base">{request.from}</b> quiere ser tu Duo en «{space.name}».</p><p className="text-muted-foreground">Es colaborador aprobado de este espacio. Te lo pidió el {new Date(request.at).toLocaleDateString()}.</p></div>}
        {step === 1 && <div className="duo-pop space-y-3 text-sm">
          <p>Como Duo, <b>{request.from}</b> tendrá este rol en tu espacio:</p>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3">
            <input type="checkbox" checked={role} onChange={(e) => setRole(e.target.checked)} className="mt-0.5 size-4 accent-red-500" />
            <span>Puede crear variables en las <b>Herramientas Pro</b> de «{space.name}».</span>
          </label>
          {!role && <p className="text-xs text-amber-500">El rol de variables viene incluido con el Duo: márcalo para seguir.</p>}
        </div>}
        {step === 2 && <div className="duo-pop space-y-2 text-sm"><p>Todo listo. Pulsa <b>Terminar</b> y {request.from} será tu Duo ❤️.</p>{err && <p className="text-destructive">{err}</p>}</div>}
      </div>
      <div className="mt-2 flex justify-between gap-2">
        <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || busy} className="rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-40">Atrás</button>
        {step < 2
          ? <button type="button" onClick={() => setStep((s) => s + 1)} disabled={step === 1 && !role} className="rounded-lg bg-red-500 px-5 py-2 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-50">Siguiente</button>
          : <button type="button" onClick={() => void finish()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-red-500 px-5 py-2 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-60">{busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Terminar</button>}
      </div>
      <div className="mt-6 rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-sm">
        <p className="font-semibold">Los beneficios son:</p>
        <ul className="mt-2 space-y-1.5">
          <li>• Tú y tu Duo ganan {DUO_EDIT_DPS} DPS cada uno cuando tu Duo edita un archivo del espacio (máximo una vez por archivo cada hora) ✓</li>
          <li className="flex flex-wrap items-center gap-1">• Rol disponible: puede crear variables en las Herramientas Pro del espacio tuyo de {space.owner_name} <RedHeart className="size-4" /></li>
        </ul>
      </div>
    </Overlay>
  );
}

/** Propietario: aviso arriba «Alguien te ha enviado un Duo de corazón…» con Aceptar / No me sirve. */
export function DuoOwnerInbox({ spaces, onNotice }: { spaces: DuoSpace[]; onNotice: (t: string) => void }) {
  const [pending, setPending] = useState<{ space: DuoSpace; request: DuoRequest }[]>([]);
  const [steps, setSteps] = useState<{ space: DuoSpace; request: DuoRequest } | null>(null);
  const [busy, setBusy] = useState(false);
  const ids = spaces.map((s) => s.id).join(",");
  const refresh = useCallback(async () => {
    if (!spaces.length) { setPending([]); return; }
    const { data } = await supabase.from("files").select("space_id, content").eq("path", DUO_FILE).in("space_id", spaces.map((s) => s.id));
    const byId = new Map(spaces.map((s) => [s.id, s]));
    setPending((data ?? []).flatMap((row) => {
      const space = byId.get(row.space_id);
      if (!space) return [];
      return parseDuo(row.content).requests.filter((r) => r.status === "pending" && normName(r.from) !== normName(space.owner_name)).map((request) => ({ space, request }));
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  useEffect(() => { void refresh(); const t = setInterval(() => void refresh(), 15000); return () => clearInterval(t); }, [refresh]);
  const first = pending.find((p) => p.request.id !== steps?.request.id);
  const decline = async () => {
    if (!first) return;
    setBusy(true);
    try { await decideDuo(first.space.id, first.request.id, false); } catch { /* se vuelve a mostrar en el próximo refresco */ }
    setPending((list) => list.filter((p) => p.request.id !== first.request.id));
    setBusy(false);
  };
  return (
    <>
      {first && !steps && (
        <div role="alertdialog" aria-label="Duo de corazón" className="duo-notice fixed left-1/2 top-4 z-[85] w-[min(94vw,480px)] rounded-2xl border border-red-500/30 bg-card p-4 shadow-2xl">
          <div className="flex items-start gap-3">
            <RedHeart className="duo-beat mt-0.5 size-6 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Alguien te ha enviado un Duo de corazón de {first.request.from}. ¿Deseas aceptarlo?</p>
              <p className="mt-0.5 text-xs text-muted-foreground">En tu espacio «{first.space.name}»</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setSteps(first)} disabled={busy} className="rounded-lg bg-red-500 px-3 py-2 text-sm font-semibold text-white hover:bg-red-600">Aceptar</button>
            <button type="button" onClick={() => void decline()} disabled={busy} className="rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-muted">No me sirve</button>
          </div>
        </div>
      )}
      {steps && <DuoStepsDialog request={steps.request} space={steps.space} onClose={() => setSteps(null)} onDone={() => {
        setPending((list) => list.filter((p) => p.request.id !== steps.request.id));
        setSteps(null);
        onNotice("¡Has terminado! Es tu Duo ❤️");
      }} />}
    </>
  );
}

/** Espacios donde el usuario es colaborador aprobado (no propietario) y su estado de Duo. */
export function useDuoCollab(userName: string | null, spaces: DuoSpace[]) {
  const [collab, setCollab] = useState<Record<string, DuoRequest["status"] | "none">>({});
  const ids = spaces.map((s) => s.id).join(",");
  const refresh = useCallback(async () => {
    if (!userName || !spaces.length) { setCollab({}); return; }
    const me = normName(userName);
    const { data: members } = await supabase.from("members").select("space_id, user_name, status").in("space_id", spaces.map((s) => s.id)).eq("status", "approved");
    const owners = new Map(spaces.map((s) => [s.id, normName(s.owner_name)]));
    const mine = [...new Set((members ?? []).filter((m) => normName(m.user_name) === me && owners.get(m.space_id) !== me).map((m) => m.space_id))];
    if (!mine.length) { setCollab({}); return; }
    const { data: duoRows } = await supabase.from("files").select("space_id, content").eq("path", DUO_FILE).in("space_id", mine);
    const next: Record<string, DuoRequest["status"] | "none"> = Object.fromEntries(mine.map((id) => [id, "none"]));
    for (const row of duoRows ?? []) {
      const r = parseDuo(row.content).requests.find((x) => normName(x.from) === me && x.status !== "declined");
      if (r) next[row.space_id] = r.status;
    }
    setCollab(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userName, ids]);
  useEffect(() => { void refresh(); const t = setInterval(() => void refresh(), 20000); return () => clearInterval(t); }, [refresh]);
  return { collab, refresh };
}
