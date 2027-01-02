import { useCallback, useEffect, useRef, useState } from "react";
import { PartyPopper } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Notice = { id: string; space: string };

// Aviso arriba para el colaborador: «Te ha aceptado <espacio>».
// Solo sale si la persona está en Depof cuando el dueño la aprueba y se va solo a los 5 s.
// Si no estaba (o no lo vio en esos 5 s), el aviso se pierde: no vuelve a salir después.
export function CollabApprovedBanner() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const pending = useRef<Map<string, string>>(new Map()); // id de la solicitud → id del espacio
  const lastName = useRef<string | null>(null);

  const check = useCallback(async () => {
    const me = localStorage.getItem("depof-name");
    if (me !== lastName.current) { pending.current.clear(); lastName.current = me; }
    if (!me) return;
    const { data, error } = await supabase.from("members").select("id, space_id, status").ilike("user_name", me);
    if (error || !data) return;
    const approvedNow: { id: string; space_id: string }[] = [];
    const stillPending = new Map<string, string>();
    for (const row of data) {
      if (row.status === "approved") { if (pending.current.has(row.id)) approvedNow.push(row); }
      else stillPending.set(row.id, row.space_id);
    }
    pending.current = stillPending;
    const first = approvedNow[0];
    if (!first) return;
    const { data: space } = await supabase.from("spaces").select("name").eq("id", first.space_id).maybeSingle();
    setNotice({ id: first.id, space: space?.name ?? "un espacio" });
  }, []);

  useEffect(() => {
    void check();
    const timer = window.setInterval(() => void check(), 3000);
    return () => window.clearInterval(timer);
  }, [check]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [notice]);

  if (!notice) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[75] flex justify-center px-3">
      <div key={notice.id} role="status" aria-live="polite" className="depof-license-alert relative w-full max-w-md overflow-hidden rounded-2xl border border-emerald-500/40 bg-card p-4 text-card-foreground shadow-2xl">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600"><PartyPopper className="size-5" /></span>
          <div className="min-w-0">
            <p className="font-semibold">Te ha aceptado <span className="text-emerald-600">{notice.space}</span></p>
            <p className="text-sm text-muted-foreground">Ya eres colaborador: puedes editar este espacio.</p>
          </div>
        </div>
        <span aria-hidden className="depof-approved-timer absolute inset-x-0 bottom-0 h-1 origin-left bg-emerald-500" />
      </div>
    </div>
  );
}
