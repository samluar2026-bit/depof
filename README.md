# Depof

## Aclaración importante para la comunidad

> **El anuncio sobre el supuesto fallecimiento de Sammy (Samuel), creador de Depof, fue una broma y era falso. Sammy no ha fallecido.**
>
> Los avisos de fallecimiento y el homenaje publicados anteriormente fueron retirados. Lamentamos la preocupación y la confusión que ese mensaje pudo causar.

Esta aclaración se publica para que la comunidad tenga la información correcta.

## Disculpas por el tiempo del plan Pro

Pedimos disculpas a la comunidad por el contador de tiempo limitado del plan Pro. Inicialmente, el reloj se implementó de forma local en el navegador, por lo que podía reiniciarse al volver a entrar a la página. Ese comportamiento no correspondía a una promoción con un único tiempo global.

Durante la asistencia para corregirlo, ChatGPT realizó cambios en el repositorio de Depof, pero la primera corrección no quedó desplegada ni verificada correctamente. Lamentamos la confusión y las molestias que esto pudo causar. Gracias por su paciencia mientras corregimos y comprobamos el funcionamiento del contador.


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

## Inicio de sesión y próximos trabajos

El **27 de diciembre de 2026, aproximadamente a las 4:19 p. m. (hora de Perú)** se retiró el acceso con Google de la pantalla de entrada. Mientras se termina y verifica el inicio de sesión real, Depof vuelve temporalmente a la entrada anterior: **escribir un nombre y pulsar «Entrar»**, sin contraseña ni proveedor de Google.

El **1 de enero de 2027** está prevista la salida del inicio de sesión real. Hasta que esté corregido, el acceso con Google permanecerá fuera de la pantalla. La identidad y los permisos completos deberán revisarse y probarse desde Lovable con el proyecto oficial de Supabase.

Depof continúa activo.

## Estado del proyecto

Depof está en desarrollo. Las funciones, límites y requisitos pueden cambiar. La documentación describe el código y los recursos públicos del repositorio; no representa una certificación independiente de seguridad, disponibilidad o madurez comercial.

## Licencia

No se ha identificado una licencia de código abierto en los metadatos actuales del repositorio. No asumas que el código puede reutilizarse, modificarse o redistribuirse libremente sin una licencia explícita.
