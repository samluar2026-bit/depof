import { useCallback, useEffect, useState } from "react";
import { Check, X, LoaderCircle, ShieldCheck, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type OwnSpace = { id: string; name: string };
type PendingRequest = { request_id: string; requester_name: string; created_at: string };
type AcceptedAccess = { request_id: string; requester_name: string; space_ids: string[] };

export function AccountAccessPanel({ ownSpaces }: { ownSpaces: OwnSpace[] }) {
  const [ownerName, setOwnerName] = useState("");
  const [sending, setSending] = useState(false);
  const [pending, setPending] = useState<PendingRequest[]>([]);
  const [accepted, setAccepted] = useState<AcceptedAccess[]>([]);
  const [active, setActive] = useState<PendingRequest | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [rejectedId, setRejectedId] = useState<string | null>(null);
  useEffect(() => { if (!feedback) return; const timer = window.setTimeout(() => setFeedback(""), 6500); return () => window.clearTimeout(timer); }, [feedback]);

  const refresh = useCallback(async () => {
    const [{ data, error }, { data: grants }] = await Promise.all([
      supabase.rpc("depof_list_account_access_requests"),
      supabase.rpc("depof_list_accepted_account_access"),
    ]);
    if (!error) setPending((data ?? []) as PendingRequest[]);
    setAccepted((grants ?? []) as AcceptedAccess[]);
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 12000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const sendRequest = async () => {
    if (!ownerName.trim() || sending) return;
    setSending(true);
    try {
      const { error } = await supabase.rpc("depof_request_account_access", { p_owner_name: ownerName.trim() });
      if (error) throw error;
      setFeedback("Lo hemos enviado al propietario. Cuando te acepte y seleccione los espacios, tendrás acceso a ellos hasta que lo revoque.");
      setOwnerName("");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "No se pudo enviar la solicitud.");
    } finally { setSending(false); }
  };

  const decide = async (accept: boolean) => {
    if (!active || busy) return;
    if (accept && all && !window.confirm("PELIGRO: vas a conceder acceso a TODOS tus espacios actuales. El acceso permitirá editar esos espacios. ¿Confirmas?")) return;
    const ids = all ? ownSpaces.map((space) => space.id) : selected;
    if (accept && ids.length === 0) { onNotice("Selecciona al menos un espacio."); return; }
    setBusy(true);
    try {
      const { error } = await supabase.rpc("depof_decide_account_access", {
        p_request_id: active.request_id, p_accept: accept, p_space_ids: accept ? ids : [],
      });
      if (error) throw error;
      setPending((items) => items.filter((item) => item.request_id !== active.request_id));
      setActive(null); setSelected([]); setAll(false);
      setFeedback(accept ? "Acceso concedido a los espacios seleccionados." : "Vale.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "No se pudo responder la solicitud.");
    } finally { setBusy(false); }
  };

  const first = pending[0];
  const revoke = async (requestId: string) => {
    if (busy || !window.confirm("¿Revocar el acceso de esta persona a los espacios que autorizaste?")) return;
    setBusy(true);
    const { error } = await supabase.rpc("depof_revoke_account_access", { p_request_id: requestId });
    setBusy(false);
    if (error) setFeedback(error.message);
    else { setFeedback("Acceso revocado."); void refresh(); }
  };

  const rejectFirst = async () => {
    if (!first || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc("depof_decide_account_access", { p_request_id: first.request_id, p_accept: false, p_space_ids: [] });
    setBusy(false);
    if (error) { setFeedback(error.message); return; }
    setRejectedId(first.request_id);
    window.setTimeout(() => { setPending((items) => items.filter((item) => item.request_id !== first.request_id)); setRejectedId(null); }, 650);
  };

  return <section className="mb-6 space-y-3">
    {feedback && <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">{feedback}</div>}
    <div className="rounded-2xl border border-emerald-500/25 bg-card p-4">
      <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-5 text-emerald-500" />Solicitar acceso a espacios</div>
      <p className="mt-1 text-sm text-muted-foreground">Escribe el nombre de Depof del propietario. No necesitas su contraseña.</p>
      <div className="mt-3 flex gap-2">
        <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} maxLength={60} placeholder="Nombre del propietario"
          className="min-w-0 flex-1 rounded-lg border bg-background px-3 py-2" />
        <button type="button" disabled={sending || !ownerName.trim()} onClick={() => void sendRequest()}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {sending ? <LoaderCircle className="size-4 animate-spin" /> : "Enviar"}
        </button>
      </div>
    </div>

    {first && <div className={`depof-access-notice fixed left-1/2 top-4 z-[95] w-[min(94vw,520px)] -translate-x-1/2 rounded-2xl border border-emerald-500/40 bg-zinc-950 p-4 text-white shadow-2xl transition-all duration-500 ${rejectedId === first.request_id ? "-translate-y-5 opacity-0" : ""}`}>
      <div className="flex items-start gap-3">
        <div className="relative mt-0.5 shrink-0 rounded-lg bg-white/10 p-2">
          <UserRound className="size-6 text-emerald-400" />
          {rejectedId === first.request_id && <X className="absolute inset-0 m-auto size-5 text-red-500" />}
          <span className="absolute -left-1 -top-4 text-xl" aria-hidden="true">🎅</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-semibold">{rejectedId === first.request_id ? <><X className="size-5 text-red-500" />Vale.</> : <><span className="relative inline-block">D<span className="relative inline-block">e<span className="absolute -top-4 left-0 text-base">🎅</span></span>pof</span>: Te ha enviado {first.requester_name} una solicitud para unirse a tus espacios. ¿Quieres aceptarla?</>}</p>
          {!active && rejectedId !== first.request_id && <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => { setActive(first); setSelected([]); setAll(false); }}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">Aceptar</button>
            <button type="button" disabled={busy} onClick={() => void rejectFirst()} className="rounded-lg border border-white/20 px-4 py-2 text-sm font-semibold">Rechazar</button>
          </div>}
        </div>
      </div>
      {active?.request_id === first.request_id && <div className="mt-4 border-t border-white/15 pt-3">
        <p className="mb-2 text-sm font-semibold">Elige los espacios que podrá editar:</p>
        <div className="max-h-52 space-y-1 overflow-y-auto overscroll-contain pr-1">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-400/30 p-2 text-sm">
            <input type="checkbox" checked={all} onChange={(e) => { setAll(e.target.checked); setSelected([]); }} />
            <span className="font-semibold">Todos los espacios ({ownSpaces.length})</span>
          </label>
          {ownSpaces.map((space) => <label key={space.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 p-2 text-sm">
            <input type="checkbox" disabled={all} checked={selected.includes(space.id)}
              onChange={(e) => setSelected((items) => e.target.checked ? [...items, space.id] : items.filter((id) => id !== space.id))} />
            <span className="min-w-0 break-words">{space.name}</span>
          </label>)}
        </div>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button type="button" disabled={busy} onClick={() => { setActive(null); setSelected([]); setAll(false); }}
            className="rounded-lg border border-white/20 px-3 py-2 text-sm">Volver</button>
          <button type="button" disabled={busy || (!all && selected.length === 0)} onClick={() => void decide(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold disabled:opacity-50">
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}Listo
          </button>
        </div>
      </div>}
    </div>}
    {accepted.length > 0 && <div className="rounded-2xl border bg-card p-4">
      <p className="font-semibold">Accesos autorizados</p>
      <div className="mt-2 space-y-2">{accepted.map((grant) => <div key={grant.request_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm">
        <span>{grant.requester_name} · {grant.space_ids.length} espacios</span>
        <button type="button" disabled={busy} onClick={() => void revoke(grant.request_id)} className="rounded-md border border-red-500/40 px-3 py-1.5 text-red-600 disabled:opacity-50">Revocar</button>
      </div>)}</div>
    </div>}
  </section>;
}
