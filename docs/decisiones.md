# Decisiones de diseño · Etapa 6

Respuesta a cada punto de la consigna "Diseño del sistema".

## 1. Funciones indispensables de la primera versión

Se tomaron las historias de usuario de la Parte 3 y el recorrido de los wireframes
(ingresar → panel → nuevo préstamo → registrar devolución):

- Registrar préstamo con persona, elemento, cantidad, fecha límite y estado al prestar.
- Registrar devolución con estado (bueno, dañado, perdido); el stock se actualiza solo.
- Alumno: ver sus préstamos pendientes y fecha límite.
- Docente: consultar disponibilidad antes de la clase y solicitar herramientas.
- Administrador: alta de herramientas con categoría y cantidad; reporte de más prestadas y stock bajo.

Se agregaron, porque los piden las otras actividades: incidencias y reposición (Parte 3, tabla de datos),
reportes (Parte 4, investigación), tablero de KPI y tareas de las comisiones (Actividad KPI)
y actas de reuniones (Reglamento, Capítulo VI).

## 2 y 3. Proyecto y pantallas

Proyecto Vue 3 + Vite + Vue Router, sin TypeScript ni Pinia. Organización en `views/`,
`components/`, `services/`, `store/`, `utils/` y `data/` (ver README). Las pantallas siguen el
recorrido de los wireframes: el pañolero entra, ve activos y vencidos en el panel, toca
"Nuevo préstamo" y luego "Devolución".

## 4. Navegación y roles

Cada ruta declara el permiso que necesita (`router/index.js`) y el menú muestra solo las secciones
del rol (`services/permisos.js`). Cada persona ingresa con su DNI y contraseña; la cuenta y el rol
los define el administrador. Los mismos permisos se aplican en la base de datos (RLS, punto 15).

## 5. Formularios y validación

`utils/validar.js` controla campos obligatorios, formatos (DNI de 7-8 números, código `H-001`,
código de integrante `I-01`) y valores permitidos (cantidad entre 1 y lo disponible, fecha de
devolución no anterior a hoy y máximo 60 días, estados de una lista). Los errores aparecen debajo
de cada campo. La base de datos repite estas reglas con `check` y en las funciones SQL.

## 6. Datos de prueba

La aplicación ya no tiene modo demo: siempre trabaja con la base real. `supabase/seed.sql` carga
personas y movimientos ficticios y se usa **solo en un proyecto de Supabase de pruebas**, nunca en el de la escuela.

## 7. Celular y computadora

Diseño adaptable: menú desplegable en celular, tablas que se transforman en tarjetas,
formularios a una columna, botones de al menos 42 px de alto y estados siempre con texto
(no solo color).

## 8. Registro, consulta, modificación y cancelación

| Registro | Alta | Modificación | Eliminación |
|---|---|---|---|
| Préstamos | ✔ | devolución | **Cancelación** con motivo (no se borra: historial confiable) |
| Herramientas | ✔ | ✔ | **Baja lógica** (`activo = false`), conserva su historial |
| Usuarios | ✔ | rol, curso, activo | **Desactivar** |
| Talleres y categorías | ✔ | ✔ | Desactivar |
| Solicitudes | ✔ | atender / rechazar | Cancelar |
| Pedidos de alumnos | ✔ (alumno) | autorizar / rechazar (docente), entregar (pañol) | Cancelar (alumno) |
| Autorizaciones de clase | ✔ (docente) | — | Cancelar |
| Incidencias | ✔ | resolver | no se borran |
| Tareas y actas | ✔ | ✔ | tareas: cancelar |

En la base de datos no existe ninguna política de DELETE, así que nada se puede borrar desde la app.

## 9. Búsquedas, filtros y estados

Búsqueda por texto (ignora tildes y mayúsculas) y filtros por estado, curso, categoría, taller,
disponibilidad, tipo, comisión y período. Estados: préstamo activo/vencido/devuelto/cancelado
("vencido" se calcula comparando la fecha límite con hoy), stock disponible/bajo/sin stock,
solicitudes pendiente/atendida/rechazada/cancelada, pedidos de alumnos esperando autorización/autorizada/retirada/rechazada/vencida/cancelada ("vencida" se calcula: pasaron 48 h desde la autorización), reposición pendiente/aprobada/recibida/rechazada,
incidencia abierta/resuelta, tarea pendiente/atrasada/completada/cancelada.

## 10. Qué se conserva y qué se comparte

- **Se conserva y se comparte entre usuarios y dispositivos:** inventario, préstamos, devoluciones,
  incidencias, solicitudes, reposiciones, usuarios, tareas y actas. El pañolero registra desde una
  computadora y el alumno consulta desde su celular: todos deben ver lo mismo.
- **Solo en el dispositivo:** la sesión iniciada (token de Supabase en el navegador).
- **No se guarda:** filtros y búsquedas de las pantallas.

## 11. ¿Hace falta backend?

Sí. Varios usuarios en distintos dispositivos comparten los mismos datos, las contraseñas deben
guardarse cifradas y los permisos deben aplicarse aunque alguien modifique la página.
Se usa **Supabase** como backend (PostgreSQL + Auth + políticas RLS), sin programar un servidor propio.
La única pieza que corre fuera de la base es la función `admin-usuarios` (Supabase Edge Function),
porque crear cuentas necesita la clave de administración y esa clave no puede estar en la página.

Al principio existía un modo demo sin backend (datos en `localStorage`). Se quitó porque los datos
quedaban solo en un navegador, no había contraseñas y los permisos dependían del código del cliente.

## 12. Tablas, claves y relaciones

- `talleres` (1) → (N) `herramientas`, `perfiles`
- `categorias` (1) → (N) `herramientas`
- `perfiles` (id = `auth.users.id`) (1) → (N) `prestamos` como persona y como pañolero
- `herramientas` (1) → (N) `prestamos`, `incidencias`, `solicitudes_prestamo`, `solicitudes_reposicion`
- `prestamos` (1) → (0..1) `devoluciones` (`prestamo_id` único)
- `prestamos` (1) → (N) `incidencias`
- `solicitudes_prestamo` (1) ↔ (0..1) `prestamos` (cuando se atiende o se retira)
- `solicitudes_prestamo.alumno_id` → `perfiles`: pedido de un alumno (vacío = pedido de docente); `autorizado_por` → docente que respondió
- `autorizaciones_clase` (1) → (N) `prestamos` (`autorizacion_clase_id`; un retiro por alumno)
- `tareas` y `actas` son independientes (usan códigos I-01 en lugar de nombres)

Claves primarias numéricas autoincrementales; `perfiles` usa el UUID de la cuenta.
Únicos: código de herramienta, DNI, número de préstamo, nombre de taller y de categoría.

## 13. Script SQL

`supabase/schema.sql` crea todo en una base nueva; si la base ya tiene usuarios o herramientas se detiene
sin borrar nada. Las bases en uso se actualizan con los archivos `migracion_*.sql`, que no borran datos.
`supabase/seed.sql` carga los registros simulados (solo en un proyecto de pruebas).

La base fija la zona horaria de Argentina: sin eso, de 21 a 24 h "hoy" ya era el día siguiente (UTC)
y fallaban las autorizaciones de clase y las fechas de devolución.

## 14. Conexión con Supabase

Las vistas usan `services/api.js`, que expone las consultas de `supabaseApi.js`. Las operaciones que
mueven stock (prestar, devolver, cancelar, registrar o resolver incidencias, recibir reposición, ajustar
stock, alta y edición de herramientas) son funciones SQL llamadas con `supabase.rpc()`: se ejecutan
completas o no se ejecutan, y bloquean la fila para que dos pañoleros no presten la última unidad a la vez.
Las cantidades de stock no se pueden modificar con un update directo (permisos por columna), y el ajuste
manual no deja cargar más unidades de las que hay en el pañol: así una devolución nunca queda trabada.

## 15. Autenticación y permisos sobre los datos

Supabase Auth con correo `DNI@dominio` y contraseña. Toda cuenta nueva nace como **alumno inactivo**
y el administrador la activa y le asigna rol (nadie puede darse permisos a sí mismo).
Las políticas RLS repiten la tabla "quién consulta / quién modifica" de la Parte 3:
el alumno solo lee sus préstamos, el docente los de sus cursos, el pañolero opera préstamos pero no
resuelve incidencias ni cambia roles, y solo el administrador modifica usuarios, herramientas y configuración.
El KPI se calcula con una función que devuelve solo cantidades, sin datos personales.

Crear cuentas nuevas requiere la clave `service_role`, que no puede estar en el cliente. Por eso el alta
la hace la función del servidor `admin-usuarios`: verifica la sesión, controla que quien llama sea un
**administrador activo** y recién ahí crea la cuenta (DNI + contraseña inicial) con su rol. La misma función
permite al admin cambiar la contraseña de alguien que se la olvidó. El registro público está desactivado.
Un trigger impide que el administrador se quite su propio rol o que la escuela se quede sin ningún admin activo.

## 16. Mensajes y seguridad

Cada pantalla muestra "Cargando…", los botones cambian a "Guardando…", hay confirmación antes de
acciones importantes (dar de baja, cancelar, registrar rotura) y avisos de éxito o error en español.
En el código y en la documentación solo aparecen la URL y la clave pública (anon), que se cargan
desde `.env` (excluido del repositorio con `.gitignore`). No hay contraseñas ni claves de administración.
