import {icon,banner,stamp,esc,toast,go,refresh,profile,role,campInfo,setRole,goToWorkspace,workspaceFor} from '../core.js'
import {api,session} from '../client.js'
import {rows,getNews,loadNews} from './news.js'

const accounts = {
  aday:[10,'Başvuru sahibi','Başvuru ve davet'],
  katilimci:[1,'Katılımcı','Atölyeler ve takım'],
  egitmen:[5,'Eğitmen','Dersler ve yoklama'],
  yardimci:[6,'Yardımcı eğitmen','Atölye ve takım desteği'],
  juri:[7,'Jüri','Oyun değerlendirme'],
  organizator:[8,'Organizatör','Kamp yönetimi'],
  yonetici:[9,'Sistem yöneticisi','Etkinlikler ve yetkiler']
}
const routes = {
  aday:[['durum','Başvuru durumum','mail-open'],['basvuru','Başvuru formu','ticket'],['program','Kamp programı','calendar-days'],['sss/basvuru','Başvuru soruları','circle-help']],
  katilimci:[['egitimler','Eğitimlerim','book-open'],['yoklama','Yoklama','scan-line'],['takim','Takımım','users-round'],['jam','Game Jam','timer'],['teslim','Oyun teslimi','package-open'],['galeri','Kamp albümü','images']],
  egitmen:[['egitmen','Atölyelerim','notebook-pen'],['egitmen/destek','Takım desteği','messages-square'],['hakedis','Hakediş','wallet'],['program','Kamp programı','calendar-days']],
  juri:[['juri','Puan kartlarım','clipboard-check'],['oyunlar','Oyunlar','gamepad-2'],['sonuclar','Sonuçlar ve ödüller','trophy']],
  organizator:[['yonetim/basvurular','Başvurular','inbox'],['yonetim/takimlar','Takımlar','users-round'],['yonetim/teslimler','Oyun teslimleri','package-open'],['yonetim/oduller','Jüri ve ödüller','trophy'],['organizasyon','Organizasyon','calendar-days'],['galeri/onay','Albüm onayı','images'],['hakedis','Hakedişler','wallet']],
  yonetici:[['sistem','Etkinlikler','calendar-days'],['sistem/kullanicilar','Kullanıcılar','users-round'],['yonetim','Kamp yönetimi','compass'],['organizasyon/ayarlar','Etkinlik ayarları','settings-2'],['organizasyon','Organizasyon','clipboard-list']]
}
routes.yardimci = routes.egitmen

const errors = '<p class="ac-error fine" role="alert" hidden tabindex="-1"></p>'
const email = '<label class="field">E-posta<input type="email" name="email" autocomplete="username" maxlength="254" required></label>'
const password = (key = 'password', label='Şifre', fresh=false)=>`
  <label class="field">${label}<input type="password" name="${key}" ${fresh?'minlength="12"':''}
    autocomplete="${fresh?'new':'current'}-password" maxlength="128" required></label>`
const replacement = password('password','Yeni şifre',true)+
  '<small class="fine muted">En az 12 karakter kullan.</small>'+password('confirm','Yeni şifreyi tekrarla',true)
const submit = label=>`<button class="btn sun" type="submit">${label} ${icon('arrow-right',18)}</button>`
const arrow = (to,label)=>`<a class="arrow" href="#/${to}">${label} ${icon('arrow-up-right',17)}</a>`
const choices = () => session.user?.roles.filter(key=>Object.hasOwn(accounts,key)) || []
const available = () => session.event.state==='published'
const accountFor = key => demos.find(person=>person.id===accounts[key][0] && person.roles.includes(key)) ||
  demos.find(person=>person.roles.includes(key))
const roleButton = (key,lookup,demo)=>{
  const [,title,summary] = accounts[key]
  const {id,avatar} = demo ? accountFor(key) : session.user
  return `<button type="button" class="ac-choice${lookup?.includes(key)?' ac-expected':''}"
     ${demo?'data-demo="'+id+'"':'data-switch="'+key+'"'} data-role="${key}">
     <img src="assets/avatar-${avatar}.webp" width="46" height="46" alt="">
     <span><strong>${title}</strong><small>${summary}</small></span>${icon('chevron-right',17)}</button>`
}

function accessForm(mode) {
  const links = `<div class="between">${arrow('giris','Girişe dön')}${mode==='sifre'?arrow('giris/unuttum','Yeni bağlantı iste'):''}</div>`
  if (mode==='sifre') return `<form data-action="reset" class="paper stack">
    <h2>Şifreni belirle</h2>${replacement}${errors}${submit('Şifreyi kaydet')}${links}</form>`
  if (mode==='unuttum') return `<form data-action="forgot" class="paper stack">
    <h2>Şifremi unuttum</h2><p class="muted">Hesabına bağlı e-posta adresini gir. Şifre yenileme bağlantısı 30 dakika geçerli.</p>
    ${email}${errors}${submit('Bağlantı iste')}${links}</form>`
  if (mode==='kayit') return `<form data-action="register" class="paper stack">
    <h2>Öğrenci kaydı</h2><p class="muted">Üniversite adresine gelecek bağlantıyla hesabını doğrula. Ardından başvuru formunu doldurabilirsin.</p>
    <label class="field">Ad soyad<input name="name" required minlength="2" maxlength="80" autocomplete="name"></label>
    ${email}${errors}${submit('Etkinleştirme bağlantısı iste')}${links}</form>`
  if (session.user) {
    const allowed = workspaceFor(location.hash.slice(2))
    const roles = choices()
    return `<div class="paper stack ac-personal">
      <h2>${esc(session.user.name)}</h2>
      <p class="muted">${roles.length?'Bu etkinlikte kullanabileceğin roller':'Bu etkinlikte henüz bir rolün yok.'}</p>
      ${roles.map(key=>roleButton(key,allowed,false)).join('')}
      <div class="between">${arrow('panel','Panelim')}<button class="arrow" data-signout>${icon('log-out',17)} Çıkış yap</button></div>
    </div>`
  }
  return `<form data-action="login" class="paper stack">
    <h2>Kamp hesabın</h2>${email}${password()}${errors}${submit('Giriş yap')}
    <div class="between">${arrow('giris/unuttum','Şifremi unuttum')}
      ${available()?arrow('giris/kayit','Kayıt ol'):''}</div></form>`
}

function login(parts) {
  const mode = parts[1]
  const title = ({kayit:'Hesap oluştur',sifre:'Yeni şifre',unuttum:'Şifreni yenile'})[mode] ||
    (session.user?'Hesap ve roller':'Giriş yap')
  const description = session.evaluation?'Değerlendirme ortamında sana verilen hesapla giriş yap. Yalnızca örnek belge ve bilgiler kullan.':session.demo?'Demo ortamında yalnızca örnek bilgiler kullan.':'Hesabınla tüm etkinliklerine ulaşabilirsin.'
  const allowed = workspaceFor(location.hash.slice(2))
  const focus = allowed && allowed.length<Object.keys(accounts).length ? allowed : null
  const sorted = Object.keys(accounts).filter(accountFor).sort((a,b)=>Number(!!focus?.includes(b))-Number(!!focus?.includes(a)))
  const demo = session.demo && !mode
  const aside = demo ? `<div class="ac-demo"><h2>Örnek hesaplar</h2>
    <p class="muted">Bir hesap seçip ${esc(session.event.name)} etkinliğinde o role ait işlemleri dene.</p>
    <div class="ac-roles">${sorted.map(key=>roleButton(key,focus,true)).join('')}</div>
    ${errors}${arrow('etkinlikler','Etkinlikleri incele')}</div>` :
    `<aside class="ac-guest"><img width="260" src="assets/posta.webp" alt="">
    <div><h2>${esc(session.event.name)}</h2><p>${campInfo().range}</p>${arrow('kamp','Kamp rehberi')}</div></aside>`
  return banner({eyebrow:esc(session.event.name),title,description})+
    `<section class="wrap section ac-login">${accessForm(mode)}${aside}</section>`
}

let account,progress,demos=[],version=0
export async function load(route) {
  const serial = ++version
  const key = role()
  const endpoint = {aday:'/admission/mine',katilimci:'/learn',egitmen:'/learn',yardimci:'/learn',juri:'/jury'}[key]
  if(route==='giris'&&session.demo) {
    const response = await api('/auth/demo')
    if(serial===version) demos=response
  } else if(route==='hesap') {
    const response = await api('/auth/profile')
    if(serial===version) account=response
  } else if(route==='panel') {
    const [data] = await Promise.all([endpoint ? api(endpoint) : null,loadNews()])
    if(serial===version) progress=data
  }
}

function nextStep(key) {
  if(key==='aday'){
    const app = progress.application
    if(!app){
      if(!progress.open) return ['Başvurular kapalı','Başvuruya açık etkinlikleri takvimden inceleyebilirsin.','etkinlikler','Etkinlikleri incele']
      return [progress.draft?'Başvurunu tamamla':'Kampa başvur','Öğrenci bilgilerini ve transkriptini hazırlayıp başvuru formuna geçebilirsin.','basvuru',progress.draft?'Taslağa devam et':'Başvuru formunu aç']
    }
    const names = {invited:'Davetini yanıtla',sent:'Başvurun inceleniyor',waitlist:'Yedek listedesin',rejected:'Başvurun sonuçlandı',declined:'Daveti geri çevirdin',accepted:'Katılımın kesinleşti',expired:'Davetinin süresi doldu'}
    return [names[app.status]||'Başvuru durumun','Başvuru kaydını, davetini ve varsa yanıt süreni inceleyebilirsin.','durum','Başvurumu görüntüle']
  }
  if(key==='katilimci'){
    const live=progress.lessons.find(item=>item.open && !item.status)
    if(live)return ['Yoklama açık',live.title+' atölyesine katılımını eğitmenin gösterdiği kodla doğrula.','yoklama/'+live.id,'Yoklamaya katıl']
    const stats=progress.summary
    if(stats?.atRisk)return ['Devam oranını kontrol et','Devam oranın %'+stats.rate+'. Kamp için belirlenen alt sınır %'+stats.threshold+'.','yoklama','Yoklamalarım']
    if(session.event.phase==='jam')return ['Takımınla buluş','İş bölümünü güncelle, geliştirme günlüğüne not ekle ve oyununuzu teslim et.','takim','Takımıma git']
    if(session.event.phase==='results')return ['Kamp sonuçları','Jüri sonuçlarına ve ödül kazanan takımlara göz at.','sonuclar','Sonuçları görüntüle']
    return ['Atölyelerini keşfet','Programını incele, eğitim materyallerine ulaş ve eğitmenlerine soru sor.','egitimler','Eğitimlerimi aç']
  }
  if(key==='egitmen'||key==='yardimci'){
    const own=progress.lessons.filter(item=>item.assigned)
    return [own.length?own.length+' atölyede görevlisin':'Henüz atölye atanmadı','Sana atanan oturumların materyallerini düzenleyebilir, yoklama alabilir ve soruları yanıtlayabilirsin.','egitmen','Atölyelerimi aç']
  }
  if(key==='juri'){
    if(progress.closed)return ['Değerlendirme kapandı','Etkinliğin sonuçlarını ve kazanan oyunları inceleyebilirsin.','sonuclar','Sonuçları görüntüle']
    const left=progress.games.filter(game=>!progress.reviews.some(r=>r.submission_id===game.id&&r.final))
    return [left.length?left.length+' oyun değerlendirme bekliyor':progress.games.length?'Değerlendirmen tamamlandı':'Henüz oyun teslim edilmedi',
      'Oyunları incele, puanlarını kaydet ve takımlara yazılı geri bildirim ver.','juri','Puan kartlarımı aç']
  }
  if(key==='organizator')return ['Kamp yönetimi','Başvuruları değerlendir, takım listelerini düzenle ve oyun teslimlerini takip et.','yonetim','Kampı yönet']
  return ['Etkinlik yönetimi','Yeni kamp oluştur, yayın tarihlerini belirle ve ekip üyelerinin yetkilerini düzenle.','sistem','Etkinlikleri yönet']
}

function panel(){
  const key=role(),person=profile()
  const [title,text,path,action]=nextStep(key)
  const links=[...routes[key]]
  if(['katilimci','egitmen','yardimci','juri'].includes(key))links.push(['belgeler','Belgelerim','scroll-text'])
  links.push(['bildirimler','Bildirimlerim','bell'])
  const news = getNews().slice(0,2)
  const stats = key==='katilimci' && progress.summary
  return banner({title:'Panelim',eyebrow:esc(person.name)+' · '+esc(person.label),description:esc(session.event.name)+' · '+campInfo().range})+`
  <div class="wrap section ac-board">
    <section class="ac-next paper">
      ${stamp('JAM ADASI','compass')}
      <span class="eyebrow">Sıradaki adım</span><h2>${esc(title)}</h2><p>${esc(text)}</p>
      <div class="row"><a class="btn sun" href="#/${path}">${action} ${icon('arrow-right',18)}</a>
      ${key==='katilimci'?arrow('jam','Game Jam'):''}</div>
    </section>
    <section class="ac-shortcuts">
      <h2>Hızlı erişim</h2>
      <nav aria-label="Panel bağlantıları">${links.map(([url,label,symbol])=>`
        <a class="ac-jump" href="#/${url}">${icon(symbol,19)}<span>${label}</span>
        ${url==='yoklama'&&stats?.completed?`<small>Devam %${stats.rate}</small>`:''}${icon('chevron-right',16)}</a>`).join('')}</nav>
    </section>
    <section class="ac-news">
      <div class="between"><h2>Duyurular</h2>${arrow('duyurular','Tümü')}</div>
      <div class="news-list">${news.length?rows(news):'<p class="muted">Bu etkinlikte henüz duyuru yok.</p>'}</div>
    </section>
    <div class="ac-all between"><div class="row">${arrow('hesap','Hesabım')}
      ${session.demo||choices().length>1?arrow('giris','Rol değiştir'):''}</div>${arrow('etkinlikler','Tüm etkinlikler')}</div>
  </div>`
}

function settings(){
  const person=profile()
  return banner({eyebrow:esc(session.event.name),title:'Hesabım',description:'Profilini düzenle veya erişim bilgilerini güncelle.'})+`
  <section class="wrap section ac-settings">
    <aside class="ac-passport paper">
      <div class="ac-pass-id"><img src="assets/avatar-${account.avatar}.webp" alt=""><div><small>${esc(person.label)}</small><h2>${esc(account.name)}</h2></div></div>
      <div class="ac-pass-bottom"><div><strong>${esc(session.event.name)}</strong><p>${campInfo().range}<br>${campInfo().place}</p></div>${stamp('JAM ADASI','sailboat')}</div>
    </aside>
    <div class="stack ac-edit">
      <form class="paper stack" data-action="profile"><h2>Profil bilgileri</h2>
        <label class="field">Ad soyad<input name="name" required minlength="2" maxlength="80" autocomplete="name" value="${esc(account.name)}"></label>
        <div><strong>E-posta</strong><p class="muted">${esc(account.email)}</p></div>
        <fieldset class="ac-faces"><legend>Profil resmi</legend>
          <div>${Array.from({length:8},(_,i)=>`<label><input type="radio" name="avatar" value="${i+1}" ${account.avatar===i+1?'checked':''} aria-label="Profil resmi ${i+1}"><img width="54" height="54" src="assets/avatar-${i+1}.webp" alt=""></label>`).join('')}</div>
        </fieldset>
        <label class="field">Hakkımda<textarea name="bio" maxlength="260" placeholder="Takımına kendinden bahset…">${esc(account.bio)}</textarea></label>
        ${errors}<div class="row"><button class="btn">Profili kaydet ${icon('check',19)}</button></div>
      </form>
      <form class="paper stack" data-action="password"><h2>Şifre değiştir</h2>
        <p class="muted">Şifreni değiştirdiğinde diğer cihazlardaki oturumların kapanır.</p>
        ${password('current','Mevcut şifre')}${replacement}${errors}
        <div class="between"><button class="btn">Şifreyi değiştir</button>${arrow('giris/unuttum','Şifremi unuttum')}</div>
      </form>
    </div>
    <button class="arrow" data-signout>${icon('log-out',18)} Çıkış yap</button>
  </section>`
}

export function render(route,parts){
  if(route==='giris'||!session.user)return login(parts)
  if(route==='hesap')return settings()
  return panel()
}

async function submitting(container,fn) {
  if(container.getAttribute('aria-busy')==='true')return
  const buttons = container.querySelectorAll('button')
  const error = container.querySelector('.ac-error')
  error.hidden=true
  buttons.forEach(b=>b.disabled=true)
  container.setAttribute('aria-busy','true')
  try { await fn() }
  catch(e) { error.textContent=e.message;error.hidden=false;error.focus() }
  finally {
    buttons.forEach(b=>b.disabled=false)
    container.removeAttribute('aria-busy')
  }
}
function enter(user,requested) {
  session.user=user
  const allowed=workspaceFor(location.hash.slice(2))
  const preference = requested || user.roles.find(key=>allowed?.includes(key))
  setRole(user.roles.includes(preference)?preference:user.roles[0]||'aday')
  if(location.hash==='#/giris/davet')return go('durum/davet')
  goToWorkspace()
}

export function mount(root,route,parts){
  root.querySelectorAll('[data-switch]').forEach(button=>button.onclick=()=>enter(session.user,button.dataset.switch))
  root.querySelectorAll('[data-demo]').forEach(button=>button.onclick=()=>submitting(button.closest('.ac-demo'),async()=>{
    const result=await api('/auth/demo',{id:Number(button.dataset.demo)})
    enter(result.user,button.dataset.role)
  }))
  const logout=root.querySelector('[data-signout]')
  if(logout)logout.onclick=async()=>{
    await api('/auth/logout',{})
    session.user=null
    setRole('ziyaretci')
    if(session.event.state==='draft')location.assign('/#/')
    else go('')
  }
  root.querySelectorAll('form[data-action]').forEach(form=>form.onsubmit=e=>{
    e.preventDefault()
    submitting(form,async()=>{
      const action=form.dataset.action
      const data=Object.fromEntries(new FormData(form))
      if('confirm' in data){
        if(data.password!==data.confirm)throw new Error('İki şifre eşleşmiyor.')
        if(data.password.trim().length<12)throw new Error('En az 12 karakterli bir şifre kullan.')
        delete data.confirm
      }
      if(action==='profile')data.avatar=Number(data.avatar)
      if(action==='reset')data.token=parts[2]
      const result=await api('/auth/'+action,data)
      if(action==='profile'||action==='password'){
        refresh()
        toast(action==='profile'?'Profilin güncellendi.':'Şifren değişti. Diğer oturumların kapatıldı.')
      } else if(result.user) {
        if(action==='reset')history.replaceState(history.state,'','#/giris')
        enter(result.user)
      } else {
        const demoLink=session.demo&&result.link
        const msg=action==='register'?'Bu adresle yeni bir hesap açılabiliyorsa etkinleştirme bağlantını e-posta ile alacaksın. Kayıtlıysan hesabına giriş yap.':
          'Bu adresle etkin bir hesabın varsa bağlantını e-posta ile alacaksın.'
        form.innerHTML=`<h2 tabindex="-1">${demoLink?'Demo bağlantın hazır':'E-postanı kontrol et'}</h2>
          <p role="status">${demoLink?'Yerel deneme için tek kullanımlık bağlantıyı buradan açabilirsin.':msg}</p>
          ${demoLink?`<a class="btn sun" href="${esc(result.link)}">Şifremi belirle ${icon('arrow-right',18)}</a>`:''}
          ${arrow('giris','Girişe dön')}`
        form.querySelector('h2').focus()
      }
    })
  })
}
