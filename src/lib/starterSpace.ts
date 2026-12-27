import { supabase } from "@/integrations/supabase/client";

// Primer archivo de cada espacio nuevo: guía de webs. También se crea la carpeta «save».
export const STARTER_INDEX_HTML = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Bienvenidos a Depof</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; min-height: 100%; background: #000; color: #fff; }
    body { min-height: 100vh; display: flex; justify-content: center; align-items: flex-start; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    .welcome { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 14vh 20px 32px; }
    .welcome svg { width: 112px; height: 112px; }
    .welcome p { margin: 20px 0 0; font-size: 18px; font-weight: 500; }
  </style>
</head>
<body>
  <main class="welcome">
    <svg viewBox="0 0 160 160" role="img" aria-label="Depof" xmlns="http://www.w3.org/2000/svg">
      <path fill="#002d23" d="M19 14h75c38 0 59 25 59 66s-22 66-60 66H19z"/>
      <path fill="#00e99a" d="M29 25h63c31 0 50 20 50 55s-19 55-50 55H29z"/>
      <path fill="#002d23" d="M62 53h28c18 0 29 10 29 27S108 107 90 107H62z"/>
      <path fill="#00100e" d="M72 63h17c12 0 19 6 19 17s-7 17-19 17H72z"/>
    </svg>
    <p>Bienvenidos a Depof desarrollar tu web</p>
  </main>
</body>
</html>`;
export const STARTER_README = "# Guías de webs\n\nBienvenido a tu espacio de depof. Aquí tienes una guía rápida para crear tu web.\n\n## Archivos principales\n- `index.html`: la página de inicio de tu web. Edítalo para cambiar lo que se ve.\n- `style.css`: los estilos (colores, tamaños, fuentes). Enlázalo con `<link rel=\"stylesheet\" href=\"style.css\">`.\n- `script.js`: la lógica de la web. Enlázalo con `<script src=\"script.js\"></script>`.\n- `save/`: carpeta para guardar archivos de tus webs (copias, imágenes, versiones, recursos).\n\n## Formatos que puedes usar\n- HTML, CSS y JavaScript (con paquetes npm en `<script type=\"module\">`, por ejemplo `import * as THREE from \"three\"`)\n- TypeScript (`.ts`) y proyectos estilo Vite (`index.html` + `src/main.ts`)\n- React 19 (`.jsx` / `.tsx`), Vue 3.5 (`.vue`), Svelte 5 (`.svelte`), Preact y Lit\n- SCSS / Sass (`.scss`, `.sass`) y Less (`.less`)\n- Tailwind CSS 3 y 4 (`@import \"tailwindcss\"`), Bootstrap 5.3, Bulma, Pico, Alpine.js y htmx 2\n- Python (`.py`, con numpy, pandas…) y Ruby 3.4 (`.rb`) en el navegador\n- Markdown (`.md`) con diagramas Mermaid, y visor de JSON, CSV y texto\n- Next.js (con `package.json` y la carpeta `pages/` o `app/`)\n\n## Consejos\n1. Empieza por `index.html` y mira la vista previa.\n2. Usa la IA de depof para pedir cambios y revisa antes de aceptarlos.\n3. Guarda copias importantes en la carpeta `save/`.\n4. Cuando esté lista, pulsa **Publicar** para tener tu enlace.\n5. Invita colaboradores si quieres trabajar en equipo.\n\n## Guías útiles\n- HTML: https://developer.mozilla.org/es/docs/Web/HTML\n- CSS: https://developer.mozilla.org/es/docs/Web/CSS\n- JavaScript: https://developer.mozilla.org/es/docs/Web/JavaScript\n- React: https://es.react.dev/learn\n- Next.js: https://nextjs.org/docs\n";

/** Marca de los espacios creados en modo oculto. Solo los ve su creador en «Espacios ocultos». */
export const HIDDEN_SPACE_FILE = ".depof/oculto.json";
/** Archivos que se conservan al reiniciar: la compra del plan (DPS) y la marca de oculto. */
const KEEP_ON_RESET = new Set([".depof", ".depof/plan.json", HIDDEN_SPACE_FILE]);

async function seedStarterFiles(spaceId: string, spaceName: string) {
  const { error } = await supabase.from("files").insert([
    { space_id: spaceId, path: "index.html", content: STARTER_INDEX_HTML },
    { space_id: spaceId, path: "readme.md", content: STARTER_README },
  ]);
  if (error) throw new Error(error.message);
  await supabase.from("files").insert({ space_id: spaceId, path: "save", is_folder: true, version_initialized: false });
}

// Crea un espacio con sus archivos iniciales. Lo usan el inicio y Def.
// Con hidden=true el espacio se crea privado y marcado como oculto.
export async function createStarterSpace(spaceName: string, ownerName: string, hidden = false) {
  const { data, error } = await supabase.from("spaces").insert({ name: spaceName, owner_name: ownerName, ...(hidden ? { is_private: true } : {}) }).select().single();
  if (error || !data) throw new Error(error?.message || "No se pudo crear el espacio");
  await seedStarterFiles(data.id, data.name);
  if (hidden) {
    await supabase.from("files").insert({ space_id: data.id, path: ".depof", is_folder: true, content: "", version_initialized: false });
    await supabase.from("files").insert({ space_id: data.id, path: HIDDEN_SPACE_FILE, is_folder: false, content: JSON.stringify({ oculto: true, owner: ownerName, at: new Date().toISOString() }), version_initialized: true });
  }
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
