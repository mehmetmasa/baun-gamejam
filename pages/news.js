import {banner,icon,read,save,esc,stamp,role,toast,registration,keepView,viewState} from '../core.js';
const news=[
 {id:'rota',title:'Beş günlük atölye programı hazır',date:'18 Nisan 2027',label:'Program',art:'atolye',text:'İlk sahneni kurduktan sonra harekete, sese ve bölüm tasarımına geçeceksin. Cuma sabahını prototipleri birlikte oynamaya ayırdık.\n\nAtölyeler her sabah 10.00’da başlıyor. Günlük programda her oturumun mekânını, eğitmenini ve yanında getirmen gerekenleri bulabilirsin.',path:'program',action:'Programı incele'},
 {id:'basvuru',title:'Jam Adası’na başvurular açıldı',date:'8 Nisan 2027',label:'Başvuru',art:'iskele',text:'10–16 Mayıs’ta Çağış Kampüsü’nde buluşuyoruz. Programlama veya oyun tasarımı alanlarından birini seçerek bireysel başvuru yapabilirsin.\n\nBaşvuru için güncel transkriptini PDF olarak hazırla. Son gün 25 Nisan Pazar, saat 23.59. Takımını şimdiden kurman gerekmiyor.',path:'basvuru',action:'Başvurunu hazırla'},
 {id:'oyunlar',title:'Geçen yılın oyunları yeniden sahnede',date:'27 Mart 2027',label:'Arşiv',art:'amfi',text:'2026’nın teması “Yönünü Bul” idi. Poyraz, Mavi Saat ve İmbat bu iki kelimeyi üç farklı oyuna dönüştürdü.\n\nKıyı Çizgisi’nde küçük bir tekneyi yönlendir, Gece Feneri’nde ışığı takip et veya Rüzgârı Yakala’da gökyüzüne çık. Hepsi tarayıcıda oynanabiliyor.',path:'oyunlar',action:'Oyunlara göz at'}
];
export function getNews(){
 const extra=read('announcements',[]);
 return [...extra.map((item,i)=>({...item,id:'not-'+(extra.length-i),label:'Kamptan',art:'yelken',path:'duyurular',action:'Tüm duyurular'})),...news];
}
export function rows(items){
 const seen=read('readNews',[]);
 return items.map(n=>`<a href="#/duyurular/${n.id}" class="news-row" data-tag="${n.label}">
 <img loading="lazy" src="assets/${n.art}.webp" alt=""><div>
 <small>${esc(n.date)} <i>·</i> ${n.label}${seen.includes(n.id)?'':'<b aria-label="Okunmadı"></b>'}</small>
 <h3>${esc(n.title)}</h3></div>${icon('arrow-up-right',24)}</a>`).join('');
}
export function render(_,parts){
 const items=getNews(), n=items.find(x=>x.id===parts[1]);
 if(n) {
   const action=n.path==='basvuru'?registration():{path:n.path,label:n.action};
   save('readNews',[...new Set([...read('readNews',[]),n.id])]);
   return banner({art:n.art,eyebrow:'Ada postası · '+n.label,title:esc(n.title)})+`
   <section class="wrap section news-letter"><div class="paper">
     <div class="between"><a class="arrow" href="#/duyurular">${icon('arrow-left',17)}Duyurular</a><time class="fine">${esc(n.date)}</time></div>
     <div class="news-message">${esc(n.text)}</div>
     <p><b>Jam Adası ekibi</b></p><div class="between news-sign"><a class="btn" href="#/${action.path}">${action.label}${icon('arrow-right',18)}</a>${stamp('ADA POSTASI','mail')}</div>
   </div></section>`
 }
 return banner({art:'yelken',title:'Duyurular',eyebrow:'Ada postası',description:'Başvuru tarihlerinden son program değişikliklerine, kamptan haberler.'})+`
 <section class="wrap section news-page"><aside class="post-illo"><img class="post-illustration" src="assets/posta.webp" alt=""></aside><div><div class="between">
 <div class="tabs">${['Tümü',...new Set(items.map(x=>x.label))].map((x,i)=>`<button aria-selected="${i===0}" data-news="${x}">${x}</button>`).join('')}</div>
 ${['organizator','yonetici'].includes(role())?'<a class="arrow" href="#/organizasyon/duyurular">Duyuruları yönet '+icon('pen-line',18)+'</a>':'<button class="arrow" data-mark>'+icon('check-check',19)+'Tümünü okundu say</button>'}
 </div><div class="news-list">${rows(items)}</div></div></section>`;
}
export function mount(root){
 const tags=[...root.querySelectorAll('[data-news]')];
 tags.forEach(btn=>btn.onclick=()=>{
 keepView({news:btn.dataset.news});
 tags.forEach(b=>b.setAttribute('aria-selected',b===btn));
 root.querySelectorAll('.news-row').forEach(row=>row.hidden=btn.dataset.news!=='Tümü'&&row.dataset.tag!==btn.dataset.news)
 });
 tags.find(btn=>btn.dataset.news===viewState().news)?.click();
 const mark=root.querySelector('[data-mark]');
 if(mark)mark.onclick=()=>{save('readNews',getNews().map(n=>n.id));root.querySelectorAll('.news-row small b').forEach(x=>x.remove());toast('Tüm duyurular okundu.')}
}
