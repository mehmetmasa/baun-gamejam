import {api,session} from '../client.js'
import {banner,dialog,esc,icon,refresh,toast} from '../core.js'
import {boat,coverLayout} from '../brand.js'
import {eventDates} from './archive.js'
import {brandAccent,validAccent} from './event-accent.js'

const states = {draft:'Taslak',published:'Yayında',archived:'Arşivde'}
const phases = {application:'Başvuru',camp:'Eğitim',jam:'Game Jam',results:'Sonuçlar'}
const logos = {boat:'Jam Adası',sailboat:'Yelkenli',compass:'Pusula',waves:'Dalgalar','gamepad-2':'Oyun kumandası'}
const scenes = {
  ada:'Ada haritası',aksam:'Gün batımı',amfi:'Amfi',atolye:'Atölye',degirmen:'Değirmen',gece:'Gece',
  iskele:'İskele',kutuphane:'Kütüphane',liman:'Liman',teras:'Teras',yelken:'Yelken',
  'kare-1':'Karşılama','kare-2':'Çizimler','kare-3':'Gece çalışması','kare-4':'Takım masası','kare-5':'Sunum','kare-6':'Final'
}
const fonts = {display:'Fraunces',sans:'DM Sans',serif:'Georgia'}
const layouts = {map:'Ada haritası',compact:'Görsel kapak'}
const formatTime = timestamp => new Date(timestamp+3*3600000).toISOString().slice(0,16)
const view = (id,path) => '?event='+encodeURIComponent(id)+'#/'+path
const heading = (e) => esc(e.name) + ' · ' + e.start.slice(0,4)
const link = (href,label,ico='arrow-up-right')=>`<a href="${href}" class="arrow">${label} ${icon(ico,17)}</a>`
const input = (label,name,value,attrs='')=>`<label class="field">${label}
  <input name="${name}" required value="${esc(value)}" ${attrs}></label>`
const select = (label,name,options,value)=>`<label class="field">${label}<select name="${name}">
  ${Object.entries(options).map(([v,s])=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(s)}</option>`).join('')}
  </select></label>`
const textarea = (label,name,value,max)=>`<label class="field">${label}<textarea name="${name}" maxlength="${max}">${esc(value)}</textarea></label>`
const group = (name,ico,body)=>`<section class="ev-group stack">
  <h2>${icon(ico,23)} ${name}</h2>${body}</section>`
const alert = '<p class="ev-error" role="alert" hidden></p>'
function showError(root,error) {
  const box = root.querySelector('.ev-error')
  box.hidden=false
  box.textContent=error.message
  box.scrollIntoView({block:'nearest'})
}
function basics(e={}) {
  return `<div class="grid2">
      ${input('Etkinlik adı','name',e.name,'maxlength="90" placeholder="Kampın adı"')}
      ${input('Konum','place',e.place,'maxlength="150" placeholder="Kampüs veya adres"')}
    </div>
    <div class="grid3">
      ${input('Son başvuru','deadline',e.deadline,'type="date"')}
      ${input('Kamp başlangıcı','start',e.start,'type="date"')}
      ${input('Kamp bitişi','end',e.end,'type="date"')}
    </div>`
}
function list() {
  const entries = session.events.slice().sort((a,b)=>b.start.localeCompare(a.start))
  return banner({eyebrow:'Sistem yönetimi',title:'Etkinlikler',
    description:'Bir kampın ayarlarını düzenle veya yeni bir taslak oluştur.',
    actions:`<button class="btn sun" data-ev-create>${icon('plus',19)} Yeni etkinlik</button>`})+
    `<section class="wrap section ev-list">
      <div class="between ev-filters">
        <div class="tabs" role="group" aria-label="Yayın durumu">
          ${Object.entries({all:'Tümü',...states}).map(([key,title])=>`<button data-ev-filter="${key}"
            class="${key==='all'?'active':''}" aria-pressed="${key==='all'}">${title}</button>`).join('')}
        </div>
        <label>${icon('search',18)}<input type="search" aria-label="Etkinlik ara" placeholder="Ad, yer veya yıl ara"></label>
      </div>
      <div class="ev-ledger">
        ${entries.map(e=>`<article data-state="${e.state}">
          <img loading="lazy" src="assets/${esc(e.config.cover)}.webp" alt="">
          <div class="ev-entry">
            <div class="row"><span class="badge ${e.state==='published'?'gold':''}">${states[e.state]}</span>
              <span class="fine muted">${phases[e.phase]}</span></div>
            <h2>${esc(e.name)}</h2>
            <p class="fine muted">${eventDates(e)} · ${esc(e.place)}</p>
          </div>
          <div class="row">
            <button type="button" class="arrow" data-ev-copy="${esc(e.id)}">${icon('copy',17)} Kopyala</button>
            ${e.state==='archived'? `<a class="btn small line" href="${view(e.id,'arsiv/'+encodeURIComponent(e.id))}">Arşivi aç ${icon('arrow-right',16)}</a>`:
            `<a class="btn small line" href="${view(e.id,'organizasyon/ayarlar')}">${icon('settings-2',17)} Düzenle</a>`}
          </div>
        </article>`).join('')}
      </div>
      <p class="muted ev-none" hidden>Aradığın etkinlik bulunamadı. Farklı bir ad veya yıl dene.</p>
      <div class="between"><span class="fine muted" data-ev-count aria-live="polite">${entries.length} etkinlik</span>
      ${link('#/sistem/kullanicilar','Kullanıcılar ve roller')}</div>
    </section>`
}

function newEvent(source='') {
  const all=session.events
  const old=all.find(e=>e.id===source)
  const choices={'':'Boş taslak', ...Object.fromEntries(all.map(e=>[e.id,e.name+' · '+eventDates(e)]))}
  const d=dialog('Yeni etkinlik',`<form class="stack ev-create">
    ${select('Ayarları al','source',choices,source)}
    <p class="fine muted">Yalnızca ayarlar ve şablonlar kopyalanır. Yeni tarihleri belirle. Kişiler, başvurular, yarışma teması ve dosyalar aktarılmaz.</p>
    ${basics(old?{name:old.name,place:old.place}:{})}
    ${alert}
    <button class="btn sun" type="submit">${icon('plus',19)} Taslak oluştur</button>
  </form>`)
  d.classList.add('ev-modal')
  const form=d.querySelector('form')
  form.elements.source.onchange=()=>{
    const template=all.find(e=>e.id===form.elements.source.value)
    if(template) {
      if(!form.elements.name.value)form.elements.name.value=template.name
      form.elements.place.value=template.place
    }
  }
  form.onsubmit=async ev=>{
    ev.preventDefault()
    const body=Object.fromEntries(new FormData(form))
    if(!body.source)delete body.source
    const action=form.querySelector('button[type=submit]')
    action.disabled=true
    try {
      const {id}=await api('/events',body)
      d.close()
      location.assign(view(id,'organizasyon/ayarlar'))
    } catch (error) {
      showError(form,error)
      action.disabled=false
    }
  }
}

function faqRow(item={}) {
  return `<div class="ev-question stack">
    <div class="between">${input('Soru','question',item.question,'maxlength="180"')}
    <button type="button" class="mini-btn" data-ev-remove aria-label="Soruyu kaldır">${icon('trash-2',17)}</button></div>
    <label class="field">Cevap<textarea required name="answer" maxlength="1500">${esc(item.answer)}</textarea></label>
  </div>`
}
function poster(e,c) {
  const title = e.name || 'Etkinlik adı'
  const range = e.start && e.end ? eventDates(e) : 'Kamp tarihleri'
  const {compact}=coverLayout(title,e.place,c)
  return `<div class="ev-picture" data-font="${c.font}">
    <img src="assets/${esc(c.cover)}.webp" alt="">
    <div class="ev-overlay">
      <span class="ev-emblem">${c.logo==='boat'?boat:icon(c.logo,32)}</span>
      <h3>${esc(title)}</h3>
      <p>${range}</p>
      <span class="ev-layout">${compact?layouts.compact:layouts.map}</span>
    </div>
  </div>
  <div class="ev-caption">
    <strong>${icon('map-pin',16)} ${esc(e.place)}</strong>
    <p class="fine muted">${esc(c.description)}</p>
    <div class="between"><span>${Number(c.quotaProgrammer)+Number(c.quotaDesigner)} kişilik kontenjan</span>
    <span class="ev-phase">${phases[e.phase]}</span></div>
  </div>`
}

let current
export async function load(route) {
  if(route!=='sistem')current=await api('/events/manage')
}
export function render(route) {
  if(route==='sistem') return list()
  const e=current,c=e.config
  const headingBlock=banner({eyebrow:heading(e),title:'Etkinlik ayarları',
    description:e.state==='archived'?'Arşivdeki etkinliğin kayıtları korunuyor.':'Kampı düzenle, herkese açık sayfayı ön izle ve yayın durumunu belirle.',
    actions:session.user.admin?link('#/sistem','Tüm etkinlikler'):link('#/organizasyon','Organizasyon')})
  if(e.state==='archived') return headingBlock+`<div class="wrap section">${link('#/arsiv/'+encodeURIComponent(e.id),'Kamp arşivini aç')}</div>`
  const allowed={draft:states.draft,published:states.published}
  if(e.state==='published' && session.user.admin)allowed.archived=states.archived
  return headingBlock+`<form class="wrap section ev-settings">
    <div class="ev-sections">
      ${group('Kamp bilgileri','calendar-days',`
        ${basics(e)}
        <div class="grid2">
          ${select('Etkinlik aşaması','phase',phases,e.phase)}
          ${select('Yayın durumu','state',allowed,e.state)}
        </div>
        ${textarea('Açıklama','description',c.description,2500)}
        <label class="field">Herkese açık iletişim adresi
          <input type="email" name="contact" maxlength="180" value="${esc(c.contact)}" placeholder="kamp@example.test">
        </label>
        ${textarea('Katılım kuralları','rules',c.rules,6000)}`)}
      ${group('Kontenjan ve davet','users-round',`
        <div class="grid3">
          ${input('Programcı','quotaProgrammer',c.quotaProgrammer,'type="number" min="0" max="10000"')}
          ${input('Tasarımcı','quotaDesigner',c.quotaDesigner,'type="number" min="0" max="10000"')}
          ${input('Yanıt süresi (saat)','replyHours',c.replyHours,'type="number" min="1" max="720"')}
        </div>`)}
      ${group('Game Jam takvimi','timer',`
        <p class="muted fine">Türkiye saati kullanılır. Tema, başlangıç anında açıklanır. Başlamış yarışmanın süresini Takımlar sayfasından uzatabilirsin.</p>
        <div class="grid2">
          ${input('Başlangıç','jamStart',formatTime(c.jamStart),'type="datetime-local" '+(Date.now()>=c.jamStart?'readonly':''))}
          ${input('Son teslim','jamEnd',formatTime(c.jamEnd),'type="datetime-local" '+(Date.now()>=c.jamStart?'readonly':''))}
        </div>
        <label class="row"><input type="checkbox" name="countdown" ${c.countdown?'checked':''}> Ana sayfada geri sayımı göster</label>`)}
      ${group('Görsel tema','palette',`
        <div class="grid2">
          ${select('Logo','logo',logos,c.logo)}
          ${select('Başlık yazı tipi','font',fonts,c.font)}
          ${select('Kapak görseli','cover',scenes,c.cover)}
          ${select('Alt bölüm arka planı','background',scenes,c.background)}
        </div>
        ${select('Ana sayfa düzeni','layout',layouts,c.layout)}
        <p class="muted fine">Etkileşimli harita için hem kapakta hem düzende Ada haritası seç. İki kelimelik bir ad kullan. Her kelime en fazla 8, konum en fazla 31 karakter olmalı. Diğer durumlarda görsel kapak kullanılır.</p>
        <div class="field ev-accent">
          <label for="ev-color-code">Vurgu rengi</label>
          <div class="ev-accent-controls">
            <input type="color" name="color" value="${esc(c.color)}" aria-label="Vurgu rengi seç" aria-describedby="ev-color-hint">
            <input id="ev-color-code" type="text" value="${esc(c.color.toUpperCase())}" maxlength="7" required
              autocomplete="off" spellcheck="false" aria-describedby="ev-color-hint">
            <button type="button" class="arrow" data-ev-reset-color>${icon('rotate-ccw',16)} Sarıya dön</button>
          </div>
          <p class="muted fine" id="ev-color-hint" role="status"></p>
        </div>`)}
      ${group('Ek sorular ve cevaplar','circle-help',`
        <p class="muted fine">Bu etkinliğin SSS sayfasına en fazla 25 soru ekleyebilirsin.</p>
        <div data-ev-questions class="stack">${c.faq.map(faqRow).join('')}</div>
        <button type="button" class="btn small line" data-ev-add>${icon('plus',17)} Soru ekle</button>`)}
    </div>
    <aside class="ev-side stack">
      <div class="between"><p class="eyebrow">${icon('eye',17)} Ön izleme</p>
        <a class="arrow" href="#/" target="_blank" rel="noopener">Kayıtlı sayfa ${icon('arrow-up-right',16)}</a>
      </div>
      <div class="ev-poster" aria-label="Ön izleme">${poster(e,c)}</div>
      <div class="ev-related stack">
        ${link('#/yonetim/puanlama','Başvuru ve seçim ölçütleri')}
        ${link('#/yonetim/takimlar','Takım ve yarışma ayarları')}
        ${link('#/organizasyon/sponsorlar','Sponsorlar ve destekler')}
        ${session.user.admin?link('#/sistem/kullanicilar','Görevli ve rol atamaları'):''}
      </div>
    </aside>
    <div class="ev-save">
      ${alert}
      <div class="between"><p class="fine muted" data-ev-state aria-live="polite">${states[e.state]} · ${phases[e.phase]}</p>
      <button class="btn sun" type="submit">${icon('check',19)} Değişiklikleri kaydet</button></div>
    </div>
  </form>`
}

function mountList(root) {
  const search=root.querySelector('input[type=search]')
  const normalize=s=>s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ı','i').trim()
  const filters=root.querySelectorAll('[data-ev-filter]')
  let filter='all'
  function update() {
    const term=normalize(search.value)
    let n=0
    for(const entry of root.querySelectorAll('.ev-ledger article')){
      entry.hidden=(filter!=='all' && entry.dataset.state!==filter)||!normalize(entry.querySelector('.ev-entry').textContent).includes(term)
      if(!entry.hidden)n++
    }
    for(const button of filters) {
      const active=filter===button.dataset.evFilter
      button.classList.toggle('active',active)
      button.setAttribute('aria-pressed',String(active))
    }
    root.querySelector('.ev-none').hidden=n!==0
    root.querySelector('[data-ev-count]').textContent=n+' etkinlik'
  }
  search.oninput=update
  filters.forEach(b=>b.onclick=()=>{filter=b.dataset.evFilter;update()})
  root.querySelector('[data-ev-create]').onclick=()=>newEvent()
  root.querySelectorAll('[data-ev-copy]').forEach(b=>b.onclick=()=>newEvent(b.dataset.evCopy))
  update()
}

function values(form,entry) {
  const data = new FormData(form)
  const {name,place,deadline,start,end,phase,state,question,answer,...config} = Object.fromEntries(data)
  for(const key of ['quotaProgrammer','quotaDesigner','replyHours'])config[key]=Number(config[key])
  for(const key of ['jamStart','jamEnd']) {
    config[key] = config[key]===formatTime(entry.config[key]) ? entry.config[key] : Date.parse(config[key]+':00+03:00')
  }
  config.faq=data.getAll('question').map((question,index)=>({question,answer:data.getAll('answer')[index]}))
  config.countdown=data.has('countdown')
  config.customColor=config.color!==brandAccent
  return {name,place,deadline,start,end,phase,state,config,revision:entry.revision}
}
function confirmState(state) {
  const warning={
    archived:'Etkinlik kalıcı olarak arşivlenecek. Kayıtlar ve görsel tema kilitlenecek. Bu işlem geri alınamaz.',
    published:'Etkinlik ve herkese açık bilgileri ziyaretçilere gösterilecek.',
    draft:'Etkinlik ziyaretçilerin erişimine kapanacak.'
  }
  return new Promise(resolve=>{
    const d=dialog('Yayın durumunu değiştir',`<div class="stack"><p>${warning[state]}</p>
      <div class="row"><button class="btn line" data-no>Vazgeç</button>
      <button class="btn" data-yes>${state==='archived'?'Arşivle':state==='published'?'Yayımla':'Taslağa al'}</button></div></div>`)
    d.querySelector('[data-no]').onclick=()=>d.close()
    d.querySelector('[data-yes]').onclick=()=>d.close('yes')
    d.addEventListener('close',()=>resolve(d.returnValue==='yes'),{once:true})
  })
}

export function mount(root,route) {
  if(route==='sistem')return mountList(root)
  const form=root.querySelector('.ev-settings')
  if(!form)return
  const entry=current
  const preview=form.querySelector('.ev-poster')
  const picker=form.elements.color
  const code=form.querySelector('#ev-color-code')
  const hint=form.querySelector('#ev-color-hint')
  const resetColor=form.querySelector('[data-ev-reset-color]')
  const questions=form.querySelector('[data-ev-questions]')
  const add=form.querySelector('[data-ev-add]')
  function draw(dirty=true) {
    const body=values(form,entry)
    preview.innerHTML=poster(body,body.config)
    const color=body.config.color
    const error=!/^#[a-f0-9]{6}$/i.test(code.value) ? 'Altı haneli bir renk kodu gir. Örneğin #FFD05B.' :
      !validAccent(color) ? 'Lacivert yazıların okunabilmesi için daha açık bir renk seç.' : ''
    code.setCustomValidity(error)
    code.setAttribute('aria-invalid',String(!!error))
    hint.classList.toggle('ev-error-text',!!error)
    const message=error || (body.config.customColor ? 'Bu renk yalnızca bu kampın düğmelerine ve vurgularına uygulanır.' :
      'Jam Adası sarısı tüm kamp ve arşivlerde varsayılan renktir.')
    if(hint.textContent!==message)hint.textContent=message
    resetColor.disabled=!error && !body.config.customColor
    preview.style.setProperty('--sun',error ? entry.config.color : color)
    add.disabled=questions.children.length>=25
    if(dirty)form.querySelector('[data-ev-state]').textContent='Kaydedilmemiş değişiklikler'
  }
  add.onclick=()=>{
    if(questions.children.length>=25)return
    questions.insertAdjacentHTML('beforeend',faqRow())
    questions.lastElementChild.querySelector('input').focus()
    draw()
  }
  questions.onclick=e=>{
    const b=e.target.closest('[data-ev-remove]')
    if(!b)return
    b.closest('.ev-question').remove()
    draw()
    add.focus()
  }
  form.oninput=event=>{
    if(event.target===picker)code.value=picker.value.toUpperCase()
    if(event.target===code && /^#[a-f0-9]{6}$/i.test(code.value))picker.value=code.value
    draw()
  }
  resetColor.onclick=()=>{
    picker.value=brandAccent
    code.value=brandAccent.toUpperCase()
    draw()
    code.focus()
  }
  draw(false)
  form.onsubmit=async ev=>{
    ev.preventDefault()
    const body=values(form,entry)
    if(body.state!==entry.state && !await confirmState(body.state))return
    const button=form.querySelector('button[type=submit]')
    button.disabled=true
    form.querySelector('.ev-error').hidden=true
    try {
      await api('/events/settings',body)
      toast('Etkinlik ayarları kaydedildi.')
      refresh()
    } catch (error) {
      showError(form,error)
    } finally {button.disabled=false}
  }
}
