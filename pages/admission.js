import { api, download, session } from '../client.js'
import { banner, dialog, esc, icon, refresh, toast } from '../core.js'

const tracks = { programmer: 'Programlama', designer: 'Oyun tasarımı' }
const optionalFields = {
  github:'GitHub profili', portfolio:'Portfolyo', tools:'Teknoloji ve araçlar',
  experience:'Oyun geliştirme deneyimi', motivation:'Katılım motivasyonu'
}
const states = {
  sent: 'İncelemede', invited: 'Davet edildi', accepted: 'Kesin kayıt', waitlist: 'Yedek',
  declined: 'Katılamıyor', rejected: 'Kabul edilmedi', expired: 'Davet süresi doldu'
}
const actions = { invited: 'Davet et', waitlist: 'Yedek listeye al', rejected: 'Başvuruyu reddet' }
const yearName = n => n ? n + '. sınıf' : 'Hazırlık'
const yearLabels = Array.from({length: 7}, (_, i) => yearName(i))
const decimal = n => Number(n).toLocaleString('tr-TR', {maximumFractionDigits: 2})
const date = n => new Date(n).toLocaleString('tr-TR', {dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Istanbul'})
const archived = () => session.event.state === 'archived'
const canInvite = () => session.event.state === 'published' && session.event.phase !== 'results'
const field = (label, body) => `<label class="field">${esc(label)}${body}</label>`
const select = (name, label, options, selected) => field(label, `<select name="${name}">
  ${Object.entries(options).map(([v, s]) => `<option value="${esc(v)}"${selected === v ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>`)
const notice = text => `<div class="ar-note">${icon('info', 18)}<p>${esc(text)}</p></div>`
const errorBox = '<p class="ar-error" role="alert" hidden></p>'
const badge = status => `<span class="badge ${['sent','waitlist'].includes(status) ? 'gold' : ''}">${esc(states[status])}</span>`
const name = (a, detail) => `<div class="ar-name"><span class="ar-face" aria-hidden="true">${esc(a.name.trim().split(/\s+/).slice(0,2).map(s => s[0]).join('').toLocaleUpperCase('tr'))}</span>
  <div><b>${esc(a.name)}</b><small>${esc(detail)}</small></div></div>`
const emptyQuery = () => ({search:'', status:'', track:'', sort:'score', page:1})

// Retain filters through edits in the current view, without saving student searches to disk.
let data, context, query, revision = 0
export async function load(route, parts) {
  const request = ++revision
  const key = [session.event.id, session.user.id, parts[1]].join('/')
  if (key !== context) query = emptyQuery()
  context = key
  const next = await api(parts[1] === 'puanlama' ? '/admission/rules' : '/admission/list?' + new URLSearchParams(query))
  if (request === revision) data = next
}

export function render(route, parts) {
  const rules = parts[1] === 'puanlama'
  const head = banner({
    title: rules ? 'Seçim ölçütleri' : 'Başvurular',
    eyebrow: 'Organizatör · ' + esc(session.event.name),
    description: rules ? 'Başvuru formunu, puan ağırlıklarını ve öncelikleri bu etkinlik için ayarla.' : 'Öğrenciliği doğrula, adaylara puan ver ve davetleri takip et.',
    actions: rules ? '<a href="#/yonetim/basvurular" class="btn line">Başvurular ' + icon('arrow-right',18) + '</a>'
      : '<a href="#/yonetim/puanlama" class="btn line">' + icon('sliders-horizontal',18) + ' Seçim ölçütleri</a>'
  })
  return head + `<div class="wrap section ar-ledger stack">
    ${archived() ? notice('Arşivdeki etkinliğin başvuruları ve seçim ölçütleri salt okunur.') : ''}
    ${rules ? settingsForm(data) : ledger(data)}
  </div>`
}

function ledger({rows, total, page, limit, counts, capacity}) {
  const link = '/api/admission/export?' + new URLSearchParams({...query, event:session.event.id})
  const pages = Math.ceil(total / limit)
  const filtersOpen = Boolean(query.track || query.status || query.sort !== 'score')
  return `<section class="ar-overview paper">
    <div><p class="eyebrow">${icon('ticket-check',19)} Ayrılan yerler</p>
      <p class="fine muted">Kesin kayıtlar ve yanıt bekleyen davetler</p></div>
    ${capacity.map(({track, used, total}) => `<div class="ar-meter">
      <div class="between"><b>${esc(tracks[track])}</b><span>${esc(used)} / ${esc(total)}</span></div>
      <progress aria-label="${esc(tracks[track])} doluluk" value="${esc(used)}" max="${esc(total || 1)}"></progress></div>`).join('')}
    ${canInvite() ? '<button type="button" class="btn small sun" data-rank>' + icon('list-ordered',18) + ' Puana göre davet et</button>' : ''}
  </section>
  <section class="paper">
    <div class="between"><h2>Aday listesi</h2>
      <a class="arrow" href="${esc(link)}" download>${icon('download',18)} Listeyi indir (CSV)</a></div>
    <form class="ar-filters" data-filter>
      ${field('Aday ara', `<input type="search" maxlength="100" name="search" value="${esc(query.search)}" placeholder="Ad, öğrenci no. veya bölüm">`)}
      <button type="button" class="btn line ar-toggle" aria-expanded="${filtersOpen}" aria-controls="ar-options">${icon('list-filter',17)} Filtreler</button>
      <div id="ar-options">
        ${select('track','Alan',{'':'Tüm alanlar',...tracks},query.track)}
        ${select('status','Durum',{'':'Tüm durumlar',...Object.fromEntries(Object.entries(states).map(([key,title])=>[key,title+' ('+(counts[key] || 0)+')']))},query.status)}
        ${select('sort','Sıralama',{score:'En yüksek puan',recent:'En son başvuru'},query.sort)}
      </div>
      <button class="btn" type="submit">${icon('search',17)} Ara</button>
    </form>
    <div class="between"><div class="row"><strong role="status">${esc(total)} başvuru</strong>
      ${query.search || filtersOpen ? '<button data-clear class="arrow">Filtreleri temizle ' + icon('x',15) + '</button>'
        : counts.sent ? `<button data-pending class="arrow">${esc(counts.sent)} başvuru incelemede ${icon('arrow-right',15)}</button>` : ''}</div>
      <span class="fine muted">Puanlara sınıf ve önceki ret öncelikleri dahildir.</span>
    </div>
    <div>${rows.length ? rows.map(a => `<article class="ar-row">
      ${name(a, a.department)}
      <div>${esc(tracks[a.track])}<small>${esc(yearName(a.year))}${a.prior ? ' · Önceki ret' : ''}</small></div>
      <div class="ar-score">${a.score == null ? 'Puan yok' : decimal(a.score) + ' puan'}<small>${esc(a.reviews)} inceleme</small></div>
      ${badge(a.status)}
      <button class="btn small line" data-review="${esc(a.id)}" aria-label="${esc(a.name)} başvurusunu incele">İncele ${icon('arrow-up-right',17)}</button>
    </article>`).join('') : '<p class="ar-empty muted">Gösterilecek başvuru yok.</p>'}</div>
    ${pages > 1 || page > 1 ? `<nav class="between" aria-label="Başvuru sayfaları"><button class="btn line small" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${icon('chevron-left',17)} Önceki</button>
      <span>${page} / ${pages}</span>
      <button class="btn line small" data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>Sonraki ${icon('chevron-right',17)}</button></nav>` : ''}
  </section>
  <div class="between"><a class="arrow" href="#/organizasyon/ayarlar">Kontenjan ve davet süresi ${icon('arrow-up-right',17)}</a>
    <a class="arrow" href="#/organizasyon/duyurular">${icon('mail-check',18)} E-posta gönderim durumları</a></div>`
}

function link(url, label) {
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:') return `<a class="arrow" href="${esc(parsed.href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('external-link',16)}</a>`
  } catch { /* Missing or malformed optional URL. */ }
  return ''
}

function applicationFacts(a, rules) {
  const facts = [
    ['Başvuru', '#' + a.id + ' · ' + date(a.submitted_at)], ['Öğrenci numarası', a.student_no],
    ['E-posta', a.email], ['Telefon', a.phone], ['Fakülte', a.faculty], ['Bölüm', a.department],
    ['Öğrenim', yearName(a.year) + ' · GNO ' + decimal(a.gpa)], ['Önceki yıllarda ret', a.prior ? 'Var' : 'Yok'],
    ['Deneyim', a.experience], ['Araçlar', a.tools], ['Motivasyon', a.motivation],
    ...rules.fields.map((f,i)=>[f.label,a.extras[i]]), ['Karar gerekçesi',a.reason],
    ['Son yanıt zamanı', a.expires_at ? date(a.expires_at) : '']
  ]
  return `<div class="between">${name(a,tracks[a.track])}${badge(a.status)}</div>
    <dl class="ar-facts">${facts.filter(([,v])=>v).map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <div class="row">${a.transcript
      ? `<a href="${esc(download(a.transcript))}" class="btn small line" download>${icon('file-down',17)} Transkripti indir</a>`
      : `<span class="muted fine">Bu kayıtta transkript dosyası bulunmuyor.${!a.verified && a.status==='sent' && !archived() ? ' Öğrencilik doğrulaması için adayın belge eklemesi gerekiyor.' : ''}</span>`}
      ${link(a.portfolio,'Portfolyo')}${link(a.github,'GitHub')}
      ${a.github ? '<button type="button" class="btn small line" data-github>GitHub verisini getir</button>' : ''}
    </div><p data-repos hidden class="fine" role="status"></p>`
}

function scoreForm(a, rules, editable) {
  const inputs = rules.criteria.map(({name,weight}, i) =>
    field(name + ' · %' + decimal(weight), `<input type="number" min="0" max="100" step="any" required placeholder="0–100" name="rating" value="${esc(a.review?.ratings[i])}">`)).join('')
  return `<form class="ar-group stack" data-score>
    <h3>Puanlarım</h3>
    <fieldset ${editable ? '' : 'disabled'} class="stack">
      <div class="grid3">${inputs}</div>
      <output class="fine" aria-live="polite"></output>
      ${field('Özel notum',`<textarea name="note" maxlength="2000" placeholder="Bu notu yalnızca sen görebilirsin.">${esc(a.review?.note)}</textarea>`)}
      ${editable ? '<div><button class="btn small">Değerlendirmeyi kaydet</button></div>' : ''}
    </fieldset>
    ${errorBox}
  </form>`
}

function decisionForm() {
  return `<form class="ar-group stack" data-decision>
    <h3>Manuel seçim</h3>
    ${select('status','Karar',{'':'Karar seç', ...actions})}
    ${field('Gerekçe', '<textarea name="reason" minlength="3" maxlength="500" required></textarea>')}
    <label class="ar-check"><input type="checkbox" required>Bu kararı aday için uygulamayı onaylıyorum.</label>
    <div><button class="btn sun">Kararı uygula</button></div>${errorBox}
  </form>`
}

// Keep failures inside the dialog so the organizer's notes and ratings survive a retry.
function bindForm(form, submit) {
  form.onsubmit = async ev => {
    ev.preventDefault()
    const alert = form.querySelector('[role=alert]')
    const region = form.closest('.ar-record') || form
    if (region.hasAttribute('aria-busy')) return
    alert.hidden = true
    region.setAttribute('aria-busy','true')
    const buttons = region.querySelectorAll('button:not(:disabled)')
    buttons.forEach(button => {button.disabled = true})
    try {
      await submit(new FormData(form))
    } catch (error) {
      alert.textContent = error.message
      alert.hidden = false
      alert.scrollIntoView({block:'nearest'})
    } finally {
      region.removeAttribute('aria-busy')
      buttons.forEach(button => {button.disabled = false})
    }
  }
}

function review(a, rules) {
  const editable = !archived() && ['sent','waitlist'].includes(a.status) && a.user_id !== session.user.id
  const modal = dialog('Başvuru kaydı', `<div class="stack">
    ${applicationFacts(a, rules)}
    ${editable ? `<form data-verify class="ar-group stack">
      <label class="ar-check"><input type="checkbox" name="verified" ${a.verified?'checked':''}>Belgeyi inceledim ve aktif BAÜN öğrenciliğini doğruladım.</label>
      <div class="row"><button class="btn small line">Doğrulamayı kaydet</button><span data-check role="status" class="fine"></span></div>
      ${errorBox}
    </form>` : notice(a.verified ? 'Öğrencilik doğrulandı.' : 'Öğrencilik doğrulanmadı.')}
    ${editable || a.review ? scoreForm(a, rules, editable) : ''}
    ${editable && canInvite() ? decisionForm() : ''}
  </div>`)
  modal.classList.add('ar-record')
  const path = '/admission/' + a.id
  const github = modal.querySelector('[data-github]')
  if (github) github.onclick = async () => {
    const result = modal.querySelector('[data-repos]')
    result.hidden = false
    result.textContent = 'GitHub verisi alınıyor…'
    github.disabled = true
    try {
      const account = await api(path + '/github')
      result.textContent = account.available
        ? `@${account.handle} · ${account.repos} herkese açık depo · ${account.followers} takipçi`
        : account.message
    } catch (e) { result.textContent = e.message }
    finally { github.disabled = false }
  }
  const scores = modal.querySelector('[data-score]')
  if (scores) {
    scores.oninput = () => {
      const ratings = [...scores.querySelectorAll('[name=rating]')].map(e=>e.valueAsNumber)
      const total = ratings.reduce((n,r,i)=>n+r*rules.criteria[i].weight/100,0)
      scores.querySelector('output').textContent = ratings.every(r=>r>=0 && r<=100)
        ? 'Ağırlıklı puanım · ' + decimal(total) + ' / 100' : 'Her ölçüt için 0 ile 100 arasında puan gir.'
    }
    scores.oninput()
  }
  if (!editable) return
  const verify = modal.querySelector('[data-verify]')
  const decision = modal.querySelector('[data-decision]')
  const choice = decision?.elements.status
  if (choice) choice.required = true
  if (!a.transcript) {
    verify.elements.verified.disabled = true
    verify.querySelector('button').disabled = true
  }
  const status = verify.querySelector('[data-check]')
  const setVerified = flag => {
    status.textContent = flag ? 'Öğrencilik doğrulandı.' : 'Davet ve yedek liste için doğrulama gerekli.'
    if (!choice) return
    for (const option of choice.options) if (['invited','waitlist'].includes(option.value)) option.disabled = !flag
    if (choice.selectedOptions[0]?.disabled) choice.value = ''
  }
  setVerified(a.verified)
  let modified = false
  bindForm(verify, async form => {
    const verified = form.has('verified')
    await api(path + '/verify',{verified,revision:a.revision})
    a.verified = verified
    modified = true
    setVerified(verified)
    status.textContent = 'Kaydedildi. ' + status.textContent
  })
  let unsavedScores = false
  scores.addEventListener('input', () => { unsavedScores = true })
  const active = revision
  modal.addEventListener('close', () => { if (modified && active === revision) refresh() }, {once:true})
  bindForm(scores, async form => {
    const review = {ratings:form.getAll('rating').map(Number),note:form.get('note').trim()}
    await api(path + '/review', {...review,revision:a.revision})
    a.review = review
    modified = true
    unsavedScores = false
    scores.querySelector('output').textContent = 'Değerlendirme kaydedildi.'
  })
  if (decision) bindForm(decision, async form => {
    if (unsavedScores) throw Error('Karar vermeden önce puanlarını ve özel notunu kaydet.')
    if (verify.elements.verified.checked !== Boolean(a.verified)) throw Error('Önce öğrenci doğrulamasındaki değişikliği kaydet.')
    await api(path + '/decision',{status:form.get('status'),reason:form.get('reason').trim(),revision:a.revision})
    modified = false
    modal.close()
    refresh()
    toast('Karar kaydedildi.')
  })
}

function rank() {
  const modal = dialog('Puana göre davet et', `<form class="stack">
    <p>İncelemedeki adaylar ve yedekler birlikte sıralanır. Öğrenciliği doğrulanmış, puanı olan adaylara alanlarındaki boş yer sayısı kadar davet gönderilir. Kalan uygun adaylar yedek listeye alınır.</p>
    <p class="fine muted">Filtreler kararları etkilemez. Adayların sıralamasını ve kontenjanları onaylamadan önce kontrol et.</p>
    <div class="row"><button class="btn sun">Davetleri gönder</button>
      <button type="button" class="btn line" data-back>Vazgeç</button></div>${errorBox}</form>`)
  modal.querySelector('[data-back]').onclick = () => modal.close()
  bindForm(modal.querySelector('form'), async () => {
    const result = await api('/admission/rank',{})
    modal.close()
    refresh()
    toast(`${result.invited} davet gönderildi. ${result.waitlisted} aday yedek listeye alındı.`)
  })
}

const textInput = (key, value) => `<input name="${key}" value="${esc(value)}" maxlength="120" required>`
const numberInput = (key, value, min, max) => `<input name="${key}" value="${esc(value)}" type="number" min="${min}" max="${max}" step="any" required>`
const remove = label => `<button class="mini-btn" type="button" aria-label="${label} sil" data-remove>${icon('trash-2',17)}</button>`
const sections = {
  criteria:{
    max:12, min:1, add:'Ölçüt ekle',
    row:({name, weight})=>`<div class="ar-entry">
      ${field('Ölçüt adı',textInput('criterion',name))}
      ${field('Ağırlık (%)',numberInput('weight',weight,0.01,100))}${remove('Ölçüt')}</div>`
  },
  fields:{
    max:12, min:0, add:'Soru ekle',
    row:({label, required})=>`<div class="ar-entry">
      ${field('Soru',textInput('label',label))}
      <label class="ar-check"><input name="mandatory" type="checkbox" ${required ? 'checked':''}> Zorunlu</label>
      ${remove('Soru')}</div>`
  },
  faculties:{
    max:40, min:1, add:'Fakülte veya yüksekokul ekle',
    row:({name,departments})=>`<div class="ar-entry ar-faculty">
      ${field('Fakülte / Yüksekokul',textInput('faculty',name))}
      ${field('Bölümler · her satıra bir bölüm',`<textarea required name="departments" rows="3">${esc(departments?.join('\n'))}</textarea>`)}
      ${remove('Fakülte veya yüksekokul')}</div>`
  }
}
function rows(key, entries) {
  const section = sections[key]
  return `<div class="ar-repeat stack" data-repeat="${key}">${entries.map(section.row).join('')}</div>
    <div><button class="btn small line" data-add="${key}" type="button">${icon('plus',17)} ${section.add}</button></div>`
}

function settingsForm(rules) {
  return `<form data-rules class="stack">
    <fieldset class="stack" ${archived() ? 'disabled' : ''}>
      <section class="paper">
        <div class="between"><h2>Değerlendirme</h2><output aria-live="polite"></output></div>
        <p class="muted">Ölçütlerin toplamı %100 olmalı. İlk değerlendirme kaydedildiğinde ölçütler ve ağırlıklar sabitlenir.</p>
        ${rows('criteria',rules.criteria)}
        <div class="ar-group stack">
          <h3>Öncelik puanları</h3>
          <p class="muted">Ek puanlar değerlendirmelerin ortalamasına eklenir. Bir aday her iki öncelikten de yararlanabilir.</p>
          <fieldset><legend>Öncelikli sınıflar</legend>
            <div class="row">${yearLabels.map((s,i)=>`<label class="ar-check"><input type="checkbox" name="year" value="${i}" ${rules.priorityYears.includes(i) ? 'checked' : ''}> ${s}</label>`).join('')}</div>
          </fieldset>
          <div class="grid2">${field('Sınıf önceliği',numberInput('classBonus',rules.classBonus,0,20))}
            ${field('Önceki yıllarda ret',numberInput('priorBonus',rules.priorBonus,0,20))}</div>
        </div>
      </section>
      <section class="paper">
        <h2>Başvuru alanları</h2>
        <p class="muted">Öğrenci bilgileri, alan seçimi ve transkript her zaman zorunludur. Bu kamp için ek olarak zorunlu tutacağın alanları seç.</p>
        <fieldset><legend>Ek zorunlu alanlar</legend>
          <div class="ar-options">${Object.entries(optionalFields).map(([key,title])=>
            `<label class="ar-check"><input type="checkbox" name="requiredField" value="${key}" ${rules.requiredFields.includes(key)?'checked':''}> ${title}</label>`
          ).join('')}</div>
        </fieldset>
        <div class="ar-group stack">
          <h3>Başvuruya özel sorular</h3>
          <p class="muted">Adaylar bu soruları kısa metinle yanıtlar. Başvuru alındıktan sonra mevcut soruların sırasını ve metnini koru.</p>
        </div>
        ${rows('fields',rules.fields)}
      </section>
      <section class="paper">
        <h2>Fakülte ve bölüm listesi</h2>
        <p class="muted">Her fakülte veya yüksekokul için en fazla 80 bölüm tanımlayabilirsin.</p>
        ${rows('faculties',rules.faculties)}
      </section>
    </fieldset>
    ${archived() ? '' : `<div class="between">
      <a class="arrow" href="#/organizasyon/ayarlar">Kontenjan ve davet süresi ${icon('arrow-up-right',17)}</a>
      <button class="btn sun ar-submit">${icon('save',18)} Ayarları kaydet</button></div>${errorBox}`}
  </form>`
}

function editSettings(form) {
  const sum = () => [...form.querySelectorAll('[name=weight]')].reduce((n,i)=>n+Number(i.value),0)
  function checkWeights() {
    const total = sum()
    const out = form.querySelector('output')
    out.textContent = 'Toplam %' + decimal(total)
    out.toggleAttribute('data-invalid',Math.abs(total-100)>=1e-8)
  }
  const limits = group => {
    const key = group.dataset.repeat
    const n = group.childElementCount
    for (const b of group.querySelectorAll('[data-remove]')) b.disabled = n <= sections[key].min
    form.querySelector('[data-add="'+key+'"]').disabled = n >= sections[key].max
  }
  form.querySelectorAll('[data-repeat]').forEach(limits)
  checkWeights()
  if (archived()) return
  form.oninput = checkWeights
  form.onclick = ev => {
    const add = ev.target.closest('[data-add]')?.dataset.add
    const drop = ev.target.closest('[data-remove]')
    if (!add && !drop) return
    const group = drop?.closest('[data-repeat]') || form.querySelector('[data-repeat="'+add+'"]')
    if (drop) {
      drop.closest('.ar-entry').remove()
      form.querySelector('[data-add="'+group.dataset.repeat+'"]').focus()
    } else {
      group.insertAdjacentHTML('beforeend',sections[add].row({}))
      group.lastElementChild.querySelector('input').focus()
    }
    limits(group)
    checkWeights()
  }
  const items = (key, map) => [...form.querySelectorAll('[data-repeat="'+key+'"]>.ar-entry')].map(map)
  bindForm(form, async fields => {
    if (Math.abs(sum()-100)>=1e-8) throw Error('Ölçüt ağırlıklarının toplamı %100 olmalı.')
    const next = {
      criteria:items('criteria',el=>({name:el.querySelector('[name=criterion]').value.trim(),weight:Number(el.querySelector('[name=weight]').value)})),
      fields:items('fields',el=>({label:el.querySelector('[name=label]').value.trim(),required:el.querySelector('[name=mandatory]').checked})),
      requiredFields:fields.getAll('requiredField'),
      faculties:items('faculties',el=>({name:el.querySelector('[name=faculty]').value.trim(),departments:el.querySelector('[name=departments]').value.split('\n').map(d=>d.trim()).filter(Boolean)})),
      classBonus:Number(fields.get('classBonus')),priorBonus:Number(fields.get('priorBonus')),priorityYears:fields.getAll('year').map(Number)
    }
    await api('/admission/rules',next)
    toast('Seçim ölçütleri ve form ayarları kaydedildi.')
    refresh()
  })
}

export function mount(root, route, parts) {
  if (parts[1] === 'puanlama') return editSettings(root.querySelector('[data-rules]'))
  const filter = root.querySelector('[data-filter]')
  const toggle = filter.querySelector('.ar-toggle')
  toggle.onclick = () => toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'))
  filter.onsubmit = ev => {
    ev.preventDefault()
    const next = Object.fromEntries(new FormData(filter))
    query = {...next, search:next.search.trim(),page:1}
    refresh()
  }
  filter.onchange = ev => { if (ev.target.tagName === 'SELECT') filter.requestSubmit() }
  root.querySelector('.ar-ledger').onclick = ev => {
    const button = ev.target.closest('button')
    if (!button) return
    const {page, review:id, rank:invite, clear, pending} = button.dataset
    if (pending !== undefined) { query = {...emptyQuery(),status:'sent'}; refresh() }
    if (clear !== undefined) { query = emptyQuery(); refresh() }
    if (page) { query.page = Number(page); filter.scrollIntoView({block:'start'}); refresh() }
    if (id) review(data.rows.find(a=>a.id===Number(id)), data.rules)
    if (invite !== undefined) rank()
  }
}
