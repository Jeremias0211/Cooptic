// Lógica de respaldo y restauración de CoopTIC.
// Recibe una función query(sql, params) => filas, así sirve igual con la base real (pg)
// y con una base de prueba local. Ver docs/respaldos.md.

// Orden en que se restauran (respeta las claves foráneas)
export const TABLAS = [
  'talleres', 'categorias', 'perfiles', 'herramientas', 'autorizaciones_clase',
  'solicitudes_prestamo', 'prestamos', 'devoluciones', 'incidencias',
  'solicitudes_reposicion', 'tareas', 'actas'
]
// Cuentas de Supabase Auth: sin ellas nadie podría volver a iniciar sesión
export const TABLAS_AUTH = ['users', 'identities']

const id = (s) => '"' + s.replace(/"/g, '""') + '"'

// Columnas que se pueden escribir (sin las calculadas por la base)
async function columnas(query, esquema, tabla) {
  const filas = await query(
    `select column_name from information_schema.columns
     where table_schema = $1 and table_name = $2 and is_generated = 'NEVER'
     order by ordinal_position`, [esquema, tabla])
  return filas.map((f) => f.column_name)
}

async function existe(query, esquema, tabla) {
  const [f] = await query('select to_regclass($1) is not null as hay', [`${esquema}.${tabla}`])
  return f.hay
}

export async function exportar(query) {
  const respaldo = { formato: 'cooptic-respaldo-1', fecha: new Date().toISOString(), auth: {}, public: {} }
  for (const t of TABLAS_AUTH) {
    if (!(await existe(query, 'auth', t))) continue
    const cols = await columnas(query, 'auth', t)
    const [f] = await query(`select coalesce(json_agg(x), '[]'::json) as datos from (select ${cols.map(id).join(', ')} from auth.${id(t)}) x`)
    respaldo.auth[t] = typeof f.datos === 'string' ? JSON.parse(f.datos) : f.datos
  }
  for (const t of TABLAS) {
    const [f] = await query(`select coalesce(json_agg(x order by x.id), '[]'::json) as datos from public.${id(t)} x`)
    respaldo.public[t] = typeof f.datos === 'string' ? JSON.parse(f.datos) : f.datos
  }
  return respaldo
}

export function resumen(respaldo) {
  const r = {}
  for (const [t, filas] of Object.entries(respaldo.auth)) r['auth.' + t] = filas.length
  for (const [t, filas] of Object.entries(respaldo.public)) r[t] = filas.length
  return r
}

async function insertar(query, esquema, tabla, filas, { conflicto } = {}) {
  if (!filas || !filas.length) return 0
  const cols = (await columnas(query, esquema, tabla)).filter((c) => c in filas[0])
  const lista = cols.map(id).join(', ')
  let sql = `insert into ${esquema}.${id(tabla)} (${lista}) overriding system value
             select ${lista} from json_populate_recordset(null::${esquema}.${id(tabla)}, $1::json)`
  if (conflicto) {
    const resto = cols.filter((c) => c !== conflicto)
    sql += ` on conflict (${id(conflicto)}) do update set ${resto.map((c) => `${id(c)} = excluded.${id(c)}`).join(', ')}`
  }
  await query(sql, [JSON.stringify(filas)])
  return filas.length
}

// Restaura en una base NUEVA donde ya se ejecutó schema.sql.
export async function restaurar(query, respaldo) {
  if (respaldo.formato !== 'cooptic-respaldo-1') throw new Error('El archivo no es un respaldo de CoopTIC.')
  const [{ n }] = await query('select count(*)::int as n from public.prestamos')
  if (n > 0) throw new Error('La base de destino ya tiene préstamos: la restauración solo se hace en una base nueva.')

  await query('begin')
  try {
    // 1. Cuentas (el trigger crea un perfil vacío por cada una; después se completa con el respaldo)
    for (const t of TABLAS_AUTH) {
      if (respaldo.auth[t] && (await existe(query, 'auth', t))) await insertar(query, 'auth', t, respaldo.auth[t])
    }
    // 2. Tablas propias. solicitudes_prestamo y prestamos se apuntan entre sí:
    //    primero van las solicitudes sin préstamo y al final se completa el vínculo.
    for (const t of TABLAS) {
      let filas = respaldo.public[t]
      if (t === 'solicitudes_prestamo') filas = filas.map((f) => ({ ...f, prestamo_id: null }))
      await insertar(query, 'public', t, filas, { conflicto: t === 'perfiles' ? 'id' : undefined })
    }
    const vinculos = respaldo.public.solicitudes_prestamo.filter((f) => f.prestamo_id != null)
    if (vinculos.length) {
      await query(`update public.solicitudes_prestamo s set prestamo_id = x.prestamo_id
                   from json_populate_recordset(null::public.solicitudes_prestamo, $1::json) x
                   where s.id = x.id`, [JSON.stringify(vinculos)])
    }
    // 3. Los contadores siguen desde el último número restaurado
    const contadores = await query(`select table_name, column_name from information_schema.columns
                                    where table_schema = 'public' and is_identity = 'YES'`)
    for (const { table_name: t, column_name: col } of contadores) {
      if (!TABLAS.includes(t)) continue
      const [s] = await query('select pg_get_serial_sequence($1, $2) as seq', [`public.${t}`, col])
      if (!s || !s.seq) continue
      await query(`select setval($1, coalesce((select max(${id(col)}) from public.${id(t)}), 1),
                   (select max(${id(col)}) from public.${id(t)}) is not null)`, [s.seq])
    }
    await query('commit')
  } catch (e) {
    await query('rollback')
    throw e
  }
  return resumen(respaldo)
}
