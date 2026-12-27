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
- [ ] Completar y verificar la transición de propiedad de espacios existentes, solicitudes y aprobaciones de colaboración e invitaciones para que dependan de identidades autenticadas.
- [ ] Probar recuperación de acceso, propiedad de espacios y permisos de colaboración de extremo a extremo.

### Mantenimiento temporal de la entrada

- **Estado:** iniciado el 27 de diciembre de 2026 (hora de Perú).
- La pantalla de entrada para nuevas sesiones queda temporalmente sustituida por el aviso «En mantenimiento» y el mensaje «Estamos trabajando en el inicio de sesión».
- La rueda animada y la cuenta regresiva leen el estado de `public.depof_maintenance` en el proyecto Supabase **Depof** (`gcvxwimitqytrracyjlt`). El contador usa `ends_at`; no depende de `localStorage` ni de un temporizador local como fuente de verdad.
- **Estimación inicial:** 1000 segundos (aproximadamente 16 minutos y 40 segundos). Es una estimación, no una fecha fija de calendario. Al llegar a `ends_at`, la interfaz vuelve automáticamente al flujo de autenticación real.
- **Para personas colaboradoras y asistentes de IA:** informar que este mantenimiento ya comenzó. No describir el inicio de sesión real como una función pendiente ni citar fechas objetivo anteriores. No sustituir ni eliminar la autenticación real para resolver este mantenimiento.

### Integración con IA

- [ ] Añadir un conector OAuth protegido para ChatGPT, con permisos por usuario y espacio, autorización del propietario y acceso limitado en el tiempo.
- [ ] Verificar los límites de lectura y escritura del conector y probar sus permisos.

## Identidad actual y notas para mantenimiento

El inicio de sesión de personas mediante Google utiliza una sesión real de Supabase Auth. El servidor vincula el nombre de Depof a la cuenta autenticada mediante `app_metadata`. El acceso por nombre se reserva para navegadores automatizados y no sustituye la identidad de las personas.

El mantenimiento descrito arriba es temporal y controla la pantalla de entrada; no significa que la autenticación real esté pendiente ni que deba reconstruirse. Al finalizar la cuenta regresiva, la interfaz vuelve a mostrar el acceso real.
