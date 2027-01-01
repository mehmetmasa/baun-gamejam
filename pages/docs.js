import {banner, dialog, esc, go, icon, profile, read, role, stamp, toast} from '../core.js'
import {boat} from '../brand.js'

const example = {
  code: 'ADA-27-014', name: 'Deniz Kaya', type: 'Katılım belgesi', date: '16 Mayıs 2027',
  revoked: false, body: 'Deniz Kaya, Jam Adası Oyun Geliştirme Kampı ve Game Jam etkinliğine katılmıştır.'
}
const allDocs = () => read('issuedDocs', [example])
const normalized = s => String(s || '').trim().toLocaleLowerCase('tr').replace(/\s+/g, ' ')
const codeOf = s => String(s || '').trim().toUpperCase().replace(/\s+/g,'').replace(/[–—]/g,'-')
function selected(route, parts) {
  const code = codeOf(parts[1])
  const name = profile(role() === 'ziyaretci' ? 'katilimci' : role()).name
  const mine = allDocs().filter(d => normalized(d.name) === normalized(name))
  const match = d => codeOf(d.code) === code
  const doc = route === 'belge' ? allDocs().find(match)
    : mine.find(match) || mine.find(d => !d.revoked) || mine[0]
  return {doc, mine, code}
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
  const seal = stamp('JAM ADASI').replace('<svg ', '<svg x="0" y="0" width="161" height="161" ')
  const heading = doc.type.replace(' eğitmen ', ' Eğitmen ').replace(/ belgesi$/i, ' Belgesi')
  const copy = doc.body?.startsWith(doc.name+', ') ? doc.body.slice(doc.name.length+2) : doc.body || example.body
  const title = `${doc.name} · ${doc.type} · ${doc.code}`
  const ripples = Array.from({length:5},(_,i)=>`<path d="M0 ${709+i*9}Q174 ${745+i*9} 352 ${678+i*9}T673 ${654+i*9}" />`).join('')
  return `<svg class="doc-art" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1188 840" width="1188" height="840" role="img" aria-labelledby="${id}-title ${id}-desc" fill="#123955" font-family="DM Sans,Arial,sans-serif">
    <title id="${id}-title">${esc(title)}</title>
    <desc id="${id}-desc">${esc(copy)} ${esc(doc.date)}. Örnek belge.</desc>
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
    <text x="181" y="131" font-size="21" font-weight="600">Oyun Geliştirme Kampı</text>
    ${lettering(heading, 182, 696, 114, 79, 'font-family="Fraunces,Georgia,serif" font-weight="700" letter-spacing="-2.6"')}
    <path d="M84 288Q322 268 536 285Q315 280 86 297Zm46 11q128-17 250-10" fill="#ecae30"/>
    ${lettering(doc.name, 326, 627, 94, 61, 'font-family="Fraunces,Georgia,serif" font-style="italic" font-weight="700" fill="#ab4429" letter-spacing="-1"')}
    ${lettering(copy, 423, 578, 132, 25, 'font-weight="500"')}
    <text x="86" y="607" font-weight="800" font-size="25">${esc(doc.date)}</text>
    <text x="86" y="640" fill="#93612b" font-weight="800" font-size="18" letter-spacing="4">BALIKESİR</text>
    <g transform="translate(442 564) rotate(-14 80 80)" color="#b14023">
      <circle cx="80" cy="80" r="83" fill="#ffefbc"/>${seal}
    </g>
    <text x="87" y="780" fill="#fff9dd" font-weight="800" font-size="19" letter-spacing="3">ÖRNEK  •  ${esc(doc.code)}</text>
  </svg>`
}

export function verifyForm(code='') {
  return `<form class="doc-check" data-check>
    <label class="field"><span>Belge kodu</span><input maxlength="36" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(code)}" placeholder="ADA-27-014" required></label>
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
      ${allDocs().some(d=>d.code===example.code&&!d.revoked)?`<a class="arrow" href="#/belge/${example.code}">Örnek belgeyi gör ${icon('arrow-up-right',17)}</a>`:''}
    </div>
    <div class="doc-postal" aria-hidden="true">
      <div class="doc-stub"><div class="doc-mast">${boat} BAÜN<span>JAM ADASI</span></div>
      <div class="doc-print">${stamp('JAM ADASI')}</div>
      <span>Belge kodu</span><strong>ADA-27-014</strong>
      <img src="assets/yelken.webp" alt=""></div>
    </div>
  </div>`
}
function preview(doc, publicPage) {
  return `<div class="doc-display">
    <div class="doc-frame">
      ${certificate(doc)}
      <button class="btn line small" type="button" data-enlarge>${icon('expand',16)} Büyüt</button>
    </div>
    <div class="doc-details">
      <span class="badge">${icon('badge-check',17)} ${publicPage?'Belge doğrulandı':'Geçerli'}</span>
      <h2>${esc(doc.type)}</h2>
      <p class="doc-author">${esc(doc.name)}</p>
      <p class="doc-copy">${esc(doc.body || example.body)}</p>
      <dl>
        <div><dt>Düzenlenme tarihi</dt><dd>${esc(doc.date)}</dd></div>
        <div><dt>Belge kodu</dt><dd>${esc(doc.code)}</dd></div>
      </dl>
      <div class="row">
      ${publicPage ? `<a href="#/belge" class="btn">${icon('search',18)} Başka belge doğrula</a>` :
        `<button type="button" data-download class="btn sun">${icon('download',18)} PNG indir</button>
         <button type="button" data-print class="btn line">${icon('printer',18)} Yazdır / PDF</button>`}
      </div>
      ${publicPage ? '' : `<div class="doc-share"><a class="arrow" href="#/belge/${encodeURIComponent(doc.code)}">Belgeyi doğrula ${icon('arrow-up-right',17)}</a>
         <button type="button" class="arrow" data-copy>${icon('link',16)} Bağlantıyı kopyala</button></div>`}
      <p class="fine muted doc-note">Örnek belge. Doğrulama yalnızca bu tarayıcıdaki kayıtları kullanır.</p>
    </div>
  </div>`
}
export function render(route,parts) {
  const {doc,mine,code} = selected(route,parts)
  if (route === 'belge') return banner({art:'kutuphane', eyebrow:'Kamp arşivi',title:'Belge doğrulama', description:'Jam Adası’nda düzenlenen belgeleri kodlarıyla sorgula.'}) +
    `<section class="wrap section doc-page">${doc && !doc.revoked ? preview(doc,true) : finder(code,doc?.revoked)}</section>`
  const tabs = mine.length > 1 ? `<nav class="tabs doc-tabs" aria-label="Belgelerim">${mine.map(d=>
    `<a class="${doc===d?'active':''}" href="#/belgeler/${encodeURIComponent(d.code)}">${esc(d.type)} · ${esc(d.code)}</a>`).join('')}</nav>`:''
  const empty = `<div class="paper doc-missing">${stamp('JAM ADASI','scroll-text')}<div>
    <h2>${doc?.revoked?'Bu belge iptal edilmiş':'Henüz belgen yok'}</h2>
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
  const {doc}=selected(route,parts)
  mountVerification(root)
  if(!doc || doc.revoked) return
  root.querySelector('[data-enlarge]')?.addEventListener('click',()=>{
    const modal=dialog(doc.type,`<div tabindex="0" class="doc-scroll">${certificate(doc)}</div>`)
    modal.classList.add('doc-zoom')
  })
  root.querySelector('[data-print]')?.addEventListener('click',()=>window.print())
  root.querySelector('[data-download]')?.addEventListener('click',async e=>{
    const btn=e.currentTarget
    btn.disabled=true
    try {await downloadSVG(root.querySelector('.doc-art'),doc.code)}
    catch {toast('Görsel hazırlanamadı. Yazdır / PDF ile kaydedebilirsin.')}
    finally {btn.disabled=false}
  })
  root.querySelector('[data-copy]')?.addEventListener('click',async ()=>{
    const href=new URL('#/belge/'+encodeURIComponent(doc.code),location.href).href
    try {await navigator.clipboard.writeText(href);toast('Doğrulama bağlantısı kopyalandı.')}
    catch {
      const modal=dialog('Doğrulama bağlantısı',`<label class="field">Bağlantıyı kopyala<input readonly value="${esc(href)}"></label>`)
      modal.querySelector('input').select()
    }
  })
}
