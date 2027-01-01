// Capture the seeded interface locally. No credentials or running server required.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import icons from '../assets/icons.js'

assert.equal(process.env.NODE_ENV,'test')
const {dbPath}=await import('../server/base.ts')
assert.equal(dbPath,':memory:')
const {app}=await import('../server/app.ts')
const output=process.env.EVIDENCE_DIR||'output/arayuz'
await mkdir(output,{recursive:true})
const sections=[
  ['Ziyaretçi',0,'2027',['','kamp','program','program/@','jam','oyunlar','duyurular','duyurular/@','sss','sss/basvuru','sayfalar','basvuru','durum','giris','giris/kayit','giris/unuttum','giris/sifre','etkinlikler','etkinlikler/2027','arsiv','arsiv/2026','galeri','galeri/arsiv/2026','belge','belge/ADA-26-014','sonuclar']],
  ['Kış Jam’i',0,'kis',['','kamp','program','jam','oyunlar']],
  ['Arşiv',0,'2026',['','oyunlar','oyun/kiyi','oyun/fener','oyun/ruzgari','sonuclar']],
  ['Başvuru sahibi',10,'2027',['panel','durum','basvuru/duzenle']],
  ['Katılımcı',1,'2027',['panel','hesap','giris','bildirimler','egitimler','egitimler/@','yoklama','yoklama/@','takim','jam','teslim']],
  ['Katılımcı',1,'kis',['takim','takim/gunluk','takim/destek','jam','teslim','belgeler','galeri']],
  ['Eğitmen',5,'2027',['panel','egitmen','egitmen/@','hakedis']],
  ['Yardımcı eğitmen',6,'kis',['panel','egitmen','egitmen/destek','hakedis']],
  ['Jüri',7,'kis',['panel','juri','juri/kiyi']],
  ['Organizatör',8,'2027',['panel','yonetim','yonetim/basvurular','yonetim/puanlama','yonetim/egitimler','yonetim/egitimler/@','yonetim/raporlar','organizasyon','organizasyon/ayarlar','organizasyon/gorevler','organizasyon/butce','organizasyon/kaynaklar','organizasyon/sponsorlar','organizasyon/duyurular','organizasyon/belgeler','hakedis']],
  ['Organizatör',8,'kis',['yonetim/takimlar','yonetim/teslimler','yonetim/oduller','galeri/onay']],
  ['Sistem yöneticisi',9,'2027',['panel','sistem','sistem/kullanicilar']]
]
const widths=[1466,390,320,768]
const views=widths.flatMap(width=>['light','dark'].map(mode=>[width,mode]))
// Open real controls after a fresh route load. For modal screenshots first
// switch theme, since a modal makes the header inert until closed.
const modal=(key,title,trigger,ready='dialog[open]')=>({key,title,trigger,ready,modal:true})
const tab=(key,title,trigger)=>({key,title,trigger,ready:trigger+'[aria-pressed=true]'})
const variants={
  '2027/0:':[
    modal('menu','Menü','#siteheader [data-menu]','dialog[open].ada-menu'),
    modal('etkinlik','Etkinlik değiştir','.hm-compass [data-events],.hm-compass[data-events]','.season-list')
  ],
  '2027/0:galeri/arsiv/2026':[
    modal('fotograf','Fotoğraf ve yorumlar','[data-al=open]','.al-view[open] .al-large img'),
    modal('canli','Canlı duvar','[data-al=live]','.al-live figure')
  ],
  '2027/10:durum':[modal('ozet','Başvuru bilgilerin','[data-ap=details]')],
  '2027/1:panel':[modal('hesap','Hesap menüsü','#siteheader [data-account]','dialog.account-card[open]')],
  '2027/1:egitimler/@':[
    tab('sorular','Atölye soruları','[data-view=questions]'),
    tab('geri-bildirim','Eğitim değerlendirmesi','[data-view=feedback]')
  ],
  'kis/1:galeri':[modal('paylasim','Yeni paylaşım','[data-al=write]','.al-write')],
  '2027/5:egitmen/@':[tab('materyal','Ders içeriği','[data-view=material]')],
  '2027/8:yonetim/basvurular':[modal('inceleme','Başvuruyu incele','[data-review][aria-label^="Lale Duru"]','dialog.ar-record[open] [data-verify]')],
  '2027/8:yonetim/egitimler':[modal('atolye','Atölye ekle','[data-new=lesson]','.sc-dialog')],
  '2027/8:organizasyon/duyurular':[
    tab('takvim','Yayın takvimi','[data-pane=history]'),
    tab('sablon','E-posta şablonları','[data-pane=templates]'),
    tab('posta','Giden kutusu','[data-pane=mail]')
  ],
  '2027/9:sistem':[modal('yeni','Yeni etkinlik','[data-ev-create]','.ev-create')],
  '2027/9:sistem/kullanicilar':[
    modal('davet','Kullanıcı davet et','[data-invite]','.us-editor'),
    modal('roller','Kullanıcı rolleri','[data-edit]','.us-editor')
  ]
}
const server=app.listen(0,'127.0.0.1')
await once(server,'listening')
const baseURL='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})
const audit=[],errors=[],headerByWidth=new Map()
const expected=sections.reduce((n,[,,,paths])=>n+paths.length,0)+Object.values(variants).flat().length
// Compute contrast on flat surfaces by compositing the text and its ancestors.
// Content on illustrations and gradients is checked in the screenshot gallery.
function contrast(){
 const C=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 const cache=new Map()
 function rgba(color){if(!cache.has(color)){C.clearRect(0,0,1,1);C.fillStyle=color;C.fillRect(0,0,1,1);cache.set(color,[...C.getImageData(0,0,1,1).data].map(x=>x/255))}return cache.get(color)}
 const opacity=(p,a)=>[p[0],p[1],p[2],p[3]*a]
 const over=(p,q)=>{const a=p[3]+q[3]*(1-p[3]);if(a===0)return q;return [...[0,1,2].map(i=>(p[i]*p[3]+q[i]*q[3]*(1-p[3]))/a),a]}
 const lum=p=>p.slice(0,3).map(x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4)).reduce((acc,v,i)=>acc+v*[.2126,.7152,.0722][i],0)
 const hex=p=>'#'+p.slice(0,3).map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('')
 const findings=[],all=[]
 for (const el of document.body.querySelectorAll('*')){
  if (el.closest('svg,script,style,option,noscript,.over-art,.footer-invite,.hm-drawing,.atlas-scene,.ar-scenery,.ev-picture,.ocean,button:disabled,select:disabled,input:disabled,[hidden]')||!el.checkVisibility({opacityProperty:true,visibilityProperty:true})||!el.getClientRects().length)continue
  const placeholder=el.matches(':placeholder-shown')
  const label=placeholder?el.placeholder:el.matches('select')?el.selectedOptions[0]?.textContent:el.matches('input,textarea')?el.value:[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join('').trim()
  if(!label||!/[\p{L}\p{N}]/u.test(label))continue
  const cs=getComputedStyle(el,placeholder?'::placeholder':null)
  const size=parseFloat(cs.fontSize),isLarge=size>=24||(+cs.fontWeight>=700&&size>=18.667)
  let bg=[0,0,0,0],fg=rgba(cs.color),skip=false
  if(placeholder)fg=opacity(fg,+cs.opacity)
  let sel=[]
  for(let n=el;n;n=n.parentElement){
   let st=getComputedStyle(n)
   if(st.backgroundImage!=='none'&&!st.backgroundImage.match(/^url\(".*\/paper\.svg"\)$/)&&bg[3]<1){skip=true;break}
   let b=rgba(st.backgroundColor)
   if(n.matches('.gd-rail button[aria-pressed=true]')){
    const pseudo=getComputedStyle(n,'::before')
    b=over(opacity(rgba(pseudo.backgroundColor),+pseudo.opacity),b)
   }
   fg=opacity(over(fg,b),+st.opacity)
   bg=opacity(over(bg,b),+st.opacity)
   if(sel.length<4)sel.unshift(n.tagName.toLowerCase()+(n.className?'.'+String(n.className).split(' ').join('.'):''))
  }
  if(skip||bg[3]<1)continue
  const [a,b]=[lum(bg),lum(fg)].sort((x,y)=>x-y),ratio=(b+.05)/(a+.05)
  all.push(ratio)
  if(ratio<(isLarge?3:4.5))findings.push({sel:sel.join(' '),label:label.slice(0,45),fg:hex(fg),bg:hex(bg),ratio:+ratio.toFixed(3),size})
 }
 return {findings,count:all.length}
}
function inspect({mode,glyph,route,modal}) {
  const issues=[]
  const rect=el=>el.getBoundingClientRect()
  const root=document.documentElement
  const opened=document.querySelector('dialog[open]')
  if(root.scrollWidth>innerWidth)issues.push('Sayfada yatay taşma')
  if(root.dataset.mode!==mode||(JSON.parse(localStorage.getItem('ada:mode'))??'light')!==mode)issues.push('Tema seçimi korunmadı')
  const theme=getComputedStyle(root)
  if(theme.getPropertyValue('--paper').trim()!==(mode==='dark'?'#0e2230':'#fff8e8'))issues.push('Tema zemini uyuşmuyor')
  const buttons=document.querySelectorAll('#siteheader [data-theme],dialog[open] [data-theme]')
  if(!buttons.length)issues.push('Tema düğmesi eksik')
  for(const button of buttons){
    const paths=button.querySelectorAll('svg > *')
    if(button.getAttribute('aria-label')!==(mode==='dark'?'Açık':'Koyu')+' temaya geç'||
       paths.length!==glyph.length||glyph.some(([tag,attr],i)=>paths[i].localName!==tag||
        Object.entries(attr).some(([key,val])=>paths[i].getAttribute(key)!==val)))issues.push('Tema simgesi veya erişilebilir adı hatalı')
  }
  for(const button of document.querySelectorAll('button:not([disabled]),a[href],input,textarea,select')){
    if(!button.checkVisibility({opacityProperty:true,visibilityProperty:true})||!button.getClientRects().length)continue
    if(button.closest('[aria-hidden=true]')||button.matches('input[type=hidden]'))continue
    const labelled=button.getAttribute('aria-labelledby')?.split(/\s+/).some(id=>document.getElementById(id)?.textContent.trim())
    const named=button.getAttribute('aria-label')?.trim()||button.title?.trim()||labelled||
      (button.matches('button,a')&&button.innerText?.trim())||[...(button.labels||[])].some(label=>label.textContent.trim())||
      [...button.querySelectorAll('img[alt]')].some(img=>img.alt.trim())
    if(!named)issues.push('Erişilebilir ad eksik '+button.tagName.toLowerCase()+' '+(button.name||button.className||button.getAttribute('href')||''))
  }
  const controls=[...document.querySelectorAll('.masthead .sitebrand,.direct-nav a,.sea-tools>*')].filter(el=>el.offsetWidth)
  for(const [i,el] of controls.entries()){
    if(rect(el).left<0||rect(el).right>innerWidth||(i&&rect(el).left<rect(controls[i-1]).right-1))issues.push('Üst menüde çakışma')
  }
  const header=controls.filter(el=>el.matches('.sitebrand,.direct-nav a,[data-theme],[data-menu]')).map(el=>{
    const {x,y,width,height}=rect(el)
    return [x,y,width,height].map(v=>Math.round(v))
  })
  const active=document.querySelector('.rolebar a[aria-current]')
  if(active&&(rect(active).left<0||rect(active).right>innerWidth))issues.push('Seçili sekme ekran dışında')
  const links=[...document.querySelectorAll('.direct-nav a')]
  if(links.map(a=>a.hash.slice(2)).join()!=='kamp,program,jam,oyunlar,duyurular')issues.push('Menü sırası değişti')
  const section=route.split('/')[0]
  const current=['oyun','sonuclar'].includes(section)?'oyunlar':section
  for(const a of links)if((a.hash==='#/'+current)!==(a.getAttribute('aria-current')==='page'))issues.push('Seçili menü bağlantısı hatalı')
  if(modal&&!opened)issues.push('Diyalog görünmüyor')
  if(opened) {
    const b=rect(opened)
    if(b.left<0||b.right>innerWidth+1||b.top<0||b.bottom>innerHeight+1)issues.push('Diyalog ekran dışında')
    if(!opened.contains(document.activeElement))issues.push('Klavye odağı diyalog dışında')
  }
  for(const el of document.querySelectorAll('h1,h2,.btn,.mini-btn,.badge,.tabs button,.pano-actions,.arrow,dialog[open]')){
    // The hero wordmark intentionally has a brush and stars extending beyond
    // the text. Check the artwork against the frame, not the glyph box.
    if(el.closest('.ocean')){
      for(const part of [el,...el.querySelectorAll('svg')]){
        if(rect(part).left<0||rect(part).right>innerWidth)issues.push('Kapak başlığı taşıyor')
      }
    }else if(el.clientWidth>1&&el.scrollWidth>el.clientWidth+3)issues.push('İçerik taşıyor '+el.className+' '+el.innerText.slice(0,40))
  }
  const send=opened?.querySelector('.us-editor input[name=email]')?.form.querySelector('button.btn')
  if(send && (rect(send).bottom>rect(opened).bottom || rect(send).top<rect(opened).top))
    issues.push('Davet gönder düğmesi pencerenin dışında')
  const title=document.querySelector('#page h1').innerText.replace(/\s+/g,' ').trim()
  if(!title||/açılamadı|bulunamadı/i.test(title))issues.push(title||'Sayfa başlığı eksik')
  if(section!=='giris'&&document.querySelector('#page .ac-login'))issues.push('İstenen sayfa yerine giriş ekranı yüklendi')
  if(location.hash!=='#/'+route)issues.push('Beklenmeyen sayfa '+location.hash)
  if(document.querySelector('#page [aria-busy=true]'))issues.push('İçerik yüklenmedi')
  for(const img of document.images){
    if(img.currentSrc&&img.isConnected&&img.checkVisibility()&&(!img.complete||!img.naturalWidth))issues.push('Görsel açılamadı '+img.getAttribute('src'))
  }
  return {title,issues:[...new Set(issues)],height:document.documentElement.scrollHeight,header}
}
async function settle(page) {
 await page.evaluate(async()=>{
    const images=[...document.images].filter(img=>img.getAttribute('src'))
    for(const img of images) img.loading='eager'
    await Promise.allSettled(images.map(img=>img.decode()))
    await document.fonts.ready
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 })
}
async function capture(page,entry,state){
 for(const [width,mode] of views){
   await page.setViewportSize({width,height:width>900?796:844})
   const toggle=page.locator('#siteheader [data-theme]')
   if(await page.locator('html').getAttribute('data-mode')!==mode)await toggle.click()
   if(state){
     await page.locator(state.trigger).first().click()
     await page.locator(state.ready).first().waitFor()
   }
   await page.mouse.move(0,0)
   if(!state?.modal)await page.evaluate(()=>window.scrollTo(0,0))
   await settle(page)
   const {title,issues,height,header}=await page.evaluate(inspect,{
     mode,glyph:mode==='dark'?icons.Sun:icons.Moon,route:entry.route,modal:!!state?.modal
   })
   if(!headerByWidth.has(width))headerByWidth.set(width,JSON.stringify(header))
   if(headerByWidth.get(width)!==JSON.stringify(header))issues.push('Üst menü konumu sayfalar arasında değişti')
   const {findings,count}=await page.evaluate(contrast)
   if(!count)issues.push('Ölçülebilir metin yok')
   for(const result of findings)issues.push('Kontrast '+result.ratio+' · '+result.sel+' · '+result.label)
   const file=entry.key+'-'+width+'-'+mode+'.jpg'
   entry.title=state?.title||title
   entry.views.push({width,mode,file,height,header,modal:!!state?.modal,textSamples:count,issues})
   if(issues.length)errors.push([entry.key,width,mode,issues])
   await page.screenshot({path:join(output,file),fullPage:!state?.modal,quality:84,animations:'disabled'})
   if(state?.modal){
     await page.keyboard.press('Escape')
     await page.locator('dialog[open]').waitFor({state:'hidden'})
   }
 }
 audit.push(entry)
 console.log(entry.key,entry.title,entry.views.flatMap(v=>v.issues).join(', '))
}
async function group([label,id,event,paths],index){
 const page=await browser.newPage({baseURL,locale:'tr-TR',reducedMotion:'reduce'})
 page.setDefaultTimeout(15000)
 page.on('pageerror',err=>errors.push([page.url(),err.message]))
 page.on('response',resp=>{if(resp.status()>=400)errors.push([page.url(),resp.status(),resp.url()])})
 if(id)assert.equal((await page.request.post('/api/auth/demo',{data:{id},headers:{'X-Requested-With':'JamAdasi','X-Event':event}})).status(),200)
 for(const path of paths){
   let route=path
   if(path.endsWith('/@')){
     const prefix=path.slice(0,-1)
     const link=await page.locator('#page a[href^="#/'+prefix+'"]').evaluateAll((els,prefix)=>els.find(el=>prefix==='duyurular/'||/^\d+$/.test(el.hash.split('/').pop()))?.hash,prefix)
     assert(link,'Eksik ayrıntı bağlantısı '+path)
     route=link.slice(2)
   }
   const key=[index,event,route.replaceAll('/','-')||'ana-sayfa'].join('-').replace(/[^a-zA-Z0-9-]/g,'')
   const [response]=await Promise.all([
     page.waitForResponse(resp=>new URL(resp.url()).pathname==='/api/session'),
     page.goto('/?event='+event+'&page='+key+'#/'+route)
   ])
   const session=await response.json()
   assert.equal(session.event.id,event,key+' · etkinlik')
   assert.equal(session.user?.id||0,id,key+' · oturum')
   await page.locator('#page:not([aria-busy]) h1').first().waitFor()
   if(path==='panel')assert((await page.locator('.pano-over').innerText()).toLocaleLowerCase('tr').includes(label.toLocaleLowerCase('tr')),key+' · rol')
   const ready={
     'sistem/kullanicilar':'[data-users] [data-edit]',
     'basvuru/duzenle':'form.ap-form',
     'belge/ADA-26-014':'.doc-author',
     'sss/basvuru':'[data-gd-topic=basvuru][aria-pressed=true]',
     'takim/gunluk':'a[href="#/takim/gunluk"][aria-current]',
     'takim/destek':'a[href="#/takim/destek"][aria-current]',
     'yoklama/@':'.lr-history a[aria-current]',
     'program/@':'.lr-detail-nav','egitmen/@':'.lr-detail-nav',
     'egitimler/@':'.lr-detail-nav','yonetim/egitimler/@':'.lr-detail-nav'
   }
   if(ready[path])await page.locator(ready[path]).first().waitFor()
   await capture(page,{label,event,route,key,views:[]})
   for(const state of variants[event+'/'+id+':'+path]||[]){
     await capture(page,{label,event,route,key:key+'--'+state.key,views:[]},state)
   }
 }
 await page.close()
}
// Schedule longer sections first. Each worker uses a separate context and
// keeps its original index, so the gallery order and deep links are stable.
const queue=sections.map((section,i)=>({section,i})).sort((a,b)=>b.section[3].length-a.section[3].length)
async function worker(){
 while(queue.length){
   const {section,i}=queue.shift()
   try{await group(section,i)}
   catch(error){
     const key=section[0]+' '+section[2]
     errors.push([key,error.message])
     console.error(key,error)
   }
 }
}
try{
 await Promise.all([worker(),worker(),worker()])
 if(new Set(audit.map(entry=>entry.key)).size!==expected)errors.push(['Eksik veya yinelenen görünüm',expected,audit.length])
}finally{
 await browser.close()
 server.close()
 audit.sort((a,b)=>parseInt(a.key)-parseInt(b.key))
 const json=JSON.stringify({audit,errors},null,2)
 await writeFile(join(output,'olcumler.json'),json)
 const template=await readFile(new URL('./ui-gallery.html',import.meta.url),'utf8')
 await writeFile(join(output,'index.html'),template.replace('__DATA__',()=>json.replaceAll('<','\\u003c')))
}
console.log(audit.length,'sayfa ve durum,',audit.length*views.length,'görünüm,',errors.length,'uyarı')
assert.deepEqual(errors,[])
