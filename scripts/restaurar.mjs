// Restaura un respaldo en un proyecto de Supabase NUEVO (después de ejecutar supabase/schema.sql).
// Uso:  npm run restaurar -- respaldos/cooptic-AAAA-MM-DD.json --confirmar
// Necesita DESTINO_DB_URL en .env.respaldo: la base de destino, nunca la que está en uso.
// Si la base de destino ya tiene préstamos, se detiene sin tocar nada.
import fs from 'node:fs'
import pg from 'pg'
import { restaurar } from './respaldo-lib.mjs'

function leerEnv(archivo) {
  if (!fs.existsSync(archivo)) return {}
  return Object.fromEntries(fs.readFileSync(archivo, 'utf8').split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]))
}

const [archivo] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
if (!archivo || !process.argv.includes('--confirmar')) {
  console.error('Uso: npm run restaurar -- respaldos/cooptic-AAAA-MM-DD.json --confirmar')
  process.exit(1)
}
const env = leerEnv('.env.respaldo')
const url = process.env.DESTINO_DB_URL || env.DESTINO_DB_URL
if (!url) {
  console.error('Falta DESTINO_DB_URL en .env.respaldo (la base NUEVA donde se restaura).')
  process.exit(1)
}
if (url === (process.env.SUPABASE_DB_URL || env.SUPABASE_DB_URL)) {
  console.error('DESTINO_DB_URL es la misma base que se respalda. La restauración se hace en un proyecto nuevo.')
  process.exit(1)
}

const datos = JSON.parse(fs.readFileSync(archivo, 'utf8'))
const cliente = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await cliente.connect()
try {
  const r = await restaurar(async (sql, params) => (await cliente.query(sql, params)).rows, datos)
  console.log('Restauración completa:')
  console.table(r)
} finally {
  await cliente.end()
}
