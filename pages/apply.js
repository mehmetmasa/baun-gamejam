import { banner, icon, esc, dialog, go, refresh, campInfo } from '../core.js'
import { api, session, upload, download } from '../client.js'

const tracks = [
  ['programmer', 'Programlama', 'kod', 'Mekanikleri kodla, oyunu çalıştır.'],
  ['designer', 'Oyun tasarımı', 'cizim', 'Kuralları, bölümleri ve deneyimi tasarla.']
]
const stages = ['Bilgilerin', 'Alan seçimi', 'Onay']
const states = {
  sent: ['İncelemede', 'Başvurun alındı', 'Ekip transkriptini ve başvuru bilgilerini değerlendirecek. Sonucunu burada görebilirsin.', 'mail-check'],
  invited: ['Asil liste', 'Kampa davetlisin', 'Daveti kabul ettiğinde katılımcı hesabın etkinleşecek. Yanıt süren dolarsa yerin yedek listedeki bir adaya açılacak.', 'ticket-check'],
  accepted: ['Kesin kayıt', 'Katılımın onaylandı', 'Panelinden atölyelerine, yoklamaya ve takımına ulaşabilirsin.', 'badge-check'],
  waitlist: ['Yedek liste', 'Yedek listedesin', 'Alanında yer açıldığında sıradaki adaya davet gönderilecek. E-postanı ve bildirimlerini kontrol et.', 'hourglass'],
  declined: ['Katılmayacağım', 'Yanıtın kaydedildi', 'Bu kampın davetini geri çevirdin. Diğer etkinlikleri takvimden takip edebilirsin.', 'mail-minus'],
  rejected: ['Olumsuz sonuç', 'Bu kez yer ayıramadık', 'Seçtiğin alandaki kontenjana giremedin. Bir sonraki kampta yeniden başvurabilirsin.', 'mail-open'],
  expired: ['Süre doldu', 'Davet süren sona erdi', 'Son yanıt tarihine kadar katılımını onaylamadığın için yerin yedek listeye açıldı.', 'alarm-clock']
}
const trackName = key => tracks.find(([value]) => value === key)?.[1] || '—'
const yearName = year => Number(year) === 0 ? 'Hazırlık' : year + '. sınıf'
const dateTime = time => new Date(time).toLocaleString('tr-TR', {
  dateStyle:'long', timeStyle:'short', timeZone:'Europe/Istanbul'
})
const button = (action, label, style = 'arrow') =>
  `<button type="button" class="${style}" data-ap="${action}">${label}</button>`
const actionLink = (path, label) => `<a href="#/${path}" class="btn sun">${label} ${icon('arrow-right', 19)}</a>`
const heading = (title, description) => banner({eyebrow:esc(session.event.name) + ' · ' + campInfo().range, title, description})
const fileLink = id => `<a class="arrow" href="${esc(download(id))}" download>${icon('download',16)} Transkripti indir</a>`
const mandatory = key => mine.rules.requiredFields.includes(key)
const required = key => mandatory(key) ? ' required' : ''
const mark = key => mandatory(key) ? ' (zorunlu)' : ''

let mine, requestId = 0, invitation
export async function load(route, parts) {
  const request = ++requestId
  const activation = route === 'durum' && parts[1] === 'davet'
  if (!activation) invitation = undefined
  if (activation && parts.length > 2) {
    // Keep the secret only in this tab's memory through the login step.
    history.replaceState(history.state,'','#/durum/davet')
    invitation = parts.length === 3 && /^[\w-]{43}$/.test(parts[2]) ? parts[2] : undefined
  }
  if (activation) {
    if (!invitation) {mine={invalid:true};return}
    if (!session.user) {mine={login:true};return}
    try { await api('/admission/invitation',{token:invitation}) }
    catch (error) {
      if (request !== requestId) return
      if (![403,409,410].includes(error.status)) throw error
      invitation=undefined
      mine={invalid:true}
      return
    }
  }
  const result = await api('/admission/mine')
  if (request !== requestId) return
  mine = result
  // A saved draft can predate an organizer's changes to the form.
  if (mine.draft) {
    const data = initialData()
    if (!departments(data.faculty).includes(data.department) || !data.transcript || data.name.trim().length<3 ||
      !/^\d{6,15}$/.test(data.student_no) || !/^\+?\d{10,15}$/.test(data.phone) || !/^[0-6]$/.test(data.year) ||
      !/^[0-4](\.\d{1,2})?$/.test(data.gpa) || Number(data.gpa)>4) mine.draft.step = 0
    else if (mine.draft.step === 2 && (!tracks.some(([key])=>key===data.track) ||
      mine.rules.requiredFields.some(key => !data[key].trim()) ||
      mine.rules.fields.some((f,i) => f.required && !data.extras[i].trim()))) mine.draft.step = 1
  }
}

function applicationInfo(app) {
  const camp = campInfo()
  const row = (label, text) => `<div><dt>${label}</dt><dd>${esc(text)}</dd></div>`
  return `<aside class="ap-info">
    <h3>${app ? 'Başvuru bilgilerin' : 'Kamp bilgileri'}</h3>
    <dl>
      ${app ? row('Başvuru numarası', '#' + app.id) + row('Alan', trackName(app.track)) + row('Gönderim', dateTime(app.submitted_at)) : ''}
      ${row('Son başvuru', camp.deadline + ' · 23.59')}
      ${row('Kamp tarihleri', camp.range)}
      ${row('Yer', session.event.place)}
    </dl>
    <a class="arrow" href="#/sss/basvuru">Başvuru ve kabul hakkında ${icon('arrow-right',17)}</a>
  </aside>`
}

function field(label, key, value, attrs = '') {
  return `<label class="field">${esc(label)}<input name="${key}" value="${esc(value)}" ${attrs}></label>`
}

const options = (values, selected, title, label = x => x) =>
  `<option value="">${title}</option>` + values.map(value =>
    `<option value="${esc(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${esc(label(value))}</option>`).join('')
const departments = faculty => mine.rules.faculties.find(f => f.name === faculty)?.departments || []

function student(data) {
  const choices = departments(data.faculty)
  return `<div class="ap-heading"><h2>Seni tanıyalım</h2>
      <span class="fine muted">Bu adımdaki tüm alanlar zorunlu.</span></div>
    <div class="ap-fields">
      ${field('Ad soyad', 'name', data.name, 'autocomplete="name" minlength="3" maxlength="100" required')}
      ${field('Öğrenci numarası', 'student_no', data.student_no, 'inputmode="numeric" pattern="[0-9]{6,15}" title="6 ila 15 rakam" maxlength="15" required')}
      <label class="field">Doğrulanmış e-posta<input type="email" value="${esc(session.user.email)}" readonly></label>
      ${field('Telefon', 'phone', data.phone, 'type="tel" autocomplete="tel" placeholder="05XXXXXXXXX" maxlength="16" required')}
      <label class="field">Fakülte veya yüksekokul
        <select name="faculty" required>${options(mine.rules.faculties.map(f => f.name), data.faculty, 'Fakülteni seç')}</select>
      </label>
      <label class="field">Bölüm
        <select name="department" required ${choices.length ? '' : 'disabled'}>${options(choices, data.department, choices.length ? 'Bölümünü seç' : 'Önce fakülteni seç')}</select>
      </label>
      <label class="field">Sınıf
        <select name="year" required>${options([0,1,2,3,4,5,6], data.year, 'Sınıfını seç', yearName)}</select>
      </label>
      ${field('Genel not ortalaması (4 üzerinden)', 'gpa', data.gpa, 'inputmode="decimal" placeholder="3,25" maxlength="4" required')}
      <div class="ap-wide ap-file">
        <label for="ap-document">Güncel transkript</label>
        <label class="ap-upload"><input id="ap-document" type="file" accept=".pdf,application/pdf" aria-required="${!data.transcript}" aria-describedby="ap-doc-info">
          ${icon('file-up', 23)} <span data-doc>${data.transcript ? 'PDF’i değiştir' : 'PDF seç'}</span>
          <small id="ap-doc-info">En fazla 10 MB</small>
        </label>
        <progress hidden value="0" max="100" aria-label="Transkript yükleme durumu"></progress>
        <div data-document>${data.transcript ? fileLink(data.transcript) : ''}</div>
        <p data-doc-error role="alert" hidden></p>
      </div>
    </div>
    <p class="fine muted ap-local">${icon('lock-keyhole', 16)} ${session.demo
      ? 'Demo ortamında yalnızca kurgusal bilgiler ve örnek belge kullan. Gerçek transkriptini yükleme.'
      : 'Organizatörler öğrenciliğini transkriptinden kontrol edecek. Belgen herkese açık sayfalarda görünmez.'}</p>`
}

function track(data) {
  return `<fieldset class="ap-track">
      <legend>Hangi alandasın?</legend>
      <p class="muted">Programlama ve tasarım başvuruları ayrı değerlendirilir. Bir alan seç.</p>
      <div class="ap-fields">${tracks.map(([key, name, drawing, hint]) => `
        <label><input type="radio" name="track" value="${key}" required ${data.track === key ? 'checked' : ''}>
          <img class="ap-prop" width="480" height="480" src="assets/${drawing}.webp" alt="">
          <span class="ap-choice-text"><strong>${name}</strong><span>${hint}</span></span>
          <span class="ap-check">${icon('check',16)}</span>
        </label>`).join('')}
      </div>
    </fieldset>
    ${mine.rules.fields.map(({label, required}, index) =>
      field(label + (required ? ' (zorunlu)' : ' (isteğe bağlı)'), 'extra-' + index, data.extras[index], 'maxlength="1000"' + (required ? ' required' : ''))).join('')}
    <div><h3>Deneyimin ve ilgi alanların</h3><p class="fine muted">${mine.rules.requiredFields.length
      ? 'Zorunlu olarak işaretlenmeyen alanları boş bırakabilirsin.' : 'Bu bölümdeki tüm alanlar isteğe bağlı.'}</p></div>
    <div class="ap-fields">
      ${field('GitHub profili'+mark('github'), 'github', data.github, 'placeholder="https://github.com/kullanici" type="url" maxlength="100"'+required('github'))}
      ${field('Portfolyo bağlantısı'+mark('portfolio'), 'portfolio', data.portfolio, 'placeholder="https://" type="url" maxlength="500"'+required('portfolio'))}
    </div>
    ${field('Bildiğin teknolojiler ve araçlar'+mark('tools'), 'tools', data.tools, 'placeholder="Godot, Aseprite, C#…" maxlength="1500"'+required('tools'))}
    <label class="field">Önceki oyun geliştirme deneyimin${mark('experience')}
      <textarea name="experience" rows="3" maxlength="1500"${required('experience')}>${esc(data.experience)}</textarea>
    </label>
    <label class="field ap-motivation">Kampa neden katılmak istiyorsun?${mark('motivation')}
      <textarea name="motivation" rows="4" maxlength="1500" placeholder="Bu hafta ne denemek istersin?"${required('motivation')}>${esc(data.motivation)}</textarea>
      <small class="muted ap-counter">${data.motivation.length} / 1500</small>
    </label>`
}

function summary(data, edit = false) {
  const row = (label, text) => `<div><dt>${esc(label)}</dt><dd>${esc(text === '' ? '—' : text)}</dd></div>`
  return `<div class="ap-summary"><div class="between"><strong>Öğrenci bilgileri</strong>
    ${edit ? button('0', icon('pencil', 15) + ' Düzenle') : ''}</div>
    <dl>${row('Ad soyad', data.name)}${row('E-posta', session.user.email)}
      ${row('Öğrenci no', data.student_no)}${row('Telefon', data.phone)}
      ${row('Fakülte', data.faculty)}${row('Bölüm', data.department)}
      ${row('Sınıf', yearName(data.year))}${row('Ortalama', data.gpa)}
      <div><dt>Transkript</dt><dd>${data.transcript ? fileLink(data.transcript) : 'Dosya yok'}</dd></div>
    </dl>
    <div class="between"><strong>Alan seçimi</strong>${edit ? button('1', icon('pencil', 15) + ' Düzenle') : ''}</div>
    <dl>${row('Alan', trackName(data.track))}
      ${mine.rules.fields.map(({label}, i) => row(label, data.extras[i] || '—')).join('')}
      ${row('GitHub', data.github)}${row('Portfolyo', data.portfolio)}${row('Araçlar', data.tools)}
      ${row('Deneyim', data.experience)}${row('Motivasyon', data.motivation)}
    </dl>
  </div>`
}

function review(data) {
  return `<h2>Son bir kontrol</h2>
    ${summary(data, true)}
    <label class="ap-confirm"><input type="checkbox" required> Verdiğim bilgilerin doğru olduğunu ve ${campInfo().range} tarihlerinde kampa katılabileceğimi onaylıyorum.</label>`
}

function formBody(step, data) {
  const editing = !!mine.application
  const send = editing ? 'Başvuruyu güncelle' : 'Başvuruyu gönder'
  return `<ol class="ap-steps" aria-label="Başvuru adımları">
    ${stages.map((s, i) => `<li class="${i < step ? 'done' : ''}" ${i === step ? 'aria-current="step"' : ''}>
      <button type="button" data-ap="${i}" ${i >= step ? 'disabled' : ''}><span>${i < step ? icon('check', 17) : i + 1}</span>${s}</button>
    </li>`).join('')}
  </ol>
  <div class="ap-formbody">${[student, track, review][step](data)}</div>
  <p class="ap-error" role="alert" hidden></p>
  <div class="ap-actions">
    ${step ? button(step - 1, icon('chevron-left', 18) + ' Geri') : ''}
    ${editing ? '<a href="#/durum" class="arrow">Vazgeç</a>' : button('save', 'Kaydet ve çık')}
    <button class="btn sun" type="submit">${step === 2 ? send + icon('send', 18) : (step ? 'Bilgileri kontrol et' : 'Alan seçimine geç') + icon('arrow-right', 19)}</button>
  </div>`
}

function initialData() {
  const source = mine.application || mine.draft?.data || {name:session.user.name}
  const keys = ['name','student_no','phone','faculty','department','year','gpa','track','transcript','github','portfolio','experience','tools','motivation']
  const data = Object.fromEntries(keys.map(key => [key, String(source[key] ?? '')]))
  data.extras = mine.rules.fields.map((_, i) => String(source.extras?.[i] ?? ''))
  return data
}

function application() {
  const { application: app, draft } = mine
  return `${heading(app ? 'Başvurunu düzenle' : draft ? 'Başvuruya devam et' : 'Kampa başvur',
    app ? 'Değişikliklerini onayladığında başvurun yeniden değerlendirilecek.' : 'Güncel transkriptini PDF olarak hazırla. Ara vermek istersen “Kaydet ve çık” ile taslağını hesabına kaydet.')}
    <div class="wrap section ap-page ap-layout">
      <div>
        <form class="paper ap-form" tabindex="-1">${formBody(draft?.step || 0, initialData())}</form>
        ${draft ? `<div class="ap-below"><span>${icon('check-check', 16)} Kayıtlı taslağın açıldı.</span>${button('clear', 'Baştan başla')}</div>` : ''}
      </div>
      ${applicationInfo()}
    </div>`
}

function notice(title, description, actions, applying = false, details = '') {
  return `${heading(applying ? 'Kampa başvur' : mine.login || mine.invalid ? 'Kamp daveti' : 'Başvuru durumum')}
    <section class="wrap section ap-page ap-layout">
      <div class="paper ap-result">
        ${applying ? '<img class="ap-harbor" src="assets/iskele.webp" alt="" width="1800" height="667">' : ''}
        <h2>${title}</h2>${description}
        <div class="row">${actions}</div>${details}
      </div>
      ${applicationInfo()}
    </section>`
}

function status(app) {
  const expired = app.status === 'invited' && (app.expires_at <= Date.now() || session.event.state !== 'published' || session.event.phase === 'results')
  const [label, title, copy, glyph] = expired ? states.expired : states[app.status]
  const invited = app.status === 'invited' && !expired
  const accepted = app.status === 'accepted'
  const canEdit = app.status === 'sent' && mine.open && mine.eligible
  return `${heading(invitation ? 'Kamp daveti' : 'Başvuru durumum')}
    <div class="wrap section ap-page ap-layout">
      <div class="paper ap-result">
        <div class="between">
          <span class="badge ${accepted || invited ? '' : 'gold'}">${icon(glyph, 17)} ${label}</span>
          ${button('details', 'Başvuruyu görüntüle ' + icon('file-text', 17))}
        </div>
        <div class="ap-letter">
          <p class="eyebrow">Merhaba, ${esc(app.name.split(' ')[0])}</p>
          <h2>${title}</h2><p class="lead">${copy}</p>
        </div>
        ${invited ? `<div class="ap-time">${icon('alarm-clock', 21)} <span>Son yanıt <strong>${dateTime(app.expires_at)} (TSİ)</strong></span></div>` : ''}
        ${app.status === 'waitlist' && app.waitlistNumber ? `<div class="ap-time">${icon('list-ordered', 21)} <span>${trackName(app.track)} yedek sırası <strong>${esc(app.waitlistNumber)}.</strong></span></div>` : ''}
        <div class="row ap-reply">
          ${invited ? button('accept', icon('check', 20) + ' Daveti kabul et', 'btn sun') + button('decline', 'Katılamayacağım', 'btn line') :
            accepted ? actionLink('panel','Katılımcı paneline git') :
            canEdit ? actionLink('basvuru/duzenle','Başvuruyu düzenle') :
            ['expired','declined','rejected'].includes(app.status) ? actionLink('etkinlikler','Etkinlikleri gör') : actionLink('program','Programı incele')}
        </div>
      </div>
      ${applicationInfo(app)}
    </div>`
}

export function render(route, parts) {
  if (mine.login) return notice('Hesabınla devam et',
    '<p class="lead">Başvurunu yaptığın hesapla giriş yap. Davetini inceleyip katılımını onaylayabilir veya reddedebilirsin.</p>',
    actionLink('giris/davet','Giriş yap'))
  if (mine.invalid) return notice('Davet bağlantısı kullanılamıyor',
    '<p class="lead">Bağlantı kullanılmış, süresi dolmuş veya farklı bir hesaba ait olabilir. Başvuru hesabındaki güncel durumu kontrol et.</p>',
    actionLink('durum','Başvuru durumuma git'))
  const { application: app, draft, open, eligible } = mine
  if (app) return app.status === 'sent' && eligible && open && route === 'basvuru' && parts[1] === 'duzenle' ? application() : status(app)
  if (session.user?.roles?.includes('katilimci')) return notice('Kampa kaydın var',
    '<p class="lead">Bu etkinlikte zaten katılımcısın. Atölyelerine ve takımına panelinden ulaşabilirsin.</p>',
    actionLink('panel', 'Panelime git'))
  if (route === 'durum' && !session.user) return notice('Başvurunu takip et',
    '<p class="lead">Başvuru sırasında kullandığın hesapla giriş yaparak sonucunu görebilir ve varsa davetini yanıtlayabilirsin.</p>', actionLink('giris','Giriş yap'))
  if (!open) return notice('Başvurular kapalı',
    '<p class="lead">Bu etkinlik şu anda başvuru almıyor. Yeni tarihleri etkinliklerden takip edebilirsin.</p>',
    actionLink('etkinlikler','Etkinlikleri gör'), route === 'basvuru')
  if (!session.user) return notice('Başvuruya hazırlan',
    '<p class="lead">Kamp Balıkesir Üniversitesi öğrencilerine açık. Başlamak için üniversite e-postanla hesap oluşturup adresini doğrula.</p>',
    actionLink('giris/kayit','Hesap oluştur') + '<a href="#/giris" class="btn line">Giriş yap</a>', true,
    `<ul class="ap-checklist" aria-label="Başvuru için gerekenler">
      <li>${icon('contact',20)} Ad soyad, öğrenci numarası ve telefon</li>
      <li>${icon('graduation-cap',20)} Fakülte veya yüksekokul, bölüm, sınıf ve genel not ortalaması</li>
      <li>${icon('file-text',20)} Güncel transkript (PDF, en fazla 10&nbsp;MB)</li>
      <li>${icon('gamepad-2',20)} Alan seçimi (programlama veya oyun tasarımı)</li>
    </ul>`)
  if (!eligible) return notice('Öğrenci hesabı gerekli',
    '<p class="lead">Başvurmak için doğrulanmış bir BAÜN öğrenci e-postasıyla giriş yap.</p>', actionLink('giris','Giriş yap'))
  if (route === 'basvuru') return application()
  return draft ? notice('Başvurun henüz gönderilmedi',
    '<p class="lead">Taslağın hesabında kayıtlı. Kaldığın adımdan devam edip son adımda başvurunu gönder.</p>',
    actionLink('basvuru', 'Başvuruya devam et'))
    : notice('Henüz başvuru yapmadın',
      '<p class="lead">Öğrenci bilgilerini gir, transkriptini ekle ve alanını seç. Başvurunun sonucunu bu sayfadan takip edebilirsin.</p>',
      actionLink('basvuru', 'Kampa başvur'))
}

function confirmAction(title, text, label, submit) {
  const box = dialog(title, `<div class="stack"><p>${text}</p><p class="ap-error" role="alert" hidden></p><div class="row">
    ${button('yes', label, 'btn sun')}${button('no', 'Vazgeç', 'btn line')}
  </div></div>`)
  box.querySelector('[data-ap="no"]').onclick = () => box.close()
  box.querySelector('[data-ap="yes"]').onclick = async () => {
    box.inert = true
    try {
      await submit()
      box.close()
      refresh()
    } catch (error) {
      showError(box.querySelector('.ap-error'), error.message)
    } finally { box.inert = false }
  }
}

function showError(el, message) {
  el.textContent = message
  el.hidden = !message
}

function mountStatus(page) {
  const token=invitation
  page.onclick = e => {
    const action = e.target.closest('[data-ap]')?.dataset.ap
    if (action === 'details') dialog('Başvuru bilgilerin', summary(mine.application))
    if (action === 'accept' || action === 'decline') {
      const accept = action === 'accept'
      confirmAction(accept ? 'Katılımını kesinleştir' : 'Daveti geri çevir',
        accept ? `${campInfo().range} tarihlerinde kampa katılımını onaylıyor musun?` : 'Yerin yedek listedeki bir adaya açılacak. Bu kampın davetinden vazgeçmek istiyor musun?',
        accept ? 'Katılımımı onayla' : 'Daveti geri çevir',
        async () => {
          await api('/admission/reply', {accept,token})
          if (token && page.isConnected) {
            invitation=undefined
            history.replaceState(history.state,'','#/durum')
          }
        })
    }
  }
}

export function mount(root) {
  const page = root.querySelector('.ap-page')
  const form = page.querySelector('form')
  if (!form) return mountStatus(page)
  const data = initialData()
  let step = mine.draft?.step || 0
  const collect = () => {
    for (const [k,v] of new FormData(form)) {
      if (k.startsWith('extra-')) data.extras[Number(k.slice(6))] = v.trim()
      else data[k] = v.trim()
    }
  }
  const draw = next => {
    step = next
    form.innerHTML = formBody(step, data)
    form.focus({preventScroll: true})
    if (form.getBoundingClientRect().top < 90) form.scrollIntoView({block:'start'})
  }
  const send = async (endpoint, payload) => {
    page.inert = true
    const indicator = form.querySelector('button[type=submit]')
    const original = indicator.innerHTML
    indicator.textContent = 'Kaydediliyor…'
    try {
      await api('/admission/' + endpoint, payload)
      if (page.isConnected) go('durum')
    } catch (error) {
      showError(form.querySelector('.ap-error'), error.message)
    } finally {
      indicator.innerHTML = original
      page.inert = false
    }
  }
  page.onclick = e => {
    const action = e.target.closest('[data-ap]')?.dataset.ap
    if (action === undefined || form.getAttribute('aria-busy') === 'true') return
    collect()
    if (action === 'clear') {
      confirmAction('Taslağı sil', 'Kayıtlı taslağın ve bu sayfada yaptığın değişiklikler silinecek.', 'Sil ve baştan başla',
        () => api('/admission/draft', {clear:true}))
    } else if (action === 'save') {
      send('draft', {step, data})
    } else if (+action < step) draw(+action)
  }
  form.oninput = ({target}) => {
    target.setCustomValidity('')
    if (target.name === 'motivation') page.querySelector('.ap-counter').textContent = target.value.length + ' / 1500'
  }
  form.onchange = async ({target}) => {
    if (target.name === 'faculty') {
      const department = form.elements.department
      const choices = departments(target.value)
      department.disabled = !choices.length
      department.innerHTML = options(choices, '', choices.length ? 'Bölümünü seç' : 'Önce fakülteni seç')
      data.department = ''
    }
    if (target.type !== 'file' || !target.files[0]) return
    const file = target.files[0]
    target.value = ''
    const errorEl = form.querySelector('[data-doc-error]')
    const doc = form.querySelector('[data-doc]')
    const progress = form.querySelector('progress')
    if (!/\.pdf$/i.test(file.name) || !file.size || file.size > 10 * 1024 * 1024) {
      return showError(errorEl, 'Geçerli, en fazla 10 MB boyutunda bir PDF seç.')
    }
    showError(errorEl, '')
    form.setAttribute('aria-busy', 'true')
    target.disabled = true
    progress.value = 0
    progress.hidden = false
    doc.textContent = 'Yükleniyor…'
    try {
      data.transcript = await upload(file, 'transcript', percent => { progress.value = percent })
      target.setAttribute('aria-required', 'false')
      form.querySelector('[data-document]').innerHTML = fileLink(data.transcript)
      doc.textContent = file.name + ' · Değiştir'
    } catch (error) {
      doc.textContent = data.transcript ? 'PDF’i değiştir' : 'PDF seç'
      showError(errorEl, error.message)
    } finally {
      progress.hidden = true
      target.disabled = false
      form.removeAttribute('aria-busy')
    }
  }
  form.onsubmit = e => {
    e.preventDefault()
    if (form.getAttribute('aria-busy') === 'true') return
    collect()
    const inputs = form.elements
    for (const el of form.querySelectorAll('input[required]:not([type=radio]), textarea[required]')) {
      if (!el.value.trim()) el.setCustomValidity('Bu alanı doldur.')
    }
    if (step === 0) {
      if (data.name.length < 3) inputs.namedItem('name').setCustomValidity('Adını ve soyadını gir.')
      data.phone = data.phone.replace(/[\s()-]/g, '')
      if (!/^\+?[0-9]{10,15}$/.test(data.phone)) inputs.phone.setCustomValidity('10 ila 15 rakam gir. Ülke kodu için + kullanabilirsin.')
      data.gpa = data.gpa.replace(',', '.')
      if (!/^[0-4](\.\d{1,2})?$/.test(data.gpa) || Number(data.gpa) > 4) inputs.gpa.setCustomValidity('0 ile 4 arasında bir ortalama gir. Örneğin 3,25.')
      if (!data.transcript) {
        showError(form.querySelector('[data-doc-error]'), 'Devam etmek için güncel transkriptini seç.')
        return form.querySelector('[type=file]').focus()
      }
    }
    if (step === 1) {
      if (data.portfolio && !/^https:\/\//i.test(data.portfolio)) inputs.portfolio.setCustomValidity('https:// ile başlayan bir bağlantı gir.')
      if (data.github && !/^https:\/\/github\.com\/[a-zA-Z\d][a-zA-Z\d-]{0,38}\/?$/.test(data.github)) inputs.github.setCustomValidity('https://github.com/kullanici biçiminde profil adresini gir.')
    }
    if (!form.reportValidity()) return
    if (step < 2) return draw(step + 1)
    send(mine.application ? 'update' : 'apply', {...data, revision:mine.application?.revision, year:Number(data.year), gpa:Number(data.gpa)})
  }
}
