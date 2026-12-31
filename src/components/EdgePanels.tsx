import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, Copy, KeyRound, Loader2, Play, Plus, Rocket, Save, Trash2, Zap } from "lucide-react";
import { EDGE_RUN_BASE, checkEdgeCode, edgeAdmin, isLovableKeyName, type EdgeOp, type EdgeFn, type EdgeFnStatus, type EdgeSecret } from "@/lib/edge.functions";
import { authClient } from "@/integrations/supabase/authClient";

type Ctx = { spaceId: string; userName: string };
type Op = EdgeOp;
async function call(ctx: Ctx, op: Op) {
  const { data: sessionData } = await authClient.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("Inicia sesión para administrar Edge.");
  const r = await edgeAdmin({ data: { spaceId: ctx.spaceId, user: ctx.userName, accessToken, op } });
  if ("error" in r) throw new Error(r.error);
  return r;
}
function useEdge(ctx: Ctx) {
  const [data, setData] = useState<{ functions: EdgeFn[]; secrets: EdgeSecret[] } | null>(null);
  const [err, setErr] = useState("");
  const load = async () => {
    try { const r = await call(ctx, { action: "list" }); if ("functions" in r) { setData(r); setErr(""); } }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  useEffect(() => { void load(); }, [ctx.spaceId]);
  return { data, err, setErr, load };
}

const TEMPLATE = `// Se ejecuta en Depof Edge (aislado). req: method, path, query, headers, body, json()
// env: tus Edge Secrets (ej.: env.MI_API_KEY). Puedes usar fetch().
export default async (req, env) => {
  const nombre = req.query.nombre ?? "mundo";
  console.log("Petición", req.method, req.path);
  return Response.json({ mensaje: \`¡Hola, \${nombre}!\` });
};
`;

const BADGE: Record<EdgeFnStatus, { label: string; cls: string }> = {
  desplegada: { label: "Desplegada", cls: "bg-green-600/15 text-green-700 dark:text-green-400" },
  pendiente: { label: "Pendiente", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  no_actualizada: { label: "No actualizada", cls: "bg-orange-500/15 text-orange-700 dark:text-orange-400" },
};
export const StatusBadge = ({ s }: { s: EdgeFnStatus }) => <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[s].cls}`}>{BADGE[s].label}</span>;

export function EdgeFunctionsPanel(ctx: Ctx) {
  const { data, err, setErr, load } = useEdge(ctx);
  const [open, setOpen] = useState<EdgeFn | "new" | null>(null);
  if (!data) return err ? <p className="text-sm text-destructive">{err}</p> : <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Cargando…</p>;
  if (open) return <FunctionEditor ctx={ctx} fn={open === "new" ? null : open} secrets={data.secrets} onBack={() => { setOpen(null); void load(); }} onSaved={async (id) => { await load(); return id; }} />;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Crea funciones de servidor para tu web. Se ejecutan aisladas en Depof Edge y pueden usar tus <b>Edge Secrets</b> sin mostrarlos en la web.</p>
      <Button size="sm" onClick={() => { setErr(""); setOpen("new"); }}><Plus />Nueva función</Button>
      {data.functions.length === 0 && <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">Todavía no hay funciones.</p>}
      {data.functions.map((f) => (
        <button key={f.id} type="button" onClick={() => setOpen(f)} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted">
          <Zap className="size-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1"><b className="block truncate font-mono text-sm">{f.name}</b>
            <span className="text-xs text-muted-foreground">{f.deployed_at ? `Desplegada ${new Date(f.deployed_at).toLocaleString()}` : "Nunca desplegada"}</span></span>
          <StatusBadge s={f.status} />
        </button>
      ))}
      {err && <p className="text-sm text-destructive">{err}</p>}
    </div>
  );
}

function FunctionEditor({ ctx, fn, secrets, onBack, onSaved }: { ctx: Ctx; fn: EdgeFn | null; secrets: EdgeSecret[]; onBack: () => void; onSaved: (id: string) => Promise<string> }) {
  const [id, setId] = useState(fn?.id);
  const [name, setName] = useState(fn?.name ?? "");
  const [code, setCode] = useState(fn?.code ?? TEMPLATE);
  const [saved, setSaved] = useState({ name: fn?.name ?? "", code: fn?.code ?? "" });
  const [deployedCode, setDeployedCode] = useState<string | null>(fn && fn.status !== "pendiente" ? (fn.status === "desplegada" ? fn.code : "") : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [test, setTest] = useState<{ status: number; ms: string; body: string; logs: string[] } | null>(null);
  const dirty = name !== saved.name || code !== saved.code;
  const url = `${EDGE_RUN_BASE}/${ctx.spaceId}/${saved.name || name}`;
  const status: EdgeFnStatus = deployedCode == null ? "pendiente" : !dirty && deployedCode === saved.code ? "desplegada" : "no_actualizada";

  const run = async (what: string, f: () => Promise<void>) => { setBusy(what); setMsg(null); try { await f(); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }); } finally { setBusy(null); } };
  const save = async () => {
    const r = await call(ctx, { action: "save_function", ...(id ? { id } : {}), name: name.trim(), code });
    if ("id" in r && r.id) { setId(r.id); await onSaved(r.id); }
    setSaved({ name: name.trim(), code });
    return ("id" in r && r.id) || id!;
  };
  const deploy = () => run("deploy", async () => {
    const bad = checkEdgeCode(code); if (bad) throw new Error(bad);
    try { new Function(code.replace(/export\s+default\s+/, "return ")); } catch (e) { throw new Error(`Error de sintaxis: ${e instanceof Error ? e.message : String(e)}. Revisa que el código esté completo antes de desplegar.`); }
    const fid = dirty || !id ? await save() : id;
    await call(ctx, { action: "deploy", id: fid });
    setDeployedCode(code); setMsg({ ok: true, text: "Desplegada. Ya responde en su URL." });
  });
  const remove = () => run("delete", async () => {
    if (!id) return onBack();
    if (!confirm(`¿Eliminar la función «${saved.name}»? Su URL dejará de funcionar.`)) return;
    await call(ctx, { action: "delete_function", id }); onBack();
  });
  const tryIt = () => run("test", async () => {
    const r = await fetch(`${url}?nombre=Depof`);
    let logs: string[] = []; try { logs = JSON.parse(decodeURIComponent(r.headers.get("x-depof-logs") || "%5B%5D")); } catch { /* nada */ }
    setTest({ status: r.status, ms: r.headers.get("x-depof-ms") ?? "", body: await r.text(), logs });
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onBack}>← Funciones</Button>
        <span className="ml-auto" /><StatusBadge s={status} />
      </div>
      <label className="block text-sm font-medium">Nombre
        <Input value={name} onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} placeholder="enviar-correo" className="mt-1 font-mono" maxLength={40} />
      </label>
      <label className="block text-sm font-medium">Código
        <textarea value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} rows={14}
          onKeyDown={(e) => { if (e.key === "Tab") { e.preventDefault(); const t = e.currentTarget, s = t.selectionStart; setCode(code.slice(0, s) + "  " + code.slice(t.selectionEnd)); requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 2; }); } }}
          className="mt-1 w-full rounded-md border bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100 outline-none focus:ring-2 focus:ring-primary" />
      </label>
      {status !== "desplegada" && <p className={`rounded-md p-2 text-xs ${status === "pendiente" ? "bg-amber-500/10 text-amber-700 dark:text-amber-400" : "bg-orange-500/10 text-orange-700 dark:text-orange-400"}`}>
        {status === "pendiente" ? "Pendiente: esta función todavía no se ha desplegado, su URL no responde." : "No actualizada: la URL sigue usando la versión anterior. Despliega para publicar los cambios."}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={!!busy || !dirty || !name} onClick={() => void run("save", async () => { await save(); setMsg({ ok: true, text: "Guardada (sin desplegar)." }); })}>{busy === "save" ? <Loader2 className="animate-spin" /> : <Save />}Guardar</Button>
        <Button size="sm" disabled={!!busy || !name || status === "desplegada"} onClick={() => void deploy()}>{busy === "deploy" ? <Loader2 className="animate-spin" /> : <Rocket />}Desplegar</Button>
        <Button size="sm" variant="outline" disabled={!!busy || deployedCode == null} onClick={() => void tryIt()}>{busy === "test" ? <Loader2 className="animate-spin" /> : <Play />}Probar</Button>
        <Button size="sm" variant="ghost" className="ml-auto text-destructive" disabled={!!busy} onClick={() => void remove()}>{busy === "delete" ? <Loader2 className="animate-spin" /> : <Trash2 />}Eliminar</Button>
      </div>
      {msg && <p className={`text-sm ${msg.ok ? "text-green-700 dark:text-green-400" : "text-destructive"}`}>{msg.text}</p>}
      {id && (
        <div className="space-y-1 rounded-md border bg-muted/40 p-2">
          <p className="text-xs font-medium">URL de la función</p>
          <div className="flex items-center gap-2"><code className="min-w-0 flex-1 truncate text-xs">{url}</code>
            <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Copiar URL" onClick={() => { void navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check /> : <Copy />}</Button></div>
          <pre className="overflow-x-auto rounded bg-background p-2 text-[11px]">{`const r = await fetch("${url}?nombre=Ana");\nconst datos = await r.json();`}</pre>
        </div>
      )}
      {test && (
        <div className="space-y-1 rounded-md border p-2 text-xs">
          <p><b className={test.status < 400 ? "text-green-700 dark:text-green-400" : "text-destructive"}>{test.status}</b>{test.ms && ` · ${test.ms} ms`}</p>
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted p-2">{test.body || "(sin cuerpo)"}</pre>
          {test.logs.length > 0 && <><p className="font-medium">Logs</p><pre className="max-h-32 overflow-auto rounded bg-zinc-950 p-2 text-zinc-100">{test.logs.join("\n")}</pre></>}
        </div>
      )}
      <p className="text-xs text-muted-foreground">Límites: 10 s por petición, 32 MB de memoria, 10 fetch, sin import. Secretos disponibles: {secrets.length ? secrets.map((s) => <code key={s.id} className="mr-1">env.{s.name}</code>) : "ninguno (créalos en Edge Secrets)"}</p>
    </div>
  );
}

export function EdgeSecretsPanel(ctx: Ctx) {
  const { data, err, setErr, load } = useEdge(ctx);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const lovableKey = isLovableKeyName(name);
  const save = async () => {
    setBusy("save"); setErr("");
    try { await call(ctx, { action: "set_secret", name: name.trim(), value }); setName(""); setValue(""); await load(); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); }
  };
  const del = async (s: EdgeSecret) => {
    if (!confirm(`¿Eliminar el secreto ${s.name}? Las funciones que lo usen dejarán de recibirlo.`)) return;
    setBusy(s.id); try { await call(ctx, { action: "delete_secret", id: s.id }); await load(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); }
  };
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm">
        <p className="font-semibold">✨ LOVABLE_API_KEY funciona aquí</p>
        <p className="mt-1 text-muted-foreground">Si tu proyecto (por ejemplo uno hecho en Lovable) usa <code>LOVABLE_API_KEY</code>, créalo aquí <b>sin valor</b> (también vale en minúsculas). Tus Edge Functions lo reciben en <code>env.LOVABLE_API_KEY</code> y Depof pone la clave real al llamar a <code>ai.gateway.lovable.dev</code>, sin mostrarla nunca.</p>
        {!data?.secrets.some((s) => s.name === "LOVABLE_API_KEY") && <Button type="button" size="sm" variant="outline" className="mt-2" disabled={!!busy} onClick={() => { setName("LOVABLE_API_KEY"); setValue(""); }}>Usar LOVABLE_API_KEY</Button>}
      </div>
      <p className="text-sm text-muted-foreground">Guarda claves para tus Edge Functions. Solo se ve el principio del valor; el valor completo nunca vuelve a mostrarse ni llega a tu web.</p>
      <form className="space-y-2 rounded-lg border p-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Input value={name} onChange={(e) => setName(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_"))} placeholder="NOMBRE (ej.: RESEND_API_KEY)" aria-label="Nombre" className="font-mono" maxLength={64} />
        <Input type="password" value={value} onChange={(e) => setValue(e.target.value)} placeholder={lovableKey ? "Sin valor (opcional): Depof pone la clave" : "Valor"} aria-label="Valor" autoComplete="off" className="font-mono" maxLength={8192} />
        <Button type="submit" size="sm" className="w-full" disabled={!!busy || !/^[A-Z]/.test(name) || (!value && !lovableKey)}>{busy === "save" ? <Loader2 className="animate-spin" /> : <Save />}Guardar secreto</Button>
        <p className="text-xs text-muted-foreground">Si el nombre ya existe, se reemplaza su valor.</p>
      </form>
      {!data && !err && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Cargando…</p>}
      {data && data.secrets.length === 0 && <p className="text-center text-sm text-muted-foreground">Todavía no hay secretos.</p>}
      {data?.secrets.map((s) => (
        <div key={s.id} className="flex items-center gap-3 rounded-lg border p-3">
          <KeyRound className="size-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1"><b className="block truncate font-mono text-sm">{s.name}</b><code className="text-xs text-muted-foreground">{s.preview}</code></span>
          <Button size="icon" variant="ghost" className="text-destructive" aria-label={`Eliminar ${s.name}`} disabled={!!busy} onClick={() => void del(s)}>{busy === s.id ? <Loader2 className="animate-spin" /> : <Trash2 />}</Button>
        </div>
      ))}
      {err && <p className="text-sm text-destructive">{err}</p>}
    </div>
  );
}
