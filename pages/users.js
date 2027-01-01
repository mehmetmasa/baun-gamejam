import {api, session} from '../client.js'
import {banner, dialog, esc, icon, toast} from '../core.js'

const labels = {
  aday: 'Başvuru sahibi', katilimci: 'Katılımcı', egitmen: 'Eğitmen',
  yardimci: 'Yardımcı eğitmen', juri: 'Jüri', organizator: 'Organizatör'
}
const archived = () => session.event.state === 'archived'

export function render() {
  const invite = archived() ? '' : `<button class="btn sun" data-invite>${icon('user-plus')} Kullanıcı davet et</button>`
  return banner({
    title: 'Kullanıcılar', eyebrow: esc(session.event.name),
    description: 'Hesapları yönet ve bu etkinlikte kimlerin hangi işlemleri yapabileceğini belirle.',
    actions: invite
  }) + `<section class="wrap section us-directory stack">
    <div class="between us-tools">
      <form class="row" role="search">
        <label class="field"><span>Ad veya e-posta</span>
          <input type="search" name="q" maxlength="100" autocomplete="off" placeholder="Kullanıcı ara">
        </label>
        <button class="btn">${icon('search',17)} Ara</button>
        <button class="arrow" type="reset" hidden>Temizle</button>
      </form>
    </div>
    ${archived() ? '<p class="fine muted">Arşivdeki etkinliklere kullanıcı davet edilemez ve bu etkinliklerin rolleri değiştirilemez.</p>' : ''}
    <div class="paper us-directory-body" aria-busy="true">
      <p class="us-total muted fine" role="status">Kullanıcılar yükleniyor…</p>
      <div data-users></div>
    </div>
    <a class="arrow" href="#/sistem">Etkinlikler ${icon('arrow-up-right',17)}</a>
  </section>`
}

function person(user) {
  const avatar = Number(user.avatar)
  const src = Number.isInteger(avatar) && avatar >= 1 && avatar <= 8 ? avatar : 1
  return `<div class="us-person"><img alt="" width="44" height="44" src="assets/avatar-${src}.webp">
    <div><strong>${esc(user.name)}</strong>${user.id === session.user.id ? ' <span class="fine muted">(sen)</span>' : ''}
    <p class="fine muted">${esc(user.email)}</p></div></div>`
}
function entry(user) {
  const roles = user.roles.filter(key => Object.hasOwn(labels, key)).map(key => labels[key])
  if (user.admin) roles.unshift('Sistem yöneticisi')
  const status = !user.active ? ['ban','Pasif','inactive'] : user.verified ?
    ['badge-check','Etkin','active'] : ['mail','Doğrulama bekliyor','waiting']
  return `<li>
    ${person(user)}
    <div class="us-details">
      <div class="row us-roles">${roles.length ? roles.map(label => `<span class="badge">${label}</span>`).join('') :
        '<span class="muted fine">Bu etkinlikte rolü yok</span>'}</div>
      <div class="us-status ${status[2]}">${icon(status[0],17)} ${status[1]}</div>
    </div>
    <button class="btn small line" data-edit="${esc(user.id)}" aria-label="${esc(user.name)} hesabını yönet">Yönet ${icon('chevron-right',16)}</button>
  </li>`
}
function roleChoices(roles) {
  return `<fieldset class="us-choices" ${archived() ? 'disabled' : ''}>
    <legend>Etkinlik rolleri</legend>
    <p class="muted fine">${esc(session.event.name)} · Birden fazla rol seçebilirsin.</p>
    <div>${Object.entries(labels).map(([key,title]) =>
      `<label><input type="checkbox" name="role" value="${key}" ${roles.includes(key) ? 'checked' : ''}> ${title}</label>`
    ).join('')}</div>
  </fieldset>`
}
function confirmAction(title, text, action) {
  return new Promise(resolve => {
    const d = dialog(title, `<p>${esc(text)}</p><div class="row us-confirm">
      <button class="btn line" data-no autofocus>Vazgeç</button><button class="btn" data-yes>${action}</button></div>`)
    d.querySelector('[data-no]').onclick = () => d.close()
    d.querySelector('[data-yes]').onclick = () => d.close('yes')
    d.addEventListener('close', () => resolve(d.returnValue === 'yes'), {once:true})
  })
}

function editor(user, reload) {
  const self = user?.id === session.user.id
  const title = user ? 'Hesabı yönet' : 'Kullanıcı davet et'
  const fields = user ? person(user) : `
    <label class="field">Ad soyad<input name="name" autocomplete="off" required minlength="2" maxlength="80"></label>
    <label class="field">E-posta<input name="email" type="email" autocomplete="off" required maxlength="254"></label>`
  const account = !user ? '<p class="muted fine">Kullanıcının şifresini belirleyebilmesi için e-posta adresine bir etkinleştirme bağlantısı gönderilir.</p>' :
    `<div class="us-global">
      <label class="row"><input type="checkbox" name="active" ${user.active ? 'checked' : ''} ${self ? 'disabled' : ''}> <b>Hesap etkin</b></label>
      <p class="fine muted">${self ? 'Kendi hesabını pasifleştiremezsin.' : 'Hesap durumu tüm etkinlikler için geçerlidir.'}
      ${user.admin ? 'Sistem yöneticisi tüm etkinliklere erişebilir.' : ''}</p>
    </div>`
  const d = dialog(title, `<form class="stack us-editor">
    ${fields}${roleChoices(user?.roles || [])}${account}
    <p role="alert" hidden></p>
    <div class="between">
      <button class="btn sun">${user ? 'Kaydet' : 'Davet gönder'} ${icon(user ? 'check' : 'mail',18)}</button>
      ${user && !self ? '<button class="arrow" type="button" data-revoke>Oturumları kapat</button>' : ''}
    </div>
  </form>`)
  const form = d.querySelector('form')
  const error = form.querySelector('[role=alert]')
  async function submit(action) {
    if (form.ariaBusy === 'true') return
    error.hidden = true
    form.ariaBusy = 'true'
    const buttons = form.querySelectorAll('button')
    buttons.forEach(b => b.disabled = true)
    try {
      await action()
    } catch (e) {
      error.textContent = e.message
      error.hidden = false
    } finally {
      buttons.forEach(b => b.disabled = false)
      form.ariaBusy = 'false'
    }
  }
  const revoke = form.querySelector('[data-revoke]')
  if (revoke) revoke.onclick = () => submit(async () => {
    if (!await confirmAction('Oturumlar kapatılsın mı?', `${user.name} tüm cihazlarda yeniden giriş yapmak zorunda kalacak.`, 'Tümünü kapat')) return
    await api('/auth/revoke', {id:user.id})
    d.close()
    toast('Kullanıcının tüm oturumları kapatıldı.')
  })
  form.onsubmit = e => {
    e.preventDefault()
    submit(async () => {
      const data = new FormData(form)
      const roles = data.getAll('role')
      if (user) {
        const active = form.elements.active.checked
        if (!active && user.active && !await confirmAction('Hesap pasifleştirilsin mi?',
          `${user.name} tüm etkinliklere erişimini kaybedecek ve açık oturumları kapatılacak.`, 'Pasifleştir')) return
        await api('/auth/users', {id:user.id, roles:archived() ? user.roles : roles, active})
        d.close()
        toast('Hesap güncellendi.')
      } else {
        const result = await api('/auth/invite', {name:data.get('name').trim(), email:data.get('email').trim(), roles})
        const visible = d.open
        d.close()
        if (result.link && visible && session.demo) {
          const link = new URL(result.link, location.href)
          if (link.origin === location.origin && link.hash.startsWith('#/giris/')) {
            dialog('Davet oluşturuldu', `<div class="stack">
              <p>Demo hesabını bu tarayıcıda etkinleştirebilirsin.</p>
              <a class="btn" href="${esc(link.hash)}">Etkinleştirme bağlantısını aç ${icon('arrow-right',18)}</a></div>`)
          }
        } else toast('Davet oluşturuldu.')
      }
      reload()
    })
  }
}

export function mount(root) {
  const form = root.querySelector('.us-directory form')
  const box = root.querySelector('.us-directory-body')
  const total = box.querySelector('.us-total')
  const list = box.querySelector('[data-users]')
  const clear = form.querySelector('[type=reset]')
  const invite = root.querySelector('[data-invite]')
  let query = '', page = 1, version = 0
  if (invite) invite.onclick = () => editor(null, () => search('', 1))
  async function search(q, n) {
    const current = ++version
    query = q
    page = n
    form.elements.q.value = query
    clear.hidden = !query
    box.setAttribute('aria-busy','true')
    total.textContent = 'Kullanıcılar yükleniyor…'
    list.replaceChildren()
    try {
      const data = await api('/auth/users?' + new URLSearchParams({q, page:String(n)}))
      if (current !== version || !root.isConnected) return
      const pages = Math.ceil(data.total / 20)
      if (n > Math.max(1,pages)) return search(q, Math.max(1,pages))
      total.textContent = data.total ? `${data.total} kullanıcı${pages > 1 ? ' · ' + n + ' / ' + pages + '. sayfa' : ''}` :
        q ? 'Bu aramayla eşleşen kullanıcı bulunamadı.' : 'Henüz kayıtlı kullanıcı yok.'
      if (!data.users.length) return
      list.innerHTML = `<ul>${data.users.map(entry).join('')}</ul>
        ${pages <= 1 ? '' : `<nav class="between us-pages" aria-label="Kullanıcı sayfaları">
          <button class="btn small line" data-page="-1" ${n === 1 ? 'disabled' : ''}>${icon('arrow-left',17)} Önceki</button>
          <button class="btn small line" data-page="1" ${n === pages ? 'disabled' : ''}>Sonraki ${icon('arrow-right',17)}</button>
        </nav>`}`
      list.querySelectorAll('[data-edit]').forEach(b => b.onclick = () =>
        editor(data.users.find(u => String(u.id) === b.dataset.edit), () => search(query, page)))
      list.querySelectorAll('[data-page]').forEach(b => b.onclick = () => {
        search(query, page + Number(b.dataset.page))
        form.elements.q.focus()
      })
    } catch (e) {
      if (current !== version) return
      total.textContent = e.message
      list.innerHTML = '<button class="arrow">Yeniden dene</button>'
      list.querySelector('button').onclick = () => search(query, page)
    } finally {
      if (current === version) box.setAttribute('aria-busy','false')
    }
  }
  form.onsubmit = e => { e.preventDefault(); search(form.elements.q.value.trim(), 1) }
  form.onreset = () => { search('', 1); form.elements.q.focus() }
  search('', 1)
  return () => { version++ }
}
