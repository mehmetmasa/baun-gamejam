import {z} from 'zod'

// Numbers reference the synthetic roster in auth.seed(). No admin or shared password.
export const evaluationRoles = [
  [1,'Katılımcı'], [5,'Eğitmen'], [6,'Yardımcı eğitmen'], [7,'Jüri'],
  [8,'Organizatör'], [10,'Başvuru sahibi'], [13,'İkinci jüri'],
  [14,'İkinci organizatör'], [18,'Yeni aday']
] as const

export function evaluationHashes(input:string|undefined):Record<string,string> {
  const pattern=z.string().regex(/^scrypt-v1\$[0-9a-f]{32}\$[0-9a-f]{128}$/)
  try {
    const result=z.record(z.string(),pattern).parse(JSON.parse(Buffer.from(input||'','base64url').toString('utf8')))
    if(Object.keys(result).length===evaluationRoles.length &&
        new Set(evaluationRoles.map(([id])=>result[id])).size===evaluationRoles.length &&
        evaluationRoles.every(([id])=>result[id])) return result
  } catch { /* Never interpolate input or a hash into the log. */ }
  throw new Error('Değerlendirme kurulumu için npm run evaluation:prepare ile yeni hesaplar hazırlayın.')
}
