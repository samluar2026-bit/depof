// depof-endpoint: endpoints y webhooks para las webs de Depof (Depof App Kit).
//   GET  /depof-endpoint/<spaceId>/data/<tabla>?campo=valor&q=texto&page=1&per_page=20&order=-created_at
//   GET  /depof-endpoint/<spaceId>/data/<tabla>/<id>
//   POST /depof-endpoint/<spaceId>/hook/<nombre>   (recibe webhooks de otros servicios)
// Los webhooks se guardan en la tabla "webhooks" del espacio (se crea sola) y la web los recibe
// en tiempo real con depof.webhooks.on("<nombre>", fn) o con un flujo "when": "webhook:<nombre>".
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-depof-signature",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NAME = /^[a-z_][a-z0-9_]{0,39}$/;
const FIELD = /^[a-zA-Z_][a-zA-Z0-9_]{0,39}$/;
const MAX_BODY = 64 * 1024;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const flat = (r: { id: string; data: Record<string, unknown>; created_at: string; updated_at: string }) =>
  ({ ...(r.data ?? {}), id: r.id, created_at: r.created_at, updated_at: r.updated_at });

async function tableId(space: string, name: string, create = false) {
  const { data, error } = await db.from("depof_db_tables").select("id").eq("space_id", space).eq("name", name).maybeSingle();
  if (error) throw error;
  if (data?.id) return data.id as string;
  if (!create) return null;
  const columns = [
    { name: "hook", type: "texto" }, { name: "method", type: "texto" },
    { name: "payload", type: "texto" }, { name: "received_at", type: "fecha" },
  ];
  const { data: made, error: e2 } = await db.from("depof_db_tables").insert({ space_id: space, name, columns }).select("id").single();
  if (e2) throw e2;
  return made.id as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const at = parts.indexOf("depof-endpoint");
  const [space, kind, name, rowId] = parts.slice(at + 1);

  if (!space || !UUID.test(space)) return json({ error: "Falta el id del espacio. Usa /depof-endpoint/<spaceId>/data/<tabla> o /hook/<nombre>." }, 400);
  if (!name || !NAME.test(name)) return json({ error: "Nombre no válido: usa minúsculas, números y _." }, 400);

  try {
    if (kind === "data") {
      if (req.method !== "GET") return json({ error: "Los endpoints de datos son de solo lectura (GET)." }, 405);
      const id = await tableId(space, name);
      if (!id) return json({ error: `No existe la tabla "${name}" en este espacio.` }, 404);
      if (rowId) {
        const { data, error } = await db.from("depof_db_rows").select("*").eq("table_id", id).eq("id", rowId).maybeSingle();
        if (error) throw error;
        return data ? json(flat(data)) : json({ error: "Fila no encontrada" }, 404);
      }
      const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
      const perPage = Math.min(100, Math.max(1, Number(url.searchParams.get("per_page")) || 20));
      let q = db.from("depof_db_rows").select("*", { count: "exact" }).eq("table_id", id);
      for (const [key, value] of url.searchParams) {
        if (["page", "per_page", "order", "q", "apikey"].includes(key) || !FIELD.test(key)) continue;
        q = q.eq(`data->>${key}`, value);
      }
      const order = url.searchParams.get("order") || "created_at";
      const desc = order.startsWith("-");
      const field = order.replace(/^-/, "");
      if (field === "created_at" || field === "updated_at") q = q.order(field, { ascending: !desc });
      else if (FIELD.test(field)) q = q.order(`data->${field}`, { ascending: !desc });
      const text = (url.searchParams.get("q") || "").trim().toLowerCase();
      let rows: ReturnType<typeof flat>[]; let total: number;
      if (text) {
        // Búsqueda de texto en todos los campos (hasta 1000 filas).
        const { data, error } = await q.limit(1000);
        if (error) throw error;
        const found = (data ?? []).map(flat).filter((r) => JSON.stringify(r).toLowerCase().includes(text));
        total = found.length; rows = found.slice((page - 1) * perPage, page * perPage);
      } else {
        const { data, error, count } = await q.range((page - 1) * perPage, page * perPage - 1);
        if (error) throw error;
        total = count ?? 0; rows = (data ?? []).map(flat);
      }
      return json({ rows, total, page, per_page: perPage, pages: Math.max(1, Math.ceil(total / perPage)) });
    }

    if (kind === "hook") {
      if (req.method === "GET") return json({ ok: true, hook: name, info: "Envía un POST con JSON a esta URL para activar el webhook." });
      const raw = await req.text();
      if (raw.length > MAX_BODY) return json({ error: "El webhook es demasiado grande (máximo 64 KB)." }, 413);
      let payload: unknown = raw;
      try { payload = raw ? JSON.parse(raw) : {}; } catch { /* texto o formulario */ }
      const query = Object.fromEntries(url.searchParams);
      const id = await tableId(space, "webhooks", true);
      const { data, error } = await db.from("depof_db_rows").insert({
        table_id: id, space_id: space,
        data: { hook: name, method: req.method, payload: typeof payload === "string" ? payload : JSON.stringify(payload), query, received_at: new Date().toISOString() },
      }).select("id").single();
      if (error) throw error;
      return json({ ok: true, id: data.id });
    }

    return json({ error: "Ruta no válida. Usa /data/<tabla> o /hook/<nombre>." }, 404);
  } catch (error) {
    return json({ error: (error as Error)?.message || "Error del servidor" }, 500);
  }
});
