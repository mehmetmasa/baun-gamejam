import { banner, icon, stamp, esc, profile, read, save, refresh, go, dialog, toast } from '../core.js';

const routes = {
  ayarlar: ['Etkinlik ayarları', 'settings-2', 'yelken', 'Kamp tarihlerini, kontenjanı ve adanın görsel kimliğini düzenle.'],
  butce: ['Bütçe', 'wallet', 'liman', 'Sponsor desteğini, kamp giderlerini ve onaylı eğitmen ücretlerini izle.'],
  kaynaklar: ['Kaynaklar ve ikram', 'package', 'iskele', 'Takımlara ayrılan malzemeleri ve günlük yemek programını yönet.'],
  gorevler: ['Görev dağılımı', 'list-checks', 'atolye', 'Kampın hazırlıklarını paylaş, tamamlanan işleri işaretle.'],
  duyurular: ['Duyurular', 'megaphone', 'amfi', 'Ada panosuna haber ekle veya ekibin için bir e-posta hatırlatması planla.'],
  belgeler: ['Belge yönetimi', 'award', 'kutuphane', 'Belge metinlerini düzenle, kişiye özel belge ver ve koduyla doğrula.']
};

const people = ['Deniz Kaya','Ege Akın','İdil Şen','Mert Yalçın','Selin Acar','Can Eren','Nehir Kurt','Okan Demir'];
const teams = ['Depoda', 'Poyraz', 'Mavi Saat', 'İmbat', 'Ortak alan'];
const marks = {sailboat:'Yelkenli', compass:'Pusula', anchor:'Çapa', sun:'Güneş'};
const views = {degirmen:'Yel değirmeni',yelken:'Yelkenli',iskele:'İskele',amfi:'Amfi',atolye:'Atölye',liman:'Liman'};
const lastTheme = () => read('previousTheme',{color:'#0a6556',logo:'compass',art:'iskele'});
const view = key => Object.hasOwn(views,key)?key:'degirmen';
const defaults = {
  name:'Jam Adası', start:'2027-05-10', end:'2027-05-16', deadline:'2027-04-25',
  quota:80, rules:'Başvurular bireyseldir. Takımlar kampta oluşturulur. Oyunlar 48 saat içinde teslim edilir.',
  logo:'sailboat', color:'#075881', art:'degirmen'
};
const templates = {
  'Katılım belgesi':'{ad}, Jam Adası Oyun Geliştirme Kampı ve Game Jam etkinliğine katılmıştır.',
  'Eğitmen belgesi':'{ad}, Jam Adası atölyelerinde eğitmen olarak görev yapmıştır.',
  'Yardımcı eğitmen belgesi':'{ad}, Jam Adası atölyelerinde yardımcı eğitmen olarak görev yapmıştır.',
  'Jüri belgesi':'{ad}, Jam Adası oyunlarını jüri üyesi olarak değerlendirmiştir.',
  'Ödül belgesi':'{ad}, Jam Adası jüri değerlendirmesinde ödüle layık görülmüştür.'
};
const seed = {
  budget:[
    {name:'Kamp desteği',kind:'Gelir',group:'Üniversite',amount:60000},
    {name:'Yerel teknoloji ortakları',kind:'Gelir',group:'Sponsor',amount:35000},
    {name:'Yemek ve ara öğünler',kind:'Gider',group:'İkram',amount:23800},
    {name:'Donanım kiralama',kind:'Gider',group:'Ekipman',amount:11500},
    {name:'Ödül setleri',kind:'Gider',group:'Ödüller',amount:6000}
  ],
  inventory:[
    {name:'Çizim tableti',qty:2,team:'Poyraz'},
    {name:'Oyun kumandası',qty:4,team:'Mavi Saat'},
    {name:'Uzatma kablosu',qty:12,team:'Depoda'},
    {name:'Kulaklık',qty:3,team:'İmbat'}
  ],
  meals:[
    {name:'Kahvaltı',date:'2027-05-10',time:'08:30',menu:'Ayvalık tostu, meyve ve çay'},
    {name:'Öğle yemeği',date:'2027-05-10',time:'12:30',menu:'Zeytinyağlı enginar, pilav ve ayran'},
    {name:'Gece molası',date:'2027-05-14',time:'22:00',menu:'Mercimek çorbası ve sıcak sandviç'}
  ],
  organizerTasks:[
    {name:'Yaka kartlarını baskıya ver',person:'Okan Demir',date:'2027-05-03',done:true},
    {name:'Atölye bilgisayarlarına oyun motorunu kur',person:'Can Eren',date:'2027-05-07',done:false},
    {name:'Eğitim materyallerini kontrol et',person:'Selin Acar',date:'2027-05-09',done:false}
  ],
  announcements:[],
  reminders:[{title:'Oyun teslimine iki saat kaldı',text:'Oyun dosyanızı saat 16.00’ya kadar yüklemeyi unutmayın.',audience:'Katılımcılar',date:'2027-05-16',time:'14:00'}],
  issuedDocs:[{code:'ADA-27-014',name:'Deniz Kaya',type:'Katılım belgesi',date:'16 Mayıs 2027',revoked:false,body:templates['Katılım belgesi'].replace('{ad}', 'Deniz Kaya')}]
};
const get = key => read(key,seed[key]);
const getSettings = () => ({...defaults,...read('eventSettings',{})});
const savedTemplates = () => ({...templates,...read('docTemplates',{})});
const fee = () => Number(read('approvedEarnings',4500));
const date = value => new Date(value+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric', month:'long',year:'numeric'});
const money = n => n.toLocaleString('tr-TR',{maximumFractionDigits:2})+' ₺';
const text = val => esc(String(val ?? ''));
const opts = (list,value) => list.map(v=> `<option${v===value?' selected':''}>${text(v)}</option>`).join('');
const field = (name,label,value='',type='text',attrs='') => `<label class="field">${label}<input name="${name}" type="${type}" value="${text(value)}" ${attrs} required></label>`;
const pick = (name,label,values,value) => `<label class="field">${label}<select name="${name}">${opts(values,value)}</select></label>`;
const area = (name,label,value='',max=550) => `<label class="field">${label}<textarea name="${name}" rows="4" required maxlength="${max}">${text(value)}</textarea></label>`;
const button = (cmd,label,glyph,attrs='',style='btn')=>`<button type="button" class="${style}" data-op="${cmd}" ${attrs}>${icon(glyph,17)}${label}</button>`;
const add = (key,title)=> button('edit', title, 'plus', `data-collection="${key}"`, 'btn small');
const empty = label => `<div class="op-blank">${icon('waves',31)}<p>${label}</p></div>`;
const link = (name,label=routes[name][0])=>`<a class="arrow" href="#/organizasyon/${name}">${label} ${icon('arrow-right',17)}</a>`;
const head = (name,action='')=>`<div class="between op-head"><h2>${name}</h2>${action}</div>`;
const edition = (key,i,label) => `<div class="op-edit">${button('edit','','pencil',`data-collection="${key}" data-index="${i}" aria-label="${text(label)} kaydını düzenle"`,'op-round')}${button('delete','','trash-2',`data-collection="${key}" data-index="${i}" aria-label="${text(label)} kaydını sil"`,'op-round')}</div>`;
const illustration = (art) => `<div class="op-art" aria-hidden="true"><img src="assets/${art}.webp" alt=""></div>`;
const subnav = active => `<nav class="op-nav" aria-label="Organizasyon sayfaları"><a class="arrow" href="#/yonetim">${icon('arrow-left',17)} Yönetim</a>${active?`<a class="arrow" href="#/organizasyon">Organizasyon</a><label>Sayfa seç<select aria-label="Organizasyon sayfası" data-jump>${Object.entries(routes).map(([k,v])=>`<option value="${k}" ${k===active?'selected':''}>${v[0]}</option>`).join('')}</select></label>`:''}</nav>`;

function taskLine(task,i,compact=false){
  const img = people.indexOf(task.person)+1;
  return `<div class="op-entry ${task.done?'is-done':''}">
    <label class="op-tick"><input type="checkbox" aria-label="${text(task.name)} tamamlandı" data-done="${i}" ${task.done?'checked':''}></label>
    <div class="op-main"><strong>${text(task.name)}</strong><small>${text(task.person)} · ${date(task.date)}</small></div>
    ${img?`<img class="op-avatar" alt="" src="assets/avatar-${img}.webp">`:''}
    ${compact?'':edition('organizerTasks',i,task.name)}
  </div>`;
}

function home(){
  const tasks=get('organizerTasks'), todo=tasks.filter(t=>!t.done);
  const pending=tasks.map((t,i)=>({t,i})).filter(({t})=>!t.done).sort((a,b)=>a.t.date.localeCompare(b.t.date)).slice(0,3);
  const sketch = {ayarlar:'degirmen',butce:'liman',kaynaklar:'kare-4',gorevler:'kare-2',duyurular:'iskele',belgeler:'kutuphane'};
  const notes={
    ayarlar:`${getSettings().quota} kişilik kontenjan`,
    butce:`${get('budget').length} kayıt ve eğitmen hakedişleri`,
    kaynaklar:`${get('inventory').length} çeşit malzeme · ${get('meals').length} öğün`,
    gorevler:`${todo.length} açık görev`,
    duyurular:`${get('announcements').length} yeni duyuru · ${get('reminders').length} hatırlatma`,
    belgeler:`${get('issuedDocs').filter(d=>!d.revoked).length} geçerli belge`
  };
  return `<div class="op-columns">
    <section class="op-index">
      <p class="eyebrow">Kamp defteri</p>
      <h2>Organizasyon işleri</h2>
      ${Object.entries(routes).map(([key,[title]])=>`<a href="#/organizasyon/${key}">
        <span class="op-stamp" aria-hidden="true"><img alt="" src="assets/${sketch[key]}.webp"></span>
        <span class="op-topic"><b>${title}</b><small>${text(notes[key])}</small></span>${icon('arrow-up-right',19)}
      </a>`).join('')}
    </section>
    <aside class="paper op-agenda">
      <div class="op-imprint" aria-hidden="true">${stamp('JAM ADASI','anchor')}</div>
      <p class="eyebrow">Ekip notları</p>
      <h2>Sıradaki işler</h2>
      <p class="muted">${todo.length? `${tasks.length} görevden ${todo.length} tanesi açık.` : 'Bekleyen görev yok.'}</p>
      <div class="op-lines">${pending.map(({t,i})=>taskLine(t,i,true)).join('')||empty('Yeni bir görev ekleyebilirsin.')}</div>
      ${link('gorevler','Tüm görevler')}
      ${illustration('atolye')}
    </aside>
  </div>`;
}

function reservedPlaces(){
  const samples=read('adminApplicants',null);
  const reserved=a=>['accepted','invited'].includes(a?.status);
  const current=read('application',null);
  const replacesDemo=current?.status==='accepted'&&current.name.trim().toLocaleLowerCase('tr-TR')==='deniz kaya';
  const total=samples?samples.filter(reserved).length:13;
  return total+Number(reserved(current)&&!replacesDemo);
}

function settings(){
  const s=getSettings(), previous=lastTheme(), seats=reservedPlaces();
  return `<form class="op-columns" data-settings>
    <section class="stack">
      ${head('Kamp bilgileri')}
      ${field('name','Etkinlik adı',s.name,'text','maxlength="55"')}
      <div class="op-pair">${field('start','Başlangıç',s.start,'date')}${field('end','Bitiş',s.end,'date')}</div>
      <div class="op-pair">${field('deadline','Son başvuru günü',s.deadline,'date')}${field('quota','Kontenjan',s.quota,'number',`min="${Math.max(1,seats)}" max="5000"`)}</div>
      <p class="fine muted">Başvurular son gün saat 23.59’da kapanır. Kesin kayıtlar ve davetler için ${seats} yer ayrıldı.</p>
      ${area('rules','Katılım kuralları',s.rules,1200)}
    </section>
    <section class="paper op-theme stack">
      <p class="eyebrow">Etkinlik kimliği</p>
      <div class="op-preview" style="--op-theme:${validColor(s.color)}">
        <img alt="" src="assets/${view(s.art)}.webp">
        <i>${icon(marks[s.logo]?s.logo:'sailboat',37)}</i>
        <strong>${text(s.name)}</strong><small>${date(s.start)}</small>
      </div>
      <label class="field">Ada simgesi<select name="logo">${Object.entries(marks).map(([k,name])=>`<option value="${k}" ${k===s.logo?'selected':''}>${name}</option>`).join('')}</select></label>
      <label class="field">Kamp rehberi görseli<select name="art">${Object.entries(views).map(([k,name])=>`<option value="${k}" ${k===s.art?'selected':''}>${name}</option>`).join('')}</select></label>
      <label class="field">Tema rengi<span class="op-color"><input name="color" type="color" value="${validColor(s.color)}"><output>${validColor(s.color)}</output></span></label>
      ${button('restore','Önceki temayı dene',marks[previous.logo]?previous.logo:'sailboat','','arrow')}
    </section>
    <div class="op-submit"><button type="submit" class="btn sun">Ayarları kaydet ${icon('check',18)}</button></div>
  </form>`;
}
const validColor = v => /^#[0-9A-Fa-f]{6}$/.test(v)?v:defaults.color;

function budget(){
  const items=get('budget');
  const sum=kind=>items.reduce((n,t)=>n+(t.kind===kind?t.amount:0),0);
  const income=sum('Gelir'), spent=sum('Gider')+fee(), balance=income-spent;
  return `<div class="op-columns op-ledger">
    <section>${head('Gelir ve giderler',add('budget','Kalem ekle'))}
      <div class="op-lines">${items.map((t,i)=>`<div class="op-entry">
        <div class="op-main"><strong>${text(t.name)}</strong><small>${text(t.group)} · ${t.kind}</small></div>
        <b class="op-amount ${t.kind==='Gelir'?'op-positive':''}">${t.kind==='Gelir'?'+':'−'}${money(t.amount)}</b>
        ${edition('budget',i,t.name)}</div>`).join('')}
        <a class="op-entry" href="#/hakedis"><div class="op-main"><strong>Eğitmen hakedişleri</strong><small>Onaylı tutarlar · Gider</small></div><b class="op-amount">−${money(fee())}</b>${icon('arrow-up-right',19)}</a>
      </div>
    </section>
    <aside class="paper op-note">${illustration('iskele')}<p class="eyebrow">Hesap özeti</p><h2>${balance<0?'Bütçe açığı':'Kalan bütçe'}</h2>
      <p class="op-total">${money(Math.abs(balance))}</p>
      <div class="op-stripe"><i style="width:${income?Math.min(100,spent/income*100):spent?100:0}%"></i></div>
      <div class="op-pairline"><span>Toplam gelir</span><b>${money(income)}</b></div>
      <div class="op-pairline"><span>Toplam gider</span><b>${money(spent)}</b></div>
      <a class="arrow" href="#/hakedis">Hakedişleri incele ${icon('arrow-up-right',17)}</a>
    </aside>
  </div>`;
}
function supplies(){
  const meals=get('meals').map((m,i)=>({...m,i})).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  const kit=get('inventory');
  return `<div class="grid2 op-stock">
    <section>${head('Malzeme listesi',add('inventory','Malzeme ekle'))}
      <div class="op-lines">${kit.map((t,i)=>`<div class="op-entry"><span class="op-qty">${t.qty}</span><div class="op-main"><strong>${text(t.name)}</strong><small>${text(t.team)}</small></div>${edition('inventory',i,t.name)}</div>`).join('')||empty('Henüz malzeme eklenmedi.')}</div>
    </section>
    <section class="paper op-cafe">${illustration('kare-4')}${head('Öğünler',add('meals','Öğün ekle'))}
      <div class="op-lines">${meals.map(m=>`<div class="op-entry"><div class="op-main"><small>${date(m.date)} · ${text(m.time)}</small><strong>${text(m.name)}</strong><p>${text(m.menu)}</p></div>${edition('meals',m.i,m.name)}</div>`).join('')||empty('Henüz öğün planlanmadı.')}</div>
    </section>
  </div>`;
}
function tasks(){
  const items=get('organizerTasks'),done=items.filter(t=>t.done).length;
  return `<div class="op-columns">
    <section>${head('Ekip görevleri',add('organizerTasks','Görev ekle'))}<div class="op-lines">${items.map((t,i)=>taskLine(t,i)).join('')||empty('İlk ekip görevini ekle.')}</div></section>
    <aside class="paper op-note">${illustration('kare-2')}<p class="eyebrow">İş bölümü</p>
      <h2>${done} / ${items.length} tamamlandı</h2>
      <div class="op-stripe"><i style="width:${items.length?done/items.length*100:0}%"></i></div>
      ${[...new Set(items.map(t=>t.person))].map(name=>`<div class="op-pairline"><span>${text(name)}</span><b>${items.filter(t=>!t.done&&t.person===name).length} açık</b></div>`).join('')}
      ${link('duyurular','Hatırlatma planla')}
    </aside>
  </div>`;
}
function news(){
  const notes=get('announcements'), mail=get('reminders');
  return `<div class="op-columns">
    <section>${head('Ada panosu',add('announcements','Duyuru yaz'))}
      <p class="muted">Burada yayımladığın metinler herkese açık duyurular sayfasında görünür.</p>
      <div class="op-lines">${notes.map((n,i)=>`<div class="op-entry"><div class="op-main"><small>${text(n.date)}</small><strong>${text(n.title)}</strong><p>${text(n.text)}</p></div>${edition('announcements',i,n.title)}</div>`).join('')||empty('Henüz yeni bir duyuru yayımlamadın.')}</div>
      <a href="#/duyurular" class="arrow">Panoyu gör ${icon('arrow-up-right',17)}</a>
    </section>
    <aside class="paper op-mail"><div class="op-imprint" aria-hidden="true">${stamp('ADA POSTASI','mail')}</div>
      <p class="eyebrow">E-posta</p><h2>Hatırlatmalar</h2>
      <div class="op-lines">${mail.map((n,i)=>`<div class="op-entry"><div class="op-main"><small>${date(n.date)} · ${text(n.time)}</small><strong>${text(n.title)}</strong><p>${text(n.audience)}</p></div>${edition('reminders',i,n.title)}</div>`).join('')||empty('Henüz hatırlatma planlanmadı.')}</div>
      ${add('reminders','Hatırlatma planla')}<p class="muted fine">Planlar bu tarayıcıda saklanır. Önizlemede e-posta gönderilmez.</p>
    </aside>
  </div>`;
}
function docs(){
  const docs=get('issuedDocs');
  return `<div class="op-columns">
    <section>${head('Verilen belgeler',button('issue','Belge ver','plus','','btn small'))}
      <div class="op-lines">${docs.map((d,i)=>`<div class="op-entry">
        <div class="op-main"><strong>${text(d.name)}</strong><small>${text(d.type)} · ${text(d.date)}</small><a class="arrow" href="#/belge/${encodeURIComponent(d.code)}">${text(d.code)} ${icon('arrow-up-right',16)}</a></div>
        ${d.revoked?'<span class="badge gold">İptal edildi</span>':button('revoke','İptal et','ban',`data-index="${i}"`,'btn line small')}
      </div>`).join('')}</div>
    </section>
    <aside class="paper op-templates"><div class="op-imprint" aria-hidden="true">${stamp('ONAYLI','award')}</div>
      <p class="eyebrow">Belge metinleri</p><h2>Şablonlar</h2>
      <div class="op-lines">${Object.keys(templates).map(type=>`<button class="op-entry" data-op="template" data-kind="${type}">${type}${icon('pencil',16)}</button>`).join('')}</div>
      <p class="fine muted">Değişiklikler yalnızca yeni belgelerde kullanılır.</p>
      ${illustration('kutuphane')}
    </aside>
  </div>`;
}
const pages={ayarlar:settings,butce:budget,kaynaklar:supplies,gorevler:tasks,duyurular:news,belgeler:docs};
export function render(route,parts){
  const key=Object.hasOwn(routes,parts[1])?parts[1]:'';
  const [title,,art,description]=routes[key]||['Organizasyon',null,'liman','Ekip görevlerinden etkinlik bütçesine kadar kampın tüm hazırlıklarını buradan yönet.'];
  return `${banner({title,art,description,eyebrow:'Jam Adası · Organizasyon'})}<div class="op-area wrap section">${subnav(key)}${key?pages[key]():home()}</div>`;
}

function invalid(input, message) {
  input.setCustomValidity(message);
  input.reportValidity();
  return false;
}

function bindForm(form,handle) {
  form.addEventListener('input',event => {
    if(event.target.setCustomValidity)event.target.setCustomValidity('');
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const data=Object.fromEntries(new FormData(form));
    for(const key of Object.keys(data)){
      data[key]=data[key].trim();
      if(!data[key])return invalid(form.elements[key],'Bu alanı doldur.');
    }
    handle(data,form.elements);
  });
}

function modal(title,html,label,saveChanges) {
  const el=dialog(title,`<form class="stack op-form">${html}
    <div class="row"><button class="btn" type="submit">${label}</button>
    <button class="arrow" type="button" data-cancel>Vazgeç</button></div>
  </form>`);
  const form=el.querySelector('form');
  el.querySelector('[data-cancel]').onclick=()=>el.close();
  bindForm(form,(data,controls)=>{
    const message=saveChanges(data,controls);
    if(!message)return;
    el.close();
    refresh();
    toast(message);
  });
  return form;
}

function bindSettings(form){
  const preview=form.querySelector('.op-preview');
  const controls=form.elements;
  const paint=()=>{
    preview.style.setProperty('--op-theme', controls.color.value);
    preview.querySelector('img').src=`assets/${view(controls.art.value)}.webp`;
    preview.querySelector('strong').textContent=controls.name.value.trim()||'Etkinlik adı';
    preview.querySelector('i').innerHTML=icon(controls.logo.value,37);
    preview.querySelector('small').textContent=controls.start.value?date(controls.start.value):'';
    form.querySelector('output').textContent=controls.color.value;
  };
  form.addEventListener('input',()=>{
    controls.deadline.setCustomValidity('');
    controls.end.setCustomValidity('');
    paint();
  });
  form.querySelector('[data-op="restore"]').onclick=()=>{
    const last=lastTheme();
    controls.logo.value=last.logo;
    controls.color.value=last.color;
    controls.art.value=view(last.art);
    paint();
    toast('Önceki tema önizlemede. Uygulamak için ayarları kaydet.');
  };
  bindForm(form,data=>{
    if(Date.parse(data.end)-Date.parse(data.start)<48*3600000)return invalid(controls.end,'48 saatlik jam için en az iki gün ayır.');
    if(data.deadline>=data.start)return invalid(controls.deadline,'Başvurular kamptan önce kapanmalı.');
    const old=getSettings();
    if(old.color!==data.color||old.logo!==data.logo||old.art!==data.art)save('previousTheme',{color:old.color,logo:old.logo,art:old.art});
    save('eventSettings',{...old,...data,quota:Number(data.quota)});
    const events=read('adminEvents',null);
    if(events)save('adminEvents',events.map(t=>String(t.id)==='2027'?{...t,name:data.name,start:data.start,end:data.end}:t));
    refresh();
    toast('Etkinlik ayarları kaydedildi.');
  });
}

function edit(key,index) {
  const list=get(key);
  const item=list[index]||{};
  const title={budget:'Bütçe kalemi',inventory:'Malzeme',meals:'Öğün',organizerTasks:'Ekip görevi',announcements:'Duyuru',reminders:'Hatırlatma'}[key];
  const name=label=>field('name',label,item.name,'text','maxlength="90"');
  const headline=()=>field('title','Başlık',item.title,'text','maxlength="90"');
  const when=()=>`<div class="op-pair">${field('date','Tarih',item.date||getSettings().start,'date')}${field('time','Saat',item.time||'12:00','time')}</div>`;
  const fields={
    budget:()=>name('Açıklama')+pick('kind','İşlem türü',['Gider','Gelir'],item.kind)
      +field('group','Kategori',item.group,'text','maxlength="42"')+field('amount','Tutar (₺)',item.amount,'number','min="0.01" max="999999999" step="0.01"'),
    inventory:()=>name('Malzeme adı')+field('qty','Adet',item.qty,'number','min="1" max="99999"')+pick('team','Konum veya takım',teams,item.team),
    meals:()=>name('Öğün adı')+when()+area('menu','Menü',item.menu,240),
    organizerTasks:()=>name('Görev')+pick('person','Sorumlu',people.slice(4),item.person||'Okan Demir')+field('date','Son gün',item.date||getSettings().start,'date'),
    announcements:()=>headline()+area('text','Duyuru metni',item.text,1250),
    reminders:()=>headline()+pick('audience','Alıcı grubu',['Katılımcılar','Eğitmenler','Organizasyon ekibi','Jüri üyeleri'],item.audience)
      +when()+area('text','E-posta metni',item.text,1200)+'<p class="fine muted">Plan bu tarayıcıda saklanır. E-posta gönderilmez.</p>'
  };
  const label=key==='announcements'?'Yayımla':key==='reminders'?'Planı kaydet':'Kaydet';
  modal(title,fields[key](),label,data=>{
    if(key==='announcements')data.date=item.date||new Date().toLocaleDateString('tr-TR',{day:'numeric', month:'long',year:'numeric'});
    if(key==='organizerTasks')data.done=item.done||false;
    if(key==='inventory')data.qty=Number(data.qty);
    if(key==='budget')data.amount=Number(data.amount);
    if(list[index])list[index]={...item,...data};
    else list.unshift(data);
    save(key,list);
    return key==='announcements'?'Duyuru panoda yayımlandı.':title+' kaydedildi.';
  });
}

function removeItem(key,index){
  const list=get(key), item=list[index], revoke=key==='issuedDocs';
  const label=revoke?'Belgeyi iptal et':'Kaydı sil';
  modal(label,`<p><strong>${text(item.name||item.title)}</strong> ${revoke?`adına verilen ${text(item.code)} kodlu belge geçersiz olacak.`:'kaydı silinecek.'} Devam edilsin mi?</p>`,label,()=>{
    if(revoke)item.revoked=true;
    else list.splice(index,1);
    save(key,list);
    return revoke?'Belge iptal edildi.':'Kayıt silindi.';
  });
}

function template(kind){
  const saved=savedTemplates();
  modal(kind, area('body','Şablon metni',saved[kind])+'<p class="fine muted">{ad} yerine belge sahibinin adı yazılır. Düzenleme, daha önce verilen belgeleri etkilemez.</p>', 'Şablonu kaydet',(data,controls)=>{
    if(!data.body.includes('{ad}'))return invalid(controls.body,'Belge sahibinin ismi için metne {ad} ekle.');
    save('docTemplates',{...saved,[kind]:data.body});
    return 'Belge şablonu güncellendi.';
  });
}

function issue(){
  const saved=savedTemplates();
  const approved=read('adminApplicants',[]).filter(a=>a.status==='accepted').map(a=>a.name);
  const recipients=[...new Set([...people,profile('katilimci').name,...approved])];
  const body=(type,name)=>saved[type].replaceAll('{ad}',()=>name);
  const form=modal('Yeni belge',pick('name','Belge sahibi',recipients)+pick('type','Belge türü',Object.keys(templates))+field('date','Veriliş tarihi',getSettings().end,'date')+
    '<p class="op-proof" aria-live="polite"></p>', 'Belge ver',({type,name,date:day},controls)=>{
    const list=get('issuedDocs');
    if(list.some(d=>!d.revoked&&d.type===type&&d.name===name))return invalid(controls.type,'Bu kişinin bu türde geçerli bir belgesi var.');
    const next=Math.max(14,...list.map(d=>Number(d.code.split('-').at(-1))||0))+1;
    const code='ADA-27-'+String(next).padStart(3,'0');
    save('issuedDocs',[{type,name,date:date(day),code,revoked:false,body:body(type,name)},...list]);
    return code+' kodlu belge oluşturuldu.';
  });
  const preview=()=>{
    form.elements.type.setCustomValidity('');
    form.querySelector('.op-proof').textContent=body(form.elements.type.value,form.elements.name.value);
  };
  form.addEventListener('input',preview);
  preview();
}

export function mount(root){
  const area=root.querySelector('.op-area');
  const form=area.querySelector('[data-settings]');
  if(form)bindSettings(form);
  area.addEventListener('change',({target})=>{
    if(target.matches('[data-jump]'))go('organizasyon/'+target.value);
    if(target.matches('[data-done]')){
      const list=get('organizerTasks');
      list[target.dataset.done].done=target.checked;
      save('organizerTasks',list);
      refresh();
      toast(target.checked?'Görev tamamlandı.':'Görev yeniden açıldı.');
    }
  });
  area.addEventListener('click',event=>{
    const button=event.target.closest('[data-op]');
    if(!button)return;
    const {op,collection,index,kind}=button.dataset;
    if(op==='edit')edit(collection,index);
    if(op==='delete')removeItem(collection,index);
    if(op==='revoke')removeItem('issuedDocs',index);
    if(op==='template')template(kind);
    if(op==='issue')issue();
  });
}
