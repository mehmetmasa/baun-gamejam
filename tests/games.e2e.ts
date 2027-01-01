import assert from 'node:assert/strict'
import {once} from 'node:events'
import {chromium, type Page} from 'playwright-core'

assert.equal(process.env.NODE_ENV,'test')
const {app}=await import('../server/app.ts')
const server=app.listen(0,'127.0.0.1')
await once(server,'listening')
const addr=server.address()
assert(addr && typeof addr!=='string')
const baseURL='http://127.0.0.1:'+addr.port
const browser=await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'})
const errors:string[]=[]
async function open(user:number,route:string,width:number,event='kis') {
  const page=await browser.newPage({baseURL,viewport:{width,height:900}})
  page.setDefaultTimeout(7500)
  page.on('pageerror',error=>errors.push(error.message))
  if (user) {
    const response=await page.request.post('/api/auth/demo',{headers:{'X-Requested-With':'JamAdasi','X-Event':event},data:{id:user}})
    assert(response.ok())
  }
  await page.goto('/?event='+event+'#/'+route)
  return page
}
async function inspect(page:Page,name:string) {
  await page.evaluate(()=>document.fonts.ready)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),name+' yatay taşma')
  if (process.env.EVIDENCE_DIR) await page.screenshot({path:process.env.EVIDENCE_DIR+'/'+name+'.png',fullPage:true})
}
try {
  const manager=await open(8,'yonetim/oduller',390)
  await manager.locator('.ja-policy').waitFor()
  await inspect(manager,'juri-ayar')
  await manager.locator('[name=tie]').selectOption('2')
  await manager.locator('.ja-policy [type=submit]').click()
  const save=manager.waitForResponse(r=>r.url().endsWith('/api/jury/manage')&&r.request().method()==='POST')
  await manager.locator('dialog [data-ok]').click()
  assert((await save).ok())
  const jury=await open(7,'juri',1280)
  await jury.locator('.gm-ledger a[href="#/juri/kiyi"]').first().click()
  await jury.locator('.gm-scorecard').waitFor()
  await inspect(jury,'juri-puan')
  await jury.locator('[name=score-0][value="9"]').check()
  await jury.locator('[name=note]').fill('Akıcı kontroller')
  const stored=jury.waitForResponse(r=>r.url().endsWith('/api/jury/review'))
  await jury.locator('[data-draft]').click()
  assert((await stored).ok())
  await jury.reload()
  await jury.locator('.gm-scorecard').waitFor()
  assert(await jury.locator('[name=score-0][value="9"]').isChecked())
  for(const i of [1,2,3]) await jury.locator('[name=score-'+i+'][value="9"]').check()
  await jury.locator('.gm-scorecard [type=submit]').click()
  await jury.locator('dialog [data-confirm]').click()
  await jury.locator('.gm-scorecard fieldset[disabled]').first().waitFor()
  assert.equal(await jury.locator('output[name=total]').textContent(),'90')
  const voter=await open(1,'oyunlar',360)
  await voter.locator('[data-vote]').click()
  await voter.locator('[name=choice]').check()
  await voter.locator('.gm-poll [type=submit]').click()
  await voter.locator('.gm-ballot h2').filter({hasText:'oy verdin'}).waitFor()
  await inspect(voter,'halk-oyu')
  const archive=await open(0,'oyunlar',390,'2027')
  await archive.locator('.gm-card').first().waitFor()
  assert.equal(await archive.locator('.gm-card').count(),3)
  await inspect(archive,'oyunlar')
  await archive.locator('.gm-card h2 a').first().click()
  await archive.locator('.gm-cover').click()
  await archive.locator('dialog.ada-play canvas').waitFor()
  await archive.locator('.ap-close').click()
  await archive.locator('.gm-ballot a').click()
  await archive.locator('.gm-ranking').waitFor()
  await inspect(archive,'jam-sonuclari')
  assert.deepEqual(errors,[])
  console.log('Jüri ayarları, taslak, puan onayı, oy, arşiv oyunu ve sonuçlar geçti.')
} finally {
  await browser.close()
  server.close()
}
