import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium, type Page } from 'playwright-core'
import { samplePdf } from './pdf.ts'

test('Mobil kayıt, başvuru, organizatör incelemesi ve davet yanıtı', {timeout:60_000}, async t=>{
  assert.equal(process.env.NODE_ENV,'test','Tarayıcı testi yalnız bellek içi veritabanıyla çalışır.')
  const {app}=await import('../server/app.ts')
  const {run}=await import('../server/base.ts')
  // Keep the synthetic application period open on future test runs.
  if(Date.now()>Date.parse('2027-04-25T23:59:59+03:00'))
    run("UPDATE events SET deadline='2099-04-25',start='2099-05-10',end='2099-05-16' WHERE id='2027'")
  const server=app.listen(0,'127.0.0.1')
  t.after(()=>{server.close()})
  await once(server,'listening')
  const addr=server.address()
  assert(addr && typeof addr!=='string')
  const baseURL='http://127.0.0.1:'+addr.port
  const browser=await chromium.launch({
    ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
    headless:true
  })
  t.after(()=>browser.close())
  const errors:string[]=[]
  async function open(path:string,width:number){
    const page=await browser.newPage({baseURL,locale:'tr-TR',viewport:{width,height:844},reducedMotion:'reduce'})
    page.setDefaultTimeout(7500)
    page.on('pageerror',error=>errors.push(error.message))
    page.on('response',response=>{
      if(!response.ok() && response.url().includes('/api/'))errors.push(response.status()+' '+new URL(response.url()).pathname)
    })
    await page.goto('/?event=2027#/'+path)
    return page
  }
  async function inspect(page:Page,name:string){
    await page.evaluate(()=>document.fonts.ready.then(()=>true))
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),name+' yatay taşma')
    if(process.env.EVIDENCE_DIR){
      const inDialog=await page.locator('dialog[open]').count()>0
      if(!inDialog)await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
      await page.screenshot({path:process.env.EVIDENCE_DIR+'/'+name+'.png',fullPage:!inDialog})
    }
  }

  const student=await open('basvuru',375)
  await student.locator('.ap-result [href="#/giris/kayit"]').click()
  const register=student.locator('[data-action=register]')
  await register.locator('[name=name]').fill('Kumsal Örnek')
  await register.locator('[name=email]').fill('kumsal@ogr.balikesir.edu.tr')
  await register.locator('[type=submit]').click()
  await register.locator('[href^="#/giris/sifre/"]').click()
  const reset=student.locator('[data-action=reset]')
  await reset.locator('[name=password]').fill('Sadece E2E örneği 2027!')
  await reset.locator('[name=confirm]').fill('Sadece E2E örneği 2027!')
  await reset.locator('[type=submit]').click()
  await student.locator('.ap-result [href="#/basvuru"]').click()
  const form=student.locator('.ap-form')
  const next=()=>form.locator('[type=submit]').click()
  await form.locator('[name=student_no]').fill('2123456789')
  await form.locator('[name=phone]').fill('05000000000')
  await form.locator('[name=faculty]').selectOption({index:1})
  await form.locator('[name=department]').selectOption({index:1})
  await form.locator('[name=year]').selectOption('2')
  await form.locator('[name=gpa]').fill('3,25')
  await form.locator('[type=file]').setInputFiles({name:'basvuru.pdf',mimeType:'application/pdf',buffer:await samplePdf()})
  await form.locator('[data-document] a').waitFor()
  await inspect(student,'basvuru-mobil')
  await next()
  await form.locator('.ap-track label:first-child').click()
  await form.locator('[name=motivation]').fill('İlk oyunumu ekibimle tamamlamak istiyorum.')
  await next()
  await form.locator('[data-ap=save]').click()
  await student.locator('.ap-result [href="#/basvuru"]').click()
  await form.locator('.ap-summary').getByText('Kumsal Örnek').waitFor()
  await form.locator('.ap-confirm input').check()
  await next()
  await student.locator('.ap-letter').getByText('Başvurun alındı').waitFor()

  const manager=await open('yonetim/basvurular',1320)
  await manager.locator('[data-demo="8"]').click()
  await manager.locator('.ar-row').filter({hasText:'Kumsal Örnek'}).locator('[data-review]').click()
  const record=manager.locator('dialog.ar-record')
  const [download]=await Promise.all([
    manager.waitForEvent('download'),record.locator('a[download]').click()
  ])
  assert.match(download.suggestedFilename(),/\.pdf$/)
  assert.equal(await download.failure(),null)
  await record.locator('[name=verified]').check()
  await record.locator('[data-verify] button').click()
  await record.locator('[data-check]').filter({hasText:'Kaydedildi'}).waitFor()
  for (const input of await record.locator('[name=rating]').all())await input.fill('80')
  await record.locator('[name=note]').fill('Yalnızca organizatörün göreceği not')
  await record.locator('[data-score] button').click()
  await record.locator('output').filter({hasText:'kaydedildi'}).waitFor()
  await inspect(manager,'basvuru-inceleme')
  await record.locator('[name=status]').selectOption('invited')
  await record.locator('[name=reason]').fill('Ekip çalışmasına ilgi gösteriyor.')
  await record.locator('[data-decision] [type=checkbox]').check()
  await record.locator('[data-decision] button').click()
  await record.waitFor({state:'detached'})

  await student.reload()
  await student.locator('[data-ap=accept]').click()
  await student.locator('dialog [data-ap=yes]').click()
  await student.locator('.ap-letter').getByText('Katılımın onaylandı').waitFor()
  await inspect(student,'basvuru-kabul')
  const session=await (await student.request.get('/api/session?event=2027')).json()
  assert.deepEqual(session.user.roles,['katilimci'])
  assert.deepEqual(errors,[])
})
