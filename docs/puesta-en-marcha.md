# Puesta en marcha: de la prueba al uso real

Los cuatro pasos pendientes que figuran en el informe y en la presentación.

## 1. Publicación en Render

La aplicación se publica como **sitio estático** en Render (plan gratuito), con la configuración de `render.yaml`.

1. Entrar a [render.com](https://render.com) con la cuenta de GitHub.
2. **New → Blueprint** → elegir el repositorio `Cooptic` → rama `master`.
3. Completar las dos variables que pide (las mismas del archivo `.env`):
   - `VITE_SUPABASE_URL`: la URL del proyecto de Supabase.
   - `VITE_SUPABASE_ANON_KEY`: la clave **anon / publishable** (nunca la `service_role`).
4. **Apply**. Render ejecuta `npm ci && npm run build` y publica la carpeta `dist`.
   La dirección queda como `https://cooptic.onrender.com` (o parecida).

Cada vez que se sube un cambio a `master`, Render vuelve a publicar solo.

**Importante:** el plan gratuito de Supabase **pausa el proyecto después de 7 días sin uso**. Para evitarlo,
el workflow `.github/workflows/mantener-supabase-activo.yml` hace una consulta liviana cada 3 días.
Para que funcione:

1. En GitHub → Settings → Secrets and variables → Actions → **New repository secret**, crear
   `SUPABASE_ANON_KEY` con la clave pública anon (la misma del `.env`).
2. El workflow tiene que estar en la rama `master` (GitHub solo ejecuta los programados desde la rama principal).
3. Probarlo una vez: pestaña **Actions** → *Mantener Supabase activo* → **Run workflow**.

Si alguna vez falla, GitHub avisa por correo: entrar a supabase.com y tocar *Restore project*.
GitHub desactiva los workflows programados si el repositorio pasa 60 días sin cambios; en ese caso se
vuelven a activar desde la pestaña Actions.

## 2. Prueba en varios dispositivos

Con el sitio publicado, probar al mismo tiempo desde la computadora del pañol y desde celulares:

| Paso | Dispositivo | Qué comprobar |
|---|---|---|
| 1 | Celular del alumno | Pide una herramienta. |
| 2 | Celular del docente | Ve el pedido sin recargar nada más que la pantalla, y lo autoriza. |
| 3 | Celular del alumno | Al recargar, ve el código de retiro. |
| 4 | Computadora del pañol | Busca el código en «Listas para retirar», entrega y el stock baja. |
| 5 | Cualquier dispositivo | Cerrar sesión, volver a entrar: el préstamo sigue ahí. |

Anotar fecha, dispositivos usados y resultado, y adjuntar capturas al informe (sección 11.4).

## 3. Empezar con datos reales

1. **Respaldo** de lo que hay (`npm run respaldo`, ver `docs/respaldos.md`).
2. **Cuenta real de administrador**: crearla y activarla (README, paso 5 de la instalación).
3. **Borrar los datos de prueba**: en el SQL Editor, `supabase/limpiar_datos_prueba.sql`, poniendo en
   `conservar` el DNI del administrador real. Si no hay un administrador real en la lista, no borra nada.
4. **Cuentas reales**: el administrador crea pañoleros, docentes y alumnos desde Usuarios → + Nuevo usuario.
5. **Inventario real**: cargar talleres, plazos y categorías (Configuración) y las herramientas (Inventario).
6. **Usar el sistema un mes completo** y, al cerrar el mes, mirar el tablero de Indicadores: esos son los
   primeros KPI reales. Compararlos con las metas y completar el informe de seguimiento (sección 8.3).

## 4. Copias de seguridad

Procedimiento completo en [`docs/respaldos.md`](respaldos.md): respaldo semanal con `npm run respaldo`,
recuperación en un proyecto nuevo con `npm run restaurar` y la prueba de recuperación ya realizada.
