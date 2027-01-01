import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright-core'

test('Sistem yöneticisi arşivden taslak oluşturur, görünümü düzenler ve yayımlar',async t=>{
  assert.equal(process.env.NODE_ENV,'test','Tarayıcı testi yalnızca NODE_ENV=test ile çalışır.')
  const {app}=await import('../server/app.ts')
  const server=app.listen(0,'127.0.0.1')
  t.after(()=>{server.close()})
  await once(server,'listening')
  const address=server.address()
  assert.ok(address && typeof address!=='string')
  const host='http://127.0.0.1:'+address.port
  const browser=await chromium.launch({
    ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
    headless:true
  })
  t.after(async()=>{await browser.close()})
  const page=await browser.newPage({viewport:{width:1380,height:1040},locale:'tr-TR'})
  page.setDefaultTimeout(10000)
  const errors:string[]=[]
  page.on('pageerror', e=>errors.push(e.message))
  page.on('response', r=>{if(r.status()>=400) errors.push(r.status()+' '+r.url())})
  const login=await page.request.post(host+'/api/auth/demo',{
    data:{id:9},headers:{'X-Requested-With':'JamAdasi','X-Event':'2027'}
  })
  assert.equal(login.status(),200)
  await page.goto(host+'/?event=2027#/sistem')
  await page.locator('[data-ev-filter=archived]').click()
  assert.equal(await page.locator('.ev-ledger article:visible').count(),1)
  await page.locator('[data-ev-copy="2026"]').click()
  const form=page.locator('.ev-create')
  await form.locator('input[name=name]').fill('Kıyı Kampı')
  await form.locator('input[name=deadline]').fill('2099-05-04')
  await form.locator('input[name=start]').fill('2099-05-10')
  await form.locator('input[name=end]').fill('2099-05-16')
  await form.locator('button[type=submit]').click()
  await page.locator('select[name=logo]').selectOption('compass')
  const color=page.getByLabel('Vurgu rengi seç')
  const hex=page.getByLabel('Vurgu rengi',{exact:true})
  const restore=page.getByRole('button',{name:'Sarıya dön'})
  const accent=()=>page.locator('.ev-phase').evaluate(el=>getComputedStyle(el).backgroundColor)
  assert.equal(await color.inputValue(),'#ffd05b')
  assert.equal(await accent(),'rgb(255, 208, 91)')
  assert(await restore.isDisabled())
  await hex.fill('#112233')
  assert.equal(await hex.getAttribute('aria-invalid'),'true')
  assert.equal(await hex.evaluate(el=>(el as HTMLInputElement).checkValidity()),false)
  assert.equal(await accent(),'rgb(255, 208, 91)')
  await restore.click()
  assert(await hex.evaluate(el=>(el as HTMLInputElement).checkValidity()))
  assert.equal(await hex.inputValue(),'#FFD05B')
  await color.fill('#a9e3ea')
  assert.equal(await hex.inputValue(),'#A9E3EA')
  assert.equal(await accent(),'rgb(169, 227, 234)')
  assert.equal(await page.locator('html').evaluate(el=>getComputedStyle(el).getPropertyValue('--sun').trim()),'#ffd05b')
  await page.locator('select[name=cover]').selectOption('amfi')
  await page.locator('select[name=state]').selectOption('published')
  await page.locator('input[name=quotaProgrammer]').fill('22')
  await page.locator('[data-ev-add]').click()
  await page.locator('input[name=question]').last().fill('Kimler başvurabilir?')
  await page.locator('textarea[name=answer]').last().fill('Yalnızca BAÜN öğrencileri.')
  await page.locator('.ev-settings button[type=submit]').click()
  await page.locator('[data-yes]').click()
  await page.locator('[data-ev-state]').filter({hasText:'Yayında'}).waitFor()
  await page.reload()
  assert.equal(await page.locator('input[name=quotaProgrammer]').inputValue(),'22')
  assert.equal(await page.locator('select[name=logo]').inputValue(),'compass')
  assert.equal(await color.inputValue(),'#a9e3ea')
  assert.equal(await accent(),'rgb(169, 227, 234)')
  assert.equal(await page.locator('input[name=question]').last().inputValue(),'Kimler başvurabilir?')
  for(const width of [320,360,390,768,820,1024,1440]){
    await page.setViewportSize({width,height:820})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth),'Yatay taşma, genişlik '+width)
    if(process.env.EVIDENCE_DIR && [390,1440].includes(width)){
      await mkdir(process.env.EVIDENCE_DIR,{recursive:true})
      for (const mode of ['light','dark']){
        if(await page.locator('html').getAttribute('data-mode')!==mode)await page.locator('#siteheader [data-theme]').click()
        await page.locator('.ev-accent').evaluate(el=>el.scrollIntoView({block:'center'}))
        await page.screenshot({animations:'disabled',path:join(process.env.EVIDENCE_DIR,'tema-'+width+'-'+mode+'.png')})
      }
    }
  }
  if(await page.locator('html').getAttribute('data-mode')!=='dark')await page.locator('#siteheader [data-theme]').click()
  assert.equal(await page.locator('html').getAttribute('data-mode'),'dark')
  const selected=new URL(page.url()).search
  await page.goto(host+'/'+selected+'#/')
  await page.locator('.island-title h1').waitFor()
  assert.match(await page.locator('.island-title h1').innerText(),/Kıyı\s+Kampı/)
  assert.equal(await page.locator('.map-art').getAttribute('src'),'assets/amfi.webp')
  assert.equal(await page.locator('.aboard').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(169, 227, 234)')
  await page.goto(host+'/'+selected+'#/arsiv/2026')
  assert.equal(await page.locator('.ar-archive .btn.sun').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 208, 91)')
  await page.goto(host+'/'+selected+'#/sss')
  await page.getByText('Kimler başvurabilir?',{exact:true}).first().waitFor()
  await page.goto(host+'/'+selected+'#/organizasyon/ayarlar')
  await restore.click()
  await page.locator('.ev-settings button[type=submit]').click()
  await page.locator('[data-ev-state]').filter({hasText:'Yayında'}).waitFor()
  await page.reload()
  assert.equal(await color.inputValue(),'#ffd05b')
  assert.equal(await accent(),'rgb(255, 208, 91)')
  assert.deepEqual(errors,[])
})
