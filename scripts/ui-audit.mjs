// Capture the seeded interface locally. No credentials or running server required.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {chromium} from 'playwright-core'

assert.equal(process.env.NODE_ENV,'test')
const {dbPath}=await import('../server/base.ts')
assert.equal(dbPath,':memory:')
const {app}=await import('../server/app.ts')
const output=process.env.EVIDENCE_DIR||'output/arayuz'
await mkdir(output,{recursive:true})
const sections=[
  ['Ziyaretçi',0,'2027',['','kamp','program','program/@','jam','oyunlar','duyurular','duyurular/@','sss','sayfalar','basvuru','giris','giris/kayit','giris/unuttum','etkinlikler','etkinlikler/2027','arsiv','arsiv/2026','galeri','galeri/arsiv/2026','belge','belge/ADA-26-014','sonuclar']],
  ['Kış Jam’i',0,'kis',['']],
  ['Arşiv',0,'2026',['','oyunlar','oyun/kiyi','sonuclar']],
  ['Başvuru sahibi',10,'2027',['durum','basvuru/duzenle']],
  ['Katılımcı',1,'2027',['panel','hesap','bildirimler','egitimler','egitimler/@','yoklama']],
  ['Katılımcı',1,'kis',['takim','takim/gunluk','takim/destek','jam','teslim','belgeler','galeri']],
  ['Eğitmen',5,'2027',['egitmen','egitmen/@','hakedis']],
  ['Yardımcı eğitmen',6,'kis',['egitmen/destek']],
  ['Jüri',7,'kis',['juri','juri/kiyi']],
  ['Organizatör',8,'2027',['yonetim','yonetim/basvurular','yonetim/puanlama','yonetim/egitimler','yonetim/raporlar','organizasyon','organizasyon/ayarlar','organizasyon/gorevler','organizasyon/butce','organizasyon/kaynaklar','organizasyon/sponsorlar','organizasyon/duyurular','organizasyon/belgeler','hakedis']],
  ['Organizatör',8,'kis',['yonetim/takimlar','yonetim/teslimler','yonetim/oduller','galeri/onay']],
  ['Sistem yöneticisi',9,'2027',['sistem','sistem/kullanicilar']]
]
const views=[[1466,'light'],[1466,'dark'],[390,'light'],[390,'dark'],[320,'light'],[768,'dark']]
const server=app.listen(0,'127.0.0.1')
await once(server,'listening')
const baseURL='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})
const audit=[],errors=[]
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
  const label=placeholder?el.placeholder:el.matches('input,textarea,select')?el.value:[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join('').trim()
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
function inspect(){
  const issues=[]
  const rect=el=>el.getBoundingClientRect()
  if(document.documentElement.scrollWidth>innerWidth)issues.push('Sayfada yatay taşma')
  const controls=[...document.querySelectorAll('.masthead .sitebrand,.direct-nav a,.sea-tools>*')].filter(el=>el.offsetWidth)
  for(const [i,el] of controls.entries()){
    if(rect(el).right>innerWidth||(i&&rect(el).left<rect(controls[i-1]).right-1))issues.push('Üst menüde çakışma')
  }
  const active=document.querySelector('.rolebar a[aria-current]')
  if(active&&(rect(active).left<0||rect(active).right>innerWidth))issues.push('Seçili sekme ekran dışında')
  for(const el of document.querySelectorAll('h1,h2,.btn,.mini-btn,.badge,.tabs button,.pano-actions,.arrow,dialog[open]')){
    // The hero wordmark intentionally has a brush and stars extending beyond
    // the text. Check the artwork against the frame, not the glyph box.
    if(el.closest('.ocean')){
      for(const part of [el,...el.querySelectorAll('svg')]){
        if(rect(part).left<0||rect(part).right>innerWidth)issues.push('Kapak başlığı taşıyor')
      }
    }else if(el.clientWidth>1&&el.scrollWidth>el.clientWidth+3)issues.push('İçerik taşıyor '+el.className+' '+el.innerText.slice(0,40))
  }
  const title=document.querySelector('#page h1').innerText.replace(/\s+/g,' ').trim()
  if(/açılamadı|bulunamadı/i.test(title))issues.push(title)
  return {title,issues:[...new Set(issues)],height:document.documentElement.scrollHeight}
}
async function group([label,id,event,paths],index){
 const page=await browser.newPage({baseURL,locale:'tr-TR',reducedMotion:'reduce'})
 page.setDefaultTimeout(12000)
 page.on('pageerror',err=>errors.push([page.url(),err.message]))
 page.on('response',resp=>{if(resp.status()>=400)errors.push([page.url(),resp.status(),resp.url()])})
 if(id)assert.equal((await page.request.post('/api/auth/demo',{data:{id},headers:{'X-Requested-With':'JamAdasi','X-Event':event}})).status(),200)
 for(let route of paths){
   if(route.endsWith('/@')){
     const prefix=route.slice(0,-1)
     const link=await page.locator('#page a[href^="#/'+prefix+'"]').evaluateAll((els,prefix)=>els.find(el=>prefix==='duyurular/'||/^\d+$/.test(el.hash.split('/').pop()))?.hash,prefix)
     assert(link,'Eksik ayrıntı bağlantısı '+route)
     route=link.slice(2)
   }
   const key=[index,event,route.replaceAll('/','-')||'ana-sayfa'].join('-').replace(/[^a-zA-Z0-9-]/g,'')
   await page.goto('/?event='+event+'&page='+key+'#/'+route)
   await page.locator('#page:not([aria-busy]) h1').first().waitFor()
   await page.evaluate(async()=>{
     for(const img of document.images)img.loading='eager'
     await Promise.all([...document.images].map(img=>img.decode().catch(()=>{})))
     await document.fonts.ready
   })
   const entry={label,event,route,key,views:[]}
   for(const [width,mode] of views){
     await page.setViewportSize({width,height:width>900?796:844})
     await page.evaluate(async mode=>{
       document.documentElement.dataset.mode=mode
       await document.fonts.ready
       await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
     },mode)
     const {title,issues,height}=await page.evaluate(inspect)
     const {findings,count}=await page.evaluate(contrast)
     for(const result of findings)issues.push('Kontrast '+result.ratio+' · '+result.sel+' · '+result.label)
     const file=[1466,390].includes(width)?key+'-'+width+'-'+mode+'.jpg':null
     entry.title=title
     entry.views.push({width,mode,file,height,textSamples:count,issues})
     if(issues.length)errors.push([key,width,mode,issues])
     if(file)await page.screenshot({path:join(output,file),fullPage:true,quality:84})
   }
   audit.push(entry)
   console.log(key,entry.title,entry.views.flatMap(v=>v.issues).join(', '))
 }
 await page.close()
}
try{
 for(let i=0;i<sections.length;i+=3)await Promise.all(sections.slice(i,i+3).map((section,n)=>group(section,i+n)))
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
