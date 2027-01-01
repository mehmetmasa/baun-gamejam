import { banner, icon, esc, stamp, read, save, role, profile, toast, dialog, refresh, viewState, keepView } from '../core.js'

const scenes = [
  ['Ada hayatı', 'İlk vapurla geldik', 'İskeleye ilk adımımız. Bavullardan birinde sadece kablolar ve iki eski oyun kolu vardı.', 'İskelede bavullarıyla vapurdan inen katılımcılar', 11, 'Ege Akın', 22],
  ['Atölye', 'Kalemin ucunda bir ada', 'Denizi üç ton maviyle çizmeye çalıştık. Sonra bir de güneşin suya vuran sarısını ekledik.', 'Atölyede çizim tabletiyle çalışan bir katılımcı', 12, 'İdil Şen', 36],
  ['Game Jam', 'Gece vardiyası', 'Saat ikiyi geçmişti. Tekneler sonunda dalgaların üstünde batmadan durabiliyordu.', 'Gece bilgisayar başında birlikte kod yazan ekip', 16, 'Deniz Kaya', 41],
  ['Ada hayatı', 'Bir sandalye daha', 'Masa her yemeğe oturduğumuzda biraz daha uzadı. Son akşam yan masadan dört sandalye ödünç aldık.', 'Açık havada uzun bir akşam sofrası', 16, 'Mert Yalçın', 28],
  ['Game Jam', 'Sıra seyircide', 'Oyun ilk defa kendi ekibimizin dışına çıktı. Son bölümde bütün amfi aynı anda sağa dön diye bağırdı!', 'Amfide oyun sunumunu alkışlayan seyirciler', 17, 'Nehir Kurt', 47],
  ['Game Jam', 'Son alkış', 'Bir haftanın son karesi. Konfetileri hâlâ klavyemizin aralarında buluyoruz.', 'Konfetiler altında kupayı kaldıran takım', 17, 'Selin Acar', 54]
].map(([category,title,story,alt,day,author,likes], i) => ({
  id:'kare-' + (i + 1), art:'kare-' + (i + 1), category,title,story,alt,author,likes,date:day + ' Mayıs'
}))
const settings = [
  ['iskele','İskele','Ada hayatı'], ['atolye','Atölye','Atölye'],
  ['degirmen','Değirmen','Game Jam'], ['amfi','Amfi','Game Jam']
]
const filters = ['Tümü','Ada hayatı','Atölye','Game Jam','Sevdiklerim']
const author = () => profile().name
const isStaff = () => ['organizator','yonetici'].includes(role())
const cards = () => read('albumCards', [{
  id:'post-1', art:'degirmen', date:'15 Mayıs', category:'Game Jam', author:'Can Eren', status:'pending',
  title:'Değirmenin gölgesinde', story:'Kâğıt üzerinde denediğimiz ilk oyunu rüzgâr uçurdu. Kaçan kartları toplarken yepyeni bir oyun fikri bulduk.'
}])
export const publishedCards = () => [...cards().filter(item => item.status === 'approved'), ...scenes]
const favourites = () => read('albumHearts', [])
const notes = id => read('albumNotes:' + id, {
  'kare-1':[{name:'Mert Yalçın', text:'O bavulu ben taşıdım!'}],
  'kare-2':[{name:'Ege Akın', text:'O sarı sonradan bizim oyunun rengi oldu.'}],
  'kare-3':[{name:'İdil Şen', text:'Bir saat sonra da martıları ekledik.'}],
  'kare-6':[{name:'Can Eren', text:'Herkesin eline sağlık!'}]
}[id] || [])
const control = (act, label, size = 20) => `<button type="button" data-al="${act}" aria-label="${label}" class="al-circle">${icon({prev:'arrow-left',next:'arrow-right',close:'x'}[act],size)}</button>`

function heart(item) {
  const active = favourites().includes(item.id)
  return `<button class="al-heart" data-al="heart" data-id="${item.id}" aria-pressed="${active}" aria-label="${esc(item.title)} • Sevdiklerim">${icon('heart',18)}<span>${(item.likes || 0) + Number(active)}</span></button>`
}
function photo(item) {
  return `<article class="al-print" data-id="${item.id}">
    <button data-al="open" class="al-print-open" data-id="${item.id}">
      <span class="al-photo"><img loading="lazy" src="assets/${item.art}.webp" alt="${esc(item.alt || item.title)}"></span>
      <span class="al-caption">${esc(item.title)}</span>
    </button>
    <div class="al-meta"><span>${esc(item.author)} <i>·</i> ${item.date}</span>
      <button class="al-bubble" data-al="notes" data-id="${item.id}" aria-label="${esc(item.title)} için yorumlar">${icon('message-circle',17)} <span>${notes(item.id).length}</span></button>
      ${heart(item)}
    </div>
  </article>`
}
function moderation() {
  const entries = cards()
  const labels = {pending:'Onay bekliyor', approved:'Albümde', rejected:'Geri çevrildi'}
  const intro = banner({art:'gece', eyebrow:'Kamp albümü · 2026', title:'Gelen kartpostallar', description:'Katılımcıların yazdığı anıları incele ve albüme ekle.', actions:`<a class="btn sun" href="#/galeri">${icon('images')} Albüme dön</a>`})
  if (!isStaff()) return intro + `<section class="section wrap"><div class="paper stack"><h2>Organizasyon masası</h2><p>Kartpostalları incelemek için organizatör veya sistem yöneticisi profiliyle giriş yap.</p><div><a class="btn" href="#/giris">Profil seç ${icon('arrow-right')}</a></div></div></section>`
  return intro + `<section class="wrap section stack al-review"><h2>Onay bekleyenler (${entries.filter(post => post.status === 'pending').length})</h2>
    ${['pending','approved','rejected'].map(status => {
      const group = entries.filter(p => p.status === status)
      if (!group.length) return status === 'pending' ? '<p class="muted">Tüm kartpostallar incelendi.</p>' : ''
      return (status === 'pending' ? '' : `<h2>${status === 'approved' ? 'Yayımlananlar' : 'Geri çevrilenler'}</h2>`) + group.map(item => `
        <article class="paper al-review-item">
          <img src="assets/${item.art}.webp" alt="">
          <div><p class="eyebrow">${esc(item.author)} · ${item.date}</p><h3>${esc(item.title)}</h3><p>${esc(item.story)}</p></div>
          <div class="row">
            ${Object.keys(labels).filter(s => s !== status).map(s => `<button data-al="review" data-id="${item.id}" data-state="${s}" class="btn small ${s === 'approved' ? 'sun' : 'line'}">${{pending:'İncelemeye al', approved:'Yayımla', rejected:'Geri çevir'}[s]}</button>`).join('')}
          </div>
        </article>`).join('')
    }).join('')}</section>`
}
function writePostcard() {
  if (role() === 'ziyaretci') {
    dialog('Kartpostal yaz', `<div class="stack"><p>Albümde adınla bir anı bırakmak için önce bir kamp profili seç.</p><a class="btn sun" href="#/giris">Giriş yap ${icon('arrow-right')}</a></div>`)
    return
  }
  const mine = cards().filter(c => c.author === author())
  const modal = dialog('Kartpostal yaz', `<form class="al-write stack">
    <fieldset><legend>Kartın ön yüzünü seç</legend><div class="al-pick">${settings.map(([art,title],i) => `<label><input type="radio" name="art" value="${i}" ${i === 0 ? 'checked' : ''}><img alt="" src="assets/${art}.webp">${title}</label>`).join('')}</div></fieldset>
    <label class="field">Kamp günü<select name="date">${Array.from({length:7},(_,i)=> `<option>${11+i} Mayıs</option>`).join('')}</select></label>
    <label class="field">Başlık<input name="title" required minlength="3" maxlength="45" placeholder="O günü birkaç kelimeyle anlat"></label>
    <label class="field">Anın<textarea name="story" required rows="3" minlength="8" maxlength="350" placeholder="Adadan aklında ne kaldı?"></textarea></label>
    <p class="muted fine">${esc(author())} imzalı kartın, ekip onayladıktan sonra 2026 albümünde görünecek. Bu deneme yalnızca bu tarayıcıda saklanır.</p>
    <button class="btn sun">${icon('send',18)} Onaya gönder</button>
    ${mine.length ? `<details><summary>Kartpostallarım (${mine.length})</summary>${mine.map(p=> `<p class="fine">${esc(p.title)} · ${{approved:'Albümde',pending:'Onay bekliyor',rejected:'Geri çevrildi'}[p.status]}</p>`).join('')}</details>` : ''}
  </form>`)
  const form = modal.querySelector('form')
  form.onsubmit = event => {
    event.preventDefault()
    const data = new FormData(form)
    const title = data.get('title').trim(), story = data.get('story').trim()
    if (title.length < 3 || story.length < 8) {
      const invalid = form.elements[title.length < 3 ? 'title' : 'story']
      invalid.setCustomValidity(title.length < 3 ? 'En az 3 karakter yaz.' : 'En az 8 karakter yaz.')
      invalid.reportValidity()
      invalid.oninput = () => invalid.setCustomValidity('')
      return
    }
    const [art, ,category] = settings[data.get('art')]
    save('albumCards', [{ id:'post-' + Date.now(), title, story, art, category, date:data.get('date'), author:author(), status:'pending' }, ...cards()])
    modal.close()
    toast('Kartpostalın onay sırasına girdi.')
    if (isStaff()) refresh()
  }
}

export function render(route, parts) {
  if (parts[1] === 'onay') return moderation()
  return banner({
    art:'gece', eyebrow:'Jam Adası · 2026 arşivi', title:'Kamp albümü',
    description:'İlk vapurdan son alkışa kadar adada geçirdiğimiz yedi gün.',
    actions:`<button type="button" class="btn sun" data-al="write">${icon('mail-plus')} Kartpostal yaz</button>`
  }) + `<section class="wrap section al-album" aria-label="Kamp fotoğrafları">
    <div class="between al-toolbar"><div class="tabs" aria-label="Albüm filtresi">
      ${filters.map((name,i) => `<button type="button" data-al="filter" data-filter="${i}" class="${i===0 ? 'active' : ''}" aria-pressed="${i===0}">${i===4 ? icon('heart',16) : ''}${name}</button>`).join('')}
    </div>
    ${isStaff() ? `<a class="arrow" href="#/galeri/onay">${icon('inbox')} Onay sırası (${cards().filter(c=>c.status==='pending').length})</a>` : `<a class="arrow" href="#/arsiv">${icon('archive',17)} Tüm arşiv ${icon('arrow-up-right',16)}</a>`}
    </div>
    <div class="al-wall"></div>
    <div class="al-tail">${stamp('ADA POSTASI','mail').replace('2027','2026')} <div><p>O hafta neler yaptık?</p><a class="arrow" href="#/oyunlar">Oyunları dene ${icon('arrow-right',18)}</a></div></div>
    <dialog class="al-view" aria-labelledby="al-title">
      <div class="al-frame"><div class="al-large"></div><div class="al-inside"></div></div>
      ${control('close','Kapat')}
    </dialog>
  </section>`
}

export function mount(root,route,parts) {
  if (parts[1] === 'onay') {
    root.addEventListener('click', e => {
      const button = e.target.closest('[data-al="review"]')
      if (!button || !isStaff()) return
      const {id,state} = button.dataset
      save('albumCards', cards().map(item => item.id === id ? {...item, status:state} : item))
      refresh()
      toast({pending:'Kartpostal onay sırasına döndü.',approved:'Kartpostal yayımlandı.',rejected:'Kartpostal geri çevrildi.'}[state])
    })
    return
  }
  const wall = root.querySelector('.al-wall')
  const view = root.querySelector('.al-view')
  const all = publishedCards()
  let current = viewState().albumFilter || 0, list = [], selected
  function display() {
    keepView({albumFilter:current})
    list = all.filter(item => !current || (current === 4 ? favourites().includes(item.id) : item.category === filters[current]))
    for (const button of root.querySelectorAll('[data-filter]')) {
      const active = +button.dataset.filter === current
      button.setAttribute('aria-pressed',active)
      button.classList.toggle('active',active)
    }
    wall.innerHTML = list.map(photo).join('') || `<div class="al-empty">${icon('heart',36)}<h2>Sevdiğin kareler burada biriksin</h2><p>Bir kareyi bu sayfaya eklemek için kalbe dokun.</p><button class="btn line" data-al="filter" data-filter="0">Albüme dön</button></div>`
  }
  function drawNotes() {
    const messages = notes(selected.id)
    const box = view.querySelector('.al-notes')
    box.innerHTML = messages.map(({name,text}) => `<p><b>${esc(name)}</b> ${esc(text)}</p>`).join('') || '<p class="muted">İlk yorumu sen yaz.</p>'
    box.scrollTop = box.scrollHeight
    const count = wall.querySelector(`[data-id="${selected.id}"] .al-bubble span`)
    if (count) count.textContent = messages.length
  }
  function openPhoto(index, focus = false) {
    selected = list[(index + list.length) % list.length]
    const {art, title, alt, author, date, story} = selected
    view.querySelector('.al-large').innerHTML = `
      <img src="assets/${art}.webp" alt="${esc(alt || title)}">
      ${list.length > 1 ? `<div class="al-move">${control('prev','Önceki kare')}<span>${list.indexOf(selected)+1} / ${list.length}</span>${control('next','Sonraki kare')}</div>` : ''}`
    const inside = view.querySelector('.al-inside')
    inside.innerHTML = `<p class="eyebrow">${date} 2026 · ${selected.category}</p>
      <h2 id="al-title">${esc(title)}</h2>
      <p>${esc(story)}</p><div class="between"><strong>${esc(author)}</strong>${heart(selected)}</div>
      <section class="al-notes" aria-label="Yorumlar" aria-live="polite"></section>
      <form class="al-add"><input name="message" aria-label="Yorumun" maxlength="230" required pattern=".*\\S.*" placeholder="Yorum yaz…"><button class="al-circle" aria-label="Yorumu ekle">${icon('send',18)}</button></form>`
    if (!view.open) view.showModal()
    view.scrollTop = 0
    if (focus) inside.querySelector('input').focus()
    else view.querySelector('[data-al="close"]').focus({preventScroll:true})
    drawNotes()
  }
  view.addEventListener('submit',event => {
    event.preventDefault()
    const input = event.target.elements.message
    const text = input.value.trim()
    if (!text) return
    save('albumNotes:' + selected.id, [...notes(selected.id), {name:author(),text}])
    input.value = ''
    drawNotes()
    input.focus()
  })
  function move(direction) { openPhoto(list.indexOf(selected) + direction) }
  view.addEventListener('keydown',event => {
    if (event.target.tagName === 'INPUT' || list.length === 1) return
    if (event.key === 'ArrowLeft') move(-1)
    if (event.key === 'ArrowRight') move(1)
  })
  view.addEventListener('close', () => {
    if (current === 4) display()
    if (view.isConnected && parts[1] && location.hash === '#/galeri/' + parts[1]) history.replaceState(history.state, '', '#/galeri')
  })
  root.addEventListener('click', event => {
    if (event.target === view) return view.close()
    const button = event.target.closest('[data-al]')
    if (!button) return
    const {al,id,filter} = button.dataset
    if (al === 'write') return writePostcard()
    if (al === 'filter') {current = +filter; display()}
    if (al === 'open' || al === 'notes') openPhoto(list.findIndex(item => item.id === id), al === 'notes')
    if (al === 'prev' || al === 'next') {
      move(al === 'prev' ? -1 : 1)
      view.querySelector(`[data-al="${al}"]`).focus({preventScroll:true})
    }
    if (al === 'close') view.close()
    if (al === 'heart') {
      const old = favourites()
      const active = !old.includes(id)
      save('albumHearts',active ? [...old,id] : old.filter(f => f !== id))
      const item = all.find(entry => entry.id === id)
      root.querySelectorAll(`.al-heart[data-id="${id}"]`).forEach(b => {
        b.setAttribute('aria-pressed',active)
        b.querySelector('span').textContent = (item.likes || 0) + Number(active)
      })
      if (current === 4 && !view.open) display()
    }
  })
  display()
  const initial = list.findIndex(item => item.id === parts[1])
  if (initial >= 0) openPhoto(initial)
  return () => { if (view.open) view.close() }
}
