import { useEffect, useMemo, useState } from "react";
import { Heart, Search, Users, X } from "lucide-react";
import { supabase as db } from "@/integrations/supabase/client";
import { AiAvatar, aiKind } from "@/components/AiAvatar";
import { SpaceIcon } from "@/components/SpaceIcon";
import { DepofNewYearHat } from "@/components/DepofLogo";

const norm = (value: string) => value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
type UserRow = { user_key: string; user_name: string; icon: string };
type SpaceRow = { id: string; owner_name: string; is_private: boolean | null };
type MemberRow = { space_id: string; user_name: string; status: string };
type MessageRow = { space_id: string; sender_name: string; recipient_name: string; created_at: string };
type DuoRow = { space_id: string; content: string };
type Tab = "todos" | "duo" | "colaboradores" | "mensajes";

function RoleMark({ kind }: { kind: "duo" | "collab" }) {
  return <svg viewBox="0 0 24 24" className={kind === "duo" ? "absolute -top-2 -right-2 size-5 text-rose-500" : "absolute -top-2 -right-2 size-5 rotate-[-18deg] text-sky-500"} aria-hidden="true">
    {kind === "duo"
      ? <path d="M12 21s-8-4.7-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.3-8 11-8 11Z" fill="currentColor" stroke="white" strokeWidth="1.2" />
      : <><circle cx="12" cy="7" r="4" fill="currentColor" stroke="white" strokeWidth="1.2"/><path d="M4 21c.3-4.4 3.3-7 8-7s7.7 2.6 8 7" fill="currentColor" stroke="white" strokeWidth="1.2" strokeLinecap="round"/></>}
  </svg>;
}

export function UsersDialog({ open, onClose, myName }: { open: boolean; onClose: () => void; myName: string }) {
  const [tab, setTab] = useState<Tab>("todos");
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [duos, setDuos] = useState<Set<string>>(new Set());
  const [collaborators, setCollaborators] = useState<Set<string>>(new Set());
  const [messagePeers, setMessagePeers] = useState<Set<string>>(new Set());
  const [likes, setLikes] = useState<Record<string, number>>({});
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !myName) return;
    let alive = true;
    const load = async () => {
      setLoading(true); setError("");
      const [profileRes, spacesRes, likesRes] = await Promise.all([
        db.from("depof_user_profiles").select("user_key,user_name,icon").order("user_name").limit(3000),
        db.from("spaces").select("id,owner_name,is_private").eq("is_private", false).limit(3000),
        db.from("depof_user_likes").select("liker_key,target_key"),
      ]);
      // Los perfiles y likes son complementarios: si sus tablas aún no existen
      // en la base oficial, no deben bloquear la lectura de usuarios desde spaces.
      if (spacesRes.error) {
        if (alive) { setError("No se pudieron cargar los espacios oficiales: " + spacesRes.error.message); setLoading(false); }
        return;
      }
      const publicSpaces = (spacesRes.data ?? []) as SpaceRow[];
      const ids = publicSpaces.map(s => s.id);
      const [membersRes, messagesRes, duoRes] = ids.length ? await Promise.all([
        db.from("members").select("space_id,user_name,status").in("space_id", ids).eq("status", "approved").limit(5000),
        db.from("collab_messages").select("space_id,sender_name,recipient_name,created_at").in("space_id", ids).order("created_at", { ascending: false }).limit(5000),
        db.from("files").select("space_id,content").in("space_id", ids).eq("path", ".depof/duo.json"),
      ]) : [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }];
      if (!alive) return;
      const profileMap = new Map<string, UserRow>();
      for (const p of (profileRes.data ?? []) as UserRow[]) profileMap.set(p.user_key, p);
      const add = (raw: string, icon = "none") => {
        const user_name = raw.trim().replace(/\s+/g, " ");
        const user_key = norm(user_name);
        if (!user_key || user_key === norm(myName)) return;
        const previous = profileMap.get(user_key);
        profileMap.set(user_key, { user_key, user_name: previous?.user_name ?? user_name, icon: previous?.icon ?? icon });
      };
      for (const s of publicSpaces) add(s.owner_name);
      const memberRows = (membersRes.data ?? []) as MemberRow[];
      for (const m of memberRows) add(m.user_name);
      const messages = (messagesRes.data ?? []) as MessageRow[];
      const peers = new Set<string>();
      for (const m of messages) {
        add(m.sender_name); add(m.recipient_name);
        if (norm(m.sender_name) === norm(myName)) peers.add(norm(m.recipient_name));
        if (norm(m.recipient_name) === norm(myName)) peers.add(norm(m.sender_name));
      }
      const duoUsers = new Set<string>();
      for (const row of (duoRes.data ?? []) as DuoRow[]) {
        try {
          const parsed = JSON.parse(row.content ?? "{}");
          for (const request of parsed.requests ?? []) {
            if (request?.status === "accepted" && typeof request.from === "string") {
              const space = publicSpaces.find(s => s.id === row.space_id);
              if (space) { add(space.owner_name); add(request.from); duoUsers.add(norm(request.from)); duoUsers.add(norm(space.owner_name)); }
            }
          }
        } catch { /* Metadatos Duo inválidos: se omiten. */ }
      }
      const collabUsers = new Set(memberRows.map(m => norm(m.user_name)));
      const likeRows = likesRes.data ?? [];
      const counts: Record<string, number> = {};
      const mine = new Set<string>();
      for (const row of likeRows) {
        counts[row.target_key] = (counts[row.target_key] ?? 0) + 1;
        if (row.liker_key === norm(myName)) mine.add(row.target_key);
      }
      if (alive) {
        setUsers([...profileMap.values()].sort((a,b) => a.user_name.localeCompare(b.user_name, "es")));
        setDuos(duoUsers); setCollaborators(collabUsers); setMessagePeers(peers);
        setLikes(counts); setLiked(mine); setLoading(false);
      }
    };
    void load();
    return () => { alive = false; };
  }, [open, myName]);

  const visible = useMemo(() => {
    const q = norm(query);
    return users.filter(user => {
      if (q && !norm(user.user_name).startsWith(q)) return false;
      if (tab === "duo") return duos.has(user.user_key);
      if (tab === "colaboradores") return collaborators.has(user.user_key);
      if (tab === "mensajes") return messagePeers.has(user.user_key);
      return true;
    });
  }, [users, query, tab, duos, collaborators, messagePeers]);

  const toggleLike = async (user: UserRow) => {
    if (busy.has(user.user_key)) return;
    const nextBusy = new Set(busy); nextBusy.add(user.user_key); setBusy(nextBusy);
    const isLiked = liked.has(user.user_key);
    const result = isLiked
      ? await db.from("depof_user_likes").delete().eq("liker_key", norm(myName)).eq("target_key", user.user_key)
      : await db.from("depof_user_likes").insert({ liker_key: norm(myName), liker_name: myName, target_key: user.user_key, target_name: user.user_name });
    if (!result.error) {
      const nextLiked = new Set(liked);
      const nextLikes = { ...likes, [user.user_key]: Math.max(0, (likes[user.user_key] ?? 0) + (isLiked ? -1 : 1)) };
      if (isLiked) nextLiked.delete(user.user_key); else nextLiked.add(user.user_key);
      setLiked(nextLiked); setLikes(nextLikes);
    } else setError("No se pudo actualizar el like: " + result.error.message);
    const done = new Set(busy); done.delete(user.user_key); setBusy(done);
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "todos", label: "Todos" }, { id: "duo", label: "Duo" },
    { id: "colaboradores", label: "Colaboradores" }, { id: "mensajes", label: "Mensajes" },
  ];
  return open ? <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-3 sm:p-5" role="dialog" aria-modal="true" aria-label="Usuarios de Depof" onClick={onClose}>
    <section className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl" onClick={e => e.stopPropagation()}>
      <header className="flex items-center justify-between border-b p-4">
        <div className="flex items-center gap-3"><div className="relative flex size-10 items-center justify-center rounded-xl bg-primary/10"><Users className="size-5 text-primary"/></div><div><h2 className="text-xl font-bold">Usuarios</h2><p className="text-xs text-muted-foreground">Comunidad de Depof</p></div></div>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-lg p-2 text-muted-foreground hover:bg-muted"><X className="size-5"/></button>
      </header>
      <div className="space-y-3 border-b p-4">
        <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar por nombre o inicial..." className="w-full rounded-xl border bg-input py-3 pl-10 pr-3 outline-hidden focus:ring-2 focus:ring-ring"/></div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{tabs.map(item => <button key={item.id} type="button" onClick={() => setTab(item.id)} aria-pressed={tab === item.id} className={`rounded-lg border px-2 py-2 text-sm font-medium transition ${tab === item.id ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"}`}>{item.label}</button>)}</div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        {loading ? <p className="py-8 text-center text-sm text-muted-foreground">Cargando usuarios...</p>
          : error && !users.length ? <p role="alert" className="py-8 text-center text-sm text-destructive">{error}</p>
          : visible.length ? <div className="grid gap-2 sm:grid-cols-2">{visible.map(user => {
            const kind = tab === "duo" ? "duo" : tab === "colaboradores" ? "collab" : null;
            return <article key={user.user_key} className="flex min-w-0 items-center gap-3 rounded-xl border bg-background p-3">
              <div className="flex shrink-0 flex-col items-center gap-1">
                <div className="relative grid size-11 place-items-center rounded-full border bg-muted text-base font-semibold">
                  <DepofNewYearHat hatClass="pointer-events-none absolute -top-[17px] left-1/2 z-20 h-[25px] w-[34px] -translate-x-1/2" />
                  {aiKind(user.user_name) ? (
                    <AiAvatar name={user.user_name} size={32}/>
                  ) : user.icon !== "none" ? (
                    <SpaceIcon name={user.icon} className="size-9 !rounded-full"/>
                  ) : (
                    <svg viewBox="0 0 24 24" className="size-7 text-muted-foreground" aria-label="Sin icono" role="img">
                      <circle cx="12" cy="8" r="4" fill="currentColor"/>
                      <path d="M4 21c.4-4.5 3.5-7 8-7s7.6 2.5 8 7" fill="currentColor"/>
                    </svg>
                  )}
                  {kind && <RoleMark kind={kind}/>}
                </div>
                {user.icon === "none" && !aiKind(user.user_name) && <span className="text-[10px] leading-none text-muted-foreground">Sin Icono</span>}
              </div>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{user.user_name}</p><p className="text-xs text-muted-foreground">{likes[user.user_key] ?? 0} likes</p></div>
              <button type="button" onClick={() => void toggleLike(user)} disabled={busy.has(user.user_key)} aria-label={liked.has(user.user_key) ? `Quitar like a ${user.user_name}` : `Dar like a ${user.user_name}`} aria-pressed={liked.has(user.user_key)} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${liked.has(user.user_key) ? "border-rose-500/30 bg-rose-500/10 text-rose-500" : "hover:bg-muted"}`}><Heart className={`size-4 ${liked.has(user.user_key) ? "fill-current" : ""}`}/>{liked.has(user.user_key) ? "Te gusta" : "Like"}</button>
            </article>;
          })}</div> : <p className="py-8 text-center text-sm text-muted-foreground">{query ? "No hay usuarios que coincidan con esa búsqueda." : tab === "mensajes" ? "Todavía no hay conversaciones con otros usuarios." : tab === "duo" ? "Todavía no aparecen usuarios Duo." : tab === "colaboradores" ? "Todavía no aparecen colaboradores." : "Todavía no hay usuarios registrados."}</p>}
        {error && users.length > 0 && <p role="alert" className="mt-3 text-xs text-destructive">{error}</p>}
      </div>
      <footer className="border-t px-4 py-3 text-xs text-muted-foreground">{users.length} usuarios detectados en los datos públicos de Depof. Los perfiles nuevos aparecen cuando entren y se registren.</footer>
    </section>
  </div> : null;
}
