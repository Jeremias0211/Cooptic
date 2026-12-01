// Copia de seguridad de la base de CoopTIC.
// Uso:  npm run respaldo
// Necesita el archivo .env.respaldo (no se sube a GitHub) con:
//   SUPABASE_DB_URL=postgresql://postgres.xxxx:CONTRASEÑA@aws-...pooler.supabase.com:5432/postgres
// Guarda respaldos/cooptic-AAAA-MM-DD.json (contiene DNI y nombres: no subirlo a GitHub).
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { exportar, resumen } from './respaldo-lib.mjs'

function leerEnv(archivo) {
  if (!fs.existsSync(archivo)) return {}
  return Object.fromEntries(fs.readFileSync(archivo, 'utf8').split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]))
}

const url = process.env.SUPABASE_DB_URL || leerEnv('.env.respaldo').SUPABASE_DB_URL
if (!url) {
  console.error('Falta SUPABASE_DB_URL. Copiá .env.respaldo.example como .env.respaldo y completalo (ver docs/respaldos.md).')
  process.exit(1)
}

const cliente = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await cliente.connect()
try {
  const datos = await exportar(async (sql, params) => (await cliente.query(sql, params)).rows)
  fs.mkdirSync('respaldos', { recursive: true })
  const archivo = path.join('respaldos', `cooptic-${new Date().toISOString().slice(0, 10)}.json`)
  fs.writeFileSync(archivo, JSON.stringify(datos, null, 1))
  console.log('Respaldo guardado en', archivo)
  console.table(resumen(datos))
} finally {
  await cliente.end()
}
