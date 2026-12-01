import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { hayConfigSupabase } from './services/supabase'
import { iniciarSesionGuardada } from './store/sesion'
import './style.css'

if (!hayConfigSupabase) {
  // Sin conexión configurada la app no puede funcionar (ya no existe el modo demo)
  document.getElementById('app').innerHTML = `
    <main class="contenedor">
      <div class="aviso error" role="alert">
        <strong>Falta configurar la conexión con la base de datos.</strong><br />
        Copiá <code>.env.example</code> como <code>.env</code>, completá la URL y la clave pública de Supabase
        y volvé a iniciar la aplicación (ver README).
      </div>
    </main>`
} else {
  // Antes de montar, recupera la sesión (si había una abierta)
  iniciarSesionGuardada().finally(() => {
    createApp(App).use(router).mount('#app')
  })
}
