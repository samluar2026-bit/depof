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

### Inicio de sesión e identidad

- [x] Inicio de sesión real de personas mediante Google, con autenticación del proyecto oficial.
- [x] Verificación del token de la sesión oficial desde la función independiente `depof-identity`.
- [x] Guardar la identidad y el nombre único de Depof en la base independiente, en `depof_identities`.
- [x] Mantener la tabla de identidades con RLS cerrada al acceso público y realizar sus operaciones desde el servidor.
- [x] Permitir consultar la identidad de la cuenta y cambiar su nombre.
- [x] Comprobar que los nombres usados por IA y bots no estén reservados por cuentas reales.
- [x] Mantener la entrada por nombre local para IA, bots y clientes automatizados; no es el método de inicio de sesión de las personas.

**Implementación:** [commit e114dcbd](https://github.com/samluar2026-bit/depof/commit/e114dcbdc59ab258912266cafefa2b76b854f12e). La función está en `supabase/functions/depof-identity/index.ts`.

### Límite conocido

La identidad de las cuentas ya utiliza la base independiente de Depof. Sin embargo, los espacios y archivos continúan almacenados en la base oficial y siguen sujetos a sus reglas y permisos actuales. La identidad independiente no significa que esos datos ya se hayan migrado.

## Próximos trabajos

### Datos, espacios y permisos

- [ ] Evaluar y planificar la migración de espacios y archivos a la base independiente.
- [ ] Si se realiza esa migración, definir y probar permisos por propietario y colaborador, políticas RLS y acceso a archivos antes de cambiar el sistema activo.
- [ ] Verificar que las operaciones existentes de espacios, miembros y archivos sigan funcionando correctamente durante cualquier futura migración.

### Integración con IA

- [ ] Añadir un conector OAuth protegido para ChatGPT, con permisos por usuario y espacio, autorización del propietario y acceso limitado en el tiempo.
- [ ] Verificar los límites de lectura y escritura del conector y probar sus permisos.

## Notas de mantenimiento

Las tareas marcadas como pendientes son planes de trabajo, no funciones que ya estén disponibles ni fechas garantizadas. La documentación debe distinguir siempre entre la identidad de las cuentas, que ya usa la base independiente, y los espacios y archivos, que todavía permanecen en la base oficial.
