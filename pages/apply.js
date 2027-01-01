import { banner, icon, role, esc, read, save, dialog, setRole, go, refresh, campInfo } from '../core.js'
import { guideSettings } from './guide.js'

const sample = {
  id: 'ADA-27-014', name: 'Deniz Kaya', email: 'deniz@example.com',
  university: 'Balıkesir Üniversitesi', department: 'Bilgisayar Mühendisliği',
  year: '3. sınıf', transcript: 'Deniz-Kaya-Ornek-Transkript.pdf', track: 'Programlama',
  motivation: 'Küçük bulmaca oyunları geliştiriyorum. Bu kampta bir tasarımcıyla birlikte çalışıp ilk kez bir oyunu 48 saatte tamamlamak istiyorum.',
  portfolio: ''
}
const tracks = [
  ['Programlama', 'kod', 'Mekanikleri kodla, oyunu çalıştır.'],
  ['Oyun tasarımı', 'cizim', 'Kuralları, bölümleri ve deneyimi tasarla.']
]
const stages = ['Bilgilerin', 'Alan seçimi', 'Onay']
const states = {
  sent: ['İncelemede', 'Başvurun alındı', 'Ekip önce transkriptini kontrol edecek. Ardından başvurun, seçtiğin alandaki diğer adaylarla birlikte değerlendirilecek.', 'mail-check'],
  invited: ['Asil liste', 'Kampa davetlisin', 'Yerini ayırmak için davetini 72 saat içinde yanıtla. Süre dolduğunda boş kalan yerlere yedek listedeki adaylar davet edilecek.', 'ticket-check'],
  accepted: ['Katılım kesinleşti', 'Katılımın onaylandı', 'Davetini kabul ettin. Panelinden atölyelerine, yoklamaya ve takımına ulaşabilirsin.', 'badge-check'],
  waitlist: ['Yedek liste', 'Yedek listedesin', 'Alanında yer açılırsa sırayla yeni davetler gönderilecek. Davetini aldığın andan itibaren yanıt vermek için 72 saatin olacak.', 'hourglass'],
  declined: ['Katılmayacağım', 'Yanıtın kaydedildi', 'Bu yılki daveti geri çevirdin. Yerin bir yedek adaya açıldı. Kamp boyunca duyuruları buradan takip edebilirsin.', 'mail-minus'],
  rejected: ['Olumsuz sonuç', 'Bu kez yer ayıramadık', 'Bu yıl seçtiğin alandaki kontenjana giremedin. İlgin ve emeğin için teşekkür ederiz. Bir sonraki kampta yeniden başvurabilirsin.', 'mail-open']
}
const value = x => esc(String(x ?? ''))
const button = (action, label, style = 'arrow') =>
  `<button type="button" class="${style}" data-ap="${action}">${label}</button>`

const actionLink = (path, label) => `<a href="#/${path}" class="btn sun">${label} ${icon('arrow-right', 19)}</a>`
const closed = () => {
  const end = read('eventSettings', {}).deadline || '2027-04-25'
  return Date.now() > Date.parse(end.slice(0,10) + 'T23:59:59.999+03:00')
}

function applicationInfo(app) {
  const camp = campInfo()
  const { jam, end } = guideSettings()
  const dates = new Intl.DateTimeFormat('tr-TR', {day:'numeric', month:'long'})
  const row = (label, text) => `<div><dt>${label}</dt><dd>${text}</dd></div>`
  return `<aside class="ap-info">
    <h3>${app ? 'Başvuru bilgilerin' : 'Kamp bilgileri'}</h3>
    <dl>
      ${app ? row('Ad soyad', value(app.name)) + row('Başvuru numarası', value(app.id || sample.id)) + row('Alan', value(app.track))
        : row('Son başvuru', camp.deadline + ' · 23.59')}
      ${row('Kamp tarihleri', camp.range)}
      ${!app ? row('Game Jam', dates.formatRange(jam, end)) : ''}
      ${row('Yer', camp.place)}
    </dl>
    <a class="arrow" href="#/sss/basvuru">Başvuru ve kabul hakkında ${icon('arrow-right',17)}</a>
  </aside>`
}

function field(label, key, data, attrs = '') {
  return `<label class="field">${label}<input name="${key}" value="${value(data[key])}" ${attrs}></label>`
}

function student(data) {
  return `<div class="ap-heading"><h2>Seni tanıyalım</h2>
      ${button('sample', icon('wand-sparkles', 17) + ' Örnekle doldur')}</div>
    <div class="ap-fields">
      ${field('Ad soyad', 'name', data, 'placeholder="Adın ve soyadın" autocomplete="name" maxlength="90" required')}
      ${field('E-posta', 'email', data, 'type="email" placeholder="sen@ornek.com" autocomplete="email" maxlength="150" required')}
      <div class="ap-wide">${field('Üniversite', 'university', data, 'placeholder="Üniversitenin adı" autocomplete="organization" maxlength="130" required')}</div>
      ${field('Bölüm', 'department', data, 'placeholder="Bölümün" maxlength="130" required')}
      <label class="field">Sınıf
        <select name="year" required><option value="">Sınıfını seç</option>
          ${['Hazırlık', '1. sınıf', '2. sınıf', '3. sınıf', '4. sınıf', '5. sınıf', '6. sınıf', 'Lisansüstü'].map(y =>
            `<option${data.year === y ? ' selected' : ''}>${y}</option>`).join('')}
        </select>
      </label>
      <div class="ap-wide ap-file">
        <label for="ap-document">Güncel transkript</label>
        <label class="ap-upload"><input id="ap-document" type="file" accept=".pdf,application/pdf">
          ${icon('file-up', 23)} <span data-doc>${value(data.transcript || 'PDF seç')} </span>
          <small>En fazla 5 MB</small>
        </label>
        <p data-doc-error role="alert" hidden></p>
      </div>
    </div>
    <p class="fine muted ap-local">${icon('info', 16)} Örnek bilgiler kullan. Taslağın bu tarayıcıda otomatik kaydedilir. PDF’in yalnızca adı saklanır.</p>`
}

function track(data) {
  return `<fieldset class="ap-track">
      <legend>Hangi alandasın?</legend>
      <p class="muted">Her alan ayrı değerlendirilir. Takıma katmak istediğin beceriyi seç.</p>
      <div class="ap-fields">${tracks.map(([name, drawing, hint]) => `
        <label><input type="radio" name="track" value="${name}" required ${data.track === name ? 'checked' : ''}>
          <img class="ap-prop" width="480" height="480" src="assets/${drawing}.webp" alt="">
          <span class="ap-choice-text"><strong>${name}</strong><span>${hint}</span></span>
          <span class="ap-check">${icon('check',16)}</span>
        </label>`).join('')}
      </div>
    </fieldset>
    <label class="field ap-motivation">Kampa neden katılmak istiyorsun?
      <textarea name="motivation" rows="5" maxlength="750" required placeholder="Daha önce neler yaptın? Bu hafta ne denemek istersin?">${value(data.motivation)}</textarea>
      <small class="muted ap-counter">${(data.motivation || '').length} / 750</small>
    </label>
    ${field('Portfolyo bağlantısı (isteğe bağlı)', 'portfolio', data, 'placeholder="https://" type="url" maxlength="500"')}`
}

function summary(data, edit = false) {
  const row = (label, text) => `<div><dt>${label}</dt><dd>${value(text || '—')}</dd></div>`
  return `<div class="ap-summary"><div class="between"><strong>Öğrenci bilgileri</strong>
    ${edit ? button('0', icon('pencil', 15) + ' Düzenle') : ''}</div>
    <dl>${row('Ad soyad', data.name)}${row('E-posta', data.email)}
      ${row('Üniversite', data.university)}${row('Bölüm', [data.department, data.year].filter(Boolean).join(' · '))}
      ${row('Transkript', data.transcript)}
    </dl>
    <div class="between"><strong>Alan seçimi</strong>${edit ? button('1', icon('pencil', 15) + ' Düzenle') : ''}</div>
    <dl>${row('Alan', data.track)}${row('Motivasyon', data.motivation)}
      ${data.portfolio ? row('Portfolyo', data.portfolio) : ''}
    </dl>
  </div>`
}

function review(data) {
  return `<h2>Son bir kontrol</h2>
    ${summary(data, true)}
    <label class="ap-confirm"><input type="checkbox" required> Verdiğim bilgilerin doğru olduğunu ve ${campInfo().range} tarihlerinde kampa katılabileceğimi onaylıyorum.</label>`
}

function formBody(step, data) {
  return `<ol class="ap-steps" aria-label="Başvuru adımları">
    ${stages.map((s, i) => `<li class="${i < step ? 'done' : ''}" ${i === step ? 'aria-current="step"' : ''}>
      <button type="button" data-ap="${i}" ${i >= step ? 'disabled' : ''}><span>${i < step ? icon('check', 17) : i + 1}</span>${s}</button>
    </li>`).join('')}
  </ol>
  <div class="ap-formbody">${[student, track, review][step](data)}</div>
  <div class="ap-actions">
    ${step ? button(step - 1, icon('chevron-left', 18) + ' Geri') : ''}
    ${button('save', 'Kaydet ve çık')}
    <button class="btn sun" type="submit">${step === 2 ? 'Başvuruyu gönder' + icon('send', 18) : (step ? 'Bilgileri kontrol et' : 'Alan seçimine geç') + icon('arrow-right', 19)}</button>
  </div>`
}

function application() {
  const draft = read('applicationDraft', null)
  return `${banner({eyebrow:'BAÜN · '+campInfo().range, title:draft ? 'Başvuruya devam et' : 'Kampa başvur',
    description:'Güncel transkriptini PDF olarak hazırla. Son adımda bilgilerini kontrol edip başvurunu gönder.'})}
    <div class="wrap section ap-page ap-layout">
      <div>
        <form class="paper ap-form" tabindex="-1">${formBody(draft?.step || 0, draft?.data || {})}</form>
        <div class="ap-below" ${draft ? '' : 'hidden'}><span>${icon('check-check', 16)} Taslak bu cihazda kayıtlı.</span>${button('clear', 'Baştan başla')}</div>
      </div>
      ${applicationInfo()}
    </div>`
}

function notice(title, description, path, label) {
  return `${banner({eyebrow:'Jam Adası · 2027', title:'Başvuru durumum'})}
    <section class="wrap section ap-page ap-layout">
      <div class="paper ap-result">
        <h2>${title}</h2><p class="lead">${description}</p>
        <div class="row">${actionLink(path, label)}</div>
      </div>
      ${applicationInfo()}
    </section>`
}

function status(saved) {
  const participant = role() === 'katilimci'
  const app = saved || {...sample, status:participant ? 'accepted' : 'invited'}
  const [label, title, copy, glyph] = states[app.status] || states.sent
  const invited = app.status === 'invited'
  const accepted = app.status === 'accepted'
  const waiting = app.status === 'waitlist'
  return `${banner({eyebrow:'Jam Adası · 2027', title:'Başvuru durumum',
    description:saved ? '' : 'Örnek hesap üzerinden bir başvuruyu inceliyorsun.'})}
    <div class="wrap section ap-page">
      <div class="ap-layout">
        <div class="paper ap-result">
          <div class="between">
            <span class="badge ${accepted || invited ? '' : 'gold'}">${icon(glyph, 17)} ${label}</span>
            ${button('details', 'Başvuruyu görüntüle ' + icon('file-text', 17))}
          </div>
          <div class="ap-letter">
            <p class="eyebrow">Merhaba, ${value(app.name.split(' ')[0])}</p>
            <h2>${title}</h2><p class="lead">${copy.replace('72 saat', (Number(app.replyHours || read('replyHours', 72)) || 72) + ' saat')}</p>
          </div>
          ${invited ? `<div class="ap-time">${icon('alarm-clock', 21)} <span>Son yanıt <strong>${value(app.deadline || '30 Nisan 2027, 23.59')}</strong></span></div>` : ''}
          ${waiting ? `<div class="ap-time">${icon('list-ordered', 21)} <span>${value(app.track)} yedek sırası <strong>${value(app.waitlistNumber || 3)}.</strong></span></div>` : ''}
          <div class="row ap-reply">
            ${invited ? button('accept', icon('check', 20) + ' Daveti kabul et', 'btn sun') + button('decline', 'Katılamayacağım', 'btn line') :
              accepted ? actionLink('panel','Katılımcı paneline git') :
              app.status === 'rejected' ? actionLink('oyunlar','Oyunları keşfet') :
              app.status === 'declined' ? actionLink('duyurular','Duyuruları gör') : actionLink('program','Programı incele')}
          </div>
        </div>
        ${applicationInfo(app)}
      </div>
      <details class="ap-demo">
        <summary>Önizleme seçenekleri</summary>
        <p>Bu seçim yalnızca bu tarayıcıdaki örnek başvuruyu değiştirir.</p>
        <label>Başvuru durumu <select data-status>
          ${Object.entries(states).map(([id, s]) => `<option value="${id}" ${app.status === id ? 'selected' : ''}>${s[0]}</option>`).join('')}
        </select></label>
      </details>
    </div>`
}

export function render(route) {
  const saved = read('application', null)
  const draft = read('applicationDraft', null)
  const student = ['aday','katilimci'].includes(role())
  if (saved && !student) return notice('Başvurunu görüntülemek için giriş yap',
    'Başvuru sırasında kullandığın e-posta adresiyle giriş yaparak sonucunu görebilir ve varsa davetini yanıtlayabilirsin.', 'giris', 'Giriş yap')
  if (saved || (student && !draft)) return status(saved)
  if (closed()) return notice('Başvuru süresi doldu',
    `Bu kamp için başvurular ${campInfo().deadline} saat 23.59’da sona erdi. Yeni kamp tarihlerini etkinliklerden takip edebilirsin.`, 'etkinlikler', 'Etkinlikleri gör')
  if (route === 'basvuru') return application()
  return draft ? notice('Başvurun henüz gönderilmedi',
    `Taslağın bu cihazda kayıtlı. ${draft.step === 2 ? 'Bilgilerini kontrol edip başvurunu gönder.' : 'Kaldığın adımdan devam edip son adımda başvurunu gönder.'}`, 'basvuru', 'Başvuruya devam et')
    : notice('Henüz başvuru yapmadın',
      'Öğrenci bilgilerini gir, transkriptini ekle ve alanını seç. Gönderdiğin başvurunun sonucunu bu sayfadan takip edebilirsin.', 'basvuru', 'Kampa başvur')
}

function confirmAction(title, text, label, callback) {
  const box = dialog(title, `<div class="stack"><p>${text}</p><div class="row">
    ${button('yes', label, 'btn sun')}${button('no', 'Vazgeç', 'btn line')}
  </div></div>`)
  box.querySelector('[data-ap="no"]').onclick = () => box.close()
  box.querySelector('[data-ap="yes"]').onclick = () => { box.close(); callback() }
}

function mountStatus(page) {
  const current = () => read('application', null) || {...sample, status: role() === 'katilimci' ? 'accepted' : 'invited'}
  const change = status => {
    const app = current()
    if (!read('application', null) && read('applicationDraft', null)) return refresh()
    save('application', {...app, status})
    setRole(status === 'accepted' ? 'katilimci' : 'aday')
    refresh()
  }
  page.querySelector('[data-status]').onchange = e => change(e.target.value)
  const panel = page.querySelector('.ap-reply a[href="#/panel"]')
  if (panel) panel.onclick = () => setRole('katilimci')
  page.onclick = e => {
    const action = e.target.closest('[data-ap]')?.dataset.ap
    if (action === 'details') dialog('Başvuru bilgilerin', summary(current()))
    if (action === 'accept' || action === 'decline') {
      const yes = action === 'accept'
      confirmAction(yes ? 'Katılımını kesinleştir' : 'Daveti geri çevir',
        yes ? `${campInfo().range} tarihlerinde kamp ve Game Jam için yerin ayrılacak.` : 'Yerin yedek listedeki bir adaya açılacak. Bu yılki davetten vazgeçmek istiyor musun?',
        yes ? 'Katılımımı onayla' : 'Daveti geri çevir',
        () => change(yes ? 'accepted' : 'declined'))
    }
  }
}

export function mount(root) {
  const page = root.querySelector('.ap-page')
  if (page.querySelector('[data-status]')) return mountStatus(page)
  const form = page.querySelector('form')
  if (!form) return
  const draft = read('applicationDraft', null)
  let data = draft?.data || {}
  let step = draft?.step || 0
  const hint = page.querySelector('.ap-below')
  const collect = () => {
    for (const [k,v] of new FormData(form)) if (typeof v === 'string') data[k] = v.trim()
  }
  const store = () => { save('applicationDraft', {step, data}); hint.hidden = false }
  const draw = (next, persist = true) => {
    step = next
    form.innerHTML = formBody(step, data)
    if (persist) store()
    form.focus({preventScroll: true})
    if (form.getBoundingClientRect().top < 0) form.scrollIntoView({block:'start'})
  }
  page.onclick = e => {
    const action = e.target.closest('[data-ap]')?.dataset.ap
    if (action === undefined) return
    collect()
    if (action === 'sample') {
      const entered = Object.entries(data).filter(([,v]) => v)
      data = {...sample, ...Object.fromEntries(entered)}
      draw(step)
    } else if (action === 'clear') {
      confirmAction('Taslağı sil', 'Kaydettiğin başvuru taslağı silinecek.', 'Sil ve baştan başla', () => {
        save('applicationDraft', null)
        data = {}
        hint.hidden = true
        draw(0, false)
      })
    } else if (action === 'save') {
      store()
      go('durum')
    } else if (+action < step) draw(+action)
  }
  form.oninput = ({target}) => {
    target.setCustomValidity('')
    if (target.name) { data[target.name] = target.value.trim(); store() }
    if (target.name === 'motivation') page.querySelector('.ap-counter').textContent = target.value.length + ' / 750'
  }
  const docError = msg => {
    const error = form.querySelector('[data-doc-error]')
    error.textContent = msg
    error.hidden = !msg
    if (msg) form.querySelector('[type=file]').focus()
  }
  form.onchange = ({target}) => {
    if (target.type !== 'file' || !target.files[0]) return
    const f = target.files[0]
    const good = /\.pdf$/i.test(f.name) && f.size > 0 && f.size <= 5 * 1024 * 1024
    data.transcript = good ? f.name : ''
    store()
    form.querySelector('[data-doc]').textContent = data.transcript || 'PDF seç'
    docError(good ? '' : 'Geçerli, en fazla 5 MB boyutunda bir PDF seç.')
    target.value = ''
  }
  form.onsubmit = e => {
    e.preventDefault()
    collect()
    for (const el of form.querySelectorAll('input[required]:not([type=radio]), textarea[required]')) {
      if (!el.value.trim()) el.setCustomValidity('Bu alanı doldur.')
    }
    const portfolio = form.elements.portfolio
    if (portfolio?.value && !/^https?:\/\//i.test(portfolio.value)) portfolio.setCustomValidity('http veya https ile başlayan bir bağlantı gir.')
    if (!form.reportValidity()) return
    if (!step && !data.transcript) return docError('Devam etmek için güncel transkriptini seç.')
    if (step < 2) return draw(step + 1)
    if (closed() || read('application', null)) return refresh()
    save('application', {...data, id: sample.id, status:'sent'})
    save('applicationDraft', null)
    setRole('aday')
    go('durum')
  }
}
