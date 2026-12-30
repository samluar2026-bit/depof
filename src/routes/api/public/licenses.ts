// Depof Licenses: publicar licencias, pedir permiso para verlas y aceptar o rechazar permisos.
// El contenido se guarda cifrado (AES-GCM) y las decisiones van firmadas (HMAC) con una clave
// que solo existe en el servidor, así que nadie puede leer una licencia ni darse permiso
// editando la base de datos directamente.
import { createFileRoute } from "@tanstack/react-router";
import { DEPOF_DB_KEY, DEPOF_DB_REST } from "@/lib/depofDb";
import { roleOf, secondaryDb } from "@/lib/spaceRole.server";

const LICENSE_SPACE = "depof-licenses";
const MAX_CONTENT = 20_000;
const MAX_LOGO = 80_000;

type LicenseData = { kind: "license"; id: string; name: string; owner_name: string; logo: string | null; enc: string; length: number; created_at: string; sig: string };
type PermissionData = { kind: "permission"; id: string; license_id: string; license_name: string; owner_name: string; requester_name: string; status: "pending" | "accepted" | "rejected"; updated_at: string; sig: string };
type Body = { action?: unknown; user_name?: unknown; name?: unknown; content?: unknown; logo?: unknown; license_id?: unknown; request_id?: unknown; accept?: unknown; space_id?: unknown };
type Row<T> = { id: string; data: T; created_at: string };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

class HttpError extends Error { constructor(message: string, public status = 400) { super(message); } }

// ---------- Claves del servidor ----------
const enc = new TextEncoder();
let keysPromise: Promise<{ aes: CryptoKey; hmac: CryptoKey }> | undefined;
function keys() {
  if (!keysPromise) {
    keysPromise = (async () => {
      const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
      if (!secret) throw new HttpError("El servidor de licencias no está configurado.", 500);
      const base = await crypto.subtle.importKey("raw", enc.encode(secret), "HKDF", false, ["deriveKey"]);
      const derive = (info: string, algo: AesKeyGenParams | HmacKeyGenParams, usages: KeyUsage[]) =>
        crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("depof-licenses-v1"), info: enc.encode(info) }, base, algo, false, usages);
      const [aes, hmac] = await Promise.all([
        derive("aes", { name: "AES-GCM", length: 256 }, ["encrypt", "decrypt"]),
        derive("hmac", { name: "HMAC", hash: "SHA-256", length: 256 }, ["sign", "verify"]),
      ]);
      return { aes, hmac };
    })();
    keysPromise.catch(() => { keysPromise = undefined; });
  }
  return keysPromise;
}
const b64 = (bytes: ArrayBuffer | Uint8Array) => { const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); let s = ""; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function sign(parts: string[]) {
  const { hmac } = await keys();
  return b64(await crypto.subtle.sign("HMAC", hmac, enc.encode(parts.join("\u0000"))));
}
async function verify(parts: string[], sig: string) {
  try { const { hmac } = await keys(); return await crypto.subtle.verify("HMAC", hmac, unb64(sig), enc.encode(parts.join("\u0000"))); } catch { return false; }
}
async function encrypt(id: string, text: string) {
  const { aes } = await keys();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(id) }, aes, enc.encode(text));
  return b64(iv) + "." + b64(data);
}
async function decrypt(id: string, payload: string) {
  const { aes } = await keys();
  const [iv, data] = payload.split(".");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv ?? ""), additionalData: enc.encode(id) }, aes, unb64(data ?? ""));
  return new TextDecoder().decode(plain);
}
const licenseParts = (d: LicenseData) => ["license", d.id, d.owner_name, d.name, d.enc, d.logo ?? "", String(d.length), d.created_at];
const permissionParts = (d: PermissionData) => ["permission", d.id, d.license_id, d.owner_name, d.requester_name, d.status, d.updated_at];

// ---------- Base de datos de Depof ----------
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

let tablesPromise: Promise<{ licenses: string; permissions: string }> | undefined;
async function tableId(name: string) {
  const q = `depof_db_tables?select=id&space_id=eq.${LICENSE_SPACE}&name=eq.${name}`;
  const found = await db<{ id: string }[]>(q);
  if (found[0]) return found[0].id;
  try {
    const created = await db<{ id: string }[]>("depof_db_tables", { method: "POST", body: JSON.stringify({ space_id: LICENSE_SPACE, name, columns: [] }) });
    const row = created[0];
    if (!row) throw new HttpError("No se pudo preparar la tabla de licencias.", 502);
    return row.id;
  } catch (e) {
    const again = (e as { code?: string }).code === "23505" ? (await db<{ id: string }[]>(q))[0] : undefined;
    if (again) return again.id;
    throw e;
  }
}
function tables() {
  if (!tablesPromise) {
    tablesPromise = Promise.all([tableId("licencias"), tableId("permisos")]).then(([licenses, permissions]) => ({ licenses, permissions }));
    tablesPromise.catch(() => { tablesPromise = undefined; });
  }
  return tablesPromise;
}

async function validLicenses() {
  const { licenses } = await tables();
  const rows = await db<Row<LicenseData>[]>(`depof_db_rows?select=id,data,created_at&table_id=eq.${licenses}&order=created_at.desc&limit=1000`);
  const out: Row<LicenseData>[] = [];
  for (const row of rows) {
    const d = row.data;
    if (d?.kind === "license" && d.id === row.id && typeof d.sig === "string" && (await verify(licenseParts(d), d.sig))) out.push(row);
  }
  return out;
}
async function validPermissions() {
  const { permissions } = await tables();
  const rows = await db<Row<PermissionData>[]>(`depof_db_rows?select=id,data,created_at&table_id=eq.${permissions}&order=created_at.desc&limit=1000`);
  const out: Row<PermissionData>[] = [];
  for (const row of rows) {
    const d = row.data;
    if (d?.kind === "permission" && d.id === row.id && typeof d.sig === "string" && (await verify(permissionParts(d), d.sig))) out.push(row);
  }
  return out;
}

const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
function userName(body: Body) {
  const name = String(body.user_name ?? "").trim();
  if (!name || name.length > 80) throw new HttpError("Entra con tu nombre de Depof.");
  return name;
}

// ---------- Acciones ----------
async function handle(body: Body) {
  const action = String(body.action ?? "");

  if (action === "list") {
    const me = String(body.user_name ?? "").trim();
    const [licenses, permissions] = await Promise.all([validLicenses(), me ? validPermissions() : Promise.resolve([])]);
    return {
      licenses: licenses.map(({ data: d }) => {
        const mine = !!me && same(d.owner_name, me);
        const perm = mine ? undefined : permissions.find((p) => p.data.license_id === d.id && same(p.data.requester_name, me));
        return { id: d.id, name: d.name, owner_name: d.owner_name, logo: d.logo, length: d.length, created_at: d.created_at, access: mine ? "owner" : perm?.data.status ?? "none" };
      }),
    };
  }

  const me = userName(body);

  if (action === "publish") {
    const name = String(body.name ?? "").trim();
    const content = String(body.content ?? "");
    const logo = body.logo ? String(body.logo) : null;
    if (!name || name.length > 60) throw new HttpError("Pon un nombre de licencia de hasta 60 caracteres.");
    if (!content.trim() || content.length > MAX_CONTENT) throw new HttpError(`El contenido debe tener entre 1 y ${MAX_CONTENT} caracteres.`);
    if (logo && (!/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(logo) || logo.length > MAX_LOGO)) throw new HttpError("El logo debe ser una imagen PNG, JPG, WebP o GIF pequeña.");
    const { licenses } = await tables();
    const id = crypto.randomUUID();
    const data: LicenseData = { kind: "license", id, name, owner_name: me, logo, enc: await encrypt(id, content), length: content.length, created_at: new Date().toISOString(), sig: "" };
    data.sig = await sign(licenseParts(data));
    await db("depof_db_rows", { method: "POST", body: JSON.stringify({ id, table_id: licenses, data }) });
    return { ok: true, id };
  }

  if (action === "request") {
    const licenseId = String(body.license_id ?? "");
    const license = (await validLicenses()).find((row) => row.data.id === licenseId)?.data;
    if (!license) throw new HttpError("Esa licencia ya no existe.", 404);
    if (same(license.owner_name, me)) throw new HttpError("Esta licencia es tuya: ya puedes verla.");
    const { permissions } = await tables();
    const existing = (await validPermissions()).find((p) => p.data.license_id === licenseId && same(p.data.requester_name, me));
    if (existing && existing.data.status !== "rejected") return { ok: true, status: existing.data.status };
    const data: PermissionData = { kind: "permission", id: existing?.id ?? crypto.randomUUID(), license_id: license.id, license_name: license.name, owner_name: license.owner_name, requester_name: me, status: "pending", updated_at: new Date().toISOString(), sig: "" };
    data.sig = await sign(permissionParts(data));
    if (existing) await db(`depof_db_rows?id=eq.${existing.id}`, { method: "PATCH", body: JSON.stringify({ data }) });
    else await db("depof_db_rows", { method: "POST", body: JSON.stringify({ id: data.id, table_id: permissions, data }) });
    return { ok: true, status: "pending" };
  }

  if (action === "incoming") {
    const [licenses, permissions] = await Promise.all([validLicenses(), validPermissions()]);
    const mine = new Set(licenses.filter((l) => same(l.data.owner_name, me)).map((l) => l.data.id));
    return {
      requests: permissions
        .filter((p) => p.data.status === "pending" && mine.has(p.data.license_id))
        .map(({ data: d }) => ({ id: d.id, license_id: d.license_id, license_name: d.license_name, requester_name: d.requester_name, updated_at: d.updated_at })),
    };
  }

  if (action === "decide") {
    const requestId = String(body.request_id ?? "");
    const accept = body.accept === true;
    const [licenses, permissions] = await Promise.all([validLicenses(), validPermissions()]);
    const perm = permissions.find((p) => p.id === requestId);
    if (!perm) throw new HttpError("Ese permiso ya no existe.", 404);
    const license = licenses.find((l) => l.data.id === perm.data.license_id)?.data;
    if (!license || !same(license.owner_name, me)) throw new HttpError("Solo el dueño de la licencia puede decidir.", 403);
    const data: PermissionData = { ...perm.data, status: accept ? "accepted" : "rejected", updated_at: new Date().toISOString(), sig: "" };
    data.sig = await sign(permissionParts(data));
    await db(`depof_db_rows?id=eq.${perm.id}`, { method: "PATCH", body: JSON.stringify({ data }) });
    return { ok: true, status: data.status };
  }

  if (action === "apply") {
    const licenseId = String(body.license_id ?? "");
    const spaceId = String(body.space_id ?? "");
    if (!spaceId) throw new HttpError("Falta el espacio de destino.");
    const license = (await validLicenses()).find((row) => row.data.id === licenseId)?.data;
    if (!license) throw new HttpError("Esa licencia ya no existe o no está verificada.", 404);
    if (!same(license.owner_name, me)) {
      const permission = (await validPermissions()).find((p) => p.data.license_id === licenseId && same(p.data.requester_name, me));
      if (permission?.data.status !== "accepted") throw new HttpError("Necesitas permiso aceptado para usar esta licencia.", 403);
    }
    const official = (await import("@/lib/officialDb.server")).getOfficialDb();
    const { data: targetSpace, error: spaceError } = await official.from("spaces").select("owner_name").eq("id", spaceId).maybeSingle();
    if (spaceError) throw new HttpError("No se pudo verificar el propietario del espacio: " + spaceError.message, 503);
    if (!targetSpace) throw new HttpError("El espacio de destino no existe.", 404);
    const isSpaceOwner = same(targetSpace.owner_name, me);
    const access = isSpaceOwner ? "owner" : await roleOf(spaceId, me);
    if (!access) throw new HttpError("Solo el dueño o un colaborador aprobado puede poner una licencia en este espacio.", 403);
    if (access === "editor") {
      const secondary = secondaryDb();
      const { data: role, error: roleError } = await secondary.from("space_member_roles").select("permissions").eq("space_id", spaceId).eq("member_key", me.normalize("NFC").trim().replace(/\\s+/g, " ").toLocaleLowerCase()).maybeSingle();
      if (roleError) throw new HttpError("No se pudieron verificar los permisos del colaborador.", 503);
      if ((role?.permissions as Record<string, unknown> | null)?.block_edit === true) throw new HttpError("Este colaborador tiene bloqueada la edición del espacio.", 403);
    }
    const content = await decrypt(license.id, license.enc);
    const { error } = await official.from("files").upsert([
      { space_id: spaceId, path: "Licencias", is_folder: true, content: "" },
      { space_id: spaceId, path: "Licencias/License.md", is_folder: false, content: "# " + license.name + "\n\n" + content },
    ], { onConflict: "space_id,path" });
    if (error) throw new HttpError("No se pudo guardar License.md: " + error.message, 502);
    return { ok: true, space_id: spaceId, license_name: license.name };
  }

  if (action === "reveal") {
    const licenseId = String(body.license_id ?? "");
    const license = (await validLicenses()).find((row) => row.data.id === licenseId)?.data;
    if (!license) throw new HttpError("Esa licencia ya no existe.", 404);
    if (!same(license.owner_name, me)) {
      const perm = (await validPermissions()).find((p) => p.data.license_id === licenseId && same(p.data.requester_name, me));
      if (perm?.data.status !== "accepted") throw new HttpError("Todavía no tienes permiso para ver esta licencia.", 403);
    }
    return { content: await decrypt(license.id, license.enc) };
  }

  throw new HttpError("Acción no válida.");
}

export const Route = createFileRoute("/api/public/licenses")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: Body;
        try { body = await request.json(); } catch { return json({ error: "Petición no válida" }, 400); }
        try {
          return json(await handle(body ?? {}));
        } catch (e) {
          if (e instanceof HttpError) return json({ error: e.message }, e.status);
          console.error(e);
          return json({ error: "No se pudo completar la acción de licencias." }, 500);
        }
      },
    },
  },
});
