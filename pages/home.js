import {coverLayout} from '../brand.js';
import {icon,registration,campInfo,edge,esc,role,roles,stamp,viewState,keepView} from '../core.js';
import {api,session,download} from '../client.js';
import {getNews,loadNews} from './news.js';
import {dayEvents,programDays,loadProgram} from './learn.js';
import {publicEvents,eventName,eventDates,eventHref,calendarFile} from './archive.js';
import {guideSettings,questions} from './guide.js';
import {mountVerification,verifyForm} from './docs.js';
import {campSketch} from './camp-sketches.js';

let day=0,days=[],archive,workshopDays=0;
export async function load(){
 const past=publicEvents().find(e=>e.state==='archived');
 const [catalogue,program]=await Promise.all([
   past?api('/events/'+encodeURIComponent(past.id)+'/public'):null,
   loadProgram(),loadNews()
 ]);
 archive=catalogue;
 workshopDays=new Set(program.lessons.map(lesson=>lesson.day)).size;
 days=programDays().slice(0,7);
}
const chosen=()=>session.event.id;
const trTime=d=>d.toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'});

const underline=`<svg class="hm-swash" viewBox="0 0 240 19" preserveAspectRatio="none" aria-hidden="true">
 <path fill="currentColor" d="M1 11Q78-4 227 4l12 5Q126 6 6 17ZM39 17Q136 5 212 11L93 15Z"/></svg>`;
const link=(path,label,dir='arrow-up-right')=>`<a class="hm-more" href="#/${path}">${label}${icon(dir,18)}</a>`;
const briefDate=d=>d.toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul',day:'numeric',month:'long'});

function ticket(e,camp){
 if(!e)return '<p>Yayımlanmış etkinlik yok.</p>';
 const past=e.state==='archived',current=e.id===chosen()&&!past;
 const open=e.phase==='application'&&e.state==='published'&&Date.now()<=Date.parse(e.deadline+'T23:59:59+03:00');
 const status=past?'Arşivde':open?'Başvurular açık':e.state==='draft'?'Taslak':({application:'Başvurular kapandı',camp:'Eğitim sürüyor',jam:'Game Jam',results:'Sonuçlar'})[e.phase];
 const year=e.start.slice(0,4);
 return `<article class="hm-pass${past?' is-past':''}">
   <div class="hm-pass-body">
    <div class="hm-status"><span class="${open?'is-open':''}">${status}</span>${current?`<span>${icon('users-round',17)} ${camp.quota} öğrenci</span>`:''}</div>
    <h3><a href="${eventHref(e)}">${eventName(e)} ${icon('arrow-up-right',22)}</a></h3>
    <p>${icon('calendar-days',18)} ${eventDates(e)}</p>
    <p>${icon('map-pin',18)} ${esc(e.place)}</p>
    <div class="hm-pass-foot">${open?`Son başvuru <b>${briefDate(new Date(e.deadline+'T12:00'))} · 23.59</b>`:
     `<b>${past?'Kamp arşivini aç':'Etkinliği incele'} ${icon('arrow-right',17)}</b>`}</div>
   </div>
   <div class="hm-stub" aria-hidden="true">${stamp('Jam Adası').replace(session.event.start.slice(0,4),year)}
    <div class="hm-bars"></div><small>BAÜN · ${year}</small>
   </div>
 </article>`;
}
export function jamDuration(start,end){
 const hours=(end-start)/3600000;
 if(hours>48 && hours%24===0)return hours/24+' gün';
 return hours.toLocaleString('tr-TR',{maximumFractionDigits:1})+' saat';
}
function intro(camp,action,events){
 const member=roles[role()];
 const next=member?link(member[1],member[2]):action.path==='basvuru'?link('durum','Başvuru durumum'):link('etkinlikler','Etkinlikleri gör');
 return `<section class="hm-welcome wrap" aria-labelledby="hm-intro">
   <div class="hm-intro">
    <p class="eyebrow">${icon('waves',21)} BAÜN Oyun Geliştirme Kampı</p>
    <h2 id="hm-intro">${workshopDays?workshopDays+' gün atölye,<br>':''}${jamDuration(camp.jam,camp.jamEnd)} <em>Game Jam${underline}</em></h2>
    <p>${esc(camp.description)}</p>
    <div class="hm-links"><a class="btn" href="#/kamp">Kamp rehberi ${icon('arrow-right',18)}</a>${next}</div>
   </div>
   <div class="hm-events" role="group" aria-label="Etkinlikler">
     <div data-ticket aria-live="polite" aria-atomic="true">${ticket(events[0],camp)}</div>
     <div class="hm-browse">${link('etkinlikler','Tüm etkinlikler')}
      ${events.length>1?`<div><button data-dir="-1" aria-label="Önceki etkinlik">${icon('arrow-left',18)}</button>
       <span data-page>1 / ${events.length}</span>
       <button data-dir="1" aria-label="Sonraki etkinlik">${icon('arrow-right',18)}</button></div>`:''}
     </div>
   </div>
 </section>`;
}
function journey(camp,action){
 const member=role()==='katilimci';
 const routes=[
  ['apply','Bireysel başvuru','Alanını seç ve güncel transkriptini PDF olarak ekle.',action.path==='basvuru'?'basvuru':'sss/basvuru'],
  ['invite','Seçim ve davet',`Asil veya yedek sıranı kontrol et. Davetini ${camp.reply} saat içinde yanıtla.`,role()==='aday'||action.path==='durum'?'durum':'sss/basvuru'],
  ['learn','Atölyeler','İlk sahneni kur, karakterini hareket ettir ve oyuna ses ekle.',member?'egitimler':'program'],
  ['jam','Takım ve Jam',`Tema açıklaması ${briefDate(camp.jam)} günü saat ${trTime(camp.jam)}. Takımınla oyununu geliştir.`,member?'takim':'jam'],
  ['final','Teslim ve jüri',`Son teslim ${briefDate(camp.jamEnd)} günü saat ${trTime(camp.jamEnd)}. Son sürümünü jüri için kesinleştir.`,member?'teslim':'program/'+session.event.end]
 ];
 return `<section class="wrap hm-journey" aria-labelledby="hm-route-title">
   <h2 id="hm-route-title">Başvurudan finale</h2>
   <ol>${routes.map(([id,name,body,path],i)=>`<li>
     <a href="#/${path}">
       <span class="hm-drawing">${campSketch(id)}</span>
       <span><strong>${name} ${icon('arrow-up-right',15)}</strong><span>${body}</span></span>
     </a>
     ${i<routes.length-1?`<svg class="hm-stitch" viewBox="0 0 140 30" preserveAspectRatio="none" fill="none" aria-hidden="true"><path d="M2 19Q35 1 68 15T138 11" stroke="currentColor" stroke-width="2.5" stroke-dasharray="1 7" stroke-linecap="round"/></svg>`:''}
    </li>`).join('')}</ol>
 </section>`;
}
function agenda(){
 return dayEvents(day).map(item=>`
  <a class="agenda-event" href="#/program/${item.lesson?.id||days[day].day}">
   <time>${item.time}</time>
   <span><strong>${esc(item.name)}</strong><small>${esc(item.location)}</small></span>
   ${icon('chevron-right',18)}
  </a>`).join('') || '<p class="muted hm-empty">Bu gün için planlanmış oturum yok.</p>';
}
function board(event){
 const month=new Date(days[day].day+'T12:00').toLocaleDateString('tr-TR',{month:'long',year:'numeric'});
 return `<div class="hm-board"><div class="wrap hm-columns">
  <section class="week-preview" aria-label="Haftalık program">
   <div class="hm-heading"><h2>Kamp programı</h2>${link('program/'+(days[day].day),'Tüm program')}</div>
   <div class="hm-notebook">
    <div class="hm-month"><b>${month}</b>
     ${event?`<button data-calendar>${icon('calendar-plus',17)} Takvime ekle</button>`:''}
    </div>
    <div class="week-strip" role="group" aria-label="${month}, gün seç">
     ${days.map(({name,number,short},i)=>`<button data-index="${i}" type="button" aria-label="${number} ${name}" aria-pressed="${i===day}"><span>${short}</span><b>${number}</b></button>`).join('')}
    </div>
    <div class="agenda" aria-live="polite">${agenda()}</div>
   </div>
  </section>
  <section class="news-preview" aria-label="Son duyurular">
   <div class="hm-heading"><h2>Duyurular</h2>${link('duyurular','Tümü')}</div>
   <div class="hm-news">
    ${getNews().length?'':'<p class="muted hm-empty">Henüz yayımlanmış duyuru yok.</p>'}
    ${getNews().slice(0,3).map((n,i)=>`<a href="#/duyurular/${encodeURIComponent(n.id)}">
     <span class="hm-post-icon">${icon(({Program:'calendar-days',Başvuru:'mail-open',Arşiv:'gamepad-2'})[n.label]||'megaphone',24)}</span>
     <span><small>${esc(n.date)}<i>·</i>${esc(n.label)}${!i&&!n.read?'<b>Yeni</b>':''}</small>
     <strong>${esc(n.title)}</strong></span>${icon('arrow-up-right',20)}</a>`).join('')}
   </div>
  </section>
 </div></div>`;
}
const archiveUrl=path=>'?event='+encodeURIComponent(archive.event.id)+'#/'+path;
const archiveLink=(path,text)=>`<a class="hm-more" href="${archiveUrl(path)}">${text} ${icon('arrow-up-right',18)}</a>`;
function gallery(){
 const winner=archive.results?.ranking[0];
 return `<div class="hm-covers">${archive.games.slice(0,3).map(g=>{
   const demo=['kiyi','fener','ruzgari'].includes(g.cover);
   return `<article>
  <div class="hm-cover">
   <img src="${demo?'assets/'+g.cover+'.webp':download(g.cover,archive.event.id)}" width="1240" height="698" alt="" loading="lazy">
   ${winner?.team===g.team?`<a href="${archiveUrl('sonuclar')}" class="hm-award">${icon('trophy',15)} Birinci</a>`:''}
   ${demo?`<button data-quick="${esc(g.slug)}" aria-label="${esc(g.title)} oyna">${icon('play',22)}</button>`:''}
  </div>
  <h3><a href="${archiveUrl('oyun/'+encodeURIComponent(g.slug))}">${esc(g.title)} ${icon('arrow-up-right',18)}</a></h3>
  <p>${esc(g.team)} takımı</p>
 </article>`}).join('')||'<p class="muted">Arşivde yayımlanmış oyun yok.</p>'}</div>
 <div class="hm-shelf-links">${archiveLink('oyunlar','Tüm oyunlar')}${archiveLink('sonuclar','Sonuçlar ve ödüller')}</div>`;
}
function album(){
 const picks=archive.media.filter(item=>!item.video).slice(0,3);
 return `<div class="hm-covers">${picks.map(p=>`<article>
  <div class="hm-cover"><img loading="lazy" src="${p.art?'assets/'+esc(p.art)+'.webp':download(p.file_id,archive.event.id)}" alt=""></div>
  <h3><a href="${archiveUrl('galeri/'+encodeURIComponent(p.id))}">${esc(p.title)} ${icon('arrow-up-right',18)}</a></h3>
 </article>`).join('')||'<p class="muted">Arşivde yayımlanmış fotoğraf yok.</p>'}</div>
 <div class="hm-shelf-links">${archiveLink('galeri','Tüm kartpostallar')}${archiveLink('arsiv','Geçmiş kamplar')}</div>`;
}
function showcase(){
 return `<section class="hm-shelf" aria-labelledby="hm-showcase">
  <div class="wrap">
    <div class="hm-archive-head">
     <div><p class="eyebrow">${icon('waves',20)} ${archive.event.start.slice(0,4)} · ${esc(archive.theme||archive.event.name)}</p>
     <h2 id="hm-showcase">Kamp arşivinden</h2></div>
     <div class="hm-switch" role="group" aria-label="Arşivde göster">
      <button data-view="games" aria-pressed="true">${icon('gamepad-2',21)} Oyunlar</button>
      <button data-view="album" aria-pressed="false">${icon('images',19)} Kamp albümü</button>
     </div>
    </div>
    <div data-shelf>${gallery()}</div>
  </div>
 </section>`;
}
function help(camp){
 const items=questions(camp).filter(([,title])=>/^(Kampa kimler|Programlama mı|Portfolyo|Başvurular nasıl|Katılım belgemi)/.test(title));
 return `<div class="wrap hm-help">
  <section class="hm-faq">
   <div class="hm-heading"><h2>Sık sorulan sorular</h2>${link('sss','Tümü')}</div>
   ${items.map(([,title,answer,path,label])=>`<details name="hm-faq">
    <summary>${esc(title)}${icon('plus',20)}</summary>
    <p>${esc(answer)}</p>${path?link(path,label):''}
   </details>`).join('')}
  </section>
  <section class="hm-verify">
    <span class="hm-rosette">${icon('award',44)}</span>
    <h2>Belge doğrula</h2>
    <p>Katılım belgesinin üzerindeki kodu girerek belgenin kime ve hangi kampa ait olduğunu kontrol et.</p>
    ${verifyForm()}
    ${role()==='katilimci'?link('belgeler','Belgelerim'):''}
  </section>
 </div>`;
}
function editions(){
 return publicEvents().sort((a,b)=>Number(b.id===chosen())-Number(a.id===chosen()));
}
export function render(){
 day=days[viewState().day]?viewState().day:0;
 const event=campInfo(),action=registration(),camp=guideSettings(),events=editions();
 const stops=[['İskele',action.path],['Atölye','program'],['Değirmen','jam'],['Amfi','oyunlar']];
 const {compact,extended,scale}=coverLayout(camp.title,camp.place,camp);
 const heading=esc(camp.title).replace(/ (.+)$/, ' <em>$1</em>');
 return `<div id="baj27" class="${compact?'compact':''}${extended?' extended':''}">
  <section class="world sea" aria-label="${esc(camp.title)}">
    <div class="ocean">
      ${compact?'':'<img class="sea-bg" src="assets/ada.webp" alt="">'}
      <img class="map-art" fetchpriority="high" src="assets/${camp.cover}.webp" alt="${compact?'':'Yel değirmeni, atölye, iskele ve taş amfiden oluşan Cunda esintili oyun haritası'}">

      <div class="island-title" style="--title-scale:${scale}">
        <h1>${heading}
          <svg class="starlet" viewBox="0 0 56 57" fill="currentColor" aria-hidden="true"><path d="M21 7q2 22 20 24-18 2-20 24Q18 34 1 32q17-3 20-25Z"/><path d="M45 0q1 12 10 13-8 2-10 13-1-11-10-13 8-1 10-13Z"/></svg>
          <svg class="brush" viewBox="0 0 238 31" fill="currentColor" aria-hidden="true"><path d="M1 19C53 3 185-8 230 8 152 3 59 13 8 25c-3 0-9-4-7-6Z"/><path d="M26 27q40-15 107-16Q62 21 26 30Z"/></svg>
        </h1>
        <div class="hm-where"><p>${icon('calendar-days',19)}${event.range}</p><p>${icon('map-pin',19)}${event.place}</p></div>
        <a class="aboard" href="#/${action.path}">${action.label}${icon('arrow-right',24)}</a>
      </div>
      ${compact?'':`<div class="ports">
        <svg class="route" viewBox="0 0 1000 618" preserveAspectRatio="none" aria-hidden="true"><path d="M377 345Q444 382 514 328T681 291Q755 322 844 273Q802 196 758 190T646 171Q725 212 669 264C601 330 590 445 714 454"/></svg>
        ${stops.map(([name,path],i)=>`<a class="pin" data-port="${i}" href="#/${path}" aria-label="${name}"><span><b>${i+1}</b>${name}</span></a>`).join('')}
      </div>`}
      <svg class="rose" viewBox="0 0 112 116" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="56" cy="63" r="34"/><circle cx="56" cy="63" r="30" stroke-dasharray="1 3" stroke-width="3"/><g transform="rotate(17 56 63)"><path d="m56 13 6 43 44 7-44 6-6 44-6-44-44-6 44-7Z"/><path d="m56 63V13l6 43ZM6 63l44-7 6 7Zm50 50V63l-6 6Zm50-50H56l6 6Z" fill="currentColor"/></g><text x="79" y="15" font-family="Georgia" font-size="20" font-weight="bold" fill="currentColor" stroke="none">K</text></svg>
      <div class="hm-compass">${camp.countdown?'<span data-clock></span>':''}<button type="button" data-events>${icon('calendar-range',18)}Etkinlik değiştir${icon('chevrons-up-down',16)}</button></div>
      ${edge}
    </div>
  </section>
 </div>
 <div class="hm-home">
  ${intro(camp,action,events)}
  ${journey(camp,action)}
  ${board(events.find(e=>e.id===chosen()))}
  ${archive?showcase():''}
  ${help(camp)}
 </div>`;
}
export function mount(root){
 const destinations=[registration().label,'Kamp programı','Game Jam','Oyunlar'];
 root.querySelectorAll('[data-port]').forEach((pin,index)=>{
  pin.title=destinations[index];
  pin.setAttribute('aria-description',destinations[index]);
 });
 const strip=root.querySelector('.week-strip');
 const dates=Array.from(strip.children);
 function change(i){
   day=(i+dates.length)%dates.length;
   keepView({day});
   dates.forEach((b,j)=>b.setAttribute('aria-pressed',j===day));
   root.querySelector('.week-preview .hm-heading a').href='#/program/'+days[day].day;
   root.querySelector('.agenda').innerHTML=agenda();
   root.querySelector('.hm-month b').textContent=new Date(days[day].day+'T12:00').toLocaleDateString('tr-TR',{month:'long',year:'numeric'});
 }
 dates.forEach((b,i)=>b.onclick=()=>change(i));
 strip.onkeydown=e=>{
  const choices={ArrowLeft:day-1,ArrowRight:day+1,Home:0,End:dates.length-1};
  if(Object.hasOwn(choices,e.key)){
    e.preventDefault();change(choices[e.key]);dates[day].focus({preventScroll:true});
  }
 };
 const events=editions(),camp=guideSettings();
 let index=0;
 const showEvent=i=>{
  index=(i+events.length)%events.length;
  keepView({ticket:index});
  root.querySelector('[data-ticket]').innerHTML=ticket(events[index],camp);
  root.querySelector('[data-page]').textContent=(index+1)+' / '+events.length;
 };
 root.querySelectorAll('[data-dir]').forEach(button=>button.onclick=()=>showEvent(index+Number(button.dataset.dir)));
 if(events.length>1&&viewState().ticket)showEvent(viewState().ticket);
 const calendar=root.querySelector('[data-calendar]');
 if(calendar)calendar.onclick=()=>calendarFile(events.find(e=>e.id===chosen()));
 const shelf=root.querySelector('[data-shelf]'),views=root.querySelectorAll('[data-view]');
 views.forEach(button=>button.onclick=()=>{
  views.forEach(b=>b.setAttribute('aria-pressed',b===button));
  keepView({shelf:button.dataset.view});
  shelf.innerHTML=button.dataset.view==='games'?gallery():album();
 });
 if(shelf&&viewState().shelf==='album')shelf.parentNode.querySelector('[data-view="album"]').click();
 const faq=[...root.querySelectorAll('.hm-faq details')];
 if(faq[viewState().question])faq[viewState().question].open=true;
 faq.forEach(item=>item.ontoggle=()=>{
   if(item.isConnected)keepView({question:faq.findIndex(el=>el.open)});
 });
 if(shelf)shelf.onclick=async e=>{
   const button=e.target.closest('[data-quick]');
   if(!button)return;
   const {playGame}=await import('./play.js');
   if(button.isConnected)playGame(button.dataset.quick,{edition:archive.event.name+' '+archive.event.start.slice(0,4)});
 };
 mountVerification(root);
 const clock=root.querySelector('[data-clock]');
 if(clock){
   const update=()=>{
     const now=Date.now();
     const limit=Date.parse(session.event.deadline+'T23:59:59.999+03:00');
     const [label,target]=session.event.phase==='application'&&now<limit?['Son başvuruya',limit]:
       now<session.config.jamStart?['Game Jam’e',session.config.jamStart]:['Teslime',session.config.jamEnd];
     const delta=Math.ceil((target-now)/60000);
     const daysLeft=Math.floor(delta/1440),hours=Math.floor(delta/60)%24;
     const duration=daysLeft>0?daysLeft+' gün'+(hours?' '+hours+' saat':''):(hours?hours+' saat ':'')+delta%60+' dk';
     clock.textContent=delta>0?label+' '+duration:'';
   };
   update();
   const timer=setInterval(update,30000);
   return ()=>clearInterval(timer);
 }
}
