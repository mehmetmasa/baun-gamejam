import test from 'node:test'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'

test('Organizasyon panelinde bütçe, sponsor logosu, alan tahsisi, ikram ve görev akışı',{timeout:60_000},async t=>{
  assert.equal(process.env.NODE_ENV,'test','Tarayıcı testi yalnız bellek içi veritabanıyla çalışır.')
  const {app}=await import('../server/app.ts')
  const server=app.listen(0,'127.0.0.1')
  t.after(()=>{server.close()})
  await once(server,'listening')
  const address=server.address()
  assert(address && typeof address!=='string')
  const baseURL='http://127.0.0.1:'+address.port
  const browser=await chromium.launch({
    ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
    headless:true
  })
  t.after(()=>browser.close())
  const page=await browser.newPage({baseURL,locale:'tr-TR',reducedMotion:'reduce'})
  page.setDefaultTimeout(7500)
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('response',resp=>{if(resp.status()>=400)errors.push(resp.status()+' '+resp.url())})
  const login=await page.request.post('/api/auth/demo',{headers:{'X-Requested-With':'JamAdasi','X-Event':'2027'},data:{id:8}})
  assert.equal(login.status(),200)
  const route=async (sub:string)=>{
    const sections:Record<string,string>={butce:'Bütçe',kaynaklar:'Kaynaklar ve ikram',gorevler:'Görev dağılımı',sponsorlar:'Sponsorlar','':'Organizasyon'}
    await page.goto('/?event=2027#/organizasyon/'+sub)
    await page.getByRole('heading',{level:1,name:sections[sub],exact:true}).waitFor()
    await page.evaluate(()=>document.fonts.ready.then(()=>true))
    const overflow=await page.evaluate(()=>document.body.scrollWidth-innerWidth)
    assert(overflow<=1,sub+' yatay taşma')
  }
  for(const width of [1340,390,320]) {
    await page.setViewportSize({width,height:900})
    for(const sub of ['','gorevler','sponsorlar','kaynaklar','butce']){
      await route(sub)
      if(process.env.EVIDENCE_DIR) await page.screenshot({path:process.env.EVIDENCE_DIR+'/ops-'+sub+width+'.png',fullPage:true})
    }
  }
  const input=(key:string)=>page.locator('dialog [name="'+key+'"]')
  const add=async (key:string)=>page.locator('.op-area button[data-collection="'+key+'"]:not([data-id])').click()
  const submit=async (key:string,text:string)=>{
    const resp=page.waitForResponse(r=>r.url().endsWith('/api/ops/'+key))
    await page.locator('dialog button[type=submit]').click()
    const result=await resp
    assert.equal(result.status(),200,await result.text())
    await page.getByText(text,{exact:true}).first().waitFor()
  }
  await add('budget')
  await input('name').fill('Ulaşım gideri')
  await input('category').fill('Servis')
  await input('amount').fill('125.25')
  await submit('budget','Ulaşım gideri')
  const [csv]=await Promise.all([page.waitForEvent('download'),page.locator('[data-op=report]').click()])
  const content=await readFile(await csv.path(),'utf8')
  assert.ok(content.includes('Ulaşım gideri')&&content.includes('125,25'))
  for(const name of ['Gider dağılımı','Ayni destekler','Etkinlik maliyeti'])assert.ok(content.includes(name))
  const [book]=await Promise.all([page.waitForEvent('download'),page.locator('[data-op=workbook]').click()])
  const workbook=await readFile(await book.path(),'utf8')
  assert.ok(workbook.includes('Ulaşım gideri')&&workbook.includes('ss:Type="Number">125.25<'))
  await page.emulateMedia({media:'print'})
  await page.locator('.op-print').waitFor({state:'visible'})
  assert.equal(await page.locator('.op-ledger').isVisible(),false)
  assert.match(await page.locator('.op-print').innerText(),/Ulaşım gideri/)
  if(process.env.EVIDENCE_DIR) await page.pdf({path:process.env.EVIDENCE_DIR+'/ops-maliyet.pdf',format:'A4',margin:{top:'14mm',bottom:'14mm',left:'14mm',right:'14mm'}})
  await page.emulateMedia({media:'screen'})
  await page.locator('#siteheader [data-theme]').click()
  await page.locator('html[data-mode=dark]').waitFor()
  if(process.env.EVIDENCE_DIR){
    await page.locator('#toast').waitFor({state:'hidden'})
    await page.screenshot({path:process.env.EVIDENCE_DIR+'/ops-butce-dark.png',fullPage:true})
  }
  await route('sponsorlar')
  await add('sponsors')
  await input('name').fill('Körfez Teknoloji')
  await input('category').fill('Bilgisayar')
  await input('url').fill('https://example.test')
  await input('file').setInputFiles('assets/avatar-1.webp')
  await input('in_kind').fill('20 bilgisayar')
  await submit('sponsors','20 bilgisayar')
  await route('kaynaklar')
  const computer=page.locator('.op-entry').filter({hasText:'Dizüstü bilgisayar'})
  await computer.locator('button[data-op=assign]').click()
  await input('team_id').selectOption({index:1})
  await input('qty').fill('2')
  await input('location').fill('Atölye B')
  assert.match(await page.locator('dialog [role=status]').innerText(),/4 adet/)
  assert.equal(await page.locator('dialog').evaluate(el=>el.scrollWidth>el.clientWidth+1),false)
  if(process.env.EVIDENCE_DIR)await page.screenshot({path:process.env.EVIDENCE_DIR+'/ops-tahsis-dark.png'})
  const [assignment]=await Promise.all([
    page.waitForResponse(r=>r.url().endsWith('/api/ops/inventory/assign')),
    page.locator('dialog button[type=submit]').click()
  ])
  assert.equal(assignment.status(),200)
  await computer.filter({hasText:'Atölye B'}).waitFor()
  assert.equal(await computer.count(),2)
  assert.match(await computer.filter({hasText:'Depo'}).innerText(),/4 adet/)
  await add('inventory')
  await input('kind').selectOption('workspace')
  await input('name').fill('Masa Y')
  await input('location').fill('Kat 2')
  await input('team_id').selectOption({index:1})
  await submit('inventory','Masa Y')
  await add('meals')
  await input('name').fill('İkindi çayı')
  await input('menu').fill('Çay ve bisküvi')
  await submit('meals','İkindi çayı')
  await route('gorevler')
  await add('tasks')
  await input('name').fill('Ekip toplantısı')
  await input('person').selectOption({index:1})
  await submit('tasks','Ekip toplantısı')
  const check=page.locator('.op-entry').filter({hasText:'Ekip toplantısı'})
  await check.locator('[data-done]').check()
  await page.locator('.op-entry.is-done').filter({hasText:'Ekip toplantısı'}).waitFor()
  await check.locator('[data-op=remove]').click()
  await page.locator('dialog button[type=submit]').click()
  await check.waitFor({state:'detached'})
  assert.deepEqual(errors,[])
})
