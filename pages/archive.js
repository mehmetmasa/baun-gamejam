import { banner, icon, stamp, esc, toast, viewState, keepView } from '../core.js'
import { api, session, download as fileLink } from '../client.js'
import { brandAccent, validAccent } from './event-accent.js'

const year = e => e.start.slice(0, 4)
const past = e => e.state === 'archived'
const link = (e, path) => `?event=${encodeURIComponent(e.id)}#/${path}`
const href = e => link(e, (past(e) ? 'arsiv/' : 'etkinlikler/') + encodeURIComponent(e.id))
const file = (e, id) => fileLink(id, e.id)
const asset = key => 'assets/' + encodeURIComponent(key) + '.webp'
const name = e => esc(e.name.includes(year(e)) ? e.name : e.name + ' ' + year(e))
export {events as publicEvents, href as eventHref, name as eventName, dates as eventDates, calendarFile}
const day = iso => new Date(iso + 'T12:00:00')
const dateText = iso => day(iso).toLocaleDateString('tr-TR', { day:'numeric', month:'long', year:'numeric' })
function dates(e) {
  if (e.start === e.end) return dateText(e.start)
  if (e.start.slice(0,7) === e.end.slice(0,7)) return day(e.start).getDate() + '–' + dateText(e.end)
  const from = year(e) === e.end.slice(0,4) ?
    day(e.start).toLocaleDateString('tr-TR', { day:'numeric', month:'long' }) : dateText(e.start)
  return from + ' – ' + dateText(e.end)
}

function events() {
  return session.events.filter(e => ['archived', 'published'].includes(e.state))
    .sort((a,b) => b.start.localeCompare(a.start) || a.name.localeCompare(b.name, 'tr'))
}

function selected(route, parts) {
  const list = events().filter(e => route !== 'arsiv' || past(e))
  if (parts[1]) return list.find(e => e.id === parts[1])
  if (route === 'arsiv') return list.find(e => e.id === session.event.id) || list[0]
}

let detail
let requestId = 0
export async function load(route, parts) {
  const request = ++requestId
  detail = null
  const selectedEvent = selected(route, parts)
  if (!selectedEvent) return
  try {
    const data = await api('/events/' + encodeURIComponent(selectedEvent.id) + '/public')
    if (request === requestId) detail = data
  } catch (error) {
    if (error.status !== 404) throw error
  }
}

const phase = {application:'Başvuru',camp:'Eğitim',jam:'Game Jam',results:'Sonuçlar'}
const staffLabels = {organizator:'Organizatörler', egitmen:'Eğitmenler', yardimci:'Yardımcı eğitmenler', juri:'Jüri'}
const open = e => !past(e) && e.phase === 'application' && Date.now() <= Date.parse(e.deadline+'T23:59:59.999+03:00')
const stateLabel = e => past(e) ? 'Arşivde' : open(e) ? 'Başvurular açık' :
  e.phase === 'application' ? 'Başvurular kapandı' : phase[e.phase]
const points = total => total == null ? 'Puan yok' : Number(total).toLocaleString('tr-TR',{maximumFractionDigits:2}) + ' puan'
const rank = (game,index) => game.total == null ? '' : (index+1) + '. '
const line = (symbol,text) => '<span>' + icon(symbol,17) + text + '</span>'
const meta = e => '<div class="ar-meta">' + line('calendar-days',dates(e)) + line('map-pin',esc(e.place)) + '</div>'
const calendar = e => '<button class="arrow" data-ar-cal="' + esc(e.id) + '">' + icon('calendar-plus',17) + ' Takvime ekle</button>'

const birds = `<svg class="ar-gulls" viewBox="0 0 124 72" aria-hidden="true" fill="currentColor">
  <path d="M4 20Q25 13 40 24Q49 6 74 9Q48 14 43 33Q26 18 4 20ZM48 47q17-5 27 3 6-13 25-13-17 5-23 20-10-10-29-10ZM85 13q10-2 17 4 7-6 19-2-12 0-19 6-5-6-17-8Z"/>
</svg>`
const brush = `<svg class="ar-swirl" viewBox="0 0 176 28" aria-hidden="true" fill="currentColor">
  <path d="M0 20C24 7 125-2 176 8c-29 1-50 1-93 6-24 2-51 8-65 9L0 20Z"/>
  <path d="M33 24C67 15 134 9 157 13 123 14 66 22 33 27Z"/>
</svg>`

function item(e) {
  const previous = past(e)
  return `<article class="ar-event" data-year="${year(e)}" data-state="${e.state}">
    <a href="${href(e)}" class="ar-scenery" aria-label="${name(e)}" tabindex="-1">
      <span class="ar-paint"><img src="${asset(e.config.cover)}" alt="" loading="lazy"></span>
      <b>${year(e)}${brush}</b>${birds}
    </a>
    <div class="ar-content">
      <span class="ar-flag ${previous ? 'past' : ''}">${icon(previous ? 'archive' : 'flag',15)}${stateLabel(e)}</span>
      <h2><a href="${href(e)}">${name(e)}</a></h2>
      ${meta(e)}
      ${e.config.description ? '<p>' + esc(e.config.description) + '</p>' : ''}
      <div class="row"><a href="${href(e)}" class="btn ${previous ? 'line' : 'sun'}">${previous ? 'Arşive git' : 'Etkinliği incele'} ${icon('arrow-right',18)}</a>
        ${!previous ? calendar(e) : '<a class="arrow" href="' + link(e,'oyunlar') + '">' + icon('gamepad-2',19) + ' Oyunları gör</a>'}</div>
    </div>
  </article>`
}

function schedule(all) {
  const years = [...new Set(all.map(year))]
  return `${banner({ eyebrow:'Kamp takvimi', title:'Etkinlikler', description:'Sıradaki kampı takvimine ekle veya geçmiş yılların oyunlarına dön.' })}
    <section class="wrap section ar-schedule">
      <div class="between ar-toolbar">
        <div class="tabs" aria-label="Etkinlik durumu" role="group">
          ${[['all','Tümü'],['published','Yayında'],['archived','Arşivde']].map(([v,t],i) => `<button class="${i ? '' : 'active'}" data-ar-state="${v}" aria-pressed="${!i}">${t}</button>`).join('')}
        </div>
        <div class="row ar-criteria">
          <label class="ar-search">${icon('search',18)}<input type="search" aria-label="Etkinlik, yer veya yıl ara" placeholder="Etkinlik ara" data-ar-search></label>
          <label class="ar-years">${icon('calendar-range',18)}<select aria-label="Yıla göre filtrele" data-ar-year><option value="">Tüm yıllar</option>${years.map(y=>`<option>${y}</option>`).join('')}</select>${icon('chevron-down',17)}</label>
        </div>
      </div>
      <div class="ar-list">
        ${all.map(item).join('')}
        <div class="ar-empty" data-ar-empty ${all.length ? 'hidden' : ''}><h2>Bu seçimde etkinlik yok.</h2><button class="btn line" data-ar-reset>Filtreleri temizle</button></div>
      </div>
      <p class="ar-count fine muted" aria-live="polite" data-ar-count>${all.length} etkinlik</p>
    </section>`
}

function notice() {
  return `${banner({eyebrow:'Kamp takvimi',title:'Etkinlik bulunamadı',description:'Bu etkinliğin herkese açık bir kaydı yok.'})}
    <section class="wrap section"><a class="btn line" href="#/etkinlikler">${icon('arrow-left')} Etkinliklere dön</a></section>`
}

function historyMenu(e) {
  const list = events().filter(past)
  return past(e) && list.length > 1 ? `<nav class="tabs ar-history" aria-label="Arşivdeki kamplar">${list.map(entry => `<a href="${href(entry)}" ${e.id === entry.id ? 'class="active" aria-current="page"' : ''}>${name(entry)}</a>`).join('')}</nav>` : ''
}

function introduction({event:e, config, theme, teams, games, participantCount, mediaCount, results}) {
  const seal = stamp(past(e) ? 'KAMP ARŞİVİ' : 'JAM ADASI',config.logo === 'boat' ? 'sailboat' : config.logo)
    .replace(/• \d{4} •/, '• ' + year(e) + ' •')
  const score = results?.awards[0]
  const stats = past(e) ? [[participantCount,'katılımcı'],[teams.length,'takım'],[games.length,'oyun'],[mediaCount,'paylaşım']] :
    [[config.quotaProgrammer,'programcı'],[config.quotaDesigner,'tasarımcı'],[Math.round((day(e.end)-day(e.start))/86400000)+1,'gün']]
  const cta = past(e)
    ? results?.ranking.length ? ['sonuclar','Sonuçlar ve ödüller','trophy'] : ['oyunlar','Oyunlar','gamepad-2']
    : open(e) ? ['basvuru','Kampa başvur','ticket'] : ['','Etkinliği aç','arrow-right']
  return `<div class="wrap section">
    ${historyMenu(e)}
    <div class="ar-letter">
      <div>
        <div class="ar-dateline">${icon('calendar-days',17)} ${dates(e)}</div>
        <h2>${theme ? '“' + esc(theme) + '”' : esc(e.place)}</h2>
        ${config.description ? '<p>'+esc(config.description)+'</p>' : ''}
        ${score ? `<p>“${esc(score.name)}” kategorisini <em>${esc(score.title)}</em> ile <strong>${esc(score.team)}</strong> takımı kazandı.</p>` : ''}
        ${open(e) ? '<p>Son başvuru <strong>' + dateText(e.deadline) + ' · 23.59</strong></p>' : ''}
        <div class="row"><a class="btn sun" href="${link(e,cta[0])}">${cta[1]} ${icon(cta[2],18)}</a>
          ${past(e) ? '<button class="arrow" data-ar-report>' + icon('download',17) + ' Kamp özetini indir</button>' : calendar(e)}</div>
      </div>
      <div class="ar-keepsake">${birds}
        <figure class="ar-paperpic"><img src="${asset(config.cover)}" alt=""><span>${seal}</span>
          <figcaption class="ar-caption">${icon('map-pin',18)} ${esc(e.place)}</figcaption></figure>
      </div>
    </div>
    <dl class="ar-statistics">${stats.map(([value, label])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
  </div>`
}

function showcase({event:e, games, results}) {
  if (!games.length) return ''
  return `<section class="ar-arcade"><div class="wrap section">
    <div class="between ar-heading"><div><div class="eyebrow">${icon('moon-star',19)} Game Jam · ${year(e)}</div>
      <h2>Yayımlanan oyunlar</h2></div><a class="arrow" href="${link(e,'oyunlar')}">Tüm oyunlar ${icon('arrow-right',18)}</a></div>
    <div class="ar-boxart">${games.map(g => {
      const url = ['kiyi','fener','ruzgari'].includes(g.cover) ? asset(g.cover) : file(e,g.cover)
      const award = results?.awards.find(a => a.team === g.team && a.title === g.title)
      return `<a class="ar-cover" href="${link(e,'oyun/'+encodeURIComponent(g.slug))}">
        <div><img src="${url}" alt="" loading="lazy">${award ? '<span>' + icon('trophy',15) + esc(award.name) + '</span>' : ''}</div>
        <h3>${esc(g.title)} ${icon('arrow-up-right',19)}</h3><p>${esc(g.team)} takımı</p>
      </a>`
    }).join('')}</div>
    ${results?.ranking.length ? `<div class="ar-results">
      <h3>Jüri sıralaması</h3>
      <ul>${results.ranking.map((g,i) => `<li><strong>${rank(g,i)}${esc(g.title)}</strong> · ${esc(g.team)} <span>${points(g.total)}</span></li>`).join('')}</ul>
      <a class="arrow" href="${link(e,'sonuclar')}">Bütün sonuçlar ve ödüller ${icon('arrow-right',17)}</a>
    </div>` : ''}
  </div></section>`
}

function people({event:e, teams, program, sponsors, staff}) {
  const roles = Object.entries(staffLabels).map(([role,label]) =>
    [label, staff.filter(person => person.role === role).map(person => esc(person.name)).join(' · ')])
  const sponsor = s => {
    const content = (s.logo ? '<img src="'+file(e,s.logo)+'" alt="" loading="lazy">' : '') + esc(s.name)
    return `<li>${s.url && /^https:\/\//.test(s.url) ? `<a href="${esc(s.url)}" rel="noopener noreferrer" target="_blank">${content} ${icon('arrow-up-right',15)}</a>` : `<strong>${content}</strong>`} <span>${esc(s.category)}</span></li>`
  }
  return `<section class="wrap section ar-people">
    <div><h2>Eğitim programı</h2>
      ${program.length ? `<ul class="ar-ledger">${program.map(lesson => `<li>
        <time datetime="${esc(lesson.day)}T${esc(lesson.time)}">${day(lesson.day).toLocaleDateString('tr-TR',{day:'numeric',month:'short'})} · ${esc(lesson.time)}</time>
        <div><strong>${esc(lesson.title)}</strong><span>${esc(lesson.room)} · ${lesson.minutes} dk</span></div>
      </li>`).join('')}</ul>` : '<p class="muted">Programda kayıtlı eğitim yok.</p>'}
      <a class="arrow" href="${link(e,'program')}">Günlük program ${icon('arrow-right',18)}</a>
    </div>
    <div class="ar-contributors">
      ${teams.length ? `<div><h2>Takımlar</h2><ul class="ar-team-list">${teams.map(t=>`<li>${esc(t.name)} <span>${t.members} kişi</span></li>`).join('')}</ul></div>` : ''}
      ${staff.length ? `<div><h2>Kamp ekibi</h2><dl class="ar-staff">${roles.filter(([,names])=>names).map(([label,names])=>`<div><dt>${label}</dt><dd>${names}</dd></div>`).join('')}</dl></div>` : ''}
      ${sponsors.length ? `<div><h2>Sponsorlar</h2><ul class="ar-sponsors">${sponsors.map(sponsor).join('')}</ul></div>` : ''}
    </div>
  </section>`
}

function album({event:e, media}) {
  if (!media.length) return ''
  return `<section class="wrap section ar-album">
    <div class="between ar-heading"><h2>Kamp albümü</h2><a class="arrow" href="${link(e,'galeri')}">Tüm paylaşımlar ${icon('arrow-right',18)}</a></div>
    <div class="ar-strip">${media.map(p => {
      const src = p.art ? asset(p.art) : file(e,p.file_id)
      return `<a href="${link(e,'galeri/'+encodeURIComponent(p.id))}">
        ${p.video ? `<video muted playsinline preload="metadata" src="${src}"></video>` : `<img src="${src}" loading="lazy" alt="">`}
        <span>${p.video ? icon('video',16)+' ' : ''}${esc(p.title)}</span></a>`
    }).join('')}</div>
  </section>`
}

export function render(route, parts) {
  if (route === 'etkinlikler' && !parts[1]) return schedule(events())
  if (!detail) return notice()
  const e = detail.event
  // The detail may open inside another event. Paint its own saved accent on the first frame.
  const {color,customColor}=detail.config
  const accent=customColor && validAccent(color) ? color : brandAccent
  return banner({eyebrow:past(e) ? 'Kamp arşivi' : stateLabel(e), title:name(e)}) +
    `<div class="ar-archive" data-font="${esc(detail.config.font)}" style="--sun:${accent}">${introduction(detail)}${showcase(detail)}${people(detail)}${album(detail)}</div>`
}
function download(contents,type,filename) {
  const file = URL.createObjectURL(new Blob([contents],{type}))
  const link = document.createElement('a')
  link.href = file
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(file), 5000)
}

function calendarFile(e) {
  const quote = s => s.replaceAll('\\','\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[,;]/g,'\\$&')
  const end = day(e.end)
  end.setDate(end.getDate()+1)
  const dayKey = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('')
  const content = [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//BAUN//Jam Adasi//TR','CALSCALE:GREGORIAN',
    'BEGIN:VEVENT','UID:jam-' + encodeURIComponent(e.id) + '@jam-adasi.local',
    'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g,'').split('.')[0] + 'Z',
    'DTSTART;VALUE=DATE:' + dayKey(day(e.start)), 'DTEND;VALUE=DATE:' + dayKey(end),
    'SUMMARY:' + quote(e.name), 'LOCATION:' + quote(e.place), 'END:VEVENT', 'END:VCALENDAR',''
  ].join('\r\n')
  download(content,'text/calendar;charset=utf-8','jam-adasi-' + e.start + '.ics')
  toast('Takvim dosyasını açarak etkinliği takvimine ekleyebilirsin.')
}

function summaryFile(data) {
  const {event:e, theme, results, participantCount, teams, games, program} = data
  const lines = [
    e.name, dates(e), e.place, '',
    theme ? 'Game Jam · ' + theme : 'Game Jam',
    participantCount + ' katılımcı · ' + teams.length + ' takım · ' + games.length + ' oyun',
    ...teams.map(t => t.name + ' · ' + t.members + ' kişi'),
    ...games.map(g => g.title + ' · ' + g.team),
    '', ...program.map(s => dateText(s.day) + ' · ' + s.time + ' · ' + s.title + ' · ' + s.minutes + ' dk'),
    '', ...(results?.awards || []).map(a => a.name + ' — ' + a.title + ' · ' + a.team),
    ...(results?.ranking || []).map((r,i) => rank(r,i) + r.title + ' · ' + r.team + ' · ' + points(r.total))
  ]
  download('\uFEFF' + lines.join('\r\n'), 'text/plain;charset=utf-8', 'jam-adasi-' + year(e) + '-ozet.txt')
}

function filters(root) {
  const select = root.querySelector('[data-ar-year]')
  const input = root.querySelector('[data-ar-search]')
  const previous = viewState().archive || {}
  let state = previous.state || 'all'
  select.value = previous.year || ''
  input.value = previous.query || ''
  const all = events()
  // Turkish dotted and dotless i both occur in otherwise identical search terms.
  const normalize = value => value.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ı','i')
  function update(next) {
    state = next
    let visible = 0
    const query = normalize(input.value.trim())
    root.querySelectorAll('[data-ar-state]').forEach(el => {
      const active = el.dataset.arState === state
      el.classList.toggle('active',active)
      el.setAttribute('aria-pressed',String(active))
    })
    root.querySelectorAll('.ar-event').forEach((el,i) => {
      const e = all[i]
      const text = normalize([e.name,e.place,year(e)].join(' '))
      el.hidden = (state !== 'all' && state !== e.state) || Boolean(select.value && select.value !== year(e)) || !text.includes(query)
      if (!el.hidden) visible++
    })
    root.querySelector('[data-ar-count]').textContent = visible + ' etkinlik'
    root.querySelector('[data-ar-empty]').hidden = visible !== 0
    keepView({archive:{state, year:select.value, query:input.value}})
  }
  input.addEventListener('input', () => update(state))
  select.addEventListener('change', () => update(state))
  root.querySelectorAll('[data-ar-state]').forEach(el => {
    el.onclick = () => update(el.dataset.arState)
  })
  root.querySelector('[data-ar-reset]').onclick = () => {
    select.value = ''
    input.value = ''
    update('all')
    root.querySelector('[data-ar-state=all]').focus()
  }
  update(state)
}

export function mount(root) {
  if (root.querySelector('[data-ar-year]')) filters(root)
  const archive = root.querySelector('.ar-archive')
  if (archive && detail) {
    const data = detail
    archive.querySelector('[data-ar-report]')?.addEventListener('click', () => summaryFile(data))
  }
  root.querySelectorAll('[data-ar-cal]').forEach(button => {
    const item = events().find(e => e.id === button.dataset.arCal)
    if (item) button.onclick = () => calendarFile(item)
  })
}
