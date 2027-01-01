import { banner, esc, icon, stamp, viewState, keepView } from '../core.js'
import { api, session } from '../client.js'
import { asCsv, asWorkbook } from './admin-export.js'

const states = {
  sent:'İncelemede', invited:'Davet edildi', accepted:'Kesin kayıt', waitlist:'Yedekte',
  declined:'Daveti reddetti', rejected:'Başvurusu reddedildi', expired:'Davet süresi doldu'
}
const groups = { track:'Alan', year:'Sınıf', faculty:'Fakülte veya yüksekokul', department:'Bölüm' }
const label = (key, value) => key === 'track' ? (value === 'designer' ? 'Tasarımcı' : 'Programcı')
  : key === 'year' ? (Number(value) ? value + '. sınıf' : 'Hazırlık') : value
const hours = minutes => Math.round(minutes / 60 * 100) / 100
const number = value => typeof value === 'number' ? value.toLocaleString('tr-TR') : value
const shortDate = date => new Date(date+'T12:00:00').toLocaleDateString('tr-TR', {day:'numeric', month:'short', year:'numeric'})
const timestamp = now => new Date(now).toLocaleString('tr-TR',{dateStyle:'long', timeStyle:'short', timeZone:'Europe/Istanbul'})
const link = (path, title) => `<a class="arrow" href="#/${path}">${title} ${icon('arrow-up-right',17)}</a>`
const section = (title, body, action = '') => `<section class="adm-sheet"><header class="between"><h2>${title}</h2>${action}</header>${body}</section>`
const chart = (name, value, max) => `<div class="stats-bar">
  <span>${esc(name)}</span><progress aria-label="${esc(name)}" value="${value}" max="${max || 1}"></progress><b>${number(value)}</b></div>`
const metrics = items => `<div class="adm-meters">${items.map(([name,value]) =>
  `<div><strong>${number(value)}</strong><span>${name}</span></div>`).join('')}</div>`

let data
const getStats = (values = {}) => api('/stats?' + new URLSearchParams(values))

export async function load(route, parts) {
  const saved = viewState().report
  const filter = saved?.id === session.event.id ? saved.values : {}
  data = await getStats(parts[1] === 'raporlar' ? filter : {view:'summary'})
}

function overview({admissions, training, competition, capacity, start}) {
  const {counts, total} = admissions
  const pending = [counts.sent && counts.sent+' incelemede', counts.waitlist && counts.waitlist+' yedekte'].filter(Boolean)
  const queue = total ? [total+' başvuru', ...pending].join(' · ') : 'Henüz başvuru yok.'
  const occupied = counts.accepted + counts.invited
  const steps = [
    ['yonetim/basvurular', 'Başvurular', queue, 'kare-1'],
    ['yonetim/egitimler', 'Eğitim ve yoklama', `${training.lessons} oturum planlandı. ${training.recorded ? 'Ortalama devam %'+training.average+'.' : 'Devam oranı henüz hesaplanmadı.'}`, 'kare-2'],
    ['yonetim/takimlar', 'Takımlar', `${training.participants} katılımcı ve ${competition.teams.length} etkin takım var.`, 'kare-4'],
    ['yonetim/teslimler', 'Oyun teslimleri', competition.submitted ? `${competition.submitted} takım oyun yükledi. ${competition.final} oyun jüriye hazır.` : 'Henüz oyun yüklenmedi.', 'kare-5'],
    ['yonetim/oduller', 'Jüri ve ödüller', `${competition.judges} jüri üyesi · ${competition.expected ? competition.reviewed+' / '+competition.expected+' değerlendirme tamamlandı' : competition.final ? 'Puanlama için uygun jüri üyesi bekleniyor' : 'Değerlendirme henüz başlamadı'}`, 'kare-6']
  ]
  const ops = [
    ['organizasyon/ayarlar','Etkinlik ayarları','settings-2'], ['organizasyon/gorevler','Görevler','list-checks'],
    ['organizasyon/butce','Bütçe','wallet'], ['hakedis','Hakedişler','receipt-text'], ['organizasyon/kaynaklar','Kaynaklar','package-open'],
    ['organizasyon/sponsorlar','Sponsorlar','handshake'], ['organizasyon/duyurular','Duyurular','megaphone'],
    ['organizasyon/belgeler','Belgeler','scroll-text'], ['galeri/onay','Albüm onayı','images']
  ]
  const headline = counts.accepted ? counts.accepted + ' kişi kaydını tamamladı.' : 'Henüz kesin kayıt yok.'
  return `<div class="stats-overview">
    <div class="adm-body"><article class="adm-ticket">
      <div class="adm-ticket-copy"><span class="eyebrow">${shortDate(start)} · Kamp başlangıcı</span>
      <h2>${headline}</h2><p>${counts.invited ? counts.invited+' kişi henüz yanıt vermedi.' : 'Yanıt bekleyen davet yok.'}</p></div>
      <div class="adm-boarding" aria-hidden="true"><img src="assets/yelken.webp" alt="">
        <div class="adm-stamp">${stamp('Jam Adası','anchor')}</div></div>
      <div class="adm-ticket-foot"><div class="between"><strong>Dolu kontenjan</strong><b>${occupied} / ${capacity}</b></div>
        <progress value="${occupied}" max="${capacity || 1}" aria-label="Dolu kontenjan"></progress></div>
    </article>
    ${section('Organizasyon', `<nav class="adm-shortcuts" aria-label="Organizasyon kısayolları">
      ${ops.map(([path,title,symbol])=>`<a href="#/${path}">${icon(symbol,19)}${title}</a>`).join('')}</nav>`,link('organizasyon','Tüm işler'))}
    </div>
    ${section('Kampın gidişatı',steps.map(([path,title,description,art])=>`
      <a class="adm-task" href="#/${path}"><span class="adm-print"><img src="assets/${art}.webp" alt=""></span>
        <div><strong>${title}</strong><div class="fine muted">${description}</div></div>${icon('arrow-right',19)}</a>`).join(''))}
  </div>`
}

const asTable = (title, headers, rows) => ({title, headers, rows})
const filterSummary = ({filters}) => Object.entries(filters).map(([key,value]) => label(key, value)).join(' · ') || 'Tüm başvurular'

// One set of rows feeds on-screen tables, the print view, CSV and Excel.
function tablesFor(report) {
  const {admissions:a, training:t, competition:c, budget:b, pay, results, comparison} = report
  const filters = asTable('Rapor bilgileri',['Bilgi','Değer'],[
    ['Etkinlik',report.name], ['Başlangıç',shortDate(report.start)], ['Rapor tarihi',timestamp(report.now)],
    ['Başvuru filtresi',filterSummary(report)]
  ])
  const status = asTable('Başvuru dağılımı',['Durum','Kişi'],[
    ['Toplam başvuru',a.total], ['Tekrar başvuran',a.returning], ...Object.entries(states).map(([key,name])=>[name,a.counts[key]])
  ])
  const dimensions = Object.fromEntries(Object.entries(groups).map(([key,title]) =>
    [key, asTable(title,[title,'Başvuru','Kesin kayıt','Ret'],a.groups[key].map(row=>[label(key,row.label),row.count,row.accepted,row.rejected]))]))
  const training = asTable('Eğitim ve devam',['Gösterge','Değer'],[
    ['Katılımcı',t.participants],['Planlanan oturum',t.lessons],['Planlanan eğitim (saat)',hours(t.minutes)],
    ['Devam oranı hesaplanan kişi',t.recorded],['Ortalama devam (%)',t.average ?? '—'],
    ['Devamsızlık riski',t.atRisk],['Devam koşulunu sağlayan',t.eligible],
    ['Onaylı eğitmen ve yardımcı süresi (kişi-saat)',hours(pay.minutes)]
  ])
  const budget = asTable('Bütçe ve hakediş',['Kalem','Tutar (TL)'],[
    ['Toplam gelir',b.income/100], ['Gelirdeki sponsor payı',b.sponsorship/100],
    ['Toplam gider',b.expense/100], ['Giderdeki onaylı hakediş',pay.cost/100],
    ['Ödenen hakediş',pay.paid/100], ['Ödenecek hakediş',(pay.cost-pay.paid)/100], ['Bakiye',b.balance/100]
  ])
  const jury = asTable('Jüri ilerlemesi',['Gösterge','Adet'],[
    ['Jüri üyesi',c.judges], ['Etkin takım', c.teams.length], ['Sürüm yükleyen takım',c.submitted],
    ['Son sürümü seçilen oyun',c.final], ['Muaf tutulan değerlendirme',c.final*c.judges-c.expected],
    ['Beklenen değerlendirme',c.expected], ['Tamamlanan değerlendirme',c.reviewed], ['Eksik değerlendirme',c.expected-c.reviewed]
  ])
  const deliveries = asTable('Takım teslimleri',['Takım','Sürüm sayısı','Son oyun','Yayın','Değerlendirme'],
    c.teams.map(t=>[t.name, t.versions, t.game || 'Seçilmedi', t.published ? 'Yayında' : 'Yayımlanmadı', t.game ? t.expected ? t.reviews+' / '+t.expected : 'Uygun jüri yok' : '—']))
  const ranking = asTable('Yarışma sonuçları',['Sıra','Oyun','Takım','Puan','Halk oyu'],
    (results?.ranking || []).map((r,index)=>[r.total===null?'—':index+1,r.title,r.team,r.total ?? '—',r.votes]))
  const awards = asTable('Ödüller',['Ödül','Oyun','Takım'],
    (results?.awards || []).map(r=>[r.name,r.title,r.team]))
  const history = asTable('Etkinlik karşılaştırması',['Etkinlik','Başlangıç','Başvuru','Kesin kayıt','Ret','Eğitim (sa.)','Takım','Final oyunu'],
    comparison.map(r=>[r.name,shortDate(r.start),r.applications,r.accepted,r.rejected,hours(r.minutes),r.teams,r.games]))
  return {filters, status, ...dimensions, training, budget, jury, deliveries, ranking, awards, history}
}

function table({title, headers, rows}, empty = 'Henüz kayıt yok.') {
  if (!rows.length) return `<p class="muted fine">${empty}</p>`
  const stacked=headers.length>3
  return `<div class="stats-table" tabindex="0" role="region" aria-label="${title}">
    <table class="${stacked?'stats-rows':''}" aria-label="${title}"><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([first, ...rest])=>`<tr><th scope="row">${esc(first)}</th>${rest.map((v,i)=>`<td>
      ${stacked?`<span aria-hidden="true">${headers[i+1]}</span>`:''}<span>${esc(number(v))}</span></td>`).join('')}</tr>`).join('')}</tbody></table>
  </div>`
}
function filters({admissions, filters}) {
  return `<form class="stats-filter" aria-label="Başvuruları filtrele">
    ${Object.entries(groups).map(([key,name])=>`<label class="field">${name}<select name="${key}">
      <option value="">Tümü</option>${admissions.choice[key].map(v=>
        `<option value="${esc(v)}"${String(v)===filters[key]?' selected':''}>${esc(label(key,v))}</option>`).join('')}</select></label>`).join('')}
    <div class="row"><button class="btn small">${icon('list-filter',18)} Filtrele</button>
    <button class="btn line small" type="reset">Temizle</button></div></form>`
}

function reportContent(report) {
  const {admissions:a} = report
  const {status,track,year,faculty,department,training,budget,jury,deliveries,ranking,awards,history} = tablesFor(report)
  const grid = rows => `<div class="grid2">${rows.map(group=>section(group.title,table(group))).join('')}</div>`
  return section('Başvuru özeti',`
    <p class="muted fine">Seçtiğin filtreler yalnızca başvuru dağılımlarını etkiler.</p>
    ${filters(report)}<div class="stats-status" role="status">${esc(filterSummary(report))} · ${a.total} başvuru</div>
    ${a.total ? `${metrics([['Tekrar başvuran',a.returning],['Kesin kayıt',a.counts.accepted],['Reddedilen başvuru',a.counts.rejected]])}
      <div class="stats-charts">${status.rows.slice(2).map(([name,value])=>chart(name,value,a.total)).join('')}</div>`
      : '<p class="muted">Bu seçim için başvuru bulunamadı.</p>'}`, link('yonetim/basvurular','Başvurular')) +
      (a.total ? grid([track,year,faculty,department]) : '') +
    `<div class="stats-divider"><h2>Etkinlik geneli</h2><span class="fine muted">${timestamp(report.now)} · Türkiye saati</span></div>
     <div class="grid2">
       ${section(training.title,table(training),link('yonetim/egitimler','Eğitimler'))}
       ${section(budget.title,table(budget),link('organizasyon/butce','Bütçe'))}
     </div>
     ${section(jury.title, '<p class="muted fine">Jüri üyelerinin kendi takımlarına ait veya katkıda bulundukları oyunlar beklenen değerlendirme sayısına dahil edilmez.</p>'+table(jury),link('yonetim/oduller','Jüri ve ödüller'))}
     ${section(deliveries.title,table(deliveries),link('yonetim/teslimler','Teslimler'))}
     ${section(ranking.title,table(ranking, report.results ? 'Yayımlanmış sonuç yok.' : 'Sonuçlar henüz açıklanmadı.')+
       (awards.rows.length ? `<h3 class="adm-report-title">Ödüller</h3>${table(awards)}` : ''))}
     ${section(history.title,`<p class="muted fine">Raporlarına erişebildiğin etkinlikler, başlangıç tarihine göre sıralanır.</p>${table(history)}`)}`
}

export function render(route, parts) {
  const details = parts[1] === 'raporlar'
  const actions = details ? `<button data-export="csv" class="btn line small">${icon('download',17)} CSV</button>
     <button data-export="xml" class="btn line small" title="Excel XML çalışma kitabı">${icon('sheet',17)} Excel</button>
     <button data-export="pdf" class="btn small">${icon('printer',17)} Yazdır / PDF</button>` :
    `<a class="btn sun" href="#/yonetim/raporlar">${icon('chart-no-axes-combined',19)} Raporlar</a>`
  return banner({
    title: details ? 'Raporlar' : 'Kamp yönetimi',
    eyebrow:esc(data.name)+' · '+data.start.slice(0,4), actions
  })+`<div class="wrap section adm-body stats-page">${details ? reportContent(data) : overview(data)}</div>`
}

function saveReport(report, extension) {
  if (extension === 'pdf') return window.print()
  const csv = extension === 'csv'
  const rows = Object.values(tablesFor(report))
  const file = new Blob([csv ? asCsv(rows) : asWorkbook(rows)], {
    type: csv ? 'text/csv;charset=utf-8' : 'application/xml;charset=utf-8'
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = `kamp-raporu-${report.id}.${extension}`
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href), 5000)
}

export function mount(root, route, parts) {
  if (parts[1] !== 'raporlar') return
  const page = root.querySelector('.stats-page')
  const buttons = root.querySelectorAll('[data-export]')
  let report = data
  buttons.forEach(button => button.onclick = () => saveReport(report, button.dataset.export))
  async function filter(event) {
    event.preventDefault()
    if (page.hasAttribute('aria-busy')) return
    const values = event.type === 'reset' ? {} : Object.fromEntries([...new FormData(event.target)].filter(([,v])=>v))
    const status = page.querySelector('.stats-status')
    status.textContent = 'Rapor güncelleniyor…'
    page.setAttribute('aria-busy','true')
    const controls = [...page.querySelectorAll('button,select'), ...buttons]
    controls.forEach(el => el.disabled = true)
    try {
      const result = await getStats(values)
      if (!root.isConnected || result.id !== report.id) return
      report = result
      keepView({report: {id:report.id, values}})
      page.innerHTML = reportContent(report)
      const current = page.querySelector('.stats-status')
      current.tabIndex = -1
      current.focus()
    } catch (error) {
      status.textContent = error.message
    } finally {
      page.removeAttribute('aria-busy')
      controls.forEach(el => el.disabled = false)
    }
  }
  page.addEventListener('submit',filter)
  page.addEventListener('reset',filter)
}
