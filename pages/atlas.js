import {banner,icon,esc,workspaceFor} from '../core.js';
import {session} from '../client.js';

const groups=[
 ['Kampı keşfet','iskele',[
   ['','Ada haritası'],['kamp','Kamp rehberi'],['program','Kamp programı'],['sss','Sık sorulan sorular'],['duyurular','Duyurular'],['etkinlikler','Etkinlikler']
 ]],
 ['Başvuru ve hesap','yelken',[
   ['giris','Giriş ve hesap seçimi'],['basvuru','Başvuru formu'],['durum','Başvuru sonucu ve davet'],['panel','Panelim'],['hesap','Hesap tercihleri'],['bildirimler','Bildirimler'],['belgeler','Belgelerim']
 ]],
 ['Oyunlar ve arşiv','amfi',[
   ['jam','Game Jam'],['oyunlar','Oyunlar ve halk oylaması'],['sonuclar','Sonuçlar ve ödüller'],['arsiv','Geçmiş kamplar'],['galeri','Kamp albümü'],['belge','Belge doğrulama']
 ]],
 ['Katılımcı','atolye',[
   ['egitimler','Eğitimlerim'],['yoklama','Yoklama kaydı'],['takim','Takımım'],['teslim','Oyun teslimi']
 ]],
 ['Atölye ve jüri','kare-2',[
   ['egitmen','Atölye yönetimi'],['egitmen/destek','Destek talepleri'],['hakedis','Hakediş dökümü'],['juri','Jüri değerlendirmesi']
 ]],
 ['Kamp yönetimi','liman',[
   ['yonetim','Kampa genel bakış'],['yonetim/basvurular','Başvurular ve davetler'],['yonetim/puanlama','Seçim ölçütleri'],['yonetim/egitimler','Eğitim planı'],['yonetim/takimlar','Takım dağılımı'],['yonetim/teslimler','Oyun teslimleri'],['yonetim/oduller','Jüri ve ödüller'],['yonetim/raporlar','Kamp raporları']
 ]],
 ['Organizasyon','kare-4',[
   ['organizasyon','Organizasyon işleri'],['organizasyon/ayarlar','Etkinlik ayarları'],['organizasyon/butce','Bütçe'],['organizasyon/kaynaklar','Kaynaklar ve ikram'],['organizasyon/sponsorlar','Sponsorlar'],['organizasyon/gorevler','Görev dağılımı'],['organizasyon/duyurular','Duyuru ve hatırlatma'],['organizasyon/belgeler','Belge yönetimi'],['galeri/onay','Albüm onayı']
 ]],
 ['Sistem yönetimi','kutuphane',[
   ['sistem','Etkinlik yönetimi'],['sistem/kullanicilar','Kullanıcılar ve roller']
 ]]
];
function visible([path]){
 const required=workspaceFor(path);
 return !required||session.user?.roles.some(k=>required.includes(k))||session.user&&required.includes('aday');
}
export function render(){
 return banner({eyebrow:esc(session.event.name),title:'Site haritası',description:session.user?'Bu etkinlikte kullanabileceğin sayfalar.':'Kişisel sayfalarını görmek için giriş yap.'})+`
 <section class="wrap section atlas">
 <div class="atlas-grid">${groups.map(([title,img,items])=>{
 const entries=items.filter(visible);
 return entries.length?`<article>
 <div class="atlas-scene"><img src="assets/${img}.webp" alt=""><div><span class="eyebrow">BAÜN · ${session.event.start.slice(0,4)}</span><h2>${title}</h2></div></div>
 <nav aria-label="${title}">${entries.map(([path,label])=>`<a href="#/${path}">${label} ${icon('arrow-up-right',17)}</a>`).join('')}</nav>
 </article>`:''}).join('')}</div>
 </section>`;
}
