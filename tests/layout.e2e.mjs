import {once} from 'node:events'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {after,before,test} from 'node:test'
import {chromium} from 'playwright-core'
import sharp from 'sharp'

let server,browser,baseURL
before(async()=>{
  assert.equal(process.env.NODE_ENV,'test')
  const {app}=await import('../server/app.ts')
  server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  baseURL='http://127.0.0.1:'+server.address().port
  browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})
  if(process.env.EVIDENCE_DIR)await mkdir(process.env.EVIDENCE_DIR,{recursive:true})
})
after(async()=>{await browser?.close();server?.close()})
async function open(t){
  const page=await browser.newPage({baseURL,locale:'tr-TR',reducedMotion:'reduce',viewport:{width:1466,height:796}})
  page.setDefaultTimeout(9000)
  t.after(()=>page.close())
  return page
}
async function settle(page){
  await page.locator('#page:not([aria-busy]) h1').first().waitFor()
  await page.evaluate(async()=>{
    await document.fonts.ready
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  })
}
async function record(page,label){
  if(process.env.EVIDENCE_DIR)await page.screenshot({path:join(process.env.EVIDENCE_DIR,label+'.png')})
}

test('Harita, kış ve arşiv kapaklarında yükseklik, hizalama ve vurgu rengi korunur',async t=>{
  const page=await open(t)
  const expected=new Map()
  const checkAccent=async(selector,label)=>{
    const colors=await page.locator(selector).evaluate(el=>[
      getComputedStyle(document.documentElement).getPropertyValue('--sun').trim(),
      getComputedStyle(el).getPropertyValue('--sun').trim(),
      getComputedStyle(el).backgroundColor
    ])
    assert.deepEqual(colors,['#ffd05b','#ffd05b','rgb(255, 208, 91)'],label)
  }
  for(const event of ['2027','kis','2026']){
    await page.goto('/?event='+event+'#/')
    await page.locator('.aboard').waitFor()
    for(const mode of ['light','dark']){
      if(await page.locator('html').getAttribute('data-mode')!==mode)await page.locator('#siteheader [data-theme]').click()
      await checkAccent('.aboard',event+' '+mode)
      assert.equal(await page.locator('.island-title .brush').evaluate(el=>getComputedStyle(el).color),'rgb(255, 208, 91)')
      for(const width of [320,390,540,620,621,768,999,1024,1200,1466,1920]){
        await page.setViewportSize({width,height:width<600?844:796})
        await settle(page)
        const box=await page.evaluate(()=>{
          const rect=q=>document.querySelector(q).getBoundingClientRect()
          const frame=rect('.ocean')
          const button=rect('.aboard')
          const switcher=rect('.hm-compass')
          const markers=[...document.querySelectorAll('.pin span')].map(e=>e.getBoundingClientRect())
          const nodes=[button,switcher,...markers,rect('.island-title h1'),rect('.hm-where')]
          const collisions=nodes.some((a,i)=>nodes.slice(i+1).some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top))
          const outside=nodes.some(b=>b.left<0||b.right>innerWidth||b.bottom>frame.bottom||b.top<rect('.masthead').bottom)
          return {height:frame.height,when:rect('.hm-where').y,left:button.left,top:button.top,width:button.width,size:button.height,rail:switcher.top,collisions,outside}
        })
        const label=[event,mode,width].join('-')
        assert(!box.collisions&&!box.outside, label+' '+JSON.stringify(box))
        if(!expected.has(width))expected.set(width,box)
        assert.deepEqual(box,expected.get(width),label)
        if(width===1466||width===390)await record(page,label)
      }
    }
  }
  // Eski yanıtlarda oturum ve arşiv farklı etkinlik renkleri taşıyabilir.
  let customColor=false
  await page.route(/\/api\/(session|events\/2026\/public)$/,async route=>{
    const response=await route.fetch()
    const json=await response.json()
    json.config.color=route.request().url().endsWith('/session')?'#a9e3ea':'#ffc79b'
    json.config.customColor=customColor
    await route.fulfill({response,json})
  })
  await page.goto('/?event=kis#/arsiv/2026')
  await settle(page)
  for(const mode of ['dark','light']){
    if(await page.locator('html').getAttribute('data-mode')!==mode)await page.locator('#siteheader [data-theme]').click()
    await checkAccent('.ar-archive .btn.sun','arsiv/2026 '+mode)
  }
  customColor=true
  await page.reload()
  await settle(page)
  for(const mode of ['light','dark']){
    if(await page.locator('html').getAttribute('data-mode')!==mode)await page.locator('#siteheader [data-theme]').click()
    const palette=await page.locator('.ar-archive .btn.sun').evaluate(el=>[
      getComputedStyle(document.documentElement).getPropertyValue('--sun').trim(),getComputedStyle(el).backgroundColor
    ])
    assert.deepEqual(palette,['#a9e3ea','rgb(255, 199, 155)'])
  }
})

test('Ana menü sabittir, aktif, hover ve klavye çizgileri aynı piksel sırasındadır',async t=>{
  const page=await open(t)
  await page.goto('/?event=2027#/')
  await settle(page)
  const positions=()=>page.locator('.masthead .sitebrand,.direct-nav a,.sea-tools>*').evaluateAll(els=>els.map(el=>{
    const {x,y,width,height}=el.getBoundingClientRect()
    return [el.innerText,x,y,width,height]
  }))
  const initial=await positions()
  await page.evaluate(()=>window.scrollTo(0,1000))
  await page.locator('#siteheader:not(.over-art)').waitFor()
  assert.deepEqual(await positions(),initial)
  for(const route of ['kamp','program','jam','oyunlar','duyurular','basvuru','durum','giris','arsiv','program']){
    const old=await page.locator('#page').elementHandle()
    await page.evaluate(path=>{location.hash='#/'+path},route)
    await page.waitForFunction(main=>!main.isConnected,old)
    await settle(page)
    assert.deepEqual(await positions(),initial,route)
    assert.equal(await page.locator('.masthead').count(),1)
  }
  for(const mode of ['light','dark']){
    if(mode==='dark')await page.locator('#siteheader [data-theme]').click()
    const active=page.locator('.direct-nav a[aria-current]')
    const hover=page.locator('.direct-nav a[href="#/jam"]')
    await hover.hover()
    const attrs=el=>{
      const css=getComputedStyle(el,'::after')
      const box=el.getBoundingClientRect()
      return [css.height,box.bottom-parseFloat(css.bottom),getComputedStyle(el).textDecorationLine]
    }
    const line=await active.evaluate(attrs)
    assert.deepEqual(line,['3px',58,'none'])
    assert.deepEqual(await hover.evaluate(attrs),line)
    const shot=await page.locator('.masthead').screenshot()
    const {data,info}=await sharp(shot).removeAlpha().raw().toBuffer({resolveWithObject:true})
    const bar=await page.locator('.masthead').boundingBox()
    // Sample the middle of both links, away from antialiased rounded ends.
    for(const link of [active,hover]){
      const box=await link.boundingBox()
      const x=Math.floor(box.x-bar.x+box.width/2)
      const rows=[]
      for(let y=49;y<64;y++){
        const i=(y*info.width+x)*info.channels
        if(data[i]-data[i+2]>65)rows.push(y)
      }
      assert.deepEqual(rows,[55,56,57],mode)
    }
    await record(page,'menu-'+mode)
    await page.mouse.move(0,0)
    await active.focus()
    await page.keyboard.press('Tab')
    assert(await hover.evaluate(el=>el.matches(':focus-visible')))
    assert.deepEqual(await hover.evaluate(attrs),line)
    assert.equal(await hover.evaluate(el=>getComputedStyle(el,'::after').opacity),'1')
  }
})

test('Oturum açıkken menü yer değiştirmez ve mobil rol çubuğu seçili bölümü gösterir',async t=>{
  const page=await open(t)
  assert.equal((await page.request.post('/api/auth/demo',{data:{id:8},headers:{'X-Requested-With':'JamAdasi','X-Event':'2027'}})).status(),200)
  let positions
  for(const route of ['panel','yonetim/raporlar','organizasyon/belgeler','hakedis']){
    await page.goto('/?event=2027&check='+route+'#/'+route)
    await page.locator('.rolebar a[aria-current]').waitFor()
    for(const width of [1466,1024,540,390,320]){
      await page.setViewportSize({width,height:850})
      await settle(page)
      const visible=await page.locator('.rolebar a[aria-current]').boundingBox()
      assert(visible.x>=0&&visible.x+visible.width<=width,route+' '+width)
      if(width===1466){
        const header=await page.locator('.direct-nav a,.user-journal,.avatar-btn').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().x))
        positions??=header
        assert.deepEqual(header,positions)
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    }
  }
})
