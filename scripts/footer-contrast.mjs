import {chromium} from 'playwright-core'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
assert.equal(process.env.NODE_ENV,'test')
const {dbPath}=await import('../server/base.ts'); assert.equal(dbPath,':memory:')
const {app}=await import('../server/app.ts')
const server=app.listen(0,'127.0.0.1')
await once(server,'listening')
const baseURL='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})
const dir=fileURLToPath(new URL('../output/arayuz/',import.meta.url))
await mkdir(dir,{recursive:true})
const lum=(arr,i=0)=>[0,1,2].map(n=>arr[n+i]/255).map(x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4)).reduce((acc,v,i)=>acc+v*[.2126,.7152,.0722][i],0)
const widths=[320,360,375,390,430,480,540,620,621,640,700,768,820,840,841,900,980,1024,1200,1466,1920]
const results=[]
async function check(id) {
 const page=await browser.newPage({baseURL,locale:'tr-TR',reducedMotion:'reduce'})
 page.setDefaultTimeout(12000)
 await page.route('**/*',route=>{
   if(!route.request().url().startsWith(baseURL+'/'))return route.abort()
   return route.continue()
 })
 await page.goto('/?event='+id+'#/')
 await page.locator('#page:not([aria-busy]) h1').first().waitFor()
 const footer=page.locator('.footer-invite')
 await footer.waitFor()
 const copy=footer.locator('.wrap > div')
 for(const mode of ['light','dark']){
 if(await page.locator('html').getAttribute('data-mode')!==mode)await page.locator('#siteheader [data-theme]').click()
 for(const width of widths) {
   await page.setViewportSize({width,height:844})
   await copy.evaluate(async el=>{el.style.removeProperty('visibility');await document.fonts.ready;el.scrollIntoView({block:'center',behavior:'instant'})})
   const {boxes,fg}=await footer.evaluate(el=>{
     const root=el.getBoundingClientRect()
     const boxes=['h2','p'].map(sel=>{
       const a=el.querySelector(sel).getBoundingClientRect()
       return {left:a.left,top:a.top-Math.floor(root.top),bottom:a.bottom-Math.floor(root.top),right:a.right}
     })
     return {boxes,fg:getComputedStyle(el).color.match(/[0-9]+/g).slice(0,3).map(Number)}
   })
   const png=await footer.screenshot({animations:'disabled'})
   const photo=await sharp(png).removeAlpha().raw().toBuffer()
   await copy.evaluate(el=>el.style.visibility='hidden')
   const plain=await sharp(await footer.screenshot({animations:'disabled'})).removeAlpha().raw().toBuffer()
   assert.equal(photo.length,plain.length)
   const checks=boxes.map((r,j)=>{
    let all=0,bad=0,min=Infinity
    for(let y=Math.floor(r.top);y<r.bottom;y++)for(let x=Math.floor(r.left);x<r.right;x++){
      const i=(x+y*width)*3
      if(lum(photo,i)-lum(plain,i)<.10)continue
      const ratio=(lum(fg)+.05)/(lum(plain,i)+.05);min=Math.min(ratio,min);all++
      if(ratio<(j===0?3:4.5))bad++
    }
    assert(all>250)
    return {all,bad,min:+min.toFixed(3)}
   })
   results.push({id,mode,width,h2:checks[0],p:checks[1]})
 }
 }
 await page.close()
}
try {
 await Promise.all(['2027','kis','2026'].map(check))
 await writeFile(dir+'alt-bant.json',JSON.stringify(results,null,2))
 const failed=results.filter(a=>a.h2.bad>0||a.p.bad>0)
 console.log(results.length,'görünüm,',failed.length,'hata. En düşük başlık ve metin kontrastları',Math.min(...results.map(a=>a.h2.min)),Math.min(...results.map(a=>a.p.min)))
 console.log(failed.slice(0,6))
 assert.equal(failed.length,0)
} finally {await browser.close();server.close()}
