import {banner, icon, esc, read, save, toast, dialog, refresh, profile as userProfile, role, registration} from '../core.js';
import {guideSettings} from './guide.js';

const team = [
  ['Deniz Kaya', 'Programcı', 'Köprü', 'Yankı', '#176C84', '#E67B4D', 'Yalnızca karşı kıyıdan bakınca görünen bir yol var.'],
  ['Ege Akın', 'Programcı', 'Akıntı', 'Pusula', '#195078', '#F2C552', 'Rüzgâr her estiğinde yönler yer değiştiriyor.'],
  ['İdil Şen', 'Tasarımcı', 'Fener', 'Gölge', '#754765', '#F1A665', 'Gölgen, senin gidemediğin kıyılara ulaşabilir.'],
  ['Mert Yalçın', 'Tasarımcı', 'Zeytin', 'Saat', '#5C7748', '#A54635', 'Her dalın ucunda başka bir mevsim saklı.']
];
const initialTasks = [
  {id:'a', title:'İki kıyı arasındaki geçişi kodla', member:0, done:false},
  {id:'b', title:'İskele için gece paletini hazırla', member:2, done:false},
  {id:'c', title:'Karakter hareketini test et', member:1, done:true},
  {id:'d', title:'İlk bölümün taslağını çiz', member:3, done:true}
];
const initialLog = () => [
  {id:'a', member:2, date:dates.first+' · 17.00', text:'İki kıyıya farklı saatler verdik. Birinde güneş doğarken diğerinde batacak. İlk renk denemeleri hazır.'},
  {id:'b', member:0, date:dates.first+' · 16.25', text:'Fikrimiz netleşti. Kıyılar arasında ışıkla yol çizen küçük bir tekneyi yöneteceğiz.'}
];
const sample = {
  title:'Kıyı Çizgisi', description:'Güneş bir kıyıda doğup diğerinde batarken, küçük teknenle iki iskeleyi birbirine bağla. Işıklar sönmeden yolunu bul.',
  file:'kiyi-cizgisi.zip', url:'', source:'', controls:'Yön tuşlarıyla ilerle, boşluk tuşuyla feneri yak.'
};
const avatar = (id,size=40) => '<img class="tz-face" width="'+size+'" height="'+size+'" src="assets/avatar-'+(id+1)+'.webp" alt="">';
const isDesigner = () => {
  const app=read('application',{});
  return app.status==='accepted'&&app.track==='Oyun tasarımı';
};
const tasks = () => {
  const designer=isDesigner();
  return read('tasks',initialTasks.map(t=>({...t,member:designer&&[0,2].includes(t.member)?2-t.member:t.member})));
};
const journal = () => read('teamlog', initialLog());
const requests = () => read('support', []);
const submitted = () => read('submission', null);
const id = () => String(Date.now());
const double = n => String(n).padStart(2,'0');
const get = (form,key) => form.elements.namedItem(key).value.trim();
const shortDate=day=>day.toLocaleDateString('tr-TR',{day:'numeric',month:'long'});
function schedule(){
  const {jam,end}=guideSettings();
  // The participant preview starts just after the two sample journal entries.
  const deadline=Date.UTC(end.getFullYear(),end.getMonth(),end.getDate(),13);
  return {first:shortDate(jam),last:shortDate(end),deadline};
}
let dates;
function now(){
  let anchor=read('jamAnchor',null);
  if(!anchor){anchor=Date.now();save('jamAnchor',anchor)}
  return dates.deadline-(48*60-72)*60000+Math.max(0,Date.now()-anchor);
}
function date(){
  const t=new Date(now()+10800000);
  return t.getUTCDate()+' '+['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'][t.getUTCMonth()]+' · '+double(t.getUTCHours())+'.'+double(t.getUTCMinutes());
}
function clock(){
  const seconds=Math.max(0,Math.ceil((dates.deadline-now())/1000));
  return [Math.floor(seconds/3600), Math.floor(seconds/60)%60,seconds%60].map(double).join(':');
}
function countdown(){
  return '<span class="tz-clock" data-countdown role="timer">'+clock()+'</span>';
}
function completeModal(title,fields,label,onSave){
  const el=dialog(title,'<form class="tz-modal stack">'+fields+'<div class="row"><button type="submit" class="btn sun">'+label+icon('check',17)+'</button><button type="button" class="btn line" data-back>Vazgeç</button></div></form>');
  const form=el.querySelector('form');
  form.querySelector('[data-back]').onclick=()=>el.close();
  form.addEventListener('input',e=>e.target.setCustomValidity(''));
  form.onsubmit=e=>{
    e.preventDefault();
    for(const f of form.querySelectorAll('[required]')){
      if(!f.value.trim()){f.setCustomValidity('Bu alanı doldur.'); f.reportValidity();return}
    }
    el.close(); onSave(form);
  };
}
const coverChoices=[
  ['kiyi','Kıyıda bir tekne'],['yelken','Koyda yelkenli'],['gece','Ay ışığında ada'],['degirmen','Gün batımında değirmen']
];
const coverIndex=game=>Math.max(0,coverChoices.findIndex(([art])=>art===game.cover));
function cover(game,editable=false){
  const [art,caption]=coverChoices[coverIndex(game)];
  return `<div class="tz-photo">
    <img src="assets/${art}.webp" alt="${caption}">
    <span>${icon('sailboat',16)} Poyraz</span>
    ${editable?`<div class="tz-cover-shift"><button type="button" aria-label="Önceki kapak" data-cover="-1">${icon('chevron-left')}</button>
      <button type="button" aria-label="Sonraki kapak" data-cover="1">${icon('chevron-right')}</button></div>`:''}
  </div>`;
}
function project(){
  const current=submitted(),draft=read('gameDraft',null),game=current||draft;
  const open=openForGames();
  const status=current?'Teslim edildi':draft?'Kayıtlı taslak':'Oyun teslimi';
  const action=current?'Teslimi incele':draft?'Taslağa devam et':'Oyunu teslim et';
  const title=game?game.title||'Adsız oyun':waiting()?'Teslimler henüz açılmadı':open?'Son teslim '+dates.last+' · 16.00':'Teslimler kapandı';
  const info=!open&&!current?closedText():game?game.description:'Takım adına bir kişi oyunun bağlantısını veya ZIP dosyasını gönderebilir.';
  return `<aside class="tz-project">${game?cover(game):''}
    <div class="tz-note"><p class="eyebrow">${status}</p>
    <h3>${esc(title)}</h3>${info?`<p class="muted">${esc(info)}</p>`:''}
    ${open||current?`<a class="arrow" href="#/teslim">${action}${icon('arrow-right',17)}</a>`:''}</div></aside>`;
}
function taskBoard(){
  const list=tasks(),done=list.filter(t=>t.done).length;
  return '<div class="tz-actions"><div class="tz-progress"><span>'+done+' / '+list.length+' görev tamamlandı</span><progress value="'+done+'" max="'+(list.length||1)+'"></progress></div><button class="btn small" data-add="task">'+icon('plus',18)+'Görev ekle</button></div>'+
    (list.length?'<ul class="tz-tasks">'+list.map(t=>{
      const index=team[t.member]?t.member:0;
      return '<li><label><input type="checkbox" data-task="'+esc(String(t.id))+'" '+(t.done?'checked':'')+'><span>'+esc(t.title)+'</span></label><span class="tz-owner">'+avatar(index,31)+'<span>'+team[index][0].split(' ')[0]+'</span></span><button type="button" data-edit="'+esc(String(t.id))+'" aria-label="'+esc(t.title)+' görevini düzenle">'+icon('pencil',16)+'</button></li>';
    }).join('')+'</ul>':'<p class="muted">Henüz görev yok. İlk görevi ekleyerek iş bölümünü başlat.</p>');
}
function logView(){
  return '<div class="tz-actions"><p class="eyebrow">Geliştirme günlüğü</p><button class="btn small" data-add="log">'+icon('notebook-pen',18)+'Not yaz</button></div>'+
    '<ol class="tz-log">'+journal().map(n=>'<li>'+avatar(n.member)+'<div><div class="between"><strong>'+team[n.member][0]+'</strong><small class="muted">'+esc(n.date)+'</small></div><p>'+esc(n.text)+'</p></div></li>').join('')+'</ol>';
}
function supportView(){
  return '<div class="tz-actions"><p class="eyebrow">Eğitmen desteği</p><button class="btn small" data-add="support">'+icon('plus',18)+'Talep aç</button></div>'+
    (requests().length?requests().map(r=>'<article class="tz-support"><div class="between"><small class="muted">'+esc(r.date)+'</small><span class="badge '+(r.status==='resolved'?'':'gold')+'">'+(r.status==='resolved'?'Yanıtlandı':'Yanıt bekliyor')+'</span></div><h3>'+esc(r.title)+'</h3><p>'+esc(r.text)+'</p>'+(r.reply?'<blockquote><b>'+esc(r.by||'Eğitmen')+'</b><br>'+esc(r.reply)+'</blockquote>':'')+'</article>').join(''):
      '<div class="tz-empty"><img src="assets/kare-2.webp" alt=""><div><h3>Eğitmenin burada</h3><p>Henüz bir talep açmadın. Bir mekanikte takıldıysan ya da tasarımına ikinci bir göz arıyorsan eğitmenine yaz.</p></div></div>');
}
function boardBody(section){
  if(!['gorevler','gunluk','destek'].includes(section))section='gorevler';
  return '<nav class="tabs tz-tabs" aria-label="Takım çalışma alanı">'+[['gorevler','Görevler'],['gunluk','Günlük'],['destek','Destek']].map(([v,l])=>
    '<a href="#/takim'+(v==='gorevler'?'':'/'+v)+'"'+(v===section?' class="active" aria-current="page"':'')+'>'+l+'</a>').join('')+'</nav><div class="tz-list">'+({gunluk:logView,destek:supportView,gorevler:taskBoard}[section]||taskBoard)()+'</div>';
}
function teamPage(parts){
  return banner({title:'Poyraz takımı',art:'yelken',eyebrow:'Takımım · Jam Adası 2027',description:'Görevleri paylaş, günlüğe not ekle veya eğitmenden destek iste.',actions:'<a class="btn sun" href="#/jam">Game Jam alanı'+icon('arrow-right',19)+'</a>'})+
    '<div class="wrap section tz-team"><div class="tz-members" role="group" aria-label="Poyraz takımındaki dört kişi">'+team.map(([name,job],i)=>'<div>'+avatar(i,68)+'<div><strong>'+name+'</strong><span class="muted">'+job+(i===0?' · Sen':'')+'</span></div></div>').join('')+'</div>'+
    '<div class="tz-split"><section class="tz-board" aria-label="Takım çalışması">'+boardBody(parts[1]||'gorevler')+'</section>'+ project()+'</div></div>';
}
function mountTeam(page,parts){
  const board=page.querySelector('.tz-board');
  const view=parts[1]||'gorevler';
  const reload=()=>{board.innerHTML=boardBody(view)};
  board.onchange=e=>{
    const input=e.target.closest('[data-task]');if(!input)return;
    const list=tasks(),task=list.find(t=>String(t.id)===input.dataset.task);if(!task)return;
    task.done=input.checked;
    save('tasks',list);
    const done=list.filter(t=>t.done).length;
    board.querySelector('progress').value=done;
    board.querySelector('.tz-progress span').textContent=done+' / '+list.length+' görev tamamlandı';
  };
  board.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.add==='task'||b.dataset.edit){
      const list=tasks(),t=list.find(v=>String(v.id)===b.dataset.edit);
      completeModal(t?'Görevi düzenle':'Yeni görev',
        '<label class="field">Görev<input required maxlength="100" name="title" value="'+esc(t?.title||'')+'" placeholder="Örn. İlk bölümü test et"></label>'+
        '<label class="field">Sorumlu<select name="member">'+team.map(([name],i)=>'<option value="'+i+'" '+(t?.member===i?'selected':'')+'>'+name+'</option>').join('')+'</select></label>',t?'Kaydet':'Görev ekle',form=>{
          const changes={title:get(form,'title'),member:Number(get(form,'member'))};
          if(t)Object.assign(t,changes);else list.unshift({...changes,done:false,id:id()});
          save('tasks',list);reload();toast(t?'Görev güncellendi.':'Görev eklendi.');
        });
    }else if(b.dataset.add==='log'){
      completeModal('Günlüğe not ekle','<label class="field">Bugün neler yaptın?<textarea required maxlength="650" name="text" rows="5" placeholder="Takımınla paylaşmak istediğin gelişmeleri yaz."></textarea></label>','Notu ekle',form=>{
        save('teamlog',[{id:id(),member:0,date:date(),text:get(form,'text')},...journal()]);reload();toast('Not günlüğe eklendi.');
      });
    }else if(b.dataset.add==='support'){
      completeModal('Destek talebi','<label class="field">Konu<input name="title" required maxlength="90"></label><label class="field">Nasıl yardımcı olabiliriz?<textarea name="text" rows="5" maxlength="800" required></textarea></label><p class="fine muted">Talebin bu önizlemedeki eğitmen paneline düşer.</p>','Talep oluştur',form=>{
        save('support',[{id:id(),title:get(form,'title'),text:get(form,'text'),date:date(),status:'open',reply:''},...requests()]);reload();toast('Destek talebin oluşturuldu.');
      });
    }
  };
}
const profile=()=>read('inspiration',team[0].slice(2));
function ideaCard(member){
  const [a,b,c,d,sentence]=member===0?profile():team[member].slice(2);
  const scene=['kiyi','yelken','fener','degirmen'][member];
  return `<article class="tz-card">
    <div class="tz-scene"><img src="assets/${scene}.webp" alt=""></div>
    <div class="tz-card-body">
      <span class="eyebrow">Poyraz · Fikir kartı 0${member+1}</span>
      <h3>${esc(a)} <i>&amp;</i> ${esc(b)}</h3>
      <p>“${esc(sentence)}”</p>
      <div class="tz-swatches">${[c,d].map(hex=>`<span><i style="--swatch:${/^#[a-f0-9]{6}$/i.test(hex)?hex:'#ffffff'}"></i>${esc(hex.toUpperCase())}</span>`).join('')}</div>
      <div class="tz-credit"><b>${team[member][0]}</b>${member===0?`<button class="arrow" data-edit-card>${icon('pencil',16)} Düzenle</button>`:`<small>${team[member][1]}</small>`}</div>
    </div>
  </article>`;
}

// The little sailboat travels towards the lighthouse over the 48-hour jam.
const boatX=()=>Math.round(51+201*Math.max(0,Math.min(1,1-(dates.deadline-now())/172800000)));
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
function jamOverview(){
  const account=role(),guest=account==='ziyaretci';
  const action=['organizator','yonetici'].includes(account)?{path:'yonetim/teslimler',label:'Teslimleri yönet'}:registration();
  const steps=[
    [dates.first,'13.30','Takımlarla tanışma','Atölye salonunda takımınla buluş ve görevleri paylaş.'],
    [dates.first,'16.00','Tema açıklanıyor','Konferans salonunda tema duyurulduğunda 48 saatlik süre başlar.'],
    [dates.last,'16.00','Oyun teslimi kapanıyor','Takımdan bir kişi oynanabilir sürümü bağlantı veya ZIP dosyası olarak teslim eder.'],
    [dates.last,'16.30','Jüri sunumları','Takımınla oyununu tanıt. Ödül töreni saat 19.00’da.']
  ];
  return banner({title:'48 saatlik Game Jam',eyebrow:'Jam Adası 2027',
    description:'Beş günlük atölyenin ardından iki programcı ve iki tasarımcı aynı takımda buluşur. Amaç, açıklanan temaya uygun bir oyun geliştirmek.',
    actions:`<a class="btn sun" href="#/${action.path}">${action.label}${icon('arrow-right',18)}</a>`+
      (guest?'<a class="arrow" href="#/giris">Katılımcı girişi '+icon('log-in',17)+'</a>':'')})+
    `<div class="wrap section tz-overview">
      <section><h2>Yarışma programı</h2>
        <ol>${steps.map(([date,time,label,detail])=>`<li><div>${date}<strong>${time}</strong></div><div><h3>${label}</h3><p>${detail}</p></div></li>`).join('')}</ol>
        <a class="arrow" href="#/program">Tüm kamp programı ${icon('arrow-right',18)}</a>
      </section>
      <aside><h2>Jüri neye bakıyor?</h2>
        <p>Jüri oynanışı, özgünlüğü, temaya uyumu ve sunumu değerlendirir. Geçen yılın oyunlarını deneyerek fikir edinebilirsin.</p>
        <a class="arrow" href="#/oyunlar">Geçen yılın oyunları ${icon('arrow-right',18)}</a>
        <a class="arrow" href="#/sss/jam">Game Jam hakkında sorular ${icon('arrow-right',18)}</a>
      </aside>
    </div>`;
}
function jamPage(){
  const {theme,stage}=jamState(), open=openForGames();
  const title=waiting()?'Tema henüz kapalı':esc(theme);
  const description=waiting()?'Tema '+dates.first+' saat 16.00’da açıklanacak. O zamana kadar takımının fikir kartlarını keşfet.':
    theme==='İki Yaka'?'Birbirine ulaşamayan iki yer, iki zaman ya da iki kişi. Aralarındaki bağı nasıl kurarsın?':'Takımınla birlikte temayı yorumla ve ortaya çıkan fikri 48 saatte bir oyuna dönüştür.';
  const action=submitted()?'Teslimi incele':read('gameDraft',null)?'Taslağa devam et':'Oyunu teslim et';
  const actions=open||submitted()?'<a class="btn sun" href="#/teslim">'+action+icon('arrow-right',19)+'</a>':'<a class="btn sun" href="#/takim">Takımım'+icon('arrow-right',19)+'</a>';
  const display=stage==='Jam başladı'&&!open?'<strong>Süre doldu</strong><button class="tz-restart" data-restart>Örnek saati sıfırla</button>':open?countdown()+'<span>Örnek yarışma saati</span>':'<strong>'+esc(waiting()?dates.first+' · 16.00':stage)+'</strong>';
  return banner({title,art:'degirmen',eyebrow:'Game Jam · Yarışma teması',description,actions})+`
    <div class="section wrap tz-jam">
      <section class="tz-ticket">
        <div class="tz-display"><span class="eyebrow">${open?'Teslime kalan süre':waiting()?'Başlangıç':'Teslimler kapandı'}</span>${display}</div>
        ${passage(open)}
        <div class="tz-cut"><span class="eyebrow">Poyraz · Son teslim</span><strong>${dates.last} · 16.00</strong></div>
      </section>
      <div class="tz-ideas">
        <div class="tz-intro"><p class="eyebrow">${icon('palette',20)} Takımın ilham defteri</p>
          <h2>Fikir kartları</h2>
          <p class="lead">İki kavram, iki renk ve bir cümle. Takım arkadaşlarından birini seç, oyun için ne hayal ettiğini keşfet.</p>
          <div class="tz-people" role="group" aria-label="Fikir kartını seç">
            ${team.map(([name],i)=>`<button data-person="${i}" aria-pressed="${!i}">${avatar(i,63)}<span>${name.split(' ')[0]}</span></button>`).join('')}
          </div>
        </div>
        <div class="tz-cards" aria-live="polite">${ideaCard(0)}</div>
        <a class="arrow" href="#/takim">Takım alanına dön ${icon('arrow-up-right',18)}</a>
      </div>
    </div>`;
}
function mountJam(page){
  const cards=page.querySelector('.tz-cards');
  const selectors=Array.from(page.querySelectorAll('[data-person]'));
  function choose(member){
    selectors.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===member)));
    cards.innerHTML=ideaCard(member);
  }
  let touch;
  cards.ontouchstart=e=>{
    touch=e.touches.length===1?e.touches[0]:null;
  };
  cards.ontouchcancel=()=>{touch=null};
  cards.ontouchend=e=>{
    if(!touch)return;
    const dx=e.changedTouches[0].clientX-touch.clientX, dy=e.changedTouches[0].clientY-touch.clientY;
    touch=null;
    if(Math.abs(dx)<55||Math.abs(dx)<Math.abs(dy)*1.5)return;
    const current=selectors.findIndex(el=>el.getAttribute('aria-pressed')==='true');
    choose((current+(dx<0?1:-1)+team.length)%team.length);
  };
  selectors.forEach((btn,i)=>btn.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    const next=(i+(e.key==='ArrowRight'?1:-1)+team.length)%team.length;
    choose(next);selectors[next].focus();
  });
  page.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-restart')){
      save('jamAnchor',Date.now());refresh();return;
    }
    if(b.dataset.person)choose(Number(b.dataset.person));
    if(b.hasAttribute('data-edit-card')){
      const p=profile();
      completeModal('Fikir kartım',
        '<div class="tz-pairs">'+[0,1].map(i=>'<label class="field">'+(i+1)+'. kavram<input name="concept'+i+'" required maxlength="25" value="'+esc(p[i])+'"></label>').join('')+
        [2,3].map(i=>'<label class="field">'+(i-1)+'. renk<input name="color'+i+'" type="color" value="'+esc(p[i])+'"></label>').join('')+'</div>'+
        '<label class="field">Bir cümle<textarea name="sentence" rows="3" required maxlength="135">'+esc(p[4])+'</textarea></label>','Kartı kaydet',form=>{
          save('inspiration',['concept0','concept1','color2','color3','sentence'].map(key=>get(form,key)));
          cards.innerHTML=ideaCard(0);toast('Fikir kartın kaydedildi.');
        });
    }
  };
}

const jamState=()=>read('adminJam',{stage:'Jam başladı',theme:'İki Yaka'});
const openForGames=()=>jamState().stage==='Jam başladı'&&now()<dates.deadline;
export function teamProgress(){
  dates=schedule();
  const list=tasks();
  return {total:list.length,done:list.filter(t=>t.done).length,open:openForGames(),first:dates.first,last:dates.last};
}
const waiting=()=>jamState().stage==='Hazırlık';
const closedText=()=>waiting()?'Teslimler '+dates.first+' saat 16.00’da açılacak.':'Teslim süresi sona erdi.';
function preview(game){
  return `<aside class="tz-project tz-preview" aria-label="Oyun kartı önizlemesi">
    ${cover(game,true)}
    <div class="tz-note">
      <div class="tz-cover-details" aria-live="polite">
        <strong data-cover-label>Kapak ${coverIndex(game)+1} / ${coverChoices.length}</strong><span>Oyun önizlemesi</span>
      </div>
      <h3 data-game-title>${esc(game.title||'Oyunun adı')}</h3>
      <p class="muted" data-game-desc>${esc(game.description||'Oyunun kısa açıklaması burada görünecek.')}</p>
    </div>
    <div class="tz-deadline">
      <div><span class="eyebrow">Son teslim</span><strong>${dates.last} · 16.00</strong></div>
      <div>${openForGames()?countdown()+'<small>Örnek yarışma saati</small>':closedText()}</div>
    </div>
  </aside>`;
}
function readiness(game){
  const done=[!!game.title,!!game.description,!!(game.file||game.url)];
  return `<div class="tz-ready" aria-label="Teslim durumu">
    ${['Ad','Açıklama','Oyun paketi'].map((label,i)=>`<span data-ready="${i}" class="${done[i]?'is-ready':''}">
    <i>${icon('check',15)}<span>${i+1}</span></i>${label}</span>`).join('')}
  </div>`;
}
function receiptValue(value){
  return /^https?:\/\//i.test(value)
    ?`<a href="${esc(value)}" target="_blank" rel="noopener noreferrer">${esc(value)} ${icon('arrow-up-right',16)}</a>`
    :esc(value);
}
function deliveryBody(edit=false){
  const current=submitted(), draft=read('gameDraft',null), game=draft||current||{};
  if(current&&!edit){
    return '<article class="tz-done paper"><div class="tz-receipt">'+cover(current)+'</div>'+
      '<div class="stack"><div class="between"><span class="badge">'+icon('circle-check',17)+' Teslim edildi</span><small class="muted">'+esc(current.date)+' · Sürüm '+esc(current.version)+'</small></div>'+
      '<h2>'+esc(current.title)+'</h2><p>'+esc(current.description)+'</p>'+
      '<dl class="tz-details">'+[['Oyun dosyası',current.file],['Oyun bağlantısı',current.url,true],['Nasıl oynanır?',current.controls],['Kaynak kod',current.source,true]].filter(([,v])=>v).map(([label,v,link])=>'<div><dt>'+label+'</dt><dd>'+(link?receiptValue(v):esc(v))+'</dd></div>').join('')+'</dl>'+
      '<p class="muted fine">'+(openForGames()?dates.last+' saat 16.00’ya kadar güncelleyebilirsin.':closedText())+' Bu önizlemede kayıt yalnızca bu tarayıcıda tutulur.</p>'+
      '<div class="row">'+(openForGames()?'<button class="btn sun" data-revise>'+icon('pencil',17)+(draft?'Taslağa devam et':'Teslimi güncelle')+'</button>':'')+'<a class="btn line" href="#/takim">Takıma dön</a></div></div></article>';
  }
  if(!openForGames()){
    return '<div class="paper stack"><p class="eyebrow">Poyraz · Oyun teslimi</p><h2>'+closedText()+'</h2><div><a class="arrow" href="#/jam">Jam alanına dön'+icon('arrow-right',16)+'</a></div></div>';
  }
  return '<div class="tz-split"><form class="tz-form stack"><div class="between"><h2>'+(current?'Yeni sürüm':'Oyun bilgileri')+'</h2>'+
    (!draft&&!current?'<button type="button" class="arrow" data-sample>'+icon('wand-sparkles',16)+' Örneği doldur</button>':'<span class="badge gold">'+(draft?'Kayıtlı taslak':'Sürüm '+(current.version+1))+'</span>')+'</div>'+readiness(game)+
    '<label class="field">Oyunun adı<input required name="title" maxlength="65" placeholder="Oyuna bir ad ver" value="'+esc(game.title)+'"></label>'+
    '<label class="field">Kısa açıklama<textarea name="description" maxlength="450" rows="4" required placeholder="Oyuncunun amacı ne? Tema, oyuna nasıl yansıyor?">'+esc(game.description)+'</textarea></label>'+
    '<label class="field">Nasıl oynanır? (isteğe bağlı)<textarea name="controls" rows="3" maxlength="450" placeholder="Tuşlar ve oyun kuralları">'+esc(game.controls)+'</textarea></label>'+
    '<div class="tz-delivery-head"><div><h3>Oyun paketi</h3><p class="muted">Oynanabilir bir bağlantı paylaş veya ZIP dosyası seç.</p></div></div>'+
    '<label class="field">Oyun bağlantısı<input type="url" name="url" maxlength="600" placeholder="https://" value="'+esc(game.url)+'"></label>'+
    '<div class="tz-file"><label>'+icon('file-archive',26)+'<span data-file-name>'+esc(game.file||'ZIP dosyası seç')+'</span><input type="file" name="archive" aria-label="ZIP dosyası seç" accept=".zip,application/zip"></label>'+
    '<button class="mini-btn" type="button" data-remove aria-label="Dosyayı kaldır" '+(!game.file?'hidden':'')+'>'+icon('x',18)+'</button></div>'+
    '<p class="fine muted tz-caption">Bu önizlemede dosyanın yalnızca adı kaydedilir.</p>'+
    '<label class="field">Kaynak kod bağlantısı (isteğe bağlı)<input type="url" name="source" maxlength="600" placeholder="https://github.com/…" value="'+esc(game.source)+'"></label>'+
    '<div class="row tz-submit"><button class="btn sun" type="submit">'+(current?'Güncelle':'Teslim et')+icon('send',17)+'</button><button type="button" class="btn line" data-draft>Taslağı kaydet</button>'+(current?'<button type="button" class="arrow" data-cancel>Vazgeç</button>':'')+'</div>'+
    '<div class="tz-saved" role="status" hidden><span>Taslak bu tarayıcıya kaydedildi. '+(current?'Teslim edilen sürüm değişmedi.':'Oyun henüz teslim edilmedi.')+'</span><a class="arrow" href="#/takim">Takıma dön '+icon('arrow-right',16)+'</a></div></form>'+preview(game)+'</div>';
}
function submissionPage(){
  return banner({title:'Oyun teslimi',art:'gece',eyebrow:'Poyraz · Jam Adası 2027',description:'Takımınız adına tek bir oyun teslim edin. Son teslim '+dates.last+' saat 16.00.'})+
    '<section class="section wrap tz-delivery">'+deliveryBody()+'</section>';
}
function mountSubmission(page){
  const area=page.querySelector('.tz-delivery');
  function show(edit){
    area.innerHTML=deliveryBody(edit);bind();
    area.scrollIntoView({block:'start'});
  }
  function bind(){
    const revise=area.querySelector('[data-revise]');
    if(revise)revise.onclick=()=>show(true);
    const form=area.querySelector('.tz-form');if(!form)return;
    const fields=['title','description','controls','url','source'];
    const control=key=>form.elements.namedItem(key);
    const archive=control('archive'),remove=form.querySelector('[data-remove]'),saved=form.querySelector('.tz-saved');
    const previous=read('gameDraft',null)||submitted()||{};
    let filename=previous.file||'', coverId=coverIndex(previous);
    const value=()=>({...Object.fromEntries(fields.map(key=>[key,get(form,key)])),file:filename,cover:coverChoices[coverId][0]});
    const image=area.querySelector('.tz-preview .tz-photo img');
    area.querySelectorAll('[data-cover]').forEach(button=>button.onclick=()=>{
      saved.hidden=true;
      coverId=(coverId+Number(button.dataset.cover)+coverChoices.length)%coverChoices.length;
      const [art,caption]=coverChoices[coverId];
      image.src='assets/'+art+'.webp';image.alt=caption;
      area.querySelector('[data-cover-label]').textContent='Kapak '+(coverId+1)+' / '+coverChoices.length;
    });
    function sync(){
      saved.hidden=true;
      const data=value();
      area.querySelector('[data-game-title]').textContent=data.title||'Oyunun adı';
      area.querySelector('[data-game-desc]').textContent=data.description||'Oyunun kısa açıklaması burada görünecek.';
      form.querySelector('[data-file-name]').textContent=filename||'ZIP dosyası seç';
      remove.hidden=!filename;
      const done=[!!data.title,!!data.description,!!(data.file||data.url)];
      form.querySelectorAll('[data-ready]').forEach((el,i)=>el.classList.toggle('is-ready',done[i]));
    }
    form.oninput=e=>{e.target.setCustomValidity('');sync()};
    archive.onchange=()=>{
      const file=archive.files[0];if(!file)return;
      if(!/\.zip$/i.test(file.name)){
        archive.value='';toast('Lütfen ZIP biçiminde bir dosya seç.');return;
      }
      filename=file.name;control('url').setCustomValidity('');sync();
    };
    remove.onclick=()=>{archive.value='';filename='';sync()};
    const example=form.querySelector('[data-sample]');
    if(example)example.onclick=()=>{
      for(const key of fields){
        control(key).value=sample[key];control(key).setCustomValidity('');
      }
      archive.value='';filename=sample.file;sync();example.hidden=true;
    };
    const cancel=form.querySelector('[data-cancel]');
    if(cancel)cancel.onclick=()=>show(false);
    form.querySelector('[data-draft]').onclick=()=>{
      const data=value();
      if(!fields.some(key=>data[key])&&!filename){toast('Taslak için en az bir alanı doldur.');return}
      save('gameDraft',data);saved.hidden=false;
      saved.scrollIntoView({block:'nearest'});
    };
    form.onsubmit=e=>{
      e.preventDefault();
      if(!openForGames()){toast(closedText());return}
      const data=value(), current=submitted();
      const invalid=(key,message)=>{control(key).setCustomValidity(message);control(key).reportValidity()};
      for(const key of ['title','description'])if(!data[key])return invalid(key,'Bu alanı doldur.');
      if(!data.url&&!data.file)return invalid('url','Oyun bağlantısı gir veya ZIP dosyası seç.');
      for(const key of ['url','source'])if(data[key]){
        try {const link=new URL(data[key]);if(!['http:','https:'].includes(link.protocol)||!link.hostname)throw new Error()}
        catch{return invalid(key,'http:// veya https:// ile başlayan bir bağlantı gir.')}
      }
      completeModal(current?'Teslimi güncelle':'Oyunu teslim et',
        '<p class="tz-summary"><strong>'+esc(data.title)+'</strong> adlı oyun Poyraz adına '+(current?'güncellenecek.':'teslim edilecek.')+'</p><p class="fine muted tz-summary">'+esc([data.url,data.file].filter(Boolean).join(' · '))+'</p><p class="fine">Önizleme kaydı bu tarayıcıda tutulur. Dosya yüklenmez.</p>',
        current?'Güncellemeyi onayla':'Teslimi onayla',()=>{
          if(!openForGames()){toast(closedText());return}
          save('submission',{...data,date:date(),version:(current?.version||0)+1,submittedAt:now(),team:'Poyraz'});
          save('gameDraft',null);show(false);toast(current?'Teslim güncellendi.':'Oyun teslim edildi.');
        });
    };
  }
  bind();
}
export function render(route,parts=[route]){
  dates=schedule();
  if(role()!=='katilimci')return '<div class="tz">'+jamOverview()+'</div>';
  const designer=isDesigner();
  team[0][0]=esc(userProfile('katilimci').name||'Deniz Kaya');
  team[0][1]=designer?'Tasarımcı':'Programcı';
  team[2][1]=designer?'Programcı':'Tasarımcı';
  return '<div class="tz">'+(route==='takim'?teamPage(parts):route==='jam'?jamPage():submissionPage())+'</div>';
}
export function mount(root,route,parts=[route]){
  if(role()!=='katilimci')return;
  const page=root.querySelector('.tz');
  if(route==='takim'){mountTeam(page,parts);return}
  if(route==='jam')mountJam(page);else mountSubmission(page);
  const timer=setInterval(()=>{
    const remaining=page.querySelector('[data-countdown]');
    if(remaining){
      remaining.textContent=clock();
      if(route==='jam')page.querySelector('[data-sail]')?.setAttribute('transform','translate('+boatX()+' 117)');
      if(route==='jam'&&remaining.textContent==='00:00:00')refresh();
    }
  },1000);
  return ()=>clearInterval(timer);
}
