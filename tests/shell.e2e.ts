import {once} from 'node:events'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import test from 'node:test'
import {chromium} from 'playwright-core'

test('Ada haritası, etkinlik değişimi, mobil menü ve gece teması',{timeout:70_000},async t=>{
  assert.equal(process.env.NODE_ENV,'test')
  const {app}=await import('../server/app.ts')
  const server=app.listen(0,'127.0.0.1')
  t.after(()=>{server.close()})
  await once(server,'listening')
  const address=server.address()
  assert(address && typeof address!=='string')
  const baseURL='http://127.0.0.1:'+address.port
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage({baseURL,locale:'tr-TR',reducedMotion:'reduce'})
  page.setDefaultTimeout(7500)
  const errors:string[]=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('response',resp=>{if(resp.status()>=400)errors.push(resp.status()+' '+resp.url())})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  async function capture(label:string,width:number){
    await page.setViewportSize({width,height:width<600?844:900})
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForTimeout(140)
    if(process.env.EVIDENCE_DIR){
      await mkdir(process.env.EVIDENCE_DIR,{recursive:true})
      await page.screenshot({path:join(process.env.EVIDENCE_DIR,label+'-'+width+'.png')})
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,label+' '+width)
  }
  await page.goto('/')
  await page.locator('.aboard').waitFor()
  assert.equal(await page.locator('.pin').count(),4)
  for(const width of [1440,1024,768,390,320])await capture('home',width)
  await page.locator('.island-tools [data-menu]').click()
  await page.locator('dialog [data-theme]').click()
  await page.keyboard.press('Escape')
  await page.locator('.aboard').click()
  await page.locator('.panorama').waitFor()
  await capture('basvuru',390)
  await page.reload()
  await page.locator('html[data-mode=dark] .panorama').waitFor()
  await page.goto('/?event=2027#/')
  await page.locator('.hm-compass [data-events]').click()
  await page.locator('.season-list [data-id=kis]').click()
  await page.locator('.compact .island-title').waitFor()
  await capture('kis',390)
  await capture('kis',1280)
  await page.goto('/?event=2027#/giris')
  await page.locator('[data-demo="8"]').click()
  await page.locator('.ac-board').waitFor()
  await capture('panel',390)
  await page.goto('/?event=2027#/yonetim')
  await page.locator('.rolebar').waitFor()
  for(const width of [1280,390,320])await capture('yonetim',width)
  await page.locator('.rolebar a[href="#/yonetim/basvurular"]').click()
  await page.locator('.rolebar a[href="#/yonetim/basvurular"][aria-current]').waitFor()
  await capture('adaylar',1440)
  assert.deepEqual(errors,[])
})
