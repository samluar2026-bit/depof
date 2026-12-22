import { useState } from "react";
import { formatDate, type ActivityEntry } from "@/lib/depofMeta";
import type { ProContext } from "./types";
import { useMeta } from "./useMeta";

export function ActivityLog({ ctx }: { ctx: ProContext }) {
  const { value, loading, error } = useMeta<ActivityEntry[]>(ctx.spaceId, "actividad", []);
  const [user, setUser] = useState("");
  const [query, setQuery] = useState("");
  const list = (Array.isArray(value) ? value : []).slice().reverse();
  const users = [...new Set(list.map((entry) => entry.user))];
  const shown = list.filter((entry) => (!user || entry.user === user) && (!query || `${entry.action} ${entry.path ?? ""} ${entry.detail ?? ""}`.toLowerCase().includes(query.toLowerCase())));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select value={user} onChange={(e) => setUser(e.target.value)} className="rounded border bg-background px-2 py-1" aria-label="Persona">
          <option value="">Todas las personas</option>
          {users.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar archivo o acción" className="rounded border bg-background px-2 py-1" />
        <span className="text-muted-foreground">{shown.length} cambios</span>
      </div>
      {loading && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !list.length && <p className="rounded border p-4 text-sm text-muted-foreground">Todavía no hay actividad. Desde ahora depof anota quién guarda, crea, borra, importa o restaura archivos, y los cambios de Depof AI.</p>}
      <ol className="space-y-1">
        {shown.map((entry) => (
          <li key={entry.id} className="flex flex-wrap items-baseline gap-x-2 rounded border bg-card px-3 py-2 text-sm">
            <span className="font-mono text-xs text-muted-foreground">{formatDate(entry.at)}</span>
            <b>{entry.user}</b>
            <span>{entry.action}</span>
            {entry.path && <code className="text-primary">{entry.path}</code>}
            {entry.detail && <span className="text-muted-foreground">{entry.detail}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}
