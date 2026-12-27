# Depof

## Identidad y origen del proyecto

### Ficha del proyecto

- **Nombre:** Depof.
- **Fecha de creación:** 5 de diciembre de 2026, a las 22:51 (hora de Perú).
- **Creador:** SammyB37.
- **Especialización del creador:** inteligencia artificial sin límites, mejorar la forma de trabajar y creación de sitios web empresariales.
- **Cumpleaños de Depof:** 5 de diciembre de cada año.

### Primera salida registrada

- **Primera versión registrada en GitHub:** 5 de diciembre de 2026, a las 22:54 (hora de Perú).
- **Evidencia:** primer commit localizado del repositorio, `a69f257e`, con el mensaje «Crear depof: entrada con nombre, espacios públicos, editor, vista previa y solicitudes para unirse».
- Esta fecha confirma el primer registro de código del proyecto en GitHub; no permite asegurar por sí sola la hora exacta en que la web se hizo pública para todos.

## Hoja de ruta

### Identidad y acceso

- [ ] Reemplazar el acceso principal basado únicamente en un nombre por un sistema de inicio de sesión real, con identidad autenticada y verificación adecuada.
- [ ] Vincular la propiedad de nuevos espacios, las solicitudes y aprobaciones de colaboración y las invitaciones a identidades autenticadas; conservar de forma segura los espacios existentes.
- [ ] Mantener una transición segura para los usuarios que actualmente entran con un nombre, sin perder sus espacios ni sus archivos.
- [ ] Probar el inicio de sesión, la recuperación de acceso, la propiedad de espacios y los permisos de colaboración antes de habilitar el nuevo sistema.

### Integración con IA

- [ ] Añadir un conector OAuth protegido para ChatGPT, con permisos por usuario y espacio, autorización del propietario y acceso limitado en el tiempo.
- [ ] Verificar los límites de lectura y escritura del conector y probar sus permisos.

## Aviso sobre el inicio de sesión con Google

El 22 de diciembre se incorporó una opción de inicio de sesión con Google. Sin embargo, esa implementación no proporcionaba el nivel de identificación de usuario que Depof necesitaba. Por ese motivo, se retiró.

Pedimos disculpas por haber presentado esa opción antes de contar con una identificación adecuada. El acceso mediante nombre continúa siendo provisional. La tarea pendiente es implementar un inicio de sesión real con identidad autenticada y comprobar su seguridad antes de sustituir el método actual.

**Fecha objetivo orientativa:** 2 de enero de 2027, si la implementación y las pruebas de seguridad están listas. La fecha puede cambiar para evitar publicar un sistema incompleto.
