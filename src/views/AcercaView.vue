<script setup>
import { ROLES } from '../services/permisos'
</script>

<template>
  <div>
    <h1>Acerca del sistema</h1>

    <section class="tarjeta">
      <h2>CoopTIC · Gestión del pañol</h2>
      <p>
        Sistema de la cooperativa escolar para registrar herramientas y materiales de los talleres, controlar préstamos y devoluciones,
        dejar constancia de roturas y pérdidas, y pedir reposiciones. Responde a la necesidad detectada: no se sabía quién tenía cada
        elemento, cuándo debía devolverlo ni en qué estado estaba.
      </p>
      <p><strong>Datos:</strong> conectado a Supabase (base de datos compartida entre todos los usuarios y dispositivos).</p>
    </section>

    <section class="tarjeta">
      <h2>Roles</h2>
      <ul>
        <li><strong>{{ ROLES.admin }}:</strong> crea las cuentas y asigna roles, alta/modificación/baja de herramientas, talleres, categorías y plazos, reportes, aprobar reposiciones, resolver incidencias.</li>
        <li><strong>{{ ROLES.panolero }}:</strong> registra préstamos y devoluciones con el estado del elemento, actualiza stock, registra roturas y pérdidas.</li>
        <li><strong>{{ ROLES.docente }}:</strong> consulta disponibilidad, solicita herramientas para su clase, ve los préstamos de sus cursos y pide reposición.</li>
        <li><strong>{{ ROLES.alumno }}:</strong> consulta el catálogo y ve sus propios préstamos, fechas de devolución e historial.</li>
      </ul>
      <p>Cada persona entra con su DNI y su contraseña. Los permisos se aplican en la base de datos (RLS): aunque alguien modifique la página, no puede hacer lo que su rol no permite.</p>
    </section>

    <section class="tarjeta">
      <h2>Datos y persistencia</h2>
      <ul>
        <li><strong>Se conserva y se comparte entre usuarios y dispositivos:</strong> inventario, préstamos, devoluciones, incidencias, solicitudes, reposiciones, usuarios, tareas y actas.</li>
        <li><strong>Solo en el dispositivo:</strong> la sesión iniciada (token).</li>
        <li><strong>Historial:</strong> los préstamos nunca se borran; se devuelven o se cancelan. Herramientas, usuarios, talleres y categorías se dan de baja o se desactivan.</li>
      </ul>
    </section>
  </div>
</template>
