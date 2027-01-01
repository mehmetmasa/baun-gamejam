import {banner, icon, esc, toast, dialog, refresh, role, registration} from '../core.js'
import {api, session, upload, download} from '../client.js'
import {adminView, mountAdmin} from './team-admin.js'

const trDate = new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',day:'numeric', month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})
const date = ms=>trDate.format(ms)
const avatar = (person,size=40)=>`<img class="tz-face" width="${size}" height="${size}" src="assets/avatar-${person.avatar}.webp" alt="">`
const mutable = ()=>session.event.state!=='archived'
const link = (path,label,cls='arrow')=>`<a class="${cls}" href="#/${path}">${esc(label)} ${icon('arrow-right',18)}</a>`
const button = (key,label,symbol,cls='btn small')=>mutable()
  ? `<button type="button" class="${cls}" data-add="${key}">${icon(symbol,17)} ${label}</button>` : ''
const empty = (title,details)=>`<div class="tz-empty"><img src="assets/kare-2.webp" alt=""><div><h3>${title}</h3><p>${details}</p></div></div>`
const requestPath = {jam:'/jam',takim:'/teams',egitmen:'/teams/support',yonetim:'/teams/admin'}
let data, loadedAt, loadId=0
export async function load(route) {
  const request=++loadId
  const result=await api(requestPath[route])
  if(request===loadId) {
    data=result
    loadedAt=performance.now()
  }
}

function edit(title,fields,label,save) {
  const modal=dialog(title,`<form class="tz-modal stack">
    ${fields}
    <p role="alert" hidden tabindex="-1"></p>
    <div class="row"><button type="submit" class="btn sun">${label}${icon('check',17)}</button>
    <button type="button" class="btn line" data-back>Vazgeç</button></div>
  </form>`)
  const form=modal.querySelector('form')
  const error=form.querySelector('[role=alert]')
  const submit=form.querySelector('[type=submit]')
  form.querySelector('[data-back]').onclick=()=>modal.close()
  form.addEventListener('input',e=>e.target.setCustomValidity(''))
  form.onsubmit=async e=>{
    e.preventDefault()
    if(submit.disabled) return
    for(const input of form.querySelectorAll('[required]')) {
      if(!input.value.trim()) {input.setCustomValidity('Bu alanı doldur.');input.reportValidity();return}
    }
    error.hidden=true
    submit.disabled=true
    try {
      await save(new FormData(form),form)
      modal.close()
      refresh()
      toast('Değişiklikler kaydedildi.')
    } catch (issue) {
      error.textContent=issue.message
      error.hidden=false
      error.focus()
    } finally {submit.disabled=false}
  }
  return form
}

function supportCards(instructor=false) {
  return data.requests.map(item=>`<article class="tz-support">
    <div class="between"><small class="muted">${esc(item.team)} · ${esc(item.author)} · ${date(item.created_at)}</small>
      <span class="badge ${item.reply?'':'gold'}">${item.reply?'Yanıtlandı':'Yanıt bekliyor'}</span></div>
    <h3>${esc(item.title)}</h3><p>${esc(item.text)}</p>
    ${item.reply?`<blockquote><b>${esc(item.responder)} · ${date(item.replied_at)}</b><br>${esc(item.reply)}</blockquote>`:
      instructor && mutable()?`<button class="btn small" data-reply="${item.id}">Yanıt yaz ${icon('reply',17)}</button>`:''}
  </article>`).join('')
}
function supportPage() {
  const count=data.requests.filter(r=>!r.reply).length
  return banner({eyebrow:esc(session.event.name),title:'Takım desteği',description: count?count+' talep yanıt bekliyor.':'Bekleyen talep yok.',
    actions:link('egitmen','Atölyelerime dön','btn line')})+`<div class="wrap section tz-requests">
      ${supportCards(true)||empty('Talep yok','Takımların açtığı talepler ve önceki yanıtlar burada görünür.')}
    </div>`
}

function taskBoard() {
  const {tasks,members}=data, done=tasks.filter(t=>t.done).length
  return `<div class="tz-actions"><div class="tz-progress"><span>${done} / ${tasks.length} görev tamamlandı</span>
      <progress aria-label="Görevler" value="${done}" max="${tasks.length||1}"></progress></div>
      ${button('task','Görev ekle','plus')}</div>
    ${tasks.length?`<ul class="tz-tasks">${tasks.map(task=>{
      const owner=members.find(person=>person.id===task.member)
      return `<li><label><input type="checkbox" data-task="${task.id}" ${task.done?'checked':''} ${mutable()?'':'disabled'}>
        <span>${esc(task.title)}</span></label>
        <span class="tz-owner" title="${esc(owner?.name||'Atanmadı')}">${owner?avatar(owner,31):icon('user-round',18)}
          <span>${esc(owner?.name.split(' ')[0]||'Atanmadı')}</span></span>
        ${mutable()?`<button type="button" data-edit="${task.id}" aria-label="${esc(task.title)} görevini düzenle">${icon('pencil',16)}</button>`:''}</li>`
    }).join('')}</ul>`:'<p class="muted">Henüz görev yok.</p>'}`
}
function journal() {
  return `<div class="tz-actions"><h2 class="eyebrow">Geliştirme günlüğü</h2>${button('log','Not yaz','notebook-pen')}</div>
    ${data.log.length?`<ol class="tz-log">${data.log.map(entry=>`<li>${avatar(entry)}<div>
      <div class="between"><strong>${esc(entry.name)}</strong><small class="muted">${date(entry.created_at)}</small></div>
      <p>${esc(entry.text)}</p></div></li>`).join('')}</ol>`:'<p class="muted">Henüz günlük kaydı yok.</p>'}`
}
function support() {
  return `<div class="tz-actions"><h2 class="eyebrow">Eğitmen desteği</h2>${button('support','Talep aç','plus')}</div>
    ${supportCards()||empty('Eğitmenin burada','Bir oyun mekaniğinde takıldıysan ya da tasarımınla ilgili bir sorun varsa eğitmenine yaz.')}`
}
function project() {
  const {team,submission,equipment}=data
  return `<aside class="tz-project">
    <div class="tz-photo"><img class="${team.logo?'tz-logo':''}" src="${team.logo?esc(download(team.logo)):'assets/yelken.webp'}" alt="">
      <span>${icon('sailboat',16)} ${esc(team.name)}</span></div>
    <div class="tz-note">
      ${team.bio?`<p class="muted">${esc(team.bio)}</p>`:''}
      ${team.repo?`<a href="${esc(team.repo)}" class="arrow" target="_blank" rel="noopener noreferrer">GitHub deposu ${icon('arrow-up-right',17)}</a>`:''}
      ${button('profile','Takım profilini düzenle','pencil','arrow')}
      <div class="tz-divider"></div>
      <p class="eyebrow">Oyun teslimi</p>
      ${submission?`<h3>${esc(submission.title)}</h3><p class="muted">Sürüm ${submission.version} · ${submission.final?'Kesinleşti':'Teslim edildi'}</p>`:'<p class="muted">Henüz bir sürüm teslim edilmedi.</p>'}
      <p class="muted">Son teslim ${date(data.end)}</p>
      ${link('teslim',submission?'Sürümleri incele':'Teslim sayfası')}
      ${equipment.length?`<div class="tz-divider"></div><h3 class="eyebrow">Çalışma alanı ve ekipman</h3>
        ${equipment.map(item=>`<p class="muted"><b>${esc(item.name)}</b> · ${item.qty} ${item.kind==='workspace'?'kişilik':'adet'}<br>${esc(item.location)}</p>`).join('')}`:''}
    </div></aside>`
}
function teamPage(parts) {
  const {team,members}=data
  const actions=link('jam','Game Jam alanı','btn sun')
  if(!team) return banner({title:'Takımım',eyebrow:esc(session.event.name),description:'Şu anda bir takıma atanmadın.',actions})+
    `<div class="wrap section">${empty('Fikir kartını keşfet','Takımlar açıklandığında üyeler, görev dağılımı ve geliştirme günlüğü burada olacak.')}</div>`
  const tabs=[['gorevler','Görevler',taskBoard],['gunluk','Günlük',journal],['destek','Destek',support]]
  const active=tabs.find(([id])=>id===parts[1])||tabs[0]
  return banner({title:esc(team.name)+' takımı',eyebrow:'Takımım · '+esc(session.event.name),
    description:mutable()?'Görevleri paylaş, günlüğe not ekle veya eğitmenden destek iste.':'Arşivdeki takım çalışmaları.', actions})+
    `<div class="wrap section tz-team">
      <div class="tz-members" role="group" aria-label="Takım üyeleri">${members.map(member=>`<div>
        ${avatar(member,64)}<div><strong>${esc(member.name)}</strong>
        <span class="muted">${member.track==='designer'?'Tasarımcı':'Programcı'}${member.id===session.user.id?' · Sen':''}</span></div></div>`).join('')}</div>
      <div class="tz-split"><section class="tz-board" aria-label="Takım çalışması">
        <nav class="tabs tz-tabs" aria-label="Çalışma alanı">${tabs.map(([id,label])=>
          `<a href="#/takim/${id}" ${active[0]===id?'class="active" aria-current="page"':''}>${label}</a>`).join('')}</nav>
        <div class="tz-list">${active[2]()}</div></section>${project()}</div>
    </div>`
}

function editProfile(team) {
  const profile=edit('Takım profili',`<label class="field">Takım adı<input required maxlength="50" name="name" value="${esc(team.name)}"></label>
    <label class="field">Kısa tanıtım<textarea name="bio" maxlength="500" rows="3">${esc(team.bio)}</textarea></label>
    <label class="field">GitHub deposu<input type="url" name="repo" value="${esc(team.repo)}" placeholder="https://github.com/takim/oyun" maxlength="180"></label>
    <label class="field">Takım logosu
      <span class="fine muted">JPG, PNG veya WebP, en fazla 10 MB</span>
      <span class="tz-file">${icon('upload',18)}<span data-filename>Logo seç</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" name="logo">
      </span>
    </label>
    ${team.logo?'<label><input type="checkbox" name="remove"> Mevcut logoyu kaldır</label>':''}
    <progress aria-label="Logo yükleniyor" max="100" hidden></progress>`,'Kaydet',async (values,form)=>{
      const file=values.get('logo')
      let logo=values.has('remove')?'':team.logo
      if(file?.size) {
        const bar=form.querySelector('progress')
        bar.hidden=false
        logo=await upload(file,'image',n=>{bar.value=n})
      }
      await api('/teams/profile',{teamId:team.id,name:values.get('name'),bio:values.get('bio'),repo:values.get('repo'),logo})
    })
  const logo=profile.elements.namedItem('logo')
  logo.onchange=()=>profile.querySelector('[data-filename]').textContent=logo.files[0]?.name||'Logo seç'
}

function mountTeam(page) {
  if(!data.team || !mutable()) return
  const {team,tasks,members}=data
  const save=(path,payload)=>api('/teams/'+path,{teamId:team.id,...payload})
  page.onchange=async e=>{
    const input=e.target.closest('[data-task]')
    if(!input) return
    const task=tasks.find(t=>t.id===Number(input.dataset.task))
    input.disabled=true
    try {
      await save('task',{...task,done:input.checked})
      task.done=input.checked
      const done=tasks.filter(t=>t.done).length
      page.querySelector('progress').value=done
      page.querySelector('.tz-progress span').textContent=done+' / '+tasks.length+' görev tamamlandı'
    } catch(issue) {
      input.checked=!input.checked
      toast(issue.message)
    } finally {input.disabled=false}
  }
  page.onclick=e=>{
    const b=e.target.closest('button')
    if(!b) return
    if(b.dataset.add==='profile') return editProfile(team)
    if(b.dataset.add==='task'||b.dataset.edit) {
      const t=tasks.find(task=>task.id===Number(b.dataset.edit))
      edit(t?'Görevi düzenle':'Yeni görev',`<label class="field">Görev<input required maxlength="120" name="title" value="${esc(t?.title)}" placeholder="İlk bölümü test et"></label>
        <label class="field">Sorumlu<select name="member"><option value="">Atanmadı</option>${members.map(person=>
          `<option value="${person.id}" ${person.id===(t?t.member:session.user.id)?'selected':''}>${esc(person.name)}</option>`).join('')}</select></label>`,
        t?'Kaydet':'Görev ekle',values=>save('task',{id:t?.id,title:values.get('title'),member:Number(values.get('member'))||null,done:!!t?.done}))
    } else if(b.dataset.add==='log') {
      edit('Günlüğe not ekle','<label class="field">Bugün neler yaptın?<textarea required maxlength="1000" name="text" rows="5"></textarea></label>',
        'Notu ekle',values=>save('log',{text:values.get('text')}))
    } else if(b.dataset.add==='support') {
      edit('Destek talebi',`<label class="field">Konu<input name="title" required maxlength="100"></label>
        <label class="field">Nasıl yardımcı olabiliriz?<textarea name="text" rows="5" maxlength="1000" required></textarea></label>`,
        'Talep oluştur',values=>save('support',{title:values.get('title'),text:values.get('text')}))
    }
  }
}

const now = ()=>data.now+performance.now()-loadedAt
const waiting = ()=>now()<data.start
const boatX = ()=>Math.round(51+201*Math.max(0,Math.min(1,(now()-data.start)/(data.end-data.start))))
function clock(target) {
  const seconds=Math.max(0,Math.ceil((target-now())/1000))
  const days=Math.floor(seconds/86400)
  const digits=[Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0'))
  return (days?days+' g ':'')+digits.join(':')
}

function passage(open){
  const x=open?boatX():waiting()?51:252;
  return `<svg class="tz-passage" aria-hidden="true" viewBox="0 0 390 163" fill="none">
    <defs>
      <linearGradient id="tz-water" x2="0" y2="1">
        <stop stop-color="#219ba1"/><stop offset="1" stop-color="#085070" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="tz-ray"><stop stop-color="#fff5a9" stop-opacity="0"/><stop offset="1" stop-color="#ffeb90" stop-opacity=".67"/></linearGradient>
    </defs>
    <g fill="#fff3c9"><path d="M253 18a17 17 0 1 0 15 24 16 16 0 0 1-15-24Z"/>
      <path d="M112 20l2 7 6 2-6 2-2 7-2-7-7-2 7-2Zm87 32 1.5 5 5 2-5 1-1.5 5-2-5-5-1 5-2Z"/>
      <circle cx="87" cy="56" r="1.8"/><circle cx="152" cy="38" r="1.5"/><circle cx="49" cy="26" r="1.5"/><circle cx="285" cy="23" r="1.4"/>
    </g>
    <path d="M162 101q25-24 44-15c22-14 40-9 47-2 34-13 59-5 72 17" fill="#287884"/>
    <path d="M12 102q75-4 172-1t194-1l-9 63H36Z" fill="url(#tz-water)"/>
    <path d="M274 98q33-37 63-31 13-7 32 14l16 21-117 4Z" fill="#0b354b"/>
    <path d="m267 108 15-14 12 1 17-11 38-1 35 23-68 5Z" fill="#177677"/>
    <path d="m280 102 23-12 8 3 19-4 13 8 22-2 19 11-68 5Z" fill="#144356"/>
    <path d="M311 83l5-38 12 1 5 37Z" fill="#fbebbf"/>
    <path d="m319 83 2-38h7l5 38Z" fill="#e2af6c"/>
    <path d="M314 60h16l1 9h-18zm-2-11-1-4 22-1v5Zm0-14 10-10 10 10Z" fill="#ec6c44"/>
    <path d="M316 36h12v8h-12zm5 39h4v8h-4z" fill="#ffe480"/>
    <path d="m316 37-135-23-4 46 139-18Z" fill="url(#tz-ray)"/>
    <path d="M357 87q-16-2-5-40 16 31 5 40Zm-58-2q-11-3-4-25 11 19 4 25Z" fill="#0c3049"/>
    <path d="M334 76h15v11h-15z" fill="#eab577"/><path d="m332 77 9-9 10 9Z" fill="#f27645"/>
    <path d="M33 112h55m42-4h39m50 6h13m40 9h29m-1 6h19m-211 10h34m78-4h22" stroke="#78d3c4" stroke-width="2" stroke-linecap="round"/>
    <path d="M60 118Q168 134 268 116" stroke="#fddc87" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>
    <g data-sail transform="translate(${x} 117)"><g class="tz-boat">
      <path d="M-1-57v46" stroke="#f9d68b" stroke-width="2"/>
      <path d="m-2-56-15 4 15 4Z" fill="#ec7152"/>
      <path d="M-4-43Q-20-26-26-12l22-2Z" fill="#ffcc5d"/>
      <path d="M2-49q21 19 19 34L2-13Z" fill="#fff3d4"/>
      <path d="m-25-10 53-2-10 11h-36Z" fill="#f4794f"/>
      <path d="M-23-9 26-11M-25 1h45m-26 5H8" stroke="#fff0bd" stroke-width="2" stroke-linecap="round"/>
    </g></g>
  </svg>`;
}

function swatches(colors) {
  return colors.length ? `<div class="tz-swatches">${colors.map(color=>`<span>
    <i style="--swatch:${esc(color)}"></i>${esc(color.toUpperCase())}</span>`).join('')}</div>` : ''
}
function ideaCard(index) {
  const {name,card,draft,id}=data.people[index]
  const scene=['kiyi','yelken','fener','degirmen'][index%4]
  const editable=mutable() && id===session.user.id && now()<data.ideaDeadline
  const body=!card?`<h3>${editable?(draft?'Kartını tamamla':'İlk fikrini ekle'):'Kart boş'}</h3>
      <p>${editable?(draft?'Kart alanları güncellendi. Eksik yanıtlarını ekleyip kartını yeniden kaydet.':'Kartını doldurup son tarihe kadar değiştirebilirsin.'):'Henüz tamamlanmış bir kart yok.'}</p>`:
    `${card.concepts.length?`<h3>${card.concepts.map(esc).join(' <i>&amp;</i> ')}</h3>`:''}
      ${card.sentences.map(text=>`<p>“${esc(text)}”</p>`).join('')}
      ${swatches(card.colors)}
      ${data.prompts.map(p=>`<section class="tz-answer"><h4>${esc(p.label)}</h4>
        ${p.kind==='color'?swatches(card.answers[p.id]):card.answers[p.id].map(value=>`<p>${esc(value)}</p>`).join('')}</section>`).join('')}`
  return `<article class="tz-card">
    <div class="tz-scene"><img src="assets/${scene}.webp" alt=""></div>
    <div class="tz-card-body">
      <span class="eyebrow">Fikir kartı · ${String(index+1).padStart(2,'0')}</span>
      ${body}
      <div class="tz-credit"><b>${esc(name)}</b>${editable?button('idea',card?'Düzenle':draft?'Tamamla':'Kart oluştur','pencil','arrow'):''}</div>
    </div>
  </article>`
}
function ideaDeck() {
  const fields=[[data.concepts,'kavram'],[data.colors,'renk'],[data.sentences,'cümle'],...data.prompts.map(p=>[p.count,p.label.toLocaleLowerCase('tr-TR')])]
    .filter(([n])=>n).map(([n,label])=>n+' '+esc(label)).join(', ')
  return `<div class="tz-ideas">
    <div class="tz-intro">
      <p class="eyebrow">${icon('palette',20)} ${esc(data.team||'İlham defterim')}</p>
      <h2>Fikir kartları</h2>
      <p class="lead">${fields}. ${data.team?'Kartları yalnızca takımın görebilir.':'Takımlar oluşana kadar kartını yalnızca sen görebilirsin.'}</p>
      <p class="fine muted">${now()<data.ideaDeadline?'Son düzenleme tarihi ':'Düzenleme süresi doldu · '}${date(data.ideaDeadline)}</p>
      <div class="tz-people" role="group" aria-label="Fikir kartını seç">
        ${data.people.map((person,i)=>`<button data-person="${i}" aria-label="${esc(person.name)}" aria-pressed="${!i}">${avatar(person,62)}
          <span>${person.id===session.user.id?'Sen':esc(person.name.split(' ')[0])}</span></button>`).join('')}
      </div>
    </div>
    <div class="tz-cards" aria-live="polite">${ideaCard(0)}</div>
    ${link('takim','Takım alanına dön')}
  </div>`
}

function competition() {
  return `<div class="tz-overview">
    <section><h2>Yarışma programı</h2>
      <ol>${[[data.start,'Tema açıklanıyor','Yarışmanın teması bu sayfada açılır. Takımınla birlikte ilk fikrini geliştir.'],
        [data.end,'Teslimler kapanıyor','Takım adına son sürümü teslim et ve jüriye sunulacak oyunu kesinleştir.']]
        .map(([time,title,body])=>`<li><div>${date(time)}</div><div><h3>${title}</h3><p>${body}</p></div></li>`).join('')}</ol>
      ${link('program','Tüm kamp programı')}
    </section>
    <aside><h2>Yarışma kuralları</h2>
      <p>Her takımda ${data.programmers} programcı ve ${data.designers} tasarımcı yer alır.</p>
      ${session.config.rules?`<p class="tz-rules">${esc(session.config.rules)}</p>`:''}
      ${link('sss/jam','Game Jam hakkında sorular')}
    </aside>
  </div>`
}
function jamPage() {
  const open=!waiting() && now()<data.end
  const target=waiting()?data.start:data.end
  const manager=['organizator','yonetici'].includes(role())
  const action=manager?{path:'yonetim/takimlar',label:'Takımları yönet'}:data.people.length
    ?(open&&data.team&&session.event.phase==='jam'?{path:'teslim',label:'Oyun teslimi'}:{path:'takim',label:'Takımım'})
    :session.event.phase==='application'?registration():{path:'oyunlar',label:'Oyunları incele'}
  const title=waiting()?'Game Jam':data.theme||'Game Jam'
  const description=waiting()?'Yarışma teması '+date(data.start)+' tarihinde burada açıklanacak.':
    !open?'Teslim süresi sona erdi.':data.theme?'Temayı takımınla yorumla, fikrini oynanabilir bir oyuna dönüştür.':'Yarışma başladı. Tema henüz belirlenmedi.'
  const showClock=session.config.countdown && (waiting()||open)
  return banner({title:esc(title),eyebrow:esc(session.event.name)+(data.theme?' · Yarışma teması':' · Oyun maratonu'),
    description,actions:link(action.path,action.label,'btn sun')})+
    `<div class="section wrap tz-jam">
      <section class="tz-ticket">
        <div class="tz-display"><span class="eyebrow">${showClock?(open?'Teslime kalan süre':'Başlangıca kalan süre'):'Tema açıklanışı'}</span>
          ${showClock?`<span class="tz-clock" data-countdown="${target}" role="timer">${clock(target)}</span>`:`<strong>${date(data.start)}</strong>`}
        </div>
        ${passage(open)}
        <div class="tz-cut"><span class="eyebrow">Son teslim</span><strong>${date(data.end)}</strong></div>
      </section>
      ${data.people.length?ideaDeck():''}
      ${competition()}
    </div>`
}

function editIdea() {
  const card=data.people[0].card ?? data.people[0].draft
  const group=(key,label,type,amount=data[key],custom=false)=>Array.from({length:amount},(_,i)=>{
    const saved=custom?card?.answers:card
    const value=esc(saved?.[key]?.[i]??(type==='color'?'#176C84':''))
    const attrs=`required name="${key}" ${custom?'data-prompt-value':''}`
    return `<label class="field">${i+1}. ${esc(label.toLocaleLowerCase('tr-TR'))}${type==='sentence'?
      `<textarea ${attrs} rows="3" maxlength="200">${value}</textarea>`:
      `<input ${attrs} type="${type}" maxlength="40" value="${value}">`}</label>`
  }).join('')
  const prompts=data.prompts
  edit('Fikir kartım',`<p class="muted fine">Son düzenleme tarihi ${date(data.ideaDeadline)}</p>
    ${data.concepts+data.colors?`<div class="tz-pairs">${group('concepts','kavram','text')}${group('colors','renk','color')}</div>`:''}
    ${group('sentences','cümle','sentence')}
    ${prompts.map(p=>`<div class="${p.kind==='sentence'||p.count===1?'stack':'tz-pairs'}">${group(p.id,p.label,p.kind,p.count,true)}</div>`).join('')}`,'Kartı kaydet',values=>api('/jam/card',{
      concepts:values.getAll('concepts'),colors:values.getAll('colors'),sentences:values.getAll('sentences'),
      ...(prompts.length ? {answers:Object.fromEntries(prompts.map(p=>[p.id,values.getAll(p.id)]))} : {})
    }))
}

function mountJam(page) {
  const cards=page.querySelector('.tz-cards')
  if(cards) {
    const selectors=[...page.querySelectorAll('[data-person]')]
    let current=0,touch
    function choose(index,focus=false) {
      current=(index+selectors.length)%selectors.length
      selectors.forEach((item,i)=>item.setAttribute('aria-pressed',String(i===current)))
      if(focus) selectors[current].focus()
      cards.innerHTML=ideaCard(current)
    }
    cards.ontouchstart=e=>{touch=e.touches.length===1?e.touches[0]:null}
    cards.ontouchcancel=()=>{touch=null}
    cards.ontouchend=e=>{
      if(!touch)return
      const dx=e.changedTouches[0].clientX-touch.clientX, dy=e.changedTouches[0].clientY-touch.clientY
      touch=null
      if(Math.abs(dx)>=55&&Math.abs(dx)>Math.abs(dy)*1.5)choose(current+(dx<0?1:-1))
    }
    selectors.forEach((btn,i)=>{
      btn.onclick=()=>choose(i)
      btn.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight'].includes(e.key))return
        e.preventDefault()
        choose(i+(e.key==='ArrowRight'?1:-1),true)
      }
    })
    cards.onclick=e=>{if(e.target.closest('[data-add=idea]'))editIdea()}
  }
  const clockElement=page.querySelector('[data-countdown]')
  const transition=[data.start,data.end,data.ideaDeadline].filter(ms=>ms>now()).sort((a,b)=>a-b)[0]
  if(!transition)return
  const timer=setInterval(()=>{
    if(now()>=transition) {
      clearInterval(timer)
      refresh()
      return
    }
    if(clockElement)clockElement.textContent=clock(Number(clockElement.dataset.countdown))
    page.querySelector('[data-sail]')?.setAttribute('transform','translate('+boatX()+' 117)')
  },1000)
  return ()=>clearInterval(timer)
}

export function render(route,parts) {
  if(route==='yonetim')return adminView(data)
  return '<div class="tz">'+(route==='takim'?teamPage(parts):route==='egitmen'?supportPage():jamPage())+'</div>'
}

export function mount(root,route) {
  if(route==='yonetim')return mountAdmin(root,data)
  if(route==='jam')return mountJam(root)
  if(route==='takim')return mountTeam(root)
  if(route==='egitmen')root.querySelectorAll('[data-reply]').forEach(button=>{
    button.onclick=()=>edit('Destek talebini yanıtla','<label class="field">Yanıtın<textarea name="text" required maxlength="1500" rows="5"></textarea></label>',
      'Yanıtı gönder',values=>api('/teams/reply',{id:Number(button.dataset.reply),text:values.get('text')}))
  })
}
