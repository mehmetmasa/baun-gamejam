import {banner, dialog, esc, go, icon, refresh, stamp, toast} from '../core.js'
import {api,session} from '../client.js'
import {boat} from '../brand.js'

const sampleCode = 'ADA-26-014'
const codeOf = s => String(s || '').trim().toUpperCase().replace(/\s+/g,'').replace(/[–—]/g,'-')
let mine=[], verification={}, management
export async function load(route,parts) {
  if(route==='belgeler') mine=await api('/docs/mine')
  if(route==='organizasyon') management=await api('/docs/manage')
  if(route==='belge') {
    const code=codeOf(parts[1])
    verification=/^[A-Z0-9-]{1,36}$/.test(code)?await api('/docs/verify/'+encodeURIComponent(code)):{}
  }
}
function selected(route,parts) {
  const code=codeOf(parts[1])
  if(route==='belge') return {doc:verification.doc,code}
  const doc=code?mine.find(d=>d.code===code):mine.find(d=>!d.revoked)||mine[0]
  return {doc,code}
}

// Fit custom names and organizer-written text into a fixed, printable composition.
const widthOf = str => [...str].reduce((n, c) => n + (/[lijİtı.,! ’']/u.test(c) ? .31 :
  /[MWĞÖÜOÇ@%wm]/u.test(c) ? .91 : /[A-Z0-9Ş]/u.test(c) ? .72 : .57), 0)
function typeset(str, width, height, size) {
  const words = String(str).trim().split(/\s+/)
  while (size >= 8) {
    const max = width / size
    const lines = []
    let line = ''
    for (let word of words) {
      if (line && widthOf(line + ' ' + word) > max) {
        lines.push(line)
        line = ''
      }
      while (widthOf(word) > max) {
        let cut = Math.max(1,Math.floor(max))
        while (widthOf(word.slice(0,cut+1)) <= max) cut++
        lines.push(word.slice(0, cut))
        word = word.slice(cut)
      }
      line += (line ? ' ' : '') + word
    }
    if (line) lines.push(line)
    if (lines.length * size * 1.35 <= height || size === 8) return {size,lines}
    size--
  }
}
function lettering(text, top, width, height, size, attrs='') {
  const block = typeset(text, width, height, size)
  return `<text ${attrs} font-size="${block.size}">${block.lines.map((line,i) =>
    `<tspan x="86" y="${top + block.size * (1 + i*1.35)}">${esc(line)}</tspan>`).join('')}</text>`
}

let serial = 0
function certificate(doc) {
  const id = 'voyage' + (++serial)
  const logo = boat.replace('<svg ', '<svg x="85" y="73" width="78" height="71" ').replaceAll('#0b5080','#fffae9')
  const seal = stamp('JAM ADASI').replace(/ • [0-9]{4} • /,' • '+esc(doc.year)+' • ').replace('<svg ', '<svg x="0" y="0" width="161" height="161" ')
  const headingSize = Math.min(79, Math.floor(660 / widthOf(doc.type)))
  const copy = doc.award ? doc.award + ' · ' + doc.body : doc.body
  const title = `${doc.name} · ${doc.type} · ${doc.code}`
  const ripples = Array.from({length:5},(_,i)=>`<path d="M0 ${709+i*9}Q174 ${745+i*9} 352 ${678+i*9}T673 ${654+i*9}" />`).join('')
  return `<svg class="doc-art" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1188 840" width="1188" height="840" role="img" aria-labelledby="${id}-title ${id}-desc" fill="#123955" font-family="DM Sans,Arial,sans-serif">
    <title id="${id}-title">${esc(title)}</title>
    <desc id="${id}-desc">${esc(copy)} ${esc(doc.eventName)} · ${esc(doc.date)}.</desc>
    <defs>
      <clipPath id="${id}-sea">
        <path d="M0 694Q169 730 348 663C520 594 601 661 692 493S816 148 1041 193Q1151 218 1188 186V840H0Z"/>
      </clipPath>
      <pattern id="${id}-grain" width="41" height="26" patternUnits="userSpaceOnUse">
        <path d="M2 9h2m11 12h1m8-17h2m11 9h1M0 22h1" stroke="#916735" stroke-linecap="round" stroke-width="1.35" opacity=".09"/>
      </pattern>
    </defs>
    <rect width="1188" height="840" fill="#fffae9"/>
    <rect width="1188" height="840" fill="url(#${id}-grain)"/>
    <g clip-path="url(#${id}-sea)">
      <rect width="1188" height="840" fill="#086ca0"/>
      <image href="assets/yelken.webp" x="-363" y="176" width="1885" height="699" preserveAspectRatio="xMidYMid slice"/>
      <g fill="none" stroke="#ffe5a0" stroke-width="1.8" opacity=".45">${ripples}</g>
    </g>
    <g stroke="#c58c38" fill="none">
      <path d="M0 686Q169 722 348 655C520 586 593 653 684 485S808 140 1041 185Q1151 210 1188 175" stroke-width="2.5"/>
      <path d="M961 91q-39-3-56 22 0-34-40-43m217 36q-20-3-34 12-3-18-25-22m-196 24q-17-9-33 0-1-20-20-26" stroke-width="5" stroke-linecap="round"/>
    </g>
    <g stroke="#e8be70" fill="none">
      <rect x="23" y="23" width="1142" height="794" stroke-width="4"/>
      <rect x="31" y="31" width="1126" height="778" stroke-width="1.5"/>
      <path d="M31 71q40-4 40-40M1117 31q4 40 40 40M31 769q40 4 40 40m1046 0q4-40 40-40" stroke-width="3"/>
    </g>
    <g color="#123955">${logo}</g>
    <text x="181" y="102" font-weight="900" font-size="24" letter-spacing="3">BAÜN  ·  JAM ADASI</text>
    <g transform="translate(95 0)">${lettering(doc.eventName+' · '+doc.year,111,588,55,21,'font-weight="600"')}</g>
    <text x="86" y="256" font-family="Fraunces,Georgia,serif" font-size="${headingSize}" font-weight="700" letter-spacing="-.025em">${esc(doc.type)}</text>
    <path d="M84 288Q322 268 536 285Q315 280 86 297Zm46 11q128-17 250-10" fill="#ecae30"/>
    ${lettering(doc.name, 326, 627, 94, 61, 'font-family="Fraunces,Georgia,serif" font-style="italic" font-weight="700" fill="#ab4429" letter-spacing="-1"')}
    ${lettering(copy, 423, 578, 132, 25, 'font-weight="500"')}
    <text x="86" y="607" font-weight="800" font-size="25">${esc(doc.date)}</text>
    <text x="86" y="640" fill="#93612b" font-weight="800" font-size="18" letter-spacing="4">BALIKESİR</text>
    <g transform="translate(442 564) rotate(-14 80 80)" color="#b14023">
      <circle cx="80" cy="80" r="83" fill="#ffefbc"/>${seal}
    </g>
    <text x="87" y="780" fill="#fff9dd" font-weight="800" font-size="19" letter-spacing="3">${esc(doc.code)}</text>
  </svg>`
}

export function verifyForm(code='') {
  return `<form class="doc-check" data-check>
    <label class="field"><span>Belge kodu</span><input maxlength="36" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(code)}" placeholder="${sampleCode}" required></label>
    <button type="submit" class="btn sun">${icon('search',19)} Doğrula</button>
  </form>`
}
function finder(code, revoked) {
  const title = revoked ? 'Bu belge iptal edilmiş' : code ? 'Belge bulunamadı' : 'Belgeni kontrol et'
  const note = revoked ? 'Bu kodla düzenlenen belge artık geçerli değil. Ayrıntılar için kamp ekibiyle görüşebilirsin.'
    : code ? 'Kodu belgenin üzerindekiyle karşılaştırıp yeniden dene.' : 'Belgenin sol alt köşesindeki kodu gir. Geçerli bir kodla belge sahibini ve düzenlenme tarihini görebilirsin.'
  return `<div class="doc-find">
    <div class="doc-search-copy">
      <h2>${title}</h2>
      <p class="muted">${note}</p>
      ${verifyForm(code)}
      ${session.demo?`<a class="arrow" href="#/belge/${sampleCode}">Örnek belgeyi gör ${icon('arrow-up-right',17)}</a>`:''}
    </div>
    <div class="doc-postal" aria-hidden="true">
      <div class="doc-stub"><div class="doc-mast">${boat} BAÜN<span>JAM ADASI</span></div>
      <div class="doc-print">${stamp('JAM ADASI')}</div>
      <span>Belge kodu</span><strong>${sampleCode}</strong>
      <img src="assets/yelken.webp" alt=""></div>
    </div>
  </div>`
}
function preview(doc, publicPage) {
  return `<div class="doc-display">
    <div class="doc-frame">
      ${certificate(doc)}
      <button class="btn line small" type="button" data-enlarge aria-haspopup="dialog">${icon('expand',16)} Büyüt</button>
    </div>
    <div class="doc-details">
      <span class="badge">${icon('badge-check',17)} ${publicPage?'Belge doğrulandı':'Geçerli'}</span>
      <h2>${esc(doc.type)}</h2>
      <p class="doc-author">${esc(doc.name)}</p>
      <p class="doc-copy">${esc(doc.body)}</p>
      <dl>
        <div><dt>Etkinlik</dt><dd>${esc(doc.eventName)} · ${esc(doc.year)}</dd></div>
        ${doc.award?`<div><dt>Ödül</dt><dd>${esc(doc.award)}</dd></div>`:''}
        <div><dt>Düzenlenme tarihi</dt><dd>${esc(doc.date)}</dd></div>
        <div><dt>Belge kodu</dt><dd>${esc(doc.code)}</dd></div>
      </dl>
      <div class="row">
      ${publicPage ? `<a href="#/belge" class="btn">${icon('search',18)} Başka belge doğrula</a>` :
        `<a href="/api/docs/pdf/${encodeURIComponent(doc.code)}?event=${encodeURIComponent(session.event.id)}" class="btn sun" download>${icon('download',18)} PDF indir</a>
         <button type="button" data-download class="btn line">${icon('image-down',18)} PNG indir</button>`}
      </div>
      ${publicPage ? '' : `<div class="doc-share"><a class="arrow" href="#/belge/${encodeURIComponent(doc.code)}">Belgeyi doğrula ${icon('arrow-up-right',17)}</a>
         <button type="button" class="arrow" data-copy>${icon('link',16)} Bağlantıyı kopyala</button></div>`}
      <p class="fine muted doc-note">Doğrulama kodunu bilen herkes bu belgenin içeriğini görebilir.</p>
    </div>
  </div>`
}
export function render(route,parts) {
  if(route==='organizasyon') return organizer()
  const {doc,code} = selected(route,parts)
  if (route === 'belge') return banner({art:'kutuphane', eyebrow:'Kamp arşivi',title:'Belge doğrulama', description:'Jam Adası’nda düzenlenen belgeleri kodlarıyla sorgula.'}) +
    `<section class="wrap section doc-page">${doc && !doc.revoked ? preview(doc,true) : finder(code,verification.revoked)}</section>`
  const tabs = mine.length > 1 ? `<nav class="tabs doc-tabs" aria-label="Belgelerim">${mine.map(d=>
    `<a ${doc===d?'aria-current="page"':''} href="#/belgeler/${encodeURIComponent(d.code)}">${esc(d.eventName)} ${esc(d.year)} · ${esc(d.award||d.type)}${d.revoked ? " (İptal)" : ""}</a>`).join('')}</nav>`:''
  const empty = `<div class="paper doc-missing">${stamp('JAM ADASI','scroll-text')}<div>
    <h2>${doc?.revoked?'Bu belge iptal edilmiş':code?'Belge bulunamadı':'Henüz belgen yok'}</h2>
    <p class="muted">${doc?.revoked ? 'İptal edilen belgeni kullanamazsın. Ayrıntılar için kamp ekibiyle görüşebilirsin.' : 'Kamp ekibi senin için bir belge düzenlediğinde burada göreceksin.'}</p>
    <a class="arrow" href="#/belge">Kodla belge sorgula ${icon('arrow-right',17)}</a></div></div>`
  return banner({art:'iskele',eyebrow:'Kamp günlüğü',title:'Belgelerim',description:'Jam Adası’ndan hatıranı indir veya doğrulama bağlantısını paylaş.'}) +
    `<section class="wrap section doc-page">${tabs}${doc && !doc.revoked ? preview(doc,false) : empty}</section>`
}

async function asData(uri) {
  const res=await fetch(uri)
  if (!res.ok) throw new Error('Dosya okunamadı')
  const blob=await res.blob()
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
async function downloadSVG(art,code) {
  // Resolve every relative asset before rasterizing. SVG images can't load external fonts.
  const svg=art.cloneNode(true)
  const [photo,...fonts]=await Promise.all([asData('assets/yelken.webp'),...[0,1,2,3,4,5].map(n=>asData('assets/font-'+n+'.woff2'))])
  svg.querySelector('image').setAttribute('href',photo)
  const style=document.createElementNS('http://www.w3.org/2000/svg','style')
  style.textContent=fonts.map((data,i)=>`@font-face{font-family:'${i<2?'DM Sans':'Fraunces'}';font-weight:${i<2?'400 900':'700'};font-style:${i===2||i===3?'italic':'normal'};src:url(${data}) format('woff2');unicode-range:${i%2?'U+0000-00FF,U+0131,U+2000-206F':'U+0100-0130,U+0132-02FF,U+0300-036F,U+1E00-1EFF'};}`).join('')
  svg.prepend(style)
  svg.setAttribute('width','2376')
  svg.setAttribute('height','1680')
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'}))
  try {
    const image=new Image()
    image.src=url
    await image.decode()
    const canvas=document.createElement('canvas')
    canvas.width=2376; canvas.height=1680
    canvas.getContext('2d').drawImage(image,0,0)
    const png=await new Promise(resolve=>canvas.toBlob(resolve))
    if (!png) throw new Error('Görsel oluşturulamadı')
    const a=document.createElement('a')
    a.download=code+'.png'
    a.href=URL.createObjectURL(png)
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  } finally { URL.revokeObjectURL(url) }
}
export function mountVerification(root) {
  const form=root.querySelector('[data-check]')
  if(form) {
    const input=form.elements.code
    input.addEventListener('input',()=>input.setCustomValidity(''))
    form.addEventListener('submit',e=>{
      e.preventDefault()
      const code=codeOf(input.value)
      if (!code || !/^[A-Z0-9-]+$/.test(code)) {
        input.setCustomValidity('Harf, rakam ve kısa çizgiden oluşan belge kodunu gir.')
        input.reportValidity()
        return
      }
      go('belge/'+encodeURIComponent(code))
    })
  }
}

export function mount(root,route,parts) {
  if(route==='organizasyon') return mountOrganizer(root)
  const {doc}=selected(route,parts)
  mountVerification(root)
  if(!doc || doc.revoked) return
  root.querySelector('[data-enlarge]')?.addEventListener('click',()=>{
    const modal=dialog(doc.type,`<p class="doc-zoom-hint fine muted">${icon('arrow-left-right',17)} Belgenin tamamını görmek için yana kaydır.</p>
      <div tabindex="0" role="region" aria-label="Büyütülmüş belge" class="doc-scroll">${certificate(doc)}</div>`)
    modal.classList.add('doc-zoom')
  })
  root.querySelector('[data-download]')?.addEventListener('click',async e=>{
    const btn=e.currentTarget
    btn.disabled=true
    try {await downloadSVG(root.querySelector('.doc-art'),doc.code)}
    catch {toast('Görsel hazırlanamadı. PDF olarak indirebilirsin.')}
    finally {btn.disabled=false}
  })
  root.querySelector('[data-copy]')?.addEventListener('click',async ()=>{
    const href=new URL('/#/belge/'+encodeURIComponent(doc.code),location.origin).href
    try {await navigator.clipboard.writeText(href);toast('Doğrulama bağlantısı kopyalandı.')}
    catch {
      const modal=dialog('Doğrulama bağlantısı',`<label class="field">Bağlantıyı kopyala<input readonly value="${esc(href)}"></label>`)
      modal.querySelector('input').select()
    }
  })
}

function organizer() {
  const {titles,preferences:p,documents,candidates}=management
  const archived=session.event.state==='archived'
  const ready=candidates.filter(c=>c.eligible).length
  const controls=archived ? '' : `
    <details class="paper doc-settings">
      <summary class="between"><strong>${icon('sliders-horizontal')} Belge koşulları ve şablonlar</strong>
        <span class="badge">${p.automatic?'Otomatik düzenleme açık':'Elle düzenleme'} ${icon('chevron-down',17)}</span>
      </summary>
      <form class="stack" data-pref>
        <label class="row"><input type="checkbox" name="automatic"${p.automatic?' checked':''}>Koşullar sağlandığında otomatik düzenle</label>
        <fieldset class="doc-rules">
          <legend>Gerekli tamamlama oranları</legend>
          <div class="grid2">
            <label class="field">Katılımcı devamı (%)
              <input type="number" min="0" max="100" step="1" name="minimum" value="${p.minimum??''}" placeholder="Kampın devam oranı">
            </label>
            ${[['juryMinimum','Jüri değerlendirmeleri'],['instructorMinimum','Eğitmenin atölyeleri'],
              ['assistantMinimum','Yardımcı eğitmenin atölyeleri']].map(([key,title])=>
              `<label class="field">${title} (%)
                <input type="number" min="1" max="100" step="1" required name="${key}" value="${p[key]}">
              </label>`).join('')}
          </div>
          <p class="fine muted">Katılımcı belgeleri tüm yoklamalar kesinleşince düzenlenir. Eğitmenler ve yardımcıları için yalnızca görev aldıkları atölyeler sayılır.</p>
          <p class="fine muted">Jüri ve ödül belgeleri sonuçlar açıklandığında düzenlenir. Jüri üyesinin yalnızca puan verebildiği oyunlardaki onaylı değerlendirmeleri sayılır.</p>
        </fieldset>
        <h3>Belge metinleri</h3>
        <div class="grid2 doc-templates">${Object.entries(titles).map(([k,title])=>
          `<label class="field">${esc(title)}<textarea minlength="5" maxlength="220" required rows="3" name="${k}">${esc(p.templates[k])}</textarea></label>`
        ).join('')}</div>
        <div class="between"><p class="fine muted">Yalnızca yeni belgeler bu metinlerle düzenlenir.</p>
          <button type="submit" class="btn">Ayarları kaydet</button></div>
        <p hidden role="alert"></p>
      </form>
    </details>
    <section class="paper stack">
      <div class="between">
        <h2>Belge bekleyenler</h2>
        ${ready?`<button class="btn sun" data-issue>${icon('badge-check')} ${ready} belgeyi düzenle</button>`:''}
      </div>
      ${candidates.length?`<ul class="doc-ledger">${candidates.map(c=>
        `<li><div><strong>${esc(c.name)}</strong><p class="muted fine">${esc(titles[c.role])} · ${esc(c.detail)}</p></div>
        <span class="badge ${c.eligible?'gold':''}">${c.eligible?'Uygun':'Bekliyor'}</span></li>`).join('')}</ul>`:
        `<p class="muted">${session.event.phase==='application'||session.event.state==='draft'?'Eğitim dönemi başladığında katılım koşullarını buradan izleyebilirsin.':'Belge bekleyen kimse yok.'}</p>`}
    </section>`
  return banner({eyebrow:esc(session.event.name),title:'Belge yönetimi',
    description:archived?'Arşivdeki belgeleri incele ve gerektiğinde iptal et.':'Belge koşullarını belirle, katılım kayıtlarını incele ve belgeleri düzenle.'})
    + `<div class="wrap section stack doc-page">${controls}
      <section class="paper stack">
        <div class="between"><h2>Düzenlenen belgeler</h2><span class="badge">${documents.length} kayıt</span></div>
        ${documents.length?`<label class="field">İsme veya belge koduna göre ara<input type="search" data-filter placeholder="İsim ya da belge kodu gir"></label>
          <ul class="doc-ledger">${documents.map((d,i)=>
            `<li><div><strong>${esc(d.name)}</strong><p class="muted fine">${esc(d.type)} · ${esc(d.date)}</p>
              <p class="fine">${esc(d.code)}</p></div>
              ${d.revoked?`<div><b>İptal edildi</b><p class="muted fine">${esc(d.reason)}</p></div>`:
                `<div class="row"><a class="arrow" href="#/belge/${encodeURIComponent(d.code)}">Görüntüle ${icon('arrow-up-right',16)}</a>
                  <button class="btn line small" data-revoke="${i}">İptal et</button></div>`}
            </li>`).join('')}</ul>
            <p class="muted" data-no-docs hidden>Bu aramayla eşleşen belge yok.</p>`:
          '<p class="muted">Bu etkinlik için henüz belge düzenlenmedi.</p>'}
      </section>
    </div>`
}
async function send(form,path,payload,success) {
  const btn=form.querySelector('button[type=submit]')
  const error=form.querySelector('[role=alert]')
  const modal=form.closest('dialog')
  btn.disabled=true
  error.hidden=true
  try {
    const result=await api('/docs/'+path,payload)
    if(!form.isConnected) return
    modal?.close()
    toast(success(result))
    refresh()
  } catch(e) {
    error.textContent=e.message
    error.hidden=false
  } finally { btn.disabled=false }
}

function mountOrganizer(root) {
  const {documents,titles}=management
  const prefs=root.querySelector('[data-pref]')
  prefs?.addEventListener('submit',e=>{
    e.preventDefault()
    const fd=new FormData(prefs)
    const minimum=fd.get('minimum')
    send(prefs,'settings',{
      minimum:minimum===''?null:Number(minimum),
      juryMinimum:Number(fd.get('juryMinimum')),
      instructorMinimum:Number(fd.get('instructorMinimum')),
      assistantMinimum:Number(fd.get('assistantMinimum')),
      automatic:fd.has('automatic'),
      templates:Object.fromEntries(Object.keys(titles).map(k=>[k,String(fd.get(k)).trim().replace(/\s+/gu,' ')]))
    },()=> 'Belge ayarları kaydedildi.')
  })
  root.querySelector('[data-filter]')?.addEventListener('input',e=>{
    const term=e.target.value.trim().toLocaleLowerCase('tr')
    let count=0
    e.target.closest('section').querySelectorAll('li').forEach((li,i)=>{
      const d=documents[i]
      li.hidden=!(d.name.toLocaleLowerCase('tr').includes(term)||d.code.includes(e.target.value.trim().toUpperCase()))
      if(!li.hidden) count++
    })
    root.querySelector('[data-no-docs]').hidden=!!count
  })
  root.querySelector('[data-issue]')?.addEventListener('click',()=>{
    const modal=dialog('Belgeleri düzenle',`<form class="stack">
      <p>Kaydedilen koşulları karşılayan herkese belge düzenlenecek ve bildirim gönderilecek. Kayıtlar düzenleme sırasında tekrar kontrol edilir.</p>
      <p role="alert" hidden></p>
      <button class="btn" type="submit">Düzenle ve bildir</button>
    </form>`)
    modal.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      send(e.target,'issue',{},r=>r.count?`${r.count} belge düzenlendi.`:'Yeni belge düzenlenmedi.')
    }
  })
  root.querySelectorAll('[data-revoke]').forEach(button=>button.onclick=()=>{
    const d=documents[button.dataset.revoke]
    const modal=dialog('Belgeyi iptal et',`<form class="stack">
      <p><strong>${esc(d.name)} · ${esc(d.type)}</strong></p>
      <p>${esc(d.code)} kodlu belge artık doğrulanamayacak. Bu işlem geri alınamaz.</p>
      <label class="field">İptal gerekçesi<textarea name="reason" minlength="5" maxlength="300" required></textarea></label>
      <p role="alert" hidden></p>
      <button class="btn" type="submit">İptali onayla</button>
    </form>`)
    modal.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      send(e.target,'revoke',{code:d.code,reason:e.target.elements.reason.value},()=> 'Belge iptal edildi.')
    }
  })
}
