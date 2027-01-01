import {banner,icon,role,setRole} from '../core.js';

const groups=[
 ['Kampı keşfet','iskele','ziyaretci','Ziyaretçi',[
   ['','Ada haritası'],['kamp','Kamp rehberi'],['program','Haftalık program'],['program/ses','Atölye tanıtımı'],['sss','Sık sorulan sorular'],['duyurular','Duyurular'],['duyurular/rota','Duyuru detayı'],['etkinlikler','Etkinlikler']
 ]],
 ['Başvuru ve kabul','yelken','aday','Başvuru sahibi',[
   ['giris','Giriş ve rol seçimi','ziyaretci'],['basvuru','Başvuru formu','ziyaretci'],['durum','Başvuru sonucu ve davet'],['panel','Aday günlüğü'],['hesap','Hesap tercihleri']
 ]],
 ['Kamp günlüğü','atolye','katilimci','Katılımcı',[
   ['panel','Katılımcı günlüğü'],['hesap','Kamp kartı ve profil'],['egitimler','Eğitimlerim'],['egitimler/ses','Ders notları ve sorular'],['yoklama','Yoklama kaydı'],['yoklama/ses','Kodla katılım'],['belgeler','Belgelerim']
 ]],
 ['Takım ve yarışma','degirmen','katilimci','Katılımcı',[
   ['takim','Poyraz ve görevleri'],['takim/gunluk','Takım günlüğü'],['takim/destek','Eğitmenden destek'],['jam','Tema ve fikir kartları'],['teslim','Oyun teslimi']
 ]],
 ['Oyunlar ve arşiv','amfi','ziyaretci','Ziyaretçi',[
   ['oyunlar','Oyunlar ve halk oylaması'],['oyun/kiyi','Kıyı Çizgisi'],['oyun/fener','Gece Feneri'],['oyun/ruzgari','Rüzgârı Yakala'],['sonuclar','Sonuçlar ve ödüller'],['arsiv','2026 arşivi'],['galeri','Kamp albümü'],['galeri/kare-1','Kartpostal ve yorumlar'],['belge','Belge doğrulama'],['belge/ADA-27-014','Örnek katılım belgesi']
 ]],
 ['Atölye yönetimi','kare-2','egitmen','Eğitmen',[
   ['panel','Eğitmen günlüğü'],['egitmen','Eğitmen ve yardımcı seçimi'],['egitmen/ses','Ders yönetimi ve yoklama'],['egitmen/destek','Destek talepleri'],['hakedis','Hakediş dökümü']
 ]],
 ['Jüri masası','gece','juri','Jüri',[
   ['panel','Jüri günlüğü'],['juri','Atanan oyunlar'],['juri/kiyi','Kıyı Çizgisi puan kartı'],['juri/fener','Gece Feneri puan kartı'],['juri/ruzgari','Rüzgârı Yakala puan kartı']
 ]],
 ['Kamp yönetimi','liman','organizator','Organizatör',[
   ['panel','Organizatör günlüğü'],['yonetim','Kampa genel bakış'],['yonetim/basvurular','Başvurular ve davetler'],['yonetim/puanlama','Seçim ölçütleri'],['yonetim/takimlar','Takım dağılımı'],['yonetim/teslimler','Jam ve teslimler'],['yonetim/oduller','Jüri ve ödüller'],['yonetim/raporlar','Kamp raporları']
 ]],
 ['Organizasyon','kare-4','organizator','Organizatör',[
   ['organizasyon','Organizasyon işleri'],['organizasyon/ayarlar','Etkinlik ayarları'],['organizasyon/butce','Bütçe'],['organizasyon/kaynaklar','Kaynaklar ve ikram'],['organizasyon/gorevler','Görev dağılımı'],['organizasyon/duyurular','Duyuru ve hatırlatma'],['organizasyon/belgeler','Belge yönetimi'],['hakedis','Hakediş onayı'],['galeri/onay','Albüm onayı']
 ]],
 ['Sistem yönetimi','kutuphane','yonetici','Sistem yöneticisi',[
   ['panel','Yönetici günlüğü'],['sistem','Etkinlik yönetimi'],['sistem/kullanicilar','Kullanıcılar ve roller']
 ]]
];
const labels=[...new Set(groups.map(g=>g[3]))];
export function render(){
 return banner({art:'liman',eyebrow:'Jam Adası · Tasarım önizlemesi',title:'Tüm ekranlar',description:'Bir sayfa seçtiğinde ilgili örnek hesaba geçersin. Buraya dönmek için tarayıcının geri tuşunu veya menüyü kullan.'})+`
 <section class="wrap section atlas">
 <div class="tabs">${['Tümü',...labels].map((s,i)=>`<button data-group="${i}" aria-selected="${i===0}">${s}</button>`).join('')}</div>
 <div class="atlas-grid">${groups.map(([title,img,key,who,items],i)=>`<article data-group-id="${labels.indexOf(who)+1}">
 <div class="atlas-scene"><img src="assets/${img}.webp" alt=""><div><span class="eyebrow">${String(i+1).padStart(2,'0')} · ${who}</span><h2>${title}</h2></div></div>
 <nav aria-label="${title}">${items.map(([path,label,as])=>`<a href="#/${path}" data-role="${as||key}">${label} ${icon('arrow-up-right',17)}</a>`).join('')}</nav>
 </article>`).join('')}</div>
 </section>`;
}
let group=0,fromAtlas=false,offset=0;
export function mount(root){
 const sections=root.querySelectorAll('[data-group-id]');
 const tabs=root.querySelectorAll('[data-group]');
 function filter(){
   tabs.forEach(b=>b.setAttribute('aria-selected',+b.dataset.group===group));
   sections.forEach(el=>el.hidden=group!==0&&+el.dataset.groupId!==group);
 }
 if(fromAtlas){filter();window.scrollTo(0,offset);fromAtlas=false}
 else group=0;
 tabs.forEach(b=>b.onclick=()=>{group=+b.dataset.group;filter()});
 root.querySelectorAll('[data-role]').forEach(a=>a.onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey)return;
    offset=window.scrollY;fromAtlas=true;
    if(role()!==a.dataset.role)setRole(a.dataset.role);
 });
}
