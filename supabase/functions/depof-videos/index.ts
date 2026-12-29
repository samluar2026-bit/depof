// Depof → Vídeo websites: vídeos públicos de webs con likes, corazones y comentarios.
// Todo pasa por esta función con la service role; las tablas no están abiertas a anon.
// Las tablas y el bucket se crean solos la primera vez (create if not exists).
// La identidad es el nombre local de Depof, igual que el resto de la app (no es login real).
import postgres from "npm:postgres@3.4.5";
import { createClient } from "npm:@supabase/supabase-js@2";

const BUCKET = "depof-videos";
const MAX_BYTES = 50 * 1024 * 1024;
const MIME: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const LIMITS = { uploadsPerDay: 5, commentsPerMinute: 6 };
const SUPA_URL = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(SUPA_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
class Bad extends Error { constructor(msg: string, public status = 400) { super(msg); } }

let ready: Promise<void> | null = null;
function setup() {
  ready ??= (async () => {
    await sql.unsafe(`
      create table if not exists public.depof_videos (
        id uuid primary key default gen_random_uuid(),
        author text not null check (char_length(author) between 1 and 60),
        author_key text not null,
        title text not null default '' check (char_length(title) <= 120),
        path text not null unique,
        mime text not null,
        size bigint not null,
        status text not null default 'pending' check (status in ('pending','ready')),
        created_at timestamptz not null default now()
      );
      create index if not exists depof_videos_feed_idx on public.depof_videos (status, created_at desc);
      create table if not exists public.depof_video_reactions (
        video_id uuid not null references public.depof_videos(id) on delete cascade,
        user_key text not null,
        kind text not null check (kind in ('like','heart')),
        created_at timestamptz not null default now(),
        primary key (video_id, user_key, kind)
      );
      create table if not exists public.depof_video_comments (
        id uuid primary key default gen_random_uuid(),
        video_id uuid not null references public.depof_videos(id) on delete cascade,
        author text not null check (char_length(author) between 1 and 60),
        author_key text not null,
        body text not null check (char_length(body) between 1 and 500),
        created_at timestamptz not null default now()
      );
      create index if not exists depof_video_comments_idx on public.depof_video_comments (video_id, created_at);
      alter table public.depof_videos enable row level security;
      alter table public.depof_video_reactions enable row level security;
      alter table public.depof_video_comments enable row level security;
      revoke all on public.depof_videos, public.depof_video_reactions, public.depof_video_comments from anon, authenticated;
    `);
    const { data: b } = await admin.storage.getBucket(BUCKET);
    if (!b) {
      const { error } = await admin.storage.createBucket(BUCKET, { public: true, fileSizeLimit: MAX_BYTES, allowedMimeTypes: Object.keys(MIME) });
      if (error && !/exist/i.test(error.message)) throw error;
    }
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

const cleanName = (v: unknown) => {
  const n = typeof v === "string" ? v.normalize("NFC").trim().replace(/\s+/g, " ") : "";
  if (!n || n.length > 60) throw new Bad("Entra con tu nombre de Depof.");
  return n;
};
const keyOf = (n: string) => n.toLocaleLowerCase();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: unknown) => { if (typeof v !== "string" || !UUID.test(v)) throw new Bad("Vídeo no válido."); return v; };
const publicUrl = (path: string) => `${SUPA_URL}/storage/v1/object/public/${BUCKET}/${path}`;

async function list(user: string | null, before: string | null) {
  const k = user ? keyOf(user) : "";
  const rows = await sql`
    select v.id, v.author, v.title, v.path, v.mime, v.size, v.created_at,
      (select count(*)::int from depof_video_reactions r where r.video_id = v.id and r.kind = 'like') as likes,
      (select count(*)::int from depof_video_reactions r where r.video_id = v.id and r.kind = 'heart') as hearts,
      (select count(*)::int from depof_video_comments c where c.video_id = v.id) as comments,
      exists(select 1 from depof_video_reactions r where r.video_id = v.id and r.user_key = ${k} and r.kind = 'like') as liked,
      exists(select 1 from depof_video_reactions r where r.video_id = v.id and r.user_key = ${k} and r.kind = 'heart') as hearted,
      (v.author_key = ${k}) as mine
    from depof_videos v
    where v.status = 'ready' and (${before}::timestamptz is null or v.created_at < ${before}::timestamptz)
    order by v.created_at desc limit 24`;
  return rows.map((r) => ({ ...r, url: publicUrl(r.path as string) }));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    await setup();
    if (req.method === "GET") {
      const u = new URL(req.url);
      const action = u.searchParams.get("action") ?? "list";
      if (action === "list") {
        const user = u.searchParams.get("user");
        return json({ videos: await list(user ? cleanName(user) : null, u.searchParams.get("before")) });
      }
      if (action === "comments") {
        const id = uuid(u.searchParams.get("id"));
        const comments = await sql`select id, author, body, created_at from depof_video_comments where video_id = ${id} order by created_at asc limit 300`;
        return json({ comments });
      }
      if (action === "config") return json({ ready: true, maxBytes: MAX_BYTES, types: Object.keys(MIME) });
      throw new Bad("Acción no válida.");
    }
    if (req.method !== "POST") throw new Bad("Método no permitido.", 405);
    const body = await req.json().catch(() => ({}));
    const user = cleanName(body.user);
    const k = keyOf(user);
    switch (body.action) {
      case "upload_url": {
        const mime = String(body.mime ?? "");
        const ext = MIME[mime];
        if (!ext) throw new Bad("Sube un vídeo MP4, WebM o MOV, o una imagen JPG, PNG, WebP o GIF.");
        const size = Number(body.size);
        if (!Number.isFinite(size) || size <= 0) throw new Bad("El archivo está vacío.");
        if (size > MAX_BYTES) throw new Bad("El vídeo pesa más de 50 MB.");
        const title = String(body.title ?? "").trim().slice(0, 120);
        const [{ n }] = await sql`select count(*)::int as n from depof_videos where author_key = ${k} and created_at > now() - interval '1 day'`;
        if (n >= LIMITS.uploadsPerDay) throw new Bad(`Máximo ${LIMITS.uploadsPerDay} vídeos al día.`, 429);
        await sql`delete from depof_videos where status = 'pending' and created_at < now() - interval '1 hour'`;
        const path = `${crypto.randomUUID()}.${ext}`;
        const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
        if (error || !data) throw new Error(error?.message ?? "No se pudo preparar la subida.");
        const [row] = await sql`insert into depof_videos (author, author_key, title, path, mime, size) values (${user}, ${k}, ${title}, ${path}, ${mime}, ${size}) returning id`;
        return json({ id: row.id, uploadUrl: data.signedUrl });
      }
      case "confirm": {
        const id = uuid(body.id);
        const [v] = await sql`select path, author_key from depof_videos where id = ${id}`;
        if (!v || v.author_key !== k) throw new Bad("Vídeo no encontrado.", 404);
        const { data } = await admin.storage.from(BUCKET).list("", { search: v.path as string, limit: 1 });
        if (!data?.some((f) => f.name === v.path)) throw new Bad("El vídeo todavía no terminó de subir.");
        await sql`update depof_videos set status = 'ready' where id = ${id}`;
        return json({ ok: true });
      }
      case "react": {
        const id = uuid(body.id);
        const kind = body.kind === "heart" ? "heart" : body.kind === "like" ? "like" : null;
        if (!kind) throw new Bad("Reacción no válida.");
        const [v] = await sql`select 1 from depof_videos where id = ${id} and status = 'ready'`;
        if (!v) throw new Bad("Vídeo no encontrado.", 404);
        const del = await sql`delete from depof_video_reactions where video_id = ${id} and user_key = ${k} and kind = ${kind} returning 1`;
        if (!del.length) await sql`insert into depof_video_reactions (video_id, user_key, kind) values (${id}, ${k}, ${kind}) on conflict do nothing`;
        const [{ count }] = await sql`select count(*)::int as count from depof_video_reactions where video_id = ${id} and kind = ${kind}`;
        return json({ active: !del.length, count });
      }
      case "comment": {
        const id = uuid(body.id);
        const text = String(body.body ?? "").trim();
        if (!text) throw new Bad("Escribe un comentario.");
        if (text.length > 500) throw new Bad("Máximo 500 caracteres.");
        const [v] = await sql`select 1 from depof_videos where id = ${id} and status = 'ready'`;
        if (!v) throw new Bad("Vídeo no encontrado.", 404);
        const [{ n }] = await sql`select count(*)::int as n from depof_video_comments where author_key = ${k} and created_at > now() - interval '1 minute'`;
        if (n >= LIMITS.commentsPerMinute) throw new Bad("Vas muy rápido, espera un momento.", 429);
        const [c] = await sql`insert into depof_video_comments (video_id, author, author_key, body) values (${id}, ${user}, ${k}, ${text}) returning id, author, body, created_at`;
        return json({ comment: c });
      }
      case "delete": {
        const id = uuid(body.id);
        const [v] = await sql`select path, author_key from depof_videos where id = ${id}`;
        if (!v || v.author_key !== k) throw new Bad("Solo quien subió el vídeo puede borrarlo.", 403);
        await admin.storage.from(BUCKET).remove([v.path as string]);
        await sql`delete from depof_videos where id = ${id}`;
        return json({ ok: true });
      }
      default: throw new Bad("Acción no válida.");
    }
  } catch (e) {
    if (e instanceof Bad) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Error del servidor de vídeos." }, 500);
  }
});
