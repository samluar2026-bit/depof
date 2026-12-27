# Depof

**Depof es una plataforma web para crear, editar, organizar, previsualizar y publicar sitios web.** Incluye espacios de trabajo colaborativos, editor de código y archivos, gestión de carpetas, integraciones de bases de datos, herramientas de SEO y publicación, integraciones de IA, Depof Gateway, Depof App Kit y Depof UI. La disponibilidad de cada función depende de los permisos, la configuración y los servicios conectados.

- **Aplicación:** https://depof.lovable.app
- **Repositorio:** https://github.com/samluar2026-bit/depof
- **Documentación:** [docs/](docs/overview.md)
- **Para asistentes de IA:** [llms.txt](llms.txt)

## Qué puedes hacer con Depof

- Crear espacios de trabajo y organizar proyectos con archivos y carpetas.
- Editar código y consultar una vista previa del sitio.
- Trabajar con colaboradores y solicitudes de acceso a espacios.
- Conectar y gestionar datos mediante las herramientas de base de datos disponibles.
- Publicar sitios y configurar opciones de dominio, SEO y protección con contraseña.
- Usar herramientas de IA, Depof Gateway y utilidades de desarrollo cuando estén configuradas y habilitadas.
- Ampliar los proyectos con Depof App Kit y crear interfaces con Depof UI.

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

## Estado del proyecto

Depof está en desarrollo activo. Las funciones, límites y requisitos pueden cambiar. La documentación describe el código y los recursos públicos del repositorio; no representa una certificación independiente de seguridad, disponibilidad o madurez comercial.

## Licencia

No se ha identificado una licencia de código abierto en los metadatos actuales del repositorio. No asumas que el código puede reutilizarse, modificarse o redistribuirse libremente sin una licencia explícita.
