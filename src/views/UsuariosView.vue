<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import Cargando from '../components/Cargando.vue'
import EstadoBadge from '../components/EstadoBadge.vue'
import Modal from '../components/Modal.vue'
import Campo from '../components/Campo.vue'
import { api } from '../services/api'
import { sesion } from '../store/sesion'
import { ejecutar } from '../store/ui'
import { ROLES } from '../services/permisos'
import { coincide } from '../utils/estados'
import * as v from '../utils/validar'

const cargando = ref(true)
const error = ref('')
const usuarios = ref([])
const talleres = ref([])
const filtro = reactive({ texto: '', rol: '', activo: '' })

onMounted(cargar)

async function cargar() {
  cargando.value = true
  error.value = ''
  try {
    const [u, t] = await Promise.all([api.listarUsuarios(), api.listarTalleres()])
    usuarios.value = u
    talleres.value = t
  } catch (e) {
    error.value = e.message
  } finally {
    cargando.value = false
  }
}

const filtrados = computed(() =>
  usuarios.value
    .filter((u) => !filtro.rol || u.rol === filtro.rol)
    .filter((u) => filtro.activo === '' || String(u.activo) === filtro.activo)
    .filter((u) => !filtro.texto || coincide(`${u.nombre} ${u.dni} ${u.curso || ''}`, filtro.texto))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
)

const modal = ref(false)
const form = reactive({})
const errores = ref({})
const guardando = ref(false)

function abrir(u = null) {
  Object.assign(form, u
    ? { ...u, cursosTexto: (u.cursos || []).join(', ') }
    : { id: null, nombre: '', dni: '', rol: 'alumno', curso: '', cursosTexto: '', taller_id: '', activo: true })
  form.contrasena = ''
  form.contrasena2 = ''
  errores.value = {}
  modal.value = true
}

// Contraseña: mínimo 8 caracteres y repetida igual (la usa la persona para ingresar con su DNI)
function erroresContrasena(clave, repetida) {
  return {
    contrasena: [v.obligatorio(clave, 'La contraseña'), v.largo(clave, { min: 8, max: 72, nombre: 'La contraseña' })],
    contrasena2: [clave !== repetida ? 'Las contraseñas no coinciden.' : '']
  }
}

async function guardar() {
  const cursos = form.cursosTexto.split(',').map((c) => c.trim()).filter(Boolean)
  const nuevo = !form.id
  errores.value = v.juntarErrores({
    nombre: [v.obligatorio(form.nombre, 'El nombre'), v.largo(form.nombre, { min: 3, max: 80, nombre: 'El nombre' })],
    dni: [v.dni(form.dni)],
    rol: [v.unoDe(form.rol, Object.keys(ROLES), 'El rol')],
    curso: form.rol === 'alumno' ? [v.obligatorio(form.curso, 'El curso')] : [],
    cursosTexto: form.rol === 'docente' && !cursos.length ? ['Indicá al menos un curso.'] : [],
    ...(nuevo ? erroresContrasena(form.contrasena, form.contrasena2) : {})
  })
  if (Object.keys(errores.value).length) return
  guardando.value = true
  const dni = String(form.dni).trim()
  const datos = {
    id: form.id, nombre: form.nombre.trim(), dni, rol: form.rol, activo: form.activo,
    curso: form.rol === 'alumno' ? form.curso.trim() : null,
    cursos: form.rol === 'docente' ? cursos : [],
    taller_id: form.taller_id ? Number(form.taller_id) : null,
    contrasena: nuevo ? form.contrasena : undefined
  }
  const ok = await ejecutar(
    () => api.guardarUsuario(datos),
    nuevo ? `Usuario creado. Ingresa con el DNI ${dni} y la contraseña que le asignaste.` : 'Usuario actualizado.'
  )
  guardando.value = false
  if (ok) {
    modal.value = false
    cargar()
  }
}

// Cambiar la contraseña de alguien que se la olvidó (los correos son ficticios: no hay recuperación por mail)
const modalClave = ref(false)
const clave = reactive({ id: null, nombre: '', contrasena: '', contrasena2: '' })
const erroresClave = ref({})

function abrirClave() {
  Object.assign(clave, { id: form.id, nombre: form.nombre, contrasena: '', contrasena2: '' })
  erroresClave.value = {}
  modal.value = false
  modalClave.value = true
}

async function guardarClave() {
  erroresClave.value = v.juntarErrores(erroresContrasena(clave.contrasena, clave.contrasena2))
  if (Object.keys(erroresClave.value).length) return
  guardando.value = true
  const ok = await ejecutar(() => api.cambiarContrasena(clave.id, clave.contrasena), `Contraseña de ${clave.nombre} actualizada.`)
  guardando.value = false
  if (ok) modalClave.value = false
}
</script>

<template>
  <div>
    <div class="encabezado">
      <div>
        <h1>Usuarios y roles</h1>
        <p>Solo el administrador crea usuarios o cambia roles. Los usuarios no se borran: se desactivan.</p>
      </div>
      <div class="acciones">
        <button class="primario" @click="abrir()">+ Nuevo usuario</button>
      </div>
    </div>

    <div class="aviso info">
      Cada persona ingresa con su <strong>DNI</strong> y la <strong>contraseña inicial</strong> que le asignes acá.
      Si alguien se la olvida, entrá a <em>Editar</em> → <em>Cambiar contraseña</em>.
    </div>

    <div class="filtros">
      <input v-model="filtro.texto" type="search" placeholder="Buscar por nombre, DNI o curso" aria-label="Buscar" />
      <select v-model="filtro.rol" aria-label="Rol">
        <option value="">Todos los roles</option>
        <option v-for="(t, k) in ROLES" :key="k" :value="k">{{ t }}</option>
      </select>
      <select v-model="filtro.activo" aria-label="Estado">
        <option value="">Activos e inactivos</option>
        <option value="true">Activos</option>
        <option value="false">Inactivos</option>
      </select>
    </div>

    <Cargando v-if="cargando" />
    <div v-else-if="error" class="aviso error">{{ error }}</div>
    <div v-else class="tabla-envoltorio">
      <table class="tabla-responsive">
        <thead><tr><th>Nombre</th><th>DNI</th><th>Rol</th><th>Curso(s) / taller</th><th>Estado</th><th>Acción</th></tr></thead>
        <tbody>
          <tr v-for="u in filtrados" :key="u.id" :class="{ inactiva: !u.activo }">
            <td data-label="Nombre">{{ u.nombre }}</td>
            <td data-label="DNI">{{ u.dni }}</td>
            <td data-label="Rol">{{ ROLES[u.rol] }}</td>
            <td data-label="Curso(s) / taller">
              {{ u.curso || (u.cursos || []).join(', ') || talleres.find((t) => t.id === u.taller_id)?.nombre || '—' }}
            </td>
            <td data-label="Estado"><EstadoBadge :estado="u.activo ? 'activo' : 'inactivo'" /></td>
            <td data-label="Acción"><button class="chico" @click="abrir(u)">Editar</button></td>
          </tr>
          <tr v-if="!filtrados.length"><td class="vacio" colspan="6">No hay usuarios con esos filtros.</td></tr>
        </tbody>
      </table>
    </div>

    <Modal v-if="modal" :titulo="form.id ? 'Editar usuario' : 'Nuevo usuario'" @cerrar="modal = false">
      <form class="formulario" novalidate @submit.prevent="guardar">
        <div class="fila-campos">
          <Campo etiqueta="Nombre y apellido" para="u-n" :error="errores.nombre" obligatorio>
            <input id="u-n" v-model="form.nombre" maxlength="80" />
          </Campo>
          <Campo etiqueta="DNI" para="u-d" :error="errores.dni" obligatorio ayuda="Sin puntos">
            <input id="u-d" v-model="form.dni" inputmode="numeric" maxlength="8" />
          </Campo>
        </div>
        <div class="fila-campos">
          <Campo etiqueta="Rol" para="u-r" :error="errores.rol" obligatorio>
            <select id="u-r" v-model="form.rol" :disabled="form.id === sesion.usuario.id">
              <option v-for="(t, k) in ROLES" :key="k" :value="k">{{ t }}</option>
            </select>
          </Campo>
          <Campo v-if="form.rol === 'alumno'" etiqueta="Curso" para="u-c" :error="errores.curso" obligatorio>
            <input id="u-c" v-model="form.curso" maxlength="10" placeholder="Ej.: 5°1" />
          </Campo>
          <Campo v-if="form.rol === 'docente'" etiqueta="Cursos a cargo" para="u-cs" :error="errores.cursosTexto" obligatorio ayuda="Separados por coma">
            <input id="u-cs" v-model="form.cursosTexto" placeholder="5°1, 5°2" />
          </Campo>
          <Campo v-if="form.rol === 'panolero' || form.rol === 'docente'" etiqueta="Taller" para="u-t">
            <select id="u-t" v-model="form.taller_id">
              <option value="">Sin taller fijo</option>
              <option v-for="t in talleres" :key="t.id" :value="t.id">{{ t.nombre }}</option>
            </select>
          </Campo>
        </div>
        <div v-if="!form.id" class="fila-campos">
          <Campo etiqueta="Contraseña inicial" para="u-p" :error="errores.contrasena" obligatorio ayuda="Mínimo 8 caracteres">
            <input id="u-p" v-model="form.contrasena" type="password" autocomplete="new-password" maxlength="72" />
          </Campo>
          <Campo etiqueta="Repetir contraseña" para="u-p2" :error="errores.contrasena2" obligatorio>
            <input id="u-p2" v-model="form.contrasena2" type="password" autocomplete="new-password" maxlength="72" />
          </Campo>
        </div>
        <label style="display: flex; gap: 0.5rem; align-items: center">
          <input v-model="form.activo" type="checkbox" style="width: auto; min-height: auto" :disabled="form.id === sesion.usuario.id" />
          Usuario activo (puede ingresar al sistema)
        </label>
        <div class="acciones">
          <button v-if="form.id" type="button" @click="abrirClave">Cambiar contraseña</button>
          <button type="button" @click="modal = false">Cancelar</button>
          <button class="primario" type="submit" :disabled="guardando">{{ guardando ? 'Guardando…' : (form.id ? 'Guardar' : 'Crear usuario') }}</button>
        </div>
      </form>
    </Modal>

    <Modal v-if="modalClave" :titulo="`Cambiar contraseña · ${clave.nombre}`" @cerrar="modalClave = false">
      <form class="formulario" novalidate @submit.prevent="guardarClave">
        <p class="suave">La persona va a ingresar con su DNI y esta contraseña nueva. La anterior deja de funcionar.</p>
        <div class="fila-campos">
          <Campo etiqueta="Contraseña nueva" para="c-p" :error="erroresClave.contrasena" obligatorio ayuda="Mínimo 8 caracteres">
            <input id="c-p" v-model="clave.contrasena" type="password" autocomplete="new-password" maxlength="72" />
          </Campo>
          <Campo etiqueta="Repetir contraseña" para="c-p2" :error="erroresClave.contrasena2" obligatorio>
            <input id="c-p2" v-model="clave.contrasena2" type="password" autocomplete="new-password" maxlength="72" />
          </Campo>
        </div>
        <div class="acciones">
          <button type="button" @click="modalClave = false">Cancelar</button>
          <button class="primario" type="submit" :disabled="guardando">{{ guardando ? 'Guardando…' : 'Cambiar contraseña' }}</button>
        </div>
      </form>
    </Modal>
  </div>
</template>
