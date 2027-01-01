import {strict as assert} from 'node:assert'
import {publicOrigin} from '../server/environment.ts'
import {z} from 'zod'

// Public read-only acceptance checks. No account, password or privileged API required.
const origin=publicOrigin(process.argv[2]||process.env.PUBLIC_URL)
assert(origin.startsWith('https://'),'Kullanım: npm run check:live -- https://alan-adiniz')
async function read(path:string,contentType:string) {
  const response=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(15000)})
  assert(response.ok,path+' yanıt kodu '+response.status)
  assert(response.headers.get('content-type')?.includes(contentType),path+' içerik türü hatalı')
  return response
}
const home=await read('/','text/html')
assert((await home.text()).includes('main.js'),'Ana sayfa uygulamayı yüklemiyor.')
assert(home.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"),'CSP eksik.')
assert(home.headers.has('strict-transport-security'),'HTTPS güvenlik başlığı eksik.')
assert((await (await read('/api/health','application/json')).json() as {ok?:boolean}).ok,'Veritabanı yanıt vermedi.')
const session=await read('/api/session','application/json')
assert(session.headers.get('cache-control')?.includes('no-store'),'Oturum önbelleğe alınabiliyor.')
const schema=z.object({
  demo:z.literal(false),user:z.null(),
  events:z.array(z.object({id:z.string(),state:z.string(),phase:z.string(),deadline:z.string(),
    config:z.object({jamStart:z.number(),jamEnd:z.number()})})).min(3)
})
const {events}=schema.parse(await session.json())
const now=Date.now()
assert(events.some(e=>e.state==='published' && e.phase==='application' &&
  Date.parse(e.deadline+'T23:59:59.999+03:00')>=now),'Başvurusu açık bir etkinlik gerekli.')
assert(events.some(e=>e.state==='published' && (e.phase==='camp' ||
  (e.phase==='jam' && e.config.jamStart<=now && now<e.config.jamEnd))),'Eğitim veya yarışma aşamasında bir etkinlik gerekli.')
const archive=events.find(e=>e.state==='archived' && e.phase==='results')
assert(archive,'Sonuçları açıklanmış bir arşiv gerekli.')
const catalogue=await read('/api/events/'+encodeURIComponent(archive.id)+'/public','application/json')
assert((await catalogue.json() as {event?:{id:string}}).event?.id===archive.id,'Arşiv sayfası alınamadı.')
console.log(origin+' · HTTPS, ana sayfa, veritabanı, herkese açık etkinlik aşamaları ve arşiv doğrulandı.')
