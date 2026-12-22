import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate, logActivity, newId } from "@/lib/depofMeta";
import { teamNames, type ProContext } from "./types";
import { useMeta } from "./useMeta";

type Status = "pendiente" | "en_progreso" | "hecho";
type Task = { id: string; title: string; description: string; status: Status; assignee: string; createdBy: string; createdAt: string };
const COLUMNS: { id: Status; title: string; dot: string }[] = [
  { id: "pendiente", title: "Pendiente", dot: "🔵" },
  { id: "en_progreso", title: "En progreso", dot: "🟠" },
  { id: "hecho", title: "Hecho", dot: "🟢" },
];

export function Tasks({ ctx }: { ctx: ProContext }) {
  const { value, loading, error, update } = useMeta<Task[]>(ctx.spaceId, "tareas", []);
  const tasks = Array.isArray(value) ? value : [];
  const team = teamNames(ctx);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignee, setAssignee] = useState("");
  const [filter, setFilter] = useState("");
  const add = async () => {
    if (!title.trim()) return;
    const task: Task = { id: newId(), title: title.trim().slice(0, 200), description: description.trim().slice(0, 2000), status: "pendiente", assignee, createdBy: ctx.userName, createdAt: new Date().toISOString() };
    await update((list) => [...(Array.isArray(list) ? list : []), task]);
    void logActivity(ctx.spaceId, ctx.userName, "creó la tarea", undefined, task.title);
    setTitle(""); setDescription(""); setAssignee("");
  };
  const patch = (id: string, change: Partial<Task>) => update((list) => (Array.isArray(list) ? list : []).map((task) => (task.id === id ? { ...task, ...change } : task)));
  const remove = (task: Task) => { if (confirm(`¿Borrar la tarea «${task.title}»?`)) void update((list) => (Array.isArray(list) ? list : []).filter((t) => t.id !== task.id)); };
  const visible = filter ? tasks.filter((task) => task.assignee === filter) : tasks;
  return (
    <div className="space-y-3">
      {ctx.canEdit ? (
        <div className="grid gap-2 rounded-lg border bg-card p-3 sm:grid-cols-[1fr_1fr_auto_auto]">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nueva tarea" className="rounded border bg-background px-2 py-1.5 text-sm" onKeyDown={(e) => { if (e.key === "Enter") void add(); }} />
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descripción (opcional)" className="rounded border bg-background px-2 py-1.5 text-sm" />
          <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className="rounded border bg-background px-2 py-1.5 text-sm" aria-label="Responsable">
            <option value="">Sin responsable</option>
            {team.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <Button size="sm" onClick={() => void add()} disabled={!title.trim()}><Plus />Añadir</Button>
        </div>
      ) : <p className="text-sm text-muted-foreground">Solo el dueño y los colaboradores pueden crear o mover tareas.</p>}
      <div className="flex items-center gap-2 text-sm">
        <span>Responsable:</span>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded border bg-background px-2 py-1">
          <option value="">Todos</option>
          {team.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        {loading && <span className="text-muted-foreground">Cargando…</span>}
        {error && <span className="text-destructive">{error}</span>}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {COLUMNS.map((column) => (
          <div key={column.id} className="min-h-40 rounded-lg border bg-muted/40 p-2">
            <p className="mb-2 text-sm font-semibold">{column.dot} {column.title} <span className="text-muted-foreground">({visible.filter((t) => t.status === column.id).length})</span></p>
            <div className="space-y-2">
              {visible.filter((task) => task.status === column.id).map((task) => (
                <div key={task.id} className="rounded-md border bg-card p-2 text-sm">
                  <div className="flex items-start justify-between gap-2"><b className="break-words">{task.title}</b>
                    {ctx.canEdit && <button onClick={() => remove(task)} className="text-muted-foreground hover:text-destructive" aria-label="Borrar tarea"><Trash2 className="size-3.5" /></button>}</div>
                  {task.description && <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{task.description}</p>}
                  <p className="mt-1 text-[11px] text-muted-foreground">Creada por {task.createdBy} · {formatDate(task.createdAt)}</p>
                  {ctx.canEdit && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      <select value={task.status} onChange={(e) => void patch(task.id, { status: e.target.value as Status })} className="rounded border bg-background px-1 py-0.5 text-xs" aria-label="Estado">
                        {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                      </select>
                      <select value={task.assignee} onChange={(e) => void patch(task.id, { assignee: e.target.value })} className="rounded border bg-background px-1 py-0.5 text-xs" aria-label="Responsable">
                        <option value="">Sin responsable</option>
                        {team.map((name) => <option key={name} value={name}>{name}</option>)}
                      </select>
                    </div>
                  )}
                  {!ctx.canEdit && task.assignee && <p className="mt-1 text-xs">👤 {task.assignee}</p>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
