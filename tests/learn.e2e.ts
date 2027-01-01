// NODE_ENV=test node --import tsx --test tests/learn.e2e.ts
import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {chromium,type Page} from 'playwright-core'

test('Atölye planlama, materyal, QR ve telefondan yoklama',async t=>{
  assert.equal(process.env.NODE_ENV,'test')
  const {app}=await import('../server/app.ts')
  const server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close()})
  const address=server.address()
  assert(address && typeof address!=='string')
  const baseURL='http://127.0.0.1:'+address.port
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})
  t.after(async()=>{await browser.close()})
  const errors:string[]=[]
  async function open(id:number,route:string,width:number){
    const page=await browser.newPage({baseURL,viewport:{width,height:880}})
    page.setDefaultTimeout(7500)
    page.on('pageerror',err=>errors.push(err.message))
    if (id) {
      const login=await page.request.post('/api/auth/demo',{headers:{'X-Requested-With':'JamAdasi','X-Event':'2027'},data:{id}})
      assert(login.ok())
    }
    await page.goto('/?event=2027#/'+route)
    return page
  }
  async function inspect(page:Page,name:string) {
    await page.evaluate(()=>document.fonts.ready)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),name+' yatay taşma')
    if(process.env.EVIDENCE_DIR) await page.screenshot({path:process.env.EVIDENCE_DIR+'/'+name+'.png',fullPage:true})
  }
  const guest=await open(0,'program',375)
  await guest.locator('.sc-days button').first().press('ArrowRight')
  await guest.locator('.lr-teacher .arrow').first().click()
  await guest.locator('[data-calendar]').waitFor()
  await inspect(guest,'atolye-detay')
  const manager=await open(8,'yonetim/egitimler',1280)
  await manager.locator('[data-rules]').waitFor()
  await inspect(manager,'egitim-plani')
  const teacher=await open(6,'egitmen',1280)
  await teacher.locator('.lr-lesson').first().click()
  await teacher.locator('[data-view=material]').click()
  const form=teacher.locator('[data-action=material]')
  await form.locator('[name=title]').fill('Kıyı notları')
  await form.locator('[name=file]').setInputFiles({
    name:'sahne.txt',mimeType:'text/plain',buffer:Buffer.from('Sahne alıştırması')
  })
  await form.locator('button').click()
  await teacher.getByText('Kıyı notları').waitFor()
  await teacher.locator('[data-view=roll]').click()
  await teacher.locator('[data-qr=open]').click()
  const code=await teacher.locator('.lr-code strong').innerText()
  assert.match(code,/^\d{8}$/)
  await teacher.locator('[data-enlarge]').click()
  await teacher.locator('dialog .lr-projection').getByText(code).waitFor()
  await teacher.keyboard.press('Escape')
  await inspect(teacher,'egitmen-qr')
  const id=teacher.url().split('/').at(-1)
  const student=await open(1,'yoklama/'+id+'/'+code,360)
  assert.equal(await student.locator('[name=code]').inputValue(),code)
  await inspect(student,'mobil-qr')
  await student.locator('[data-action=check-in] button').click()
  await student.locator('.lr-confirm').waitFor()
  await student.locator('.lr-check-page a[href^="#/egitimler/"]').click()
  await student.getByText('Kıyı notları').waitFor()
  const link=await student.getByText('Dosyayı indir').getAttribute('href')
  assert(link)
  const file=await student.request.get(link)
  assert.equal(await file.text(),'Sahne alıştırması')
  await student.locator('[data-view=questions]').click()
  await student.locator('[name=body]').fill('İlk sahne nasıl çizilir?')
  await student.locator('[data-action=question] button').click()
  await student.getByText('İlk sahne nasıl çizilir?').waitFor()
  await inspect(student,'ogrenci-mobil')
  await teacher.locator('[data-reload]').click()
  await teacher.locator('[data-roll="1"]').getByText('Katıldı').waitFor()
  await teacher.locator('[data-roll="1"]').click()
  await teacher.locator('dialog select').selectOption('late')
  await teacher.locator('dialog textarea').fill('Oturuma geç geldi.')
  await teacher.locator('dialog .btn').first().click()
  await teacher.locator('[data-roll="1"]').getByText('Geç katıldı').waitFor()
  await teacher.locator('[data-finalize]').click()
  await teacher.locator('dialog .btn').first().click()
  await teacher.locator('.lr-ticket').getByText('Yoklama kesinleşti.').waitFor()
  assert.deepEqual(errors,[])
})
