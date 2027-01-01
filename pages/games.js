import {keepView,viewState,banner,icon,stamp,esc,read,save,toast,dialog,refresh} from '../core.js'
import {api,session,download} from '../client.js'
import {gameActions,mountGameActions} from './submission.js'
import {playGame} from './play.js'


export const games = [
  {
    slug: 'kiyi', title: 'Kıyı Çizgisi', team: 'Poyraz', setting: 'Deniz',
    art: 'yelken', symbol: 'sailboat',
    summary: 'Dar geçitlerde dümeni kır, tekneni kayalıklardan kurtar.',
    story: 'Balıkçılar yola çıktı bile. Sabahın ilk ışıklarında Cunda’nın girintili kıyıları boyunca sana güvenli bir rota bulmak düşüyor.',
    goal: 'On kayayı geride bırak ve güvenli koya ulaş.',
    touch: 'Tekneyi sağa veya sola sürükle.',
    keys: 'Sağ ve sol ok tuşlarıyla dümeni çevir.',
    award: 'Kıyı boyunca daralan geçitler, tek bir dümen hareketini bile heyecanlı bir karara dönüştürüyor.'
  },
  {
    slug: 'fener', title: 'Gece Feneri', team: 'Mavi Saat', setting: 'Deniz',
    art: 'gece', symbol: 'flashlight',
    summary: 'Fenerin ışığını çevir, gecenin içinde kaybolan teknelere yol göster.',
    story: 'Son vapur iskeleden ayrıldı. Koyun üstüne karanlık çökerken küçük tekneler limanın yolunu bulmak için senin ışığını bekliyor.',
    goal: 'Işığı teknelerin üzerinde tutarak beş tekneye yol göster.',
    touch: 'Fenerin ışığını sağa veya sola sürükle.',
    keys: 'Sağ ve sol ok tuşlarıyla ışığı yönlendir.',
    award: 'Denizin sessizliğini bir ışık huzmesiyle bölen bu oyun, oyuncuya fener bekçiliğinin sorumluluğunu hissettiriyor.'
  },
  {
    slug: 'ruzgari', title: 'Rüzgârı Yakala', team: 'İmbat', setting: 'Gökyüzü',
    art: 'degirmen', symbol: 'wind',
    summary: 'Uçurtmanı havada tut, martıların arasından süzül.',
    story: 'Adanın tepesinde rüzgâr çıktı. Elindeki rengârenk uçurtma yükselirken gökyüzünü kuşlarla paylaşmanın bir yolunu bulmalısın.',
    goal: 'Kuşlara çarpmadan sekiz martı sürüsünü geride bırak.',
    touch: 'Yükselmek için ekrana basılı tut, alçalmak için bırak.',
    keys: 'Boşluk tuşunu basılı tutarak yüksel, bırakarak alçal.',
    award: 'Uçurtma ipinin gerginliği tek tuşla hissediliyor. Kuş sürüleri, her geçişte oyuna yeni bir ritim katıyor.'
  }
]
const underline = `<svg class="gm-brush" viewBox="0 0 165 12" preserveAspectRatio="none" aria-hidden="true">
  <path fill="currentColor" d="M1 7Q63-4 163 4L159 7Q84 1 4 11ZM27 11Q90 2 154 6Q64 8 27 11Z"/></svg>`
const gulls = `<svg class="gm-gulls" viewBox="0 0 89 47" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true">
  <path d="M4 28q14-3 23 8 5-15 19-16M49 10q8-1 14 6 3-10 15-12M65 32q7-3 12 4 3-7 9-9"/></svg>`

let panel, edition, data, generation = 0

export async function load(route,parts) {
  const request = ++generation
  if (route === 'yonetim') {
    panel = await import('./jury-admin.js')
    return panel.load()
  }
  const jury = route === 'juri'
  const requested = jury ? null : parts[route === 'oyun' ? 2 : 1]
  const current = session.events.find(e=>e.id===requested) || session.event
  const bundle = await api(jury ? '/jury' : '/games?event='+encodeURIComponent(current.id))
  // On an upcoming edition, give visitors a real previous gallery to explore.
  const archive = session.events.find(e=>e.state==='archived' && e.id!==current.id)
  if (route==='oyunlar' && !bundle.games.length && archive) {
    const past = await api('/games?event='+encodeURIComponent(archive.id))
    bundle.archive = past.games.map(g=>decorate(g,archive))
  }
  if (request!==generation) return
  edition = current
  data = {...bundle,games:bundle.games.map(g=>decorate(g,current))}
}

function decorate(g,event) {
  const art = g.demo && games.find(d=>d.slug===g.slug)
  return {...art,...g,setting:art?.setting||g.genre,symbol:art?.symbol||'gamepad-2',
    eventId:event.id, edition:editionName(event), summary:art?.summary||g.description}
}

const editionName = e=>e.name+' · '+e.start.slice(0,4)
const num = n=>Number(n).toLocaleString('tr-TR',{maximumFractionDigits:2})
const date = n=>new Date(n).toLocaleString('tr-TR',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Istanbul'})
const publicPath = (path,eventId=edition.id)=>eventId===session.event.id ? path : '?event='+encodeURIComponent(eventId)+'#/'+path
const href = path=>path.startsWith('?event=')?path:'#/'+path
const gamePath = g=>publicPath('oyun/'+encodeURIComponent(g.slug),g.eventId)
const gameBySlug = slug=>data.games.find(g=>g.slug===slug)
const reviewFor = g=>data.reviews.find(r=>r.submission_id===g.id)
const link = (path,text)=>`<a class="arrow" href="${href(path)}">${esc(text)} ${icon('arrow-right',17)}</a>`
const back = (path,text)=>`<a class="btn line small" href="${href(path)}">${icon('arrow-left',17)} ${esc(text)}</a>`
const source = g=>games.some(a=>a.slug===g.cover) ? 'assets/'+g.cover+'.webp' : download(g.cover,g.eventId)
const gameImage = g=>`<img src="${esc(source(g))}" width="1240" height="698" loading="lazy" alt="">`
const bookmarkKey = ()=> 'bookmarks-'+edition.id+'-'+(session.user?.id||'guest')
function bookmarks() {
  const saved=read(bookmarkKey(),[])
  return Array.isArray(saved)?saved.filter(slug=>gameBySlug(slug)):[]
}

function bookmark(g,withLabel=false) {
  const saved = bookmarks().includes(g.slug)
  return `<button type="button" class="${withLabel?'arrow':'gm-bookmark'}" data-bookmark="${esc(g.slug)}"
    aria-label="${esc(g.title)} oyununu kaydet" aria-pressed="${saved}" title="${saved?'Kayıtlardan çıkar':'Kaydet'}">
    ${icon('bookmark',20)}${withLabel?`<span>${saved?'Kaydedildi':'Kaydet'}</span>`:''}
  </button>`
}

function card(g,jury=false) {
  const score = jury && reviewFor(g)
  const page = jury ? 'juri/'+encodeURIComponent(g.slug) : gamePath(g)
  const status = score?.final ? 'Tamamlandı' : data.closed ? 'Kapandı' : score ? 'Taslak' : 'Bekliyor'
  return `<article class="gm-card" data-setting="${esc(g.setting)}" data-game="${esc(g.slug)}">
    <div class="gm-poster">
      <a class="gm-art" href="${href(page)}" aria-label="${esc(g.title)} ${jury?'puan kartı':'oyun sayfası'}">${gameImage(g)}</a>
      ${jury?`<span class="badge ${score?.final?'':'gold'}">${status}</span>`:g.eventId===edition.id?bookmark(g):''}
    </div>
    <div class="gm-caption">
      <span class="eyebrow">${icon(g.symbol,17)} ${esc(g.team)}</span>
      <h2><a href="${href(page)}">${esc(g.title)}</a></h2>
      <p class="muted">${esc(g.summary)}</p>
    </div>
    <div class="gm-card-actions">
      ${jury ? `<a href="${href(page)}" class="btn ${score?.final?'line':'sun'}">${score?.final || data.closed?'Puan kartı':score?'Devam et':'Puanla'} ${icon('arrow-right',17)}</a>
        ${score?.final?`<strong>${num(score.total)} / 100</strong>`:''}` :
        `${gameActions({...g,video:'',source:''})} ${link(page,'İncele')}`}
    </div>
  </article>`
}

function ballot(g) {
  const choice = data.games.find(item=>item.id===data.vote)
  const done = data.closed || choice
  return `<section class="gm-ballot">
    <div class="gm-ballot-photo">
      <img src="assets/kare-5.webp" loading="lazy" alt="">
      <div class="gm-mark" aria-hidden="true">${stamp(choice?'OY VERİLDİ':'HALK OYU',choice?'check':'heart').replace(session.event.start.slice(0,4),edition.start.slice(0,4))}</div>
    </div>
    <div class="gm-ballot-copy">
      <span class="eyebrow">${icon('heart',17)} Halk oylaması</span>
      <h2>${choice?esc(choice.title)+' için oy verdin':data.closed?'Oylama sona erdi':'Adanın favorisi hangisi?'}</h2>
      <p>${choice?'Halk oylamasına katıldığın için teşekkürler.':data.closed?
        'Jüri sıralamasını ve oy sayılarını sonuç sayfasında inceleyebilirsin.':
        'Doğrulanmış hesabınla bir kez oy verebilirsin. Seçimini sonradan değiştiremezsin.'}</p>
      ${done ? link(publicPath('sonuclar'),'Jam sonuçları') : session.user ?
        `<button type="button" class="btn" data-vote="${esc(g?.slug||'')}">${icon('heart',18)} ${g?'Bu oyuna oy ver':'Oy ver'}</button>`:
        link('giris','Oy vermek için giriş yap')}
    </div>
  </section>`
}

function editions(path) {
  return `<nav class="tabs gm-editions" aria-label="Etkinlik seç">${session.events.filter(e=>e.state!=='draft').map(e=>
    `<a href="${href(publicPath(path,e.id))}" ${e.id===edition.id?'aria-current="page" class="active"':''}>${esc(e.name)} <span>${esc(e.start.slice(0,4))}</span></a>`).join('')}</nav>`
}

function gallery() {
  const list = data.games
  const settings = Array.from(new Set(list.map(g=>g.setting)))
  const intro = banner({
    title:'Oyun iskelesi',eyebrow:esc(editionName(edition)),
    description:list.length?'Takımların oyunlarını keşfet, oyna ve kendi seçkini oluştur.':'Takımların onaylanan oyunları burada yayımlanacak.',
    actions:`<a class="btn sun small" href="${href(publicPath('sonuclar'))}">${icon('trophy',18)} Jam sonuçları</a>`
  })+`<div class="wrap section gm-page gm-gallery">${editions('oyunlar')}`
  if (!list.length) {
    const archive=data.archive
    return intro+(archive?.length?`<div class="between gm-edition-heading"><h2>${esc(archive[0].edition)} arşivinden</h2>
      ${link(publicPath('sonuclar',archive[0].eventId),'Ödüller')}</div>
      <div class="gm-grid gm-posters">${archive.map(g=>card(g)).join('')}</div>`:
      `<div class="paper gm-empty"><h2>Henüz oyun yok</h2>${link('arsiv','Geçmiş kamplara göz at')}</div>`)+'</div>'
  }
  return intro+`<div class="gm-filters" role="group" aria-label="Oyunları filtrele">
      <div class="tabs">${['Tümü',...settings].map((name,i)=>`
        <button type="button" data-filter="${i?'genre-'+esc(name):'all'}" class="${i?'':'active'}" aria-pressed="${!i}">${esc(name)}</button>`).join('')}
      </div>
      <button type="button" class="arrow" data-filter="saved" aria-pressed="false">${icon('bookmark',18)} Kaydettiklerim <span data-count>${bookmarks().length}</span></button>
    </div>
    <div class="gm-grid gm-posters">${list.map(g=>card(g)).join('')}</div>
    <div class="paper gm-empty" data-empty hidden>
      ${icon('bookmark',32)} <h2>Henüz oyun kaydetmedin</h2>
      <p class="muted">Oyunların sağ üst köşesindeki yer imiyle kendi seçkini oluştur.</p>
      <button type="button" class="btn line small" data-reset-filter>Tüm oyunları göster</button>
    </div>
    ${ballot()}
  </div>`
}

function cover(g) {
  if (!g.demo) return `<div class="gm-cover">${gameImage(g)}</div>`
  return `<button type="button" class="gm-cover" data-play="${esc(g.slug)}" aria-label="${esc(g.title)} oyna">
    ${gameImage(g)}<span>${icon('play',31)}</span>
  </button>`
}

function instructions(g) {
  const lines=g.demo?[['flag','Hedef',g.goal],['keyboard','Klavye',g.keys],['hand','Dokunmatik',g.touch]]:
    [['gamepad-2','Kontroller',g.controls]]
  return `<div class="gm-how">
    <h2>Nasıl oynanır?${underline}</h2>
    ${lines.map(([symbol,label,value])=>`<p>${icon(symbol,22)}<span><b>${label}</b>${esc(value)}</span></p>`).join('')}
  </div>`
}

function credits(g) {
  return `<div class="gm-credits">
    <div><h3>Oyun hakkında</h3><p>${esc(g.genre)} · ${esc(g.engine)} · v${g.version}</p><p>${esc(g.technologies)}</p></div>
    <div><h3>Takım ve görevler</h3>${g.members.map(m=>`<p><b>${esc(m.name)}</b> · ${esc(m.duty)}</p>`).join('')}</div>
    ${g.screenshots.length?`<div class="sb-shots">${g.screenshots.map((file,i)=>`<a href="${esc(download(file,g.eventId))}" target="_blank" rel="noopener">
      <img src="${esc(download(file,g.eventId))}" alt="${i+1}. ekran görüntüsü"></a>`).join('')}</div>`:''}
  </div>`
}

function detail(g) {
  const next = data.games[(data.games.indexOf(g)+1)%data.games.length]
  const feedback=data.feedback.filter(f=>f.submission_id===g.id)
  return banner({
    title:esc(g.title),eyebrow:esc(editionName(edition)+' · '+g.team+' takımı'),description:esc(g.story||g.description),
    actions:back(publicPath('oyunlar'),'Tüm oyunlar')
  })+`<div class="wrap section gm-page">
    <div class="gm-detail">
      <div class="gm-print">${cover(g)}<div class="gm-print-note">${icon(g.symbol,19)} ${esc(g.team)} <em>${esc(editionName(edition))}</em></div></div>
      <section>
        ${instructions(g)}
        <div class="row gm-detail-actions">${gameActions(g)}${bookmark(g,true)}</div>
      </section>
    </div>
    ${credits(g)}
    ${feedback.length?`<div class="paper stack"><h2>Takımına jüri notları</h2>${feedback.map(f=>`<p>${esc(f.note)}</p>`).join('')}</div>`:''}
    ${ballot(g)}
    <div class="between gm-next">${link(publicPath('oyunlar'),'Tüm oyunlar')}
      ${next!==g?`<a href="${href(gamePath(next))}">${gameImage(next)}<span><small>Sıradaki oyun</small><strong>${esc(next.title)}</strong></span>${icon('arrow-right',19)}</a>`:''}
    </div>
  </div>`
}


function results() {
  const title = banner({
    title:'Jam sonuçları',eyebrow:esc(editionName(edition)),
    description:data.results?'Jüri puanları, halk oyları ve ödül kazanan takımlar.':
      'Sonuçlar '+date(data.resultsAt)+' tarihinde açıklanacak.',
    actions:back(publicPath('oyunlar'),'Oyunlar')
  })+`<div class="wrap section gm-page">${editions('sonuclar')}`
  if (!data.results?.ranking.length) return title+`<section class="paper gm-empty">
    ${icon('trophy',36)} <h2>${data.results?'Yayımlanmış oyun yok':'Sonuçlar henüz açıklanmadı'}</h2>
    ${link('arsiv','Geçmiş kamplara göz at')}
  </section></div>`
  const {ranking,awards} = data.results
  const entry = row=>data.games.find(g=>g.id===row.submission_id)
  const winner = awards.length && entry(awards[0])
  return title+`${winner?`<article class="gm-winner">
      <div class="gm-podium">
        <div class="gm-print"><img src="assets/kare-6.webp" alt="Kupayı birlikte kaldıran ekip"></div>
        <div class="gm-medal" aria-hidden="true">${icon('trophy',38)}</div>
        <div class="gm-prize-game">${cover(winner)}</div>
      </div>
      <div class="gm-award-text">
        ${gulls}
        <span class="eyebrow">${icon('award',19)} ${esc(awards[0].name)} · ${esc(winner.team)} takımı</span>
        <h2>${esc(winner.title)}${underline}</h2>
        <p>${esc(winner.award||winner.description)}</p>
        <div class="row">${gameActions(winner)} ${link(gamePath(winner),'Oyunu incele')}</div>
      </div>
    </article>`:''}
    ${awards.length>1?`<section class="gm-finalists">
      <div class="between"><h2>Diğer ödüller</h2>${link(publicPath('oyunlar'),'Tüm oyunlar')}</div>
      <div class="grid2">${awards.slice(1).map(row=>`
        <a href="${href(gamePath(entry(row)))}" class="gm-finalist">
          ${gameImage(entry(row))}<div><span class="eyebrow">${esc(row.name)}</span><h3>${esc(row.title)}</h3></div>${icon('arrow-up-right',24)}
        </a>`).join('')}</div>
    </section>`:''}
    <section class="gm-finalists">
      <div class="between"><h2>Genel sıralama</h2></div>
      <table class="gm-ranking"><thead><tr><th>Oyun</th><th>Jüri puanı</th><th>Halk oyu</th></tr></thead>
      <tbody>${ranking.map((row,i)=>`<tr>
        <th scope="row">${link(gamePath(entry(row)),(row.total===null?'':(i+1)+'.\u00a0')+row.title)}<small>${esc(row.team)}</small></th>
        <td>${row.total===null?'Puan yok':num(row.total)}</td><td>${row.votes}</td>
      </tr>`).join('')}</tbody></table>
    </section>
  </div>`
}

function juryList() {
  const finished = data.games.filter(g=>reviewFor(g)?.final).length
  return banner({
    title:'Jüri masası',eyebrow:esc(editionName(edition)),
    description:data.closed?'Puanlama tamamlandı. Gönderdiğin değerlendirmeleri inceleyebilirsin.':
      'Sana atanan oyunları dene, her birini ölçütlere göre puanla. Ara verdiğinde taslağından devam edebilirsin.'
  })+`<div class="wrap section gm-page">
    <div class="gm-jury-head">
      <div class="row"><img src="assets/avatar-${session.user.avatar}.webp" width="60" height="60" alt="">
        <div><span class="eyebrow">${esc(session.user.name)}</span><h2>Atanan oyunlar${underline}</h2></div>
      </div>
      <div class="gm-status">
        <strong>${finished} / ${data.games.length} tamamlandı</strong>
        <div aria-hidden="true">${data.games.map(g=>`<i class="${reviewFor(g)?.final?'is-done':''}"></i>`).join('')}</div>
      </div>
    </div>
    <p class="muted gm-until">Sonuçların açıklanacağı tarih · ${date(data.policy.resultsAt)}</p>
    ${data.games.length?`<div class="gm-grid gm-ledger">${data.games.map(g=>card(g,true)).join('')}</div>`:
      `<p class="paper muted">Henüz sana atanan bir oyun yok. Jüriye sunulacak sürümler kesinleştiğinde burada görünecek.</p>`}
  </div>`
}

function criterion({name,min,max,weight},index,review,locked) {
  const value = review?.ratings[index]
  return `<fieldset class="gm-criterion" ${locked?'disabled':''}>
    <legend>${esc(name)} <span>%${weight}</span></legend>
    <p class="muted fine">${min} – ${max} puan</p>
    ${max-min<=10?`<div class="gm-scale">${Array.from({length:max-min+1},(_,i)=>`
      <label><input type="radio" name="score-${index}" value="${i+min}" required ${value===i+min?'checked':''}>
        <span>${i+min}</span></label>`).join('')}</div>`:
      `<label class="field">Puan<input type="number" step="1" name="score-${index}" value="${value??''}" min="${min}" max="${max}" required></label>`}
  </fieldset>`
}

function reviewPage(g) {
  const review = reviewFor(g)
  const locked = data.closed || review?.final
  const next = data.games.find(item=>item!==g && !reviewFor(item)?.final)
  return banner({
    title:esc(g.title),eyebrow:esc('Jüri · '+g.team+' takımı · '+edition.start.slice(0,4)),
    description:locked?'Bu puan kartı artık değiştirilemez.':'Her ölçüt için belirtilen aralıkta bir puan seç. Yüzdeler ölçütlerin toplam puana katkısını gösterir.',
    actions:back('juri','Jüri masası')
  })+`<div class="wrap section gm-page gm-review">
    <aside class="gm-review-info">
      <div class="gm-print">${cover(g)}</div>
      <div class="between"><span class="eyebrow">${icon(g.symbol,18)} ${esc(g.team)}</span>${gameActions(g)}</div>
      <p class="gm-until">${esc(g.description)}</p>
      ${instructions(g)}
      ${credits(g)}
    </aside>
    <form class="paper gm-scorecard">
      <div class="between gm-score-head">
        <h2>Puan kartı${underline}</h2><span class="badge ${review?.final?'':'gold'}" data-status>${review?.final?'Gönderildi':data.closed?'Kapandı':review?'Taslak':'Yeni'}</span>
      </div>
      ${data.policy.criteria.map((item,i)=>criterion(item,i,review,locked)).join('')}
      <label class="field">Takıma geri bildirim ${locked?'':'(isteğe bağlı)'}
        <textarea name="note" rows="3" maxlength="600" ${locked?'readonly':''} placeholder="${locked?'Not eklenmedi.':'Notun sonuçlarla birlikte takıma iletilir.'}">${esc(review?.note||'')}</textarea>
      </label>
      <div class="gm-passage" aria-hidden="true"><span>${icon('sailboat',28)}</span>${icon('flag',19)}</div>
      <div class="gm-total"><div>Toplam puan<p class="fine muted" data-rated></p></div>
        <strong><output name="total" aria-live="polite">${num(review?.total||0)}</output> / 100</strong>
      </div>
      <div class="row gm-submit">
        ${locked ? next && !data.closed ? link('juri/'+encodeURIComponent(next.slug),'Sıradaki oyun · '+next.title):link('juri','Jüri masasına dön'):
          `<button type="button" class="btn line" data-draft>Taslağı kaydet</button>
           <button class="btn sun" type="submit">Puanı gönder ${icon('send',17)}</button>`}
      </div>
    </form>
  </div>`
}

export function render(route,parts) {
  if (route==='yonetim') return panel.render()
  if (route==='oyunlar') return gallery()
  if (route==='sonuclar') return results()
  const jury = route==='juri'
  if (jury && !parts[1]) return juryList()
  const g = gameBySlug(parts[1])
  if (g) return jury?reviewPage(g):detail(g)
  return banner({
    title:jury?'Atama bulunamadı':'Oyun bulunamadı',eyebrow:esc(editionName(edition)),
    description:jury?'Yalnızca sana atanan oyunları değerlendirebilirsin.':'Bu oyun arşivde yer almıyor.',
    actions:jury?back('juri','Jüri masasına dön'):back(publicPath('oyunlar'),'Oyunlara dön')
  })
}

function openBallot(g) {
  const box=dialog('Halk oylaması',`
    <form class="gm-poll">
      <p>Favori oyununu seç. Bir kez oy verebilirsin ve onayladığında seçimin kesinleşir.</p>
      ${data.games.map(item=>`<label>
        <input type="radio" name="choice" value="${item.id}" ${item===g?'checked':''} required>
        ${gameImage(item)}
        <span><strong>${esc(item.title)}</strong><small>${esc(item.team)}</small></span>
      </label>`).join('')}
      <div class="row gm-submit">
        <button type="button" class="btn line" data-cancel>Vazgeç</button>
        <button type="submit" class="btn sun">${icon('heart',17)} Oyumu onayla</button>
      </div>
    </form>`)
  box.querySelector('[data-cancel]').onclick=()=>box.close()
  box.querySelector('.gm-poll').onsubmit=async e=>{
    e.preventDefault()
    const submission=Number(new FormData(e.currentTarget).get('choice'))
    box.close()
    await api('/games/vote?event='+encodeURIComponent(edition.id),{submission})
    toast('Oy verdiğin için teşekkürler!')
    refresh()
  }
}

function setupReview(form,g) {
  const {criteria}=data.policy
  const status=form.querySelector('[data-status]')
  const values=()=> criteria.map((c,i)=>{
    const value=form.elements.namedItem('score-'+i).value
    return value==='' ? null : Number(value)
  })
  function updateTotal() {
    const ratings=values()
    const total=ratings.reduce((sum,n,i)=>{
      const {min,max,weight}=criteria[i]
      return n===null || n<min || n>max ? sum : sum+(n-min)*weight/(max-min)
    },0)
    form.elements.namedItem('total').value=num(total)
    form.style.setProperty('--gm-score',total+'%')
    form.querySelector('[data-rated]').textContent=`${ratings.filter(n=>n!==null).length} / ${criteria.length} ölçüt puanlandı`
  }
  updateTotal()
  if (reviewFor(g)?.final || data.closed) return
  async function commit(final) {
    const ratings=values()
    const note=form.elements.namedItem('note').value.trim()
    const buttons=form.querySelectorAll('button')
    buttons.forEach(b=>b.disabled=true)
    try {
      await api('/jury/review',{submission:g.id,criteria,ratings,note,final})
      toast(final?'Puanın jüri masasına ulaştı.':'Taslağın kaydedildi.')
      if (final) refresh()
      else status.textContent='Taslak'
    } finally { buttons.forEach(b=>b.disabled=false) }
  }
  form.oninput=()=>{
    updateTotal()
    status.textContent='Kaydedilmedi'
  }
  form.querySelector('[data-draft]').onclick=()=>commit(false)
  form.onsubmit=e=>{
    e.preventDefault()
    const box=dialog('Puanı gönder',`
      <div class="stack"><p><strong>${esc(g.title)}</strong> için verdiğin toplam puan <strong>${esc(form.elements.namedItem('total').value)} / 100</strong>. Gönderdikten sonra puanlarını ve notunu değiştiremezsin.</p>
        <div class="row gm-submit">
          <button class="btn line" type="button" data-cancel>Geri dön</button>
          <button class="btn sun" type="button" data-confirm>${icon('check',18)} Onayla ve gönder</button>
        </div>
      </div>`)
    box.querySelector('[data-cancel]').onclick=()=>box.close()
    box.querySelector('[data-confirm]').onclick=()=>{
      box.close()
      return commit(true)
    }
  }
}

export function mount(root,route,parts) {
  if (route==='yonetim') return panel.mount(root)
  const form=root.querySelector('.gm-scorecard')
  if (form) setupReview(form,gameBySlug(parts[1]))
  const filters=root.querySelectorAll('[data-filter]')
  let active='all'
  function filter(name) {
    active=name
    keepView({gameFilter:name})
    const saved=bookmarks()
    filters.forEach(button=>{
      const selected=name===button.dataset.filter
      button.classList.toggle('active',selected)
      button.setAttribute('aria-pressed',String(selected))
    })
    const cards=root.querySelectorAll('.gm-card')
    cards.forEach(el=>{
      el.hidden=name==='saved'?!saved.includes(el.dataset.game):name!=='all' && name!=='genre-'+el.dataset.setting
    })
    root.querySelector('[data-empty]').hidden=[...cards].some(el=>!el.hidden)
    root.querySelector('[data-count]').textContent=saved.length
  }
  filters.forEach(button=>button.onclick=()=>filter(button.dataset.filter))
  if ([...filters].some(btn=>btn.dataset.filter===viewState().gameFilter)) filter(viewState().gameFilter)
  const reset=root.querySelector('[data-reset-filter]')
  if (reset) reset.onclick=()=>filter('all')
  root.querySelectorAll('[data-bookmark]').forEach(button=>{
    button.onclick=()=>{
      const slug=button.dataset.bookmark
      const saved=new Set(bookmarks())
      const adding=!saved.has(slug)
      if (adding) saved.add(slug)
      else saved.delete(slug)
      save(bookmarkKey(),[...saved])
      button.setAttribute('aria-pressed',String(adding))
      button.title=adding?'Kayıtlardan çıkar':'Kaydet'
      const label=button.querySelector('span')
      if (label) label.textContent=adding?'Kaydedildi':'Kaydet'
      if (filters.length) filter(active)
      toast(adding?'Oyun kaydedildi.':'Oyun kayıtlardan çıkarıldı.')
    }
  })
  root.querySelectorAll('[data-play]').forEach(button=>{
    button.onclick=()=>playGame(button.dataset.play,gameBySlug(button.dataset.play))
  })
  mountGameActions(root)
  const poll=root.querySelector('[data-vote]')
  if (poll) poll.onclick=()=>openBallot(gameBySlug(poll.dataset.vote))
  const deadline=data.resultsAt ?? data.policy.resultsAt
  if (!data.closed && deadline-data.serverNow<2_147_483_000) {
    const timer=setTimeout(()=>refresh(),Math.max(1000,deadline-data.serverNow+150))
    return ()=>clearTimeout(timer)
  }
}
