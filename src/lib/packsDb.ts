// Packs Pro guardados en la base de datos independiente Depof (Supabase gcvxwimitqytrracyjlt).
// Tablas: depof_pack_backups, depof_pack_quality, depof_pack_snippets, depof_pack_form_fields.
import { DEPOF_DB_KEY, DEPOF_DB_REST } from "@/lib/depofDb";
import { authClient } from "@/integrations/supabase/authClient";

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data: sessionData } = await authClient.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("Inicia sesión en Depof para acceder a tus datos.");
  const res = await fetch(`${DEPOF_DB_REST}/${path}`, {
    ...init,
    headers: { apikey: DEPOF_DB_KEY, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(body?.message || `Error ${res.status} en la base de datos Depof`);
  return body as T;
}
const enc = encodeURIComponent;

// Copias del espacio
export type BackupFile = { path: string; is_folder: boolean; content: string };
export type BackupMeta = { id: string; space_id: string; name: string; created_by: string; bytes: number; file_count: number; created_at: string };
export type Backup = BackupMeta & { files: BackupFile[] };
export const listBackups = (spaceId: string) =>
  req<BackupMeta[]>(`depof_pack_backups?select=id,space_id,name,created_by,bytes,file_count,created_at&space_id=eq.${enc(spaceId)}&order=created_at.desc`);
export const getBackup = async (id: string) => (await req<Backup[]>(`depof_pack_backups?select=*&id=eq.${enc(id)}`))[0] ?? null;
export const createBackup = async (b: Omit<Backup, "id" | "created_at">) => (await req<BackupMeta[]>("depof_pack_backups?select=id,space_id,name,created_by,bytes,file_count,created_at", { method: "POST", body: JSON.stringify(b) }))[0];
export const deleteBackup = (id: string) => req<null>(`depof_pack_backups?id=eq.${enc(id)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });

// Historial de calidad
export type QualityEntry = { id: string; space_id: string; score: number; issues: number; pages: number; created_by: string; created_at: string };
export const listQuality = async (spaceId: string) =>
  (await req<QualityEntry[]>(`depof_pack_quality?select=*&space_id=eq.${enc(spaceId)}&order=created_at.desc&limit=20`)).reverse();
export const addQuality = (e: Omit<QualityEntry, "id" | "created_at">) => req<QualityEntry[]>("depof_pack_quality", { method: "POST", body: JSON.stringify(e) });

// Fragmentos (biblioteca por usuario)
export type Snippet = { id: string; owner_name: string; title: string; language: string; tags: string[]; code: string; uses: number; created_at: string };
export const listSnippets = (owner: string) => req<Snippet[]>(`depof_pack_snippets?select=*&owner_name=eq.${enc(owner)}&order=created_at.desc&limit=500`);
export const addSnippets = (rows: Omit<Snippet, "id" | "created_at">[]) => rows.length ? req<Snippet[]>("depof_pack_snippets", { method: "POST", body: JSON.stringify(rows) }) : Promise.resolve([] as Snippet[]);
export const setSnippetUses = (id: string, uses: number) => req<Snippet[]>(`depof_pack_snippets?id=eq.${enc(id)}`, { method: "PATCH", body: JSON.stringify({ uses }) });
export const deleteSnippet = (id: string) => req<null>(`depof_pack_snippets?id=eq.${enc(id)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });

// Tipos de campos de formularios
export const listFormFields = async <F,>(spaceId: string) => {
  const rows = await req<{ table_name: string; fields: F[] }[]>(`depof_pack_form_fields?select=table_name,fields&space_id=eq.${enc(spaceId)}`);
  return Object.fromEntries(rows.map((r) => [r.table_name, r.fields])) as Record<string, F[]>;
};
export const saveFormFields = (spaceId: string, tableName: string, fields: unknown[]) =>
  req<null>("depof_pack_form_fields?on_conflict=space_id,table_name", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ space_id: spaceId, table_name: tableName, fields, updated_at: new Date().toISOString() }) });
export const deleteFormFields = (spaceId: string, tableName: string) =>
  req<null>(`depof_pack_form_fields?space_id=eq.${enc(spaceId)}&table_name=eq.${enc(tableName)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
