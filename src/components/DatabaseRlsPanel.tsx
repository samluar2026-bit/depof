import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Check, Copy, ShieldCheck, ShieldAlert } from "lucide-react";

type PolicyMode = "private" | "read_only" | "public_crud" | "authenticated";

const TABLES = [
  { id: "depof_db_tables", label: "Definiciones de tablas" },
  { id: "depof_db_rows", label: "Filas y datos" },
] as const;

const MODES: { value: PolicyMode; label: string; description: string }[] = [
  { value: "private", label: "Privada", description: "Bloquea el acceso de anon y authenticated. Solo procesos de servidor con service_role podrán acceder." },
  { value: "read_only", label: "Lectura pública", description: "Cualquiera puede leer; solo el servidor puede escribir." },
  { value: "authenticated", label: "Solo usuarios autenticados", description: "Permite lectura y escritura a sesiones Supabase autenticadas. El login actual por nombre de Depof no crea esas sesiones." },
  { value: "public_crud", label: "Pública (lectura y escritura)", description: "Permite todas las operaciones a anon y authenticated. Es el comportamiento abierto actual y no se recomienda para datos privados." },
];

function buildSql(mode: PolicyMode, selected: string[]) {
  const roles = mode === "authenticated" ? "authenticated" : "anon, authenticated";
  const commands: string[] = [
    "-- Depof: configuración RLS generada desde Base de datos",
    "-- Revisa este SQL antes de ejecutarlo en Supabase SQL Editor.",
  ];
  for (const table of selected) {
    commands.push(
      `alter table public.${table} enable row level security;`,
      `do $rls$ declare p record; begin
  for p in select policyname from pg_policies
    where schemaname = 'public' and tablename = '${table}'
  loop
    execute format('drop policy if exists %I on public.${table}', p.policyname);
  end loop;
end $rls$;`,
    );
    if (mode === "read_only") {
      commands.push(`create policy "depof_${table}_select" on public.${table} for select to ${roles} using (true);`);
    } else if (mode === "public_crud" || mode === "authenticated") {
      commands.push(`create policy "depof_${table}_access" on public.${table} for all to ${roles} using (true) with check (true);`);
    }
  }
  commands.push("notify pgrst, 'reload schema';");
  return commands.join("\n\n");
}

export function DatabaseRlsPanel() {
  const [mode, setMode] = useState<PolicyMode>("private");
  const [selected, setSelected] = useState<string[]>(TABLES.map((t) => t.id));
  const [copied, setCopied] = useState(false);
  const sql = useMemo(() => buildSql(mode, selected), [mode, selected]);
  const toggle = (id: string) => setSelected((current) =>
    current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
  );
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  const description = MODES.find((item) => item.value === mode)?.description ?? "";

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
        <div><b>Configuración manual y protegida</b><p className="mt-1 text-muted-foreground">Depof genera el SQL; no ejecuta cambios de seguridad automáticamente. Copia el código y ejecútalo en el SQL Editor del proyecto Supabase secundario.</p></div>
      </div>

      <section className="space-y-2">
        <p className="text-xs text-amber-700">El SQL elimina las políticas existentes de cada tabla seleccionada y las sustituye por la opción elegida. No lo ejecutes sin revisar primero los permisos actuales.</p>
        <h3 className="text-sm font-semibold">1. Selecciona las tablas</h3>
        {TABLES.map((table) => (
          <label key={table.id} className="flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm">
            <input type="checkbox" checked={selected.includes(table.id)} onChange={() => toggle(table.id)} className="size-4 accent-primary" />
            <span>{table.label}</span>
            <code className="ml-auto text-xs text-muted-foreground">{table.id}</code>
          </label>
        ))}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">2. Selecciona la política RLS</h3>
        <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={mode} onChange={(e) => setMode(e.target.value as PolicyMode)}>
          {MODES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
        <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">{description}</p>
        {mode === "private" && <p className="text-xs text-amber-700">Atención: la base de datos del navegador dejará de funcionar hasta que exista un backend autorizado para estas operaciones.</p>}
        {mode === "authenticated" && <p className="text-xs text-amber-700">Atención: el acceso actual por nombre no equivale a una sesión autenticada de Supabase. Podrías bloquear el acceso actual.</p>}
      </section>

      <section className="space-y-2">
        <div className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" /><h3 className="text-sm font-semibold">3. SQL generado</h3></div>
        {selected.length === 0 ? <p className="text-sm text-destructive">Selecciona al menos una tabla para generar el SQL.</p> : (
          <>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted p-3 text-xs leading-relaxed">{sql}</pre>
            <Button className="w-full" onClick={() => void copy()} disabled={!sql}>{copied ? <Check /> : <Copy />}{copied ? "SQL copiado" : "Copiar SQL"}</Button>
          </>
        )}
      </section>
    </div>
  );
}
