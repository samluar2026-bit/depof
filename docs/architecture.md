# Arquitectura técnica

## Resumen

El repositorio implementa una aplicación web basada en TypeScript y React. La navegación utiliza TanStack Start y TanStack Router, con Vite como herramienta de desarrollo y compilación.

## Tecnologías principales

- TypeScript: lenguaje principal del proyecto.
- React 19: componentes e interfaz.
- TanStack Start / Router: aplicación y rutas basadas en archivos.
- Vite: servidor de desarrollo y compilación.
- Supabase: cliente y servicios de datos usados por la aplicación.
- Vitest: pruebas automatizadas.
- ESLint y Prettier: revisión y formato del código.

Las versiones exactas están declaradas en [package.json](../package.json).

## Organización del código

- src/routes/: rutas de la aplicación, páginas y endpoints.
- src/components/: componentes de interfaz y diálogos de herramientas.
- src/lib/: lógica compartida, servicios y utilidades.
- src/integrations/: integraciones con servicios externos.
- public/: recursos públicos y documentación de kits.
- supabase/: recursos relacionados con Supabase.

## Rutas principales identificadas

- /: página de inicio y listado/gestión de espacios.
- /space/$id: editor y herramientas del espacio.
- /p/$domain: sitio publicado asociado a un dominio.
- /v1/models, /v1/chat/completions y /v1/images/generations: rutas de API relacionadas con el Gateway y servicios de modelos.

Las rutas pueden cambiar; la fuente de verdad es el directorio src/routes/.

## Datos y servicios externos

El proyecto utiliza el cliente de Supabase y módulos propios para funciones como autenticación, datos, SEO, publicación, estadísticas, secretos y Gateway. Algunas operaciones dependen de funciones del servidor o servicios externos.

No se debe inferir que una tabla, política o función de base de datos existe en todos los entornos solo porque haya un cliente o una referencia en el código. La configuración real debe verificarse en el entorno correspondiente.

## Comandos

    npm install
    npm run dev
    npm run build
    npm run lint
    npm test

## Mantenimiento

- Mantén las rutas bajo las convenciones de TanStack Router.
- No edites manualmente archivos generados como routeTree.gen.ts.
- No incluyas secretos privados en el cliente.
- Actualiza esta documentación cuando cambien las capacidades o la estructura.
