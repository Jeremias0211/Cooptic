# Copias de seguridad y recuperación

El código está en GitHub, pero **los datos** (préstamos, inventario, cuentas) viven solo en Supabase.
Este procedimiento los respalda y permite recuperarlos en otro proyecto si se pierde el original.

## Qué se respalda

Un archivo JSON con:

- las 12 tablas del sistema (talleres, categorías, perfiles, herramientas, préstamos, devoluciones,
  incidencias, solicitudes, autorizaciones de clase, reposiciones, tareas y actas);
- las cuentas de Supabase Auth (`auth.users` y `auth.identities`), con la contraseña cifrada, para que
  cada persona pueda seguir entrando con su DNI y su contraseña después de una recuperación.

El archivo contiene **DNI y nombres**: se guarda en `respaldos/` (excluido de Git) y en una carpeta
compartida del grupo, **nunca en GitHub** (el repositorio es público).

## Preparación (una sola vez)

1. Copiar `.env.respaldo.example` como `.env.respaldo`.
2. En Supabase → proyecto → **Connect** → *Session pooler* → copiar la URI y reemplazar `[YOUR-PASSWORD]`
   por la contraseña de la base (Project Settings → Database). Pegarla en `SUPABASE_DB_URL`.
3. `npm install` (instala el cliente de PostgreSQL que usa el script).

## Hacer un respaldo

```
npm run respaldo
```

Crea `respaldos/cooptic-AAAA-MM-DD.json` y muestra cuántas filas guardó de cada tabla.

**Cuándo:** una vez por semana y siempre antes de ejecutar una migración o de borrar datos.
**Cuántos se conservan:** las últimas 4 copias semanales y una por mes.
**Responsables:** la comisión de Desarrollo hace la copia; Documentación y Comunicación anota la fecha.

## Recuperar (o probar la recuperación)

La restauración se hace en un proyecto de Supabase **nuevo**, nunca sobre la base en uso:

1. Crear un proyecto nuevo en Supabase y ejecutar `supabase/schema.sql` en el SQL Editor.
2. Poner su URI en `DESTINO_DB_URL` dentro de `.env.respaldo`.
3. Ejecutar:

   ```
   npm run restaurar -- respaldos/cooptic-AAAA-MM-DD.json --confirmar
   ```

4. Publicar la función `admin-usuarios` en el proyecto nuevo y apuntar la aplicación (`.env` o Render) a él.

El script se niega a restaurar si la base de destino ya tiene préstamos o si es la misma que se respalda.

## Prueba realizada

El 01/12/2026 se probó el ciclo completo en una base PostgreSQL local con el entorno de Supabase simulado:
respaldo de los datos de prueba (35 préstamos, 12 cuentas) y restauración en una base nueva.
Resultado: las 14 tablas quedaron con la misma cantidad de filas; perfiles, stock, préstamos, el vínculo
entre solicitudes y préstamos y las contraseñas cifradas coincidieron; después de restaurar, un préstamo
nuevo tomó el número siguiente (135 → 136); y el script rechazó restaurar sobre una base con datos.
Falta repetir la prueba con un respaldo real en un proyecto de Supabase de prueba.
