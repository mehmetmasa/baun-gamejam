import {icon,banner,stamp,esc,toast,read,save,go,refresh,profile,role,campInfo,setRole,goToWorkspace,workspaceFor,dialog} from '../core.js';
import {rows,getNews} from './news.js';
import {dayEvents} from './learn.js';
import {teamProgress} from './team.js';

const roleActions={
 aday:'Başvuru sonucu ve davet',
 katilimci:'Eğitim, takım ve teslim',
 egitmen:'Dersler ve yoklama',
 juri:'Oyun değerlendirme',
 organizator:'Başvuru ve ekip yönetimi',
 yonetici:'Etkinlikler ve yetkiler'
};
function roleChoice(key,expected){
 const person=profile(key);
 const avatar=key==='aday'?'<span class="ac-invite">'+icon('mail-open',22)+'</span>':`<img src="assets/avatar-${person.id}.webp" alt="">`;
 return `<button type="button" class="ac-choice${expected?' ac-expected':''}" data-choose="${key}">
   ${avatar}<span><strong>${person.label}</strong><small>${roleActions[key]}</small></span>${icon('chevron-right',17)}
 </button>`;
}

function login(){
 const signed=!!profile().id;
 const allowed=workspaceFor(location.hash.slice(2));
 const choices=Object.keys(roleActions);
 const focused=allowed&&allowed.length<choices.length;
 if(focused)choices.sort((a,b)=>Number(allowed.includes(b))-Number(allowed.includes(a)));
 const draft=read('applicationDraft',null);
 const saved=read('application',null);
 const rolesFirst=signed||focused||!saved;
 const noRecord=`<div class="paper stack">
   <h2>${draft?'Başvuru taslağın':'Kampa başvur'}</h2>
   <p class="muted">${draft?'Taslağın bu tarayıcıda kayıtlı. Kaldığın adımdan devam edebilirsin.':'Bu tarayıcıda henüz başvuru yok. Başvurunu gönderdikten sonra e-posta adresinle buradan sonucunu takip edebilirsin.'}</p>
   <a class="btn" href="#/basvuru">${draft?'Başvuruya devam et':'Başvuru formunu aç'} ${icon('arrow-right',17)}</a>
  </div>`;
 const access=saved?`<form data-access class="paper stack">
   <h2>Başvuruma eriş</h2>
   <p class="muted">Başvuruyu gönderirken kullandığın e-posta adresini gir.</p>
   <label class="field">E-posta adresi<input type="email" name="mail" autocomplete="email" placeholder="deniz@example.com" maxlength="100" aria-describedby="ac-error" required></label>
   <p id="ac-error" class="fine" role="alert" hidden></p>
   <button class="btn sun">Giriş bağlantısı al ${icon('mail',18)}</button>
   <p class="fine muted">Bağlantı bu ekranda açılır. Önizlemede e-posta gönderilmez.</p>
  </form>`:noRecord;
 const accounts=`<div class="ac-demo">
   <h2>Örnek hesaplar</h2>
   <p class="muted">Bir rol seçerek o role ait işlemleri dene.</p>
   <div class="ac-roles">${choices.map(key=>roleChoice(key,focused&&allowed.includes(key))).join('')}</div>
   <a class="arrow" href="#/">Ziyaretçi olarak keşfet ${icon('arrow-right',17)}</a>
  </div>`;
 return banner({eyebrow:'Jam Adası · 2027',title:signed?'Rol değiştir':'Giriş yap',
   description:signed?'Seçtiğin rolün paneline geçersin.':saved?'Bu tarayıcıda gönderdiğin başvuruyu açabilir veya örnek bir hesap seçebilirsin.':'Bir örnek hesap seçebilir veya kendi kamp başvurunu oluşturabilirsin.'})+`
 <section class="wrap section ac-login ${rolesFirst?'roles-first':''}">
   ${rolesFirst?accounts+access:access+accounts}
 </section>`;
}
const routes={
 aday:[['program','Kamp programı','calendar-days'],['sss/basvuru','Başvuru hakkında sorular','circle-help'],['kamp','Kamp rehberi','compass']],
 egitmen:[['egitmen','Atölyelerim','notebook-pen'],['egitmen/destek','Takım desteği','messages-square'],['hakedis','Hakediş','wallet']],
 juri:[['juri','Değerlendirme','clipboard-check'],['oyunlar','Oyunlar','gamepad-2'],['sonuclar','Sonuçlar ve ödüller','trophy']],
 organizator:[['yonetim/basvurular','Başvurular','inbox'],['yonetim/takimlar','Takımlar','users-round'],['yonetim/teslimler','Oyun teslimleri','package-open'],['yonetim/oduller','Jüri ve ödüller','trophy'],['organizasyon','Organizasyon','calendar-days'],['galeri/onay','Albüm onayı','image']],
 yonetici:[['sistem','Etkinlikler','calendar-days'],['sistem/kullanicilar','Kullanıcılar','users-round'],['organizasyon/ayarlar','Kamp ayarları','settings']]
};
function candidateStep(){
 const application=read('application',null);
 if(!application&&read('applicationDraft',null))return ['Başvuru · 2027','Başvuru taslağın kayıtlı','Kaldığın adımdan devam ederek başvurunu tamamlayabilirsin.','basvuru','Başvuruya devam et'];
 const state=application?.status||'invited';
 const messages={
  invited:['Davetini yanıtla','Kampa katılmak için davetini belirtilen süre içinde kabul et.','Daveti aç'],
  sent:['Başvurun inceleniyor','Değerlendirme bittiğinde sonucunu başvuru sayfanda görebilirsin.','Başvurumu görüntüle'],
  waitlist:['Yedek listedesin','Kontenjan açılırsa sırana göre davet alabilirsin.','Sıramı kontrol et'],
  rejected:['Başvurun sonuçlandı','Başvuru sonucunu ve değerlendirme bilgisini inceleyebilirsin.','Sonucu görüntüle'],
  declined:['Davetini geri çevirdin','Yanıtın kaydedildi. Bu yılki etkinliği duyurulardan takip edebilirsin.','Yanıtımı görüntüle'],
  accepted:['Katılımın kesinleşti','Katılımcı olarak eğitimlerine, takımına ve oyun teslimine ulaşabilirsin.','Katılımcı paneline geç']
 };
 const [title,text,label]=messages[state]||messages.sent;
 return [application?'Başvuru · 2027':'Örnek başvuru · 2027',title,text,state==='accepted'?'panel':'durum',label];
}
function training(){
 const lessons=Array.from({length:5},(_,i)=>dayEvents(i).find(event=>event.lesson)?.lesson).filter(Boolean);
 const records=read('attendance',['ilk-sahne','hareket']);
 const live=lessons.find(item=>item.id===read('lessonActive','ses'));
 return {live,checked:live&&records.includes(live.id),count:lessons.filter(item=>records.includes(item.id)).length,total:lessons.length};
}
function participant(){
 const {live,checked,count,total}=training();
 const jam=read('adminJam',{stage:'Jam başladı',theme:'İki Yaka'});
 const draft=read('gameDraft',null),game=read('submission',null);
 const {total:taskCount,done,open,last}=teamProgress();
 const preparing=jam.stage==='Hazırlık';
 const stage=!open&&jam.stage==='Jam başladı'?'Teslimler kapandı':jam.stage;
 const checkin=live?'yoklama/'+live.id:'yoklama';
 const links=[
  ['program','Kamp programı','calendar-days'],
  ['egitimler','Eğitimlerim','book-open',count+' / '+total+' atölye'],
  [checkin,'Yoklama','scan-line',checked?'Kaydedildi':live?'Açık':'Kapalı'],
  ['takim','Takımım','users-round',done+' / '+taskCount+' görev'],
  ['jam','Game Jam','timer',stage],
  ['teslim','Oyun teslimi','package-open',game?'Teslim edildi':preparing?'Açılmadı':!open?'Kapandı':draft?'Taslak':last+' · 16.00'],
  ['belgeler','Belgelerim','scroll-text']
 ];
 let step;
 if(game)step=['Oyun teslim edildi',game.title,'Poyraz takımının teslim kaydını ve son sürümünü görüntüle.','teslim','Teslimi incele'];
 else if(!preparing&&!open)step=['Game Jam · '+stage,'Teslimler kapandı','Jüri sunumları ve ödül töreni saatlerine final günü programından ulaşabilirsin.','program/16','Final programını aç'];
 else if(draft&&open)step=['Oyun teslimi','Taslağın hazır','Takımın adına gönderim yapmak için kayıtlı taslağı kontrol edip teslimi onayla.','teslim','Taslağa devam et'];
 else if(live&&!checked)step=['Yoklama açık',live.title,live.room+' · '+live.day+' Mayıs, 10.00–12.00. Eğitmenin gösterdiği altı haneli kodu girerek katılımını kaydet.',checkin,'Yoklamaya katıl',['egitimler/'+live.id,'Ders notları']];
 else if(preparing)step=['Atölyeler','Eğitimlerine devam et','Atölye notlarını incele, alıştırmaları tamamla ve eğitmenine sorularını ilet.','egitimler','Eğitimlerimi aç'];
 else if(!taskCount||done<taskCount)step=['Game Jam · '+jam.theme,'Takım görevlerini gözden geçir',taskCount?'Poyraz takımında '+(taskCount-done)+' açık görev var. Görev dağılımını kontrol et ve tamamladıklarını işaretle.':'Takımınla yapılacak işleri belirle ve ilk görevi ekle.','takim','Takımıma git',['jam','Jam temasını gör']];
 else step=['Game Jam · '+jam.theme,'Oyununuzu teslim edin','Takım görevleriniz tamamlandı. Oyununuzu '+last+' saat 16.00’ya kadar gönderin.','teslim','Teslim sayfasını aç'];
 return {step,links};
}
function nextStep(key){
 if(key==='aday')return candidateStep();
 if(key==='egitmen'){
  const {live}=training();
  return live?['Yoklama açık',live.title,live.day+' Mayıs · '+live.room+'. Katılım listesini kontrol et ve oturum bittiğinde yoklamayı kapat.','egitmen/'+live.id,'Yoklamayı yönet']:
   ['Eğitmen','Atölyelerini yönet','Ders notlarını güncellemek veya yoklama başlatmak için atölyeni seç.','egitmen','Atölyelerime git'];
 }
 if(key==='juri'){
  const assigned=read('juryAssignments',{}),scores=read('scores',{});
  const games=['kiyi','fener','ruzgari'].filter(id=>!assigned[id]||assigned[id].includes('Nehir Kurt'));
  const left=games.filter(id=>!scores[id]?.final);
  return ['Jüri · 2026',left.length?left.length+' oyun değerlendirme bekliyor':games.length?'Değerlendirmen tamamlandı':'Henüz oyun atanmadı',
   left.length?'Sana atanan oyunları dene ve her ölçüt için puanını gir.':'Atamalarını ve değerlendirme durumunu listeden takip edebilirsin.','juri',left.length?'Oyunları değerlendir':'Atamalarımı gör'];
 }
 if(key==='organizator')return ['Organizatör · 2027','Kamp yönetimi','Başvuruları sırala, takım listelerini düzenle ve oyunları jüriye ata.','yonetim','Kampı yönet'];
 return ['Sistem yöneticisi','Etkinlik yönetimi','Yeni kamp oluştur, yayın tarihlerini belirle ve ekip üyelerinin erişimlerini düzenle.','sistem','Etkinlikleri düzenle'];
}
function passport(person){
 return `<aside class="ac-passport paper">
 <div class="ac-pass-id"><img src="assets/avatar-${person.id}.webp" alt=""><div><small>${person.label}</small><h2>${esc(person.name)}</h2></div></div>
 <div class="ac-pass-bottom"><div><strong>Jam Adası</strong><p>${role()==='juri'?'11–17 Mayıs 2026':campInfo().range}<br>${campInfo().place}</p></div>${stamp('JAM ADASI','sailboat').replace('2027',role()==='juri'?'2026':'2027')}</div>
 </aside>`;
}
function panel(){
 const key=role(),person=profile();
 const {step,links}=key==='katilimci'?participant():{step:nextStep(key),links:routes[key]};
 const [note,title,text,path,action,secondary]=step;
 const mainAction=key==='aday'&&path==='panel'?`<button class="btn sun" data-choose="katilimci">${action} ${icon('arrow-right',18)}</button>`:
   `<a class="btn sun" href="#/${path}">${action} ${icon('arrow-right',18)}</a>`;
 return banner({title:'Panelim',eyebrow:esc(person.name)+' · '+person.label,description:(key==='juri'?'11–17 Mayıs 2026':campInfo().range)+' · '+campInfo().place})+`
 <div class="wrap section ac-board">
  <section class="ac-next paper">
   <span class="eyebrow">${esc(note)}</span><h2>${esc(title)}</h2><p>${esc(text)}</p>
   <div class="row">${mainAction}${secondary?`<a class="arrow" href="#/${secondary[0]}">${secondary[1]} ${icon('arrow-up-right',17)}</a>`:''}</div>
  </section>
  <section class="ac-shortcuts">
   <h2>${key==='katilimci'?'Kamp adımları':'Hızlı erişim'}</h2>
   <nav aria-label="Panel bağlantıları">${links.map(([url,label,symbol,progress])=>`<a class="ac-jump" href="#/${url}">${icon(symbol,19)}<span>${label}</span>${progress?`<small>${esc(progress)}</small>`:''}${icon('chevron-right',16)}</a>`).join('')}</nav>
  </section>
  <section class="ac-news">
  ${person.notify===false?`<h2>Duyurular</h2><p class="muted">Paneldeki kamp duyurularını gizledin.</p><a class="arrow" href="#/hesap">Tercihlerimi düzenle ${icon('arrow-right',17)}</a>`:
    `<div class="between"><h2>Duyurular</h2><a class="arrow" href="#/duyurular">Tümü ${icon('arrow-up-right',18)}</a></div>
    <div class="news-list">${rows(getNews().slice(0,2))}</div>`}
  </section>
  <div class="ac-all between"><div class="row"><a class="arrow" href="#/hesap">${icon('settings-2',17)} Hesabım</a><a class="arrow" href="#/giris">Rol değiştir ${icon('arrow-up-right',17)}</a></div>
   <a class="arrow" href="#/etkinlikler">Tüm etkinlikler ${icon('arrow-up-right',17)}</a></div>
 </div>`;
}
function settings(){
 const person=profile();
 return banner({eyebrow:'Kamp kartı',title:'Hesabım',description:'Adadaki profilini ve bildirim tercihlerini düzenle.'})+`
 <section class="wrap section ac-settings">
 <div>${passport(person)}<button class="arrow" data-logout>${icon('log-out',18)}Çıkış yap</button></div>
 <form class="paper stack" data-profile><h2>Profil bilgileri</h2><div class="grid2">
 <label class="field">Ad soyad<input name="name" required minlength="2" maxlength="64" value="${esc(person.name)}"></label>
 <label class="field">E-posta<input name="email" type="email" maxlength="100" placeholder="E-posta adresin" value="${esc(person.email)}"></label></div>
 <label class="field">Hakkımda<textarea name="bio" maxlength="260" placeholder="Takımına kendinden bahset…">${esc(person.bio)}</textarea></label>
 <h3>Hatırlatmalar</h3>
 <label class="row"><input type="checkbox" name="notify" ${person.notify===false?'':'checked'}> Kamp duyurularını panelimde göster</label>
 <div class="between"><button class="btn">Kaydet ${icon('check',19)}</button><a class="arrow" href="#/giris">Rol değiştir ${icon('arrow-right',18)}</a></div></form></section>`;
}
export function render(route){
 if(route==='giris'||!profile().id)return login();
 if(route==='hesap')return settings();
 return panel();
}
export function mount(root){
 root.querySelectorAll('[data-choose]').forEach(btn=>btn.onclick=()=>{setRole(btn.dataset.choose);goToWorkspace()});
 const visitor=root.querySelector('.ac-demo a');
 if(visitor)visitor.onclick=()=>setRole('ziyaretci');
 const access=root.querySelector('[data-access]');
 if(access){
   const field=access.elements.mail,error=access.querySelector('#ac-error');
   field.oninput=()=>{error.hidden=true;field.removeAttribute('aria-invalid')};
   access.onsubmit=e=>{
    e.preventDefault();
    const email=field.value.trim(),stored=read('application',null);
    if(!stored?.email||stored.email.trim().toLowerCase()!==email.toLowerCase()){
      error.textContent='Bu tarayıcıda bu adresle gönderilmiş bir başvuru bulunamadı. Adresi kontrol et veya örnek hesaplardan birini seç.';
      error.hidden=false;field.setAttribute('aria-invalid','true');field.focus();return;
    }
    const key=stored.status==='accepted'?'katilimci':'aday';
    const d=dialog('Giriş bağlantın hazır',`<div class="stack"><p><b>${esc(email)}</b> için giriş bağlantısı oluşturuldu.</p><button data-login class="btn sun">${key==='aday'?'Başvuru durumumu aç':'Panelimi aç'} ${icon('arrow-right')}</button><small class="muted">Bu örnek bağlantı yalnızca yerel önizlemede çalışır.</small></div>`);
    d.querySelector('[data-login]').onclick=()=>{setRole(key);d.close();goToWorkspace()};
   };
 }
 const prefs=root.querySelector('[data-profile]');
 if(prefs){
  prefs.onsubmit=e=>{
   e.preventDefault();const data=Object.fromEntries(new FormData(prefs));
   data.name=data.name.trim();data.notify=!!data.notify;
   if(data.name.length<2){toast('Adını kontrol et.');return}
   save('profile-'+role(),data);refresh();toast('Profilin güncellendi.')
  };
  root.querySelector('[data-logout]').onclick=()=>{setRole('ziyaretci');go('')}
 }
}
