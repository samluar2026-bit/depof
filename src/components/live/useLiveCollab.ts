// Edición multijugador en vivo: quién está en el espacio, qué archivo tiene abierto
// y lo que escribe cada uno. Usa Realtime (presence + broadcast) del Supabase
// independiente de Depof: no crea tablas ni guarda nada.
import { useEffect, useMemo, useRef, useState } from "react";
import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import { DEPOF_DB_KEY } from "@/lib/depofDb";

const liveDb = createClient("https://gcvxwimitqytrracyjlt.supabase.co", DEPOF_DB_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, storageKey: "depof-live" },
  realtime: { params: { eventsPerSecond: 8 } },
});

const COLORS = ["#f97316", "#22c55e", "#3b82f6", "#a855f7", "#ec4899", "#eab308", "#14b8a6", "#ef4444"];
const colorFor = (name: string) => COLORS[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length]!;
const MAX_BROADCAST = 180_000; // caracteres; archivos más grandes solo muestran presencia

export type LivePeer = { key: string; name: string; path: string; color: string; typing: boolean };
export type RemoteDraft = { key: string; name: string; color: string; path: string; content: string; at: number };

export function useLiveCollab({ spaceId, name, path, draft, dirty, canEdit }: {
  spaceId: string; name: string; path: string; draft: string; dirty: boolean; canEdit: boolean;
}) {
  const [peers, setPeers] = useState<LivePeer[]>([]);
  const [remote, setRemote] = useState<RemoteDraft | null>(null);
  const [connected, setConnected] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const keyRef = useRef(typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()));
  const pathRef = useRef(path);
  const lastSent = useRef<string | null>(null);
  const appliedRemote = useRef<string | null>(null);
  const typingTimer = useRef<number | null>(null);
  const color = useMemo(() => colorFor(name || "?"), [name]);

  useEffect(() => { pathRef.current = path; setRemote(null); lastSent.current = null; }, [path]);

  useEffect(() => {
    if (!spaceId || !name) return;
    const key = keyRef.current;
    const ch = liveDb.channel(`depof-live:${spaceId}`, { config: { presence: { key }, broadcast: { self: false } } });
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState<{ name: string; path: string; color: string; typing?: boolean }>();
      const list: LivePeer[] = [];
      for (const [k, metas] of Object.entries(state)) {
        if (k === key) continue;
        const m = metas[metas.length - 1];
        if (m) list.push({ key: k, name: m.name, path: m.path, color: m.color, typing: !!m.typing });
      }
      setPeers(list);
    });
    ch.on("broadcast", { event: "draft" }, ({ payload }) => {
      const p = payload as RemoteDraft;
      if (!p || p.path !== pathRef.current || typeof p.content !== "string") return;
      setRemote({ ...p, at: Date.now() });
    });
    ch.subscribe((status) => {
      setConnected(status === "SUBSCRIBED");
      if (status === "SUBSCRIBED") void ch.track({ name, path: pathRef.current, color, typing: false });
    });
    channelRef.current = ch;
    return () => { channelRef.current = null; void liveDb.removeChannel(ch); setPeers([]); setConnected(false); };
  }, [spaceId, name, color]);

  // Avisar qué archivo tengo abierto.
  useEffect(() => { if (connected) void channelRef.current?.track({ name, path, color, typing: false }); }, [path, connected, name, color]);

  // Enviar lo que escribo (cada 500 ms como mucho) a quien tenga el mismo archivo abierto.
  useEffect(() => {
    if (!connected || !canEdit || !dirty || !path) return;
    if (draft === appliedRemote.current || draft === lastSent.current) return;
    if (draft.length > MAX_BROADCAST) return;
    const t = window.setTimeout(() => {
      lastSent.current = draft;
      void channelRef.current?.send({ type: "broadcast", event: "draft", payload: { key: keyRef.current, name, color, path, content: draft, at: Date.now() } });
      void channelRef.current?.track({ name, path, color, typing: true });
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      typingTimer.current = window.setTimeout(() => { void channelRef.current?.track({ name, path: pathRef.current, color, typing: false }); }, 2500);
    }, 500);
    return () => window.clearTimeout(t);
  }, [draft, dirty, connected, canEdit, path, name, color]);

  const markApplied = (content: string) => { appliedRemote.current = content; };
  const samePath = peers.filter((p) => p.path === path);
  return { peers, samePath, remote, clearRemote: () => setRemote(null), markApplied, connected, color };
}
