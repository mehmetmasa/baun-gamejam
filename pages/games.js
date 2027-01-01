import { keepView, viewState, banner, icon, stamp, esc, read, save, toast, dialog, refresh } from '../core.js'
import { playGame } from './play.js'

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

const gameBySlug = slug => games.find(game => game.slug === slug)
const vote = () => gameBySlug(read('gameVote', ''))
const bookmarks = () => read('bookmarks', [])
const reviewFor = slug => read('scores', {})[slug]
const juryMember = 'Nehir Kurt'
const num = value => Number(value).toLocaleString('tr-TR', {maximumFractionDigits: 1})
const gameImage = game => `<img src="assets/${game.slug}.webp" width="1240" height="698" alt="">`
const playButton = game => `<button type="button" class="btn sun" data-play="${game.slug}" aria-label="${game.title} oyna">${icon('play', 19)} Oyna</button>`
const link = (path, text) => `<a class="arrow" href="#/${path}">${text} ${icon('arrow-right', 17)}</a>`
const back = (path, text) => `<a class="btn line small" href="#/${path}">${icon('arrow-left', 17)} ${text}</a>`
const underline = `<svg class="gm-brush" viewBox="0 0 165 12" preserveAspectRatio="none" aria-hidden="true">
  <path fill="currentColor" d="M1 7Q63-4 163 4L159 7Q84 1 4 11ZM27 11Q90 2 154 6Q64 8 27 11Z"/></svg>`
const gulls = `<svg class="gm-gulls" viewBox="0 0 89 47" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true">
  <path d="M4 28q14-3 23 8 5-15 19-16M49 10q8-1 14 6 3-10 15-12M65 32q7-3 12 4 3-7 9-9"/></svg>`

function assignedGames() {
  const assignments = read('juryAssignments', {})
  return games.filter(g => !Object.hasOwn(assignments, g.slug) || assignments[g.slug].includes(juryMember))
}

function bookmark(game, withLabel = false) {
  const saved = bookmarks().includes(game.slug)
  return `<button type="button" class="${withLabel ? 'arrow' : 'gm-bookmark'}" data-bookmark="${game.slug}"
    aria-label="${game.title} oyununu kaydet" aria-pressed="${saved}" title="${saved ? 'Kayıtlardan çıkar' : 'Kaydet'}">
    ${icon('bookmark', 20)}${withLabel ? `<span>${saved ? 'Kaydedildi' : 'Kaydet'}</span>` : ''}
  </button>`
}

function card(game, jury = false) {
  const score = jury && reviewFor(game.slug)
  const page = `${jury ? 'juri' : 'oyun'}/${game.slug}`
  const state = score?.final ? 'Tamamlandı' : score ? 'Taslak' : 'Bekliyor'
  return `<article class="gm-card" data-setting="${game.setting}" data-game="${game.slug}">
    <div class="gm-poster">
      <a class="gm-art" href="#/${page}" aria-label="${game.title} ${jury ? 'puan kartı' : 'oyun sayfası'}">${gameImage(game)}</a>
      ${jury ? `<span class="badge ${score?.final ? '' : 'gold'}">${state}</span>` : bookmark(game)}
    </div>
    <div class="gm-caption">
      <span class="eyebrow">${icon(game.symbol, 17)} ${game.team}</span>
      <h2><a href="#/${page}">${game.title}</a></h2>
      <p class="muted">${game.summary}</p>
    </div>
    <div class="gm-card-actions">
      ${jury ?
        `<a href="#/${page}" class="btn ${score?.final ? 'line' : 'sun'}">${score?.final ? 'Puanları gör' : score ? 'Devam et' : 'Puanla'} ${icon('arrow-right', 17)}</a>
         ${score?.final ? `<strong>${num(score.total)} / 100</strong>` : `<button type="button" class="arrow" data-play="${game.slug}">${icon('play', 16)} Oyna</button>`}` :
        `${playButton(game)} ${link(page, 'İncele')}`}
    </div>
  </article>`
}

function ballot(game) {
  const choice = vote()
  return `<section class="gm-ballot">
    <div class="gm-ballot-photo">
      <img src="assets/kare-5.webp" loading="lazy" alt="">
      <div class="gm-mark" aria-hidden="true">${stamp(choice ? 'OY VERİLDİ' : 'HALK OYU', choice ? 'check' : 'heart').replace('2027', '2026')}</div>
    </div>
    <div class="gm-ballot-copy">
      <span class="eyebrow">${icon('heart', 17)} Halk oylaması</span>
      <h2>${choice ? `${choice.title} için oy verdin` : 'Adanın favorisi hangisi?'}</h2>
      <p>${choice ? 'Halk oylamasına katıldığın için teşekkürler.' : 'Halk oylamasında bir kez oy verebilirsin. Seçimini sonradan değiştiremezsin.'}</p>
      ${choice ? choice === game ? link('oyunlar', 'Tüm oyunlar') : link('oyun/' + choice.slug, 'Seçtiğim oyun') :
        `<button type="button" class="btn" data-vote="${game?.slug || ''}">${icon('heart', 18)} ${game ? 'Bu oyuna oy ver' : 'Oy ver'}</button>`}
    </div>
  </section>`
}

function gallery() {
  return banner({
    title: 'Oyun iskelesi', eyebrow: 'Jam Adası · 2026 arşivi', art: 'yelken',
    description: 'Bir tekne, bir fener, bir uçurtma. Takımların 48 saatte geliştirdiği oyunları tarayıcında oyna.',
    actions: `<a class="btn sun small" href="#/sonuclar">${icon('trophy', 18)} Sonuçları gör</a>`
  }) + `<div class="wrap section gm-page gm-gallery">
    <div class="gm-filters" role="group" aria-label="Oyunları filtrele">
      <div class="tabs">${['Tümü', 'Deniz', 'Gökyüzü'].map((name, index) => `
        <button type="button" data-filter="${name}" class="${index ? '' : 'active'}" aria-pressed="${!index}">${name}</button>`).join('')}
      </div>
      <button type="button" class="arrow" data-filter="saved" aria-pressed="false">${icon('bookmark', 18)} Kaydettiklerim <span data-count>${bookmarks().length}</span></button>
    </div>
    <div class="gm-grid gm-posters">${games.map(game => card(game)).join('')}</div>
    <div class="paper gm-empty" data-empty hidden>
      ${icon('bookmark', 32)} <h2>Henüz oyun kaydetmedin</h2>
      <p class="muted">Oyunların sağ üst köşesindeki yer imiyle kendi seçkini oluştur.</p>
      <button type="button" class="btn line small" data-reset-filter>Tüm oyunları göster</button>
    </div>
    ${ballot()}
  </div>`
}

function cover(game) {
  return `<button type="button" class="gm-cover" data-play="${game.slug}" aria-label="${game.title} oyna">
    ${gameImage(game)}<span>${icon('play', 31)}</span>
  </button>`
}

function instructions(game) {
  return `<div class="gm-how">
    <h2>Nasıl oynanır?${underline}</h2>
    <p>${icon('flag', 22)}<span><b>Hedef</b>${game.goal}</span></p>
    <p>${icon('keyboard', 22)}<span><b>Klavye</b>${game.keys}</span></p>
    <p>${icon('hand', 22)}<span><b>Dokunmatik</b>${game.touch}</span></p>
  </div>`
}

function detail(game) {
  const next = games[(games.indexOf(game) + 1) % games.length]
  return banner({
    title: game.title, eyebrow: `2026 · ${game.team} takımı`, art: game.art, description: game.story,
    actions: back('oyunlar', 'Tüm oyunlar')
  }) + `<div class="wrap section gm-page">
    <div class="gm-detail">
      <div class="gm-print">${cover(game)}<div class="gm-print-note">${icon(game.symbol, 19)} ${game.team} <em>“Yönünü Bul” · 2026</em></div></div>
      <section>
        ${instructions(game)}
        <div class="row gm-detail-actions">${playButton(game)}${bookmark(game, true)}</div>
      </section>
    </div>
    ${ballot(game)}
    <div class="between gm-next">${link('sonuclar', '2026 sonuçları')}
      <a href="#/oyun/${next.slug}">${gameImage(next)}<span><small>Sıradaki oyun</small><strong>${next.title}</strong></span>${icon('arrow-right', 19)}</a>
    </div>
  </div>`
}

function results() {
  const winner = gameBySlug(read('winner', '')) || games[0]
  return banner({
    title: 'Jam sonuçları', eyebrow: 'Ödül töreni · 2026', art: 'amfi',
    description: 'Üç takım, “Yönünü Bul” temasını kendi oyun dünyasına taşıdı. İşte jürinin seçimi.',
    actions: back('arsiv', 'Arşive dön')
  }) + `<div class="wrap section gm-page">
    <article class="gm-winner">
      <div class="gm-podium">
        <div class="gm-print"><img src="assets/kare-6.webp" alt="Kupayı birlikte kaldıran ekip"></div>
        <div class="gm-medal" aria-hidden="true">${icon('trophy', 38)}</div>
        <div class="gm-prize-game">${cover(winner)}</div>
      </div>
      <div class="gm-award-text">
        ${gulls}
        <span class="eyebrow">${icon('award', 19)} Büyük ödül · ${winner.team} takımı</span>
        <h2>${winner.title}${underline}</h2>
        <p>${winner.award}</p>
        <div class="row">${playButton(winner)} ${link('oyun/' + winner.slug, 'Oyunu incele')}</div>
      </div>
    </article>
    <section class="gm-finalists">
      <div class="between"><h2>Diğer finalistler</h2>${link('oyunlar', 'Tüm oyunlar')}</div>
      <div class="grid2">${games.filter(g => g !== winner).map(g => `
        <a href="#/oyun/${g.slug}" class="gm-finalist">
          ${gameImage(g)}<div><span class="eyebrow">${g.team}</span><h3>${g.title}</h3></div>${icon('arrow-up-right', 24)}
        </a>`).join('')}</div>
    </section>
  </div>`
}

function juryList() {
  const assigned = assignedGames()
  const finished = assigned.filter(g => reviewFor(g.slug)?.final).length
  return banner({
    title: 'Jüri masası', eyebrow: 'Jam Adası · 2026', art: 'liman',
    description: 'Sana atanan oyunları dene, her birini dört ölçüte göre puanla. Ara verdiğinde taslağından devam edebilirsin.'
  }) + `<div class="wrap section gm-page">
    <div class="gm-jury-head">
      <div class="row"><img src="assets/avatar-7.webp" width="60" height="60" alt="">
        <div><span class="eyebrow">${juryMember}</span><h2>Atanan oyunlar${underline}</h2></div>
      </div>
      <div class="gm-status">
        <strong>${finished} / ${assigned.length} tamamlandı</strong>
        <div aria-hidden="true">${assigned.map(g => `<i class="${reviewFor(g.slug)?.final ? 'is-done' : ''}"></i>`).join('')}</div>
      </div>
    </div>
    ${assigned.length ?
      `<div class="gm-grid gm-ledger">${assigned.map(g => card(g, true)).join('')}</div>` :
      `<p class="paper muted">Henüz sana atanan bir oyun yok. Organizatör atama yaptığında oyunlar burada görünecek.</p>`}
  </div>`
}

const criteria = [
  ['play', 'Oynanış', 'Kontroller anlaşılır mı? Oyuncu hareketlerinin karşılığını alıyor mu?'],
  ['idea', 'Özgünlük', 'Oyun, bildik bir fikre nasıl yeni bir yorum getiriyor?'],
  ['theme', 'Temaya uyum', '“Yönünü Bul” teması oyunun mekaniklerine ve hikâyesine nasıl yansıyor?'],
  ['style', 'Sunum', 'Görsel dil ve arayüz, oyun deneyimini nasıl destekliyor?']
]
const weights = () => read('juryWeights', [30, 30, 25, 15])

function criterion([key, label, description], weight, review) {
  const value = review?.ratings?.[key]
  return `<fieldset class="gm-criterion" ${review?.final ? 'disabled' : ''}>
    <legend>${label} <span>%${num(weight)}</span></legend>
    <p class="muted fine">${description}</p>
    <div class="gm-scale">${Array.from({length: 11}, (_, i) => `
      <label><input type="radio" name="score-${key}" value="${i}" required ${value === i ? 'checked' : ''}>
        <span>${i}</span></label>`).join('')}
    </div>
  </fieldset>`
}

function reviewPage(game) {
  const review = reviewFor(game.slug)
  const assigned = assignedGames()
  const next = assigned.find(g => g !== game && !reviewFor(g.slug)?.final)
  const multiplier = weights()
  return banner({
    title: game.title, eyebrow: `Jüri · ${game.team} takımı · 2026`, art: 'atolye',
    description: review?.final ? 'Değerlendirmeni gönderdin. Kaydedilen puanlarını ve notunu burada inceleyebilirsin.' : 'Her ölçüt için 0 ile 10 arasında bir puan seç. Yüzdeler ölçütlerin toplam puana katkısını gösterir.',
    actions: back('juri', 'Jüri masası')
  }) + `<div class="wrap section gm-page gm-review">
    <aside class="gm-review-info">
      <div class="gm-print">${cover(game)}</div>
      <div class="between"><span class="eyebrow">${icon(game.symbol, 18)} ${game.team}</span>${playButton(game)}</div>
      ${instructions(game)}
    </aside>
    <form class="paper gm-scorecard">
      <div class="between gm-score-head">
        <h2>Puan kartı${underline}</h2><span class="badge ${review?.final ? '' : 'gold'}" data-status>${review?.final ? 'Gönderildi' : review ? 'Taslak' : 'Yeni'}</span>
      </div>
      ${criteria.map((item, i) => criterion(item, multiplier[i], review)).join('')}
      <label class="field">Jüri notu ${review?.final ? '' : '(isteğe bağlı)'}
        <textarea name="note" rows="3" maxlength="600" ${review?.final ? 'readonly' : ''} placeholder="${review?.final ? 'Not eklenmedi.' : 'Değerlendirmeni birkaç cümleyle açıkla.'}">${esc(review?.note || '')}</textarea>
      </label>
      <div class="gm-passage" aria-hidden="true"><span>${icon('sailboat',28)}</span>${icon('flag',19)}</div>
      <div class="gm-total"><div>Toplam puan<p class="fine muted" data-rated></p></div>
        <strong><output name="total" aria-live="polite">${num(review?.total || 0)}</output> / 100</strong>
      </div>
      <div class="row gm-submit">
        ${review?.final ? next ? link('juri/' + next.slug, 'Sıradaki oyun · ' + next.title) : link('juri', 'Jüri masasına dön') :
          `<button type="button" class="btn line" data-draft>Taslağı kaydet</button>
           <button class="btn sun" type="submit">Puanı gönder ${icon('send', 17)}</button>`}
      </div>
    </form>
  </div>`
}

function unavailable(jury) {
  return banner({
    art: 'iskele', title: jury ? 'Atama bulunamadı' : 'Oyun bulunamadı', eyebrow: 'Jam Adası',
    description: jury ? 'Yalnızca sana atanan oyunları değerlendirebilirsin.' : 'Bu oyun arşivde yer almıyor.',
    actions: jury ? back('juri', 'Jüri masasına dön') : back('oyunlar', 'Oyunlara dön')
  })
}

export function render(route, parts) {
  const game = gameBySlug(parts[1])
  switch (route) {
    case 'oyun': return game ? detail(game) : unavailable(false)
    case 'sonuclar': return results()
    case 'juri':
      if (!parts[1]) return juryList()
      return assignedGames().includes(game) ? reviewPage(game) : unavailable(true)
    default: return gallery()
  }
}

function openBallot(game) {
  if (vote()) return refresh()
  const box = dialog('Halk oylaması', `
    <form class="gm-poll">
      <p>Favori oyununu seç. Bir kez oy verebilirsin ve onayladığında seçimin kesinleşir.</p>
      ${games.map(g => `<label>
        <input type="radio" name="choice" value="${g.slug}" ${g === game ? 'checked' : ''} required>
        ${gameImage(g)}
        <span><strong>${g.title}</strong><small>${g.team}</small></span>
      </label>`).join('')}
      <div class="row gm-submit">
        <button type="button" class="btn line" data-cancel>Vazgeç</button>
        <button type="submit" class="btn sun">${icon('heart', 17)} Oyumu onayla</button>
      </div>
    </form>`)
  box.querySelector('[data-cancel]').onclick = () => box.close()
  box.querySelector('.gm-poll').onsubmit = event => {
    event.preventDefault()
    const choice = new FormData(event.currentTarget).get('choice')
    if (!vote() && gameBySlug(choice)) {
      save('gameVote', choice)
      toast('Oy verdiğin için teşekkürler!')
    }
    box.close()
    refresh()
  }
}

function setupReview(form, game) {
  const multiplier = weights()
  const total = form.elements.namedItem('total')
  const status = form.querySelector('[data-status]')
  const rated = form.querySelector('[data-rated]')
  const locked = reviewFor(game.slug)?.final
  function getScore() {
    const ratings = {}
    let units = 0
    criteria.forEach(([key], index) => {
      const value = form.elements.namedItem('score-' + key).value
      if (value !== '') {
        ratings[key] = Number(value)
        units += Number(value) * multiplier[index]
      }
    })
    return {ratings, total: Math.round(units) / 10, note: form.elements.namedItem('note').value.trim()}
  }
  function updateTotal() {
    const data = getScore()
    total.value = num(data.total)
    form.style.setProperty('--gm-score', data.total + '%')
    rated.textContent = `${Object.keys(data.ratings).length} / ${criteria.length} ölçüt puanlandı`
  }
  updateTotal()
  if (locked) return
  function commit(data, final) {
    const scores = read('scores', {})
    if (!assignedGames().includes(game) || scores[game.slug]?.final || weights().some((weight, i) => weight !== multiplier[i])) {
      toast('Değerlendirme bilgileri değişti. Güncel puan kartı açıldı.')
      return refresh()
    }
    scores[game.slug] = {...data, final}
    save('scores', scores)
    if (final) {
      toast('Puanın jüri masasına ulaştı.')
      refresh()
    } else {
      status.textContent = 'Taslak'
      toast('Taslağın kaydedildi.')
    }
  }
  form.oninput = () => {
    updateTotal()
    status.textContent = 'Kaydedilmedi'
  }
  form.querySelector('[data-draft]').onclick = () => commit(getScore(), false)
  form.onsubmit = event => {
    event.preventDefault()
    const data = getScore()
    const box = dialog('Puanı gönder', `
      <div class="stack"><p><strong>${game.title}</strong> için verdiğin toplam puan <strong>${num(data.total)} / 100</strong>. Gönderdikten sonra puanlarını ve notunu değiştiremezsin.</p>
        <div class="row gm-submit">
          <button class="btn line" type="button" data-cancel>Geri dön</button>
          <button class="btn sun" type="button" data-confirm>${icon('check', 18)} Onayla ve gönder</button>
        </div>
      </div>`)
    box.querySelector('[data-cancel]').onclick = () => box.close()
    box.querySelector('[data-confirm]').onclick = () => {
      box.close()
      commit(data, true)
    }
  }
}

export function mount(root, route, parts) {
  const form = root.querySelector('.gm-scorecard')
  if (form) setupReview(form, gameBySlug(parts[1]))
  const filters = root.querySelectorAll('[data-filter]')
  let active = 'Tümü'
  function filter(name) {
    active = name
    keepView({gameFilter:name})
    const saved = bookmarks()
    filters.forEach(button => {
      const selected = name === button.dataset.filter
      button.classList.toggle('active', selected)
      button.setAttribute('aria-pressed', String(selected))
    })
    const cards = root.querySelectorAll('.gm-card')
    cards.forEach(el => {
      el.hidden = name === 'saved' ? !saved.includes(el.dataset.game) : name !== 'Tümü' && name !== el.dataset.setting
    })
    root.querySelector('[data-empty]').hidden = [...cards].some(el => !el.hidden)
    root.querySelector('[data-count]').textContent = saved.length
  }
  filters.forEach(button => {button.onclick = () => filter(button.dataset.filter)})
  if ([...filters].some(btn=>btn.dataset.filter===viewState().gameFilter)) filter(viewState().gameFilter)
  const reset = root.querySelector('[data-reset-filter]')
  if (reset) reset.onclick = () => filter('Tümü')
  root.querySelectorAll('[data-bookmark]').forEach(button => {
    button.onclick = () => {
      const slug = button.dataset.bookmark
      const saved = new Set(bookmarks())
      const adding = !saved.has(slug)
      if (adding) saved.add(slug)
      else saved.delete(slug)
      save('bookmarks', [...saved])
      button.setAttribute('aria-pressed', String(adding))
      button.title = adding ? 'Kayıtlardan çıkar' : 'Kaydet'
      const label = button.querySelector('span')
      if (label) label.textContent = adding ? 'Kaydedildi' : 'Kaydet'
      if (filters.length) filter(active)
      toast(adding ? 'Oyun kaydedildi.' : 'Oyun kayıtlardan çıkarıldı.')
    }
  })
  root.querySelectorAll('[data-play]').forEach(button => {
    button.onclick = () => playGame(button.dataset.play)
  })
  const poll = root.querySelector('[data-vote]')
  if (poll) poll.onclick = () => openBallot(gameBySlug(poll.dataset.vote))
}
