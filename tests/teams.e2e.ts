import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { chromium, type Page } from 'playwright-core'

async function checkLayout(page:Page, mode:string, view:'settings'|'editor'|'card') {
  const modal=view!=='card'
  for (const width of [320,390,1466]) {
    await page.setViewportSize({width,height:width<600?844:796})
    const sizes=await page.evaluate(async()=>{
      await document.fonts.ready
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      const dialog=document.querySelector('dialog[open]')
      const rect=dialog?.getBoundingClientRect()
      return {
        page:document.documentElement.scrollWidth-innerWidth,
        dialog:dialog && dialog.scrollWidth-dialog.clientWidth,
        outside:rect && (rect.left<0 || rect.right>innerWidth)
      }
    })
    const label=view+' / '+mode+' / '+width+' px / '+JSON.stringify(sizes)
    assert.ok(sizes.page<=0,label)
    if (modal) assert.ok(sizes.dialog!==null && sizes.dialog<=0 && !sizes.outside,label)
    if (process.env.EVIDENCE_DIR && width!==320) {
      if (modal) await page.locator('dialog[open]').evaluate(el=>{el.scrollTop=el.scrollHeight})
      else await page.locator('.tz-card').evaluate(el=>{
        const header=document.querySelector('#siteheader')!.getBoundingClientRect()
        const card=el.getBoundingClientRect()
        window.scrollBy({top:card.top-(innerHeight+header.bottom-card.height)/2,behavior:'instant'})
      })
      await page.screenshot({path:join(process.env.EVIDENCE_DIR,`team-${view}-${width}${mode==='dark'?'-dark':''}.png`)})
    }
  }
}

test('Özel fikir alanları iki temada düzenlenir ve kaydedilen yanıtları yalnız takım görür',async t=>{
  assert.equal(process.env.NODE_ENV,'test')
  const {app}=await import('../server/app.ts')
  const server=app.listen(0,'127.0.0.1')
  t.after(()=>{server.close()})
  await once(server,'listening')
  const address=server.address()
  assert.ok(address && typeof address!=='string')
  const baseURL='http://127.0.0.1:'+address.port
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})
  t.after(async()=>{await browser.close()})
  if (process.env.EVIDENCE_DIR) await mkdir(process.env.EVIDENCE_DIR,{recursive:true})
  const errors:string[]=[]
  async function visit(id:number,route='jam') {
    const page=await browser.newPage({baseURL,locale:'tr-TR',reducedMotion:'reduce'})
    page.setDefaultTimeout(10000)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('response',r=>{if(r.status()>=400) errors.push(r.status()+' '+r.url())})
    const login=await page.request.post('/api/auth/demo',{
      data:{id},headers:{'X-Requested-With':'JamAdasi','X-Event':'2027'}
    })
    assert.equal(login.status(),200)
    await page.goto('/?event=2027#/'+route)
    await page.locator('#page h1').first().waitFor()
    return page
  }
  async function theme(page:Page,mode:string) {
    if (await page.locator('html').getAttribute('data-mode')!==mode)
      await page.locator('#siteheader [data-theme]').click()
    assert.equal(await page.locator('html').getAttribute('data-mode'),mode)
  }
  const admin=await visit(8,'yonetim/takimlar')
  const settings=admin.locator('dialog[open] .ta-editor')
  for (const mode of ['dark','light']) {
    await theme(admin,mode)
    await admin.locator('[data-ta=settings]').click()
    await settings.locator('[data-prompt-add]').click()
    await settings.locator('[name=promptLabel]').fill('Ses efekti')
    await settings.locator('[name=promptKind]').selectOption('text')
    await settings.locator('[name=promptCount]').fill('2')
    await checkLayout(admin,mode,'settings')
    await settings.locator(mode==='dark'?'[data-cancel]':'[type=submit]').click()
    await settings.waitFor({state:'hidden'})
  }
  await admin.close()

  const member=await visit(1)
  // Changing the timer must not resize the illustration or shift the content below it.
  for (const width of [320,390,768,1466]) {
    await member.setViewportSize({width,height:844})
    const measurements=await member.locator('.tz-clock').evaluate(async timer=>{
      await document.fonts.ready
      const current=timer.textContent
      const ticket=document.querySelector('.tz-ticket')!
      const passage=document.querySelector('.tz-passage')!
      const rows=['132 g 15:30:09','132 g 15:27:42','111 g 11:11:11','888 g 08:38:44'].map(text=>{
        timer.textContent=text
        const artwork=passage.getBoundingClientRect()
        return {height:ticket.getBoundingClientRect().height,left:artwork.left,width:artwork.width,
          overlap:timer.getBoundingClientRect().right-artwork.left}
      })
      timer.textContent=current
      return rows
    })
    for (const row of measurements) {
      assert.deepEqual(row,measurements[0],'Sayaç değişirken yerleşim kaydı, '+width+' px')
      assert.ok(row.overlap<=0,'Sayaç ile çizim üst üste bindi, '+width+' px')
    }
  }
  const form=member.locator('dialog[open] .tz-modal')
  const prompts=form.locator('[data-prompt-value]')
  for (const mode of ['dark','light']) {
    await theme(member,mode)
    await member.locator('[data-add=idea]').click()
    await prompts.first().waitFor()
    assert.equal(await prompts.count(),2)
    await checkLayout(member,mode,'editor')
    if (mode==='dark') {
      await form.locator('[data-back]').click()
      await form.waitFor({state:'hidden'})
    }
  }
  assert.equal(await form.locator('[name=concepts]').first().inputValue(),'Köprü')
  assert.equal(await form.locator('[name=colors]').first().inputValue(),'#176c84')
  await form.locator('[name=concepts]').nth(0).fill('İskele')
  await form.locator('[name=concepts]').nth(1).fill('Köpük')
  await form.locator('[name=sentences]').fill('Yelkendeki izleri takip et.')
  await prompts.nth(0).fill('Uzakta bir vapur düdüğü')
  await prompts.nth(1).fill('Dalgaların uğultusu')
  await form.locator('[type=submit]').click()
  const card=member.locator('.tz-card')
  await card.filter({hasText:'Uzakta bir vapur düdüğü'}).waitFor()
  await member.reload()
  await card.filter({hasText:'Uzakta bir vapur düdüğü'}).waitFor()
  assert.match(await card.innerText(),/Ses efekti/i)
  assert.match(await card.innerText(),/Dalgaların uğultusu/)
  for (const mode of ['light','dark']) {
    await theme(member,mode)
    await checkLayout(member,mode,'card')
  }
  await member.close()

  const teammate=await visit(2)
  await teammate.locator('.tz-people').getByRole('button',{name:'Deniz Kaya',exact:true}).click()
  const shared=teammate.locator('.tz-card')
  assert.match(await shared.innerText(),/Uzakta bir vapur düdüğü/)
  assert.match(await shared.innerText(),/Dalgaların uğultusu/)
  assert.equal(await shared.locator('[data-add=idea]').count(),0)
  const other=await visit(4)
  await other.locator('.tz-card').waitFor()
  assert.equal(await other.locator('.tz-people [aria-label="Deniz Kaya"]').count(),0)
  assert.deepEqual(errors,[])
})
