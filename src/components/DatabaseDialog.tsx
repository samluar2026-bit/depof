import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/depof-client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { APIKeysDialog } from "@/components/APIKeysDialog";
import { DatabaseRlsPanel } from "@/components/DatabaseRlsPanel";
import { EdgeFunctionsPanel, EdgeSecretsPanel } from "@/components/EdgePanels";
import { OwnBackendPanel, SupabaseIcon } from "@/components/OwnBackendPanel";
import { getSpaceBackend } from "@/lib/spaceBackend";
import { ArrowLeft, Check, Zap, LockKeyhole, ChevronRight, Copy, Database, KeyRound, Loader2, Plus, Save, Server, ShieldCheck, Table2, Trash2, X } from "lucide-react";
import {
  COLUMN_TYPES, DEPOF_DB_HOST, DbSetupError, NAME_RE, coerce, createTable, dbRuntimeScript, deleteTable,
  listRows, listTables, normalizeName, saveRows, setDbEditor, sizeOf, updateTableColumns,
  type DbColumn, type DbColumnType, type DbRow, type DbTable,
} from "@/lib/depofDb";
import { MYSQL_DEFAULT_HOST, mysqlApi, mysqlHost } from "@/lib/depofMysql";

// Misma interfaz para las dos bases: la de Depof (Supabase) y «Base de datos con MySQL» (sin login).
const supabaseApi = { setEditor: setDbEditor, listTables, createTable, updateTableColumns, deleteTable, listRows, saveRows };
type DbApi = typeof supabaseApi;

type Props = {
  spaceId: string;
  canEdit: boolean;
  onClose: () => void;
  fitsInStorage: (addedBytes: number) => boolean;
  onChanged: () => void;
  userName: string;
  isOwner: boolean;
  engine?: "supabase" | "mysql";
};

type EditRow = { key: string; id?: string; data: Record<string, unknown> };

const inputCls = "h-8 w-full min-w-0 rounded-md border bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-primary disabled:opacity-70";

export function DatabaseDialog({ spaceId, canEdit, onClose, fitsInStorage, onChanged, userName, isOwner, engine = "supabase" }: Props) {
  const mysql = engine === "mysql";
  const api: DbApi = mysql ? (mysqlApi as DbApi) : supabaseApi;
  api.setEditor(spaceId, userName);
  const [host, setHost] = useState(mysql ? MYSQL_DEFAULT_HOST : DEPOF_DB_HOST);
  useEffect(() => { if (mysql) void mysqlHost().then(setHost); else void getSpaceBackend(spaceId).then((b) => { if (b) setHost(b.host); }); }, [mysql, spaceId]);
  const [tables, setTables] = useState<DbTable[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "setup" | "error">("loading");
  const [error, setError] = useState("");
  const [view, setView] = useState<{ kind: "list" } | { kind: "create" } | { kind: "api-key" } | { kind: "proxy" } | { kind: "rls" } | { kind: "edge-fns" } | { kind: "edge-secrets" } | { kind: "auth-config" } | { kind: "own-backend" } | { kind: "table"; table: DbTable }>({ kind: "list" });

  const refresh = async () => {
    try {
      const t = await api.listTables(spaceId);
      setTables(t); setStatus("ok"); setError("");
      return t;
    } catch (e) {
      setStatus(e instanceof DbSetupError ? "setup" : "error");
      setError(e instanceof Error ? e.message : String(e));
      return null;
    }
  };
  useEffect(() => { void refresh(); }, [spaceId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="db-title">
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border bg-card text-card-foreground shadow-lg">
        <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
          {view.kind !== "list" && <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setView({ kind: "list" })} aria-label="Volver"><ArrowLeft /></Button>}
          <Database className="size-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <h2 id="db-title" className="truncate font-semibold">{view.kind === "table" ? view.table.name : view.kind === "create" ? "Crear tabla" : view.kind === "api-key" ? "API Key" : view.kind === "proxy" ? "Proxy Server" : view.kind === "rls" ? "Políticas RLS" : view.kind === "edge-fns" ? "Edge Functions" : view.kind === "edge-secrets" ? "Edge Secrets" : view.kind === "auth-config" ? "Configuración Auth Invetado" : view.kind === "own-backend" ? "Añadir tu propio backend" : mysql ? "Base de datos con MySQL" : "Base de datos"}</h2>
            <p className="flex items-center gap-1.5 truncate font-mono text-xs text-muted-foreground">
              <span className={`inline-block size-2 shrink-0 rounded-full ${status === "ok" ? "bg-green-500" : status === "loading" ? "bg-muted-foreground" : "bg-destructive"}`} />
              {host}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar"><X /></Button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-3">
          {status === "loading" && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Conectando…</p>}
          {status === "setup" && (
            <div className="space-y-2 rounded-md border border-orange-500/40 bg-orange-500/10 p-3 text-sm">
              <p className="font-medium">{mysql ? "Falta conectar MySQL" : "Falta preparar la base de datos"}</p>
              {mysql ? <p className="text-muted-foreground">La Base de datos con MySQL no respondió. Vuelve a intentarlo en un momento.</p> : <p className="text-muted-foreground">El proyecto {DEPOF_DB_HOST} todavía no tiene las tablas de Depof. El dueño del proyecto Supabase debe ejecutar una vez el archivo <code>supabase-depof-db.sql</code> del repositorio en su SQL Editor.</p>}
              <Button size="sm" variant="outline" onClick={() => { setStatus("loading"); void refresh(); }}>Reintentar</Button>
            </div>
          )}
          {status === "error" && (
            <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
              <p className="font-medium text-destructive">No se pudo conectar</p>
              <p className="text-muted-foreground">{error}</p>
              <Button size="sm" variant="outline" onClick={() => { setStatus("loading"); void refresh(); }}>Reintentar</Button>
            </div>
          )}
          {status === "ok" && tables && view.kind === "list" && (
            <TableList mysql={mysql} tables={tables} canEdit={canEdit} onOpen={(table) => setView({ kind: "table", table })} onCreate={() => setView({ kind: "create" })} onApiKey={() => setView({ kind: "api-key" })} onProxy={() => setView({ kind: "proxy" })} onRls={() => setView({ kind: "rls" })} onEdgeFns={() => setView({ kind: "edge-fns" })} onEdgeSecrets={() => setView({ kind: "edge-secrets" })} onAuthConfig={() => setView({ kind: "auth-config" })} onOwnBackend={() => setView({ kind: "own-backend" })} />
          )}
          {status === "ok" && view.kind === "api-key" && (
            <APIKeysDialog spaceId={spaceId} onClose={() => setView({ kind: "list" })} />
          )}
          {status === "ok" && view.kind === "proxy" && !mysql && <ProxyPanel spaceId={spaceId} />}
          {status === "ok" && view.kind === "edge-fns" && canEdit && <EdgeFunctionsPanel spaceId={spaceId} userName={userName} />}
          {status === "ok" && view.kind === "edge-secrets" && canEdit && <EdgeSecretsPanel spaceId={spaceId} userName={userName} />}
          {status === "ok" && view.kind === "own-backend" && !mysql && <OwnBackendPanel spaceId={spaceId} userName={userName} canEdit={canEdit} onSaved={(h) => setHost(h ?? DEPOF_DB_HOST)} />}
          {status === "ok" && view.kind === "auth-config" && <AuthConfigPanel spaceId={spaceId} isOwner={isOwner} />}
          {status === "ok" && view.kind === "rls" && canEdit && !mysql && <DatabaseRlsPanel tables={tables ?? []} isOwner={isOwner} onApplied={() => void refresh()} />}
          {status === "ok" && view.kind === "create" && canEdit && (
            <CreateTable
              existing={(tables ?? []).map((t) => t.name)}
              fitsInStorage={fitsInStorage}
              onCreate={async (name, columns) => {
                const table = await api.createTable(spaceId, name, columns);
                if (!table) throw new Error("No se recibió la tabla creada.");
                await refresh(); onChanged();
                setView({ kind: "table", table });
              }}
            />
          )}
          {status === "ok" && view.kind === "table" && (
            <TableEditor
              key={view.table.id}
              api={api}
              table={view.table}
              spaceId={spaceId}
              canEdit={canEdit}
              fitsInStorage={fitsInStorage}
              onTableChanged={async (deleted) => {
                const t = await refresh(); onChanged();
                if (deleted) { setView({ kind: "list" }); return; }
                const updated = t?.find((x) => x.id === view.table.id);
                if (updated) setView({ kind: "table", table: updated });
              }}
              onRowsChanged={onChanged}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function TableList({ mysql, tables, canEdit, onOpen, onCreate, onApiKey, onProxy, onRls, onEdgeFns, onEdgeSecrets, onAuthConfig, onOwnBackend }: { mysql: boolean; tables: DbTable[]; canEdit: boolean; onOpen: (t: DbTable) => void; onCreate: () => void; onApiKey: () => void; onProxy: () => void; onRls: () => void; onEdgeFns: () => void; onEdgeSecrets: () => void; onAuthConfig: () => void; onOwnBackend: () => void }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">✅ Conectado{mysql ? " a MySQL de Depof (sin login)" : ""}. Los datos son reales y compartidos: el dueño, los colaboradores y tu web publicada ven lo mismo.</p>
      {canEdit && !mysql && <button type="button" onClick={onOwnBackend} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-emerald-500/10"><SupabaseIcon className="size-6" /></span><span><b className="block">Añadir tu propio backend</b><span className="text-sm text-muted-foreground">Pon el enlace de tu proyecto Supabase</span></span><ChevronRight className="ml-auto size-4 text-muted-foreground" /></button>}
      {canEdit && <button type="button" onClick={onApiKey} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><KeyRound className="size-6" /></span><span><b className="block">API Key</b><span className="text-sm text-muted-foreground">Guarda una clave para este espacio</span></span></button>}
      {canEdit && !mysql && <button type="button" onClick={onProxy} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><Server className="size-6" /></span><span><b className="block">Proxy Server</b><span className="text-sm text-muted-foreground">Copia el endpoint para conectar webs externas</span></span><Copy className="ml-auto size-4 text-muted-foreground" /></button>}
      {canEdit && !mysql && <button type="button" onClick={onRls} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><ShieldCheck className="size-6" /></span><span><b className="block">Políticas RLS</b><span className="text-sm text-muted-foreground">Selecciona tablas y configura permisos de acceso</span></span><ChevronRight className="ml-auto size-4 text-muted-foreground" /></button>}
      {canEdit && <button type="button" onClick={onEdgeFns} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><Zap className="size-6" /></span><span><b className="block">Edge Functions</b><span className="text-sm text-muted-foreground">Crea, despliega o elimina funciones de servidor</span></span><ChevronRight className="ml-auto size-4 text-muted-foreground" /></button>}
      {canEdit && <button type="button" onClick={onAuthConfig} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><ShieldCheck className="size-6" /></span><span><b className="block">Configuración Auth Invetado</b><span className="text-sm text-muted-foreground">Configura la autenticación del login de este espacio</span></span><ChevronRight className="ml-auto size-4 text-muted-foreground" /></button>}
      {canEdit && <button type="button" onClick={onEdgeSecrets} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><LockKeyhole className="size-6" /></span><span><b className="block">Edge Secrets</b><span className="text-sm text-muted-foreground">Guarda claves para tus funciones</span></span><ChevronRight className="ml-auto size-4 text-muted-foreground" /></button>}
      {canEdit && (
        <button type="button" onClick={onCreate} className="flex w-full items-center gap-3 rounded-lg border-2 border-dashed border-primary/50 p-4 text-left hover:bg-primary/5 focus:outline-none focus:ring-2 focus:ring-primary">
          <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><Table2 className="size-6" /></span>
          <span><b className="block">Crear tabla</b><span className="text-sm text-muted-foreground">Define columnas y guarda datos reales</span></span>
          <Plus className="ml-auto size-5 text-primary" />
        </button>
      )}
      {tables.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{canEdit ? "Aún no hay tablas. Crea la primera." : "Este espacio aún no tiene tablas."}</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {tables.map((t) => (
            <button key={t.id} type="button" onClick={() => onOpen(t)} className="flex items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary">
              <Table2 className="size-5 shrink-0 text-primary" />
              <span className="min-w-0"><b className="block truncate font-mono">{t.name}</b><span className="text-xs text-muted-foreground">{t.columns.length} columna{t.columns.length === 1 ? "" : "s"}{t.access === "privada" ? " · 🔒 Privada" : t.access === "lectura" ? " · 👁️ Solo lectura" : ""}</span></span>
            </button>
          ))}
        </div>
      )}
      <div className="rounded-md bg-muted p-3 font-mono text-xs leading-relaxed text-muted-foreground">
        <p className="mb-1 font-sans font-medium text-foreground">Úsala desde tu web:</p>
        <p>await depof.{mysql ? "mysql" : "db"}.list("mensajes")</p>
        <p>await depof.{mysql ? "mysql" : "db"}.add("mensajes", {"{"} texto: "hola" {"}"})</p>
        <p>await depof.{mysql ? "mysql" : "db"}.update("mensajes", id, {"{"} texto: "editado" {"}"})</p>
        <p>await depof.{mysql ? "mysql" : "db"}.remove("mensajes", id)</p>
      </div>
    </div>
  );
}




function AuthConfigPanel({ spaceId, isOwner }: { spaceId: string; isOwner: boolean }) {
  const [loading, setLoading] = useState(true);
  const [files, setFiles] = useState<string[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [provider, setProvider] = useState<"depof" | "supabase">("depof");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [{ data: setting, error: settingError }, { data, error: queryError }] = await Promise.all([
          supabase.from("depof_auth_settings").select("enabled, auth_provider").eq("space_id", spaceId).maybeSingle(),
          fetchAllRows((from, to) => supabase.from("files").select("path, content, is_folder")
            .eq("space_id", spaceId).eq("is_folder", false).order("path").range(from, to)),
        ]);
        if (settingError) throw new Error(settingError.message);
        if (queryError) throw new Error(queryError.message);
        const candidates = (data ?? []).filter((file) => /\.(html?|jsx?|tsx?|vue|svelte)$/i.test(file.path));
        const matches = candidates.filter((file) => {
          const source = String(file.content ?? "");
          return /type\s*=\s*["']password["']|type\s*=\{\s*["']password["']\s*\}/i.test(source)
            && /signInWithPassword|signUp\s*\(|login|iniciar sesión|crear cuenta|iniciar-sesion/i.test(source);
        }).map((file) => file.path);
        if (active) { setEnabled(!!setting?.enabled); setProvider(setting?.auth_provider === "supabase" ? "supabase" : "depof"); setFiles(matches); }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : String(e));
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [spaceId]);

  const toggle = async () => {
    if (!isOwner || saving) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const next = !enabled;
      const { data, error: rpcError } = await supabase.rpc("depof_auth_set_enabled", { p_space_id: spaceId, p_enabled: next });
      if (rpcError) throw new Error(rpcError.message);
      setEnabled(data === true);
      setMessage(data === true ? "Inicio de sesión activado. Este espacio conserva su proveedor actual." : "Inicio de sesión desactivado para este espacio.");
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setSaving(false); }
  };

  const changeProvider = async () => {
    if (!isOwner || saving || provider === "supabase") return;
    const accepted = window.confirm("Vas a sustituir depof.auth por Supabase Auth en esta web publicada y en Publicar con servidor. Las cuentas y sesiones antiguas de depof.auth no se trasladan automáticamente. Las nuevas cuentas usarán la confirmación de email configurada en el proyecto Supabase. ¿Continuar?");
    if (!accepted) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const { data, error: rpcError } = await supabase.rpc("depof_auth_set_provider", { p_space_id: spaceId, p_provider: "supabase" });
      if (rpcError) throw new Error(rpcError.message);
      if (data !== "supabase") throw new Error("Supabase no confirmó el cambio de proveedor.");
      setProvider("supabase");
      setMessage("Supabase Auth seleccionado para este espacio. Las sesiones anteriores de depof.auth ya no se utilizarán.");
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setSaving(false); }
  };

  return (
    <div className="space-y-3 text-sm">
      <div className="rounded-md border p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium">Acceso de usuarios de este espacio</p>
          <span className={`rounded-full px-2 py-1 text-xs ${enabled ? "bg-green-500/10 text-green-700" : "bg-muted text-muted-foreground"}`}>{enabled ? "Activado" : "Desactivado"}</span>
        </div>
        <p className="text-muted-foreground">Activar el acceso por sí solo no cambia el proveedor de autenticación.</p>
        <Button className="w-full" variant={enabled ? "outline" : "default"} onClick={() => void toggle()} disabled={!isOwner || loading || saving}>
          {saving ? <Loader2 className="animate-spin" /> : null}
          {enabled ? "Desactivar inicio de sesión" : "Activar inicio de sesión"}
        </Button>
      </div>
      <div className="rounded-md border p-3 space-y-2">
        <p className="font-medium">Proveedor de autenticación</p>
        <p>Actual: <b>{provider === "supabase" ? "Supabase Auth" : "depof.auth"}</b></p>
        {provider === "depof" ? (
          <>
            <p className="text-muted-foreground">Al cambiarlo, las webs publicadas y los proyectos con Publicar con servidor usarán Supabase Auth. El cambio requiere confirmación y no migra las contraseñas ni las cuentas antiguas.</p>
            <Button className="w-full" onClick={() => void changeProvider()} disabled={!isOwner || !enabled || loading || saving}>
              {saving ? <Loader2 className="animate-spin" /> : <ShieldCheck />}Cambiar a Supabase Auth
            </Button>
            {!enabled && <p className="text-xs text-muted-foreground">Primero activa el inicio de sesión de este espacio.</p>}
          </>
        ) : <p className="text-muted-foreground">Este espacio ya usa Supabase Auth. Los formularios de acceso emplean el servicio Auth del proyecto Supabase.</p>}
      </div>
      <div className="rounded-md border p-3 space-y-1">
        <p className="font-medium">Confirmación de email</p>
        <p className="text-muted-foreground">Cuando Supabase Auth tenga activada la confirmación de email en la configuración del proyecto, al crear una cuenta se enviará el correo y la web avisará que debe confirmarse antes de iniciar sesión. Este ajuste de Supabase es global al proyecto, no independiente por espacio.</p>
      </div>
      <div className="rounded-md border p-3 space-y-2">
        <p className="font-medium">Detección del formulario de login</p>
        {loading ? <p className="text-muted-foreground">Revisando archivos…</p> : error ? <p className="text-destructive">{error}</p> : files.length ? (
          <div className="space-y-1"><p className="text-muted-foreground">Posibles formularios encontrados:</p>{files.map((path) => <p key={path} className="rounded bg-muted px-2 py-1 font-mono text-xs break-all">{path}</p>)}</div>
        ) : <p className="text-muted-foreground">No se encontró un formulario reconocible con contraseña y acción de acceso.</p>}
      </div>
      {error && <p className="text-destructive">{error}</p>}
      {message && <p className="text-xs text-green-700">{message}</p>}
      {!isOwner && <p className="text-xs text-muted-foreground">Solo el propietario del espacio puede cambiar estos ajustes.</p>}
    </div>
  );
}

function ProxyPanel({ spaceId }: { spaceId: string }) {
  const [copied, setCopied] = useState(false);
  const appOrigin = typeof window === "undefined" ? "https://depof.lovable.app" : window.location.origin;
  const proxyEndpoint = `${appOrigin}/api/public/proxy`;
  const proxyCode = `// Proxy HTTP/HTTPS de Depof
const DEPOF_PROXY = ${JSON.stringify(proxyEndpoint)};

async function depofFetch(destinationUrl, options = {}) {
  const proxyUrl = new URL(DEPOF_PROXY);
  proxyUrl.searchParams.set("url", destinationUrl);
  return fetch(proxyUrl.toString(), options);
}

// Base de datos del espacio actual de Depof
// Incluye depof.db.list, add, update y remove.
` + dbRuntimeScript(spaceId);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(proxyCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-md border border-primary/30 bg-primary/5 p-3">
        <div className="mb-2 flex items-center gap-2 font-medium"><Server className="size-4 text-primary" />Código completo del proxy</div>
        <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded bg-muted p-3 text-xs leading-relaxed">{proxyCode}</pre>
        <Button className="mt-3 w-full" onClick={() => void copy()}>{copied ? <Check /> : <Copy />}{copied ? "Código copiado" : "Copiar código completo"}</Button>
      </div>
      <p className="text-xs text-muted-foreground">La función acepta cualquier URL de destino HTTP/HTTPS público y opciones normales de fetch.</p>
    </div>
  );
}

function ColumnEditor({ columns, setColumns }: { columns: DbColumn[]; setColumns: (c: DbColumn[]) => void }) {
  return (
    <div className="space-y-2">
      {columns.map((c, i) => (
        <div key={i} className="flex items-center gap-2">
          <input className={`${inputCls} font-mono`} value={c.name} placeholder="nombre_columna" aria-label={`Nombre de la columna ${i + 1}`} onChange={(e) => setColumns(columns.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
          <select className={`${inputCls} w-32 shrink-0`} value={c.type} aria-label={`Tipo de la columna ${i + 1}`} onChange={(e) => setColumns(columns.map((x, j) => (j === i ? { ...x, type: e.target.value as DbColumnType } : x)))}>
            {COLUMN_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setColumns(columns.filter((_, j) => j !== i))} disabled={columns.length <= 1} aria-label={`Quitar columna ${i + 1}`}><Trash2 className="size-4" /></Button>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => setColumns([...columns, { name: "", type: "texto" }])} disabled={columns.length >= 30}><Plus />Añadir columna</Button>
    </div>
  );
}

function cleanColumns(columns: DbColumn[]): { columns?: DbColumn[]; error?: string } {
  const out = columns.map((c) => ({ ...c, name: normalizeName(c.name) }));
  if (out.some((c) => !NAME_RE.test(c.name))) return { error: "Cada columna necesita un nombre (letras, números o _)." };
  const names = out.map((c) => c.name);
  if (names.some((n) => n === "id" || n === "created_at")) return { error: '"id" y "created_at" ya los pone Depof automáticamente.' };
  if (new Set(names).size !== names.length) return { error: "Hay columnas con el mismo nombre." };
  return { columns: out };
}

function CreateTable({ existing, fitsInStorage, onCreate }: { existing: string[]; fitsInStorage: (b: number) => boolean; onCreate: (name: string, columns: DbColumn[]) => Promise<void> }) {
  const [name, setName] = useState("");
  const [columns, setColumns] = useState<DbColumn[]>([{ name: "nombre", type: "texto" }]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const save = async () => {
    setErr("");
    const n = normalizeName(name);
    if (!NAME_RE.test(n)) { setErr("Escribe un nombre para la tabla (letras, números o _)."); return; }
    if (existing.includes(n)) { setErr("Ya existe una tabla con ese nombre."); return; }
    const c = cleanColumns(columns);
    if (c.error || !c.columns) { setErr(c.error ?? ""); return; }
    if (!fitsInStorage(sizeOf({ name: n, columns: c.columns }))) return;
    setSaving(true);
    try { await onCreate(n, c.columns); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setSaving(false); }
  };
  return (
    <div className="space-y-4">
      <label className="block space-y-1">
        <span className="text-sm font-medium">Nombre de la tabla</span>
        <input className={`${inputCls} font-mono`} value={name} onChange={(e) => setName(e.target.value)} placeholder="mensajes" autoFocus />
        {name && normalizeName(name) !== name && <span className="text-xs text-muted-foreground">Se guardará como <code>{normalizeName(name) || "…"}</code></span>}
      </label>
      <div className="space-y-1">
        <p className="text-sm font-medium">Columnas</p>
        <p className="text-xs text-muted-foreground">Cada fila tendrá además <code>id</code> y <code>created_at</code> automáticos.</p>
        <ColumnEditor columns={columns} setColumns={setColumns} />
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <Button className="w-full" onClick={() => void save()} disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <Save />}Guardar tabla</Button>
    </div>
  );
}

function TableEditor({ api, table, spaceId, canEdit, fitsInStorage, onTableChanged, onRowsChanged }: {
  api: DbApi; table: DbTable; spaceId: string; canEdit: boolean; fitsInStorage: (b: number) => boolean;
  onTableChanged: (deleted: boolean) => Promise<void>; onRowsChanged: () => void;
}) {
  const [original, setOriginal] = useState<DbRow[] | null>(null);
  const [rows, setRows] = useState<EditRow[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [editingCols, setEditingCols] = useState<DbColumn[] | null>(null);

  const load = async () => {
    try {
      const r = await api.listRows(table.id);
      setOriginal(r);
      setRows(r.map((x) => ({ key: x.id, id: x.id, data: { ...x.data } })));
      setRemoved([]);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setOriginal([]); }
  };
  useEffect(() => { void load(); }, [table.id]);

  const byId = useMemo(() => new Map((original ?? []).map((r) => [r.id, r])), [original]);
  const changed = rows.filter((r) => r.id && JSON.stringify(byId.get(r.id)?.data ?? {}) !== JSON.stringify(r.data));
  const added = rows.filter((r) => !r.id);
  const dirty = changed.length > 0 || added.length > 0 || removed.length > 0;

  const setCell = (key: string, col: DbColumn, raw: unknown) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, data: { ...r.data, [col.name]: coerce(col.type, raw) } } : r)));

  const save = async () => {
    setErr(""); setMsg("");
    const before = [...changed.map((r) => byId.get(r.id!)?.data), ...removed.map((id) => byId.get(id)?.data)].reduce((t, d) => t + sizeOf(d), 0);
    const after = [...changed, ...added].reduce((t, r) => t + sizeOf(r.data), 0);
    if (!fitsInStorage(after - before)) return;
    setSaving(true);
    try {
      await api.saveRows(table.id, spaceId, removed, changed.map((r) => ({ id: r.id!, data: r.data })), added.map((r) => r.data));
      await load();
      onRowsChanged();
      setMsg("✅ Guardado");
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setSaving(false); }
  };

  const saveColumns = async () => {
    if (!editingCols) return;
    const c = cleanColumns(editingCols);
    if (c.error || !c.columns) { setErr(c.error ?? ""); return; }
    setSaving(true); setErr("");
    try { await api.updateTableColumns(table.id, c.columns); setEditingCols(null); await onTableChanged(false); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setSaving(false); }
  };

  const removeTable = async () => {
    if (!confirm(`¿Borrar la tabla "${table.name}" y todos sus datos? No se puede deshacer.`)) return;
    setSaving(true);
    try { await api.deleteTable(table.id); await onTableChanged(true); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setSaving(false); }
  };

  if (original === null) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Cargando datos…</p>;

  if (editingCols) return (
    <div className="space-y-3">
      <p className="text-sm font-medium">Columnas de <code>{table.name}</code></p>
      <p className="text-xs text-muted-foreground">Quitar una columna no borra lo ya guardado en ella; solo deja de mostrarse.</p>
      <ColumnEditor columns={editingCols} setColumns={setEditingCols} />
      {err && <p className="text-sm text-destructive">{err}</p>}
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={() => { setEditingCols(null); setErr(""); }}>Cancelar</Button>
        <Button className="flex-1" onClick={() => void saveColumns()} disabled={saving}><Save />Guardar columnas</Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">{rows.length} fila{rows.length === 1 ? "" : "s"}</span>
        {canEdit && <>
          <Button variant="outline" size="sm" className="ml-auto" onClick={() => setEditingCols(table.columns.map((c) => ({ ...c })))}>Columnas</Button>
          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => void removeTable()} disabled={saving}><Trash2 />Borrar tabla</Button>
        </>}
      </div>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-max text-sm">
          <thead className="bg-muted text-left">
            <tr>
              {table.columns.map((c) => <th key={c.name} className="px-2 py-1.5 font-mono font-medium">{c.name} <span className="text-xs font-normal text-muted-foreground">{COLUMN_TYPES.find((t) => t.value === c.type)?.label}</span></th>)}
              {canEdit && <th className="w-10" />}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className={`border-t ${!r.id ? "bg-green-500/10" : changed.includes(r) ? "bg-orange-500/10" : ""}`}>
                {table.columns.map((c) => {
                  const v = r.data[c.name];
                  return (
                    <td key={c.name} className="px-1 py-1 align-middle">
                      {c.type === "si_no" ? (
                        <input type="checkbox" className="size-4 accent-primary" checked={v === true} disabled={!canEdit} onChange={(e) => setCell(r.key, c, e.target.checked)} aria-label={c.name} />
                      ) : (
                        <input
                          className={`${inputCls} min-w-28`}
                          type={c.type === "numero" ? "number" : c.type === "fecha" ? "date" : "text"}
                          value={v === null || v === undefined ? "" : String(v)}
                          disabled={!canEdit}
                          onChange={(e) => setCell(r.key, c, e.target.value)}
                          aria-label={c.name}
                        />
                      )}
                    </td>
                  );
                })}
                {canEdit && (
                  <td className="px-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label="Borrar fila" onClick={() => {
                      if (r.id) setRemoved((x) => [...x, r.id!]);
                      setRows((rs) => rs.filter((x) => x.key !== r.key));
                    }}><Trash2 className="size-4" /></Button>
                  </td>
                )}
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={table.columns.length + 1} className="px-2 py-6 text-center text-muted-foreground">Sin datos todavía.</td></tr>}
          </tbody>
        </table>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setRows((rs) => [...rs, { key: `new-${crypto.randomUUID()}`, data: {} }])} disabled={rows.length >= 1000}><Plus />Añadir fila</Button>
          {msg && !dirty && <span className="text-sm text-muted-foreground">{msg}</span>}
          <Button className="ml-auto" onClick={() => void save()} disabled={!dirty || saving}>{saving ? <Loader2 className="animate-spin" /> : <Save />}Guardar</Button>
        </div>
      ) : <p className="text-xs text-muted-foreground">Modo lectura: únete al espacio para editar los datos.</p>}
    </div>
  );
}
