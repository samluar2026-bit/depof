import { useState } from "react";
import { Eye, KeyRound, Lock, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logActivity, writeTextFile } from "@/lib/depofMeta";
import type { ProContext } from "./types";
import { useMeta } from "./useMeta";
import { isDuo, parseDuo, type DuoData } from "@/lib/depofDuoCore";

// Los secretos se guardan con la misma función protegida que usa «API Keys» (depof-api-keys):
// el valor nunca vuelve al navegador. Aquí solo se guarda la lista de nombres.
const PROJECT_URL = "https://gcvxwimitqytrracyjlt.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh";

type Var = { name: string; secret: boolean; value?: string; updatedAt: string; by: string };

async function saveSecretValue(spaceId: string, name: string, value: string) {
  const response = await fetch(`${PROJECT_URL}/functions/v1/depof-api-keys`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: PUBLISHABLE_KEY },
    body: JSON.stringify({ spaceId, name, value }),
  });
  const result = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!response.ok || !result.ok) throw new Error(result.error || `Error ${response.status}`);
}

function publicEnvFile(vars: Var[]) {
  const values = Object.fromEntries(vars.filter((v) => !v.secret).map((v) => [v.name, v.value ?? ""]));
  return `// Generado por depof · Variables de entorno públicas.\n// Inclúyelo con <script src="env.public.js"></script> y usa window.DEPOF_ENV.NOMBRE\nwindow.DEPOF_ENV = Object.freeze(${JSON.stringify(values, null, 2)});\n`;
}

export function EnvVars({ ctx }: { ctx: ProContext }) {
  const { value, update } = useMeta<Var[]>(ctx.spaceId, "env", []);
  const vars = Array.isArray(value) ? value : [];
  // Rol Duo ❤️: el Colaborador Duo del propietario también puede crear y cambiar variables.
  const duo = useMeta<DuoData>(ctx.spaceId, "duo", { requests: [] });
  const isMyDuo = !ctx.isOwner && isDuo(parseDuo(JSON.stringify(duo.value)), ctx.userName);
  const canManage = ctx.isOwner || isMyDuo;
  const [name, setName] = useState("");
  const [val, setVal] = useState("");
  const [secret, setSecret] = useState(true);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const valid = /^[A-Z][A-Z0-9_]{0,99}$/.test(name);
  const save = async () => {
    if (!canManage || !valid || !val) return;
    setBusy(true); setStatus("");
    try {
      if (secret) await saveSecretValue(ctx.spaceId, name, val);
      const entry: Var = secret ? { name, secret: true, updatedAt: new Date().toISOString(), by: ctx.userName } : { name, secret: false, value: val.slice(0, 4000), updatedAt: new Date().toISOString(), by: ctx.userName };
      let next: Var[] = [];
      await update((list) => { next = [...(Array.isArray(list) ? list : []).filter((v) => v.name !== name), entry].sort((a, b) => a.name.localeCompare(b.name)); return next; });
      await writeTextFile(ctx.spaceId, "env.public.js", publicEnvFile(next));
      void logActivity(ctx.spaceId, ctx.userName, secret ? "guardó el secreto" : "guardó la variable", undefined, name);
      await ctx.reload();
      setName(""); setVal("");
      setStatus(secret ? `🔒 ${name} guardado de forma segura. Su valor ya no se puede ver desde el navegador.` : `🟢 ${name} guardada en env.public.js.`);
    } catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo guardar."); }
    finally { setBusy(false); }
  };
  const remove = async (v: Var) => {
    if (!ctx.isOwner || !confirm(`¿Borrar ${v.name}?`)) return;
    try {
      // El servicio protegido no permite borrar: se sobrescribe el valor para invalidarlo.
      if (v.secret) await saveSecretValue(ctx.spaceId, v.name, "__depof_borrado__");
      let next: Var[] = [];
      await update((list) => { next = (Array.isArray(list) ? list : []).filter((x) => x.name !== v.name); return next; });
      await writeTextFile(ctx.spaceId, "env.public.js", publicEnvFile(next));
      void logActivity(ctx.spaceId, ctx.userName, "borró la variable", undefined, v.name);
      await ctx.reload();
    } catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo borrar."); }
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Las <b>secretas</b> (claves de API, contraseñas) se guardan cifradas en el servidor de depof y su valor nunca vuelve a mostrarse. Las <b>públicas</b> (colores, URLs, modo) van a <code>env.public.js</code> para que tu web las lea con <code>window.DEPOF_ENV</code>.</p>
      {isMyDuo && <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm">❤️ Eres Duo de {ctx.ownerName}: puedes crear variables en este espacio.</p>}
      {canManage ? (
        <div className="grid gap-2 rounded-lg border bg-card p-3 sm:grid-cols-[200px_1fr_auto_auto]">
          <input value={name} onChange={(e) => setName(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_"))} placeholder="NOMBRE_VARIABLE" className="rounded border bg-background px-2 py-1.5 font-mono text-sm" />
          <input value={val} onChange={(e) => setVal(e.target.value)} type={secret ? "password" : "text"} placeholder="Valor" className="rounded border bg-background px-2 py-1.5 text-sm" autoComplete="off" />
          <select value={secret ? "s" : "p"} onChange={(e) => setSecret(e.target.value === "s")} className="rounded border bg-background px-2 py-1.5 text-sm"><option value="s">Secreta</option><option value="p">Pública</option></select>
          <Button size="sm" disabled={!valid || !val || busy} onClick={() => void save()}><Save />{busy ? "Guardando…" : "Guardar"}</Button>
          {name && !valid && <p className="text-xs text-destructive sm:col-span-4">Empieza por una letra mayúscula y usa solo A-Z, 0-9 o _.</p>}
        </div>
      ) : <p className="text-sm text-muted-foreground">Solo el dueño y su Colaborador Duo ❤️ pueden crear o cambiar variables de entorno.</p>}
      {status && <p className="text-sm">{status}</p>}
      {!vars.length && <p className="rounded border p-4 text-sm text-muted-foreground">No hay variables todavía.</p>}
      {vars.map((v) => (
        <div key={v.name} className="flex flex-wrap items-center gap-2 rounded border bg-card px-3 py-2 text-sm">
          {v.secret ? <Lock className="size-4 text-primary" /> : <Eye className="size-4 text-muted-foreground" />}
          <code className="font-semibold">{v.name}</code>
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{v.secret ? "•••••••• (secreta)" : v.value}</span>
          <span className="text-xs text-muted-foreground">{v.by}</span>
          {canManage && <Button size="sm" variant="ghost" onClick={() => { setName(v.name); setSecret(v.secret); setVal(""); }} aria-label={`Cambiar ${v.name}`}><KeyRound /></Button>}
          {ctx.isOwner && <Button size="sm" variant="ghost" onClick={() => void remove(v)} aria-label={`Borrar ${v.name}`}><Trash2 /></Button>}
        </div>
      ))}
    </div>
  );
}
