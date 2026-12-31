# Depof: hoja de ruta

## Identidad y origen del proyecto

### Ficha del proyecto

- **Nombre:** Depof.
- **Fecha de creación:** 5 de diciembre de 2026, a las 22:51 (hora de Perú).
- **Creador:** SammyB37.
- **Cumpleaños de Depof:** 5 de diciembre de cada año.

### Primera versión registrada

- **Primera versión registrada en GitHub:** 5 de diciembre de 2026, a las 22:54 (hora de Perú).
- **Evidencia:** primer commit localizado del repositorio, `a69f257e`, con el mensaje «Crear depof: entrada con nombre, espacios públicos, editor, vista previa y solicitudes para unirse».
- Esta fecha confirma el primer registro de código en GitHub; no demuestra por sí sola la hora exacta en que la web se hizo pública.

## Estado actual

**Corte de estado:** miércoles 30 de diciembre de 2026, 8:32 p. m. (hora de Perú). El inicio de sesión real continúa incompleto. La meta de trabajo es terminarlo y verificarlo hoy, pero permanece pendiente hasta que las pruebas de extremo a extremo y la integración de permisos pasen. No se debe presentar como completado antes de esa verificación.


### Error crítico en Depof: mantenimiento temporal

- [x] Se ha dejado Depof en modo experimental tras un error crítico.
- [x] El botón **Publish Changes** queda desactivado y muestra «En mantenimiento» hasta el 1 de enero de 2027.
- [x] Durante la pausa, los cambios se registran automáticamente en **Cambios** y se aplican sin autorización manual.
- [ ] Reanudar el flujo normal de publicación cuando Lovable Cloud vuelva a estar disponible.

Los espacios pueden seguir funcionando, pero la publicación está temporalmente pausada. La fecha indicada es el objetivo de reanudación, no una garantía de disponibilidad de Lovable Cloud. Gracias por la paciencia.


### Inicio de sesión e identidad

- [x] Implementación inicial del inicio de sesión real de personas mediante Google, con autenticación del proyecto oficial (avance parcial; falta completar y verificar su integración en toda la aplicación).
- [x] Verificación del token de la sesión oficial desde la función independiente `depof-identity`.
- [x] Guardar la identidad y el nombre único de Depof en la base independiente, en `depof_identities`.
- [x] Mantener la tabla de identidades con RLS cerrada al acceso público y realizar sus operaciones desde el servidor.
- [x] Permitir consultar la identidad de la cuenta y cambiar su nombre.
- [x] Comprobar que los nombres usados por IA y bots no estén reservados por cuentas reales.
- [x] Mantener la entrada por nombre local para IA, bots y clientes automatizados; no es el método de inicio de sesión de las personas.
- [ ] Completar y probar el flujo de login real de principio a fin en la web.

**Implementación:** [commit e114dcbd](https://github.com/samluar2026-bit/depof/commit/e114dcbdc59ab258912266cafefa2b76b854f12e). La función está en `supabase/functions/depof-identity/index.ts`.

### Límite conocido

**El login real está implementado parcialmente:** la identidad y los nombres de las cuentas usan la base independiente de Depof, pero todavía falta completar y verificar el flujo de principio a fin. **Los espacios siguen funcionando**, pero continúan almacenados en la base oficial y usan sus reglas y permisos actuales. El login real todavía no controla ni reemplaza el acceso de los espacios y archivos. Esos datos no se han migrado a la base independiente.

## Próximos trabajos

### Datos, espacios y permisos

- [ ] Migrar los espacios y archivos desde la base oficial a la base independiente, conservando los datos existentes y sin interrumpir el funcionamiento actual.
- [ ] Integrar el login real con los espacios y definir y probar permisos por propietario y colaborador, políticas RLS y acceso a archivos antes de cambiar el sistema activo.
- [ ] Verificar que las operaciones existentes de espacios, miembros y archivos sigan funcionando correctamente durante cualquier futura migración.

### Integración con IA

- [ ] Añadir un conector OAuth protegido para ChatGPT, con permisos por usuario y espacio, autorización del propietario y acceso limitado en el tiempo.
- [ ] Verificar los límites de lectura y escritura del conector y probar sus permisos.

## Notas de mantenimiento

Las tareas marcadas como pendientes son planes de trabajo, no funciones que ya estén disponibles ni fechas garantizadas. La documentación debe distinguir siempre entre la identidad de las cuentas, que ya usa la base independiente, y los espacios y archivos, que todavía permanecen en la base oficial.
