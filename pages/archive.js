import { banner, edge, icon, stamp, esc, read, toast } from '../core.js'

const defaults = [
  { id: '2027', name: 'Jam Adası', start: '2027-05-10', end: '2027-05-16', place: 'Çağış Kampüsü, Balıkesir', state: 'published' },
  { id: '2026', name: 'Jam Adası', start: '2026-05-11', end: '2026-05-17', place: 'Çağış Kampüsü, Balıkesir', state: 'archived' }
]
const year = e => e.start.slice(0, 4)
const past = e => e.state === 'archived'
const href = e => past(e) ? '#/arsiv/' + encodeURIComponent(e.id) :
  e.id === '2027' ? '#/kamp' : '#/etkinlikler/' + encodeURIComponent(e.id)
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
  const settings = read('eventSettings', {})
  return read('adminEvents', defaults)
    .filter(e => ['archived','published'].includes(e.state))
    .map(e => {
      if (String(e.id) !== '2027') return {...e, id:String(e.id)}
      return { ...e, id: '2027', name:settings.name || e.name || defaults[0].name, start:settings.start || e.start || defaults[0].start, end:settings.end || e.end || defaults[0].end, deadline:settings.deadline || '2027-04-25' }
    })
    .sort((a,b) => b.start.localeCompare(a.start))
}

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

function item(e,i) {
  const previous = past(e)
  const scene = e.id === '2027' ? 'ada' : e.id === '2026' ? 'kare-5' : ['iskele','degirmen','atolye'][i%3]
  const intro = previous ?
    e.id === '2026' ? 'Geçen yılın finaline dön. Oyunları dene, ödüllere ve kamp albümüne göz at.' : 'Bu etkinlik tamamlandı. Arşiv kaydına göz at.' :
    e.id === '2027' ? 'Beş gün atölye, ardından takımınla 48 saatlik bir Game Jam. Son başvuru ' + dateText(e.deadline) + '.' : ''
  return `<article class="ar-event" data-year="${year(e)}" data-state="${e.state}">
    <a href="${href(e)}" class="ar-scenery" aria-label="${name(e)}" tabindex="-1">
      <span class="ar-paint"><img src="assets/${scene}.webp" alt=""></span>
      <b>${year(e)}${brush}</b>${birds}
    </a>
    <div class="ar-content">
      <span class="ar-flag ${previous ? 'past' : ''}">${icon(previous ? 'archive' : 'flag',15)}${previous ? 'Arşivde' : 'Yayında'}</span>
      <h2><a href="${href(e)}">${name(e)}</a></h2>
      ${meta(e)}
      ${intro ? '<p>' + intro + '</p>' : ''}
      <div class="row"><a href="${href(e)}" class="btn ${previous ? 'line' : 'sun'}">${previous ? 'Arşive git' : 'Etkinliği incele'} ${icon('arrow-right',18)}</a>
        ${!previous ? calendar(e) : e.id === '2026' ? '<a class="arrow" href="#/oyunlar">' + icon('gamepad-2',19) + ' Oyunları gör</a>' : ''}</div>
    </div>
  </article>`
}

function schedule(all) {
  const years = Array.from(new Set(all.map(year)))
  return `${banner({ art:'yelken', eyebrow:'Kamp takvimi', title:'Etkinlikler', description:'Sıradaki kampı takvimine ekle veya geçmiş yılların oyunlarına dön.' })}
    <section class="wrap section ar-schedule">
      <div class="between ar-toolbar">
        <div class="tabs" aria-label="Etkinlik durumu" role="group">
          ${[['all','Tümü'],['published','Yayında'],['archived','Arşivde']].map(([v,t],i) => `<button class="${i ? '' : 'active'}" data-ar-state="${v}" aria-pressed="${!i}">${t}</button>`).join('')}
        </div>
        <label class="ar-years">${icon('calendar-range',18)}<select aria-label="Yıla göre filtrele" data-ar-year><option value="">Tüm yıllar</option>${years.map(y=>`<option>${y}</option>`).join('')}</select>${icon('chevron-down',17)}</label>
      </div>
      <div class="ar-list">
        ${all.map(item).join('')}
        <div class="ar-empty" data-ar-empty ${all.length ? 'hidden' : ''}><h2>Bu seçimde etkinlik yok.</h2><button class="btn line" data-ar-reset>Filtreleri temizle</button></div>
      </div>
      <p class="ar-count fine muted" aria-live="polite" data-ar-count>${all.length} etkinlik</p>
    </section>`
}

function notice() {
  return `${banner({art:'iskele',eyebrow:'Kamp takvimi',title:'Etkinlik bulunamadı',description:'Bu etkinliğin herkese açık bir kaydı yok.'})}
    <section class="wrap section"><a class="btn line" href="#/etkinlikler">${icon('arrow-left')} Etkinliklere dön</a></section>`
}

function historyMenu(e,list) {
  return list.length > 1 ? `<nav class="tabs ar-history" aria-label="Arşivdeki kamplar">${list.map(entry => `<a href="${href(entry)}" ${e.id === entry.id ? 'class="active" aria-current="page"' : ''}>${name(entry)}</a>`).join('')}</nav>` : ''
}

function detail(e,list=[]) {
  if (!e) return notice()
  const count = Math.round((day(e.end) - day(e.start)) / 86400000) + 1
  return `${banner({ art: past(e) ? 'kutuphane' : 'iskele', eyebrow:past(e) ? 'Kamp arşivi' : 'Kamp takvimi', title:name(e), description:dates(e) })}
    <section class="wrap section ar-detail">
      ${historyMenu(e,list)}
      <a class="arrow" href="#/etkinlikler">${icon('arrow-left',18)} Tüm etkinlikler</a>
      <div class="ar-letter">
        <div><div class="eyebrow">${past(e) ? 'Tamamlandı' : 'Yayında'}</div>
          <h2>${name(e)}</h2>
          ${meta(e)}
          <p>${past(e) ? 'Bu etkinlik ' + count + ' gün sürdü. Henüz arşive eklenmiş bir paylaşım yok.' :
          'Bu etkinlik ' + count + ' gün sürecek. Günlük program henüz yayımlanmadı.'}</p>
          ${past(e) ? '' : '<div class="row">' + calendar(e) + '</div>'}
        </div>
        <div class="ar-paperpic"><img src="assets/${past(e) ? 'amfi' : 'atolye'}.webp" alt=""><span>${seal(e)}</span></div>
      </div>
    </section>`
}

const finalists = [
  ['kiyi', 'Kıyı Çizgisi', 'Poyraz'],
  ['fener', 'Gece Feneri', 'Mavi Saat'],
  ['ruzgari', 'Rüzgârı Yakala', 'İmbat']
]
const champion = () => finalists.find(([slug]) => slug === read('winner','kiyi')) || finalists[0]
const seal = e => stamp(past(e) ? 'KAMP ARŞİVİ' : 'JAM ADASI','sailboat').replace('• 2027 •', '• ' + year(e) + ' •')

function archive(e, list) {
  if (!e) return notice()
  if (e.id !== '2026') return detail(e,list)
  const [winningSlug,winningTitle,winningTeam] = champion()
  return `${banner({
    art:'kutuphane', title:'Kamp arşivi', eyebrow:'Jam Adası · ' + year(e),
    description:'Son gecenin ışıkları, ilk oyunlar ve final sahnesinden kalanlar.',
    actions:'<a class="arrow" href="#/etkinlikler">' + icon('arrow-left',18) + ' Tüm etkinlikler</a>'
  })}
    <div class="ar-archive">
      <div class="wrap section">
      ${historyMenu(e,list)}
      <div class="ar-letter">
        <div>
          <div class="ar-dateline">${icon('calendar-days',17)} ${dates(e)}</div>
          <h2>${name(e)}</h2>
          <p>Cuma akşamı amfide iki kelime duyuldu. <em>“Yönünü Bul.”</em> Kırk sekiz saat sonra bir tekne, bir deniz feneri ve bir uçurtma aynı perdede buluştu.</p>
          <p><strong>${winningTeam}</strong> takımı, <a href="#/oyun/${winningSlug}">${winningTitle}</a> ile büyük ödülü aldı.</p>
          <div class="row"><a class="btn sun" href="#/sonuclar">Ödül töreni ${icon('trophy',18)}</a>
          <button class="arrow" data-ar-report>${icon('download',17)} Kamp özetini indir</button></div>
        </div>
        <div class="ar-keepsake">${birds}
          <a href="#/galeri/kare-6" class="ar-paperpic"><img src="assets/kare-6.webp" alt="Kupa kaldıran kamp katılımcıları"><span>${seal(e)}</span>
          <div class="ar-caption">Final gecesi, Balıkesir ${icon('images',20)}</div></a>
        </div>
      </div>
      </div>
      <section class="ar-arcade">
        ${edge}
        <div class="wrap section">
        <div class="between ar-heading"><div><div class="eyebrow">${icon('moon-star',19)} Final gecesi · 2026</div>
          <h2>Finale kalan oyunlar</h2></div><a class="arrow" href="#/oyunlar">Oyun iskelesi ${icon('arrow-right',18)}</a></div>
        <div class="ar-boxart">${finalists.map(([slug,title,team]) => `<a class="ar-cover" href="#/oyun/${slug}">
          <div><img src="assets/${slug}.webp" alt="" loading="lazy">${slug === winningSlug ? '<span>' + icon('trophy',15) + ' Büyük ödül</span>' : ''}</div>
          <h3>${title} ${icon('arrow-up-right',19)}</h3><p>${team} takımı</p>
        </a>`).join('')}</div>
        </div>
        ${edge}
      </section>
      <section class="wrap section ar-album">
        <div class="between ar-heading"><h2>Kamp albümü</h2><a class="arrow" href="#/galeri">Tüm kareler ${icon('arrow-right',18)}</a></div>
        <div class="ar-strip">${[[1,'İskelede buluşma'],[2,'İlk çizgiler'],[3,'Gece mesaisi'],[5,'Son sunum']].map(([id,caption]) => `<a href="#/galeri/kare-${id}" aria-label="${caption} · Kareyi aç"><img src="assets/kare-${id}.webp" loading="lazy" alt=""><span>${caption}</span></a>`).join('')}</div>
      </section>
    </div>`
}

export function render(route,parts) {
  const list = events()
  const entry = list.find(e => e.id === parts[1])
  if (route === 'arsiv') {
    const archived = list.filter(past)
    if (!archived.length) return notice()
    const current = parts[1] ? archived.find(e => e.id === parts[1]) : archived.find(e => e.id === '2026') || archived[0]
    return archive(current,archived)
  }
  return parts[1] ? (entry && past(entry) ? archive(entry,list.filter(past)) : detail(entry)) : schedule(list)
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
  const quote = s => s.replaceAll('\\','\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&')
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

function summaryFile(e) {
  const [,title,team] = champion()
  const text = [
    e.name + ' · ' + year(e),'BAÜN Oyun Geliştirme Kampı',dates(e),e.place,'',
    'Game Jam · Yönünü Bul', '48 saat · 3 finalist', '',
    'Büyük ödül — ' + title + ' (' + team + ')', '',
    'Finalistler', ...finalists.map(([,title,team]) => title + ' · ' + team + ' takımı'), '',
    'Jam Adası kamp arşivi · Örnek etkinlik verileri'
  ].join('\r\n')
  download('\uFEFF' + text, 'text/plain;charset=utf-8', 'jam-adasi-' + year(e) + '-ozet.txt')
}

export function mount(root) {
  const filter = root.querySelector('[data-ar-year]')
  let state = 'all'
  function update(next) {
    state = next
    let visible = 0
    root.querySelectorAll('[data-ar-state]').forEach(el => {
      const active = el.dataset.arState === state
      el.classList.toggle('active',active)
      el.setAttribute('aria-pressed',String(active))
    })
    root.querySelectorAll('.ar-event').forEach(el => {
      el.hidden = (state !== 'all' && state !== el.dataset.state) || Boolean(filter.value && filter.value !== el.dataset.year)
      if (!el.hidden) visible++
    })
    root.querySelector('[data-ar-count]').textContent = visible + ' etkinlik'
    root.querySelector('[data-ar-empty]').hidden = visible !== 0
  }
  filter?.addEventListener('change',() => update(state))
  root.addEventListener('click', event => {
    const target = event.target.closest('button')
    if (!target) return
    if (target.dataset.arState) update(target.dataset.arState)
    if (target.hasAttribute('data-ar-reset')) {
      filter.value = ''
      update('all')
      root.querySelector('[data-ar-state=all]').focus()
    }
    if (target.dataset.arCal) {
      const item = events().find(e => e.id === target.dataset.arCal)
      if (item) calendarFile(item)
    }
    if (target.hasAttribute('data-ar-report')) {
      const item = events().find(e => e.id === '2026')
      if (item) summaryFile(item)
    }
  })
}
