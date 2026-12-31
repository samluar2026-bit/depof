import { supabase } from "@/integrations/supabase/client";

// Primer archivo de cada espacio nuevo: guía de webs. También se crea la carpeta «save».
export const STARTER_README = "# Guías de webs\n\nBienvenido a tu espacio de depof. Aquí tienes una guía rápida para crear tu web.\n\n## Archivos principales\n- `index.html`: la página de inicio de tu web. Edítalo para cambiar lo que se ve.\n- `style.css`: los estilos (colores, tamaños, fuentes). Enlázalo con `<link rel=\"stylesheet\" href=\"style.css\">`.\n- `script.js`: la lógica de la web. Enlázalo con `<script src=\"script.js\"></script>`.\n- `save/`: carpeta para guardar archivos de tus webs (copias, imágenes, versiones, recursos).\n\n## Formatos que puedes usar\n- HTML, CSS y JavaScript (con paquetes npm en `<script type=\"module\">`, por ejemplo `import * as THREE from \"three\"`)\n- TypeScript (`.ts`) y proyectos estilo Vite (`index.html` + `src/main.ts`)\n- React 19 (`.jsx` / `.tsx`), Vue 3.5 (`.vue`), Svelte 5 (`.svelte`), Preact y Lit\n- SCSS / Sass (`.scss`, `.sass`) y Less (`.less`)\n- Tailwind CSS 3 y 4 (`@import \"tailwindcss\"`), Bootstrap 5.3, Bulma, Pico, Alpine.js y htmx 2\n- Python (`.py`, con numpy, pandas…) y Ruby 3.4 (`.rb`) en el navegador\n- PHP 8 (`.php`, `index.php` como página), Lua 5.4 (`.lua`), SQL con SQLite (`.sql`) y CoffeeScript (`.coffee`)\n- Markdown (`.md`) con diagramas Mermaid, y visor de JSON, CSV y texto\n- Next.js (con `package.json` y la carpeta `pages/` o `app/`)\n\n## Webs grandes\n- Divide tu web en varias páginas (`about.html`, `tienda/index.html`): cada una tiene su propia URL en la vista previa.\n- Pon las piezas repetidas en `components/` y las secciones en `pages/` (Depof App Kit las carga solas).\n- Separa estilos y lógica en varios archivos dentro de carpetas (`css/`, `js/`, `src/`).\n- Para proyectos con servidor, inicios de sesión y API usa Next.js y **Publicar con servidor**.\n\n## IA con GenerateDepofai (sin API key)\n\nTus webs pueden responder con IA usando `GenerateDepofai`. Funciona en tu espacio, en los de colaboradores aprobados, en los públicos y en la web publicada; Depof gestiona los modelos y ya tiene CORS abierto.\n\n```html\n<p id=\"saludo\">…</p>\n<script>\n  GenerateDepofai.text(\"Escribe un saludo corto para mi web\").then((t) => saludo.textContent = t);\n</script>\n```\n\nComandos:\n- `GenerateDepofai.text(prompt)`: una respuesta de texto.\n- `GenerateDepofai.chat(mensaje)`: conversación que recuerda los mensajes anteriores.\n- `GenerateDepofai.json(prompt)`: devuelve un objeto JSON.\n- `GenerateDepofai.image(prompt)`: devuelve la URL de una imagen.\n- `GenerateDepofai.configure({ ... })`, `.config()`, `.reset()` y `.models()`.\n- Sin código: `<p data-generatedepofai=\"Escribe un eslogan\"></p>`.\n\nPruébalo aquí mismo: en la vista previa de este readme sale el botón **Probar**.\n\n```generatedepofai\nreturn await GenerateDepofai.text(\"Dime hola en una frase\");\n```\n\n### Configuración inicial\nCrea `generatedepofai.json` en la raíz (o usa **Depof models › GenerateDepofai**). Esta es la configuración con la que empieza:\n\n```json\n{\n  \"modelo\": \"\",\n  \"sistema\": \"Eres el asistente de esta web. Responde claro, amable y breve.\",\n  \"tono\": \"natural\",\n  \"idioma\": \"español\",\n  \"temperatura\": 0.7,\n  \"maxTokens\": 800,\n  \"formato\": \"texto\",\n  \"memoria\": true,\n  \"maxHistorial\": 20,\n  \"respaldo\": true,\n  \"auto\": true,\n  \"imagen\": { \"modelo\": \"\", \"ancho\": 1024, \"alto\": 1024 }\n}\n```\n\n- `modelo`: vacío usa el modelo gratis de Depof; puedes poner cualquiera de **Depof models** o `proxy/tu-proxy`.\n- `formato`: `texto`, `markdown` o `json`. `respaldo`: si un modelo está ocupado prueba otro.\n- `memoria` y `maxHistorial`: cuántos mensajes recuerda `chat()`. `auto`: rellena los `data-generatedepofai`.\n- Fuera de Depof: `<script src=\"https://depof.lovable.app/api/public/generatedepofai\"></script>`.\n\n## Consejos\n1. Empieza por `index.html` y mira la vista previa.\n2. Usa la IA de depof para pedir cambios y revisa antes de aceptarlos.\n3. Guarda copias importantes en la carpeta `save/`.\n4. Cuando esté lista, pulsa **Publicar** para tener tu enlace.\n5. Invita colaboradores si quieres trabajar en equipo.\n\n## Guías útiles\n- HTML: https://developer.mozilla.org/es/docs/Web/HTML\n- CSS: https://developer.mozilla.org/es/docs/Web/CSS\n- JavaScript: https://developer.mozilla.org/es/docs/Web/JavaScript\n- React: https://es.react.dev/learn\n- Next.js: https://nextjs.org/docs\n";

/** Marca de los espacios creados en modo oculto. Solo los ve su creador en «Espacios ocultos». */
export const HIDDEN_SPACE_FILE = ".depof/oculto.json";
/** Archivos que se conservan al reiniciar: la compra del plan (DPS) y la marca de oculto. */
const KEEP_ON_RESET = new Set([".depof", ".depof/plan.json", HIDDEN_SPACE_FILE]);

async function insertStarterFile(file: Record<string, unknown>) {
  const isFolder = file.is_folder === true;
  let storedContent = typeof file.content === "string" ? file.content : "";
  if (!isFolder) {
    const { data, error } = await (supabase as any).rpc("depof_encrypt_file_content", { p_value: storedContent });
    if (error || typeof data !== "string") throw Object.assign(new Error(error?.message || "No se pudo cifrar el archivo inicial."), { code: error?.code || "ENCRYPTION_FAILED" });
    storedContent = data;
  }
  const { error } = await (supabase as any).from("depof_files_encrypted_store").insert({ ...file, content: storedContent });
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
}

/**
 * Crea la fila del espacio. La base de datos rechaza «insert(...).select()» (la lectura de vuelta
 * choca con la regla de seguridad y se deshace todo el insert), así que el ID se genera aquí,
 * se inserta sin pedir la fila y luego se lee aparte.
 */
export async function insertSpaceRow(row: { name: string; owner_name: string; is_private?: boolean }) {
  const id = crypto.randomUUID();
  const { error } = await supabase.from("spaces").insert({ id, ...row });
  if (error) throw Object.assign(new Error(error.message || "No se pudo crear el espacio"), { code: error.code || "sin-datos" });
  const { data, error: readError } = await supabase.from("spaces").select().eq("id", id).maybeSingle();
  if (readError || !data) throw Object.assign(new Error(readError?.message || "El espacio se creó, pero no se pudo leer. Recarga la página."), { code: readError?.code || "sin-datos" });
  return data;
}

async function seedStarterFiles(spaceId: string, spaceName: string) {
  const starterFiles = [
    { space_id: spaceId, path: "index.html", content: "<h1>Hola desde " + spaceName + "</h1>\n<p>Edita este archivo.</p>" },
    { space_id: spaceId, path: "readme.md", content: STARTER_README },
  ];
  for (const file of starterFiles) await insertStarterFile(file);
  await insertStarterFile({
    space_id: spaceId, path: "save", is_folder: true, content: "", version_initialized: false,
  });
}

// Crea un espacio con sus archivos iniciales. Lo usan el inicio y Def.
// Con hidden=true el espacio se crea privado y marcado como oculto.
export async function createStarterSpace(spaceName: string, ownerName: string, hidden = false, icon = "folder", decoration = "clean") {
  const data = await insertSpaceRow({ name: spaceName, owner_name: ownerName, ...(hidden ? { is_private: true } : {}) });
  await seedStarterFiles(data.id, data.name);
  if (hidden) {
    await insertStarterFile({ space_id: data.id, path: ".depof", is_folder: true, content: "", version_initialized: false });
    await insertStarterFile({ space_id: data.id, path: HIDDEN_SPACE_FILE, is_folder: false, content: JSON.stringify({ oculto: true, owner: ownerName, at: new Date().toISOString() }), version_initialized: true });
  }
  await insertStarterFile({
    space_id: data.id, path: ".depof/icon.json", content: JSON.stringify({ icon, decoration }),
    is_folder: false, version_initialized: true,
  });
  return data;
}

/** IDs de los espacios marcados como ocultos. */
export async function hiddenSpaceIds(): Promise<Set<string>> {
  const { data } = await supabase.from("files").select("space_id").eq("path", HIDDEN_SPACE_FILE);
  return new Set((data ?? []).map((row) => row.space_id));
}

/** «Nuevo Espacio»: borra todos los archivos del espacio y lo deja como recién creado. */
export async function resetSpaceToStarter(spaceId: string, spaceName: string) {
  const all: { id: string; path: string }[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await supabase.from("files").select("id, path").eq("space_id", spaceId).order("id").range(from, from + 499);
    if (error) throw new Error(error.message);
    all.push(...(data ?? []));
    if (!data || data.length < 500) break;
  }
  const ids = all.filter((f) => !KEEP_ON_RESET.has(f.path)).map((f) => f.id);
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await supabase.from("files").delete().in("id", ids.slice(i, i + 100));
    if (error) throw new Error(error.message);
  }
  await seedStarterFiles(spaceId, spaceName);
}
