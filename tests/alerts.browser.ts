// NODE_ENV=test node --import tsx tests/alerts.browser.ts
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {chromium,type Page} from 'playwright-core'

assert.equal(process.env.NODE_ENV,'test')
const {app}=await import('../server/app.ts')
const {tick}=await import('../server/alerts.ts')
const server=app.listen(0,'127.0.0.1')
await once(server,'listening')
const addr=server.address()
assert(addr && typeof addr!=='string')
const baseURL='http://127.0.0.1:'+addr.port
const errors:string[]=[]
const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})
async function open(id:number,route:string,width:number) {
  const page=await browser.newPage({baseURL,viewport:{width,height:900}})
  page.setDefaultTimeout(7500)
  page.on('pageerror',err=>errors.push(err.message))
  if (id) {
    const response=await page.request.post('/api/auth/demo',{headers:{'X-Requested-With':'JamAdasi','X-Event':'2027'},data:{id}})
    assert(response.ok())
  }
  await page.goto('/?event=2027#/'+route)
  return page
}
async function inspect(page:Page,name:string) {
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),name+' taşma')
  if (process.env.EVIDENCE_DIR) await page.screenshot({path:process.env.EVIDENCE_DIR+'/'+name+'.png',fullPage:true})
}
try {
  const organizer=await open(8,'organizasyon/duyurular',1280)
  const form=organizer.locator('[data-compose]')
  const title='Takım buluşması'
  await form.waitFor()
  await inspect(organizer,'duyuru-yonetimi')
  await form.locator('[name=title]').fill(title)
  await form.locator('textarea').fill('Saat 19.00’da amfide görüşelim. <b>Önemli</b>')
  await form.locator('[name=role]').selectOption('katilimci')
  await form.locator('[name=email]').check()
  await form.locator('button').click()
  await organizer.locator('dialog [data-confirm]').click()
  await organizer.locator('.news-entry summary',{hasText:title}).waitFor()
  await tick()
  await organizer.locator('[data-pane=mail]').click()
  await organizer.locator('.news-mail [data-reload]').click()
  await organizer.locator('[data-retry]').first().waitFor()
  await organizer.locator('[data-retry]').first().click()
  await organizer.locator('dialog [data-confirm]').click()
  await organizer.locator('[data-delivery=queued]').waitFor()
  const member=await open(1,'bildirimler',375)
  await member.locator('.news-inbox').getByText(title).waitFor()
  await inspect(member,'bildirimler-mobil')
  await member.locator('[data-read]').first().click()
  await member.locator('.news-inbox [data-read]').waitFor({state:'detached'})
  await member.locator('.news-inbox a').click()
  await member.locator('.news-row',{hasText:title}).click()
  assert.match(await member.locator('.news-message').innerText(),/<b>Önemli<\/b>/)
  await inspect(member,'duyuru-mobil')
  const guest=await open(0,'duyurular',1280)
  await guest.locator('.news-list').waitFor()
  assert.equal(await guest.locator('.news-row',{hasText:title}).count(),0)
  await inspect(guest,'duyuru-listesi')
  assert.deepEqual(errors,[])
  console.log('Duyuru yayını, kontrollü e-posta tekrar denemesi, mobil okuma ve ziyaretçi görünürlüğü geçti.')
} finally {
  await browser.close()
  server.close()
}
