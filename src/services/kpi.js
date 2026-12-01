// Indicadores clave (Actividad KPI de la precooperativa).
// Cada KPI = (casos que cumplen ÷ total de casos del período) × 100.
// Si el total es 0 → "No aplica: no hubo casos en el período" (no se informa 0%).

export const DEFINICION_KPI = [
  {
    clave: 'k1',
    categoria: 'Recursos',
    nombre: 'Herramientas disponibles y en buen estado',
    meta: 95,
    formula: 'Unidades en condiciones de uso ÷ unidades inventariadas × 100',
    responsable: 'Comisión de Relevamiento',
    tipo: 'Operacional · Rezagado',
    nota: 'Se calcula sobre el inventario actual: unidades de herramientas activas, sin contar las que están en reparación, fuera de servicio o con una rotura/pérdida sin resolver.'
  },
  {
    clave: 'k2',
    categoria: 'Usuarios',
    nombre: 'Solicitudes de préstamo atendidas',
    meta: 90,
    formula: 'Solicitudes atendidas en el mes ÷ solicitudes recibidas en el mes × 100',
    responsable: 'Relevamiento y Documentación y Comunicación',
    tipo: 'Estratégico · Rezagado',
    nota: 'Incluye pedidos de docentes y de alumnos. Atendidas: las atendidas por el pañol y los pedidos de alumnos autorizados o retirados. No se cuentan las canceladas por quien las pidió.'
  },
  {
    clave: 'k3',
    categoria: 'Procesos',
    nombre: 'Devoluciones realizadas en término',
    meta: 90,
    formula: 'Devoluciones en fecha ÷ devoluciones que debían hacerse en el mes × 100',
    responsable: 'Relevamiento y Documentación y Comunicación',
    tipo: 'Operacional · Rezagado',
    nota: 'Se toman los préstamos (no cancelados) cuya fecha límite cayó en el mes y ya pasó.'
  },
  {
    clave: 'k4',
    categoria: 'Personas',
    nombre: 'Cumplimiento de tareas asignadas',
    meta: 90,
    formula: 'Tareas completadas en plazo ÷ tareas con vencimiento en el mes × 100',
    responsable: 'Las tres comisiones',
    tipo: 'Operacional · Adelantado',
    nota: 'Las tareas se identifican con códigos (I-01, I-02…) para no publicar nombres.'
  }
]

// Convierte {num, den} en resultado con estado de color + etiqueta escrita
export function evaluar({ num, den }, meta) {
  if (!den) {
    return { valor: null, texto: 'No aplica', estado: 'na', etiqueta: 'No aplica: no hubo casos en el período' }
  }
  const valor = Math.round((num / den) * 1000) / 10
  if (valor >= meta) return { valor, texto: `${valor}%`, estado: 'verde', etiqueta: 'VERDE – Meta cumplida' }
  if (valor >= meta - 5) return { valor, texto: `${valor}%`, estado: 'amarillo', etiqueta: 'AMARILLO – Cerca de la meta' }
  return { valor, texto: `${valor}%`, estado: 'rojo', etiqueta: 'ROJO – Requiere atención' }
}
