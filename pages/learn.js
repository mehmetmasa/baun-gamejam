import { banner, icon, esc, read, save, toast, dialog, role, registration, profile, refresh } from '../core.js';

const staff = ['Selin Acar','Can Eren'];
export const weekdays = ['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'];
export const shortDays = ['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
// Workshop thumbnails, daily illustrations and crop positions.
const scenes = [
  ['iskele', 'kare-1', '78%'],
  ['ruzgari', 'kiyi', '48%'],
  ['liman', 'iskele', '68%'],
  ['degirmen', 'kare-2', '75%'],
  ['atolye', 'kare-5', '75%'],
  ['gece', 'kare-3', '74%'],
  ['amfi', 'kare-6', '75%']
];
const classes = [
  {id:'ilk-sahne',title:'İlk sahneni kur',art:'iskele',room:'Tasarım stüdyosu',symbol:'layers',
    intro:'İskeleyi, tekneleri ve kıyıdaki evleri ayrı katmanlara yerleştir. Kamerayı hareket ettirdiğinde adanın nasıl derinlik kazandığını gözlemle.',
    exercise:'Üç katmanlı bir kıyı çiz. Kamerayı sağa kaydırırken uzaktaki adaları daha yavaş hareket ettir. Sonra ön plandaki tekneyi tek bir renkle değiştirip siluetin okunaklılığını kontrol et.',
    question:'Ön plan ile arka planın hızı aynı mı olmalı?',answer:'Ufka yakın katmanları daha yavaş hareket ettir. Üç katmanda 1, 0,6 ve 0,25 katsayılarını deneyebilirsin.'},
  {id:'hareket',title:'Karakter ve hareket',art:'yelken',room:'Oyun laboratuvarı',symbol:'move',
    intro:'Bir karaktere ağırlık hissi ver. Basit bir koşu ve zıplama döngüsünde hızlanmayı, fren mesafesini ve yere inişi ayarla.',
    exercise:'Aynı mesafeyi iki kez koş. İlkinde tek adımda en yüksek hıza ulaş, ikincisinde hızını yarım saniyede artır. Bıraktığında karakterin kaç adım kaydığını ölç.',
    question:'Zıplama neden bazen gecikiyor?',answer:'Girdi ile yerde olma kontrolünü aynı karede değerlendir. Kısa bir girdi tamponu da geçişleri daha akıcı hale getirir.'},
  {id:'ses',title:'Adanın sesleri',art:'atolye',room:'Ses stüdyosu',symbol:'audio-lines',
    intro:'Martı sesleri, iskeledeki adımlar ve dalgalarla bir kıyı sahnesi oluştur. Ortam seslerini oyuncunun eylemlerine göre değiştir.',
    exercise:'Bir dalga sesi, bir kapı gıcırtısı ve ayak sesleri kaydet. Ortamı döngüye al. Kapıya yaklaştıkça dalgaları kıs, kapıyı açtığında kısa bir geçiş sesi çal.',
    question:'Kendi ses kayıtlarımızı kullanabilir miyiz?',answer:'Evet. Kayıttaki kişilerin iznini al ve dosyanın kaynağını ekip günlüğüne yaz.'},
  {id:'bolum',title:'Bölüm tasarımı',art:'degirmen',room:'Tasarım stüdyosu',symbol:'route',
    intro:'Değirmene çıkan iki patika tasarla. Işık, renk ve küçük ipuçlarıyla oyuncunun yolu kendi başına bulmasını sağla.',
    exercise:'Bir başlangıç ve bitiş seç. Bir kısa ve zor, bir uzun ve güvenli rota kur. Bir arkadaşından açıklama yapmadan oynamasını iste ve ilk tereddüt ettiği noktayı not et.',
    question:'İki rota da aynı ödülle mi bitmeli?',answer:'İkisini de aynı noktada bitirebilirsin. Daha uzun rotayı keşfi teşvik eden küçük ayrıntılarla farklılaştır.'},
  {id:'prototip',title:'İlk oynanabilir sürüm',art:'amfi',room:'Oyun laboratuvarı',symbol:'gamepad-2',
    intro:'Sahneni, karakterini ve seslerini bir araya getir. Kısa bir oynanış testiyle takımına sunabileceğin ilk prototipi hazırla.',
    exercise:'Başlangıcı, tek bir ana eylemi ve yeniden deneme seçeneğini çalışır hale getir. Oyunu farklı bir bilgisayarda aç. İlk dakikada anlaşılmayan bir noktayı düzelt.',
    question:'Test sırasında oyuncuya yardım etmeli miyiz?',answer:'İlk denemeyi sessizce izle. Nerede takıldığını not al, sonra oyuncuya ne olmasını beklediğini sor.'}
].map((item,i)=>({...item,day:10+i,code:(10+i)+'0527'}));
const extras = [
  [['09.00','Tanışma ve kayıt','Kamp masası'],['14.00','Ada eskizleri','Tasarım stüdyosu']],
  [['14.00','Kontrolcü denemeleri','Oyun laboratuvarı'],['16.00','Animasyon kliniği','Tasarım stüdyosu']],
  [['14.00','Ses yürüyüşü','Kampüs avlusu'],['16.00','Kayıtları dinliyoruz','Ses stüdyosu']],
  [['14.00','Açık oyun testi','Atölye salonu'],['16.00','Bölüm eskizleri sergisi','Kampüs avlusu']],
  [['13.30','Takımların buluşması','Atölye salonu'],['16.00','Jam başlıyor, tema açıklanıyor','Konferans salonu']],
  [['10.00','İlk prototip turu','Atölye salonu'],['14.00','Mentor buluşması','Oyun laboratuvarı'],['19.00','Ara oyun testi','Takım masaları']],
  [['16.00','Oyun teslimi sona eriyor','Takım masaları'],['16.30','Jüri sunumları','Konferans salonu'],['19.00','Ödül töreni','Konferans salonu']]
];
const activeClass=()=>classes.find(c=>c.id===read('lessonActive','ses'));
const hasAttended=()=>read('attendance',['ilk-sahne','hareket']).filter(id=>classes.some(c=>c.id===id));
const present=(item)=>hasAttended().includes(item.id);
const isLive=item=>item.id===activeClass()?.id;
const staffMode=()=>read('lessonStaff',0)===1?1:0;
const isAdmin=()=>['organizator','yonetici'].includes(role());
const money=amount=>amount.toLocaleString('tr-TR')+' ₺';
const photo=(i)=>`<img class="lr-photo" src="assets/avatar-${i}.webp" alt="">`;
const attendeeName=(c)=>present(c)?'<span class="badge">Katıldın</span>':isLive(c)?'<span class="badge gold">Yoklama açık</span>':'';
const teaching=(i=0)=>`<span class="lr-person">${photo(i+5)} <span><strong>${staff[i]}</strong><small>${i?'Yardımcı eğitmen':'Eğitmen'}</small></span></span>`;
const leftArrow=(url,label)=>`<a class="arrow" href="#/${url}">${icon('arrow-left',17)} ${label}</a>`;
const subPage=(hero,body)=>`<div class="lr">${banner(hero)}<div class="wrap section lr-body">${body}</div></div>`;
function cameo(i) {
  const [art,,position]=scenes[i];
  return `<img src="assets/${art}.webp" style="object-position:${position} center" alt="">`;
}
function illustration(index,title,body,footer){
  const tag=index<5?'Atölye 0'+(index+1):index===5?'Jam gecesi':'Ödül töreni';
  return `<aside class="lr-postcard">
    <div class="lr-frame"><img src="assets/${scenes[index][1]}.webp" alt=""></div>
    <div class="lr-caption"><span class="eyebrow">${tag}</span><h3>${title}</h3><p>${body}</p>${footer}</div>
  </aside>`;
}
function calendarStrip(start){
  return `<div class="lr-days" role="group" aria-label="Kamp günleri">
    ${weekdays.map((day,i)=>`<button type="button" data-date="${i}" aria-label="${10+i} Mayıs ${day}" aria-pressed="${i===start}">
      <span class="lr-dayname"><span>${day}</span><span class="lr-short">${shortDays[i]}</span><b>${10+i}</b></span>
    </button>`).join('')}
  </div>`;
}

export function dayEvents(index) {
  const c=classes[index];
  const events=extras[index].map(([time,name,location])=>({time,name,location}));
  if(c)events.push({time:'10.00',name:c.title,location:c.room,lesson:c});
  return events.sort((a,b)=>a.time.localeCompare(b.time));
}
function workshopAction(c) {
  if(role()==='katilimci')return {path:'egitimler/'+c.id,label:'Ders içeriğine git'};
  if(role()==='egitmen')return {path:'egitmen/'+c.id,label:'Atölyeyi yönet'};
  return registration();
}
function plan(index) {
  const c=classes[index],events=dayEvents(index);
  const member=role()==='katilimci';
  const action=c?workshopAction(c):member&&index===6?{path:'teslim',label:'Oyun teslimine git'}:{path:'jam',label:'Game Jam’i incele'};
  const cta=`<a class="btn small" href="#/${action.path}">${action.label} ${icon('arrow-right',17)}</a>`;
  return `<div class="lr-program-body"><div>
    <div class="lr-dayhead">
      <div>
        <small class="eyebrow">${index+1}. gün · ${index<4?'Atölyeler':index===4?'Jam başlangıcı':index===5?'Game Jam':'Final'}</small>
        <h2>${10+index} Mayıs <em>${weekdays[index]}</em></h2>
      </div>
      <div class="lr-directions">
        <button type="button" data-delta="-1" aria-label="Önceki gün" ${index===0?'disabled':''}>${icon('arrow-left',19)}</button>
        <button type="button" data-delta="1" aria-label="Sonraki gün" ${index===6?'disabled':''}>${icon('arrow-right',19)}</button>
      </div>
    </div>
    <div class="lr-timeplan">${events.map(event=>`<div class="lr-stop"><time>${event.time}</time><div class="lr-dot${event.lesson?' highlight':''}"></div><div class="lr-stop__body">
        <h3>${event.name}</h3><div class="lr-meta">${icon('map-pin',15)} ${event.location}${event.lesson?' · 2 saat':''}</div>
        ${event.lesson?`<div class="row lr-teacher">${photo(5)} Selin Acar <a href="#/program/${c.id}" class="arrow">Atölye ayrıntıları ${icon('arrow-up-right',16)}</a></div>`:''}
        ${member&&index===4&&event.time==='13.30'?`<a class="arrow" href="#/takim">Takımıma git ${icon('arrow-right',17)}</a>`:''}
        ${index===4&&event.time==='16.00'?`<a class="arrow" href="#/jam">Game Jam’i incele ${icon('arrow-right',17)}</a>`:''}
      </div></div>`).join('')}</div></div>
    ${c?illustration(index,c.title,c.intro,cta):illustration(index,index===5?'İlk oyun testi':'Teslim ve jüri',index===5?'İlk sürümünüzü birbirinize oynatın. Mentorlara soracağınız soruları not edin.':'Oyun teslimi 16.00’da sona eriyor. Jüri sunumları 16.30’da konferans salonunda başlıyor.',cta)}
  </div>`;
}
function program(date) {
  const current=['katilimci','egitmen'].includes(role())?classes.findIndex(isLive):0;
  const start=/^1[0-6]$/.test(date)?Number(date)-10:Math.max(current,0);
  return subPage({art:'yelken',title:'Kamp programı',eyebrow:'10–16 Mayıs 2027 · Çağış Kampüsü',description:'Beş gün boyunca atölyelerde buluşuyoruz. Cuma günü saat 16.00’da 48 saatlik Game Jam başlıyor.'},
    `${calendarStrip(start)}<div data-plan aria-live="polite">${plan(start)}</div>`);
}

function workshopList(staffView) {
  const active=activeClass(), count=hasAttended().length;
  const unhandled=read('support',[]).filter(d=>d.status==='open').length;
  const pendingAttendance=!staffView&&active&&!present(active);
  const heading=staffView?{art:'atolye',title:'Atölyelerim',eyebrow:'Eğitmen · '+staff[staffMode()],description:'Oturumlarını yönet, yoklama al ve takımların sorularını yanıtla.'}:{art:'atolye',title:'Eğitimlerim',eyebrow:'Atölye · 10–14 Mayıs',description:'Ders notlarına ulaş, sorularını eğitmene ilet ve gelişimini takip et.'};
  return subPage(heading,`<div class="lr-layout"><div>
    <div class="between lr-sectionhead"><h2>Atölyeler</h2><a class="arrow" href="#/program">Tüm program ${icon('calendar-days',17)}</a></div>
    ${pendingAttendance?`<div class="lr-next"><span><strong>${active.title}</strong> için yoklama açık.</span><a class="btn small" href="#/yoklama/${active.id}">Yoklamaya katıl ${icon('arrow-right',17)}</a></div>`:''}
    <div class="lr-schedule">${classes.map((c,i)=>`<a href="#/${staffView?'egitmen':'egitimler'}/${c.id}" class="lr-lesson">
      <span class="lr-date">${cameo(i)}</span><span class="lr-summary"><b>${c.title}</b><small>${c.day} Mayıs · 10.00–12.00 · ${c.room}</small></span>
      ${staffView?isLive(c)?'<span class="badge gold">Yoklama açık</span>':'':attendeeName(c)}
      ${icon('chevron-right',20)}
    </a>`).join('')}</div></div>
    ${staffView?`<aside class="paper lr-side">${photoStrip('kare-2')}<span class="eyebrow">Atölye ekibi</span>${staffChoice()}<a href="#/egitmen/destek" class="lr-side-link">${icon('message-circle',20)} Takım desteği ${unhandled?`<span class="badge gold">${unhandled}</span>`:''}${icon('arrow-up-right',18)}</a><a class="lr-side-link" href="#/hakedis">${icon('notebook-tabs',20)} Hakedişlerim ${icon('arrow-up-right',18)}</a></aside>`:
      `<aside class="paper lr-progress">${photoStrip('yelken')}<div class="between"><span class="eyebrow">Katılım durumum</span>${icon('book-marked',22)}</div>
        <h3>${count} / 5 atölye</h3>
        ${passport()}
        <a href="#/yoklama" class="arrow">Katılım geçmişi ${icon('arrow-right',17)}</a>
        <a class="lr-side-link" href="#/takim">${icon('users-round',18)} Takımıma git ${icon('arrow-right',17)}</a>
      </aside>`}
  </div>`);
}
function photoStrip(art) {
  return `<div class="lr-strip"><img src="assets/${art}.webp" alt=""></div>`;
}
function staffChoice() {
  return `<div class="lr-members" role="group" aria-label="Eğitmen önizlemesi">${staff.map((_,i)=>`<button data-teacher="${i}" aria-pressed="${i===staffMode()}">${teaching(i)}${icon(i===staffMode()?'circle-check':'circle',18)}</button>`).join('')}</div><small class="fine muted">Önizlemek için eğitmen seç.</small>`;
}
function passport() {
  return `<div class="lr-pass">${classes.map(c=>`<span class="${present(c)?'in':''}" aria-label="${c.day} Mayıs, ${present(c)?'katıldı':'kayıt yok'}">${icon(c.symbol,21)}<small>${c.day}</small></span>`).join('')}</div>`;
}
function details(c,mode) {
  const instructor=mode==='egitmen', guest=mode==='program';
  const student=!guest&&!instructor;
  const action=workshopAction(c);
  const head= `<div class="lr-detail-nav">${guest?leftArrow('program/'+c.day,c.day+' Mayıs programı'):leftArrow(mode,instructor?'Atölyelerim':'Eğitimlerim')}
    ${student?`<a href="#/yoklama/${c.id}" class="${!present(c)&&isLive(c)?'btn small':'arrow'}">${icon('scan-line',18)} ${present(c)?'Katılım kaydını gör':isLive(c)?'Yoklamaya katıl':'Yoklama durumu'}</a>`:''}</div>`;
  const defaults=instructor?'roll':'material';
  const nav=instructor?[['roll','Yoklama'],['material','Ders içeriği'],['questions','Sorular'],['feedback','Geri bildirim']]:[['material','Ders içeriği'],['questions','Sorular'],['feedback','Geri bildirim']];
  return subPage({art:c.art,title:c.title,eyebrow:`${c.day} Mayıs · 10.00–12.00 · ${c.room}`,description:c.intro},
    head+`<div class="lr-layout"><div>${guest?`<article class="lr-copy"><span class="eyebrow">Günün uygulaması</span><h2>Birlikte deneyeceğiz</h2><p class="lead">${c.exercise}</p><p>Yanına dizüstü bilgisayarını ve kulaklığını al. Bu atölye kamp katılımcılarına açık.</p><div class="row"><a href="#/${action.path}" class="btn sun">${action.label} ${icon('arrow-right')}</a><button class="btn line" data-calendar>${icon('calendar-plus',17)} Takvime ekle</button></div></article>`:`
      <div class="tabs lr-tabs" role="group" aria-label="Atölye işlemleri">${nav.map(([key,label])=>`<button class="${key===defaults?'active':''}" data-view="${key}" aria-pressed="${key===defaults}">${label}</button>`).join('')}</div>
      <div data-content>${lessonPanel(c,instructor,defaults)}</div>`}
    </div><aside class="paper lr-side">${photoStrip(scenes[c.day-10][1])}<span class="eyebrow">Eğitim ekibi</span>${teaching()}${teaching(1)}<div class="lr-meta">${icon('map-pin',18)} ${c.room}</div>${student?`<a class="lr-side-link" href="#/program/${c.day}">${icon('calendar-days',18)} ${c.day} Mayıs programı ${icon('arrow-right',17)}</a>`:''}</aside></div>`);
}
function questions(c) {
  return read('lessonQuestions-'+c.id,[{q:c.question,a:c.answer,author:'İdil Şen'}]);
}
function lessonPanel(c,instructor,which) {
  if(which==='roll'&&instructor)return roster(c);
  if(which==='questions'){
    const items=questions(c);
    return `<div class="lr-entries">${instructor?'':`<form data-form="ask" class="lr-form"><label class="field">Eğitmene sor<textarea name="body" rows="2" required maxlength="500" placeholder="Atölye hakkında ne merak ediyorsun?"></textarea></label><button class="btn small">Soruyu gönder ${icon('send',16)}</button></form>`}${items.map((x,i)=>`<article><span class="eyebrow">${esc(x.author)}</span><h3>${esc(x.q)}</h3>${x.a?`<p><strong>${esc(x.by||staff[0])}</strong> · ${esc(x.a)}</p>`:instructor?`<button data-answer="${i}" class="arrow">Yanıtla ${icon('reply',16)}</button>`:'<small class="muted">Yanıt bekliyor</small>'}</article>`).join('')}</div>`;
  }
  if(which==='feedback'){
    const comment=read('lessonFeedback-'+c.id,null);
    if(instructor)return `<div class="lr-copy"><h2>Katılımcı görüşleri</h2>${comment?`<p><strong>${comment.value}/5</strong> · ${esc(comment.body||'Yazılı yorum bırakılmadı.')}</p>`:'<p>Bu atölyeye henüz geri bildirim gelmedi.</p>'}</div>`;
    return `<form class="lr-form" data-form="comment"><h3>Atölye sana nasıl geldi?</h3><fieldset class="lr-rating"><legend class="muted fine">1 en düşük, 5 en yüksek puan</legend>${[1,2,3,4,5].map(v=>`<label><input type="radio" name="value" value="${v}" required ${comment?.value===v?'checked':''}><span>${v}</span></label>`).join('')}</fieldset><label class="field">Eğitmene notun (isteğe bağlı)<textarea name="body" rows="3" maxlength="500">${esc(comment?.body||'')}</textarea></label><button class="btn">${comment?'Görüşümü güncelle':'Geri bildirim gönder'}</button></form>`;
  }
  const note=read('lessonNote-'+c.id,c.exercise);
  const next=classes[classes.indexOf(c)+1];
  return `<article class="lr-copy"><span class="eyebrow">Atölye notları</span><h2>Bugünün alıştırması</h2><p>${esc(note)}</p><div class="row"><button data-notes class="btn line small">${icon('download',16)} Notları indir</button>${instructor?`<button data-edit class="btn small">${icon('pencil',16)} İçeriği düzenle</button>`:`<button class="arrow" data-calendar>${icon('calendar-plus',17)} Takvime ekle</button>`}</div>
    ${instructor?'':`<a class="lr-side-link" href="#/${next?'egitimler/'+next.id:'takim'}">${next?'Sonraki atölye · '+next.title:'Takımıma git'} ${icon('arrow-right',17)}</a>`}</article>`;
}

// Version 1-Q QR matrices for the rotating demo codes. First column is bit 20.
const qrRows = {
  '100527':[2088831,1070145,1525085,1527133,1527389,1068865,2086271,2816,555907,81073,1361766,1018085,161777,5640,2086549,1065031,1526676,1526760,1524667,1070058,2081060],
  '109087':[2088063,1070145,1529437,1530461,1530205,1066305,2086271,5120,880479,565064,1137438,113987,676959,7846,2086116,1065912,1531109,1526854,1530129,1070148,2083157],
  '107697':[2082175,1069889,1525341,1531229,1529437,1067585,2086271,4096,774618,1422258,2087464,1616881,913657,4303,2081799,1071687,1530333,1529328,1526715,1070889,2084278],
  '110527':[2082687,1068097,1524829,1529181,1525853,1071937,2086271,6400,803176,1645541,848828,265953,643313,4876,2082382,1067538,1527631,1525484,1530811,1069806,2081791],
  '113543':[2083199,1067585,1527389,1531229,1525853,1069889,2086271,6400,806504,2034662,2088127,729579,1629425,7436,2083406,1067026,1527631,1526508,1529787,1070830,2084863],
  '119234':[2088831,1069377,1529949,1530205,1528669,1067073,2086271,5888,879199,1351241,943387,1282893,748371,5550,2088164,1066936,1530853,1526854,1531153,1071172,2081109],
  '120527':[2082431,1068865,1525597,1529949,1525085,1072705,2086271,7936,806504,760548,1669566,1771235,387057,5132,2083918,1067538,1526607,1524460,1530811,1069806,2084863],
  '126999':[2086015,1067841,1524061,1526621,1530717,1072961,2086271,3584,1040433,1252553,1917547,921283,1304622,4648,2088085,1069622,1531028,1531848,1530208,1073098,2082084],
  '121771':[2081919,1068609,1530205,1525085,1530717,1070401,2086271,1792,610740,1878569,1277305,1027035,1168581,7115,2082441,1067050,1530487,1525547,1526396,1071318,2083271],
  '130527':[2081151,1067329,1528925,1524829,1530461,1071937,2086271,3328,610996,1410338,91768,171480,1830602,4555,2081161,1068330,1530487,1525547,1527420,1069270,2083271],
  '131455':[2083199,1071681,1525085,1531741,1530717,1068353,2086271,4352,777178,663230,1917217,304380,423414,6603,2084103,1070407,1529309,1529328,1527739,1069865,2083254],
  '133308':[2084223,1071169,1529949,1525085,1525853,1067329,2086271,768,967686,1151182,1819915,1479550,1441581,6473,2083363,1072438,1524985,1530494,1530208,1072295,2081938],
  '140527':[2083967,1072449,1526621,1531741,1530461,1067329,2086271,6400,777434,725681,1622318,1186556,2086386,4811,2082823,1071431,1531357,1529328,1526715,1070889,2081206],
  '144911':[2087551,1069121,1525341,1524061,1525341,1067329,2086271,2816,554115,697017,1035872,166118,715762,7432,2085525,1065031,1525908,1526760,1525691,1073130,2084132],
  '144845':[2084479,1069889,1525597,1530461,1528925,1065793,2086271,6912,777434,700857,1819941,1610238,287474,6863,2080775,1072711,1529565,1531376,1525691,1072937,2084278],
};

function currentCode(c) {
  const elapsed=Math.max(0,Date.now()-read('lessonSince',Date.now()));
  const codes=[c.code,...Object.keys(qrRows).filter(k=>k!==c.code&&k.startsWith(String(c.day)))];
  return {number:codes[Math.floor(elapsed/60000)%codes.length],seconds:60-Math.floor(elapsed/1000)%60};
}
function qr(number){
  const path=qrRows[number].map((row,y)=>Array.from({length:21},(_,x)=>row & (1<<(20-x))?`M${x} ${y}h1v1h-1z`:'').join('')).join('');
  return `<svg role="img" aria-label="Yoklama kodu ${number}" viewBox="-4 -4 29 29" shape-rendering="crispEdges"><rect x="-4" y="-4" width="29" height="29" fill="white"/><path d="${path}" fill="#092c3b"/></svg>`;
}
function sessionPupils(c) {
  const ids=read('lessonRoll-'+c.id, c.day<=11?[1,2,3]:c.day===12?[1]:[]);
  return present(c)?[0,...ids]:ids;
}
function roster(c) {
  const pupils=[profile('katilimci').name,'Ege Akın','İdil Şen','Mert Yalçın'];
  const active=activeClass(), live=isLive(c), roll=sessionPupils(c);
  const {number,seconds}=currentCode(c);
  return `<div class="lr-roll">
    <div class="lr-ticket ${live?'open':''}">${live?`<div class="lr-qr" data-qr>${qr(number)}</div><div class="lr-code">
        <span class="eyebrow">Yoklama kodu</span>
        <strong data-code>${number}</strong><small><b data-seconds>${seconds}</b> sn sonra yenilenecek</small>
        <button class="btn small line" data-session>Yoklamayı kapat</button></div>`:
      `<div class="lr-copy"><h3>Yoklama kapalı</h3>${active?`<p class="muted">Yeni yoklama açılınca “${active.title}” yoklaması kapanacak.</p>`:''}<div><button class="btn small" data-session>${icon('qr-code',18)} Yoklama aç</button></div></div>`}</div>
    <div class="between"><h3>Katılımcılar</h3><span class="badge">${roll.length} / ${pupils.length} katıldı</span></div>
    <p class="muted fine">Elle düzeltmek için katılım kutularını işaretle veya işareti kaldır.</p>
    <div class="lr-register">${pupils.map((name,i)=>`<label>${photo(i+1)} ${esc(name)} <input type="checkbox" data-attend="${i}" ${roll.includes(i)?'checked':''} aria-label="${esc(name)} katıldı"></label>`).join('')}</div>
  </div>`;
}
function attendance(selected) {
  const active=activeClass(), c=selected||active;
  const open=c&&isLive(c), done=c&&present(c);
  const code=open?currentCode(c):null;
  const description=open&&!done?'Eğitmenin gösterdiği altı haneli kodu girerek atölyeye katılımını kaydet.':'Katılım geçmişini incele veya ders içeriğine dön.';
  return subPage({art:'iskele',title:'Yoklama',eyebrow:'Atölyeler · 10–14 Mayıs',description},
    `<div class="lr-layout"><div class="lr-copy lr-check-page">
      <div class="between"><h2>${c?c.title:'Açık yoklama yok'}</h2>${c?attendeeName(c):''}</div>
      ${c?`<div class="lr-meta">${icon('calendar-days',18)} ${c.day} Mayıs · 10.00–12.00 · ${c.room}</div>`:''}
      ${done?`<div class="lr-confirm">${icon('circle-check',25)} <b>Bu atölyeye katılımın kaydedildi.</b></div>`:open?`
        <form data-form="attend" data-session-id="${c.id}" class="lr-form lr-checkin">
          <label class="field">Yoklama kodu<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" placeholder="000000" required></label>
          <button class="btn sun">Katılımımı kaydet ${icon('check',18)}</button>
          <div class="lr-preview"><span>Deneme kodu <b data-code>${code.number}</b></span><span><b data-seconds>${code.seconds}</b> sn sonra yenilenecek</span></div>
        </form>`:
      '<p class="lead">Eğitmen yoklama açınca kodunu burada girebilirsin. Eksik bir kayıt için eğitmenine ulaş.</p>'}
      <div class="row">${!open&&active&&!present(active)?`<a href="#/yoklama/${active.id}" class="btn small">${active.title} yoklamasına katıl ${icon('arrow-right',16)}</a>`:''}
      ${c?leftArrow('egitimler/'+c.id,'Ders içeriğine dön'):leftArrow('egitimler','Eğitimlerime git')}
      ${done&&c===classes.at(-1)?`<a href="#/takim" class="btn small">Takımıma git ${icon('arrow-right',17)}</a>`:''}</div>
    </div><aside class="paper lr-progress">${photoStrip('yelken')}<div class="between"><span class="eyebrow">Katılım geçmişi</span><b>${hasAttended().length} / 5</b></div>${passport()}
    <div class="lr-history">${classes.map(item=>`<a href="#/yoklama/${item.id}"${c===item?' aria-current="page"':''}><small>${item.day} Mayıs</small><b>${item.title}</b>${icon(present(item)?'circle-check':isLive(item)?'clock':'minus',17)}<span class="lr-sr">${present(item)?'Katıldın':isLive(item)?'Yoklama açık':'Kayıt yok'}</span></a>`).join('')}</div>
    </aside></div>`);
}
function support() {
  const requests=read('support',[]);
  return subPage({art:'liman',title:'Takım desteği',eyebrow:'Eğitmen · '+staff[staffMode()],description:'Poyraz takımının yardım taleplerini oku ve yanıtla.'},
    `<div class="lr-detail-nav">${leftArrow('egitmen','Atölyelerim')} <span class="badge gold">${requests.filter(r=>r.status==='open').length} açık talep</span></div>
    <div class="lr-layout"><div class="lr-entries">
      ${requests.map((r,i)=>`<article><div class="between"><span class="eyebrow">Poyraz · ${esc(r.date)}</span><span class="badge ${r.status==='open'?'gold':''}">${r.status==='open'?'Açık':'Yanıtlandı'}</span></div>
        <h3>${esc(r.title)}</h3><p>${esc(r.text)}</p>${r.status==='open'?`<button class="arrow" data-reply="${i}">Yanıtla ${icon('reply',16)}</button>`:`<p><strong>${esc(r.by||'Eğitmen')} · </strong>${esc(r.reply)}</p>`}</article>`).join('')||'<article><h3>Henüz talep yok.</h3><p>Takımın destek talepleri burada görünecek.</p></article>'}
    </div><aside class="paper lr-side">${photoStrip('kare-3')}<span class="eyebrow">Yanıtlayan</span>${teaching(staffMode())}</aside></div>`);
}


const rates=[750,375], statuses={pending:'Onay bekliyor',approved:'Onaylandı',paid:'Ödendi'};
function entries(i) {
  return read('lessonPay-'+i,classes.map(c=>({id:c.id,hours:2,status:c.day===10?'paid':c.day===11?'approved':'pending',history:[]})));
}
function sum(i,records) {
  return records.reduce((a,r)=>a+(r.status==='pending'?0:r.hours*rates[i]),0);
}
function updateEarnings(idx,change) {
  if(!isAdmin())return;
  const i=staffMode(), records=entries(i);
  change(records[idx]);
  save('lessonPay-'+i,records);
  save('approvedEarnings',staff.reduce((total,_,n)=>total+sum(n,entries(n)),0));
  refresh();
}
function earnings() {
  const i=staffMode(), records=entries(i), approved=sum(i,records);
  const paid=sum(i,records.filter(r=>r.status==='paid')), admin=isAdmin();
  return subPage({art:'liman',title:admin?'Eğitmen hakedişleri':'Hakedişlerim',eyebrow:'10–14 Mayıs · Kamp atölyeleri',description:admin?'Eğitmen ve yardımcıların ders sürelerini kontrol et, ödemeleri kaydet.':'Verdiğin derslerin sürelerini, onaylarını ve ödeme durumlarını takip et.'},
    `<div class="lr-detail-nav">${admin?leftArrow('yonetim','Kamp yönetimi'):leftArrow('egitmen','Atölyelerim')}</div>
    <div class="lr-layout"><div>
      <div class="between lr-sectionhead"><h2>${staff[i]}</h2><span class="eyebrow">Saatlik ${money(rates[i])}</span></div>
      <div class="lr-entries">${records.map((r,index)=>{
        const c=classes[index], logs=r.history||[];
        return `<article class="lr-payment"><div class="between"><span class="lr-summary"><b>${c.title}</b><small>${c.day} Mayıs · ${r.hours.toLocaleString('tr-TR')} saat</small></span>
          <div class="lr-amount"><strong>${money(r.hours*rates[i])}</strong><span class="badge ${r.status==='pending'?'gold':''}">${statuses[r.status]}</span></div></div>
          ${logs.length?`<details><summary>Düzeltme geçmişi</summary>${logs.map(l=>`<p>${l.before} → ${l.after} saat · ${esc(l.reason)}</p>`).join('')}</details>`:''}
          ${admin&&r.status!=='paid'?`<div class="row"><button class="btn small line" data-pay="${index}">${r.status==='pending'?'Onayla':'Ödendi olarak işaretle'}</button>
             <button class="arrow" data-fix="${index}">Süreyi düzelt ${icon('pencil',15)}</button></div>`:''}
        </article>`;
      }).join('')}</div></div>
    <aside class="paper lr-side">${photoStrip('kutuphane')}<div class="lr-receipt"><span class="eyebrow">Onaylı hakediş</span><h2>${money(approved)}</h2>
      <div class="between"><span>Ödenen</span><b>${money(paid)}</b></div><div class="between"><span>Kalan ödeme</span><b>${money(approved-paid)}</b></div>
      <p class="fine muted">Onay bekleyen dersler toplama dahil edilmez.</p></div>
      ${staffChoice()}</aside></div>`);
}
function correction(idx) {
  const r=entries(staffMode())[idx];
  const popup=dialog('Ders süresini düzelt',`<form class="lr-form"><p>${classes[idx].title} · ${staff[staffMode()]}</p>
    <label class="field">Ders süresi (saat)<input type="number" name="hours" value="${r.hours}" min="0" max="12" step="0.5" required></label>
    <label class="field">Düzeltme nedeni<textarea name="reason" rows="2" required maxlength="250"></textarea></label>
    <p class="fine muted">Düzeltme kayda eklenecek. Ders tekrar onaya sunulacak.</p><button class="btn">Düzeltmeyi kaydet</button></form>`);
  const form=popup.querySelector('form');
  form.onsubmit=e=>{
    e.preventDefault();
    const data=new FormData(form), hours=Number(data.get('hours')), reason=data.get('reason').trim();
    if(!reason||hours===r.hours)return toast('Yeni bir süre ve düzeltme nedeni gir.');
    popup.close();
    updateEarnings(idx,entry=>{
      entry.history.push({before:entry.hours,after:hours,reason});
      entry.hours=hours;entry.status='pending';
    });
    toast('Düzeltme kaydedildi.');
  };
}
function writeDialog(title,label,value,saveText) {
  const popup=dialog(title,`<form class="lr-form"><label class="field">${esc(label)}<textarea rows="5" required name="body" maxlength="1800">${esc(value)}</textarea></label><button class="btn">${value?'Kaydet':'Yanıtı gönder'}</button></form>`);
  const form=popup.querySelector('form');
  form.onsubmit=e=>{
    e.preventDefault();
    const body=new FormData(form).get('body').trim();
    if(!body)return toast('Metin alanını doldur.');
    popup.close();
    saveText(body);
  };
}
function download(file,text,type) {
  const a=document.createElement('a');
  const url=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));
  a.href=url;a.download=file;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function calendar(c) {
  const date='202705'+c.day;
  const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//BAUN//Jam Adasi//TR','BEGIN:VEVENT',
    'UID:atolye-2027-'+c.id+'@jamadasi.local','DTSTAMP:'+new Date().toISOString().replace(/[^0-9TZ]|\.\d{3}/g,''),
    'DTSTART:'+date+'T070000Z','DTEND:'+date+'T090000Z','SUMMARY:Jam Adası – '+c.title,
    'LOCATION:Çağış Kampüsü · '+c.room,'END:VEVENT','END:VCALENDAR',''];
  download('jam-adasi-'+c.id+'.ics',ics.join('\r\n'),'text/calendar');
}
const findClass=parts=>classes.find(c=>c.id===parts[1]);
export function render(route,parts) {
  const c=findClass(parts);
  if(route==='hakedis')return earnings();
  if(route==='yoklama')return attendance(c);
  if(route==='egitmen'&&parts[1]==='destek')return support();
  if(c)return details(c,route);
  if(route==='program')return program(parts[1]);
  return workshopList(route==='egitmen');
}


function record(c,i,checked) {
  const key=i===0?'attendance':'lessonRoll-'+c.id;
  const value=i===0?c.id:i;
  const presentIds=new Set(i===0?hasAttended():sessionPupils(c).filter(idx=>idx!==0));
  if(checked)presentIds.add(value);else presentIds.delete(value);
  save(key,[...presentIds]);
}
export function mount(root,route,parts) {
  const host=root.querySelector('.lr'), c=findClass(parts);
  const panel=host.querySelector('[data-content]');
  const instructor=route==='egitmen';
  function choose(list,selected) {
    host.querySelectorAll(list).forEach(b=>{
      b.setAttribute('aria-pressed',String(b===selected));b.classList.toggle('active',b===selected);
    });
  }
  function show(view) {
    panel.innerHTML=lessonPanel(c,instructor,view);
    choose('[data-view]',host.querySelector(`[data-view="${view}"]`));
  }
  function setDay(index) {
    const selected=host.querySelector(`[data-date="${index}"]`);
    if(!selected)return;
    history.replaceState(history.state,'','#/program/'+(index+10));
    choose('[data-date]',selected);
    host.querySelector('[data-plan]').innerHTML=plan(index);
    return selected;
  }
  host.querySelector('.lr-days')?.addEventListener('keydown',e=>{
    const date=e.target.closest('[data-date]');
    if(!date)return;
    const day=Number(date.dataset.date);
    const target={ArrowLeft:(day+6)%7,ArrowRight:(day+1)%7,Home:0,End:6}[e.key];
    if(typeof target!=='number')return;
    e.preventDefault();
    setDay(target)?.focus({preventScroll:true});
  });
  const clock=c||activeClass();
  let timer;
  if(clock&&(route==='yoklama'||instructor)&&isLive(clock)){
    if(!read('lessonSince',0))save('lessonSince',Date.now());
    timer=setInterval(()=>{
      if(!host.isConnected){clearInterval(timer);return}
      const {number,seconds}=currentCode(clock);
      const time=host.querySelector('[data-seconds]'), display=host.querySelector('[data-code]');
      if(!time||!display)return;
      time.textContent=seconds;
      if(display.textContent!==number){
        display.textContent=number;
        const graphic=host.querySelector('[data-qr]');
        if(graphic)graphic.innerHTML=qr(number);
      }
    },500);
  }
  host.addEventListener('change',e=>{
    if(!e.target.matches('[data-attend]'))return;
    const index=Number(e.target.dataset.attend);
    record(c,index,e.target.checked);
    show('roll');
    host.querySelector(`[data-attend="${index}"]`).focus({preventScroll:true});
    toast('Katılım güncellendi.');
  });
  host.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const d=button.dataset;
    if('date' in d)setDay(Number(d.date));
    else if('delta' in d) {
      const current=host.querySelector('[data-date][aria-pressed=true]');
      setDay(Number(current.dataset.date)+Number(d.delta));
      const next=host.querySelector(`[data-delta="${d.delta}"]`);
      (next.disabled?host.querySelector('[data-delta]:enabled'):next).focus({preventScroll:true});
    }else if('view' in d)show(d.view);
    else if('teacher' in d) {
      save('lessonStaff',Number(d.teacher));refresh();
    }else if('calendar' in d)calendar(c);
    else if('notes' in d){
      const text=`${c.title} · ${c.day} Mayıs 2027\n${c.room} · Selin Acar\n\n${read('lessonNote-'+c.id,c.exercise)}\n`;
      download('jam-adasi-'+c.id+'.txt',text,'text/plain');
    }else if('edit' in d) {
      writeDialog('Ders içeriği','Atölye notları',read('lessonNote-'+c.id,c.exercise),text=>{
        save('lessonNote-'+c.id,text);show('material');toast('Ders notları güncellendi.');
      });
    }else if('answer' in d) {
      const list=questions(c), item=list[Number(d.answer)];
      writeDialog('Soruyu yanıtla',item.q,'',text=>{
        item.a=text;item.by=staff[staffMode()];save('lessonQuestions-'+c.id,list);show('questions');toast('Yanıt kaydedildi.');
      });
    }else if('reply' in d) {
      const list=read('support',[]), item=list[Number(d.reply)];
      writeDialog('Destek talebini yanıtla',item.title,'',text=>{
        item.status='resolved';item.reply=text;item.by=staff[staffMode()];save('support',list);refresh();toast('Yanıt Poyraz takımına iletildi.');
      });
    }else if('session' in d) {
      const close=isLive(c);
      save('lessonActive',close?'':c.id);save('lessonSince',Date.now());refresh();
      toast(close?'Yoklama kapandı.':'Yoklama açıldı.');
    }else if('pay' in d) {
      updateEarnings(Number(d.pay),r=>{r.status=r.status==='pending'?'approved':'paid'});
      toast('Hakediş güncellendi.');
    }else if('fix' in d)correction(Number(d.fix));
  });
  host.addEventListener('input',e=>e.target.setCustomValidity?.(''));
  host.addEventListener('submit',e=>{
    e.preventDefault();
    const form=e.target, type=form.dataset.form, values=new FormData(form);
    const body=String(values.get('body')||'').trim();
    function warn(name,text) {
      const field=form.elements.namedItem(name);
      field.setCustomValidity(text);field.reportValidity();
    }
    if(type==='attend'){
      const active=activeClass();
      if(!active||active.id!==form.dataset.sessionId){refresh();toast('Açık yoklama değişti.');return}
      if(values.get('code')!==currentCode(active).number)return warn('code','Kod geçersiz. Güncel altı haneli kodu gir.');
      record(active,0,true);refresh();toast('Katılımın kaydedildi.');
    }else if(type==='ask'){
      if(!body)return warn('body','Sorunu yaz.');
      save('lessonQuestions-'+c.id,[{q:body,a:'',author:profile('katilimci').name},...questions(c)]);
      show('questions');toast('Sorun eğitmene iletildi.');
    }else if(type==='comment') {
      save('lessonFeedback-'+c.id,{value:Number(values.get('value')),body});
      show('feedback');toast('Geri bildirimin kaydedildi.');
    }
  });
  return ()=>clearInterval(timer);
}

