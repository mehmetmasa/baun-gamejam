import {banner,icon,esc,stamp,toast,dialog,refresh,viewState,keepView} from '../core.js'
import {api,session,upload,download,switchEvent} from '../client.js'

const categories = ['Ada hayatı','Atölye','Game Jam']
const artOptions = [['iskele','İskele'],['atolye','Atölye'],['degirmen','Değirmen'],['amfi','Amfi']]
const labels = {pending:'Onay bekliyor', approved:'Albümde', rejected:'Geri çevrildi'}
const member = () => session.user?.roles.some(r => ['katilimci','egitmen','yardimci','juri','organizator','yonetici'].includes(r))
const staff = () => session.user?.admin || session.user?.roles.includes('organizator')
const canPost = () => staff() || session.user?.roles.includes('katilimci')
const isArchive = () => !!page.archive || page.event.state==='archived'
const canReact = () => member() && !isArchive()
const status = (item) => item.visibility==='event' ? 'Etkinliğe özel' : 'Herkese açık'
const enc = encodeURIComponent
let page, latest = 0

function photoUrl(item,eventId) {
  if (item.art) return 'assets/'+enc(item.art)+'.webp'
  return esc(download(item.fileId,eventId))
}
function media(item,{large=false,eventId=page.event.id,live=false}={}) {
  const src = photoUrl(item,eventId), alt = esc(item.alt || item.title)
  if (item.video) return `<video aria-label="${alt}" src="${src}" playsinline preload="metadata" ${large?'controls':''} ${live?'muted autoplay':''}></video>${large?'':'<span class="al-play">'+icon('play',22)+' Video</span>'}`
  return `<img ${large?'':'loading="lazy"'} src="${src}" alt="${alt}">`
}
function tags(item) {
  return `<div class="row al-tags">${[status(item),item.person && '@'+item.person,item.team && '#'+item.team].filter(Boolean).map(tag=>`<span class="badge">${esc(tag)}</span>`).join('')}</div>`
}
function heart(item) {
  if (!canReact()) return `<span class="al-heart" aria-label="${item.likes} beğeni">${icon('heart',17)} ${item.likes}</span>`
  return `<button class="al-heart" data-al="heart" data-id="${esc(item.id)}" aria-pressed="${item.liked}" aria-label="${esc(item.title)} beğeni">${icon('heart',18)}<span>${item.likes}</span></button>`
}
function photo(item) {
  return `<article class="al-print" data-id="${esc(item.id)}">
    <button data-al="open" class="al-print-open" data-id="${esc(item.id)}" aria-haspopup="dialog">
      <span class="al-photo">${media(item)}${item.visibility==='event'?'<span class="al-private">'+icon('lock',14)+' Etkinliğe özel</span>':''}</span>
      <span class="al-caption">${esc(item.title)}</span>
    </button>
    <div class="al-meta"><span>${esc(item.author)} <i>·</i> ${esc(item.date)}</span>
      <button class="al-bubble" data-al="notes" data-id="${esc(item.id)}" aria-label="${esc(item.title)} için yorumlar">${icon('message-circle',17)} <span>${item.commentCount}</span></button>
      ${heart(item)}
    </div>
  </article>`
}

const control = (act,label) => `<button type="button" data-al="${act}" aria-label="${label}" class="al-circle">${icon({prev:'arrow-left',next:'arrow-right',close:'x'}[act])}</button>`
const query = obj => new URLSearchParams(Object.entries(obj).filter(([,v]) => v)).toString()
const detailPath = (id,extra={}) => '/album/'+enc(id)+'?'+query({archive:page.archive,...extra})

export async function load(route,parts) {
  const token = ++latest
  const archive = parts[1]==='arsiv' ? parts[2] : ''
  const review = parts[1]==='onay'
  const target = archive ? parts[3] : !review && parts[1]
  const filters = viewState().album || {}
  let result
  try {
    result = await api((review?'/album/review?':'/album?')+query(review?{page:filters.page,status:filters.status}:{...filters,archive}))
    const previous = session.events.find(e=>e.state==='archived' && e.id!==result.event?.id)
    if (previous && !review && !result.total && !filters.category && !filters.day && !filters.liked && result.event.state==='published') {
      result.preview = await api('/album?archive='+enc(previous.id))
    }
  } catch (error) {
    if (error.status!==404 || !archive) throw error
    result = {missing:true}
  }
  if (token!==latest) return
  page = {...result,event:result.event||session.event,archive,review,target,filters}
}

function pages() {
  const total = Math.ceil(page.total/page.pageSize)
  if (total<=1) return ''
  return `<nav class="row al-pages" aria-label="Albüm sayfaları">
    <button class="btn small line" data-al="page" data-page="${page.page-1}" ${page.page===1?'disabled':''}>${icon('arrow-left',16)} Önceki</button>
    <span>${page.page} / ${total}</span>
    <button class="btn small line" data-al="page" data-page="${page.page+1}" ${page.page>=total?'disabled':''}>Sonraki ${icon('arrow-right',16)}</button></nav>`
}

function moderation() {
  const frozen = isArchive()
  const filters = {all:'Tümü',reported:'Bildirilenler',pending:'Onay bekleyenler',approved:'Albümde',rejected:'Geri çevrilenler'}
  return banner({eyebrow:esc(page.event.name)+' · Kamp albümü',title:'Gelen paylaşımlar',
    description:frozen?'Arşivdeki paylaşımlar salt okunur.':'Önce bildirimleri, ardından onay bekleyen paylaşımları incele.',
    actions:'<a class="btn sun" href="#/galeri">'+icon('images')+' Albüme dön</a>'})+
    `<section class="wrap section stack al-review">
    <div class="tabs al-moderation-tabs" role="group" aria-label="Paylaşım durumu">
      ${Object.entries(filters).map(([key,title])=>`<button type="button" data-al="moderate" data-status="${key}"
        aria-pressed="${key===(page.filters.status||'all')}">${title} (${page.counts[key]})</button>`).join('')}
    </div>
    ${page.posts.map(item=>`<article class="paper al-review-item">
      <div>${media(item,{large:true})}</div>
      <div><p class="eyebrow">${esc(item.author)} · ${esc(item.date)} · ${labels[item.status]}</p>
      <h2>${esc(item.title)}</h2><p>${esc(item.story)}</p>${tags(item)}
      ${item.reports.map(r=>`<div class="al-flag"><strong>${r.text?'Yorum':'Paylaşım'} bildirimi</strong>
        <p>${esc(r.reason)}</p>${r.text?`<blockquote>“${esc(r.text)}”</blockquote>${frozen?'':`<button class="arrow" data-al="remove" data-id="${esc(item.id)}" data-comment="${r.commentId}">Yorumu kaldır</button>`}`:''}</div>`).join('')}
      </div>
      <div class="row">${frozen?'':Object.keys(labels).filter(s=>s!==item.status || (s==='approved' && item.reports.length))
        .map(s=>`<button data-al="review" data-id="${esc(item.id)}" data-state="${s}" class="btn small ${s==='approved'?'sun':'line'}">${s===item.status?'Bildirimleri kapat':{pending:'İncelemeye al',approved:'Yayımla',rejected:'Geri çevir'}[s]}</button>`).join('')}</div>
    </article>`).join('') || `<p class="muted" role="status">${page.counts.all?'Bu durumda paylaşım yok.':'Bu etkinlikte henüz paylaşım yok.'}</p>`}
    ${pages()}</section>`
}

function selection(list,current) {
  return list.map(({id,name})=>`<option value="${esc(id)}" ${id===current?'selected':''}>${esc(name)}</option>`).join('')
}
function toolbar() {
  const {event,filters} = page
  const options = session.events.filter(e=>e.state!=='draft' || e.id===event.id).map(e=>({...e,name:e.name+' · '+e.start.slice(0,4)}))
  if (!options.some(e=>e.id===event.id)) options.push(event)
  const tabs = ['Tümü',...categories,...(member()&&!page.archive?['Sevdiklerim']:[])]
  const selected = filters.liked?'Sevdiklerim':filters.category||'Tümü'
  return `<div class="between al-toolbar">
    <div class="tabs" role="group" aria-label="Albüm filtresi">
      ${tabs.map(name=>`<button type="button" data-al="filter" data-filter="${name}" class="${name===selected?'active':''}" aria-pressed="${name===selected}">${name==='Sevdiklerim'?icon('heart',16):''}${name}</button>`).join('')}
    </div>
    <button class="arrow al-expand" type="button" aria-controls="al-dates" aria-expanded="${!!filters.day}" data-al="dates">${icon('sliders-horizontal',16)} Etkinlik ve gün</button>
    ${staff()&&!page.archive?'<a class="arrow" href="#/galeri/onay">'+icon('inbox')+' Albüm onayı</a>':'<a class="arrow" href="#/arsiv">'+icon('archive',17)+' Tüm arşiv</a>'}
  </div>
  <div class="row al-dates ${filters.day?'expanded':''}" id="al-dates">
    <label class="field">Etkinlik<select data-al-event>${selection(options,event.id)}</select></label>
    <label class="field">Kamp günü<input type="date" data-al-day min="${esc(event.start)}" max="${esc(event.end)}" value="${esc(filters.day)}"></label>
    ${filters.day?'<button data-al="clear-day" class="arrow">'+icon('x',16)+' Tarihi temizle</button>':''}
    <span class="muted fine" role="status">${page.total} paylaşım</span>
  </div>`
}

function archivePreview() {
  const data = page.preview
  if (!data?.posts.length) return ''
  const link = '#/galeri/arsiv/'+enc(data.event.id)
  return `<a href="${link}" class="al-preview">
    <span class="al-fan" aria-hidden="true">${data.posts.filter(p=>!p.video).slice(0,3).map(p=>media(p,{eventId:data.event.id})).join('')}</span>
    <span class="arrow">${esc(data.event.name)} · ${esc(data.event.start.slice(0,4))} albümüne göz at ${icon('arrow-right',18)}</span>
  </a>`
}

export function render() {
  if (page.missing) return banner({title:'Albüm bulunamadı',actions:'<a class="btn" href="#/galeri">Kamp albümüne dön</a>'})
  if (page.review) return moderation()
  const frozen = isArchive(), year = page.event.start.slice(0,4)
  const action = canPost() && !frozen?`<button type="button" class="btn sun" data-al="write">${icon('image-plus')} Paylaşım yap</button>`:''
  const empty = page.filters.day || page.filters.category || page.filters.liked
  return banner({eyebrow:esc(page.event.name)+' · '+esc(year)+(frozen?' arşivi':''),title:'Kamp albümü',
    description:frozen?'Kampın ilk gününden ödül törenine, adadan geriye kalan kareler.':'Kamp günlerini fotoğraflar, videolar ve kartpostallarla paylaş.',
    actions:action+`<button type="button" class="btn line" data-al="live">${icon('monitor-play')} Canlı duvar</button>`
  }) + `<section class="wrap section al-album" aria-label="Kamp fotoğrafları ve videoları">
    ${toolbar()}
    <div class="al-wall">${page.posts.map(photo).join('') || `<div class="al-empty">
      ${icon('images',36)}<h2>${empty?'Bu filtreyle paylaşım bulunamadı':'Henüz paylaşım yok'}</h2>
      ${empty?'<button class="btn line" data-al="reset">Filtreleri temizle</button>':'<p class="muted">Onaylanan paylaşımlar burada yer alacak.</p>'}
      ${archivePreview()}
      </div>`}</div>${pages()}
    <div class="al-tail">${stamp('ADA POSTASI','mail').replace(session.event.start.slice(0,4),esc(year))} <div><p>Adada neler üretildi?</p><a class="arrow" href="?event=${enc(page.event.id)}#/oyunlar">Oyunları dene ${icon('arrow-right',18)}</a></div></div>
    <dialog class="al-view" aria-labelledby="al-title">
      <div class="al-frame"><div class="al-large"></div><div class="al-inside"></div></div>
      ${control('close','Kapat')}
    </dialog>
  </section>`
}

async function writePostcard(root) {
  const {people,teams,mine} = await api('/album/options')
  if (!root.isConnected) return
  const {start,end} = page.event
  const today = new Date(Date.now()+10800000).toISOString().slice(0,10)
  const day = today<start?start:today>end?end:today
  const modal = dialog('Yeni paylaşım',`<form class="al-write stack">
    <div class="field al-upload">Fotoğraf veya video
      <div class="row"><label class="btn small line">${icon('upload',16)} Dosya seç
        <input type="file" name="media" aria-label="Dosya seç (fotoğraf veya video)" aria-describedby="al-formats" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"></label>
        <span class="fine muted" data-filename>Dosya seçilmedi</span>
        <button class="mini-btn" type="button" data-discard aria-label="Seçilen dosyayı kaldır" hidden>${icon('x',16)}</button>
      </div>
      <p class="muted fine" id="al-formats">JPG, PNG veya WebP en fazla 10 MB. MP4 veya WebM en fazla 40 MB.</p>
    </div>
    <fieldset><legend>Dosya yerine bir kartpostal seçebilirsin</legend><div class="al-pick">${artOptions.map(([art,title],i) => `<label><input type="radio" name="art" value="${art}" ${i===0?'checked':''}><img alt="" src="assets/${art}.webp">${icon('check',16)}${title}</label>`).join('')}</div></fieldset>
    <label class="field" data-alt hidden>Görsel betimleme<input name="alt" maxlength="200" placeholder="Karede ne görünüyor?"></label>
    <div class="grid2"><label class="field">Kamp günü<input required type="date" name="day" min="${esc(start)}" max="${esc(end)}" value="${esc(day)}"></label>
    <label class="field">Albüm<select name="category">${categories.map(c=>`<option>${c}</option>`).join('')}</select></label></div>
    <label class="field">Başlık<input name="title" required minlength="3" maxlength="80" placeholder="O günü birkaç kelimeyle anlat"></label>
    <label class="field">Açıklama<textarea name="story" required rows="3" minlength="8" maxlength="600" placeholder="Adadan aklında ne kaldı?"></textarea></label>
    <div class="grid2">
      <label class="field">Kişi etiketi<select name="personId"><option value="">Etiket yok</option>${selection(people)}</select></label>
      <label class="field">Takım etiketi<select name="teamId"><option value="">Etiket yok</option>${selection(teams)}</select></label>
    </div>
    <label class="field">Görünürlük<select name="visibility"><option value="event">Etkinliğe özel</option><option value="public">Herkese açık</option></select></label>
    <p class="muted fine">Paylaşımın onaydan sonra yayımlanır. Kişi etiketlerini yalnızca kamp üyeleri görebilir. Başkalarının görüntülerini paylaşmadan izin al.</p>
    <progress max="100" value="0" aria-label="Yükleme" hidden></progress><p role="alert" hidden></p>
    <button class="btn sun" type="submit">${icon('send',18)} Onaya gönder</button>
    ${mine.length?`<details><summary>Son paylaşımlarım (${mine.length})</summary>${mine.map(p=>`<p class="fine">${esc(p.title)} · ${labels[p.status]}</p>`).join('')}</details>`:''}
  </form>`)
  const form = modal.querySelector('form'), progress = form.querySelector('progress'), button = form.querySelector('[type=submit]')
  const discard = form.querySelector('[data-discard]')
  let fileId
  function updateMedia() {
    fileId = null
    const file = form.elements.media.files[0]
    form.elements.alt.value = ''
    form.querySelector('[data-filename]').textContent = file?.name || 'Dosya seçilmedi'
    discard.hidden = !file
    form.querySelector('fieldset').hidden = !!file
    form.querySelector('[data-alt]').hidden = !file
    const limit = file?.type.startsWith('video/')?40:10
    form.elements.media.setCustomValidity(file?.size>limit*1024*1024?'En fazla '+limit+' MB yükleyebilirsin.':'')
    form.elements.media.reportValidity()
  }
  form.elements.media.onchange = updateMedia
  discard.onclick = () => {
    form.elements.media.value = ''
    updateMedia()
    form.elements.media.focus()
  }
  form.onsubmit = async ev => {
    ev.preventDefault()
    if (button.disabled) return
    const data = Object.fromEntries(new FormData(form))
    const file = data.media
    delete data.media
    for (const id of ['teamId','personId']) {
      if (data[id]) data[id] = Number(data[id])
      else delete data[id]
    }
    const error = form.querySelector('[role=alert]')
    error.hidden = true
    button.disabled = true
    discard.disabled = form.elements.media.disabled = true
    try {
      if (file.name) {
        delete data.art
        progress.hidden = false
        fileId ||= await upload(file,'media',percent=>{progress.value=percent})
        data.fileId = fileId
      }
      if (!modal.open || !root.isConnected) return
      await api('/album',data)
      modal.close()
      toast('Paylaşımın onay sırasına girdi.')
    } catch (e) {
      error.textContent = e.message
      error.hidden = false
    } finally {
      button.disabled = false
      discard.disabled = form.elements.media.disabled = false
      progress.hidden = true
    }
  }
}

function confirmAction(title,text,label,action) {
  const panel = dialog(title,`<div class="stack"><p>${esc(text)}</p><p role="alert" hidden></p>
    <div class="row"><button class="btn" type="button" data-yes>${esc(label)}</button><button type="button" class="btn line" data-no>Vazgeç</button></div></div>`)
  panel.querySelector('[data-no]').onclick = () => panel.close()
  panel.querySelector('[data-yes]').onclick = async function() {
    this.disabled = true
    try {
      await action()
      panel.close()
    } catch (error) {
      this.disabled = false
      const alert = panel.querySelector('[role=alert]')
      alert.textContent = error.message
      alert.hidden = false
    }
  }
}

function report(id,commentId) {
  const modal = dialog(commentId?'Yorumu bildir':'Paylaşımı bildir',`<form class="stack">
    <label class="field">Bildirim nedeni<textarea name="reason" minlength="4" maxlength="300" required placeholder="Organizasyon ekibinin incelemesini istediğin konuyu yaz."></textarea></label>
    <p role="alert" hidden></p><button class="btn">İncelemeye gönder</button></form>`)
  const form = modal.querySelector('form')
  form.onsubmit = async ev => {
    ev.preventDefault()
    const button = form.querySelector('button')
    button.disabled = true
    try {
      await api('/album/'+enc(id)+'/report',{reason:form.elements.reason.value,commentId:commentId?Number(commentId):undefined})
      form.innerHTML = '<p role="status">Organizasyon ekibine iletildi.</p><button type="button" class="btn line">Kapat</button>'
      form.querySelector('button').onclick = () => modal.close()
    } catch (error) {
      const alert = form.querySelector('[role=alert]')
      alert.textContent = error.message
      alert.hidden = false
      button.disabled = false
    }
  }
}

// A projector uses only approved public content even if the operator is an organizer.
function liveWall() {
  const modal = dialog('Canlı duvar',`<div class="al-screen" data-slide></div>
    <div class="between"><div><p class="eyebrow">${esc(page.event.name)} · Herkese açık</p><p class="fine" data-update role="status"></p></div>
    <div class="row"><button type="button" class="btn small line" data-pause></button>
    <button type="button" class="btn small line" data-next>Sonraki ${icon('arrow-right',16)}</button>
    ${document.fullscreenEnabled?'<button type="button" class="mini-btn" aria-label="Tam ekran" data-full>'+icon('maximize')+'</button>':''}</div></div>`)
  modal.classList.add('al-live')
  const stage = modal.querySelector('[data-slide]'), message = modal.querySelector('[data-update]')
  const pause = modal.querySelector('[data-pause]')
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches, busy = false, previous
  const label = () => { pause.textContent = paused?'Oynat':'Duraklat' }
  const advance = async () => {
    if (busy || !modal.open) return
    busy = true
    try {
      const {posts,event} = await api('/album?'+query({archive:page.archive,wall:1}))
      if (!modal.open) return
      const index = (posts.findIndex(p=>p.id===previous)+1)%Math.max(posts.length,1)
      const item = posts[index]
      previous = item?.id
      stage.innerHTML = item ? `<figure>${media(item,{large:true,live:!paused,eventId:event.id})}
        <figcaption><h2>${esc(item.title)}</h2><p>${esc(item.author)} · ${esc(item.date)} · ${esc(item.category)}</p></figcaption></figure>` :
        '<p>İlk herkese açık paylaşım bekleniyor.</p>'
      message.textContent = item?(index+1)+' / '+posts.length+' · Son paylaşımlar':'Henüz paylaşım yok.'
    } catch {
      stage.replaceChildren()
      message.textContent = 'Bağlantı kesildi. Sonraki ile yeniden dene.'
    } finally {busy=false}
  }
  label()
  pause.onclick = () => {
    paused = !paused
    label()
    const video = stage.querySelector('video')
    if (video) {
      video.muted = true
      if (paused) video.pause()
      else video.play().catch(()=>{})
    }
  }
  modal.querySelector('[data-next]').onclick = advance
  const full = modal.querySelector('[data-full]')
  if (full) full.onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }
  const timer = setInterval(()=>{if (!paused && !document.hidden) advance()},10000)
  modal.addEventListener('close',()=>{
    clearInterval(timer)
    stage.replaceChildren()
    if (document.fullscreenElement) document.exitFullscreen().catch(()=>{})
  },{once:true})
  advance()
}

function commentsMarkup(post,comments,more) {
  return `${more?`<button type="button" class="arrow" data-al="older" data-before="${comments[0].id}">Önceki yorumlar</button>`:''}${comments.map(c=>`
    <div><p><b>${esc(c.name)}</b> ${esc(c.text)}</p>
      ${canReact()?`<div class="row al-small-actions">
      <button type="button" data-al="report" data-id="${esc(post.id)}" data-comment="${c.id}">Bildir</button>
      ${c.removable?`<button type="button" data-al="remove" data-id="${esc(post.id)}" data-comment="${c.id}">Kaldır</button>`:''}</div>`:''}
    </div>`).join('') || '<p class="muted">Henüz yorum yok.</p>'}`
}

export function mount(root) {
  if (page.missing) return
  const entryHash = location.hash
  const view = root.querySelector('.al-view')
  const eventChoice = root.querySelector('[data-al-event]')
  const day = root.querySelector('[data-al-day]')
  let selected, version = 0, filterAfterClose = false
  function filter(changes) {
    keepView({album:{...page.filters,page:1,...changes}})
    refresh()
  }
  if (eventChoice) eventChoice.onchange = () => {
    keepView({album:{}})
    switchEvent(eventChoice.value,'galeri')
  }
  if (day) day.onchange = () => {
    if (day.reportValidity()) filter({day:day.value})
  }
  const updateCount = (id,count) => {
    const card = page.posts.find(p=>p.id===id)
    if (card) {
      card.commentCount = count
      const bubble = root.querySelector('.al-bubble[data-id="'+CSS.escape(id)+'"] span')
      if (bubble) bubble.textContent = count
    }
  }
  async function show(id,focus=false,trigger='close') {
    const token = ++version
    const {post,comments,more} = await api(detailPath(id))
    if (token!==version || !root.isConnected) return
    selected = post
    const index = page.posts.findIndex(p=>p.id===id)
    view.querySelector('.al-large').innerHTML = `${media(post,{large:true})}
      ${page.posts.length>1 && index>=0?`<div class="al-move">${control('prev','Önceki kare')}<span>${index+1} / ${page.posts.length}</span>${control('next','Sonraki kare')}</div>`:''}`
    const inside = view.querySelector('.al-inside')
    inside.innerHTML = `<p class="eyebrow">${esc(post.date)} · ${esc(post.category)}</p>
      <h2 id="al-title">${esc(post.title)}</h2>
      <p>${esc(post.story)}</p>${tags(post)}
      <div class="between"><strong>${esc(post.author)}</strong>${heart(post)}</div>
      <section class="al-notes" aria-label="Yorumlar" aria-live="polite">${commentsMarkup(post,comments,more)}</section>
      ${canReact()?`<form class="al-add"><input name="message" aria-label="Yorumun" maxlength="230" required pattern=".*\\S.*" placeholder="Yorum yaz…"><button class="al-circle" aria-label="Yorumu ekle">${icon('send',18)}</button></form>
      <button type="button" class="al-report" data-al="report" data-id="${esc(post.id)}">${icon('flag',15)} Paylaşımı bildir</button>`:''}
      <p role="alert" hidden></p>`
    updateCount(id,post.commentCount)
    const notes = inside.querySelector('.al-notes')
    if (!view.open) view.showModal()
    view.scrollTop = 0
    notes.scrollTop = notes.scrollHeight
    const target = focus && canReact() ? inside.querySelector('input') : view.querySelector('[data-al="'+trigger+'"]')
    target?.focus({preventScroll:!focus})
  }
  function move(direction) {
    const n = page.posts.length
    const i = page.posts.findIndex(p=>p.id===selected?.id)
    if (n<2 || i<0) return
    return show(page.posts[(i+n+direction)%n].id,false,direction===1?'next':'prev')
  }
  function failure(error) {
    const alert = view?.open && view.querySelector('[role=alert]')
    if (alert) {
      alert.textContent = error.message
      alert.hidden = false
    } else toast(error.message)
  }
  view?.addEventListener('keydown',e=>{
    if (e.target.closest('input,video')) return
    if (['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault()
      move(e.key==='ArrowLeft'?-1:1)?.catch(failure)
    }
  })
  view?.addEventListener('submit',async e=>{
    e.preventDefault()
    const form = e.target, button = form.querySelector('button')
    if (button.disabled) return
    const {id} = selected
    button.disabled = true
    try {
      await api('/album/'+enc(id)+'/comments',{text:form.elements.message.value})
      if (form.isConnected && view.open) await show(id,true)
    } catch (error) {failure(error)}
    finally {button.disabled=false}
  })
  view?.addEventListener('close',()=>{
    ++version
    view.querySelector('.al-large').replaceChildren()
    if (view.isConnected && page.target && location.hash===entryHash) {
      history.replaceState(history.state,'','#/galeri'+(page.archive?'/arsiv/'+enc(page.archive):''))
      page.target = ''
    }
    if (view.isConnected && filterAfterClose) refresh()
  })
  root.addEventListener('click',async e=>{
    if (e.target===view) return view.close()
    const button = e.target.closest('[data-al]')
    if (!button || button.disabled) return
    const {al,id,comment,state} = button.dataset
    try {
      if (al==='write') return await writePostcard(root)
      if (al==='moderate') return filter({status:button.dataset.status})
      if (al==='dates') {
        const expanded = root.querySelector('.al-dates').classList.toggle('expanded')
        button.setAttribute('aria-expanded',expanded)
        return
      }
      if (al==='filter') {
        const name = button.dataset.filter
        return filter({category:categories.includes(name)?name:'',liked:name==='Sevdiklerim'?'1':''})
      }
      if (al==='reset') return filter({category:'',day:'',liked:''})
      if (al==='clear-day') return filter({day:''})
      if (al==='page') {filter({page:Number(button.dataset.page)});root.scrollIntoView();return}
      if (al==='live') return liveWall()
      if (al==='open'||al==='notes') return await show(id,al==='notes')
      if (al==='prev'||al==='next') return await move(al==='prev'?-1:1)
      if (al==='close') return view.close()
      if (al==='report') return report(id,comment)
      if (al==='remove') return confirmAction('Yorumu kaldır','Bu yorum kalıcı olarak silinecek.','Kaldır',async ()=>{
        await api('/album/'+enc(id)+'/comments/'+enc(comment)+'/remove',{})
        if (view?.open && selected?.id===id) await show(id)
        else if (root.isConnected) refresh()
      })
      if (al==='review') {
        const item = page.posts.find(p=>p.id===id)
        const note = state==='approved'?'Görünürlük ayarı “'+status(item)+'”.':'Bu paylaşım albümde gösterilmeyecek.'
        return confirmAction(button.textContent,'“'+item.title+'” '+note+(item.reports.length && state!=='pending'?' Açık bildirimler kapanacak.':''),'Onayla',async ()=>{
          await api('/album/'+enc(id)+'/review',{status:state})
          if (root.isConnected) refresh()
          toast('Paylaşım durumu güncellendi.')
        })
      }
      if (al==='older') {
        const data = await api(detailPath(selected.id,{before:button.dataset.before}))
        if (!button.isConnected) return
        const list = button.parentNode, oldHeight = list.scrollHeight
        button.outerHTML = commentsMarkup(selected,data.comments,data.more)
        list.scrollTop = list.scrollHeight-oldHeight
      }
      if (al==='heart') {
        button.disabled = true
        const active = button.getAttribute('aria-pressed')==='true'
        const result = await api('/album/'+enc(id)+'/like',{liked:!active})
        if (!root.isConnected) return
        const card = page.posts.find(p=>p.id===id)
        if (card) Object.assign(card,result)
        root.querySelectorAll('.al-heart[data-id="'+CSS.escape(id)+'"]').forEach(b=>{
          b.setAttribute('aria-pressed',result.liked)
          b.querySelector('span').textContent = result.likes
        })
        if (page.filters.liked && !result.liked) {
          if (view.open) filterAfterClose = true
          else refresh()
        }
      }
    } catch (error) {failure(error)}
    finally {button.disabled=false}
  })
  if (page.target) show(page.target).catch(failure)
  return () => {++version;if (view?.open) view.close()}
}
