import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import test from 'node:test'

test('Kamp albümünde arşiv, canlı duvar, mobil yükleme, yayın, yorum ve bildirim',async t=>{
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
  const page=await browser.newPage({baseURL,viewport:{width:1366,height:900},locale:'tr-TR'})
  const errors:string[]=[]
  page.setDefaultTimeout(10000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('response',r=>{if(r.status()>=400) errors.push(r.status()+' '+r.url())})
  const find=(s:string)=>page.locator(s)
  async function go(section='galeri',event='2027'){
    await page.goto('/?event='+event+'#/'+section)
    await find('.al-album,.al-review').first().waitFor()
    await page.evaluate(()=>document.fonts.ready)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth),'Yatay taşma')
  }
  async function login(id:number){
    const result=await page.request.post('/api/auth/demo',{headers:{'X-Requested-With':'JamAdasi'},data:{id}})
    assert.equal(result.status(),200)
  }
  await go()
  await find('.al-preview').waitFor()
  await go('galeri/arsiv/2026/kare-3')
  await find('.al-view[open]').waitFor()
  assert.match(await find('#al-title').innerText(),/Gece/)
  await page.keyboard.press('Escape')
  await find('.al-view[open]').waitFor({state:'hidden'})
  await find('[data-al=live]').click()
  await find('.al-live figure').waitFor()
  await page.keyboard.press('Escape')
  await login(1)
  await page.setViewportSize({width:390,height:844})
  await go('galeri','kis')
  await find('[data-al=write]').click()
  await find('.al-write [name=title]').fill('Kamp anısı')
  await find('.al-write [name=story]').fill('Atölyeden bir anı')
  await find('.al-write [name=visibility]').selectOption('public')
  await find('.al-write [name=personId]').selectOption('2')
  await find('.al-write [name=media]').setInputFiles('assets/kare-2.webp')
  await find('.al-write [type=submit]').click()
  await find('.al-write').waitFor({state:'hidden'})
  await login(8)
  await go('galeri/onay','kis')
  const post=find('.al-review-item').filter({hasText:'Kamp anısı'})
  await post.locator('[data-state=approved]').click()
  await find('[data-yes]').click()
  await post.locator('[data-state=rejected]').waitFor()
  await login(2)
  await go('galeri','kis')
  await find('.al-print').filter({hasText:'Kamp anısı'}).locator('.al-print-open').click()
  await find('.al-view[open]').waitFor()
  await find('.al-view .al-large img').evaluate(img=>(img as HTMLImageElement).decode())
  await find('.al-add input').fill('<img src="bad"> Yorum')
  await find('.al-add button').click()
  await find('.al-notes p').filter({hasText:'Yorum'}).waitFor()
  assert.equal(await find('.al-notes img').count(),0)
  await find('.al-view [data-al=heart]').click()
  await find('.al-view [aria-pressed=true]').waitFor()
  await find('.al-view [data-al=report]').first().click()
  await find('[name=reason]').fill('Örnek bildirim')
  await find('dialog.ada-modal form button').click()
  await find('dialog.ada-modal [role=status]').waitFor()
  await find('dialog.ada-modal [data-dismiss]').click()
  await find('.al-view [data-al=close]').click()

  // Generate a tiny real video locally, without microphone, camera, or fixture downloads.
  const webm=await page.evaluate(async()=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=64
    const ctx=canvas.getContext('2d')!
    const stream=canvas.captureStream(12)
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'})
    const chunks:Blob[]=[]
    recorder.ondataavailable=event=>chunks.push(event.data)
    const stopped=new Promise<void>(resolve=>{recorder.onstop=()=>resolve()})
    recorder.start()
    for (const color of ['#fbc','#ace','#fea','#8fd']) {
      ctx.fillStyle=color
      ctx.fillRect(0,0,64,64)
      await new Promise(resolve=>setTimeout(resolve,140))
    }
    recorder.stop()
    await stopped
    stream.getTracks().forEach(track=>track.stop())
    return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()))
  })
  await find('[data-al=write]').click()
  await find('.al-write [name=title]').fill('Kamp renkleri')
  await find('.al-write [name=story]').fill('Dört farklı renk.')
  await find('.al-write [name=media]').setInputFiles({name:'renk.webm',mimeType:'video/webm',buffer:Buffer.from(webm)})
  const uploaded=page.waitForResponse(r=>r.url().includes('/api/files?kind=media'))
  await find('.al-write [type=submit]').click()
  const uploadResponse=await uploaded
  assert.equal(uploadResponse.status(),201,await uploadResponse.text())
  await find('.al-write').waitFor({state:'hidden'})
  await login(8)
  await go('galeri/onay','kis')
  const video=find('.al-review-item').filter({hasText:'Kamp renkleri'}).locator('video')
  await find('[data-al=moderate][data-status=reported]').click()
  await find('.al-review-item').filter({hasText:'Örnek bildirim'}).waitFor()
  await find('[data-al=moderate][data-status=reported][aria-pressed=true]').waitFor()
  assert.equal(await video.count(),0)
  await find('[data-al=moderate][data-status=pending]').click()
  await video.waitFor()
  assert.equal(await find('.al-review-item').filter({hasText:'Örnek bildirim'}).count(),0)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth),'Moderasyon filtresi taşıyor')
  await page.waitForFunction(()=>document.querySelector<HTMLVideoElement>('.al-review video')?.videoWidth===64)
  await video.evaluate(async el=>{
    const clip=el as HTMLVideoElement
    clip.muted=true
    await clip.play()
  })
  await page.waitForFunction(()=>document.querySelector<HTMLVideoElement>('.al-review video')?.ended)
  if(process.env.EVIDENCE_DIR) {
    await find('.al-review').screenshot({path:process.env.EVIDENCE_DIR+'/album-onay-mobil.png'})
  }
  const url=await video.getAttribute('src')
  assert.ok(url)
  const part=await page.request.get(url,{headers:{Range:'bytes=0-63'}})
  assert.equal(part.status(),206)
  assert.deepEqual(await part.body(),Buffer.from(webm.slice(0,64)))
  assert.deepEqual(errors,[])
})
