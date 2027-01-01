import assert from 'node:assert/strict'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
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
  const page=await browser.newPage({baseURL,reducedMotion:'reduce',viewport:{width,height:900}})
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
  await page.evaluate(async()=>{
    await document.fonts.ready
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  })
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
  // An organizer sees the same workload online, in a printed report and in both downloads.
  const admin=await browser.newContext({baseURL})
  const headers={'X-Requested-With':'JamAdasi','X-Event':'kis'}
  assert((await admin.request.post('/api/auth/demo',{headers,data:{id:9}})).ok())
  assert((await admin.request.post('/api/auth/users',{headers,data:{id:4,active:true,roles:['katilimci','juri']}})).ok())
  await admin.close()
  await manager.reload()
  await manager.locator('.ja-judge').filter({hasText:'muaf'}).waitFor()
  assert.equal(await manager.locator('[data-report] .badge').textContent(),'1 / 2 değerlendirme')
  await inspect(manager,'juri-muaf')
  await manager.goto('/?event=kis#/yonetim/raporlar')
  const juryTable=manager.getByRole('table',{name:'Jüri ilerlemesi'})
  const gameTable=manager.getByRole('table',{name:'Takım teslimleri'})
  assert.equal(await juryTable.getByRole('row').filter({hasText:'Muaf tutulan'}).locator('td span:last-child').textContent(),'1')
  assert.equal(await juryTable.getByRole('row').filter({hasText:'Beklenen'}).locator('td span:last-child').textContent(),'2')
  assert.equal(await gameTable.getByRole('row').filter({hasText:'Kıyı Çizgisi'}).locator('td span:last-child').last().textContent(),'1 / 2')
  for(const [width,mode] of [[320,'light'],[390,'light'],[390,'dark'],[768,'dark'],[1466,'dark'],[1466,'light']] as const) {
    await manager.setViewportSize({width,height:844})
    if(await manager.locator('html').getAttribute('data-mode')!==mode) await manager.locator('#siteheader [data-theme]').click()
    await inspect(manager,'juri-rapor-'+width+'-'+mode)
    const overflow=await manager.locator('.stats-table').evaluateAll(tables=>
      tables.filter(t=>t.scrollWidth>t.clientWidth+1).map(t=>t.getAttribute('aria-label')))
    assert.deepEqual(overflow,[],width+' pikselde rapor tablosu taştı')
    const splitWords=await manager.locator('.stats-table thead th').evaluateAll(cells=>cells.filter(cell=>{
      if(cell.closest('thead')!.offsetWidth<=1) return false
      return [...cell.textContent.matchAll(/\S+/g)].some(match=>{
        const range=document.createRange()
        range.setStart(cell.firstChild!,match.index)
        range.setEnd(cell.firstChild!,match.index+match[0].length)
        return range.getClientRects().length>1
      })
    }).map(cell=>cell.textContent))
    assert.deepEqual(splitWords,[],width+' pikselde sütun başlığı kelimenin ortasında bölündü')
  }
  for(const format of ['csv','xml']) {
    const download=manager.waitForEvent('download')
    await manager.locator(`[data-export="${format}"]`).click()
    const content=await readFile(await (await download).path(),'utf8')
    assert.match(content,/Muaf tutulan değerlendirme/)
    assert.match(content,/Kıyı Çizgisi.*1 \/ 2/)
  }
  await manager.emulateMedia({media:'print'})
  assert(await juryTable.isVisible() && await gameTable.isVisible())
  assert(await manager.locator('[data-export=pdf]').isHidden())
  assert(await manager.locator('.stats-table').evaluateAll(tables=>tables.every(t=>t.scrollWidth<=t.clientWidth+1)))
  if(process.env.EVIDENCE_DIR) await manager.pdf({path:process.env.EVIDENCE_DIR+'/juri-rapor.pdf',format:'A4',printBackground:true})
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
  await archive.setViewportSize({width:320,height:844})
  await archive.evaluate(async()=>document.fonts.ready)
  const ranks=await archive.locator('.gm-ranking tbody .arrow').evaluateAll(links=>links.map(a=>{
    const text=a.firstChild!
    const range=document.createRange()
    range.setStart(text,0)
    range.setEnd(text,4)
    return range.getClientRects().length
  }))
  assert.deepEqual(ranks,[1,1,1])
  await inspect(archive,'siralama-320')
  assert.deepEqual(errors,[])
  console.log('Jüri ayarları, taslak, puan onayı, oy, arşiv oyunu ve sonuçlar geçti.')
} finally {
  await browser.close()
  server.close()
}
