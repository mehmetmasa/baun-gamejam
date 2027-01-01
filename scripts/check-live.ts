import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {publicOrigin} from '../server/environment.ts'
import {z} from 'zod'

// Public read-only acceptance checks. No account, password or privileged API required.
const origin=publicOrigin(process.argv[2]||process.env.PUBLIC_URL)
assert(origin.startsWith('https://'),'Kullanım: npm run check:live -- https://alan-adiniz')
async function read(path:string,...types:string[]) {
  const response=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(15000)})
  assert(response.ok,path+' yanıt kodu '+response.status)
  const mime=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  assert(mime && types.includes(mime),path+' içerik türü hatalı')
  return response
}
// Both deployment targets serve the same unbundled files. An HTTP 200, even
// with the correct MIME type, can otherwise hide an empty or stale release.
async function asset(path:string,...types:string[]) {
  const expected=readFileSync(new URL('../'+path,import.meta.url))
  const response=await read('/'+path,...types)
  assert(expected.length>0 && expected.equals(Buffer.from(await response.arrayBuffer())),
    path+' içeriği yerel sürümle eşleşmiyor.')
}
const home=await read('/','text/html')
const markup=await home.text()
assert(/<script\b[^>]*\bsrc=["']\/?main\.js["']/.test(markup),'Ana sayfa uygulamayı yüklemiyor.')
assert(home.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"),'CSP eksik.')
assert(home.headers.has('strict-transport-security'),'HTTPS güvenlik başlığı eksik.')
for(const path of ['main.js','client.js','core.js','brand.js','assets/icons.js','pages/home.js','pages/games.js']){
  await asset(path,'text/javascript','application/javascript')
}
for(const path of ['styles.css','theme.css','pages/home.css']){
  if(!path.startsWith('pages/'))assert(markup.includes('href="'+path+'"'),path+' ana sayfaya bağlanmamış.')
  await asset(path,'text/css')
}
assert((await (await read('/api/health','application/json')).json() as {ok?:boolean}).ok,'Veritabanı yanıt vermedi.')
const session=await read('/api/session','application/json')
assert(session.headers.get('cache-control')?.includes('no-store'),'Oturum önbelleğe alınabiliyor.')
const key=z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)
const schema=z.object({
  demo:z.literal(false),user:z.null(),event:z.object({id:key}),config:z.object({cover:key}),
  events:z.array(z.object({id:key,state:z.string(),phase:z.string(),deadline:z.iso.date(),
    start:z.iso.date(),end:z.iso.date(),config:z.object({cover:key,jamStart:z.number(),jamEnd:z.number()})})).min(3)
})
const {event,config,events}=schema.parse(await session.json())
assert(events.some(e=>e.id===event.id && e.config.cover===config.cover),'Seçili etkinliğin kapağı bulunamadı.')
await asset('assets/'+config.cover+'.webp','image/webp')
const now=Date.now()
const through=(date:string)=>Date.parse(date+'T23:59:59.999+03:00')>=now
assert(events.some(e=>e.state==='published' && e.phase==='application' &&
  through(e.deadline)),'Başvurusu açık bir etkinlik gerekli.')
assert(events.some(e=>e.state==='published' && (
  (e.phase==='camp' && Date.parse(e.start+'T00:00:00+03:00')<=now && through(e.end)) ||
  (e.phase==='jam' && e.config.jamStart<=now && now<e.config.jamEnd))),'Eğitim veya yarışma aşamasında bir etkinlik gerekli.')

// A phase label alone does not mean that scores have been released. Look for
// at least one publicly ranked game, also present on its public game page.
const game=z.object({title:z.string().min(1),team:z.string().min(1),slug:key})
const results=z.object({ranking:z.array(game.omit({slug:true}).extend({total:z.number().min(0).max(100).nullable()}))})
const catalogue=z.object({event:z.object({id:key,state:z.literal('archived'),phase:z.literal('results')}),
  games:z.array(game),results:results.nullable()})
const listing=z.object({games:z.array(game),results:results.nullable()})
let confirmed=false
for(const archive of events.filter(e=>e.state==='archived' && e.phase==='results')) {
  const data=catalogue.parse(await (await read('/api/events/'+archive.id+'/public','application/json')).json())
  assert(data.event.id===archive.id,'Arşiv sayfası başka bir etkinliğe ait.')
  if(!data.results?.ranking.some(row=>row.total!==null))continue
  const page=listing.parse(await (await read('/api/games?event='+archive.id,'application/json')).json())
  confirmed=data.results.ranking.some(row=>row.total!==null &&
    data.games.some(g=>g.title===row.title && g.team===row.team &&
      page.games.some(other=>other.slug===g.slug && other.team===g.team && other.title===g.title)) &&
    page.results?.ranking.some(other=>other.team===row.team && other.title===row.title && other.total===row.total))
  if(confirmed)break
}
assert(confirmed,'Arşivde sonuçları açıklanmış ve puanlanmış bir oyun gerekli.')
console.log(origin+' · HTTPS, istemci dosyaları, kapak, veritabanı, etkinlik aşamaları ve arşivdeki oyun sonuçları doğrulandı.')
