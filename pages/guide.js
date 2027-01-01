import { banner, esc, icon, stamp, registration, keepView, viewState } from '../core.js'
import { api, session, download } from '../client.js'

const timeZone = 'Europe/Istanbul'
const day = (d, full = false) => d.toLocaleDateString('tr-TR', { timeZone, day:'numeric', month:'long', year:full ? 'numeric' : undefined })
const when = d => day(d) + ' · ' + d.toLocaleTimeString('tr-TR', {timeZone, hour:'2-digit', minute:'2-digit'})
const range = (a, b, full = false) => new Intl.DateTimeFormat('tr-TR',{
  timeZone, day:'numeric', month:'long', year:full ? 'numeric' : undefined
}).formatRange(a,b)
const atNoon = date => new Date(date+'T12:00:00+03:00')
export function guideSettings() {
  const { event, config } = session
  return {
    ...config,
    start:atNoon(event.start), end:atNoon(event.end), deadline:atNoon(event.deadline),
    jam:new Date(config.jamStart), jamEnd:new Date(config.jamEnd),
    title:event.name, place:event.place, art:config.cover,
    quota:config.quotaProgrammer + config.quotaDesigner, reply:config.replyHours
  }
}
const link = (path, label, cls='arrow') => `<a class="${cls}" href="#/${path}">${label} ${icon('arrow-right', 18)}</a>`
let staff = [], sponsors = []
export async function load(route) {
  if(route !== 'kamp') return
  const {id, state} = session.event
  const [roster, partners] = await Promise.all([
    state === 'draft' ? {staff:[]} : api('/events/'+encodeURIComponent(id)+'/staff'),
    api('/ops/sponsors')
  ])
  if (id !== session.event.id) return
  staff = roster.staff
  sponsors = partners.sponsors
}

function itinerary({ start, jam, jamEnd }) {
  return [
    [1, day(start), 'Kamp açılıyor', 'İskeleye varan kamp katılımcıları',
      'Önce eğitmenlerle tanış, ardından programdan katılacağın oturumların saatlerini ve salonlarını kontrol et.'],
    [2, 'Atölyeler', 'İlk sahneni kur', 'Çizim tabletinde oyun sahnesi hazırlayan bir öğrenci',
      'Bir kıyı çiz, teknelere hareket ver, dalga seslerini ekle. Atölyede öğrendiklerini küçük bir sahnede dene.'],
    [4, 'Takımlar', 'Ekibinle tanış', 'Uzun bir sofranın etrafında buluşan katılımcılar',
      'Takımın belli olunca arkadaşlarının önerdiği kavramlara ve renklere göz at. Kimin neyi denemek istediğini konuşun, görevleri paylaşın.'],
    [3, when(jam), 'Tema açıklanıyor', 'Gece birlikte çalışan ekip arkadaşları',
      'Tema açıklandığında süre başlar. Önce tek bir oyun mekaniği seçin. İlk sürüm çalışır çalışmaz başka bir takıma oynatın.'],
    [5, when(jamEnd), 'Teslim kapanıyor', 'Amfide izleyicilere sunulan bir oyun',
      'Teslim kapanmadan oyununuzu başka bir bilgisayarda açın ve kontrolleri açıklayın. Jürinin oynayacağı sürümü kesinleştirin.'],
    [6, 'Final', 'Sonuçlar ve ödüller', 'Ödül töreninde kupayı kaldıran takım',
      'Jüri değerlendirmelerini tamamladıktan sonra açıklanan puanlara ve ödüllere sonuçlar sayfasından ulaşabilirsin.']
  ]
}

const keepsakes = {
  calendar: '<path fill="#fffdf3" d="M12 14h41l-1 35-39 4z"/><path fill="#dd6b40" d="m11 12 41-1 1 11-42 2z"/><path d="M21 7v9m22-9v9" stroke-width="4"/><path d="m19 31 16-1m-15 9 6-.5" stroke="#38758a"/><path d="m33 38 5 4 8-11" stroke="#0a7967" stroke-width="4"/>',
  lighthouse: '<path d="M6 48q7-6 14 0t14 0 14 0 11 0m-48 7q6-5 12 0t12 0 12 0 10 0" stroke="#3388a6"/><path d="m22 44 3-23h13l4 24" fill="#ffffeb"/><path d="m24 27 15-2 1 8-17 2Z" fill="#de623d" stroke="none"/><path d="M24 13h15v9H24z" fill="#ffce58"/><path d="M21 13 31 5l11 8ZM21 22h21" fill="#ce5536"/><path d="m7 13 9 3m-9 6 9-2m31-4 9-3m-9 7 9 2" stroke="#d89227"/>',
  people: '<path d="M4 45q0-12 12-12 11 0 12 13m8-1q1-12 12-12t12 13" fill="#82c7bc"/><circle cx="16" cy="24" r="7" fill="#fff6d8"/><circle cx="48" cy="24" r="7" fill="#fff6d8"/><path fill="#ffce58" d="M15 52q0-16 17-17t17 17z"/><circle cx="32" cy="21" r="10" fill="#fff6d8"/><path d="M22 22q4-1 7-6 4 5 13 5-1-11-11-10-9 1-9 11Z" fill="#c85a37"/>',
  post: '<path d="M7 16h44v30l-44 1Z" fill="#fff9df"/><path d="m8 17 21 16 21-16M8 46l15-16m24 13-9-12" fill="none"/><path d="M12 19h8m7 0h8m7 0h4" stroke="#d7623d" stroke-width="3"/><circle cx="44" cy="41" r="14" fill="#ffce58"/><path d="M44 32v10l6 3M41 23h6"/>'
}
function drawing(id) {
  return `<svg class="gd-sketch" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="#193e55" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${keepsakes[id]}</svg>`
}
const underline = '<svg aria-hidden="true" viewBox="0 0 180 18" preserveAspectRatio="none" class="gd-brush"><path fill="currentColor" d="M0 10Q83-3 176 8q6 1-1 5Q83 6 3 17ZM58 7q54-9 96-3Z"/></svg>'
const marks = ['sailboat','palette','users-round','moon-star','gamepad-2','trophy']

function snapshot(stops, i) {
  const [art, date, title, alt, body] = stops[i]
  return `<div class="gd-picture"><img src="assets/kare-${art}.webp" alt="${alt}">
      <span class="gd-postmark">${stamp('Kamp günlüğü', marks[i])}</span>
    </div>
    <figcaption><div><small>${date}</small><h3>${title}</h3></div>
      <p>${body}</p>
    </figcaption>`
}

function contributors(e) {
  const groups = [
    ['egitmen', 'Eğitmen', 'presentation'], ['yardimci', 'Yardımcı eğitmen', 'pencil-ruler'],
    ['juri', 'Jüri', 'award'], ['organizator', 'Organizatör', 'compass']
  ]
  const hasContact = e.contact && !e.contact.toLowerCase().endsWith('.test')
  const contact = hasContact
    ? `<a class="arrow" href="mailto:${esc(e.contact)}">${icon('mail',18)} ${esc(e.contact)}</a>`
    : link('duyurular','Duyuruları oku')
  const roles = groups.map(([role,label,mark])=>{
    const names = staff.filter(x=>x.role===role).map(x=>esc(x.name))
    return names.length ? `<li><div class="gd-portrait">${icon(mark,30)}</div>
      <h3>${label}</h3><span>${names.join(' · ')}</span></li>` : ''
  }).join('')
  const sponsor = ({url, logo, name, category}) => {
    const title = /^https:\/\//i.test(url)
      ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)} ${icon('arrow-up-right',16)}</a>`
      : esc(name)
    return `<li>${logo ? `<img loading="lazy" src="${esc(download(logo))}" alt="">` : ''}
      <h3>${title}</h3><span>${esc(category)}</span></li>`
  }
  return `${roles ? `<section class="wrap section gd-crew">
    <div><p class="eyebrow">Kamp ekibi</p><h2>Kimler <em>var?${underline}</em></h2>${contact}</div>
    <ul>${roles}</ul>
  </section>` : hasContact ? `<section class="wrap section gd-crew"><h2>İletişim</h2>${contact}</section>` : ''}
  ${sponsors.length ? `<section class="wrap section gd-crew gd-partners">
    <div><p class="eyebrow">Destek verenler</p><h2>Sponsorlarımız</h2></div>
    <ul>${sponsors.map(sponsor).join('')}</ul>
  </section>` : ''}`
}

function camp(e) {
  const action = registration()
  const stops = itinerary(e)
  const notes = [
    ['calendar','Kamp tarihleri', range(e.start, e.end, true)],
    ['lighthouse','Buluşma noktası', esc(e.place)],
    ['people','Kontenjan', e.quota + ' öğrenci'],
    ['post','Son başvuru', day(e.deadline, true) + ' · 23.59']
  ]
  const rules = [
    ['notebook-pen','Bireysel başvur', 'BAÜN öğrencisiysen üniversite e-postanı doğrula. Alanını seç ve güncel transkriptini en fazla 10 MB boyutunda bir PDF olarak ekle.'],
    ['mail-check','Davetini yanıtla', `Davet alırsan ${e.reply} saat içinde katılımını onayla. Boş kalan yerler sırayla yedek listedeki öğrencilere açılır.`],
    ['scan-line','Atölyelere katıl', 'Her oturumda eğitmenin paylaştığı kodla yoklamanı tamamla. Eğitim kayıtlarını katılımcı panelinde takip et.'],
    ['flag','Takımınla teslim et', `Oyunu açıklanan temaya göre birlikte geliştirin. Son teslim tarihi ${when(e.jamEnd)} (Türkiye saati).`]
  ]
  return `<div class="gd-camp">
    ${banner({art:e.art, title:'Kamp rehberi', eyebrow: esc(e.title) + ' · ' + e.start.getFullYear(),
      description:esc(e.description),
      actions:link(action.path,action.label,'btn sun') + (action.path === 'program' ? '' : '<a class="gd-sunlink" href="#/program">Programı gör</a>')})}
    <div class="wrap">
      <dl class="gd-facts">${notes.map(([ico, label, val])=>`<div><dt>${drawing(ico)}${label}</dt><dd>${val}</dd></div>`).join('')}</dl>
      <section class="section gd-journey">
        <div class="gd-stops">
          <p class="eyebrow">Kamp günlüğü</p>
          <h2>Adada <em>altı durak${underline}</em></h2>
          <div class="gd-rail" role="group" aria-label="Kamp günlüğünden bir durak seç">
            ${stops.map(([art,date,title], i)=>`<button type="button" data-gd-stop="${i}" aria-pressed="${!i}" aria-label="${i+1}. durak · ${title}, ${date}">
              <img src="assets/kare-${art}.webp" alt="" loading="lazy"><span>0${i+1}</span>
              <strong>${title}</strong><small>${date}</small></button>`).join('')}
          </div>
        </div>
        <div class="gd-album">
          <div class="gd-frame">
            <figure aria-live="polite" aria-atomic="true">${snapshot(stops, 0)}</figure>
          </div>
          <div class="gd-albumbar">${link('galeri','Kamp albümüne bak')}
            <div class="row"><span data-gd-number>01 / 06</span>
              <button type="button" data-gd-shift="-1" aria-label="Önceki durak">${icon('arrow-left', 18)}</button>
              <button type="button" data-gd-shift="1" aria-label="Sonraki durak">${icon('arrow-right', 18)}</button>
            </div>
          </div>
        </div>
      </section>
    </div>
    <section class="gd-rules">
      <div class="wrap section">
      <div class="gd-intro"><p class="eyebrow">Başvurudan teslime</p><h2>Kamp kuralları</h2>
        <p>${esc(e.rules || 'İlk kez katılıyorsan bu dört adımı takip et.')}</p>
        ${link('sss','Sık sorulan sorular','btn sun small')}
      </div>
      <div class="gd-list">${rules.map(([ico, title, body])=>`
        <article>${icon(ico, 26)}<h3>${title}</h3><p>${body}</p></article>`).join('')}
      </div>
    </div></section>
    ${contributors(e)}
  </div>`
}

const topics = [
  ['hepsi', 'Tüm sorular', 'Tümü'], ['basvuru', 'Başvuru ve kabul', 'Başvuru'],
  ['kamp', 'Kamp ve eğitim', 'Kamp'], ['jam', 'Game Jam', 'Jam'],
  ['hesap', 'Hesap ve belgeler', 'Hesap']
]
export function questions(e) {
  const { event } = session
  const open = event.state === 'published' && event.phase === 'application' &&
    Date.now() <= Date.parse(event.deadline+'T23:59:59.999+03:00')
  const apply = open ? ['basvuru','Başvuru formunu aç'] : ['etkinlikler','Diğer etkinliklere bak']
  const general = [
    ['basvuru', 'Kampa kimler başvurabilir?', 'Yalnızca Balıkesir Üniversitesinde aktif öğrenci olanlar başvurabilir. Üniversite e-postanı doğrula ve güncel transkriptini PDF olarak yükle (en fazla 10 MB). Kamp ekibi öğrencilik durumunu belgenden kontrol eder. Sistem OBS’ye bağlanmaz.', ...apply],
    ['basvuru', 'Başvuru ne zaman bitiyor?', `Son başvuru tarihi ${day(e.deadline, true)} saat 23.59 (Türkiye saati). ${open ? 'Son adımda başvurunu onaylayıp gönder. Ekip yalnızca gönderilmiş başvuruları inceler.' : 'Bu etkinlik şu anda başvuru almıyor.'}`, ...apply],
    ['basvuru', 'Programlama mı, oyun tasarımı mı seçmeliyim?', 'Hareket ve oyun mekaniklerini kodlamak istiyorsan programlamayı seç. Bölümleri, kuralları ve oyuncu deneyimini tasarlamak istiyorsan oyun tasarımı sana daha uygun olabilir. Tek alan seçebilirsin.'],
    ['basvuru', 'Portfolyo veya hazır bir takım gerekiyor mu?', 'Başvuru bireysel. Takımını kampta oluşturacaksın. Portfolyo bağlantısı isteğe bağlı. Önceki çalışmalarını ve bu kampta ne denemek istediğini motivasyon bölümünde anlatabilirsin.'],
    ['basvuru', 'Başvurular nasıl değerlendiriliyor?', `Bu kampta ${e.quotaProgrammer} programcı ve ${e.quotaDesigner} tasarımcı için yer var. Organizatörler öğrenciliğini doğrulayıp başvurunu etkinliğin seçim ölçütlerine göre ayrı ayrı puanlar. Her alanın kendi sıralaması vardır.`, 'durum', 'Başvuru durumumu gör'],
    ['basvuru', 'Davetimi ne kadar sürede yanıtlamalıyım?', `Davetini aldıktan sonra ${e.reply} saat içinde başvuru durumunu aç ve katılımını onayla. Gelemeyeceksen aynı ekrandan daveti geri çevirebilirsin.`, 'durum', 'Davetimi görüntüle'],
    ['basvuru', 'Yedek listedeyim. Sıra bana nasıl gelir?', 'Alanında yer açıldıkça sıradaki yedek öğrencilere davet gider. Yeni davetini başvuru ekranından takip edebilirsin.', 'durum', 'Başvuru durumumu gör'],
    ['kamp', 'Kamp ne zaman ve nerede?', `Kamp tarihleri ${range(e.start, e.end, true)}. Buluşma noktası ${e.place}. Oturumların saatlerini ve salonlarını programda bulabilirsin.`, 'program', 'Programı aç'],
    ['kamp', 'Atölyelerin içeriğini nerede görebilirim?', 'Programda merak ettiğin oturumu seç. Katılımcıysan eğitmenlerin paylaştığı materyallere eğitimler sayfasından ulaşabilirsin.', 'program', 'Atölyeleri incele'],
    ['kamp', 'Yoklamaya nasıl katılırım?', 'Katılımcı panelinden Yoklama sayfasını aç. Eğitmenin oturum sırasında gösterdiği güncel kodu kullan. Kaydının işlendiğini aynı ekranda kontrol edebilirsin.'],
    ['kamp', 'Salon veya saat değişikliği olursa nasıl öğrenirim?', 'Güncel programı ve organizatörün yayımladığı duyuruları kontrol et. Oturuma gitmeden önce son duyurulara göz at.', 'duyurular', 'Duyuruları oku'],
    ['jam', 'Game Jam nedir? Tema ne zaman açıklanır?', `Game Jam, takımların ortak bir temadan yola çıkarak kısa sürede oyun geliştirdiği bir etkinlik. Tema yarışmanın başında açıklanır. Başlangıç zamanı ${when(e.jam)} (Türkiye saati).`, 'jam', 'Yarışma sayfasına git'],
    ['jam', 'Oyunu nasıl teslim ederiz?', `Takım alanından teslim sayfasına geçin. Oyunun adını, açıklamasını, kontrollerini ve oynanabilir sürümünü ekleyin. Jüriye sunacağınız sürümü kesinleştirin. Son teslim zamanı ${when(e.jamEnd)} (Türkiye saati).`],
    ['jam', 'Jüri oyunları nasıl değerlendiriyor?', 'Jüri üyeleri etkinlik için belirlenen ölçütlere göre birbirinden bağımsız puan verir. Sonuçlar açıklandığında sıralamayı ve ödülleri inceleyebilirsin.', 'sonuclar', 'Sonuçlara git'],
    ['jam', 'Kampa katılmadan oyunları oynayabilir miyim?', 'Evet. Organizatörlerin yayımladığı oyunları inceleyebilir, tarayıcı desteği olanları doğrudan oynayabilirsin.', 'oyunlar', 'Oyunları keşfet'],
    ['hesap', 'Parolamı unuttum. Nasıl yenilerim?', 'Hesabında kullandığın e-posta adresiyle parola sıfırlama isteği gönder. E-postana gelen tek kullanımlık bağlantıyı süresi dolmadan aç ve yeni parolanı belirle.', 'giris/unuttum', 'Parolamı yenile'],
    ['hesap', 'Katılım belgemi nereden alabilirim?', 'Etkinlik için belirlenen katılım ve devam koşullarını karşıladıysan belgen yayımlandığında Belgelerim bölümünden PDF olarak indirebilirsin.', 'belgeler', 'Belgelerime git'],
    ['hesap', 'Bir belgeyi nasıl doğrularım?', 'Belgenin üzerinde bulunan doğrulama kodunu sorgula. Sonuçta ad, etkinlik ve belge türünün elindeki belgeyle eşleştiğini kontrol et.', 'belge', 'Belge doğrula']
  ]
  const custom = e.faq.map(({question,answer}) => ['kamp', question, answer])
  const replaced = new Set(custom.map(([,title])=>fold(title)))
  return [...custom, ...general.filter(([,title])=>!replaced.has(fold(title)))]
}

function faq(e, category) {
  const items = questions(e)
  const active = topics.some(([id])=>id === category) ? category : 'hepsi'
  const search = `<label class="gd-search">${icon('search', 22)}
    <input type="search" aria-label="Sorularda ve yanıtlarda ara" placeholder="Başvuru, yoklama, teslim…" autocomplete="off">
  </label>`
  return `<div class="gd-faq">
    ${banner({eyebrow:esc(e.title), title:'Sık sorulan sorular', actions:search})}
    <div class="wrap section gd-faqbody">
      <aside>
        <h2 class="eyebrow">Konular</h2>
        <div class="gd-filters" role="group" aria-label="Soruları konuya göre filtrele">${topics.map(([id,label,short])=>`
          <button type="button" data-gd-topic="${id}" aria-label="${label}" aria-pressed="${id===active}">
            <span>${label}</span><b>${short}</b><small>${items.filter(([t])=>id==='hepsi'||t===id).length}</small>
          </button>`).join('')}
        </div>
        <div class="gd-note"><img src="assets/posta.webp" alt="" loading="lazy"><div><h3>Ada postası</h3><p>Programdaki son değişiklikleri buradan takip edebilirsin.</p>${link('duyurular','Duyuruları aç')}</div></div>
      </aside>
      <section class="gd-answers">
        <div class="between gd-questiontop"><h2 aria-live="polite"></h2>
          <button type="button" class="arrow" data-gd-toggle>Tümünü aç</button>
        </div>
        <div class="gd-questions">${items.map(([id,q,a,path,label])=>`
          <details data-category="${id}">
            <summary>${esc(q)}${icon('plus',23)}</summary>
            <div><p>${esc(a)}</p>${path ? link(path,label) : ''}</div>
          </details>`).join('')}
        </div>
        <div class="gd-empty" hidden>${icon('search-x',36)}<h3>Bu aramayla eşleşen soru yok.</h3>
          <p>Daha kısa bir ifade dene ya da tüm konularda ara.</p>
          <button type="button" class="btn line" data-gd-reset>Aramayı temizle</button>
        </div>
      </section>
    </div>
  </div>`
}

export function render(route, parts = []) {
  const event = guideSettings()
  return route === 'sss' ? faq(event, parts[1]) : camp(event)
}

const fold = s => s.toLocaleLowerCase('tr-TR').replaceAll('ı','i').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
function mountFAQ(root) {
  const box = root.querySelector('.gd-faq')
  const search = box.querySelector('input[type=search]')
  const filters = [...box.querySelectorAll('[data-gd-topic]')]
  const toggle = box.querySelector('[data-gd-toggle]')
  const questions = [...box.querySelectorAll('details')]
  const texts = questions.map(d=>fold(d.textContent))
  search.value = viewState().query||''
  let selected = filters.find(b=>b.dataset.gdTopic===viewState().topic)||filters.find(b=>b.getAttribute('aria-pressed') === 'true')
  const updateToggle = () => {
    toggle.textContent = questions.every(d=>d.hidden||d.open) ? 'Tümünü kapat' : 'Tümünü aç'
  }
  function filter() {
    const category = selected.dataset.gdTopic
    keepView({topic:category,query:search.value})
    const words = fold(search.value).trim().split(/\s+/)
    const title = topics.find(([id])=>id===category)[1]
    const matches = texts.map(text=>words.every(word=>text.includes(word)))
    for (const btn of filters) {
      const id = btn.dataset.gdTopic
      btn.setAttribute('aria-pressed', String(btn===selected))
      btn.querySelector('small').textContent = questions.filter((d,i)=>matches[i] && (id==='hepsi' || id===d.dataset.category)).length
    }
    let n = 0
    questions.forEach((d,i)=>{
      d.hidden = !matches[i] || (category!=='hepsi' && d.dataset.category !== category)
      if (!d.hidden) n++
      d.open = !d.hidden && (n===1 || !!search.value.trim())
    })
    toggle.hidden = !n
    box.querySelector('.gd-empty').hidden = n>0
    box.querySelector('.gd-questiontop h2').textContent = title + ' (' + n + ')'
    updateToggle()
  }
  search.oninput = filter
  filters.forEach(btn=>btn.onclick=()=>{ selected = btn; filter() })
  toggle.onclick = () => {
    const expand = questions.some(d=>!d.hidden && !d.open)
    questions.forEach(d=>{ d.open = !d.hidden && expand })
    updateToggle()
  }
  box.querySelector('[data-gd-reset]').onclick = () => {
    search.value = ''
    selected = filters[0]
    filter()
    search.focus()
  }
  const opened = viewState().opened
  filter()
  if(opened)questions.forEach((q,i)=>q.open=opened.includes(i))
  questions.forEach(q=>q.ontoggle=()=>{
    if(!box.isConnected)return
    updateToggle()
    keepView({opened:questions.flatMap((item,i)=>item.open?[i]:[])})
  })
}

export function mount(root, route) {
  if (route === 'sss') return mountFAQ(root)
  const book = root.querySelector('.gd-journey')
  const stops = itinerary(guideSettings())
  const buttons = [...book.querySelectorAll('[data-gd-stop]')]
  let current = 0
  function select(index) {
    current = (index + stops.length) % stops.length
    keepView({stop:current})
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed', String(i===current)))
    book.querySelector('figure').innerHTML = snapshot(stops,current)
    book.querySelector('[data-gd-number]').textContent = '0' + (current+1) + ' / 06'
  }
  if (viewState().stop) select(viewState().stop)
  book.onclick = e => {
    const btn = e.target.closest('button')
    if (!btn) return
    select(btn.hasAttribute('data-gd-stop') ? +btn.dataset.gdStop : current + +btn.dataset.gdShift)
  }
  book.onkeydown = e => {
    if (!['ArrowLeft','ArrowRight'].includes(e.key) || !e.target.closest('button')) return
    e.preventDefault()
    select(current + (e.key === 'ArrowRight' ? 1 : -1))
    if (e.target.hasAttribute('data-gd-stop')) buttons[current].focus({preventScroll:true})
  }
  const frame = book.querySelector('.gd-frame')
  let start
  frame.ontouchstart = e => {start = e.touches.length === 1 ? e.touches[0] : null}
  frame.ontouchcancel = () => {start = null}
  frame.ontouchend = e => {
    if (!start) return
    const finger = e.changedTouches[0]
    const dx = finger.clientX - start.clientX
    const dy = finger.clientY - start.clientY
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 2) select(current + (dx < 0 ? 1 : -1))
    start = null
  }
}
