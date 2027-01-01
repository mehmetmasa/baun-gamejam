import {randomBytes, scrypt, timingSafeEqual} from 'node:crypto'

function derive(password:string, salt:string) {
  return new Promise<Buffer>((resolve,reject) => {
    scrypt(password, salt, 64, {N:32768, r:8, p:3, maxmem:64 * 1024 * 1024},
      (err, result) => err ? reject(err) : resolve(result))
  })
}
export async function encode(password:string) {
  const salt = randomBytes(16).toString('hex')
  return ['scrypt-v1', salt, (await derive(password,salt)).toString('hex')].join('$')
}
export async function matches(password:string, encoded?:string) {
  // Always derive a key, including for nonexistent or pending accounts.
  const [scheme, salt, key] = (encoded || '').split('$')
  const result = await derive(password, salt || '0'.repeat(32))
  return scheme === 'scrypt-v1' && key?.length === 128 && timingSafeEqual(result, Buffer.from(key,'hex'))
}
