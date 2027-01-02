import { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { DEPOF_DB_KEY } from "@/lib/depofDb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Phone, PhoneOff, Send, Volume2, VolumeX, X } from "lucide-react";

// El chat y las llamadas viven en tu Supabase "Depof", donde ya existen collab_messages y collab_calls.
const chatDb = createClient("https://gcvxwimitqytrracyjlt.supabase.co", DEPOF_DB_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "depof-chat" } });

// Servidores para conectar el audio entre redes distintas.
// STUN sirve en redes simples; para datos móviles o redes con NAT estricto hace falta TURN.
// Configura VITE_TURN_URL (una o varias URLs separadas por coma), VITE_TURN_USERNAME y VITE_TURN_CREDENTIAL.
const env = ((import.meta as any).env ?? {}) as Record<string, string | undefined>;
const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
  ...(env["VITE_TURN_URL"]
    ? [{ urls: env["VITE_TURN_URL"].split(",").map(u => u.trim()).filter(Boolean), ...(env["VITE_TURN_USERNAME"] !== undefined ? { username: env["VITE_TURN_USERNAME"] } : {}), ...(env["VITE_TURN_CREDENTIAL"] !== undefined ? { credential: env["VITE_TURN_CREDENTIAL"] } : {}) }]
    : []),
];

type Message = { id: string; sender_name: string; recipient_name: string; body: string; created_at: string };
type CallRow = { id: string; caller_name: string; callee_name: string; status: string; offer: RTCSessionDescriptionInit | null; answer: RTCSessionDescriptionInit | null };

export function CollaboratorChat({ spaceId, myName, ownerName, spaceName, members, open, onOpen, onClose }: { spaceId: string; myName: string; ownerName: string; spaceName: string; members: { user_name: string; status: string }[]; open: boolean; onOpen: () => void; onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [call, setCall] = useState<CallRow | null>(null);
  const [recentCalls, setRecentCalls] = useState<CallRow[]>([]);
  const [callState, setCallState] = useState("idle");
  const [error, setError] = useState("");
  const pc = useRef<RTCPeerConnection | null>(null);
  const busy = useRef(false);
  const audio = useRef<HTMLAudioElement>(null);
  const remoteStream = useRef<MediaStream | null>(null);
  const blockedCall = useRef<string | null>(null);
  const [needsTap, setNeedsTap] = useState(false);
  const [muted, setMuted] = useState(false);
  const peers = [...new Set([ownerName, ...members.filter(m => m.status === "approved").map(m => m.user_name)])].filter(n => n && n !== myName);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const { data } = await (chatDb as any).from("collab_messages").select("*").eq("space_id", spaceId).order("created_at", { ascending: true }).limit(200);
      if (alive && data) setMessages(data);
      const { data: calls } = await (chatDb as any).from("collab_calls").select("*").eq("space_id", spaceId).order("updated_at", { ascending: false }).limit(30);
      if (alive && calls) {
        const mine = calls.filter((c: CallRow) => c.caller_name === myName || c.callee_name === myName);
        setRecentCalls(mine.slice(0, 8));
        const active = mine.find((c: CallRow) => c.status === "ringing" || c.status === "accepted");
        if (active) {
          setCall(active);
          if (active.status === "accepted") void syncCall(active);
        } else {
          setCall(previous => { if (previous) void closePeer(); return null; });
        }
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 1600);
    return () => { alive = false; clearInterval(timer); void closePeer(); };
  }, [spaceId, myName]);

  async function closePeer() {
    pc.current?.getSenders().forEach(s => s.track?.stop());
    pc.current?.close(); pc.current = null;
    remoteStream.current = null;
    if (audio.current) audio.current.srcObject = null;
    setNeedsTap(false);
    setCallState("idle");
  }
  // El <audio> vive fuera del panel, así el sonido sigue aunque se cierre el chat.
  function playRemote() {
    const el = audio.current;
    const stream = remoteStream.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    el.play().then(() => setNeedsTap(false)).catch(() => setNeedsTap(true));
  }
  function toggleMute() {
    if (!audio.current) return;
    audio.current.muted = !audio.current.muted;
    setMuted(audio.current.muted);
  }
  async function send() {
    const body = draft.trim();
    if (!body || !selected) return;
    const { data: inserted, error: e } = await (chatDb as any).from("collab_messages").insert({ space_id: spaceId, sender_name: myName, recipient_name: selected, body }).select("id").single();
    if (e) {
      setError(e.message.includes("GUARDIAN_SUSPENDED")
        ? "No puedes enviar mensajes porque tienes una suspensión temporal de Guardian."
        : `No se pudo enviar el mensaje: ${e.message}`);
      return;
    }
    setDraft(""); setError("");
    if (inserted?.id) {
      void fetch("https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/guardian-moderate", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: DEPOF_DB_KEY },
        body: JSON.stringify({ spaceId, messageId: inserted.id }),
      }).catch(() => {});
    }
  }
  async function gather(peer: RTCPeerConnection) {
    if (peer.iceGatheringState === "complete") return;
    await new Promise<void>(resolve => {
      const timeout = setTimeout(resolve, 4000);
      peer.addEventListener("icegatheringstatechange", () => {
        if (peer.iceGatheringState === "complete") { clearTimeout(timeout); resolve(); }
      });
    });
  }
  async function syncCall(row: CallRow) {
    if (busy.current || row.status !== "accepted" || blockedCall.current === row.id) return;
    busy.current = true;
    try {
      let peer = pc.current;
      if (!peer) {
        // Primero el micrófono: si falla, no se guarda una conexión a medias sin audio.
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        const created = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        stream.getTracks().forEach(track => created.addTrack(track, stream));
        created.ontrack = event => {
          remoteStream.current = event.streams[0] ?? new MediaStream([event.track]);
          playRemote();
        };
        created.onconnectionstatechange = () => {
          if (created.connectionState === "connected") { setCallState("active"); setError(""); playRemote(); }
          if (created.connectionState === "failed") setError("No se pudo conectar el audio entre las dos redes. Suele pasar con datos móviles: hace falta configurar un servidor TURN.");
          if (created.connectionState === "disconnected") setError("La conexión de audio se interrumpió. Puedes colgar e intentar otra vez.");
        };
        pc.current = created;
        peer = created;
      }
      if (row.caller_name === myName && !peer.localDescription) {
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        await gather(peer);
        // Se borra cualquier respuesta vieja para que no se mezcle con esta oferta.
        const { error: e } = await (chatDb as any).from("collab_calls").update({ offer: peer.localDescription, answer: null, updated_at: new Date().toISOString() }).eq("id", row.id);
        if (e) throw new Error(`No se pudo enviar la señal de audio: ${e.message}`);
        setCallState("connecting");
        return;
      }
      if (row.callee_name === myName && row.offer && !peer.currentRemoteDescription) {
        await peer.setRemoteDescription(row.offer);
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        await gather(peer);
        const { error: e } = await (chatDb as any).from("collab_calls").update({ answer: peer.localDescription, updated_at: new Date().toISOString() }).eq("id", row.id);
        if (e) throw new Error(`No se pudo enviar la respuesta de audio: ${e.message}`);
        setCallState("connecting");
        return;
      }
      if (row.caller_name === myName && row.answer && !peer.currentRemoteDescription) {
        await peer.setRemoteDescription(row.answer);
        setCallState("connecting");
      }
    } catch (err: any) {
      // Se descarta la conexión fallida para reintentar limpio en la siguiente revisión.
      pc.current?.getSenders().forEach(s => s.track?.stop());
      pc.current?.close(); pc.current = null;
      if (err?.name === "NotAllowedError" || err?.name === "NotFoundError" || err?.name === "SecurityError") {
        blockedCall.current = row.id;
        setError(err.name === "NotFoundError"
          ? "No se encontró ningún micrófono en este dispositivo."
          : "El navegador bloqueó el micrófono. Permite el acceso al micrófono y vuelve a llamar.");
      } else {
        setError(err?.message ? `No se pudo conectar el audio: ${err.message}` : "No se pudo conectar el audio. Revisa el permiso del micrófono y la conexión.");
      }
    } finally {
      busy.current = false;
    }
  }
  async function startCall(target: string) {
    setError("");
    const { data, error: e } = await (chatDb as any).from("collab_calls").insert({ space_id: spaceId, caller_name: myName, callee_name: target, status: "ringing" }).select("*").single();
    if (e || !data) { setError(`No se pudo iniciar la llamada: ${e?.message || "Supabase no devolvió el registro."}${e?.code ? ` (código ${e.code})` : ""}`); return; }
    blockedCall.current = null;
    setCall(data); setSelected(target); setCallState("ringing");
  }
  async function answerCall() {
    if (!call) return;
    const { error: e } = await (chatDb as any).from("collab_calls").update({ status: "accepted", updated_at: new Date().toISOString() }).eq("id", call.id);
    if (e) { setError("No se pudo aceptar la llamada."); return; }
    blockedCall.current = null;
    setCall({ ...call, status: "accepted" });
    onOpen();
    setCallState("connecting");
  }
  async function hangup() {
    if (call) await (chatDb as any).from("collab_calls").update({ status: "ended", updated_at: new Date().toISOString() }).eq("id", call.id);
    setCall(null); await closePeer();
  }
  const incoming = call?.callee_name === myName && call.status === "ringing";
  const statusText = callState === "active" ? "Llamada en curso" : incoming ? "Llamada entrante" : call?.status === "accepted" ? "Conectando audio…" : "Llamando…";
  const callBar = <><span className="text-sm">{statusText}</span><div className="flex gap-2">{needsTap && <Button size="sm" onClick={playRemote}><Volume2 /> Activar sonido</Button>}<Button size="icon" variant="outline" onClick={toggleMute} aria-label={muted ? "Activar el audio recibido" : "Silenciar el audio recibido"} title={muted ? "Activar el audio recibido" : "Silenciar el audio recibido"}>{muted ? <VolumeX /> : <Volume2 />}</Button><Button size="icon" variant="destructive" onClick={() => void hangup()} aria-label="Colgar"><PhoneOff /></Button></div></>;
  const conversation = selected ? messages.filter(m => (m.sender_name === myName && m.recipient_name === selected) || (m.sender_name === selected && m.recipient_name === myName)) : [];
  return <><audio ref={audio} autoPlay className="hidden" />{call && !incoming && !open && <div className="fixed inset-x-2 bottom-3 z-[100] mx-auto max-w-xl rounded-xl border bg-background p-3 shadow-lg"><div className="flex items-center justify-between gap-2">{callBar}</div>{error && <p className="mt-2 text-xs text-destructive">{error}</p>}</div>}{call && incoming && !open && <div className="fixed inset-x-2 top-3 z-[100] mx-auto flex max-w-xl items-center justify-between gap-2 rounded-xl border bg-background p-3 shadow-lg"><span className="text-sm">{call!.caller_name} te está llamando en el espacio {spaceName}</span><div className="flex shrink-0 gap-2"><Button size="sm" onClick={() => void answerCall()}><Phone /> Contestar</Button><Button size="sm" variant="destructive" onClick={() => void hangup()}><PhoneOff /> Rechazar</Button></div></div>}{open && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-2 sm:p-4" onClick={onClose}>
    <section onClick={event => event.stopPropagation()} className="flex h-[min(760px,94dvh)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border bg-background shadow-xl">
      <header className="flex items-center justify-between border-b p-3"><div><h2 className="font-semibold">Chat colaboradores</h2><p className="text-xs text-muted-foreground">Mensajes y llamadas de audio</p></div><Button size="icon" variant="ghost" onClick={onClose} aria-label="Cerrar"><X /></Button></header>
      {incoming && <div className="flex items-center justify-between gap-2 border-b bg-primary/10 p-3"><span className="text-sm">{call!.caller_name} te está llamando</span><div className="flex gap-2"><Button size="sm" onClick={() => void answerCall()}><Phone /> Contestar</Button><Button size="sm" variant="destructive" onClick={() => void hangup()}><PhoneOff /> Rechazar</Button></div></div>}
      <div className="flex min-h-0 flex-1">
        <aside className="w-32 shrink-0 overflow-y-auto border-r sm:w-48">{peers.map(n => <button key={n} onClick={() => setSelected(n)} className={`flex w-full items-center gap-2 border-b p-3 text-left text-sm hover:bg-muted ${selected === n ? "bg-muted" : ""}`}><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold">{n.slice(0,1).toUpperCase()}</span><span className="truncate">{n}</span></button>)}{recentCalls.length > 0 && <div className="border-t p-2"><p className="mb-1 text-[11px] font-semibold text-muted-foreground">Llamadas recientes</p>{recentCalls.map(c => <div key={c.id} className="truncate py-1 text-[11px] text-muted-foreground">{c.caller_name === myName ? c.callee_name : c.caller_name} · {c.status === "accepted" ? "Contestada" : c.status === "ringing" ? "Sin responder" : "Finalizada"}</div>)}</div>}</aside>
        <div className="flex min-w-0 flex-1 flex-col">
          {selected ? <><div className="flex items-center justify-between border-b p-2"><b className="truncate text-sm">{selected}</b><Button size="icon" variant="outline" onClick={() => void startCall(selected)} title="Llamar" aria-label="Llamar"><Phone /></Button></div>
            <div className="flex-1 space-y-2 overflow-y-auto p-3">{conversation.map(m => <div key={m.id} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${m.sender_name === myName ? "ml-auto bg-primary text-primary-foreground" : "bg-muted"}`}><p className="whitespace-pre-wrap break-words">{m.body}</p><span className="mt-1 block text-[10px] opacity-70">{new Date(m.created_at).toLocaleTimeString("es-PE",{hour:"2-digit",minute:"2-digit"})}</span></div>)}</div>
            <form className="flex gap-2 border-t p-2" onSubmit={e => { e.preventDefault(); void send(); }}><Input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Escribe un mensaje…" maxLength={2000}/><Button type="submit" size="icon" disabled={!draft.trim()} aria-label="Enviar"><Send /></Button></form>
          </> : <div className="flex flex-1 items-center justify-center p-4 text-center text-sm text-muted-foreground">Selecciona un colaborador para abrir el chat.</div>}
        </div>
      </div>
      {call && <div className="flex items-center justify-between border-t bg-muted p-3">{callBar}</div>}
      {error && <p className="border-t p-2 text-xs text-destructive">{error}</p>}
    </section>
  </div>}</>;
}
