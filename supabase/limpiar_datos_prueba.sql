-- =====================================================================
-- CoopTIC · BORRAR LOS DATOS DE PRUEBA para empezar a usar el sistema con datos reales
--
-- ⚠ Borra para siempre. ANTES: hacer un respaldo (npm run respaldo, ver docs/respaldos.md).
--
-- Borra: préstamos, devoluciones, incidencias, solicitudes, autorizaciones de clase, reposiciones,
--        tareas, actas, las herramientas de prueba y las cuentas de prueba (personas ficticias del seed).
-- Conserva: la estructura, talleres y categorías (se pueden editar en Configuración) y las cuentas
--           de los DNI que se escriban en "conservar".
--
-- Uso: Supabase → SQL Editor → completar "conservar" con el DNI de al menos un administrador
--      real (activo) → Run. Si no hay un administrador real en la lista, no borra nada.
-- =====================================================================
do $$
declare
  conservar text[] := array['DNI_DEL_ADMINISTRADOR'];   -- ej.: array['48382945', '30111222']
begin
  if not exists (select 1 from perfiles where dni = any (conservar) and rol = 'admin' and activo) then
    raise exception 'En "conservar" tiene que estar el DNI de un administrador activo real; si no, nadie podría entrar. No se borró nada.';
  end if;

  delete from devoluciones;
  delete from incidencias;
  update solicitudes_prestamo set prestamo_id = null;
  delete from prestamos;
  delete from solicitudes_prestamo;
  delete from autorizaciones_clase;
  delete from solicitudes_reposicion;
  delete from tareas;
  delete from actas;
  delete from herramientas;
  -- Cuentas de prueba: al borrar la cuenta se borra su perfil
  delete from auth.users where id in (select id from perfiles where not (dni = any (conservar)));

  -- Los números de préstamo vuelven a empezar en 101
  alter table prestamos alter column numero restart with 101;

  raise notice 'Datos de prueba borrados. Quedan % cuenta(s).', (select count(*) from perfiles);
end $$;
