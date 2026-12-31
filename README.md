# Depof

## Publicar cambios

Los cambios preparados en un espacio se envían mediante **Publish Changes** a la sección **Cambios**. Permanecen pendientes y no modifican los archivos hasta que el propietario los autoriza. La aplicación no publica ni aplica esos cambios automáticamente.

## ¡El creador se recuperó: buena noticia!

Ya me recuperé, mi gente. Hemos hecho muchas actualizaciones en Depof; quizá no se dieron cuenta de algunas mientras estuve enfermo. Perdón por no avisar antes. ¡Gracias por seguir acompañando el proyecto!


**Depof es una plataforma web para crear, editar, organizar, previsualizar y publicar sitios web.** Incluye espacios de trabajo colaborativos, editor de código y archivos, gestión de carpetas, una base de datos integrada por espacios, herramientas de SEO y publicación, integraciones de IA, Depof Gateway, Depof App Kit y Depof UI. La disponibilidad de cada función depende de los permisos y la configuración.

- **Aplicación:** https://depof.lovable.app
- **Repositorio:** https://github.com/samluar2026-bit/depof
- **Documentación:** [docs/](docs/overview.md)
- **Para asistentes de IA:** [llms.txt](llms.txt)

## Qué puedes hacer con Depof

- Crear espacios de trabajo y organizar proyectos con archivos y carpetas.
- Editar código y consultar una vista previa del sitio.
- Trabajar con colaboradores y solicitudes de acceso a espacios.
- Crear tablas y administrar datos desde la base de datos integrada de Depof.
- Publicar sitios y configurar opciones de dominio, SEO y protección con contraseña.
- Usar herramientas de IA, Depof Gateway y utilidades de desarrollo cuando estén configuradas y habilitadas.
- Ampliar los proyectos con Depof App Kit y crear interfaces con Depof UI.

## Base de datos integrada de Depof

La opción **Base de datos** del espacio no es un formulario genérico para conectar cualquier servidor externo. Es una base de datos integrada de Depof, respaldada por Supabase. Cada espacio organiza sus propias tablas y filas mediante las tablas internas `depof_db_tables` y `depof_db_rows`, asociadas al identificador del espacio.

Desde el diálogo de base de datos, los usuarios con permiso de edición pueden crear tablas, definir columnas y añadir, consultar, actualizar o eliminar filas. Los sitios del espacio pueden utilizar esos datos mediante la API JavaScript `depof.db` (por ejemplo, `depof.db.list()`, `add()`, `update()` y `remove()`).

**Configuración:** el esquema de esta base de datos se define en [supabase-depof-db.sql](supabase-depof-db.sql). Si el proyecto Supabase del entorno aún no tiene las tablas requeridas, el propietario debe ejecutar ese archivo una vez en el SQL Editor de ese proyecto. La interfaz muestra un aviso de configuración cuando detecta que faltan las tablas.

**Límite importante:** el código revisado no demuestra compatibilidad con conexiones arbitrarias a PostgreSQL, MySQL u otros servidores externos desde ese diálogo. El elemento separado **Proxy Server** sirve para que webs externas hagan solicitudes HTTP a través del proxy de Depof; no debe confundirse con un conector universal de bases de datos.

Consulta [la descripción de funciones](docs/features.md) para conocer el alcance y las condiciones de cada herramienta.

## Enlaces de acciones

Enlaces que hacen algo en Depof al abrirlos. Si la persona no ha entrado, inicia sesión y el enlace continúa solo.

- `https://depof.lovable.app/accion/crear-espacio?nombre=Mi%20tienda` — crea un espacio con ese nombre (pide confirmar). Opcionales: `icono=globe`, `decoracion=banner`, `oculto=1`.
- `https://depof.lovable.app/accion/abrir-espacio?id=<id>` — abre un espacio.

En el inicio, el botón **Enlace** junto a **Crear espacio** copia el enlace con el nombre escrito.

## GenerateDepofai: responder con IA

Las webs de cualquier espacio (propio, de colaboradores aprobados o público) y las webs publicadas pueden responder con IA sin API key. Los modelos los gestiona la Edge Function `depof-models` (CORS abierto).

```js
await GenerateDepofai.text("Escribe un saludo");      // texto
await GenerateDepofai.chat("Hola");                   // conversación con memoria
await GenerateDepofai.json("3 ideas de nombres");     // objeto JSON
await GenerateDepofai.image("un gato astronauta");    // URL de imagen
GenerateDepofai.configure({ tono: "divertido" });     // cambio puntual desde el código (opcional)
```

Sin código: `<p data-generatedepofai="Escribe un eslogan"></p>` o `<img data-generatedepofai="un paisaje">`.

Configuración: automática, no se rellena a mano. `GenerateDepofai` la consulta al arrancar en Supabase Depof (`depof-models` → `GET /config`), que responde con Gemini usando la `GEMINI_API_KEY` de los secretos de Supabase Depof y pasa a un modelo gratis si Gemini falla. La pestaña **Depof models › GenerateDepofai** solo muestra esa configuración y permite probarla. Los bloques ` ```generatedepofai ` del readme de cada espacio se pueden probar en su vista previa.

Fuera de Depof: `<script src="https://depof.lovable.app/api/public/generatedepofai"></script>` (`?formato=json` muestra la configuración automática actual).

## Documentación

| Documento | Contenido |
| --- | --- |
| [Descripción general](docs/overview.md) | Qué es Depof, a quién sirve y cómo se usa |
| [Funciones](docs/features.md) | Capacidades del editor, espacios, publicación e integraciones |
| [Arquitectura](docs/architecture.md) | Tecnologías y organización técnica |
| [Seguridad](docs/security.md) | Identidad, permisos, secretos y límites |
| [Preguntas frecuentes](docs/faq.md) | Respuestas rápidas sobre Depof |
| [Hoja de ruta](roadmap.md) | Trabajo previsto, no necesariamente disponible |

## Tecnologías

El repositorio utiliza TypeScript, React 19, TanStack Start/Router, Vite y Supabase. La configuración y las dependencias pueden evolucionar; consulta package.json y los archivos de configuración para los detalles actuales.

## Probar Depof

Abre la [aplicación web](https://depof.lovable.app) para conocer la experiencia disponible. Algunas funciones dependen de la configuración del espacio, permisos, servicios externos o credenciales propias.

## Desarrollo

Requisitos: Node.js y npm.

    git clone https://github.com/samluar2026-bit/depof.git
    cd depof
    npm install
    npm run dev

Comandos disponibles:

- npm run dev: servidor de desarrollo.
- npm run build: compilación de producción.
- npm run lint: revisión ESLint.
- npm test: ejecución de pruebas con Vitest.

## Inicio de sesión e identidad

Depof ya tiene implementada **una primera parte del login real para personas mediante Google**, usando la autenticación de Supabase del proyecto oficial. La función independiente `depof-identity` verifica el token contra el servidor oficial y vincula la cuenta con un nombre único de Depof. Esto representa un avance parcial: no significa que todos los apartados de Depof ya utilicen esa identidad.

Los nombres de las cuentas se guardan en la base independiente de Depof, en `depof_identities`. La tabla tiene RLS cerrada al acceso público; las operaciones se realizan desde la función del servidor. La función permite consultar la identidad de la sesión, cambiar el nombre y comprobar si un nombre está reservado por una cuenta real.

La entrada mediante nombre local se conserva para clientes automatizados, IA y bots, que no inician sesión con Google. La función comprueba que esos nombres no pertenezcan a una cuenta real.

**Límite actual, importante:** el login real está implementado parcialmente para la identidad de las personas, pero **todavía no está integrado con la gestión de espacios y archivos**. Los espacios y archivos siguen almacenados en la base oficial y continúan funcionando con sus reglas y permisos actuales. No se han trasladado a la base independiente ni se han cambiado sus permisos. Por tanto, el login real no sustituye todavía el sistema de acceso que usan los espacios. La migración y la integración de permisos siguen pendientes.

La implementación se encuentra en [el commit de identidad](https://github.com/samluar2026-bit/depof/commit/e114dcbdc59ab258912266cafefa2b76b854f12e), y la función está en `supabase/functions/depof-identity/`.



**Estado verificado al miércoles 30 de diciembre de 2026, 8:32 p. m. (hora de Perú):** el inicio de sesión de personas sigue **incompleto**. La autenticación e identidad inicial existen, pero falta completar y probar el recorrido de inicio y cierre de sesión y su integración con los permisos de espacios y archivos. La fecha y hora indican el corte de esta documentación, no que la tarea esté terminada ni que exista una garantía de finalización.

## Estado del proyecto

Depof está en desarrollo. Las funciones, límites y requisitos pueden cambiar. La documentación describe el código y los recursos públicos del repositorio; no representa una certificación independiente de seguridad, disponibilidad o madurez comercial.

## Licencia

No se ha identificado una licencia de código abierto en los metadatos actuales del repositorio. No asumas que el código puede reutilizarse, modificarse o redistribuirse libremente sin una licencia explícita.
