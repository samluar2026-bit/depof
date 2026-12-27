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

- [x] Inicio de sesión real de personas mediante Google y Supabase Auth.
- [x] Vincular el nombre de Depof a la identidad autenticada mediante `app_metadata`, escrito desde el servidor, para impedir que otra cuenta reclame el nombre de una persona.
- [ ] **Previsto para el 1 de enero de 2027:** continuar desde Lovable la implementación de la identidad y autorización completas para que la propiedad de espacios, archivos, solicitudes, aprobaciones e invitaciones dependan de cuentas autenticadas.
- [ ] Desde Lovable, revisar el proyecto oficial de Supabase, sus tablas, políticas RLS y funciones antes de realizar cambios.
- [ ] Probar recuperación de acceso, propiedad de espacios y permisos de colaboración de extremo a extremo.


### Integración con IA

- [ ] Añadir un conector OAuth protegido para ChatGPT, con permisos por usuario y espacio, autorización del propietario y acceso limitado en el tiempo.
- [ ] Verificar los límites de lectura y escritura del conector y probar sus permisos.

## Identidad actual y notas para mantenimiento

El acceso con Google mediante Supabase Auth ya está implementado y la pantalla temporal de mantenimiento fue retirada. Sin embargo, el trabajo de identidad y autorización no está completo: todavía falta vincular y verificar de extremo a extremo la propiedad de espacios, archivos y permisos de colaboración con las cuentas autenticadas.

La continuación de este trabajo está prevista para el **1 de enero de 2027**, desde Lovable. Lovable sí puede acceder al proyecto oficial de Supabase; desde allí se revisarán y completarán las partes pendientes de identidad y autorización. Las tareas permanecerán pendientes hasta que la integración se implemente y se pruebe. Depof continúa activo y el trabajo seguirá avanzando.
