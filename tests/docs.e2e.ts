import {strict as assert} from 'node:assert'
import {once} from 'node:events'
import {mkdir} from 'node:fs/promises'
import test from 'node:test'
import {chromium} from 'playwright-core'
import {PDFDocument} from 'pdf-lib'

test('Belge kuralları, yardımcı eğitmen PDF’i, doğrulama ve arşivden iptal',async t=>{
  assert.equal(process.env.NODE_ENV,'test')
  const {app}=await import('../server/app.ts')
  const server=app.listen(0,'127.0.0.1')
  t.after(()=>{server.close()})
  await once(server,'listening')
  const addr=server.address()
  assert.ok(addr && typeof addr!=='string')
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})
  t.after(async()=>{await browser.close()})
  const page=await browser.newPage({baseURL:'http://127.0.0.1:'+addr.port,locale:'tr-TR',reducedMotion:'reduce'})
  page.setDefaultTimeout(10_000)
  const errors:string[]=[]
  page.on('pageerror',err=>errors.push(err.message))
  const headers={'X-Requested-With':'JamAdasi','X-Event':'kis'}
  async function login(id:number) {
    const response=await page.request.post('/api/auth/demo',{headers,data:{id}})
    assert.equal(response.status(),200)
  }
  async function inspect(selector:string,label:string) {
    const panel=page.locator(selector)
    await panel.waitFor()
    for(const mode of ['light','dark']){
      if(await page.locator('html').getAttribute('data-mode')!==mode)await page.locator('#siteheader [data-theme]').click()
      for(const width of [320,390,768,1466]) {
        await page.setViewportSize({width,height:844})
        await page.evaluate(async()=>{
          await document.fonts.ready
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        })
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' '+width)
        if(process.env.EVIDENCE_DIR && (width===1466 || width===390)){
          await mkdir(process.env.EVIDENCE_DIR,{recursive:true})
          await panel.screenshot({path:process.env.EVIDENCE_DIR+'/'+label+'-'+mode+'-'+width+'.png'})
        }
      }
    }
  }
  await login(8)
  await page.goto('/?event=kis#/organizasyon/belgeler')
  await page.locator('.doc-settings summary').click()
  await inspect('.doc-settings','belge-kosullari')
  const field=page.locator('[name=assistantMinimum]')
  await field.fill('80')
  const saved=page.waitForResponse(r=>r.url().endsWith('/api/docs/settings'))
  await page.locator('[data-pref] button[type=submit]').click()
  assert.equal((await saved).status(),200)
  await page.reload()
  await page.locator('.doc-settings summary').click()
  assert.equal(await field.inputValue(),'80')
  await login(6)
  await page.goto('/?event=2026#/belgeler')
  await inspect('.doc-display','belge-onizleme')
  assert.equal(await page.locator('.doc-details h2').innerText(),'Yardımcı Eğitmen Belgesi')
  const link=page.locator('.doc-share a')
  const code=(await link.getAttribute('href'))!.split('/').pop()!
  const download=page.waitForEvent('download')
  await page.locator('.doc-details a[download]').click()
  const pdf=await download
  assert.equal(pdf.suggestedFilename(),code+'.pdf')
  const chunks:Buffer[]=[]
  for await(const chunk of await pdf.createReadStream())chunks.push(chunk)
  assert.equal((await PDFDocument.load(Buffer.concat(chunks))).getPageCount(),1)
  await link.click()
  await page.getByText('Belge doğrulandı',{exact:true}).waitFor()
  await login(8)
  await page.goto('/?event=2026#/organizasyon/belgeler')
  await page.locator('.doc-ledger li',{hasText:code}).locator('[data-revoke]').click()
  await page.locator('dialog textarea').fill('Test için iptal kaydı')
  await page.locator('dialog [type=submit]').click()
  await page.locator('.doc-ledger li',{hasText:code}).getByText('İptal edildi').waitFor()
  await page.context().clearCookies()
  await page.goto('/?event=2027#/belge/'+code)
  await page.getByText('Bu belge iptal edilmiş',{exact:true}).waitFor()
  assert.equal(await page.locator('.doc-display').count(),0)
  assert.deepEqual(errors,[])
})
