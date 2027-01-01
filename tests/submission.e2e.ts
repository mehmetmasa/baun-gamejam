// NODE_ENV=test node --import tsx --test tests/submission.e2e.ts
import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {chromium, type Page} from 'playwright-core'

assert.equal(process.env.NODE_ENV,'test','Tarayıcı testi yalnız bellek içi veritabanıyla çalışır.')
test('Mobil teslim, jüri sürümü, yayın ve tarayıcı izolasyonu',async t=>{
  const {app}=await import('../server/app.ts')
  const server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close()})
  const addr=server.address()
  assert(addr && typeof addr!=='string')
  const baseURL='http://127.0.0.1:'+addr.port
  const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'})})
  const errors:string[]=[]
  async function open(user:number,path:string,width=1240) {
    const page=await browser.newPage({baseURL,viewport:{width,height:900}})
    page.setDefaultTimeout(15000)
    page.on('pageerror',error=>errors.push(error.message))
    if (user) {
      const response=await page.request.post('/api/auth/demo',{headers:{'X-Requested-With':'JamAdasi','X-Event':'kis'},data:{id:user}})
      assert(response.ok())
    }
    await page.goto('/?event=kis#/'+path)
    return page
  }
  async function inspect(page:Page,name:string) {
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),name+' yatay taşma')
    if (!process.env.EVIDENCE_DIR) return
    await page.evaluate(async()=>{window.scrollTo(0,0);await document.fonts.ready})
    await page.locator('#toast.show').waitFor({state:'detached'})
    await page.screenshot({path:process.env.EVIDENCE_DIR+'/'+name+'.png',fullPage:true,animations:'disabled'})
  }
  async function checkForm(page:Page,name:string) {
    for (const width of [320,768,1466,375]) {
      await page.setViewportSize({width,height:900})
      for (const mode of ['light','dark']) {
        if (await page.locator('html').getAttribute('data-mode')!==mode) await page.locator('#siteheader [data-theme]').click()
        const label=name+'-'+width+'-'+mode
        const bounds=await page.locator('.sf-form').evaluate(form=>{
          const box=form.getBoundingClientRect()
          return [...form.querySelectorAll('button, input, video, .sf-file, .sf-summary, .sf-shots img')].every(el=>{
            const r=el.getBoundingClientRect()
            return !r.width || (r.left>=box.left-1 && r.right<=box.right+1 && r.left>=0 && r.right<=innerWidth+1)
          })
        })
        assert.ok(bounds,label+' form kenarlarını aşıyor')
        if (width===375 || width===1466) await inspect(page,label)
      }
    }
    await page.locator('#siteheader [data-theme]').click()
  }

  // The child writes its own status. Browser automation does not bypass sandbox checks.
  const html=Buffer.from(`<!doctype html><html lang="tr"><body><p>Yükleniyor</p><script>
    const blocked=[]
    try { void parent.document } catch {blocked.push('üst')}
    try { void localStorage.length } catch {blocked.push('depo')}
    fetch('/api/session').catch(()=>{
      if (blocked.length===2 && window.origin==='null') document.querySelector('p').textContent='Yalıtıldı'
    })
  </script></body></html>`)
  try {
    const member=await open(1,'teslim',375)
    const form=member.locator('.sf-form')
    await form.waitFor()
    await inspect(member,'teslim-mobil')
    for (const [field,value] of Object.entries({
      title:'Dalgalar',genre:'Macera',engine:'Canvas',technologies:'JavaScript',description:'Dalgaları geç.',controls:'Yön tuşlarını kullan.'
    })) await form.locator('[name="'+field+'"]').fill(value)
    await form.locator('[type="submit"]').click()
    await form.locator('[value="fener"]').check()
    await form.locator('[data-upload="screenshots"]').setInputFiles('assets/kare-1.webp')
    await form.locator('[data-shots] img').waitFor()
    await form.locator('[name=video]').fill('http://example.test/video')
    await form.locator('[type="submit"]').click()
    assert.ok(await form.locator('[name=video]').evaluate((el:HTMLInputElement)=>!el.validity.valid))
    await form.locator('[data-video-source=upload]').click()
    await form.locator('[data-upload=video]').setInputFiles('tests/fixtures/clip.webm')
    await form.locator('[data-video-remove]').waitFor()
    await member.waitForFunction(()=>document.querySelector('video')!.readyState>=1)
    await checkForm(member,'teslim-gorseller')
    await form.locator('[type="submit"]').click()
    assert.equal(await form.locator('[data-media-summary]').innerText(),'1 ekran görüntüsü · Video yüklendi')
    await form.locator('[data-edit-media]').click()
    await form.locator('[data-video-remove]').waitFor()
    await form.locator('[type="submit"]').click()
    await form.locator('[data-upload="file"]').setInputFiles({name:'dalgalar.html',mimeType:'text/html',buffer:html})
    await form.locator('[data-file-remove]').waitFor()
    await form.locator('[name="source"]').fill('https://example.test/source')
    for(const id of [1,2,3]) await form.locator('[name="duty-'+id+'"]').fill(id===3?'Tasarım':'Programlama')
    await checkForm(member,'teslim-ekip')
    await form.locator('[type="submit"]').click()
    await member.locator('dialog [data-confirm]').click()
    await member.locator('.sb-history [data-final]').click()
    await member.locator('dialog [data-confirm]').click()
    await member.locator('.sb-preview').waitFor()
    await inspect(member,'teslim-kesin')
    const staff=await open(8,'yonetim/teslimler')
    await staff.locator('.sb-groups [data-publish]').waitFor()
    await inspect(staff,'teslim-yonetim')
    await staff.locator('.sb-groups [data-publish]').click()
    await staff.locator('dialog [data-confirm]').click()
    await staff.locator('.sb-groups [data-publish]').waitFor({state:'detached'})
    const game=(await staff.request.get('/api/games?event=kis').then(r=>r.json())).games.find((g:{title:string})=>g.title==='Dalgalar')
    assert(game)
    const guest=await open(0,'oyun/'+game.slug)
    await guest.locator('h1').first().waitFor()
    await guest.locator('[data-trailer]').first().click()
    await guest.waitForFunction(()=>document.querySelector<HTMLVideoElement>('.sb-play video')!.readyState>=1)
    await guest.locator('.sb-play [data-dismiss]').click()
    await guest.locator('[data-html-game]').first().click()
    const frame=guest.locator('.sb-play iframe')
    assert.equal(await frame.getAttribute('sandbox'),'allow-scripts')
    await frame.contentFrame().getByText('Yalıtıldı').waitFor()
    await inspect(guest,'teslim-oyna')
    assert.deepEqual(errors,[])
  } finally {
    await browser.close()
  }
})
