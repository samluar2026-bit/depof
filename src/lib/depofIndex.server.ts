// Depof Indexea: el dueño o un colaborador aprobado pide que Google indexe la web publicada
// de su espacio (https://depof.lovable.app/p/<dominio>). La solicitud se guarda en la base de
// Depof y la gestionamos a mano desde Google Search Console (sitemap + "Solicitar indexación").
// Los espacios se validan contra la base OFICIAL de Depof (tablas spaces y members).
import { DEPOF_DB_KEY, DEPOF_DB_REST } from "@/lib/depofDb";

export const INDEX_SPACE = "depof-indexea";
export const INDEX_SITE = "https://depof.lovable.app";
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type IndexStatus = "pendiente" | "enviada" | "indexada" | "rechazada";
export type IndexRequest = {
  kind: "index_request";
  space_id: string;
  url: string;
  requested_by: string;
  status: IndexStatus;
  note?: string;
  created_at: string;
  updated_at: string;
};
export type Row = { id: string; data: IndexRequest; created_at: string };

export class HttpError extends Error { constructor(message: string, public status = 400) { super(message); } }
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

async function db<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${DEPOF_DB_REST}/${path}`, {
    ...init,
    headers: { apikey: DEPOF_DB_KEY, "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw Object.assign(new HttpError(body?.message || `Error ${res.status} de la base de datos`, 502), { code: body?.code });
  return body as T;
}

let tablePromise: Promise<string> | undefined;
export function indexTable() {
  if (!tablePromise) {
    tablePromise = (async () => {
      const q = `depof_db_tables?select=id&space_id=eq.${INDEX_SPACE}&name=eq.solicitudes`;
      const found = await db<{ id: string }[]>(q);
      if (found[0]) return found[0].id;
      try {
        const created = await db<{ id: string }[]>("depof_db_tables", { method: "POST", body: JSON.stringify({ space_id: INDEX_SPACE, name: "solicitudes", columns: [] }) });
        if (!created[0]) throw new HttpError("No se pudo preparar la tabla de indexación.", 502);
        return created[0].id;
      } catch (e) {
        const again = (e as { code?: string }).code === "23505" ? (await db<{ id: string }[]>(q))[0] : undefined;
        if (again) return again.id;
        throw e;
      }
    })();
    tablePromise.catch(() => { tablePromise = undefined; });
  }
  return tablePromise;
}

export async function listIndexRequests(spaceId?: string): Promise<Row[]> {
  const table = await indexTable();
  const filter = spaceId ? `&data->>space_id=eq.${encodeURIComponent(spaceId)}` : "";
  const rows = await db<Row[]>(`depof_db_rows?select=id,data,created_at&table_id=eq.${table}${filter}&order=created_at.desc&limit=5000`);
  return rows.filter((r) => r.data?.kind === "index_request" && UUID_RE.test(String(r.data.space_id)));
}

export const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
export const spaceUrl = (domain: string) => `${INDEX_SITE}/p/${encodeURIComponent(domain)}`;


export type Body = { action?: unknown; space_id?: unknown; user_name?: unknown };

async function insertRow(table: string, data: IndexRequest): Promise<Row | undefined> {
  const res = await fetch(`${DEPOF_DB_REST}/depof_db_rows`, {
    method: "POST",
    headers: { apikey: DEPOF_DB_KEY, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ table_id: table, data }),
  });
  if (!res.ok) throw new HttpError("No se pudo guardar la solicitud.", 502);
  return ((await res.json()) as Row[])[0];
}

async function loadSpace(spaceId: string) {
  const { getOfficialDb } = await import("@/lib/officialDb.server");
  const official = getOfficialDb();
  const [{ data: space, error }, { data: members }] = await Promise.all([
    official.from("spaces").select("id, owner_name, domain").eq("id", spaceId).maybeSingle(),
    official.from("members").select("user_name, status").eq("space_id", spaceId),
  ]);
  if (error) throw new HttpError("No se pudo validar el espacio.", 502);
  if (!space) throw new HttpError("El espacio no existe.", 404);
  return { space, members: members ?? [] };
}

export async function handleIndexea(body: Body) {
  const action = String(body.action ?? "");
  const spaceId = String(body.space_id ?? "");
  const userName = String(body.user_name ?? "").trim();
  if (!UUID_RE.test(spaceId)) throw new HttpError("Falta un space_id válido.");
  if (!userName || userName.length > 80) throw new HttpError("Entra con tu nombre de Depof.");

  const { space, members } = await loadSpace(spaceId);
  const canEdit = same(space.owner_name, userName) || members.some((m) => m.status === "approved" && same(m.user_name, userName));
  if (!canEdit) throw new HttpError("Solo el dueño y los colaboradores del espacio pueden pedir la indexación.", 403);

  const url = space.domain ? spaceUrl(space.domain) : null;
  const latest = (await listIndexRequests(spaceId))[0] ?? null;

  if (action === "status") return { published: !!url, url, request: latest ? { id: latest.id, ...latest.data } : null };

  if (action === "request") {
    if (!url) throw new HttpError("Primero publica tu web para poder indexarla.");
    // Si ya hay una solicitud abierta para esta misma URL, no se duplica.
    if (latest && (latest.data.status === "pendiente" || latest.data.status === "enviada") && latest.data.url === url) {
      return { published: true, url, request: { id: latest.id, ...latest.data }, already: true };
    }
    const now = new Date().toISOString();
    const data: IndexRequest = { kind: "index_request", space_id: spaceId, url, requested_by: userName, status: "pendiente", created_at: now, updated_at: now };
    const row = await insertRow(await indexTable(), data);
    if (!row) throw new HttpError("No se pudo guardar la solicitud.", 502);
    return { published: true, url, request: { id: row.id, ...row.data } };
  }

  throw new HttpError("Acción no válida.");
}

