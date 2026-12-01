// Punto único de acceso a los datos: la base de datos compartida en Supabase.
// Las vistas siempre llaman a "api.algo()" sin saber cómo se consultan los datos.
import * as supabaseApi from './supabaseApi'

export const api = supabaseApi
