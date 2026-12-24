import { supabase } from "@/integrations/supabase/client";

// Primer archivo de cada espacio nuevo: guía de webs. También se crea la carpeta «save».
export const STARTER_README = "# Guías de webs\n\nBienvenido a tu espacio de depof. Aquí tienes una guía rápida para crear tu web.\n\n## Archivos principales\n- `index.html`: la página de inicio de tu web. Edítalo para cambiar lo que se ve.\n- `style.css`: los estilos (colores, tamaños, fuentes). Enlázalo con `<link rel=\"stylesheet\" href=\"style.css\">`.\n- `script.js`: la lógica de la web. Enlázalo con `<script src=\"script.js\"></script>`.\n- `save/`: carpeta para guardar archivos de tus webs (copias, imágenes, versiones, recursos).\n\n## Formatos que puedes usar\n- HTML, CSS y JavaScript (con paquetes npm en `<script type=\"module\">`, por ejemplo `import * as THREE from \"three\"`)\n- TypeScript (`.ts`) y proyectos estilo Vite (`index.html` + `src/main.ts`)\n- React 19 (`.jsx` / `.tsx`), Vue 3.5 (`.vue`), Svelte 5 (`.svelte`), Preact y Lit\n- SCSS / Sass (`.scss`, `.sass`) y Less (`.less`)\n- Tailwind CSS 3 y 4 (`@import \"tailwindcss\"`), Bootstrap 5.3, Bulma, Pico, Alpine.js y htmx 2\n- Python (`.py`, con numpy, pandas…) y Ruby 3.4 (`.rb`) en el navegador\n- Markdown (`.md`) con diagramas Mermaid, y visor de JSON, CSV y texto\n- Next.js (con `package.json` y la carpeta `pages/` o `app/`)\n\n## Consejos\n1. Empieza por `index.html` y mira la vista previa.\n2. Usa la IA de depof para pedir cambios y revisa antes de aceptarlos.\n3. Guarda copias importantes en la carpeta `save/`.\n4. Cuando esté lista, pulsa **Publicar** para tener tu enlace.\n5. Invita colaboradores si quieres trabajar en equipo.\n\n## Guías útiles\n- HTML: https://developer.mozilla.org/es/docs/Web/HTML\n- CSS: https://developer.mozilla.org/es/docs/Web/CSS\n- JavaScript: https://developer.mozilla.org/es/docs/Web/JavaScript\n- React: https://es.react.dev/learn\n- Next.js: https://nextjs.org/docs\n";

// Crea un espacio con sus archivos iniciales. Lo usan el inicio y Def.
export async function createStarterSpace(spaceName: string, ownerName: string) {
  const { data, error } = await supabase.from("spaces").insert({ name: spaceName, owner_name: ownerName }).select().single();
  if (error || !data) throw new Error(error?.message || "No se pudo crear el espacio");
  await supabase.from("files").insert([
    { space_id: data.id, path: "index.html", content: "<h1>Hola desde " + data.name + "</h1>\n<p>Edita este archivo.</p>" },
    { space_id: data.id, path: "readme.md", content: STARTER_README },
  ]);
  await supabase.from("files").insert({ space_id: data.id, path: "save", is_folder: true, version_initialized: false });
  return data;
}
