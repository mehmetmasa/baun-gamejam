import type {DatabaseSync} from 'node:sqlite'

// Keep the three database identities consistent across the web service and CLI.
export const production = process.env.NODE_ENV === 'production'
export const demo = !production && process.env.DEMO !== 'false'
export const evaluation = production && process.env.JAM_MODE === 'evaluation'
if (production && process.env.JAM_MODE && !['production','evaluation'].includes(process.env.JAM_MODE))
  throw new Error('JAM_MODE için production veya evaluation kullanın.')
export const defaultPath = evaluation ? 'data/evaluation.sqlite'
  : production ? 'data/production.sqlite' : 'data/development.sqlite'

export function publicOrigin(value:string|undefined) {
  if (!value && !production) return ''
  try {
    const url = new URL(value || '')
    if ((url.protocol==='https:' || (!production && url.protocol==='http:')) &&
        !url.username && !url.password && url.pathname==='/' && !url.search && !url.hash)
      return url.origin
  } catch { /* Do not log a potentially sensitive input. */ }
  throw new Error('PUBLIC_URL yalnızca HTTPS protokolü, alan adı ve gerekirse port içermelidir.')
}

export function checkDatabaseMode(database:DatabaseSync) {
  const has=(name:string)=>!!database.prepare('SELECT 1 FROM migrations WHERE name=?').get(name)
  if (has('demo')!==demo || has('evaluation')!==evaluation)
    throw new Error('Canlı, değerlendirme ve yerel örnek veri ortamları için farklı DATABASE_PATH kullanın.')
}
