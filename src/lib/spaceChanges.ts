// Solicitudes de «Publish Changes» → sección «Cambios».
// Las solicitudes se guardan en el Supabase independiente de Depof (gcvxwimitqytrracyjlt),
// vía la Edge Function depof-changes. Los archivos del espacio siguen en la base oficial.
import { createClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { DEPOF_DB_KEY } from "@/lib/depofDb";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { authClient } from "@/integrations/supabase/authClient";
import { isAutoApproveOn, sameName } from "@/lib/autoApprove";
import { logActivity } from "@/lib/depofMeta";

const INDEPENDENT_URL = "https://gcvxwimitqytrracyjlt.supabase.co";
const CHANGES_FN = `${INDEPENDENT_URL}/functions/v1/depof-changes`;
// La lista de «Cambios» está protegida con RLS (solo dueño y colaboradores aprobados con sesión real),
// así que este cliente manda la sesión de la cuenta de Depof. Sin ella la base devolvía la lista vacía
// y parecía que los cambios no se guardaban.
const sessionToken = async () => (await authClient.auth.getSession().catch(() => null))?.data.session?.access_token ?? null;
const changesDb = createClient(INDEPENDENT_URL, DEPOF_DB_KEY, { accessToken: sessionToken });

export type ChangeOperation = { action: string; path: string; content?: string; is_folder?: boolean };
export type ChangeRequest = {
  id: string; space_id: string; author_name: string; summary: string; operations: ChangeOperation[];
  status: "pending" | "applying" | "approved"; reviewed_by: string | null; reviewed_at: string | null; created_at: string;
};

async function call<T>(body: Record<string, unknown>): Promise<T> {
  // depof-changes identifica a quien publica con su sesión real de Depof (no con el nombre local).
  const { data: sessionData } = await authClient.auth.getSession().catch(() => ({ data: { session: null } }));
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("Inicia sesión en Depof para continuar.");
  let res: Response;
  try {
    res = await fetch(CHANGES_FN, { method: "POST", headers: { "Content-Type": "application/json", apikey: DEPOF_DB_KEY, Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(body) });
  } catch { throw new Error("No se pudo conectar con el servidor de Cambios."); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) throw new Error(data?.error || `Error ${res.status}`);
  return data as T;
}

export async function submitSpaceChange(spaceId: string, author: string, summary: string, operations: ChangeOperation[]) {
  const sent = await call<{ id: string }>({ action: "submit", spaceId, author, summary: summary.slice(0, 240), operations });
  // «Quitar confirmaciones»: si es TU espacio y lo tienes activado, se autoriza al instante.
  if (sent?.id && isAutoApproveOn(author)) {
    const { data: space } = await supabase.from("spaces").select("owner_name").eq("id", spaceId).maybeSingle();
    if (sameName((space as { owner_name?: string } | null)?.owner_name, author)) {
      try {
        await reviewSpaceChange(sent.id, author, "approve");
        // El registro se escribe uno tras otro (lee y guarda la lista) para no pisarse.
        void (async () => {
          for (const op of operations) {
            const label = op.action === "create" ? (op.is_folder ? "creó una carpeta" : "creó un archivo") : op.action === "update" ? "editó un archivo" : op.is_folder ? "eliminó una carpeta" : "eliminó un archivo";
            await logActivity(spaceId, author, label, op.path, `Autorizado automáticamente (sin confirmaciones). Propuesta: ${summary.slice(0, 240)}`, { changeId: sent.id }).catch(() => undefined);
          }
        })();
        return { ...sent, autoApproved: true };
      } catch (e) {
        // Si falla, el cambio queda pendiente en «Cambios» para autorizarlo a mano (no se pierde).
        return { ...sent, autoApproved: false, autoError: e instanceof Error ? e.message : String(e) };
      }
    }
  }
  return { ...sent, autoApproved: false };
}

export async function listSpaceChanges(spaceId: string) {
  if (!(await sessionToken())) throw new Error("Inicia sesión en Depof para ver los cambios del espacio.");
  const { data, error } = await changesDb.from("space_change_requests").select("*").eq("space_id", spaceId).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as ChangeRequest[];
}

const escLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

async function applyOperation(spaceId: string, op: ChangeOperation) {
  const path = op.path;
  if (op.action === "update") {
    const { data: file, error } = await supabase.from("files").select("id").eq("space_id", spaceId).eq("path", path).eq("is_folder", false).maybeSingle();
    if (error) throw new Error(error.message);
    if (!file) throw new Error(`No existe el archivo ${path}.`);
    const { error: e2 } = await supabase.rpc("save_file_version", { p_file_id: file.id, p_space_id: spaceId, p_content: op.content ?? "" });
    if (e2) throw new Error(e2.message);
  } else if (op.action === "create") {
    const isFolder = !!op.is_folder;
    const { data: existing } = await supabase.from("files").select("id,is_folder").eq("space_id", spaceId).eq("path", path).maybeSingle();
    if (existing) { if (isFolder && existing.is_folder) return; throw new Error(`La ruta ${path} ya existe.`); }
    const { error } = await supabase.from("files").insert({ space_id: spaceId, path, is_folder: isFolder, content: isFolder ? "" : op.content ?? "", version_initialized: !isFolder });
    if (error) throw new Error(error.message);
  } else if (op.action === "delete") {
    const a = await supabase.from("files").delete().eq("space_id", spaceId).eq("path", path);
    if (a.error) throw new Error(a.error.message);
    const b = await supabase.from("files").delete().eq("space_id", spaceId).like("path", `${escLike(path)}/%`);
    if (b.error) throw new Error(b.error.message);
  } else throw new Error("Tipo de operación no admitido.");
}

// Reintenta una operación de red unas veces antes de rendirse (los repositorios grandes hacen muchas
// peticiones seguidas y una sola caída no debe dejar la importación a medias).
async function withRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  let last: unknown;
  for (let attempt = 0; attempt < tries; attempt++) {
    try { return await fn(); } catch (e) { last = e; await new Promise((r) => setTimeout(r, 600 * (attempt + 1))); }
  }
  throw last;
}

const CREATE_BATCH = 100;

// Aplica una tanda de creaciones seguidas. Es idempotente: si una ruta ya existe (por ejemplo porque un
// intento anterior se cortó a la mitad), la carpeta se respeta y el archivo se actualiza con el contenido
// propuesto, en vez de fallar con «ya existe». Así volver a aprobar siempre termina la importación.
async function applyCreates(spaceId: string, ops: ChangeOperation[]) {
  const { data: rows, error } = await fetchAllRows((from, to) => supabase.from("files").select("id, path, is_folder").eq("space_id", spaceId).order("path").range(from, to));
  if (error) throw new Error(error.message);
  type Row = { id: string; path: string; is_folder: boolean };
  const existing = new Map<string, Row>(((rows ?? []) as unknown as Row[]).map((row) => [row.path, { ...row, is_folder: !!row.is_folder }]));
  const inserts: { space_id: string; path: string; is_folder: boolean; content: string; version_initialized: boolean }[] = [];
  for (const op of ops) {
    const isFolder = !!op.is_folder;
    const found = existing.get(op.path);
    if (found) {
      if (isFolder && found.is_folder) continue;
      if (!isFolder && !found.is_folder) {
        await withRetry(async () => {
          const { error: e } = await supabase.rpc("save_file_version", { p_file_id: found.id, p_space_id: spaceId, p_content: op.content ?? "" });
          if (e) throw new Error(e.message);
        });
        continue;
      }
      throw new Error(`La ruta ${op.path} ya existe con otro tipo (archivo/carpeta).`);
    }
    existing.set(op.path, { id: "", path: op.path, is_folder: isFolder });
    inserts.push({ space_id: spaceId, path: op.path, is_folder: isFolder, content: isFolder ? "" : op.content ?? "", version_initialized: !isFolder });
  }
  for (let i = 0; i < inserts.length; i += CREATE_BATCH) {
    const chunk = inserts.slice(i, i + CREATE_BATCH);
    await withRetry(async () => {
      const { error: e } = await supabase.from("files").insert(chunk);
      if (!e) return;
      // Si la tanda falla (p. ej. una parte ya entró en un intento anterior), se inserta una por una.
      for (const row of chunk) {
        const { data: there } = await supabase.from("files").select("id").eq("space_id", spaceId).eq("path", row.path).maybeSingle();
        if (there) continue;
        const { error: e2 } = await supabase.from("files").insert(row);
        if (e2) throw new Error(`${row.path}: ${e2.message}`);
      }
    });
  }
}

export async function reviewSpaceChange(requestId: string, reviewer: string, action: "approve" | "delete") {
  if (action === "delete") { await call({ action: "delete", requestId, reviewer }); return; }
  const claim = await call<{ spaceId: string; operations: ChangeOperation[] }>({ action: "claim", requestId, reviewer });
  try {
    const ops = claim.operations;
    for (let i = 0; i < ops.length;) {
      if (ops[i]?.action === "create") {
        let j = i;
        while (j < ops.length && ops[j]?.action === "create") j++;
        await applyCreates(claim.spaceId, ops.slice(i, j));
        i = j;
      } else {
        const op = ops[i++]!;
        await withRetry(() => applyOperation(claim.spaceId, op));
      }
    }
  } catch (e) {
    await call({ action: "release", requestId, reviewer }).catch(() => undefined);
    throw e;
  }
  await call({ action: "complete", requestId, reviewer });
}

/** Igual que submitSpaceChange pero devuelve { error } como hacía la RPC anterior. */
export async function submitSpaceChangeResult(spaceId: string, author: string, summary: string, operations: ChangeOperation[]): Promise<{ error: { message: string } | null; autoApproved?: boolean | undefined; autoError?: string | undefined }> {
  try { const r = await submitSpaceChange(spaceId, author, summary, operations); return { error: null, autoApproved: r.autoApproved, autoError: "autoError" in r ? r.autoError : undefined }; }
  catch (e) { return { error: { message: e instanceof Error ? e.message : String(e) } }; }
}
