import {api,session} from '../client.js'
import {banner,dialog,esc,icon,keepView,refresh,toast,viewState} from '../core.js'

const stateName = {pending:'Onay bekliyor',approved:'Onaylandı',paid:'Ödendi'}
const actionName = {
  rate:'Kişi tarifesi',override:'Derse özel tarife',actual:'Gerçekleşen süre',
  approve:'Hakediş onayı',paid:'Ödeme kaydı',correct:'Süre düzeltmesi'
}
const actions = {rate:'Tarifeyi kaydet',override:'Tarifeyi kaydet',actual:'Süreyi kaydet',approve:'Hakedişi onayla',paid:'Ödendi olarak kaydet',correct:'Düzeltmeyi onayla'}
const currency = new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY',minimumFractionDigits:2})
const money = n=> n===null ? 'Belirlenmedi' : currency.format(n/100)
const duration = n=> n===null?'—':n<60?n+' dk':Math.floor(n/60)+' sa'+(n%60?' '+n%60+' dk':'')
const date = day=>new Date(day+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'short',year:'numeric'})
const title = role=>role==='egitmen'?'Eğitmen':'Yardımcı eğitmen'
const sum = (rows,key)=>rows.reduce((n,r)=>n+(r[key]??0),0)
const editable = ()=>session.event.state!=='archived'
const allowed = r=>ledger.manager && r.userId!==session.user.id && editable()
const valueOf = (r,n)=>Math.round(n*r.rate/60)
let ledger

export async function load(){
  const data = await api('/pay')
  data.rows.forEach((row,index)=>row.index=index)
  ledger=data
}

function totals(rows) {
  const locked = rows.filter(r=>r.status!=='pending')
  const cost = sum(locked,'amount')
  const paid = sum(locked.filter(r=>r.status==='paid'),'amount')
  const item = (name,val)=>`<div><dt>${name}</dt><dd>${val}</dd></div>`
  return `<dl class="pay-totals paper">
    ${item('Onaylı süre',duration(sum(locked,'minutes')))}
    ${item(ledger.manager?'Eğitim maliyeti':'Toplam hakediş',money(cost))}
    ${item('Ödenen',money(paid))}${item('Ödenecek',money(cost-paid))}
  </dl>`
}

const button = (r,action,label,primary=false)=>`<button type="button" class="btn small ${primary?'':'line'}" data-pay-action="${action}" data-row="${r.index}">${label}<span class="pay-context"> · ${esc(r.name)} · ${action==='rate'?title(r.role):esc(r.title)}</span></button>`
function lesson(r) {
  const manager = allowed(r)
  const pending = r.status==='pending'
  const primary = pending && r.minutes!==null && r.rate!==null && manager
  const controls = []
  if(pending && editable()) {
    if(r.canReport) controls.push(button(r,'actual',r.minutes===null?'Süre bildir':'Süreyi değiştir',!primary))
    if(manager) controls.push(button(r,'override','Ders tarifesi'))
    if(primary) controls.push(button(r,'approve','Onayla',true))
  }
  if(manager && r.status==='approved') controls.push(button(r,'correct','Süreyi düzelt'),button(r,'paid','Ödeme kaydet',true))
  if(ledger.manager) controls.push(button(r,'history',icon('history',16)+' Geçmiş'))
  return `<article class="pay-line">
    <div class="pay-lesson">
      <span class="muted fine"><time datetime="${esc(r.day)}">${date(r.day)}</time> · ${esc(r.time)} · ${title(r.role)}</span>
      <h3>${esc(r.title)}</h3>
      <span class="badge ${r.status==='approved'?'gold':''}" data-status="${r.status}">${esc(r.statusLabel)}</span>
    </div>
    <dl class="pay-facts">
      <div><dt>Planlanan</dt><dd>${duration(r.planned)}</dd></div>
      <div><dt>Gerçekleşen</dt><dd>${duration(r.minutes)}</dd></div>
      <div><dt>${r.customRate!==null?'Özel tarife':'Saatlik ücret'}</dt><dd>${money(r.rate)}</dd></div>
      <div><dt>Hakediş</dt><dd>${pending?'—':money(r.amount)}</dd></div>
    </dl>
    ${r.paidOn?`<p class="pay-note fine muted">${icon('check-check',17)} ${date(r.paidOn)} · ${esc(r.note)}</p>`:''}
    ${controls.length?`<div class="row pay-actions">${controls.join('')}</div>`:''}
  </article>`
}

function person(rows) {
  const first = rows[0], locked = rows.filter(r=>r.status!=='pending')
  const assignments = [...new Map(rows.map(r=>[r.role,r])).values()]
  return `<section class="paper pay-person">
    <header class="between"><div class="row">
      <img src="assets/avatar-${Number(first.avatar)||1}.webp" width="48" height="48" alt="">
      <div><h2>${esc(first.name)}</h2>
      <p class="fine muted">${rows.length} oturum · ${duration(sum(rows,'planned'))} planlandı · ${duration(sum(rows,'minutes'))} bildirildi</p></div>
    </div>
    <div class="pay-sum"><strong>${money(sum(locked,'amount'))}</strong><p class="fine muted">${duration(sum(locked,'minutes'))} onaylandı</p></div></header>
    ${assignments.map(r=>`<div class="between pay-rate">
      <span>${title(r.role)} · Kişi tarifesi <b>${money(r.defaultRate)}${r.defaultRate===null?'':' / saat'}</b></span>
      ${allowed(r)?button(r,'rate',icon('pencil',15)+' Tarifeyi düzenle'):''}
    </div>`).join('')}
    ${rows.map(lesson).join('')}
  </section>`
}

function selection() {
  const {payStatus='',payPerson=''} = viewState()
  const rows=ledger.rows.filter(r=>(!payPerson||String(r.userId)===payPerson)&&(!payStatus||r.status===payStatus))
  const params=new URLSearchParams({event:session.event.id})
  if(payStatus)params.set('status',payStatus)
  if(payPerson)params.set('userId',payPerson)
  return {rows,download:'/api/pay.csv?'+params}
}

function list(rows) {
  const groups = new Map()
  for (const r of rows) {
    if(!groups.has(r.userId)) groups.set(r.userId,[])
    groups.get(r.userId).push(r)
  }
  return [...groups.values()].map(person).join('') ||
    '<p class="muted">Bu seçimle eşleşen bir ödeme kaydı yok.</p>'
}

export function render() {
  const {manager,rows} = ledger
  const selected = selection()
  const people = [...new Map(rows.map(r=>[r.userId,r.name]))]
  const {payStatus='',payPerson=''} = viewState()
  const filters = `<div class="between pay-filters"><div class="tabs" aria-label="Ödeme durumu" role="group">
    ${Object.entries({'':'Tümü',...stateName,pending:'Bekleyen'}).map(([key,text])=>`<button data-pay-filter="${key}" aria-pressed="${payStatus===key}" class="${payStatus===key?'active':''}">${text}</button>`).join('')}
  </div>${people.length>1?`<select aria-label="Eğitmen" data-pay-select><option value="">Tüm eğitmenler</option>
    ${people.map(([id,name])=>`<option value="${id}" ${String(id)===payPerson?'selected':''}>${esc(name)}</option>`).join('')}
  </select>`:''}</div>`
  const tools=manager && rows.length?`<a class="btn line" data-pay-export href="${esc(selected.download)}" download>${icon('download',18)} CSV indir</a>
    <button class="btn" type="button" data-pay-print>${icon('printer',18)} Yazdır</button>`:''
  return banner({
    title:manager?'Eğitmen hakedişleri':'Hakedişlerim',
    eyebrow:esc(session.event.name),
    description:manager?'Gerçekleşen ders sürelerini onayla ve ödemeleri kaydet. Toplamlar ve raporlar seçtiğin filtrelere göre güncellenir.':'Gerçekleşen süreyi bildir. Onaylanan derslerin ücretini ve ödeme tarihini buradan takip edebilirsin.',
    actions:tools
  })+`<div class="wrap section stack pay-page">
    ${rows.length?`<div data-pay-totals>${totals(selected.rows)}</div>${filters}<div class="stack" data-pay-list aria-live="polite">${list(selected.rows)}</div>`:
      `<div class="paper stack"><h2>Henüz eğitim ataması yok</h2><p class="muted">Derslere eğitmen atandığında ücret ve süre kayıtları burada görünecek.</p>
       <div><a class="arrow" href="#/${manager?'yonetim/egitimler':'program'}">Eğitim programı ${icon('arrow-right',18)}</a></div></div>`}
  </div>`
}

function tariffField(price,optional=false) {
  return `<label class="field">Saatlik ücret (TL)<input type="number" name="rate" inputmode="decimal" min="0" max="1000000" step="0.01"
    value="${price===null?'':(price/100).toFixed(2)}" ${optional?'placeholder="Kişi tarifesini kullan"':'required'}></label>`
}
function fields(action,r) {
  const minutes=`<label class="field">Gerçekleşen süre (dakika)<input type="number" inputmode="numeric" name="minutes" min="1" max="1440" step="1" required value="${r.minutes??r.planned}"></label>
    <output class="pay-review" aria-live="polite"></output>`
  switch(action) {
    case 'rate':return `${tariffField(r.defaultRate)}
      <p class="fine muted">Bu görevdeki yeni ve bekleyen derslere uygulanır. Onaylı tutarlar ve derse özel tarifeler korunur.</p>`
    case 'override':return `${tariffField(r.customRate,true)}
      <p class="fine muted">Özel tarife ders programını kilitler. Kişi tarifesine dönmek için boş bırak. Süre bildirilmediyse program tekrar düzenlenebilir.</p>`
    case 'actual':return minutes
    case 'correct':return minutes+`<label class="field">Düzeltme gerekçesi<textarea name="reason" minlength="6" maxlength="500" required></textarea></label>
      <p class="fine muted">İlk onaydaki saatlik ücret korunur. Değişiklik ve gerekçesi işlem geçmişine eklenir.</p>`
    case 'approve':return `<div class="pay-review">${duration(r.minutes)} · ${money(r.rate)} / saat<br><strong>${money(valueOf(r,r.minutes))} hakediş</strong></div>
      <p>Onayla birlikte bu dersin saatlik ücreti sabitlenir.</p>`
    case 'paid':return `<div class="pay-review">Ödenen tutar <strong>${money(r.amount)}</strong></div>
      <label class="field">Ödeme tarihi<input type="date" name="paidOn" min="${esc(r.day)}" max="${ledger.today}" value="${ledger.today}" required></label>
      <label class="field">Ödeme açıklaması<textarea name="note" minlength="3" maxlength="500" required></textarea></label>
      <p class="fine muted">Ödeme kaydedildikten sonra tutar ve süre değiştirilemez.</p>`
  }
}

function edit(action,r) {
  const d = dialog(actionName[action],`<form class="stack" data-pay-form>
    <p><strong>${esc(r.name)}</strong> · ${title(r.role)}${action==='rate'?'':`<br>${esc(r.title)} · ${date(r.day)}`}</p>
    ${fields(action,r)}
    <p role="alert" hidden class="pay-error"></p>
    <div class="row"><button class="btn" type="submit">${actions[action]}</button>
      <button class="btn line" type="button" data-close>Vazgeç</button></div>
  </form>`)
  const form=d.querySelector('form')
  form.querySelector('[data-close]').onclick=()=>d.close()
  const input=form.elements.namedItem('minutes')
  if(input) {
    input.oninput=()=>{
      const output=form.querySelector('output')
      output.textContent=!input.validity.valid?'1 ile 1440 dakika arasında bir süre gir.':
        r.rate===null?'Saatlik tarife henüz belirlenmedi.':
        `${money(r.rate)} / saat · Hesaplanan tutar ${money(valueOf(r,input.valueAsNumber))}`
    }
    input.oninput()
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    const submit=form.querySelector('[type=submit]')
    const error=form.querySelector('[role=alert]')
    const data=Object.fromEntries(new FormData(form))
    if('rate' in data) data.rate=data.rate===''?null:Math.round(Number(data.rate)*100)
    if('minutes' in data) data.minutes=Number(data.minutes)
    const key=action==='rate'?{userId:r.userId,role:r.role,version:r.rateVersion}:{userId:r.userId,lessonId:r.lessonId,version:r.version}
    error.hidden=true
    submit.disabled=true
    try {
      await api('/pay/'+action,{...key,...data})
      d.close()
      toast('Hakediş kaydı güncellendi.')
      refresh()
    } catch(err) {
      error.textContent=err.message
      error.hidden=false
      submit.disabled=false
    }
  }
}

async function history(r,root) {
  const {history} = await api('/pay/history?userId='+r.userId+'&lessonId='+r.lessonId)
  if(!root.isConnected) return
  const entries = history.map(item=>{
    const change = ['rate','override'].includes(item.action) ? money(item.beforeRate)+' → '+money(item.afterRate)
      : ['actual','correct'].includes(item.action) ? duration(item.beforeMinutes)+' → '+duration(item.afterMinutes)
      : duration(item.afterMinutes)+' · '+money(item.afterRate)+' / saat'
    return `<li><strong>${actionName[item.action]}</strong> · ${change}
      ${item.reason?`<p>${esc(item.reason)}</p>`:''}
      <p class="fine muted">${esc(item.actor)} · ${new Date(item.createdAt).toLocaleString('tr-TR')}</p>
    </li>`
  }).join('')
  dialog('İşlem geçmişi',`<p>${esc(r.name)} · ${esc(r.title)}</p>
    ${entries?`<ol class="pay-history">${entries}</ol>`:'<p class="muted">Bu ders için kayıtlı işlem yok.</p>'}`)
}

export function mount(root) {
  const select=root.querySelector('[data-pay-select]')
  const update=changes=>{
    keepView(changes)
    const selected=selection()
    root.querySelector('[data-pay-totals]').innerHTML=totals(selected.rows)
    root.querySelector('[data-pay-list]').innerHTML=list(selected.rows)
    const download=root.querySelector('[data-pay-export]')
    if(download)download.href=selected.download
  }
  if(select) select.onchange=()=>update({payPerson:select.value})
  root.addEventListener('click',e=>{
    const target=e.target.closest('button')
    if(!target) return
    if(target.hasAttribute('data-pay-print')) window.print()
    if(target.hasAttribute('data-pay-filter')) {
      root.querySelectorAll('[data-pay-filter]').forEach(b=>{
        b.classList.toggle('active',b===target)
        b.setAttribute('aria-pressed',String(b===target))
      })
      update({payStatus:target.dataset.payFilter})
    }
    const action=target.dataset.payAction
    if(!action) return
    const r=ledger.rows[Number(target.dataset.row)]
    if(action==='history') return history(r,root)
    edit(action,r)
  })
}
