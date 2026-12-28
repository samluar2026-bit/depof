// Herramientas de Def. Se ejecutan aquí, en la web de Depof, con los permisos del usuario.
// Nunca leen claves ni secretos (space_secrets, API keys, variables de entorno).
import { supabase } from "@/integrations/supabase/client";
import { createStarterSpace } from "@/lib/starterSpace";
import { addSpaceSeo, SEO_DESCRIPTION_MAX, SEO_TITLE_MAX } from "@/lib/depofSeo";
import { logActivity } from "@/lib/depofMeta";

export type AuthRequest = { spaceId: string; spaceName: string; kind: "acceso_espacio" | "eliminar" | "eliminar_espacio" | "crear_espacio" | "publicar" | "renombrar"; title: string; message: string; icon: string; ownerName?: string; requireText?: string };
export type ToolCtx = {
  userName: string;
  startedAt: number;
  grants: Set<string>;
  authorize: (req: AuthRequest) => Promise<boolean>;
};
export type ToolOutcome = { ok: boolean; result: unknown; summary: string; denied?: boolean };

export type Args = {
  [key: string]: unknown;
  titulo_paso?: unknown; icono?: unknown; filtro?: unknown; buscar?: unknown; nombre?: unknown; espacio_id?: unknown; tipo?: unknown;
  titulo?: unknown; mensaje?: unknown; accion?: unknown; ruta?: unknown; nueva_ruta?: unknown; desde_linea?: unknown; hasta_linea?: unknown; texto?: unknown; modo?: unknown; consulta?: unknown;
  reemplazar?: unknown; contenido?: unknown; dominio?: unknown; descripcion?: unknown;
};
type FileRow = { id: string; path: string; is_folder: boolean; content: string; updated_at: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: unknown, max = 200) => (typeof v === "string" ? v : "").slice(0, max);
const MAX_READ = 9000;

function cleanPath(raw: unknown): string {
  const path = str(raw, 300).trim().replace(/^\.?\/+|\/+$/g, "");
  const parts = path.split("/");
  if (!path || path.length > 180 || path.includes("\\") || parts.some((p) => !p || p === "." || p === "..")) {
    throw new Error(`Ruta no válida: ${String(raw)}`);
  }
  return path;
}

async function getSpace(spaceId: unknown) {
  const id = str(spaceId, 60);
  if (!UUID.test(id)) throw new Error("espacio_id no válido. Usa listar_espacios para obtenerlo.");
  const { data, error } = await supabase.from("spaces").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("No se pudo leer el espacio.");
  if (!data) throw new Error("Ese espacio no existe.");
  return data;
}

async function canEdit(spaceId: string, ownerName: string, user: string) {
  if (ownerName === user) return true;
  const { data } = await supabase.from("members").select("status").eq("space_id", spaceId).eq("user_name", user).maybeSingle();
  return data?.status === "approved";
}

async function needAccess(ctx: ToolCtx, spaceId: unknown) {
  const space = await getSpace(spaceId);
  if (!ctx.grants.has(`acceso_espacio:${space.id}`)) {
    throw new Error(`Falta autorización. Primero llama a solicitar_autorizacion con tipo acceso_espacio y espacio_id ${space.id}.`);
  }
  return space;
}

async function needEdit(ctx: ToolCtx, spaceId: unknown) {
  const space = await needAccess(ctx, spaceId);
  if (!(await canEdit(space.id, space.owner_name, ctx.userName))) {
    throw new Error(`Solo lectura: ${ctx.userName} no es dueño ni colaborador aprobado de «${space.name}».`);
  }
  return space;
}

async function listFiles(spaceId: string): Promise<FileRow[]> {
  const { data, error } = await supabase.from("files").select("id, path, is_folder, content, updated_at").eq("space_id", spaceId).order("path");
  if (error) throw new Error("No se pudieron leer los archivos.");
  return (data ?? []) as FileRow[];
}

async function ensureFolders(spaceId: string, path: string, files: FileRow[]) {
  const parts = path.split("/").slice(0, -1);
  for (let i = 1; i <= parts.length; i++) {
    const folder = parts.slice(0, i).join("/");
    if (files.some((f) => f.path === folder)) continue;
    const { error } = await supabase.from("files").insert({ space_id: spaceId, path: folder, is_folder: true, version_initialized: false });
    if (error) throw new Error(`No se pudo crear la carpeta ${folder}`);
    files.push({ id: "", path: folder, is_folder: true, content: "", updated_at: "" });
  }
}

async function saveContent(spaceId: string, file: FileRow, content: string) {
  const { error } = await supabase.rpc("save_file_version", { p_file_id: file.id, p_space_id: spaceId, p_content: content });
  if (error) throw new Error(`No se pudo guardar ${file.path}: ${error.message}`);
}


const DEPOF_REPO = "samluar2026-bit/depof";
const DEPOF_BRANCH = "main";
const GITHUB_HEADERS = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };

async function depofTree() {
  let response: Response;
  try {
    response = await fetch(`https://api.github.com/repos/${DEPOF_REPO}/git/trees/${DEPOF_BRANCH}?recursive=1`, { headers: GITHUB_HEADERS });
  } catch {
    throw new Error("No se pudo conectar con GitHub para consultar el árbol de Depof. Comprueba la conexión e inténtalo de nuevo.");
  }
  if (!response.ok) throw new Error(`GitHub no respondió al consultar el árbol del repositorio (HTTP ${response.status}).`);
  const data = await response.json();
  if (data.truncated) throw new Error("GitHub devolvió un árbol incompleto; no puedo asegurar que la búsqueda cubra todo el repositorio.");
  return (data.tree ?? []).filter((item: { type: string; path: string }) => item.type === "blob");
}

async function depofRaw(path: string) {
  const safePath = path.split("/").map(encodeURIComponent).join("/");
  const urls = [
    `https://raw.githubusercontent.com/${DEPOF_REPO}/${DEPOF_BRANCH}/${safePath}`,
    `https://cdn.jsdelivr.net/gh/${DEPOF_REPO}@${DEPOF_BRANCH}/${safePath}`,
  ];
  let lastStatus = 0;
  for (const url of urls) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.text();
      lastStatus = response.status;
    } catch {
      // Si el host principal falla por red o CORS, prueba el CDN público de respaldo.
    }
  }
  if (lastStatus) throw new Error(`No pude leer ${path} desde GitHub ni desde el CDN de respaldo (HTTP ${lastStatus}).`);
  throw new Error(`No pude descargar ${path}: fallaron GitHub y el CDN de respaldo. Comprueba la conexión e inténtalo de nuevo.`);
}

async function consultarCodigoDepof(modo: string, consulta: string) {
  if (modo === "novedades") {
    const response = await fetch(`https://api.github.com/repos/${DEPOF_REPO}/commits?sha=${DEPOF_BRANCH}&per_page=15`, { headers: GITHUB_HEADERS });
    if (!response.ok) throw new Error(`No pude consultar los commits recientes (HTTP ${response.status}).`);
    const commits = await response.json();
    const detailed = await Promise.all(commits.slice(0, 10).map(async (c: any) => {
      try {
        const detailResponse = await fetch(`https://api.github.com/repos/${DEPOF_REPO}/commits/${c.sha}`, { headers: GITHUB_HEADERS });
        const detail = detailResponse.ok ? await detailResponse.json() : null;
        return {
          fecha: c.commit?.committer?.date ?? c.commit?.author?.date ?? null,
          mensaje: String(c.commit?.message ?? "").split("\n")[0],
          sha: c.sha,
          url: c.html_url,
          archivos_modificados: (detail?.files ?? []).map((f: any) => ({ ruta: f.filename, cambio: f.status })),
        };
      } catch {
        return { fecha: c.commit?.committer?.date ?? null, mensaje: String(c.commit?.message ?? "").split("\n")[0], sha: c.sha, url: c.html_url, archivos_modificados: [] };
      }
    }));
    return { rama: DEPOF_BRANCH, repositorio: DEPOF_REPO, commits: detailed, nota: "Se muestran los 10 commits más recientes con sus archivos modificados cuando GitHub los devuelve." };
  }

  const tree = await depofTree();
  if (modo === "interfaz") {
    const paths = tree.map((x: any) => x.path).filter((p: string) =>
      /^(src\/(routes|components|layouts|pages|styles)\/|src\/.*\.(tsx|jsx|css|scss)$|public\/depof-ui\/)/i.test(p)
    );
    return { repositorio: DEPOF_REPO, rama: DEPOF_BRANCH, total_archivos_interfaz: paths.length, rutas: paths.slice(0, 160), nota: paths.length > 160 ? "Lista limitada a 160 rutas; solicita una carpeta concreta para ampliar." : "Rutas obtenidas del árbol actual de GitHub." };
  }

  if (modo === "leer") {
    const path = consulta.trim().replace(/^\/+/, "");
    if (!path || path.includes("..") || !tree.some((x: any) => x.path === path)) throw new Error("La ruta no existe en el árbol actual de Depof. Primero usa modo interfaz o buscar para encontrar la ruta exacta.");
    const content = await depofRaw(path);
    return { ruta: path, contenido: content.slice(0, 18000), recortado: content.length > 18000, sha_rama: DEPOF_BRANCH };
  }

  const needle = consulta.trim().toLowerCase();
  if (!needle) throw new Error("Indica el término exacto que debo buscar.");
  const eligible = tree.map((x: any) => x.path).filter((p: string) =>
    /\.(tsx|ts|jsx|js|html|css|scss|md|sql|json)$/i.test(p) &&
    !/(bun\.lock|package-lock|yarn\.lock|\.env|migrations\/meta\/)/i.test(p)
  ).slice(0, 190);
  const matches: { ruta: string; fragmentos: string[] }[] = [];
  let cursor = 0;
  const workers = Array.from({ length: 6 }, async () => {
    while (cursor < eligible.length && matches.length < 12) {
      const path = eligible[cursor++];
      try {
        const content = await depofRaw(path);
        const lines = content.split("\n");
        const hits: string[] = [];
        lines.forEach((line, index) => {
          if (line.toLowerCase().includes(needle) && hits.length < 2) {
            hits.push(`${index + 1}: ${line.trim().slice(0, 160)}`);
          }
        });
        if (hits.length) matches.push({ ruta: path, fragmentos: hits });
      } catch { /* Un archivo inaccesible no invalida los demás resultados. */ }
    }
  });
  await Promise.all(workers);
  return { termino: consulta, repositorio: DEPOF_REPO, rama: DEPOF_BRANCH, archivos_revisados: Math.min(cursor, eligible.length), coincidencias: matches.slice(0, 12), total_archivos_con_coincidencias: matches.length, nota: "Resultados limitados para reducir el contexto enviado al modelo. Abre las rutas coincidentes con modo leer para confirmar el contexto." };
}

const numbered = (text: string, from: number) => text.split("\n").map((l, i) => `${from + i}| ${l}`).join("\n");

export async function runTool(name: string, args: Args, ctx: ToolCtx): Promise<ToolOutcome> {
  try {
    switch (name) {
      case "consultar_codigo_depof": {
        const modo = str(args.modo, 20);
        if (!["interfaz", "buscar", "leer", "novedades"].includes(modo)) throw new Error("Modo no válido para consultar Depof.");
        const consulta = str(args.consulta, 180).trim();
        const result = await consultarCodigoDepof(modo, consulta);
        const summary = modo === "novedades" ? "Consulté los commits recientes de Depof en GitHub" : modo === "interfaz" ? "Inspeccioné el árbol de rutas y componentes de Depof" : modo === "leer" ? `Leí el archivo de Depof: ${consulta}` : `Busqué «${consulta}» en el código de Depof`;
        return { ok: true, result, summary };
      }
      case "listar_espacios": {
        let q = supabase.from("spaces").select("id, name, owner_name, domain, created_at").order("created_at", { ascending: false }).limit(60);
        if (args.filtro === "mios") q = q.eq("owner_name", ctx.userName);
        const search = str(args.buscar, 80).trim();
        if (search) q = q.ilike("name", `%${search.replace(/[%_]/g, "")}%`);
        const { data, error } = await q;
        if (error) throw new Error("No se pudieron listar los espacios.");
        const { data: mine } = await supabase.from("members").select("space_id").eq("user_name", ctx.userName).eq("status", "approved");
        const collab = new Set((mine ?? []).map((m) => m.space_id));
        const list = (data ?? []).map((s) => ({ id: s.id, nombre: s.name, dueño: s.owner_name, publicado: s.domain ? `/p/${s.domain}` : null, puedes_editar: s.owner_name === ctx.userName || collab.has(s.id) }));
        return { ok: true, result: { espacios: list }, summary: list.length ? `Encontré ${list.length} espacio${list.length === 1 ? "" : "s"}${list.length <= 4 ? ": " + list.map((s) => s.nombre).join(", ") : ""}` : "No encontré espacios" };
      }
      case "crear_espacio": {
        const nombre = str(args.nombre, 80).trim();
        if (!nombre) throw new Error("Falta el nombre del espacio.");
        const granted = await ctx.authorize({ spaceId: "", spaceName: nombre, kind: "crear_espacio", title: "Crear un espacio nuevo", message: "Def quiere crear el espacio «" + nombre + "» con sus archivos iniciales.", icon: "crear" });
        if (!granted) return { ok: true, denied: true, result: { autorizado: false, nota: "El usuario rechazó la creación. No crees el espacio." }, summary: "El usuario rechazó crear el espacio" };
        const space = await createStarterSpace(nombre, ctx.userName);
        ctx.grants.add(`acceso_espacio:${space.id}`);
        return { ok: true, result: { creado: true, espacio_id: space.id, nombre: space.name, archivos: ["index.html", "readme.md", "save/"] }, summary: `Espacio «${space.name}» creado` };
      }
      case "solicitar_autorizacion": {
        const space = await getSpace(args.espacio_id);
        const kind = (["acceso_espacio", "eliminar", "eliminar_espacio", "publicar", "renombrar"].includes(String(args.tipo)) ? args.tipo : "acceso_espacio") as AuthRequest["kind"];
        const key = `${kind}:${space.id}`;
        // Renombrar se autoriza cada vez (no se reutiliza un permiso anterior).
        if (kind !== "renombrar" && ctx.grants.has(key)) return { ok: true, result: { autorizado: true, nota: "Ya tenías esta autorización." }, summary: "Ya estaba autorizado" };
        // Espacio público de otra persona: autorización escrita (hay que escribir AUTORIZO).
        if (kind === "eliminar_espacio" && space.owner_name !== ctx.userName) throw new Error("Solo el dueño puede eliminar este espacio.");
        const foreign = kind === "renombrar" && !(await canEdit(space.id, space.owner_name, ctx.userName));
        const requireText = kind === "eliminar_espacio" ? "ELIMINAR" : foreign ? "AUTORIZO" : undefined;
        const granted = await ctx.authorize({ spaceId: space.id, spaceName: space.name, kind, title: str(args.titulo, 80) || "Def necesita tu permiso", message: str(args.mensaje, 400), icon: str(args.icono, 20) || (kind === "renombrar" ? "renombrar" : "escudo"), ownerName: space.owner_name, ...(requireText ? { requireText } : {}) });
        if (granted) {
          ctx.grants.add(key);
          if (kind !== "acceso_espacio" && kind !== "renombrar") ctx.grants.add(`acceso_espacio:${space.id}`);
          return { ok: true, result: { autorizado: true }, summary: "Autorizado por el usuario" };
        }
        return { ok: true, denied: true, result: { autorizado: false, nota: "El usuario rechazó. No lo hagas y responde amablemente." }, summary: "El usuario rechazó la autorización" };
      }
      case "listar_archivos": {
        const space = await needAccess(ctx, args.espacio_id);
        const files = await listFiles(space.id);
        const list = files.map((f) => (f.is_folder ? `${f.path}/` : `${f.path} (${(f.content ?? "").length} car.)`));
        return { ok: true, result: { espacio: space.name, total: files.length, archivos: list.slice(0, 300) }, summary: `${files.filter((f) => !f.is_folder).length} archivos y ${files.filter((f) => f.is_folder).length} carpetas` };
      }
      case "leer_archivo": {
        const space = await needAccess(ctx, args.espacio_id);
        const path = cleanPath(args.ruta);
        const file = (await listFiles(space.id)).find((f) => f.path === path && !f.is_folder);
        if (!file) throw new Error(`No existe el archivo ${path}`);
        const lines = (file.content ?? "").split("\n");
        const from = Math.max(1, Number(args.desde_linea) || 1);
        const to = Math.min(lines.length, Number(args.hasta_linea) || lines.length);
        let text = lines.slice(from - 1, to).join("\n");
        let cut = false;
        if (text.length > MAX_READ) { text = text.slice(0, MAX_READ); cut = true; }
        const shown = text.split("\n").length;
        return {
          ok: true,
          result: { ruta: path, lineas_totales: lines.length, desde: from, hasta: from + shown - 1, contenido: numbered(text, from), ...(cut ? { recortado: true, nota: `Archivo grande. Sigue con desde_linea=${from + shown}` } : {}) },
          summary: `Leí ${path} (líneas ${from}-${from + shown - 1} de ${lines.length})`,
        };
      }
      case "buscar_en_archivos": {
        const space = await needAccess(ctx, args.espacio_id);
        const needle = str(args.texto, 200);
        if (!needle) throw new Error("Falta el texto a buscar.");
        const low = needle.toLowerCase();
        const hits: string[] = [];
        for (const f of await listFiles(space.id)) {
          if (f.is_folder) continue;
          (f.content ?? "").split("\n").forEach((line, i) => { if (hits.length < 60 && line.toLowerCase().includes(low)) hits.push(`${f.path}:${i + 1}: ${line.trim().slice(0, 160)}`); });
        }
        return { ok: true, result: { coincidencias: hits }, summary: hits.length ? `${hits.length} coincidencia${hits.length === 1 ? "" : "s"} de «${needle}»` : `Sin coincidencias de «${needle}»` };
      }
      case "reemplazar_en_archivo": {
        const space = await needEdit(ctx, args.espacio_id);
        const path = cleanPath(args.ruta);
        const file = (await listFiles(space.id)).find((f) => f.path === path && !f.is_folder);
        if (!file) throw new Error(`No existe el archivo ${path}`);
        const find = typeof args.buscar === "string" ? args.buscar : "";
        const repl = typeof args.reemplazar === "string" ? args.reemplazar : "";
        if (!find) throw new Error("buscar está vacío.");
        const count = (file.content ?? "").split(find).length - 1;
        if (count === 0) throw new Error("No encontré ese texto exacto en el archivo. Léelo de nuevo y copia el fragmento exacto.");
        if (count > 1) throw new Error(`Ese texto aparece ${count} veces. Usa un fragmento más largo y único.`);
        await saveContent(space.id, file, file.content.replace(find, () => repl));
        void logActivity(space.id, ctx.userName, "editó con Def", path);
        return { ok: true, result: { guardado: true, ruta: path }, summary: `Edité ${path}` };
      }
      case "escribir_archivo": {
        const space = await needEdit(ctx, args.espacio_id);
        const path = cleanPath(args.ruta);
        const content = typeof args.contenido === "string" ? args.contenido : "";
        if (content.length > 400_000) throw new Error("El contenido es demasiado grande.");
        const files = await listFiles(space.id);
        const existing = files.find((f) => f.path === path);
        if (existing?.is_folder) throw new Error(`${path} es una carpeta.`);
        if (existing) {
          await saveContent(space.id, existing, content);
          void logActivity(space.id, ctx.userName, "editó con Def", path);
          return { ok: true, result: { guardado: true, ruta: path, accion: "actualizado" }, summary: `Actualicé ${path}` };
        }
        await ensureFolders(space.id, path, files);
        const { error } = await supabase.from("files").insert({ space_id: space.id, path, is_folder: false, content, version_initialized: true });
        if (error) throw new Error(`No se pudo crear ${path}`);
        void logActivity(space.id, ctx.userName, "creó con Def", path);
        return { ok: true, result: { guardado: true, ruta: path, accion: "creado" }, summary: `Creé ${path}` };
      }
      case "crear_carpeta": {
        const space = await needEdit(ctx, args.espacio_id);
        const path = cleanPath(args.ruta);
        const files = await listFiles(space.id);
        if (files.some((f) => f.path === path)) return { ok: true, result: { nota: "Ya existía" }, summary: `${path}/ ya existía` };
        await ensureFolders(space.id, `${path}/x`, files);
        return { ok: true, result: { creada: path }, summary: `Creé la carpeta ${path}/` };
      }
      case "renombrar_archivo": {
        const space = await needEdit(ctx, args.espacio_id);
        const from = cleanPath(args.ruta);
        const to = cleanPath(args.nueva_ruta);
        const files = await listFiles(space.id);
        const target = files.find((f) => f.path === from);
        if (!target) throw new Error(`No existe ${from}`);
        if (files.some((f) => f.path === to)) throw new Error(`Ya existe ${to}`);
        await ensureFolders(space.id, to, files);
        const moved = [target, ...(target.is_folder ? files.filter((f) => f.path.startsWith(`${from}/`)) : [])];
        for (const f of moved) {
          const next = to + f.path.slice(from.length);
          const { error } = await supabase.from("files").update({ path: next }).eq("id", f.id).eq("space_id", space.id);
          if (error) throw new Error(`No se pudo renombrar ${f.path}`);
        }
        void logActivity(space.id, ctx.userName, "renombró con Def", from, to);
        return { ok: true, result: { renombrado: true, de: from, a: to, elementos: moved.length }, summary: `Renombré ${from} → ${to}` };
      }
      case "eliminar_archivo": {
        const space = await needEdit(ctx, args.space_id);
        if (!ctx.grants.has(`eliminar:${space.id}`)) throw new Error(`Falta autorización. Llama a solicitar_autorizacion con tipo eliminar y espacio_id ${space.id}.`);
        const path = cleanPath(args.ruta);
        const files = await listFiles(space.id);
        const target = files.find((f) => f.path === path);
        if (!target) throw new Error(`No existe ${path}`);
        const ids = [target, ...(target.is_folder ? files.filter((f) => f.path.startsWith(`${path}/`)) : [])].map((f) => f.id);
        if (!ids.length) throw new Error(`No encontré elementos para eliminar en ${path}.`);
        const { data: deleted, error } = await supabase
          .from("files")
          .delete()
          .in("id", ids)
          .eq("space_id", space.id)
          .select("id");
        if (error) throw new Error(`No se pudo eliminar ${path}: ${error.message}`);
        const deletedCount = deleted?.length ?? 0;
        if (deletedCount !== ids.length) {
          throw new Error(`La base de datos solo confirmó ${deletedCount} de ${ids.length} elementos eliminados. No marcaré la operación como completada.`);
        }
        void logActivity(space.id, ctx.userName, target.is_folder ? "borró la carpeta con Def" : "borró con Def", path);
        return { ok: true, result: { eliminado: path, elementos: deletedCount, confirmado: true }, summary: `Eliminé ${path} y confirmé ${deletedCount} elemento(s)` };
      }
      case "eliminar_espacio": {
        const space = await getSpace(args.espacio_id);
        if (space.owner_name !== ctx.userName) throw new Error("Solo el dueño puede eliminar este espacio.");
        if (!ctx.grants.has(`eliminar_espacio:${space.id}`)) throw new Error(`Falta autorización. Llama a solicitar_autorizacion con tipo eliminar_espacio y espacio_id ${space.id}.`);
        ctx.grants.delete(`eliminar_espacio:${space.id}`);
        const { data, error } = await supabase.from("spaces").delete().eq("id", space.id).eq("owner_name", ctx.userName).select("id").maybeSingle();
        if (error) throw new Error(`No se pudo eliminar el espacio: ${error.message}`);
        if (!data) throw new Error("La base de datos no confirmó que el espacio se haya eliminado.");
        return { ok: true, result: { eliminado: true, espacio_id: space.id, nombre: space.name, confirmado: true }, summary: `Eliminé el espacio «${space.name}» y confirmé el cambio` };
      }
      case "renombrar_espacio": {
        const space = await getSpace(args.espacio_id);
        if (!ctx.grants.has(`renombrar:${space.id}`)) throw new Error(`Falta autorización. Llama a solicitar_autorizacion con tipo renombrar y espacio_id ${space.id}.`);
        ctx.grants.delete(`renombrar:${space.id}`);
        const nombre = str(args.nombre, 200).replace(/\s+/g, " ").trim().slice(0, 80);
        if (!nombre) throw new Error("Falta el nuevo nombre del espacio.");
        const { data, error } = await supabase.from("spaces").update({ name: nombre }).eq("id", space.id).select("id, name").maybeSingle();
        if (error) throw new Error(`No se pudo renombrar el espacio: ${error.message}`);
        if (!data) throw new Error("La base de datos no confirmó el cambio de nombre.");
        void logActivity(space.id, ctx.userName, "renombró el espacio con Def", space.name, data.name);
        return { ok: true, result: { renombrado: true, antes: space.name, ahora: data.name, dueño: space.owner_name, confirmado: true }, summary: `Renombré «${space.name}» → «${data.name}»` };
      }
      case "publicar_espacio": {
        const space = await needEdit(ctx, args.espacio_id);
        if (!ctx.grants.has(`publicar:${space.id}`)) throw new Error(`Falta autorización. Llama a solicitar_autorizacion con tipo publicar y espacio_id ${space.id}.`);
        const domain = str(args.dominio, 80).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\.[a-z]+$/, "").replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
        if (!domain) throw new Error("Dominio no válido.");
        const { error } = await supabase.from("spaces").update({ domain }).eq("id", space.id);
        if (error) throw new Error(error.code === "23505" ? "Ese dominio ya lo usa otro espacio. Prueba otro." : "No se pudo publicar.");
        const url = `${window.location.origin}/p/${domain}`;
        return { ok: true, result: { publicado: true, url }, summary: `Publicado en /p/${domain}` };
      }
      case "indexea_una_web": {
        const space = await needAccess(ctx, args.espacio_id);
        const action = args.accion === "estado" ? "status" : "request";
        const response = await fetch("/api/public/indexea", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, space_id: space.id, user_name: ctx.userName }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(typeof data?.error === "string" ? data.error : "No se pudo ejecutar Indexea.");
        const result = data as { published?: boolean; url?: string | null; request?: { status?: string; url?: string }; already?: boolean };
        const summary = !result.published
          ? "El espacio todavía no está publicado."
          : action === "status"
            ? result.request ? `Consulté el estado de Indexea: ${result.request.status}.` : "La web está publicada y aún no tiene solicitud de indexación."
            : result.already ? "Ya existe una solicitud de indexación abierta para esta web." : "Registré la solicitud de indexación de la web.";
        return { ok: true, result: data, summary };
      }
      case "configurar_seo": {
        const space = await needEdit(ctx, args.espacio_id);
        const title = str(args.titulo, SEO_TITLE_MAX).trim();
        const description = str(args.descripcion, SEO_DESCRIPTION_MAX).trim();
        if (!title) throw new Error("Falta el título SEO.");
        await addSpaceSeo(space.id, ctx.userName, title, description, []);
        return { ok: true, result: { guardado: true, titulo: title, descripcion: description }, summary: `SEO guardado: «${title}»` };
      }
      case "leer_tiempo_trabajado": {
        const s = Math.round((Date.now() - ctx.startedAt) / 1000);
        return { ok: true, result: { segundos: s }, summary: `Llevo ${s} segundos trabajando` };
      }
      default:
        throw new Error(`Herramienta desconocida: ${name}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error desconocido";
    return { ok: false, result: { error: message }, summary: message };
  }
}
