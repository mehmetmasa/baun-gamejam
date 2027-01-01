import {api,session,download} from '../client.js'
import {banner,dialog,esc,icon,refresh,toast} from '../core.js'
import {formHtml,mountForm,isUploadedVideo} from './submit-form.js'

const date = ms => new Date(ms).toLocaleString('tr-TR',{
  timeZone:'Europe/Istanbul',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'
})
const stamp = ms => `<time datetime="${new Date(ms).toISOString()}">${date(ms)}</time>`
const cover = id => ['kiyi','fener','ruzgari'].includes(id) ? `assets/${id}.webp` : download(id)
const link = (href,label,symbol) => `<a href="${esc(href)}" class="arrow" rel="noopener noreferrer" target="_blank">${icon(symbol,17)}${label}</a>`
const badge = g => g.published ? '<span class="badge gold">Yayında</span>' :
  g.final ? '<span class="badge gold">Jüri sürümü</span>' : '<span class="badge">Teslim edildi</span>'

export function gameActions(game) {
  const entry = session.events.find(event=>event.id===game.eventId) || session.event
  const button = game.demo
    ? `<button class="btn sun" data-builtin="${esc(game.slug)}" data-team="${esc(game.team)}" data-edition="${esc(entry.name)} ${esc(entry.start.slice(0,4))}">${icon('play',18)} Oyna</button>`
    : game.file ? `<button class="btn sun" data-html-game="${game.id}" data-event="${esc(game.eventId||session.event.id)}" data-title="${esc(game.title)}">${icon('play',18)} Oyna</button>` : ''
  return `<div class="row sb-actions">${button}
    ${game.url ? link(game.url,'Oyunu indir','download') : ''}
    ${game.source ? link(game.source,'Kaynak kodu','code') : ''}
    ${isUploadedVideo(game.video) ?
      `<button class="arrow" data-trailer="${esc(game.video)}" data-event="${esc(game.eventId||session.event.id)}" data-title="${esc(game.title)}">${icon('video',17)} Tanıtım videosu</button>` :
      game.video ? link(game.video,'Tanıtım videosu','video') : ''}
  </div>`
}

export function mountGameActions(root) {
  for (const button of root.querySelectorAll('[data-trailer]')) {
    button.onclick=()=>{
      const {title,trailer,event}=button.dataset
      const box = dialog(title+' · Tanıtım videosu',
        `<video controls playsinline preload="metadata" aria-label="${esc(title)} tanıtım videosu" src="${esc(download(trailer,event))}"></video>
        <p class="muted fine" role="alert" hidden>Video açılamadı. Bağlantını veya video biçimini kontrol et.</p>`)
      box.classList.add('sb-play')
      const video=box.querySelector('video')
      video.onerror=()=>{box.querySelector('p').hidden=false}
      box.addEventListener('close',()=>{video.pause();video.removeAttribute('src');video.load()},{once:true})
    }
  }
  for (const button of root.querySelectorAll('[data-builtin]')) {
    button.onclick=async()=>{
      const {playGame}=await import('./play.js')
      if (button.isConnected) playGame(button.dataset.builtin,button.dataset)
    }
  }
  for (const button of root.querySelectorAll('[data-html-game]')) {
    button.onclick=()=>{
      const src = '/api/submissions/'+encodeURIComponent(button.dataset.htmlGame)+'/play?event='+encodeURIComponent(button.dataset.event)
      const box = dialog(button.dataset.title,
        `<iframe title="${esc(button.dataset.title)}" src="${esc(src)}" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>
        <p class="fine muted">${icon('shield-check',17)} Oyun izole bir pencerede çalışır. Kişisel bilgilerini paylaşma.</p>`)
      box.classList.add('sb-play')
      box.addEventListener('close',()=>box.querySelector('iframe').remove(),{once:true})
    }
  }
}

let data
export async function load(route) {
  data = await api(route==='yonetim' ? '/submissions/manage' : '/submissions')
}

function preview(g) {
  return `<div class="stack sb-preview">
    <img class="sb-cover" src="${esc(cover(g.cover))}" alt="${esc(g.title)} kapağı">
    <div class="between"><strong>${esc(g.team)} · Sürüm ${g.version}</strong>${badge(g)}</div>
    <p>${esc(g.description)}</p>
    <dl><dt>Tür</dt><dd>${esc(g.genre)}</dd><dt>Oyun motoru</dt><dd>${esc(g.engine)}</dd>
      <dt>Teknolojiler</dt><dd>${esc(g.technologies)}</dd><dt>Teslim</dt><dd>${stamp(g.created_at)}</dd></dl>
    <div><h3>Nasıl oynanır?</h3><p>${esc(g.controls)}</p></div>
    ${gameActions(g)}
    ${g.screenshots.length?`<div class="sb-shots">${g.screenshots.map((file,i)=>`<a href="${esc(download(file))}" target="_blank" rel="noopener"><img src="${esc(download(file))}" alt="${i+1}. ekran görüntüsü"></a>`).join('')}</div>`:''}
    <div><h3>Takım ve görevler</h3><ul>${g.members.map(m=>`<li><strong>${esc(m.name)}</strong> · ${esc(m.duty)}</li>`).join('')}</ul></div>
  </div>`
}

function versionList(games,admin=false) {
  if (!games.length) return '<p class="muted">Henüz bir sürüm gönderilmedi.</p>'
  const locked = games.some(g=>g.final)
  const editable = admin ? session.event.state==='published' && data.now<data.resultsAt : data.open
  return `<ol class="sb-log">${games.map(g=>`
    <li><div class="between"><strong>Sürüm ${g.version}</strong>${badge(g)}</div>
      <span class="fine muted">${stamp(g.created_at)}</span>
      <button class="arrow" data-preview="${g.id}">${esc(g.title)} ${icon('eye',17)}</button>
      ${g.published?`<a class="arrow" href="#/oyun/${encodeURIComponent(g.slug)}/${encodeURIComponent(session.event.id)}">Oyun sayfası ${icon('arrow-up-right',16)}</a>`:''}
      ${editable && !locked?`<button class="btn line small" data-final="${g.id}">${icon('check',16)} Jüri için seç</button>`:''}
      ${editable && admin && g.final && !g.published?`<button class="btn sun small" data-publish="${g.id}">${icon('globe',16)} Yayımla</button>`:''}
    </li>`).join('')}</ol>`
}

function participant() {
  const final = data.versions.find(g=>g.final)
  const heading = banner({
    title:'Oyun teslimi', eyebrow: esc(data.team?.name || session.event.name),
    description: 'Her gönderim ayrı bir sürüm olarak saklanır. Takımınla birlikte jüriye sunacağınız sürümü seç.',
    actions: `<a class="btn line small" href="#/takim">${icon('users-round',17)} Takımım</a>`
  })
  if (!data.team) return heading+`<div class="wrap section"><div class="paper stack">
    <h2>Henüz bir takıma atanmadın</h2><p class="muted">Takımın belli olduğunda bu sayfadan oyun gönderebilirsin.</p>
    <div><a class="arrow" href="#/jam">Game Jam takvimi ${icon('arrow-right',18)}</a></div>
  </div></div>`
  const waiting = data.now<data.start
  const form = data.open && !final
  return heading+`<div class="wrap section sb-columns">
    <div>${form ? formHtml(data) : final ? `<section class="paper stack">
      <h2>Jüri sürümü kesinleşti</h2><p class="muted">Sürüm ${final.version} seçildi. Takımın artık değişiklik yapamaz.</p>
      ${preview(final)}</section>` : `<section class="paper stack sb-status">
      <img class="sb-cover" alt="" src="assets/${waiting?'iskele':'aksam'}.webp">
      <h2>${waiting?'Teslim henüz başlamadı':'Teslim kapalı'}</h2>
      <p class="muted">${waiting?'Yarışma başlangıcı '+stamp(data.start)+'.':data.versions.length?
        'Gönderdiğin sürümler korundu. Kesinleştirme için organizatörle iletişime geçebilirsin.':'Bu etkinlik şu anda oyun kabul etmiyor.'}</p>
      <div><a class="arrow" href="#/jam">Game Jam alanı ${icon('arrow-right',18)}</a></div></section>`}</div>
    <aside class="paper stack sb-history">
      <div class="sb-due"><span class="eyebrow">${icon('flag',17)} Son teslim · Türkiye saati</span>
      <strong>${stamp(data.end)}</strong></div>
      <h2>Sürüm geçmişi</h2>
      ${form && data.versions.length?'<p class="fine muted">Jüri seçimini kesinleştirdiğinde yeni sürüm gönderemezsin.</p>':''}
      ${versionList(data.versions)}
    </aside>
  </div>`
}

function management() {
  const groups = data.teams.map(team=>({...team,games:data.versions.filter(g=>g.team_id===team.id)}))
  const total = groups.filter(t=>t.games.length).length
  const finalized = groups.filter(t=>t.games.some(g=>g.final)).length
  const published = groups.filter(t=>t.games.some(g=>g.published)).length
  return banner({title:'Oyun teslimleri',eyebrow:esc(session.event.name),
    description:'Sürümleri incele, jüriye gidecek oyunu kesinleştir ve yayın izni ver.',
    actions:`<a class="btn line small" href="#/yonetim/oduller">Jüri ve ödüller ${icon('arrow-right',17)}</a>`})+
    `<div class="wrap section stack sb-management">
       <div class="between"><div class="row sb-stats"><span class="badge"><b>${total} / ${groups.length}</b> takım teslim etti</span>
         <span class="badge"><b>${finalized}</b> jüri sürümü</span><span class="badge gold"><b>${published}</b> yayında</span></div>
         <span class="fine muted">Son teslim · ${stamp(data.end)}</span></div>
       ${data.now>=data.resultsAt?'<p class="muted">Sonuçlar açıklandığı için teslimler kilitlendi.</p>':''}
       ${groups.length ? `<div class="sb-groups">${groups.map(t=> {
         const game = t.games.find(g=>g.final)||t.games[0]
         return `<article class="paper stack">
           <img src="${game ? esc(cover(game.cover)):'assets/yelken.webp'}" class="sb-cover" alt="">
           <div class="between"><h2>${esc(t.name)}</h2><span class="fine muted">${t.games.length} sürüm</span></div>
           ${versionList(t.games,true)}</article>`
       }).join('')}</div>` :
       `<div class="paper stack"><h2>Henüz takım yok</h2><div><a href="#/yonetim/takimlar" class="arrow">Takımları oluştur ${icon('arrow-right',17)}</a></div></div>`}
    </div>`
}

export function render(route) {
  return route==='yonetim' ? management() : participant()
}

function confirmVersion(game,publish) {
  const title = publish ? 'Oyunu yayımla' : 'Jüri sürümünü kesinleştir'
  const box = dialog(title,`<div class="stack">
    <p><strong>${esc(game.team)} · ${esc(game.title)} · Sürüm ${game.version}</strong></p>
    <p>${publish?'Oyun, görseller, tanıtım videosu, bağlantılar ve takım üyelerinin baş harfleriyle görevleri herkese açılacak. Yayın onayı geri alınamaz.':
      'Yalnızca bu sürüm jüriye sunulacak. Seçim değiştirilemez ve takım yeni sürüm gönderemez.'}</p>
    <p role="alert" hidden></p>
    <div class="row"><button class="btn line" data-cancel>Vazgeç</button>
    <button class="btn sun" data-confirm>${publish?'Yayımla':'Kesinleştir'}</button></div></div>`)
  box.querySelector('[data-cancel]').onclick=()=>box.close()
  const button=box.querySelector('[data-confirm]')
  button.onclick=async()=>{
    button.disabled=true
    try {
      await api('/submissions/'+game.id+'/'+(publish?'publish':'final'),{})
      box.close()
      refresh()
      toast(publish?'Oyun yayımlandı.':'Jüri sürümü kesinleşti.')
    } catch (error) {
      const alert=box.querySelector('[role=alert]')
      alert.hidden=false
      alert.textContent=error.message
      button.disabled=false
    }
  }
}

export function mount(root,route) {
  if (route!=='yonetim' && data.team && data.open && !data.versions.some(g=>g.final)) mountForm(root,data)
  mountGameActions(root)
  for(const button of root.querySelectorAll('[data-preview],[data-final],[data-publish]')){
    const {preview:review,final,publish}=button.dataset
    const game=data.versions.find(g=>g.id===Number(review||final||publish))
    if (!game) continue
    button.onclick=()=>{
      if (!review) return confirmVersion(game,!!publish)
      const box = dialog(game.title,preview(game))
      box.classList.add('sb-view')
      mountGameActions(box)
    }
  }
}
