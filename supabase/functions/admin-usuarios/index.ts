// =====================================================================
// CoopTIC · Función "admin-usuarios" (Supabase Edge Function)
//
// Crear cuentas y cambiar contraseñas necesita la clave service_role, que NUNCA puede
// estar en la página. Por eso esto corre en el servidor de Supabase: la clave la pone
// Supabase como variable de entorno y no sale de ahí.
//
// Antes de hacer nada se controla que quien llama tenga sesión iniciada y sea un
// ADMINISTRADOR ACTIVO. Cualquier otro rol recibe "sin permiso".
//
// Acciones (POST con JSON):
//   { accion: 'crear', nombre, dni, contrasena, rol, curso?, cursos?, taller_id?, activo? }
//   { accion: 'cambiar_contrasena', id, contrasena }
//
// Publicar:  supabase functions deploy admin-usuarios --no-verify-jwt
// (--no-verify-jwt porque la sesión se verifica acá adentro, con getUser).
// =====================================================================
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

const ROLES = ['admin', 'panolero', 'docente', 'alumno']
const DOMINIO = Deno.env.get('DOMINIO_DNI') ?? 'cooptic.escuela' // igual que VITE_DOMINIO_DNI

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
}

function responder(cuerpo: unknown, estado = 200) {
  return new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...cors, 'Content-Type': 'application/json' } })
}
const falla = (mensaje: string, estado = 400) => responder({ error: mensaje }, estado)

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

function validarContrasena(c: unknown): string {
  if (typeof c !== 'string' || c.length < 8) return 'La contraseña debe tener al menos 8 caracteres.'
  if (c.length > 72) return 'La contraseña no puede superar 72 caracteres.'
  return ''
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return falla('Método no permitido.', 405)

  const servicio = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false }
  })

  // 1. ¿Quién llama? Tiene que ser un administrador activo.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return falla('Tenés que iniciar sesión.', 401)
  const { data: quien, error: errorSesion } = await servicio.auth.getUser(token)
  if (errorSesion || !quien?.user) return falla('Tu sesión expiró. Volvé a ingresar.', 401)
  const { data: yo } = await servicio.from('perfiles').select('rol, activo').eq('id', quien.user.id).maybeSingle()
  if (!yo || yo.rol !== 'admin' || !yo.activo) return falla('Solo un administrador puede gestionar cuentas.', 403)

  let cuerpo: Record<string, unknown>
  try {
    cuerpo = await req.json()
  } catch {
    return falla('Datos inválidos.')
  }

  try {
    if (cuerpo.accion === 'crear') return await crear(servicio, cuerpo)
    if (cuerpo.accion === 'cambiar_contrasena') return await cambiarContrasena(servicio, cuerpo)
    return falla('Acción no válida.')
  } catch (e) {
    console.error(e)
    return falla('No se pudo completar la operación. Probá de nuevo.', 500)
  }
})

// 2. Alta de una cuenta nueva: se ingresa con DNI + contraseña.
async function crear(servicio: SupabaseClient, d: Record<string, unknown>) {
  const nombre = texto(d.nombre)
  const dni = texto(d.dni)
  const rol = texto(d.rol)
  const curso = texto(d.curso)
  const cursos = Array.isArray(d.cursos) ? d.cursos.map(texto).filter(Boolean) : []
  const tallerId = d.taller_id ? Number(d.taller_id) : null

  if (nombre.length < 3 || nombre.length > 80) return falla('El nombre debe tener entre 3 y 80 caracteres.')
  if (!/^\d{7,8}$/.test(dni)) return falla('El DNI debe tener 7 u 8 números, sin puntos.')
  if (!ROLES.includes(rol)) return falla('El rol no es válido.')
  if (rol === 'alumno' && (!curso || curso.length > 10)) return falla('Indicá el curso del alumno.')
  if (rol === 'docente' && !cursos.length) return falla('Indicá al menos un curso a cargo del docente.')
  if (tallerId !== null && !Number.isInteger(tallerId)) return falla('El taller no es válido.')
  const errorClave = validarContrasena(d.contrasena)
  if (errorClave) return falla(errorClave)

  const { data: repetido } = await servicio.from('perfiles').select('id').eq('dni', dni).maybeSingle()
  if (repetido) return falla('Ya existe un usuario con ese DNI.', 409)

  const { data: creado, error } = await servicio.auth.admin.createUser({
    email: `${dni}@${DOMINIO}`,
    password: d.contrasena as string,
    email_confirm: true, // el correo es ficticio (DNI@dominio): no se manda verificación
    user_metadata: { nombre }
  })
  if (error || !creado?.user) {
    if (/already|registered|exists/i.test(error?.message ?? '')) return falla('Ya existe una cuenta con ese DNI.', 409)
    return falla(`No se pudo crear la cuenta: ${error?.message ?? 'error desconocido'}.`, 500)
  }

  // El trigger crear_perfil ya creó el perfil como alumno inactivo: se completa con los datos del formulario.
  const { error: errorPerfil } = await servicio.from('perfiles').update({
    nombre, dni, rol,
    curso: rol === 'alumno' ? curso : null,
    cursos: rol === 'docente' ? cursos : [],
    taller_id: rol === 'panolero' || rol === 'docente' ? tallerId : null,
    activo: d.activo !== false
  }).eq('id', creado.user.id)

  if (errorPerfil) {
    // Se deshace la cuenta recién creada para no dejar una a medias
    await servicio.auth.admin.deleteUser(creado.user.id)
    return falla(`No se pudo guardar el perfil: ${errorPerfil.message}.`, 500)
  }
  return responder({ id: creado.user.id })
}

// 3. El admin le pone una contraseña nueva a alguien que se la olvidó
//    (los correos DNI@dominio son ficticios: no se puede recuperar por mail).
async function cambiarContrasena(servicio: SupabaseClient, d: Record<string, unknown>) {
  const id = texto(d.id)
  const errorClave = validarContrasena(d.contrasena)
  if (errorClave) return falla(errorClave)
  const { data: perfil } = await servicio.from('perfiles').select('id').eq('id', id).maybeSingle()
  if (!perfil) return falla('El usuario no existe.', 404)
  const { error } = await servicio.auth.admin.updateUserById(id, { password: d.contrasena as string })
  if (error) return falla(`No se pudo cambiar la contraseña: ${error.message}.`, 500)
  return responder({ ok: true })
}
