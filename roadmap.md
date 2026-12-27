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

- [x] Retirar el acceso con Google de la pantalla principal el **27 de diciembre de 2026, aproximadamente a las 4:19 p. m. (hora de Perú)**.
- [x] Preparar el formulario con nombre y contraseña, con opciones para iniciar sesión y crear una cuenta.
- [x] Mantener la contraseña oculta y crear las cuentas desde el servidor.
- [ ] Desplegar y verificar la autenticación con nombre y contraseña en el proyecto oficial de Supabase.
- [ ] **Previsto para el 1 de enero de 2027:** salida del inicio de sesión real y continuación desde Lovable de la identidad y autorización completas para que la propiedad de espacios, archivos, solicitudes, aprobaciones e invitaciones dependa de cuentas autenticadas.
- [ ] Desde Lovable, revisar el proyecto oficial de Supabase, sus tablas, políticas RLS y funciones antes de realizar cambios.
- [ ] Definir una migración segura para las cuentas antiguas creadas con Google; no asignarles contraseñas ni permitir reclamar nombres sin verificar la identidad.
- [ ] Probar creación de cuenta, inicio y cierre de sesión, recuperación de acceso, propiedad de espacios y permisos de colaboración de extremo a extremo.


### Integración con IA

- [ ] Añadir un conector OAuth protegido para ChatGPT, con permisos por usuario y espacio, autorización del propietario y acceso limitado en el tiempo.
- [ ] Verificar los límites de lectura y escritura del conector y probar sus permisos.

## Identidad actual y notas para mantenimiento

El **27 de diciembre de 2026, aproximadamente a las 4:19 p. m. (hora de Perú)** se retiró el acceso con Google de la pantalla de entrada. El repositorio prepara el acceso mediante nombre y contraseña, tanto para iniciar sesión como para crear una cuenta. La activación en producción y las pruebas completas siguen pendientes.

Las cuentas antiguas creadas exclusivamente con Google no tienen una contraseña creada automáticamente. Se necesita un proceso seguro de migración o recuperación antes de que esas personas puedan entrar con el nuevo método.

La salida del inicio de sesión real está prevista para el **1 de enero de 2027**, junto con la continuación del trabajo desde Lovable sobre identidad y autorización. Lovable sí puede acceder al proyecto oficial de Supabase. Las tareas seguirán pendientes hasta que la integración se despliegue y se pruebe. Depof continúa activo.
