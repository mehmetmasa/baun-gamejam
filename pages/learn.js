import {banner,icon,esc,toast,dialog,role,registration,refresh,go,viewState,keepView} from '../core.js'
import {session,api,upload,download} from '../client.js'
import {schedule,mountSchedule,programDays,dayEvents as activities} from './schedule.js'
export {programDays}

let data,detail,preview,sequence=0,serverOffset=0
export async function loadProgram(){ preview=await api('/learn');return preview }
export function dayEvents(index){ return preview?activities(index,preview):[] }

const artwork=['iskele','yelken','atolye','degirmen','amfi']
const statusLabel={present:'Katıldı',late:'Geç katıldı',absent:'Katılmadı',excused:'Mazeretli'}
const writable=()=>session.event.state!=='archived'
const staffMode=route=>route==='egitmen'||route==='yonetim'
const itemId=(route,parts)=>Number(parts[route==='yonetim'?2:1])
const endpoint=id=>'/learn/lesson/'+id
const stamp=day=>new Date(day+'T12:00Z').toLocaleDateString('tr-TR',{day:'numeric',month:'long',timeZone:'UTC'})
const clock=ms=>new Date(ms).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'short',timeStyle:'short'})
const meta=l=>`${stamp(l.day)} · ${l.time} · ${l.minutes} dk · ${esc(l.room)}`
const page=(head,body)=>`<div class="lr">${banner(head)}<div class="wrap section lr-body">${body}</div></div>`
const photo=person=>person.avatar?`<img class="lr-photo" src="assets/avatar-${Number(person.avatar)}.webp" alt="">`:icon('user-round',24)
const strip=art=>`<div class="lr-strip"><img src="assets/${art}.webp" alt=""></div>`
const badge=l=>l.status?`<span class="badge">${statusLabel[l.status]}</span>`:l.open?'<span class="badge gold">Yoklama açık</span>':l.finalized?'<span class="badge">Tamamlandı</span>':''
const back=(where,text)=>`<a class="arrow" href="#/${where}">${icon('arrow-left',17)} ${text}</a>`
const sideLink=(where,text,symbol)=>`<a href="#/${where}" class="lr-side-link">${icon(symbol,19)} ${text} ${icon('arrow-right',17)}</a>`
const isCalendar=(route,id)=>!id && ['program','yonetim'].includes(route)
const formError='<span class="fine lr-error" role="alert" hidden></span>'

export async function load(route,parts) {
  const revision=++sequence
  const id=itemId(route,parts)
  const [agenda,lesson]=await Promise.all([
    api(route==='yonetim'&&!id?'/learn/manage':'/learn'),
    id && !['yoklama','program'].includes(route)?api(endpoint(id)+(staffMode(route)?'/staff':'')):null
  ])
  if(revision===sequence) { data=agenda; detail=lesson; serverOffset=agenda.serverNow-Date.now() }
}

function progress(current) {
  const s=data.summary
  if(!s)return ''
  return `<aside class="paper lr-progress">${strip('yelken')}
    <div class="between"><span class="eyebrow">Devam oranım</span>${icon('book-marked',22)}</div>
    <div class="lr-accounting">
      <h3>${s.completed>s.excused?'%'+s.rate:'Henüz hesaplanmadı'}</h3>
      <p class="fine">${s.completed} / ${s.total} yoklama kesinleşti. Devam koşulu en az %${s.threshold}.</p>
      ${s.atRisk?`<strong class="lr-alert">${icon('triangle-alert',17)} Devamın gereken oranın altında.</strong>`:s.eligible?'<strong>Devam koşulunu sağladın.</strong>':''}
      <p class="fine muted">Geç katılım %${data.settings.lateCredit} sayılır. Mazeretli olduğun ve henüz kesinleşmeyen yoklamalar hesaba katılmaz.</p>
    </div>
    ${current!==undefined?`<div class="lr-history">${data.lessons.map(l=>`<a href="#/yoklama/${l.id}" ${l.id===current?'aria-current="page"':''}>
      <span><b>${esc(l.title)}</b><small>${stamp(l.day)} · ${statusLabel[l.status]||(l.open?'Yoklama açık':l.finalized?'Kayıt yok':'Bekleniyor')}</small></span>
      ${icon(l.status==='present'?'circle-check':l.open?'scan-line':'chevron-right',18)}</a>`).join('')}</div>`:
      sideLink('yoklama','Yoklama ve geçmişim','scan-line')+sideLink('takim','Takımıma git','users-round')}
  </aside>`
}

function workshopList(teaching) {
  const lessons=data.lessons.filter(l=>!teaching||l.assigned)
  const open=!teaching && lessons.find(l=>l.open&&!l.status)
  const heading=teaching?{title:'Atölyelerim',description:'Ders içeriğini paylaş, yoklama al ve katılımcıların sorularını yanıtla.'}
    :{title:'Eğitimlerim',description:'Atölye notlarını incele, eğitmenlerine soru sor ve devamını takip et.'}
  return page({eyebrow:esc(session.event.name),...heading},`<div class="lr-layout"><div>
    <div class="between lr-sectionhead"><h2>Atölyeler</h2><a class="arrow" href="#/program">Tüm program ${icon('calendar-days',17)}</a></div>
    ${open?`<div class="lr-next"><span><strong>${esc(open.title)}</strong> için yoklama açık.</span>
      <a class="btn small" href="#/yoklama/${open.id}">Yoklamaya katıl ${icon('arrow-right',17)}</a></div>`:''}
    <div class="lr-schedule">${lessons.map((l,i)=>`<a href="#/${teaching?'egitmen':'egitimler'}/${l.id}" class="lr-lesson">
      <span class="lr-date"><img src="assets/${artwork[i%artwork.length]}.webp" alt=""></span>
      <span class="lr-summary"><b>${esc(l.title)}</b><small>${meta(l)}</small></span>
      ${badge(l)} ${icon('chevron-right',20)}
    </a>`).join('')||`<p class="section muted">${teaching?'Henüz bir atölyeye atanmadın.':'Bu etkinliğin atölye programı henüz açıklanmadı.'}</p>`}</div>
    </div>${teaching?`<aside class="paper lr-side">${strip('kare-2')}<span class="eyebrow">Eğitmen araçları</span>
      ${sideLink('egitmen/destek','Takım desteği','message-circle')}${sideLink('hakedis','Hakedişlerim','wallet')}</aside>`:progress()}
  </div>`)
}

function attendance(l,code) {
  const active=data.lessons.find(item=>item.open&&!item.status)
  l ||= active
  const ready=writable()&&l?.open&&!l.status
  const digits=/^\d{8}$/.test(code)?code:''
  return page({title:'Yoklama',eyebrow:esc(session.event.name),
    description:'Eğitmenin QR kodunu telefonunun kamerasıyla tara veya sekiz haneli kodu buraya gir.'},
    `<div class="lr-layout"><div class="lr-copy lr-check-page">
      <div class="between"><h2>${l?esc(l.title):'Açık yoklama yok'}</h2>${l?badge(l):''}</div>
      ${l?`<div class="lr-meta">${icon('calendar-days',18)} ${meta(l)}</div>`:''}
      ${l?.status?`<div class="lr-confirm">${icon('clipboard-list',24)} <b>Katılım kaydın “${statusLabel[l.status]}” olarak işlendi.</b></div>`:
      ready?`<form data-action="check-in" data-lesson="${l.id}" class="lr-form lr-checkin">
        <label class="field">Yoklama kodu<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{8}" maxlength="8" value="${digits}" placeholder="00000000" required></label>
        <button class="btn sun">Katılımımı kaydet ${icon('check',18)}</button>
        <p class="lr-preview">Geçerlilik süresi <span><b data-seconds="${l.expiresAt}">${remaining(l.expiresAt)}</b> sn</span></p>${formError}
      </form>`:`<p class="lead">${digits?'Bu kodun süresi doldu. ':''}${l?.finalized?'Yoklama kesinleşti.':'Eğitmen yoklamayı açtığında sayfayı yenile.'} Eksik bir kayıt varsa eğitmenine bildir.</p>`}
      <div class="row">${!ready&&active?`<a class="btn small" href="#/yoklama/${active.id}">${esc(active.title)} yoklaması</a>`:''}
      ${l?back('egitimler/'+l.id,'Ders içeriğine dön'):back('egitimler','Eğitimlerime git')}
      ${!ready&&writable()?`<button class="btn small line" data-reload>${icon('refresh-cw',17)} Yenile</button>`:''}</div>
    </div>${progress(l?.id??0)}</div>`)
}

const formats={
  auto:['Otomatik','Ders notları','Not yaz, bağlantı ver veya dosya ekle. PDF ve TXT için sınır 10 MB, MP4 ve WebM için 40 MB.','.pdf,.txt,.mp4,.webm'],
  note:['Ders notu','Ders notları','Metin yazabilir veya notlarına dosya ve bağlantı ekleyebilirsin.','.pdf,.txt,.mp4,.webm'],
  slides:['Sunum','Sunum açıklaması','Sunumu PDF olarak yükle veya HTTPS bağlantısını ekle. Dosya sınırı 10 MB.','.pdf'],
  pdf:['PDF','Belge açıklaması','PDF dosyası veya HTTPS bağlantısı ekle. Dosya sınırı 10 MB.','.pdf'],
  source:['Kaynak kodu','Kaynak kodu','Kodu yapıştır, TXT dosyası yükle veya kod deposunun bağlantısını paylaş. Dosya sınırı 10 MB.','.txt'],
  video:['Video','Video açıklaması','MP4, WebM veya video bağlantısı ekle. Dosya sınırı 40 MB.','.mp4,.webm'],
  link:['Bağlantı','Açıklama','Kaynağın HTTPS adresini gir.','']
}
function configureMaterial(form) {
  const kind=form.elements.kind.value
  const [,label,hint,accept]=formats[kind]
  form.querySelector('[data-body-label]').textContent=label
  form.querySelector('[data-material-help]').textContent=hint
  form.elements.body.classList.toggle('lr-source',kind==='source')
  form.elements.body.spellcheck=kind!=='source'
  form.elements.url.required=kind==='link'
  const file=form.elements.file
  file.closest('label').hidden=!accept
  file.disabled=!accept
  file.accept=accept
  if(file.files.length&&!accept.split(',').some(ext=>ext&&file.files[0].name.toLowerCase().endsWith(ext))){
    file.value=''
    form.querySelector('[data-filename]').textContent='Dosya seç'
  }
}
function materials(teaching) {
  return `<div class="lr-entries">${teaching&&writable()?`<form class="lr-form" data-action="material">
    <h3>Materyal paylaş</h3>
    <div class="lr-material-head">
      <label class="field">Materyal türü<select name="kind">${Object.entries(formats).map(([id,[label]])=>`<option value="${id}">${label}</option>`).join('')}</select></label>
      <label class="field">Başlık<input required minlength="2" maxlength="120" name="title"></label>
    </div>
    <p class="fine muted" data-material-help aria-live="polite">${formats.auto[2]}</p>
    <label class="field"><span data-body-label>Ders notları</span><textarea name="body" maxlength="8000" rows="4"></textarea></label>
    <label class="field">Bağlantı<input type="url" pattern="https://.+" title="https:// ile başlayan bir adres gir." name="url" maxlength="1500" placeholder="https://"></label>
    <label class="field">Dosya<span class="lr-upload">${icon('file-up',21)}
      <input type="file" name="file" accept=".pdf,.txt,.mp4,.webm" aria-label="Dosya seç">
      <span data-filename>Dosya seç</span></span></label>
    <progress max="100" value="0" aria-label="Dosya yükleme durumu" hidden></progress>${formError}
    <button class="btn">Paylaş ${icon('upload',17)}</button>
  </form>`:''}
  ${detail.materials.map(m=>`<article><p class="fine">${formats[m.kind][0]} · ${esc(m.name)} · ${clock(m.createdAt)}</p>
    <h3>${esc(m.title)}</h3>${m.body?m.kind==='source'?`<pre class="lr-source"><code>${esc(m.body)}</code></pre>`:`<p>${esc(m.body)}</p>`:''}
    ${m.fileId&&m.mime?.startsWith('video/')?`<video controls preload="none" playsinline aria-label="${esc(m.title)}" src="${esc(download(m.fileId))}"></video>`:''}
    <div class="row">
      ${m.url?`<a class="arrow" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">Kaynağı aç ${icon('external-link',17)}</a>`:''}
      ${m.fileId?`<a class="arrow" download href="${esc(download(m.fileId))}">Dosyayı indir ${icon('download',17)}</a>`:''}
      ${m.body?`<button class="arrow" data-notes="${m.id}">${m.kind==='source'?'Kodu indir':'Notları indir'} ${icon('download',17)}</button>`:''}
    </div></article>`).join('')||'<article><p>Henüz materyal paylaşılmadı.</p></article>'}
  </div>`
}

function questions(teaching) {
  const compose=(action,label,button,id='')=>`<form class="lr-form" data-action="${action}" data-id="${id}">
    <label class="field">${label}<textarea name="body" rows="3" minlength="2" maxlength="2000" required></textarea></label>
    ${formError}<button class="btn small">${button} ${icon('send',17)}</button></form>`
  return `<div class="lr-entries">${!teaching&&writable()?compose('question','Sorun tüm atölye katılımcılarına görünür.','Soru gönder'):''}
    ${detail.questions.map(q=>`<article><span class="fine muted">${esc(q.name)} · ${clock(q.createdAt)}</span><p><strong>${esc(q.body)}</strong></p>
      ${q.answer?`<blockquote><strong>${esc(q.answeredBy)}</strong><p>${esc(q.answer)}</p></blockquote>`:
        teaching&&writable()?compose('answer','Yanıtın','Yanıtla',q.id):'<p class="fine muted">Henüz yanıtlanmadı.</p>'}
    </article>`).join('')||'<article><p>Bu atölye için henüz soru sorulmamış.</p></article>'}
  </div>`
}

function feedback(teaching) {
  const votes=detail.feedback,own=votes[0]
  if(teaching) {
    if(!votes.length)return '<p>Henüz değerlendirme gelmedi.</p>'
    const average=(votes.reduce((sum,v)=>sum+v.rating,0)/votes.length).toLocaleString('tr-TR',{maximumFractionDigits:2})
    return `<div class="lr-entries"><article><h3>${average} / 5 · ${votes.length} değerlendirme</h3></article>
      ${votes.map(v=>`<article><strong>${v.rating} / 5</strong><p>${esc(v.body||'Yorum eklenmedi.')}</p></article>`).join('')}</div>`
  }
  if(!writable())return own?`<p>${own.rating} / 5 · ${esc(own.body)}</p>`:'<p>Bu atölye için değerlendirmen yok.</p>'
  return `<form data-action="feedback" class="lr-form">
    <fieldset class="lr-rating"><legend>Atölyeyi nasıl değerlendirirsin?</legend>
      ${[1,2,3,4,5].map(n=>`<label><input type="radio" name="rating" value="${n}" ${n===own?.rating?'checked':''} required><span>${n}</span></label>`).join('')}
    </fieldset>
    <label class="field">Yorumun (isteğe bağlı)<textarea name="body" maxlength="2000">${esc(own?.body)}</textarea></label>
    ${formError}<button class="btn">${own?'Değerlendirmemi güncelle':'Değerlendirme gönder'}</button>
  </form>`
}

const remaining=expires=>Math.max(0,Math.ceil((expires-Date.now()-serverOffset)/1000))
function roll(l) {
  const {qr,roster,history}=detail
  const editable=writable()
  const attended=roster.filter(p=>['present','late'].includes(p.status)).length
  return `<div class="lr-roll">
    ${!editable||l.finalized?`<div class="lr-ticket"><strong>${l.finalized?'Yoklama kesinleşti.':'Etkinlik arşivlendi.'}</strong>
      ${editable?'Gerekçesini belirterek kayıtları düzeltebilirsin.':''}</div>`:
      qr?`<div class="lr-ticket open"><button class="lr-expand" data-enlarge aria-label="Yoklama kodunu büyüt">
      <img class="lr-qr" src="${esc(qr.image)}" alt="">${icon('maximize',17)} Kodu büyüt</button>
      <div class="lr-code"><span class="eyebrow">Yoklama kodu</span>
      <strong>${esc(qr.code)}</strong><small><b data-seconds="${qr.expiresAt}">${remaining(qr.expiresAt)}</b> sn sonra geçersiz olacak</small>
      <button class="btn small" data-qr="close">Kodu kapat</button></div></div>`:
      `<div class="lr-ticket lr-copy"><h3>QR yoklaması kapalı</h3>
        <p>Katılımcılar ekrandaki kodu ${data.settings.qrSeconds} saniye boyunca kullanabilir. Kodu kapatmak yoklamayı kesinleştirmez.</p>
        <div><button class="btn small" data-qr="open">${icon('qr-code',18)} Yoklama aç</button></div></div>`}
    <div class="between"><h3>Katılımcılar</h3><span class="badge">${attended} / ${roster.length} katıldı</span></div>
    <div class="between lr-roll-help">${editable?'<p class="muted fine">Katılım durumunu düzenlemek için bir katılımcı seç.</p>':''}
      <button class="arrow" data-reload>${icon('refresh-cw',16)} Listeyi yenile</button></div>
    <div class="lr-register">${roster.map(p=>`<button data-roll="${p.id}" ${editable?'':'disabled'}>
        ${photo(p)} <span>${esc(p.name)}</span><strong>${statusLabel[p.status]||'Kayıt yok'}</strong>${editable?icon('pencil',17):''}
      </button>`).join('')||'<p class="muted section">Kayıtlı katılımcı yok.</p>'}</div>
    ${editable&&!l.finalized&&roster.length?`<button class="btn small" data-finalize>Yoklamayı kesinleştir</button>`:''}
    <details class="lr-audit"><summary>Değişiklik geçmişi (${history.length})</summary>
      ${history.map(r=>`<p><b>${esc(r.name)}</b> · ${statusLabel[r.previous]||'Kayıt yok'} → ${statusLabel[r.status]}
        <small>${esc(r.actor)} · ${clock(r.createdAt)} · ${esc(r.reason)}</small></p>`).join('')||'<p>Henüz kayıt girilmedi.</p>'}
    </details>
  </div>`
}
const tabs={roll:'Yoklama',material:'Ders içeriği',questions:'Sorular',feedback:'Geri bildirim'}
function content(l,teaching,tab) {
  if(tab==='roll'&&teaching)return roll(l)
  if(tab==='questions')return questions(teaching)
  if(tab==='feedback')return feedback(teaching)
  return materials(teaching)
}
function workshop(l,route) {
  const guest=route==='program',teaching=staffMode(route)
  const options=Object.keys(tabs).filter(key=>teaching||key!=='roll')
  const chosen=options.includes(viewState().lessonTab)?viewState().lessonTab:options[0]
  const nav=guest?back('program/'+l.day,stamp(l.day)+' programı')
    :route==='yonetim'?back('yonetim/egitimler','Eğitim planı'):back(route,teaching?'Atölyelerim':'Eğitimlerim')
  const action=role()==='katilimci'?{path:'egitimler/'+l.id,label:'Ders içeriğine git'}
    :l.assigned&&['egitmen','yardimci'].includes(role())?{path:'egitmen/'+l.id,label:'Atölyeyi yönet'}
    :['yonetici','organizator'].includes(role())?{path:'yonetim/egitimler/'+l.id,label:'Atölyeyi yönet'}:registration()
  const team=l.staff.map(person=>`<span class="lr-person">${photo(person)}
     <span><strong>${esc(person.name)}</strong><small>${person.role==='egitmen'?'Eğitmen':'Yardımcı eğitmen'}</small></span></span>`).join('')
  return page({title:esc(l.title),eyebrow:meta(l),description:guest?'':esc(l.description)},
    `<div class="lr-detail-nav">${nav}
      ${!guest&&!teaching?`<a href="#/yoklama/${l.id}" class="${l.open&&!l.status?'btn small':'arrow'}">
        ${icon('scan-line',18)} ${l.open&&!l.status?'Yoklamaya katıl':'Yoklama durumu'}</a>`:''}</div>
    <div class="lr-layout"><div>${guest?`<article class="lr-copy"><span class="eyebrow">Atölye hakkında</span>
      <p class="lead">${esc(l.description)}</p><div class="row">
      ${writable()||session.user?`<a href="#/${action.path}" class="btn sun">${action.label} ${icon('arrow-right',18)}</a>`:''}
      <button class="btn line" data-calendar>${icon('calendar-plus',17)} Takvime ekle</button></div></article>`:
      `<div class="tabs lr-tabs" role="group" aria-label="Atölye işlemleri">${options.map(key=>`<button
        class="${key===chosen?'active':''}" data-view="${key}" aria-pressed="${key===chosen}">${tabs[key]}</button>`).join('')}</div>
      <div data-content>${content(l,teaching,chosen)}</div>`}
    </div><aside class="paper lr-side">${strip(artwork[data.lessons.indexOf(l)%artwork.length])}
      <span class="eyebrow">Eğitim ekibi</span>${team||'<p>Eğitmen ataması bekleniyor.</p>'}
      <div class="lr-meta">${icon('map-pin',18)} ${esc(l.room)}</div>
      ${guest?'':sideLink('program/'+l.day,stamp(l.day)+' programı','calendar-days')}
    </aside></div>`)
}

export function render(route,parts) {
  const id=itemId(route,parts),l=data.lessons.find(row=>row.id===id)
  if(isCalendar(route,id))return schedule(route,parts,data)
  if(id&&!l)return page({title:'Atölye bulunamadı'},back('program','Programa dön'))
  if(route==='yoklama')return attendance(l,parts[2])
  return l?workshop(l,route):workshopList(staffMode(route))
}
function saveAs(filename,body,mime='text/plain') {
  const anchor=document.createElement('a')
  const url=URL.createObjectURL(new Blob([body],{type:mime+';charset=utf-8'}))
  anchor.href=url
  anchor.download=filename
  anchor.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function calendar(l) {
  const start=Date.parse(l.day+'T'+l.time+':00+03:00')
  const iso=ms=>new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g,'')
  const field=s=>s.replace(/[\\,;]/g,c=>'\\'+c).replace(/\r?\n/g,'\\n')
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//BAUN//Jam Adasi//TR','BEGIN:VEVENT',
    'UID:atolye-'+l.id+'@jamadasi.local','DTSTAMP:'+iso(Date.now()),'DTSTART:'+iso(start),
    'DTEND:'+iso(start+l.minutes*60000),'SUMMARY:'+field(l.title),'LOCATION:'+field(l.room),
    'END:VEVENT','END:VCALENDAR','']
  saveAs('atolye-'+l.id+'.ics',lines.join('\r\n'),'text/calendar')
}
function changeAttendance(l,person) {
  const popup=dialog(person?'Katılımı düzenle':'Yoklamayı kesinleştir',`<form class="lr-form">
    ${person?`<h3>${esc(person.name)}</h3><label class="field">Katılım durumu<select name="status" required>
      <option value="">Durum seç</option>${Object.entries(statusLabel).map(([key,label])=>
        `<option value="${key}" ${person.status===key?'disabled':''}>${label}</option>`).join('')}</select></label>
      <label class="field">Gerekçe<textarea required name="reason" minlength="3" maxlength="250" rows="3"></textarea></label>`:
      `<p>${esc(l.title)} yoklaması kapanacak. Kaydı olmayan ${detail.roster.filter(p=>!p.status).length} kişi mazeretsiz sayılacak.
      Daha sonra yalnızca gerekçeli düzeltme yapılabilir.</p>`}
    ${formError}<div class="row"><button class="btn">${person?'Kaydet':'Kesinleştir'}</button>
    <button class="btn line" type="button" data-cancel>Vazgeç</button></div>
  </form>`)
  popup.querySelector('[data-cancel]').onclick=()=>popup.close()
  popup.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    send(e.target,async fields=>{
      if(person)await api(endpoint(l.id)+'/attendance',{...fields,id:person.id,previous:person.status})
      else await api(endpoint(l.id)+'/finalize',{})
      popup.close()
      refresh()
      toast(person?'Katılım güncellendi.':'Yoklama kesinleşti.')
    })
  }
}

async function send(form,execute) {
  const button=form.querySelector('button:not([type=button])'),error=form.querySelector('[role=alert]')
  button.disabled=true
  error.hidden=true
  try {await execute(Object.fromEntries(new FormData(form)))}
  catch(e){error.textContent=e.message;error.hidden=false}
  finally {button.disabled=false}
}
const success={material:'Materyal paylaşıldı.',feedback:'Değerlendirmen kaydedildi.',question:'Sorun gönderildi.',answer:'Yanıt kaydedildi.'}
async function sendForm(form,l) {
  const action=form.dataset.action
  const target=endpoint(l?.id||Number(form.dataset.lesson))+'/'+action
  await send(form,async raw=>{
    if(action==='check-in'){
      await api(target,{code:raw.code})
      go('yoklama/'+form.dataset.lesson)
      toast('Katılımın kaydedildi.')
      return
    }
    const fields={body:raw.body.trim()}
    if(action==='material'){
      fields.title=raw.title.trim()
      if(raw.kind!=='auto')fields.kind=raw.kind
      if(raw.kind==='source'&&fields.body)fields.body=raw.body
      if(raw.url.trim())fields.url=raw.url.trim()
      if(['slides','pdf','video'].includes(raw.kind)&&!fields.url&&!raw.file?.name)throw new Error('Bu materyal için bir bağlantı veya dosya ekle.')
      if(raw.file?.name) {
        const accept=form.elements.file.accept.split(',')
        if(!accept.some(ext=>raw.file.name.toLowerCase().endsWith(ext)))throw new Error('Materyal türüne uygun bir dosya seç.')
        const limit=/\.(mp4|webm)$/i.test(raw.file.name)?40:10
        if(raw.file.size>limit*1024**2)throw new Error(`Dosya en fazla ${limit} MB olabilir.`)
        const bar=form.querySelector('progress')
        bar.hidden=false
        fields.fileId=await upload(raw.file,'material',n=>{bar.value=n})
      }
      if(!fields.url&&!fields.fileId&&!fields.body)throw new Error('Ders notu, bağlantı veya dosya ekle.')
    }
    if(action==='feedback')fields.rating=Number(raw.rating)
    if(action==='answer')fields.id=Number(form.dataset.id)
    await api(target,fields)
    if(!form.isConnected)return
    refresh()
    toast(success[action])
  })
}

export function mount(root,route,parts) {
  const id=itemId(route,parts)
  if(isCalendar(route,id))return mountSchedule(root,route,parts,data)
  const l=data.lessons.find(row=>row.id===id)
  const host=root.querySelector('.lr')
  const panel=host.querySelector('[data-content]')
  let projection
  const tick=()=>{
    const counter=host.querySelector('[data-seconds]')
    if(!counter)return
    const seconds=remaining(Number(counter.dataset.seconds))
    counter.textContent=seconds
    if(projection?.open)projection.querySelector('[data-left]').textContent=seconds
    if(!seconds){
      counter.removeAttribute('data-seconds')
      projection?.close()
      refresh()
    }
  }
  const timer=window.setInterval(tick,1000)
  host.addEventListener('change',({target})=>{
    if(target.matches('[data-action=material] [name=kind]'))configureMaterial(target.form)
    if(target.matches('.lr-upload input'))target.parentElement.querySelector('[data-filename]').textContent=target.files[0]?.name||'Dosya seç'
  })
  host.addEventListener('click',async e=>{
    const button=e.target.closest('button')
    if(!button)return
    const d=button.dataset
    if('view' in d){
      keepView({lessonTab:d.view})
      panel.innerHTML=content(l,staffMode(route),d.view)
      host.querySelectorAll('[data-view]').forEach(b=>{
        b.classList.toggle('active',b===button)
        b.setAttribute('aria-pressed',String(b===button))
      })
    }else if('calendar' in d)calendar(l)
    else if('notes' in d){
      const m=detail.materials.find(m=>m.id===Number(d.notes))
      if(m.kind==='source')saveAs('kaynak-kodu-'+m.id+'.txt',m.body)
      else saveAs('ders-notu-'+m.id+'.txt',l.title+'\n'+m.title+'\n\n'+m.body)
    }else if('enlarge' in d){
      projection=dialog(l.title,`<div class="lr-projection">
        <img src="${esc(detail.qr.image)}" alt="Atölye yoklaması için QR kod">
        <strong>${esc(detail.qr.code)}</strong>
        <p>Geçerlilik süresi <b data-left>${remaining(detail.qr.expiresAt)}</b> sn</p>
      </div>`)
      projection.classList.add('lr-projector')
    }else if('qr' in d){
      button.disabled=true
      try {
        await api(endpoint(l.id)+'/qr',{open:d.qr==='open'})
        refresh()
      }finally{button.disabled=false}
    }else if('roll' in d)changeAttendance(l,detail.roster.find(p=>p.id===Number(d.roll)))
    else if('finalize' in d)changeAttendance(l)
    else if('reload' in d)refresh()
  })
  host.addEventListener('submit',e=>{e.preventDefault();sendForm(e.target,l)})
  return ()=>{clearInterval(timer);projection?.close()}
}
