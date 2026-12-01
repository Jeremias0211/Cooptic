-- =====================================================================
-- CoopTIC · MIGRACIÓN "Correcciones de seguridad y alta de usuarios"
-- Se ejecuta UNA VEZ sobre una base que ya está en uso (no borra datos).
-- Supabase → SQL Editor → pegar este archivo completo → Run.
-- Si la base es nueva alcanza con schema.sql, que ya lo incluye.
-- Orden: primero migracion_autorizacion_docente.sql (si nunca se ejecutó) y después esta.
--
-- Qué corrige:
--   1. Zona horaria: "hoy" pasa a ser el día de Argentina (antes, de 21 a 24 h la base ya creía que era mañana).
--   2. Stock: el ajuste de stock no deja cargar más unidades de las que hay en el pañol, y el alta/edición de
--      herramientas se hace en un solo paso. Antes una devolución podía quedar trabada.
--   3. Siempre queda al menos un administrador activo; nadie puede quitarse el rol a sí mismo.
--   4. Permisos más finos en solicitudes (el pañol no modifica datos del pedido, nadie inventa fechas).
--   5. Las cantidades de stock y los perfiles solo se cambian por las vías previstas.
-- =====================================================================

-- ---------- 1. Zona horaria ----------
do $$
begin
  execute format('alter database %I set timezone to %L', current_database(), 'America/Argentina/Buenos_Aires');
end $$;
set timezone to 'America/Argentina/Buenos_Aires';

-- ---------- 2 y 3. Funciones nuevas o corregidas ----------
-- Siempre tiene que quedar al menos un administrador activo, y nadie puede quitarse
-- a sí mismo el rol de administrador ni desactivarse desde la app.
create or replace function proteger_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.rol = 'admin' and old.activo and (new.rol <> 'admin' or not new.activo) then
    if auth.uid() = old.id then
      raise exception 'No podés quitarte el rol de administrador ni desactivarte.';
    end if;
    perform 1 from perfiles where rol = 'admin' and activo for update; -- evita que dos admins se saquen el rol a la vez
    if not exists (select 1 from perfiles where rol = 'admin' and activo and id <> old.id) then
      raise exception 'Tiene que quedar al menos un administrador activo.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists perfiles_proteger_admin on perfiles;
create trigger perfiles_proteger_admin before update on perfiles
  for each row execute function proteger_admin();

-- Unidades que están FUERA del stock disponible por un motivo registrado:
-- prestadas (préstamos activos) + rotas o perdidas sin resolver (incidencias abiertas).
-- Regla que se mantiene siempre: disponible + fuera_de_stock <= total.
create or replace function unidades_fuera(p_herramienta bigint) returns int
language sql stable security definer set search_path = public as $$
  select (select coalesce(sum(cantidad), 0) from prestamos where herramienta_id = p_herramienta and estado = 'activo')
       + (select coalesce(sum(cantidad), 0) from incidencias where herramienta_id = p_herramienta and estado = 'abierta')
$$;

-- El pañolero solo puede tocar stock disponible y estado (no código, nombre ni total).
-- No deja poner más disponibles que las que realmente están en el pañol: si no, al
-- devolverse lo prestado el stock superaría el total y la devolución quedaría trabada.
create or replace function ajustar_stock(p_herramienta bigint, p_disponible int, p_estado text) returns void
language plpgsql security definer set search_path = public as $$
declare
  h herramientas%rowtype;
  v_fuera int;
begin
  perform exigir_rol('admin', 'panolero');
  select * into h from herramientas where id = p_herramienta and activo for update;
  if not found then raise exception 'La herramienta no existe o está dada de baja.'; end if;
  if p_estado is null or p_estado not in ('bueno', 'regular', 'en_reparacion', 'fuera_de_servicio') then
    raise exception 'Estado no válido.';
  end if;
  v_fuera := unidades_fuera(p_herramienta);
  if p_disponible is null or p_disponible < 0 or p_disponible > h.cantidad_total - v_fuera then
    raise exception 'La cantidad disponible debe estar entre 0 y % (de % en total, % están prestadas o con rotura/pérdida sin resolver).',
      greatest(h.cantidad_total - v_fuera, 0), h.cantidad_total, v_fuera;
  end if;
  update herramientas set cantidad_disponible = p_disponible, estado_general = p_estado where id = p_herramienta;
end $$;

-- Alta y modificación de herramientas (solo admin), en un solo paso y con la fila bloqueada:
-- si alguien presta mientras el admin edita, no se pisan los números.
-- Al editar se conserva lo que está fuera del pañol y se recalcula la cantidad disponible.
create or replace function guardar_herramienta(
  p_id bigint, p_codigo text, p_nombre text, p_tipo text, p_categoria bigint, p_taller bigint,
  p_total int, p_minimo int, p_estado text, p_ubicacion text
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  h herramientas%rowtype;
  v_fuera int;
  v_id bigint;
begin
  perform exigir_rol('admin');
  if p_total is null or p_total < 1 then raise exception 'La cantidad total debe ser al menos 1.'; end if;

  if p_id is null then
    insert into herramientas (codigo, nombre, tipo, categoria_id, taller_id, cantidad_total, cantidad_disponible, stock_minimo, estado_general, ubicacion)
    values (p_codigo, p_nombre, coalesce(p_tipo, 'herramienta'), p_categoria, p_taller, p_total, p_total,
            coalesce(p_minimo, 1), coalesce(p_estado, 'bueno'), nullif(trim(p_ubicacion), ''))
    returning id into v_id;
    return v_id;
  end if;

  select * into h from herramientas where id = p_id for update;
  if not found then raise exception 'La herramienta no existe.'; end if;
  v_fuera := h.cantidad_total - h.cantidad_disponible;
  if p_total < v_fuera then
    raise exception 'No se puede bajar el total a menos de % (unidades prestadas o fuera de stock).', v_fuera;
  end if;
  update herramientas
  set codigo = p_codigo, nombre = p_nombre, tipo = coalesce(p_tipo, 'herramienta'), categoria_id = p_categoria,
      taller_id = p_taller, cantidad_total = p_total, cantidad_disponible = p_total - v_fuera,
      stock_minimo = coalesce(p_minimo, 1), estado_general = coalesce(p_estado, 'bueno'), ubicacion = nullif(trim(p_ubicacion), '')
  where id = p_id;
  return p_id;
end $$;

-- El alumno solo puede CANCELAR su solicitud: si intenta cambiar otro dato, se rechaza.
-- El pañolero solo puede cambiar estado, respuesta y préstamo vinculado (atender o rechazar),
-- no la herramienta, la cantidad ni quién la pidió.
create or replace function proteger_solicitud_alumno() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_rol text := mi_rol();
  v_libres text[] := array['estado', 'respuesta', 'prestamo_id'];
begin
  if v_rol = 'alumno' and (to_jsonb(new) - 'estado') <> (to_jsonb(old) - 'estado') then
    raise exception 'Solo podés cancelar tu solicitud, no modificarla.';
  end if;
  if v_rol = 'panolero' and (to_jsonb(new) - v_libres) <> (to_jsonb(old) - v_libres) then
    raise exception 'El pañol solo puede atender o rechazar la solicitud, no modificar sus datos.';
  end if;
  return new;
end $$;

drop trigger if exists solicitud_alumno_solo_cancela on solicitudes_prestamo;
create trigger solicitud_alumno_solo_cancela before update on solicitudes_prestamo
  for each row execute function proteger_solicitud_alumno();

-- ---------- Permisos de ejecución ----------
revoke execute on function guardar_herramienta, unidades_fuera, proteger_admin from anon, public;
grant execute on function guardar_herramienta, ajustar_stock to authenticated;
revoke execute on function proteger_admin, unidades_fuera, proteger_solicitud_alumno from authenticated;

-- ---------- 5. Permisos por columna ----------
drop policy if exists "herramientas: admin crea" on herramientas;
revoke insert, update on herramientas from anon, authenticated;
grant update (activo) on herramientas to authenticated;
revoke insert, update on perfiles from anon, authenticated;
grant update (nombre, dni, rol, curso, cursos, taller_id, activo) on perfiles to authenticated;

-- ---------- 4. Políticas de solicitudes ----------
drop policy if exists "solicitudes: docente crea" on solicitudes_prestamo;
create policy "solicitudes: docente crea" on solicitudes_prestamo for insert to authenticated with check (
  mi_rol() = 'docente' and docente_id = auth.uid() and alumno_id is null and estado = 'pendiente'
  and fecha = current_date and fecha_clase >= current_date and prestamo_id is null
);
drop policy if exists "solicitudes: alumno pide" on solicitudes_prestamo;
create policy "solicitudes: alumno pide" on solicitudes_prestamo for insert to authenticated with check (
  mi_rol() = 'alumno' and alumno_id = auth.uid() and estado = 'esperando_autorizacion'
  and curso = mi_curso() and es_docente_del_curso(docente_id, curso) and fecha = current_date
  and cantidad <= (select h.cantidad_total from herramientas h where h.id = herramienta_id and h.activo)
  and autorizado_por is null and fecha_autorizacion is null and vence is null and codigo_retiro is null
  and cantidad_autorizada is null and prestamo_id is null and respuesta is null and fecha_limite is null
);

-- =====================================================================
-- 7. ZONA HORARIA DE LAS FUNCIONES
-- Cada función trabaja con el día de Argentina aunque la conexión venga en UTC.
-- =====================================================================
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as firma
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.proname = any (array[
      'mi_rol', 'mis_cursos', 'exigir_rol', 'mi_curso', 'es_docente_del_curso', 'listar_docentes', 'crear_perfil',
      'proteger_admin', 'registrar_prestamo', 'registrar_devolucion', 'cancelar_prestamo', 'registrar_incidencia',
      'resolver_incidencia', 'unidades_fuera', 'ajustar_stock', 'guardar_herramienta', 'actualizar_reposicion',
      'generar_codigo_retiro', 'autorizar_solicitud', 'rechazar_solicitud', 'crear_autorizacion_clase',
      'cancelar_autorizacion_clase', 'proteger_solicitud_alumno', 'kpi_mes'])
  loop
    execute format('alter function %s set timezone to %L', f.firma, 'America/Argentina/Buenos_Aires');
  end loop;
end $$;

-- ---------- Control (opcional) ----------
-- Herramientas cuyo stock quedó inconsistente por ajustes anteriores. Si aparece alguna,
-- corregir su "disponible" desde Inventario → Ajustar stock antes de registrar devoluciones.
select h.codigo, h.nombre, h.cantidad_total, h.cantidad_disponible, unidades_fuera(h.id) as fuera_de_stock
from herramientas h
where h.cantidad_disponible + unidades_fuera(h.id) > h.cantidad_total;
