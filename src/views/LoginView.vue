<script setup>
import { ref, reactive } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import Campo from '../components/Campo.vue'
import { ingresar } from '../store/sesion'
import * as v from '../utils/validar'

const router = useRouter()
const ruta = useRoute()
const form = reactive({ usuario: '', contrasena: '' })
const errores = ref({})
const errorGeneral = ref('')
const enviando = ref(false)

function validar() {
  const u = form.usuario.trim()
  errores.value = v.juntarErrores({
    usuario: [v.obligatorio(u, 'El usuario'), u.includes('@') ? '' : v.dni(u)],
    contrasena: [v.obligatorio(form.contrasena, 'La contraseña'), v.largo(form.contrasena, { min: 6, nombre: 'La contraseña' })]
  })
  return Object.keys(errores.value).length === 0
}

async function enviar() {
  errorGeneral.value = ''
  if (!validar()) return
  enviando.value = true
  try {
    await ingresar(form.usuario, form.contrasena)
    router.push(ruta.query.volver || '/panel')
  } catch (e) {
    errorGeneral.value = e.message
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="login">
    <section class="tarjeta">
      <div class="logo">
        <strong>CoopTIC</strong>
        <span>Pañol de los talleres</span>
      </div>
      <h1>Iniciar sesión</h1>

      <div v-if="errorGeneral" class="aviso error" role="alert">{{ errorGeneral }}</div>

      <form class="formulario" novalidate @submit.prevent="enviar">
        <Campo etiqueta="Usuario o DNI" para="usuario" :error="errores.usuario" obligatorio ayuda="DNI sin puntos (o correo electrónico)">
          <input id="usuario" v-model="form.usuario" autocomplete="username" inputmode="numeric" placeholder="Ej.: 25333444" />
        </Campo>
        <Campo etiqueta="Contraseña" para="contrasena" :error="errores.contrasena" obligatorio>
          <input id="contrasena" v-model="form.contrasena" type="password" autocomplete="current-password" />
        </Campo>
        <button class="primario" type="submit" :disabled="enviando">{{ enviando ? 'Ingresando…' : 'Ingresar' }}</button>
      </form>
      <p class="suave">¿No tenés cuenta o te olvidaste la contraseña? Pedísela al administrador del pañol.</p>
    </section>
  </div>
</template>

<style scoped>
.login { max-width: 460px; margin: 1.5rem auto; }
.logo { display: flex; flex-direction: column; align-items: center; padding: 0.75rem; margin-bottom: 1rem; background: var(--primario-claro); border-radius: var(--radio); }
.logo strong { font-size: 1.4rem; color: var(--primario-oscuro); }
</style>
