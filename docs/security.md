# Seguridad y privacidad

Este documento explica precauciones importantes al usar y desarrollar Depof. No es una auditoría de seguridad ni una certificación.

## Identidad y acceso

Depof contiene mecanismos de entrada y opciones de autenticación. El método disponible depende de la configuración de la aplicación.

Si un modo permite entrar escribiendo solamente un nombre, ese nombre no verifica por sí mismo que la persona sea quien dice ser. No lo uses como único control para información confidencial o acciones sensibles.

## Espacios y colaboración

- Comprueba si un espacio es público o privado antes de guardar información.
- Revisa las solicitudes de acceso antes de aceptar participantes.
- Otorga solo los permisos necesarios.
- No supongas que ocultar un botón en la interfaz protege una operación. Los permisos importantes deben comprobarse también en el servidor o en la base de datos.

## Bases de datos

La documentación de Depof App Kit advierte que algunas reglas de permisos configuradas desde la aplicación se comprueban en la web y no sustituyen las políticas de seguridad de la base de datos. Las reglas de interfaz no deben utilizarse para proteger datos secretos.

Configura y verifica políticas de acceso en el servicio de datos antes de almacenar información privada.

## Claves y variables de entorno

- Las claves privadas deben permanecer en el servidor o en un almacén de secretos.
- No publiques tokens privados, contraseñas, claves de servicio ni credenciales de proveedores.
- Las claves identificadas expresamente como publicables pueden estar diseñadas para el cliente, pero deben tener permisos limitados y políticas de base de datos adecuadas.
- Si una credencial privada se publica por error, revócala o rótala en el proveedor correspondiente. Borrar el archivo en un commit posterior no elimina necesariamente su presencia del historial.

## Sitios publicados

Si un sitio requiere privacidad, configura y prueba su protección antes de compartir el enlace. No publiques datos personales, contraseñas ni información privada dentro de los archivos del sitio.

## Reporte responsable

Si encuentras una vulnerabilidad, evita publicar datos de otras personas o instrucciones para explotarla. Informa al responsable del proyecto con una descripción mínima y segura para que pueda revisarla.

## Alcance

Este documento no afirma que todas las rutas, tablas, integraciones o despliegues tengan la misma configuración de seguridad. La seguridad efectiva depende del código desplegado, las políticas de los servicios conectados y la configuración de cada entorno.
