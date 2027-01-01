import { banner, icon, stamp, esc, read, save, toast, dialog, refresh } from '../core.js'

const sections = [
  ['', 'Genel bakış', 'compass'], ['basvurular', 'Başvurular', 'inbox'],
  ['puanlama', 'Seçim ölçütleri', 'sliders-horizontal'], ['takimlar', 'Takımlar', 'users'],
  ['teslimler', 'Jam ve teslimler', 'flag'], ['oduller', 'Jüri ve ödüller', 'trophy'],
  ['raporlar', 'Raporlar', 'chart-no-axes-combined']
]
const system = [['', 'Etkinlikler', 'calendar-days'], ['kullanicilar', 'Kullanıcılar', 'contact-round']]
const ops = [['ayarlar', 'Etkinlik ayarları', 'settings-2'], ['gorevler', 'Görevler', 'list-checks'],
  ['butce', 'Bütçe', 'wallet'], ['kaynaklar', 'Kaynaklar', 'package-open'],
  ['duyurular', 'Duyurular', 'megaphone'], ['belgeler', 'Belgeler', 'scroll-text']]
const tracks = ['Programlama', 'Oyun tasarımı']
const states = {sent:'İncelemede', invited:'Davet edildi', accepted:'Kesin kayıt', waitlist:'Yedek', declined:'Vazgeçti', rejected:'Olumsuz'}
const games = {kiyi:'Kıyı Çizgisi', fener:'Gece Feneri', ruzgari:'Rüzgârı Yakala'}
const judges = ['Nehir Kurt', 'Bora Altan', 'Işıl Mutlu']
const names = ['Poyraz', 'Mavi Saat', 'İmbat']
const roles = ['Katılımcı','Eğitmen','Yardımcı','Jüri','Organizatör','Sistem yöneticisi']
const criteria = ['Motivasyon', 'Portfolyo', 'Deneyim']
const juryCriteria = ['Oynanış', 'Özgünlük', 'Temaya uyum', 'Sunum']
const labels = {published:'Yayında', draft:'Taslak', archived:'Arşivde'}
const e = x => esc(String(x ?? ''))
const date = x => new Date(x+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'short',year:'numeric'})
const amount = n => Number(n).toLocaleString('tr-TR') + ' ₺'
const btn = (act, label, id='', cls='btn small line') => `<button type="button" class="${cls}" data-adm="${act}" data-id="${e(id)}">${label}</button>`
const link = (path, label, cls='arrow') => `<a href="#/${path}" class="${cls}">${label} ${icon('arrow-up-right',16)}</a>`
const field = (label, html) => `<label class="field">${label}${html}</label>`
const input = (label, key, val='', type='text', attrs='') => field(label, `<input name="${key}" type="${type}" value="${e(val)}" required ${attrs}>`)
const options = (items, choice) => Object.entries(items).sort(([a],[b])=>Number(!!a)-Number(!!b)).map(([value,label])=>`<option value="${e(value)}" ${choice===value?'selected':''}>${e(label)}</option>`).join('')
const select = (label,key,items,choice) => field(label, `<select name="${key}">${options(items,choice)}</select>`)
const badge = (s,gold=false) => `<span class="badge ${gold?'gold':''}">${e(s)}</span>`
const settings = () => ({name:'Jam Adası', start:'2027-05-10', end:'2027-05-16', quota:80, ...read('eventSettings',{})})
const weights = () => read('admissionWeights',[40,35,25])
const juryWeights = () => read('juryWeights',[30,30,25,15])
const seats = arr => arr.filter(a=>['invited','accepted'].includes(a.status)).length
const inState = (arr,status) => arr.filter(a=>a.status===status)
const score = a => a.ratings ? Math.round(a.ratings.reduce((n,x,i)=>n+x*weights()[i],0)/100) : null
const approved = () => inState(applicants(),'accepted')
// The same little punched print marks events, teams and stops in the logbook.
function print(art, className = '') {
  return `<span aria-hidden="true" class="adm-print ${className}"><img src="assets/${art}.webp" alt=""></span>`
}
const section = (title,body,action='') => `<section class="adm-sheet"><header class="between"><h2>${title}</h2>${action}</header>${body}</section>`
const note = (label, text, ico='info') => `<div class="adm-note">${icon(ico)}<div><strong>${label}</strong><div class="fine">${text}</div></div></div>`
const meters = items => `<div class="adm-meters">${items.map(([x,y])=>`<div><strong>${e(x)}</strong><span>${e(y)}</span></div>`).join('')}</div>`
const face = a => a.avatar ? `<img class="adm-face" src="assets/avatar-${a.avatar}.webp" alt="">` :
  `<span class="adm-face">${e(a.name.trim().split(/ +/).slice(0,2).map(s=>s[0]).join('').toLocaleUpperCase('tr-TR'))}</span>`
const person = (a,sub) => `<div class="adm-person">${face(a)}<div><strong>${e(a.name)}</strong><div class="fine muted">${e(sub)}</div></div></div>`

function applicants(){
  const user = read('application', null)
  const sample = ['Deniz Kaya','Ege Akın','İdil Şen','Mert Yalçın','Leyla Deniz','Emir Efe','Oya Kara','Ali Keskin','Mira Koç','Kerem Ural','Ada Sezer','Aras Kılıç','Lale Duru','Barış Güneş','Buse Öz','Ceren Türk','Berk Koçak'].map((name,i)=>({
    id:'ADA-27-'+(101+i), name, track:tracks[i%4<2?0:1], avatar:i<4?i+1:null, university:i%3?'Balıkesir Üniversitesi':'Ege Üniversitesi',
    department:i%4<2?'Bilgisayar Mühendisliği':'Görsel İletişim Tasarımı', transcript:'Örnek öğrenci belgesi',
    motivation:i%4<2?'Takım içinde çalışarak oyun mekaniği geliştirmek ve ilk oyunumu yayımlamak istiyorum.':'Çizimlerimi etkileşimli bir dünyaya taşımayı ve bölüm tasarlamayı öğrenmek istiyorum.',
    status:i<12?'accepted':i===12?'invited':i<15?'waitlist':'sent',
    ratings:i<15?[97-i,99-i*2,91-i]:null, verified:i<15, team:i<12?Math.floor(i/4):null
  }))
  const rows = read('adminApplicants',sample)
  if (user) {
    const replacesDeniz = user.status==='accepted' && user.name.trim().toLocaleLowerCase('tr-TR')==='deniz kaya'
    if (replacesDeniz) rows[0]={...rows[0],...user,team:0,avatar:1}
    else rows.unshift(user)
  }
  return rows
}
function storeApplicants(rows){
  const user = read('application',null)
  const current = rows.find(a=>a.id===user?.id)
  if (current) save('application',current)
  const samples = rows.filter(a=>a.id!==user?.id)
  const original = read('adminApplicants',null)?.find(a=>a.id==='ADA-27-101')
  if (!samples.some(a=>a.id==='ADA-27-101')) samples.unshift(original || {
    id:'ADA-27-101', name:'Deniz Kaya', avatar:1, track:tracks[0], status:'accepted', team:0, ratings:[97,99,91], verified:true
  })
  save('adminApplicants',samples)
}
function events(){
  const {name,start,end} = settings()
  return read('adminEvents',[
    {id:'2027',state:'published',place:'Çağış Kampüsü, Balıkesir'},
    {id:'2026',name:'Jam Adası',state:'archived',start:'2026-05-11',end:'2026-05-17',place:'Çağış Kampüsü, Balıkesir'}
  ]).map(item=>item.id==='2027'?{...item,name,start,end}:item)
}
function people(){
  return read('adminPeople', ['Deniz Kaya','Ege Akın','İdil Şen','Mert Yalçın','Selin Acar','Can Eren','Nehir Kurt','Okan Demir'].map((name,i)=>({
    name, avatar:i+1, id:String(i), email:['deniz','ege','idil','mert','selin','can','nehir','okan'][i]+'@example.com',
    event:i===6?'2026':'2027', role:roles[Math.max(0,i-3)], active:true
  })))
}
const eventLabel = v => v.name+' · '+v.start.slice(0,4)

function overview(){
  const list = applicants(), limit=settings().quota, count=s=>inState(list,s).length
  const stages = [
    ['basvurular','Başvuru sırası',`${count('sent')} dosya incelenmeyi bekliyor. ${count('waitlist')} aday yedek listede.`,'kare-1'],
    ['takimlar','Takım dağılımı',`${count('accepted')} katılımcı, ${names.length} takım. Alan dağılımına göz at.`,'kare-2'],
    ['teslimler','Oyun teslimleri',`${read('submission',null)?3:2} takım oyununu teslim etti.`,'kare-5']
  ]
  return `<article class="adm-ticket"><div class="adm-ticket-copy"><span class="eyebrow">2027 · Katılımcı listesi</span>
    <h2>${count('accepted')} kişi hazır.</h2>
    <p>${count('invited') ? count('invited')+' kişi henüz yanıt vermedi.' : 'Bekleyen davet yok.'}</p></div>
    <div aria-hidden="true" class="adm-boarding"><img src="assets/yelken.webp" alt=""><div class="adm-stamp">${stamp('JAM ADASI','anchor')}</div></div>
    <div class="adm-ticket-foot"><div class="between"><strong>Kontenjan</strong><b>${seats(list)} / ${e(limit)}</b></div>
    <progress aria-label="Dolu kontenjan" value="${seats(list)}" max="${e(limit)}"></progress></div></article>
    ${section('Kampın gidişatı',stages.map(([slug,label,desc,art])=>`<a class="adm-task" href="#/yonetim/${slug}">${print(art)}<div><strong>${label}</strong><div class="fine muted">${desc}</div></div>${icon('arrow-right')}</a>`).join(''),link('yonetim/raporlar','Raporlar'))}
    ${section('Organizasyon',`<nav class="adm-shortcuts">${ops.map(([slug,label,sym])=>`<a href="#/organizasyon/${slug}">${icon(sym,19)} ${label}</a>`).join('')}</nav>`,link('organizasyon','Tüm işler'))}`
}

function applications(){
  const list = applicants()
  const filters = `<div class="adm-query">${field('Aday ara','<input type="search" placeholder="Ad veya numara" name="search">')}
    ${select('Alan','track',{'':'Tümü',...Object.fromEntries(tracks.map(x=>[x,x]))})}${select('Durum','status',{'':'Tümü',...states})}</div>`
  const rows = list.slice().sort((a,b)=>(a.status!=='sent')-(b.status!=='sent')||score(b)-score(a)).map(a=>`<div class="adm-line" data-candidate data-track="${e(a.track)}" data-status="${e(a.status)}" data-query="${e(a.name+' '+a.id)}">
    ${person(a,a.track+' · '+a.id)}
    <span class="adm-score">${score(a)===null?'—':score(a)+' puan'}</span>
    ${badge(states[a.status],['sent','waitlist'].includes(a.status))}
    ${btn('review','İncele',a.id)}</div>`).join('')
  return section('Aday listesi',`${filters}<div class="between adm-count"><small data-result aria-live="polite">${list.length} başvuru</small>${link('yonetim/puanlama','Seçim ölçütleri')}</div>
    ${rows}<p class="muted" data-empty hidden>Bu filtrelere uygun başvuru bulunamadı.</p>`,badge(seats(list)+' / '+settings().quota+' yer dolu'))+
    section('Yedek sırası',tracks.map(track=>{
      const queue = waiting(list,track)
      const first = queue[0]
      return `<div class="between adm-entry"><div><strong>${track}</strong><p class="fine muted">${first?`Sırada ${e(first.name)} var · ${queue.length} yedek`:'Sırada aday yok'}</p></div>${first?btn('invite','Sıradakini davet et',first.id):''}</div>`
    }).join(''))
}
function waiting(list,track){
  return inState(list,'waitlist').filter(x=>x.track===track).sort((a,b)=>score(b)-score(a)||a.id.localeCompare(b.id))
}
function weightedRows(items,values){
  return items.map((s,i)=>`<div class="adm-weight"><span>${s}</span><progress value="${values[i]}" max="100" aria-label="${s}"></progress><b>%${values[i]}</b></div>`).join('')
}
function scoring(){
  const locked=read('admissionLocked',false)
  const frozen=read('selectionFrozen',false)
  return section('Başvuru ölçütleri',`<p class="muted">Programlama ve oyun tasarımı adayları kendi alanlarında 100 üzerinden sıralanır.</p>
    ${weightedRows(criteria,weights())}${note(locked?'Ölçütler kilitli':'Ağırlıklar değiştirilebilir',locked?'İlk değerlendirme kaydedildiği için ağırlıklar sabit.':'İlk değerlendirmeyi kaydettiğinde bu oranlar kilitlenecek. Örnek adaylar değişiklikten etkilenir.',locked?'lock-keyhole':'scale')}`,
    locked?badge('Kilitli'):btn('weights','Ağırlıkları düzenle','admission'))+
    section('Davet süresi',`<div class="between"><div><h3>${read('replyHours',72)} saat</h3><p class="fine muted">Yeni davetler için geçerli yanıt süresi.</p></div>${btn('hours','Süreyi değiştir')}</div>`)+
    section('Asil ve yedek listeleri',`<p class="muted">${frozen?'Listeler sabitlendi. Davetler ve yedek sırası başvurular bölümünden takip edilebilir.':'Kararlarını tamamladıktan sonra listeleri sabitle. Sabitlenen listelerde puanlar değişmez, açık yerlere sıradaki yedekler çağrılır.'}</p>`,
      frozen?badge('Sabitlendi'):btn('freeze','Listeleri sabitle'))+
    section('Alan sıralaması',`<div class="adm-cols">${tracks.map(track=>`<div><h3>${track}</h3>${applicants().filter(x=>x.track===track&&score(x)!==null && !['declined','rejected'].includes(x.status)).sort((a,b)=>score(b)-score(a)).map((a,i)=>`<div class="between adm-entry"><span>${i+1}. ${e(a.name)}</span><strong>${score(a)}</strong></div>`).join('')}</div>`).join('')}</div>`, link('yonetim/basvurular','Başvurular'))
}


function balanced(){
  const list = applicants(), slots = names.map(()=>[])
  const pending = []
  for (const a of inState(list,'accepted')) {
    if (a.team===0 || (a.name.trim().toLocaleLowerCase('tr-TR')==='deniz kaya' && !slots[0].some(x=>x.avatar===1))) {
      a.team=0
      slots[0].push(a)
    } else pending.push(a)
  }
  const targets = names.slice(1).map((_,i)=>i+1)
  for (const a of pending.sort((a,b)=>a.track.localeCompare(b.track,'tr')||score(b)-score(a))) {
    const matchCount = i => slots[i].filter(x=>x.track===a.track).length
    targets.sort((i,j)=>slots[i].length-slots[j].length || matchCount(i)-matchCount(j) || i-j)
    a.team=targets[0]
    slots[a.team].push(a)
  }
  return list
}
function roster(list,compact=false){
  const groups = names.map((name,index)=>[name,list.filter(x=>x.team===index)])
  const pending = list.filter(x=>x.team==null)
  if (pending.length) groups.unshift(['Takım bekleyenler', pending])
  return `<div class="${compact?'adm-preview':'adm-roster'}">${groups.map(([name,group])=>{
    const coder = group.filter(x=>x.track===tracks[0]).length
    const index=names.indexOf(name)
    const pennant=!compact && index!==-1?`<span class="adm-pennant adm-pennant-${index}">${icon(['wind','waves','sailboat'][index],22)}</span>`:''
    return `<article>${!compact&&index!==-1?`<img class="adm-team-art" src="assets/${['kiyi','fener','ruzgari'][index]}.webp" alt="">`:''}<div class="between"><h3>${pennant}${name}</h3>${badge(group.length+' kişi',name==='Takım bekleyenler')}</div>
      <p class="muted fine">${coder} programcı · ${group.length-coder} tasarımcı</p>
      ${compact?`<p>${group.map(x=>e(x.name)).join(', ')}</p>`:group.map(x=>`<div class="adm-entry">${person(x,x.track)}</div>`).join('')}</article>`
  }).join('')}</div>`
}
function teams(){
  return `<div class="between"><h2>${approved().length} katılımcı</h2>${btn('balance',icon('shuffle',17)+' Dengeli dağıt','','btn sun small')}</div>
    ${roster(approved())}${note('Dağılım nasıl çalışır?','Poyraz’ın mevcut kadrosu korunur. Diğer katılımcılar takım büyüklüğü ve uzmanlıklarına göre eşleştirilir. Kaydetmeden önce yeni dağılımı görebilirsin.','scale')}`
}
const jamStages = ['Hazırlık','Jam başladı','Teslimler kapandı','Değerlendirme','Tamamlandı']
const jam = () => read('adminJam',{stage:'Jam başladı',theme:'İki Yaka'})
const deliveries = () => [read('submission',null),{title:'Martının Rotası',description:'Rüzgârı arkana alarak iki iskele arasında mektup taşı.'},{title:'Son Vapur',description:'Gün ağarmadan iki kıyının ışıklarını bir araya getir.'}]
function submissions(){
  const {theme,stage}=jam()
  const games = deliveries()
  const timeline=jamStages.map((label,i)=>`<li ${stage===label?'aria-current="step"':''} class="${i<jamStages.indexOf(stage)?'passed':''}"><span>${icon(i<jamStages.indexOf(stage)?'check':['anchor','timer','package-check','star','flag'][i],18)}</span>${label}</li>`).join('')
  return section('48 saatlik jam',`<div class="adm-jam"><div><span class="eyebrow">Yarışma teması</span><h3>${e(theme)}</h3></div>${badge(stage,true)}</div>
    <p class="muted">14 Mayıs Cuma 16.00 – 16 Mayıs Pazar 16.00</p><ol class="adm-timeline">${timeline}</ol>`,btn('jam','Durumu değiştir'))+
    section('Takım teslimleri',games.map((game,i)=>`<div class="between adm-entry">
      <div><strong>${names[i]}</strong><div class="fine muted">${e(game?.title || 'Henüz oyun yok')}</div></div>
      <div class="row">${badge(game?'Teslim edildi':'Bekliyor',!game)}${game?btn('delivery','İncele',i):link('teslim','Teslim sayfası')}</div></div>`).join(''),badge(games.filter(Boolean).length+' / '+games.length))
}
const assignments = key => read('juryAssignments',{})[key] || [judges[0]]
function awards(){
  const scores = read('scores',{}), winner=read('winner','kiyi')
  const cards = Object.entries(games).map(([key,title])=>{
    const mark = scores[key]
    const status = mark?.final ? mark.total.toLocaleString('tr-TR')+' puan' : mark?'Taslak':'Puan bekleniyor'
    return `<article class="adm-game"><a href="#/oyun/${key}" aria-label="${title}"><img alt="" src="assets/${key}.webp"></a>
    <div><div class="row"><h3>${title}</h3>${key===winner?badge('Birinci',true):''}</div><p class="fine muted">${e(assignments(key).join(', ') || 'Jüri atanmadı')}</p>
    <strong class="fine">${e(status)}</strong></div>${btn('assign','Jüri ata',key)}</article>`
  }).join('')
  return section('Final oyunları',`${cards}<div class="between adm-bottom">${link('sonuclar','Yayımlanan sonuçlar')}${btn('winner',icon('trophy',17)+' Kazananı seç','','btn sun small')}</div>`,link('juri','Jüri masası'))+
    section('Jüri ölçütleri',weightedRows(juryCriteria,juryWeights()),Object.keys(scores).length?badge('Puanlama başladı · Kilitli'):btn('weights','Ağırlıkları düzenle','jury'))
}
function finances(){
  const rows=read('budget',null)
  const sum=key=>rows.filter(x=>x.kind===key).reduce((n,x)=>n+Number(x.amount),0)
  const income=rows?sum('Gelir'):95000
  const expenses=(rows?sum('Gider'):41300)+Number(read('approvedEarnings',4500))
  return [income,expenses,income-expenses]
}
function reports(){
  const list=applicants(), [income,expenses,balance]=finances()
  return section('Başvuru özeti',meters([[list.length,'Başvuru'],[approved().length,'Kesin kayıt'],[inState(list,'waitlist').length,'Yedek']])+
    tracks.map(track=>`<h3 class="adm-report-title">${track}</h3>${Object.entries(states).map(([status,l])=>{
      const count=list.filter(a=>a.track===track&&a.status===status).length
      return `<div class="adm-weight"><span>${l}</span><progress aria-label="${l}" value="${count}" max="${list.filter(a=>a.track===track).length || 1}"></progress><b>${count}</b></div>`
    }).join('')}`).join(''),btn('csv',icon('download',17)+' CSV indir'))+
    section('Mali durum',meters([[amount(income),'Toplam gelir'],[amount(expenses),'Hakedişlerle gider'],[amount(balance),'Kalan bütçe']]),link('organizasyon/butce','Bütçeyi aç'))+
    section('Jam sonuçları',meters([[names.length,'Takım'],[deliveries().filter(Boolean).length,'Teslim'],[approved().filter(a=>a.team==null).length,'Takım bekleyen']]),link('yonetim/teslimler','Teslimler'))
}

function eventList(){
  return section('Tüm etkinlikler',events().map(v=>`<div class="adm-event"><div class="adm-year">${print(v.state==='published'?'degirmen':v.state==='archived'?'amfi':'atolye')}<b>${e(v.start.slice(0,4))}</b></div>
    <div><h3>${e(v.name)}</h3><div class="fine muted">${date(v.start)} – ${date(v.end)}<br>${e(v.place)}</div></div>
    ${badge(labels[v.state],v.state!=='published')}${btn('event','Yönet',v.id)}</div>`).join(''),btn('event',icon('plus',16)+' Etkinlik ekle','','btn sun small'))+
    note('Yayın durumu','Yayındaki etkinlikler etkinlik listesinde görünür. Taslaklar yalnızca bu sayfada görünür. Tamamlanan etkinlikleri arşive taşıyabilirsin.','book-open')
}
function users(){
  const names = Object.fromEntries(events().map(v=>[v.id,eventLabel(v)]))
  return section('Etkinlik rolleri',`<div class="adm-query adm-user-query">${field('Kullanıcı ara','<input name="search" type="search" placeholder="Ad veya e-posta">')}
    ${select('Etkinlik','event',{'':'Tümü',...names})}</div>
    <div class="adm-count"><small data-result aria-live="polite">${people().length} kayıt</small></div>
    ${people().map(a=>`<div class="adm-line" data-candidate data-event="${e(a.event)}" data-query="${e(a.name+' '+a.email)}">
      ${person(a,a.email)}<div><strong>${e(a.role)}</strong><div class="fine muted">${e(names[a.event])}</div></div>
      ${badge(a.active?'Etkin':'Pasif',!a.active)}${btn('user','Düzenle',a.id)}</div>`).join('')}
    <p data-empty hidden>Bu filtrelere uygun kullanıcı bulunamadı.</p>`,btn('user',icon('plus',16)+' Rol ata','','btn sun small'))
}
export function render(route,parts){
  const sys=route==='sistem', tabs=sys?system:sections
  const [slug,title] = tabs.find(([id])=>id===parts[1]) || tabs[0]
  const view=sys?(slug?users:eventList):({'':overview,basvurular:applications,puanlama:scoring,takimlar:teams,teslimler:submissions,oduller:awards,raporlar:reports})[slug]
  const desc=sys?['Yıllara göre kamp kayıtlarını düzenle ve yayına hazırla.','Her etkinlik için ekip üyelerini ve görevlerini ayrı ayrı yönet.'][+!!slug]:{
    '':'Başvurulardan oyun teslimine kadar adadaki gelişmeleri takip et.',
    basvurular:'Öğrenci belgelerini incele, başvuruları puanla ve adayları davet et.',
    puanlama:'Alanlara göre sıralamaları, puan ağırlıklarını ve davet süresini yönet.',
    takimlar:'Programcılarla tasarımcıları bir araya getir. Her ekip kendi oyununu geliştirsin.',
    teslimler:'Yarışma temasını, jam aşamasını ve takımların teslimlerini takip et.',
    oduller:'Geçen yılın finalinde jüri dağılımını düzenle ve kazananı belirle.',
    raporlar:'Katılımı, oyun teslimlerini ve bütçe dengesini incele.'
  }[slug]
  const bookTitle = sys?'Sistem':'Kamp defteri'
  const targets = tabs.map(([key,label,sym])=>[route+(key?'/'+key:''), label, sym, key===slug])
  if(!sys)targets.push(['organizasyon','Organizasyon','clipboard-list',false])
  return banner({title:sys&&!slug?'Etkinlik yönetimi':!slug?'Kamp yönetimi':title,
    art:sys?'kutuphane':({oduller:'amfi',takimlar:'yelken',basvurular:'iskele',teslimler:'degirmen',puanlama:'atolye',raporlar:'kutuphane'})[slug]||'liman',
    eyebrow:sys?'Sistem yöneticisi':slug==='oduller'?'2026 · Arşiv':'Organizatör · '+e(eventLabel(settings())),description:desc})+
    `<div class="wrap section adm-layout"><nav class="adm-nav" aria-label="${sys?'Sistem':'Organizatör'} menüsü">
    <p class="eyebrow">${bookTitle}</p>
    <label class="adm-jump">${icon('book-open',19)}<span>${bookTitle}</span>
      <select aria-label="${bookTitle} sayfaları" data-adm-jump>
        ${targets.map(([path,label,,current])=>`<option value="${path}" ${current?'selected':''}>${label}</option>`).join('')}
      </select>
    </label>
    ${targets.map(([path,label,sym,current])=>`<a href="#/${path}" ${current?'aria-current="page"':''} ${path==='organizasyon'?'class="adm-ops"':''}>${icon(sym,19)}${label}${path==='organizasyon'?icon('arrow-up-right',16):''}</a>`).join('')}
    <svg class="adm-wind" viewBox="0 0 210 86" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M2 62q12-4 23 0t21 0 21 0 21 0 21 0 21 0 21 0 21 0 18 0 17 0M26 70q11-3 20 0t21 0m47 2q11-5 24-1t21 0M75 77q13-4 28 0" opacity=".58"/>
      <circle cx="127" cy="33" r="13" fill="#ecaf54" stroke="none"/>
      <path d="M31 36q5-2 10 4 2-6 10-7m81-20q6 0 9 5 3-5 8-5m6 22q6-2 11 4 3-5 7-5"/>
      <path d="M63 51h54l-9 10H73z" fill="#146286"/><path d="M67 46q13-22 26-35l-1 35ZM98 19q13 13 14 27H98Z" fill="#fffdf5"/><path d="M93 9V2l-12 6Z" fill="#b84831"/>
    </svg>
    </nav><div class="adm-body">${view()}</div></div>`
}


function form(title,body,cta,commit,success='Değişiklikler kaydedildi.'){
  const el=dialog(title,`<form class="adm-form">${body}<p class="adm-error" role="alert" hidden></p><button type="submit" class="btn sun">${cta}</button></form>`)
  const form=el.querySelector('form'), error=form.querySelector('[role=alert]')
  form.onsubmit=event=>{
    event.preventDefault()
    const data=new FormData(form), message=commit(Object.fromEntries(data),data)
    if(message){error.hidden=false; error.textContent=message;return}
    el.close()
    refresh()
    toast(success)
  }
  return form
}
function changeWeights(kind){
  const isJury=kind==='jury'
  const values=isJury?juryWeights():weights(), labels=isJury?juryCriteria:criteria
  const formEl=form('Puan ağırlıkları',`<div class="adm-inputs">${labels.map((s,i)=>input(s+' (%)','val'+i,values[i],'number','min="0" max="100"')).join('')}</div>
    <output class="muted" aria-live="polite">Toplam %100</output>`,'Ağırlıkları kaydet',fields=>{
    const next=Object.values(fields).map(Number)
    if(next.reduce((n,v)=>n+v,0)!==100) return 'Ağırlıkların toplamı 100 olmalı.'
    if(isJury?Object.keys(read('scores',{})).length:read('admissionLocked',false))return 'Puanlama başladığı için ölçütler kilitlendi.'
    save(isJury?'juryWeights':'admissionWeights',next)
  })
  formEl.oninput=()=>formEl.querySelector('output').textContent='Toplam %'+Array.from(new FormData(formEl).values()).reduce((sum,x)=>sum+Number(x),0)
}
function decide(id,direct=false){
  const list=applicants(), a=list.find(x=>x.id===id)
  if(!a)return
  const hours=read('replyHours',72)
  const info=`${person(a,a.track+' · '+a.id)}<div class="adm-details">
    <p>${[a.university,a.department,a.year].filter(Boolean).map(e).join(' · ')}</p>
    ${a.email?`<p>${e(a.email)}</p>`:''}
    <p>${e(a.motivation)}</p>
    ${a.portfolio?`<p>Portfolyo · ${e(a.portfolio)}</p>`:''}
    <p class="fine muted">${icon('file-text',16)} ${e(a.transcript)} · Yalnızca dosya adı</p></div>`
  if(!direct&&(['accepted','declined'].includes(a.status)||(read('selectionFrozen',false)&&a.status!=='sent'))){
    const decision=a.status==='waitlist'?'Yedek sırası · '+(waiting(list,a.track).findIndex(x=>x.id===a.id)+1):a.status==='invited'&&a.deadline?'Son yanıt · '+a.deadline:''
    dialog('Başvuru kaydı',`<div class="adm-form">${info}<div class="between">${badge(states[a.status])}<b>${score(a)??'—'} puan</b></div><p>${e(decision)}</p></div>`)
    return
  }
  const ratingFields = `<label class="adm-check"><input type="checkbox" name="verified" ${a.verified?'checked':''}> Aktif öğrenciliği onayla</label>
    <div class="adm-inputs adm-ratings">${criteria.map((name,i)=>input(name,'r'+i,a.ratings?.[i]??'','number',`min="0" max="100" placeholder="0–100"`)).join('')}</div>
    <output class="muted"></output>${select('Karar','status',{sent:'İncelemede tut',invited:'Asil listeye al ve davet et',waitlist:'Yedek listeye ekle',rejected:'Olumsuz sonuçlandır'},a.status)}`
  const formEl=form(direct?'Yedek daveti':'Başvuruyu incele',direct?
    `${person(a,a.track)}<p>Bu adayın davetini onaylarsan yanıt için ${hours} saati olacak.</p>`:info+ratingFields,direct?'Daveti onayla':'Kararı kaydet',fields=>{
      const status=direct?'invited':fields.status
      if(status==='invited'&&a.status!=='invited'&&seats(list)>=Number(settings().quota))return 'Kontenjan dolu. Yeni bir yer açıldığında davet edebilirsin.'
      if(status==='invited'&&a.status==='waitlist'&&waiting(list,a.track)[0]?.id!==a.id)return 'Önce bu alandaki ilk yedek adayı davet et.'
      if(!direct){
        const ratings=criteria.map((_,i)=>fields['r'+i])
        if(status!=='rejected' && !fields.verified)return 'Önce aktif öğrenciliği onayla.'
        if(status!=='rejected' && ratings.some(x=>!x))return 'Her ölçüt için puan gir.'
        a.verified=!!fields.verified
        if(a.verified && ratings.every(Boolean)){
          a.ratings=ratings.map(Number)
          save('admissionLocked',true)
        }
      }
      if(status==='invited'&&a.status!=='invited'){
        a.replyHours=hours
        a.deadline=new Date(+new Date('2027-04-30T18:00:00')+hours*3600000).toLocaleString('tr-TR',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})
      }
      a.status=status
      for (const track of tracks) waiting(list,track).forEach((x,i)=>x.waitlistNumber=i+1)
      storeApplicants(list)
    },direct?'Davet adayın durumuna işlendi.':'Başvuru kaydı güncellendi.')
  if(!direct){
    formEl.oninput=()=>{
      const fields=Object.fromEntries(new FormData(formEl))
      const ratings=criteria.map((_,i)=>fields['r'+i])
      formEl.querySelector('output').textContent=ratings.every(Boolean)?'Ağırlıklı puan · '+score({ratings:ratings.map(Number)})+' / 100':'Her alan için 0 ile 100 arasında puan ver.'
      formEl.querySelectorAll('input[type=number]').forEach(el=>el.required=fields.status!=='rejected')
    }
    formEl.oninput()
  }
}
function showDelivery(index){
  const game=deliveries()[index]
  if(!game)return
  const lines=[['Oynanış',game.controls],['Sürüm',game.version],['Teslim',game.date],['Dosya',game.file],['Oyun bağlantısı',game.url],['Kaynak kodu',game.source]]
  dialog(names[index]+' · '+game.title,`<div class="adm-form"><p>${e(game.description)}</p>${lines.filter(([,value])=>value).map(([label,value])=>`<p><strong>${label}</strong><br>${e(value)}</p>`).join('')}</div>`)
}
function assign(id){
  const existing=assignments(id)
  form('Jüri dağılımı',`<h3>${games[id]}</h3>${judges.map(x=>`<label class="adm-check"><input type="checkbox" name="judges" value="${x}" ${existing.includes(x)?'checked':''}> ${x}</label>`).join('')}`,'Atamayı kaydet',(_,data)=>{
    const selected=data.getAll('judges')
    if(!selected.length)return 'En az bir jüri üyesi seç.'
    if(read('scores',{})[id]&&!selected.includes(judges[0]))return 'Puanlama başlatan jüri üyesi bu oyundan çıkarılamaz.'
    save('juryAssignments',{...read('juryAssignments',{}),[id]:selected})
  })
}
function manageEvent(id){
  const list=events(), a=list.find(x=>x.id===id)
  const current=id==='2027'
  const details=current?`<div class="stack"><h3>${e(eventLabel(a))}</h3>${link('organizasyon/ayarlar','Tarihleri ve kamp bilgilerini düzenle')}</div>`:
    input('Etkinlik adı','name',a?.name,'text','maxlength="65"')+
    `<div class="adm-inputs">${input('Başlangıç','start',a?.start,'date')}${input('Bitiş','end',a?.end,'date')}</div>`+
    input('Yer','place',a?.place,'text','maxlength="90"')
  const f=form(id?'Etkinliği yönet':'Yeni etkinlik',details+select('Yayın durumu','state',labels,a?.state||'draft')+
    (id&&!['2027','2026'].includes(id)?btn('deleteEvent','Etkinliği sil',id,'arrow adm-error'):''),'Etkinliği kaydet',fields=>{
    if(!current){
      if(!fields.name.trim()||!fields.place.trim())return 'Etkinlik adını ve yerini yaz.'
      if(fields.start>fields.end)return 'Bitiş tarihi başlangıçtan önce olamaz.'
    }
    if(a) Object.assign(a,fields)
    else list.push({...fields,id:String(Date.now())})
    save('adminEvents',list)
  })
  const remove=f.querySelector('[data-adm="deleteEvent"]')
  if(remove)remove.onclick=()=>{
    f.closest('dialog').close()
    form('Etkinliği sil',`<p>${e(eventLabel(a))} kaydı etkinlikler arasından kaldırılsın mı?</p>`,'Etkinliği sil',()=>{
      if(people().some(x=>x.event===id))return 'Önce bu etkinliğe ait kullanıcı rollerini kaldır.'
      save('adminEvents',list.filter(x=>x.id!==id))
    },'Etkinlik silindi.')
  }
}
function manageUser(id){
  const list=people(), a=list.find(x=>x.id===id)
  const choices=Object.fromEntries(events().map(v=>[v.id,eventLabel(v)]))
  const fields=input('Ad ve soyad','name',a?.name,'text','maxlength="65"')+input('E-posta','email',a?.email,'email','maxlength="120"')+
    select('Etkinlik','event',choices,a?.event||'2027')+select('Rol','role',Object.fromEntries(roles.map(x=>[x,x])),a?.role)+
    `<label class="adm-check"><input type="checkbox" name="active" ${a?.active===false?'':'checked'}> Rol etkin</label>`
  const f=form(id?'Rolü düzenle':'Kullanıcıya rol ata',fields+(id?btn('remove','Rolü kaldır',id,'arrow adm-error'):''),'Rolü kaydet',data=>{
    if(!data.name.trim())return 'Ad ve soyad gir.'
    if(list.some(x=>x.id!==id&&x.event===data.event&&x.email.toLowerCase()===data.email.toLowerCase()))return 'Bu e-posta için etkinlikte bir rol var. Mevcut rolü düzenle.'
    const entry={...data,active:!!data.active}
    if(a)Object.assign(a,entry)
    else list.push({...entry,id:String(Date.now())})
    save('adminPeople',list)
  })
  if(id)f.querySelector('[data-adm="remove"]').onclick=()=>{
    f.closest('dialog').close()
    form('Rolü kaldır',`<p>${e(a.name)} için ${e(choices[a.event])} etkinliğindeki ${e(a.role)} rolü kaldırılsın mı?</p>`,'Rolü kaldır',()=>{save('adminPeople',list.filter(x=>x.id!==id))},'Etkinlik rolü kaldırıldı.')
  }
}
function download(){
  const rows=[['Başvuru no','Ad soyad','Alan','Durum','Puan'],...applicants().map(a=>[a.id,a.name,a.track,states[a.status],score(a)??''])]
  const cell=value=>'"'+String(value).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"'
  const contents=rows.map(row=>row.map(cell).join(';')).join('\r\n')
  const href=URL.createObjectURL(new Blob(['\uFEFF',contents],{type:'text/csv;charset=utf-8'}))
  const anchor=document.createElement('a')
  anchor.href=href;anchor.download='jam-adasi-basvurular.csv';anchor.click()
  setTimeout(()=>URL.revokeObjectURL(href),2000)
}
export function mount(root){
  const host=root.querySelector('.adm-layout')
  if(!host)return
  const jump=host.querySelector('[data-adm-jump]')
  jump.onchange=()=>{ location.hash='#/'+jump.value }
  for(const row of host.querySelectorAll('.adm-line,.adm-game,.adm-event')){
    const action=row.querySelector('button'), who=row.querySelector('strong,h3')
    if(action&&who)action.setAttribute('aria-label',action.textContent+' · '+who.textContent)
  }
  const query=host.querySelector('.adm-query')
  if(query){
    query.oninput=()=>{
      const values=Object.fromEntries([...query.querySelectorAll('input,select')].map(el=>[el.name,el.value.trim()]))
      let count=0
      host.querySelectorAll('[data-candidate]').forEach(row=>{
        const matches=row.dataset.query.toLocaleLowerCase('tr-TR').includes(values.search.toLocaleLowerCase('tr-TR'))&&
          ['status','track','event'].every(key=>!values[key]||row.dataset[key]===values[key])
        row.hidden=!matches
        if(matches)count++
      })
      host.querySelector('[data-result]').textContent=count+' kayıt'
      host.querySelector('[data-empty]').hidden=!!count
    }
  }
  host.onclick=evt=>{
    const button=evt.target.closest('[data-adm]')
    if(!button)return
    const {adm,id}=button.dataset
    switch(adm){
      case 'review':case 'invite':decide(id,adm==='invite');break
      case 'weights':changeWeights(id);break
      case 'freeze':{
        const pending=inState(applicants(),'sent').length
        if(pending) dialog('Bekleyen başvurular',`<div class="adm-form"><p>${pending} aday için henüz karar verilmedi. Listeleri sabitlemek için önce bu başvuruları sonuçlandır.</p>${link('yonetim/basvurular','Başvurulara git')}</div>`)
        else form('Listeleri sabitle','<p>Bu işlemden sonra puanlar ve seçim kararları değiştirilemez. Yedeklerden davet göndermeye devam edebilirsin.</p>','Listeleri sabitle',()=>{
          save('selectionFrozen',true)
          save('admissionLocked',true)
        },'Asil ve yedek listeleri sabitlendi.')
        break
      }
      case 'hours':form('Davet süresi',input('Yanıt süresi (saat)','hours',read('replyHours',72),'number','min="1" max="336"'),'Süreyi kaydet',data=>{save('replyHours',Number(data.hours))});break
      case 'balance':{
        const next=balanced()
        form('Yeni takım dağılımı',roster(inState(next,'accepted'),true),'Dağılımı kaydet',()=>{storeApplicants(next)},'Takım listeleri güncellendi.')
        break
      }
      case 'jam':form('Jam bilgileri',input('Tema','theme',jam().theme,'text','maxlength="60"')+select('Aşama','stage',Object.fromEntries(jamStages.map(x=>[x,x])),jam().stage),'Değişiklikleri kaydet',data=>{
        if(!data.theme.trim())return 'Yarışma temasını yaz.'
        save('adminJam',data)
      });break
      case 'delivery':showDelivery(Number(id));break
      case 'assign':assign(id);break
      case 'winner':form('Birincilik ödülü',select('Kazanan oyun','winner',games,read('winner','kiyi'))+'<p class="muted">Seçim, 2026 yarışmasının sonuç sayfasında gösterilecek.</p>','Sonucu yayımla',data=>{save('winner',data.winner)},'Birincilik ödülü güncellendi.');break
      case 'csv':download();break
      case 'event':manageEvent(id);break
      case 'user':manageUser(id);break
    }
  }
}

