import {api, session} from '../client.js'
import {banner, dialog, esc, icon, refresh, toast} from '../core.js'

let data
export async function load() {
  data = await api('/jury/manage')
}

const localTime = ms => new Date(ms + 3 * 3600000).toISOString().slice(0, 16)
const dateText = ms => new Date(ms).toLocaleString('tr-TR', {
  dateStyle:'long', timeStyle:'short', timeZone:'Europe/Istanbul'
})
const titleField = (title, value) => `<label class="field">${title}
  <input name="name" required minlength="2" maxlength="64" value="${esc(value)}"></label>`
const remove = title => `<button type="button" class="mini-btn" data-remove aria-label="${title}" title="${title}">${icon('trash-2',17)}</button>`
const add = (kind, title) => `<button class="arrow" type="button" data-add="${kind}">${icon('plus',17)} ${title}</button>`

function report({judges,ranking,candidates,awards,closed,policy,expected,reviewed}) {
  const members = new Set(judges.map(j=>j.id))
  const available = candidates.filter(c=>!members.has(c.id))
  return `<div class="grid2">
    <section class="paper">
      <div class="between"><h2>Jüri üyeleri</h2><span class="badge gold">${reviewed} / ${expected} değerlendirme</span></div>
      ${expected ? `<progress value="${reviewed}" max="${expected}" aria-label="Tamamlanan değerlendirmeler"></progress>` : ''}
      ${judges.map(j=>{
        const count = j.done.length+j.pending.length
        return `<div class="between ja-judge"><div><strong>${esc(j.name)}</strong>
          ${j.pending.length ? `<details class="fine"><summary>${j.pending.length} ${closed?'oyun değerlendirilmedi':'oyun bekliyor'}</summary>
            ${j.pending.map(name=>esc(name)).join(' · ')}</details>` :
            !count && j.skipped.length ? '' : `<p class="fine muted">${count ? 'Tüm değerlendirmeler tamamlandı' : closed ? 'Oyun teslim edilmedi' : 'Oyun teslimi bekleniyor'}</p>`}
          ${j.skipped.length ? `<p class="fine muted">${j.skipped.length} oyundan takım üyeliği veya katkı nedeniyle muaf.</p>` : ''}</div>
          ${!closed && !j.locked ? `<button class="btn small line" data-revoke="${j.id}">Görevden al</button>` : ''}
        </div>`
      }).join('') || '<p class="muted">Henüz jüri üyesi atanmadı.</p>'}
      ${!closed && available.length ? `<form class="row ja-assign">
        <label class="field">Jüriye yeni üye ekle<select name="member" required><option value="">Kişi seç</option>
          ${available.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
        <button class="btn" type="submit">Ata</button></form>` : ''}
      ${session.user.admin ? '<a href="#/sistem/kullanicilar" class="arrow">Kullanıcıları yönet '+icon('arrow-right',16)+'</a>' : ''}
    </section>
    <section class="paper">
      <div class="between"><h2>${closed ? 'Sıralama' : 'Geçici sıralama'}</h2><button class="arrow" data-reload>${icon('refresh-cw',16)} Yenile</button></div>
      <p class="fine muted">Sonuçların açıklanma zamanı<br><strong>${dateText(policy.resultsAt)} · Türkiye saati</strong></p>
      <p class="fine muted">Jüri puanı, onaylanan değerlendirmelerin ortalamasıdır. Jüri ödülü için en az bir değerlendirme, halk ödülü için en az bir oy gerekir.</p>
      ${closed ? '<p class="fine muted">Sıralama ve ödüller yalnızca yayımlanan oyunları kapsar.</p>' :
        ranking.length ? '<p class="fine muted">Bu listede tüm kesinleşmiş teslimler yer alır. Sonuç sayfasında yalnızca yayımlanan oyunlar yarışır.</p>' : ''}
      ${ranking.length ? `<table><thead><tr><th>Oyun ve takım</th><th>Puan</th><th>Oy</th></tr></thead>
        <tbody>${ranking.map(g=>`<tr><th scope="row">${esc(g.title)}<div class="fine muted">${esc(g.team)}</div></th>
          <td>${g.total == null ? '—' : g.total.toLocaleString('tr-TR',{maximumFractionDigits:2})}</td><td>${g.votes}</td></tr>`).join('')}</tbody></table>` :
        closed ? '<p class="muted">Yayımlanmış oyun yok.</p>' : '<p class="muted">Henüz jüriye sunulan bir oyun yok.</p>'}
      ${awards.map(a=>`<div class="ja-winner">${icon('award',23)}<div><span class="fine">${esc(a.name)}</span><br><strong>${esc(a.title)}</strong> · ${esc(a.team)}</div></div>`).join('')}
      <a class="arrow" href="#/yonetim/teslimler">Teslimleri incele ${icon('arrow-right',16)}</a>
    </section></div>`
}

function criterion({name='',min=0,max=10,weight=''}={}) {
  const number = (label,key,value,lo,hi) => `<label class="field">${label}
    <input required name="${key}" value="${esc(value)}" type="number" step="1" min="${lo}" max="${hi}"></label>`
  return `<div class="ja-criterion">${titleField('Ölçüt adı',name)}
    ${number('En az','min',min,0,99)}${number('En çok','max',max,1,100)}${number('Ağırlık %','weight',weight,1,100)}
    ${remove('Ölçütü sil')}</div>`
}
function prize({name='',by='total'}={}) {
  return `<div class="ja-prize">${titleField('Ödül adı',name)}
    <label class="field">Kazananı belirleyen değer<select name="by" required data-selected="${esc(by)}"></select></label>
    ${remove('Ödülü sil')}</div>`
}

export function render() {
  const {policy,locked,closed} = data
  return banner({title:'Jüri ve ödüller',eyebrow:esc(session.event.name),
    description:'Jüri üyelerini ata, bekleyen değerlendirmeleri takip et ve ödül kurallarını belirle.',
    actions:'<a class="btn line" href="#/sonuclar">Sonuç sayfası '+icon('arrow-up-right',17)+'</a>'}) +
    `<div class="wrap section stack ja-panel">
      <div data-report>${report(data)}</div>
      <form class="paper stack ja-policy">
        <fieldset ${locked||closed?'disabled':''}>
          <div class="between"><h2>Puanlama ölçütleri</h2><output aria-live="polite" class="badge"></output></div>
          <p class="fine muted">${locked||closed?'Puanlama ölçütleri kilitli.':'Her ölçüt için puan aralığını ve ağırlığı gir. Ağırlıkların toplamı %100 olmalı.'}</p>
          <div data-group="criteria">${policy.criteria.map(criterion).join('')}</div>
          ${!locked&&!closed?add('criteria','Ölçüt ekle'):''}
        </fieldset>
        <fieldset ${closed?'disabled':''}>
          <h2>Ödül kategorileri</h2>
          <div data-group="awards">${policy.awards.map(prize).join('')}</div>
          ${closed?'':add('awards','Ödül ekle')}
          <div class="grid2 ja-schedule">
            <label class="field">Puanlar eşitse öncelikli ölçüt<select name="tie" required data-selected="${policy.tie}"></select>
              <span class="fine muted">Eşitlik sürerse daha erken teslim edilen oyun öne geçer.</span></label>
            <label class="field">Sonuçları açıkla (Türkiye saati)
              <input type="datetime-local" name="time" required max="9999-12-31T23:59" value="${localTime(policy.resultsAt)}">
              <span class="fine muted">Oyun teslimi bittikten sonraki bir zamanı seç.</span></label>
          </div>
        </fieldset>
        ${closed?'<p class="fine muted">Değerlendirme kapandı. Ayarlar değiştirilemez.</p>':
          '<div class="between"><p role="alert"></p><button class="btn sun" type="submit">Ayarları kaydet</button></div>'}
      </form>
    </div>`
}

function confirmAction(title,message,action) {
  const box = dialog(title,`<div class="stack"><p>${esc(message)}</p>
    <div class="row"><button class="btn line" data-cancel>Vazgeç</button><button class="btn" data-ok>Onayla</button></div></div>`)
  box.querySelector('[data-cancel]').onclick = ()=>box.close()
  box.querySelector('[data-ok]').onclick = ()=>{box.close();return action()}
}

function setupPolicy(form) {
  const get = name=>form.querySelector(`[name="${name}"]`)
  const groups = key=>form.querySelector(`[data-group="${key}"]`)
  const rows = key=>[...groups(key).children]
  const number = (row,key)=>row.querySelector(`[name="${key}"]`).valueAsNumber
  const title = row=>row.querySelector('input[name=name]').value.trim()
  const output = form.querySelector('output')
  const error = form.querySelector('[role=alert]')
  const weight = ()=>rows('criteria').reduce((n,row)=>n+(number(row,'weight')||0),0)
  function updateWeight() {
    const total = weight()
    output.value = 'Toplam %'+total
    output.classList.toggle('ja-error',total!==100)
  }
  function updateOptions(removed=-1) {
    const labels = rows('criteria').map((row,i)=>title(row)||'Ölçüt '+(i+1))
    form.querySelectorAll('select').forEach(select=>{
      let value = select.dataset.selected ?? select.value
      delete select.dataset.selected
      if (removed>=0 && value!=='' && Number(value)>=removed) {
        value = Number(value)===removed?'':String(Number(value)-1)
      }
      select.replaceChildren(new Option('Seçim yap',''))
      if (select.name==='by') select.append(new Option('Toplam puan','total'),new Option('Halk oyu','votes'))
      labels.forEach((name,i)=>select.append(new Option(name,String(i))))
      select.value = value
    })
    for (const [key,limit] of [['criteria',12],['awards',10]]) {
      const addButton = form.querySelector(`[data-add="${key}"]`)
      if(addButton) addButton.disabled = rows(key).length>=limit
      rows(key).forEach(row=>row.querySelector('[data-remove]').disabled=rows(key).length<=1)
    }
    updateWeight()
  }
  updateOptions()
  if(data.closed) return
  form.oninput = ({target})=>{
    error.textContent = ''
    target.setCustomValidity('')
    if(target.name==='weight') updateWeight()
    if(target.name==='name' && target.closest('.ja-criterion')) updateOptions()
    if(target.name==='min') target.closest('.ja-criterion').querySelector('[name=max]').setCustomValidity('')
  }
  form.onclick = e=>{
    const button = e.target.closest('button')
    if(!button || button.disabled) return
    const key = button.dataset.add
    if(key) {
      groups(key).insertAdjacentHTML('beforeend',key==='criteria'?criterion():prize())
      updateOptions()
      groups(key).lastElementChild.querySelector('input').focus()
    } else if(button.hasAttribute('data-remove')) {
      const row = button.parentElement
      const group = row.parentElement.dataset.group
      const index = rows('criteria').indexOf(row)
      row.remove()
      updateOptions(index)
      form.querySelector(`[data-add="${group}"]`).focus()
    }
  }
  form.onsubmit = e=>{
    e.preventDefault()
    const criteria = rows('criteria').map(row=>({name:title(row),min:number(row,'min'),max:number(row,'max'),weight:number(row,'weight')}))
    const awards = rows('awards').map(row=>({name:title(row),by:row.querySelector('select').value}))
    const resultsAt = Date.parse(get('time').value+'+03:00')
    if(weight()!==100) {error.textContent='Ölçüt ağırlıklarının toplamı %100 olmalı.';return}
    const invalid = criteria.findIndex(c=>c.min>=c.max)
    if(invalid>=0) {
      const field = rows('criteria')[invalid].querySelector('[name=max]')
      field.setCustomValidity('Üst sınır alt sınırdan büyük olmalı.')
      field.reportValidity()
      return
    }
    for (const list of [criteria,awards]) {
      if(list.some(x=>x.name.length<2)||new Set(list.map(x=>x.name.toLocaleLowerCase('tr'))).size!==list.length){
        error.textContent='Ölçüt ve ödül adları en az iki karakter olmalı. Her grupta farklı adlar kullan.'
        return
      }
    }
    const policy = {criteria,awards,resultsAt,tie:Number(get('tie').value)}
    confirmAction('Ayarları kaydet',`Sonuçlar ${dateText(resultsAt)} tarihinde Türkiye saatine göre açıklanacak. Değişiklikleri kaydetmek istiyor musun?`,async()=>{
      const submit = form.querySelector('[type=submit]')
      submit.disabled = true
      try {
        await api('/jury/manage',policy)
        toast('Jüri ve ödül ayarları kaydedildi.')
        if(form.isConnected) refresh()
      } catch(err) {
        error.textContent=err.message
      } finally {submit.disabled=false}
    })
  }
}

export function mount(root) {
  const panel = root.querySelector('[data-report]')
  async function reload() {
    const latest = await api('/jury/manage')
    if(!panel.isConnected) return
    if(latest.closed!==data.closed || latest.locked!==data.locked) return refresh()
    data = latest
    panel.innerHTML = report(data)
  }
  function assign(id,assign) {
    const member = (assign?data.candidates:data.judges).find(c=>c.id===id)
    const message = assign ? `${member.name} jüriye atanacak. Kendi takımının oyunlarına veya katkıda bulunduğu oyunlara puan veremeyecek.`
      : `${member.name} artık bu etkinlikte jüri üyesi olarak görev yapamayacak.`
    confirmAction(assign?'Jüri üyesi ata':'Görevden al',message,async()=>{
      await api('/jury/assign',{id,assign})
      toast(assign?'Jüri üyesi atandı.':'Jüri görevi kaldırıldı.')
      if(panel.isConnected) await reload()
    })
  }
  panel.onsubmit = e=>{e.preventDefault();assign(Number(e.target.elements.member.value),true)}
  panel.onclick = e=>{
    const revoke = e.target.closest('[data-revoke]')
    if(revoke) assign(Number(revoke.dataset.revoke),false)
    if(e.target.closest('[data-reload]')) return reload()
  }
  setupPolicy(root.querySelector('.ja-policy'))
}
