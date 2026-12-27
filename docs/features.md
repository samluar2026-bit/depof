# Funciones de Depof

Este documento resume las capacidades identificadas en el código y la documentación pública del repositorio. La disponibilidad puede depender del espacio, permisos, configuración, plan o servicios externos.

## 1. Espacios de trabajo

- Crear y nombrar espacios.
- Consultar espacios públicos y buscar espacios.
- Organizar proyectos en espacios.
- Gestionar visibilidad y opciones del espacio.
- Consultar actividad y presencia de participantes cuando esos datos están disponibles.

## 2. Archivos, carpetas y editor

- Crear, editar, renombrar y organizar archivos y carpetas.
- Trabajar con archivos de código web.
- Consultar la vista previa del proyecto.
- Previsualizar determinados archivos de imagen.
- Importar contenido desde una URL mediante la herramienta correspondiente.
- Consultar versiones e historial cuando estén disponibles.

## 3. Colaboración

- Gestionar miembros y solicitudes para entrar en espacios.
- Autorizar o rechazar solicitudes según los permisos del espacio.
- Usar herramientas de colaboración y chat cuando estén habilitadas.

La modalidad de acceso puede variar según la configuración de autenticación. No debe tratarse un nombre escrito por una persona como prueba fuerte de identidad.

## 4. Datos y servicios

- Conectar herramientas de base de datos desde el espacio.
- Gestionar tablas y datos mediante las funciones disponibles.
- Configurar variables de entorno y secretos para servicios que los necesiten.
- Usar integraciones que dependen de credenciales externas.

No guardes claves privadas en archivos que se envían al navegador ni en código público.

## 5. Vista previa y publicación

El repositorio incluye herramientas relacionadas con vista previa y visualización real del sitio, publicación desde Depof, publicación o exportación mediante GitHub y Netlify, configuración de SEO por espacio, opciones de dominio, protección con contraseña, estadísticas de visitas cuando el servicio está configurado e instalación como aplicación web progresiva según compatibilidad.

La publicación mediante proveedores externos puede requerir una cuenta, permisos y credenciales de ese proveedor.

## 6. Herramientas de desarrollo

El editor incluye componentes para herramientas como terminal e inspector, auditoría de seguridad, optimización de imágenes, temas e internacionalización, herramientas avanzadas de diseño y herramientas Pro como tareas, rendimiento, extensiones y entornos de prueba.

La visibilidad y disponibilidad de cada herramienta puede variar.

## 7. IA e integraciones

El código incluye componentes para Depof AI, entrenamiento de modelos y TinyFish, además de Depof Gateway.

Depof Gateway proporciona una interfaz compatible con el formato de API de OpenAI para modelos configurados a través de su servicio. Los modelos, límites y funciones disponibles dependen del catálogo y de la configuración vigente.

La existencia de un componente o integración en el repositorio no garantiza que un proveedor externo esté conectado o que todas sus funciones estén activas.

## 8. Depof App Kit

Depof App Kit permite estructurar proyectos web más grandes mediante módulos, páginas, componentes y flujos. Su documentación técnica está en [public/depof-app/v1/README.md](../public/depof-app/v1/README.md).

## 9. Depof UI

Depof UI es un motor de interfaz sin dependencias externas para proyectos que usan sus componentes. Incluye elementos visuales, iconos, animaciones y componentes de interfaz de IA. Consulta [public/depof-ui/v1/README.md](../public/depof-ui/v1/README.md).

## Límites

Las funciones pueden cambiar y algunas requieren configuración adicional. Consulta la aplicación y los archivos de implementación para confirmar el comportamiento actual antes de depender de una función en producción.
