import icons from './assets/icons.js';

export const esc = value => String(value ?? '').replace(/[&<>"']/g, k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const memory = new Map();
export function read(key, fallback) {
  try {return JSON.parse(memory.get(key) ?? localStorage.getItem('ada:'+key)) ?? fallback} catch {return fallback}
}
export function save(key, value) {
  const encoded = JSON.stringify(value);
  try {
    if (encoded == null) localStorage.removeItem('ada:'+key);
    else localStorage.setItem('ada:'+key, encoded);
    memory.delete(key);
  } catch { memory.set(key,encoded ?? 'null'); toast('Tarayıcı şu an yalnızca bu sekmede kayıt tutabiliyor.') }
}
export const roles = {
  aday:['Başvuru sahibi','Deniz Kaya',1,'durum','Başvurunu takip et'],
  katilimci:['Katılımcı','Deniz Kaya',1,'panel','Kamp günlüğünü aç'],
  egitmen:['Eğitmen','Selin Acar',5,'egitmen','Atölyeni yönet'],
  juri:['Jüri','Nehir Kurt',7,'juri','Oyunları değerlendir'],
  organizator:['Organizatör','Okan Demir',8,'yonetim','Kampı yönet'],
  yonetici:['Sistem yöneticisi','İdil Şen',3,'sistem','Etkinlikleri yönet']
};
export function role() {
  const key=read('role','ziyaretci');
  return Object.hasOwn(roles,key)?key:'ziyaretci';
}
export function setRole(key) { save('role',key) }
export function profile(key=role()) {
  const [label,name,id,home,action]=roles[key]||['Ziyaretçi','Ziyaretçi',0,'giris','Giriş yap'];
  const data=key==='aday' || (key==='katilimci' && read('application',{}).status==='accepted') ? read('application',{}) : {};
  return {label,name:data.name||name,id,home,action,email:data.email||'',...read('profile-'+key,{})};
}
export function icon(name, size=20) {
  const key=String(name).split('-').map(part=>part.slice(0,1).toUpperCase()+part.slice(1)).join('');
  const paths=icons[key]||Object.entries(icons).find(([k])=>k.toLowerCase()===key.toLowerCase())?.[1]||icons.Sparkle;
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths.map(([tag,attr])=>'<'+tag+' '+Object.entries(attr).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')}</svg>`
}
let counter=0;
export function stamp(label='JAM ADASI',symbol='sailboat') {
  const id='muhr'+(++counter);
  const art=icon(symbol,68).replace('<svg ','<svg x="46" y="46" ').replace('1.95','1.45');
  return `<svg class="ada-stamp" viewBox="0 0 160 160" fill="none" stroke="currentColor" aria-hidden="true">
    <defs><path id="${id}" d="M19 80a61 61 0 1 1 122 0 61 61 0 1 1-122 0"/></defs>
    <circle cx="80" cy="80" r="77" stroke-width="3"/><circle cx="80" cy="80" r="72"/><circle cx="80" cy="80" r="53" stroke-width="2"/>
    <text font-size="12" font-family="DM Sans,sans-serif" font-weight="900" fill="currentColor" stroke="none" letter-spacing="2.3"><textPath href="#${id}" textLength="381">${esc(label.toLocaleUpperCase('tr'))} • BALIKESİR • 2027 • BAÜN • </textPath></text>${art}
    <path d="m48 47 1 4 4 1-4 1-1 4-1-4-4-1 4-1zM113 47l1 4 4 1-4 1-1 4-1-4-4-1 4-1z" fill="currentColor"/></svg>`
}
const tear = Array.from({length:240},(_,i)=>'L'+(i*4.21).toFixed(1)+' '+(10+Math.sin(i*.38)*2.8+Math.sin(i*2.29)*1.82+Math.cos(i*7.34)*1.94).toFixed(1)).join('');
export const edge=`<svg class="paper-edge" viewBox="0 0 1000 20" preserveAspectRatio="none" aria-hidden="true"><path fill="currentColor" d="M0 21L0 11${tear}V21Z"/></svg>`;
export function banner({title,eyebrow,description,actions}) {
  return `<div class="panorama"><div class="wrap pano-text">
  <div class="pano-heading">
    ${eyebrow?`<div class="pano-over">${eyebrow}</div>`:''}
    <h1>${title}</h1>
    ${description?`<p>${description}</p>`:''}
  </div>
  ${actions?`<div class="pano-actions row">${actions}</div>`:''}</div></div>`
}
let timer;
export function toast(message) {
  const el=document.getElementById('toast');
  if(el.dataset)el.dataset.page=location.hash;
  el.textContent=message; el.classList.add('show');
  clearTimeout(timer); timer=setTimeout(()=>el.classList.remove('show'),3500);
}
export function go(path) {
  const dest='#/'+String(path).replace(/^#?\//,'');
  if(location.hash===dest){ refresh();window.scrollTo(0,0) }
  else location.hash=dest;
}
export function refresh() {window.dispatchEvent(new Event('ada-refresh'))}
export function dialog(title,html) {
  const el=document.createElement('dialog');
  const id='dlg'+(++counter);
  el.className='ada-modal';el.setAttribute('aria-labelledby',id);
  el.innerHTML=`<div class="modal-top"><h2 id="${id}">${esc(title)}</h2><button data-dismiss type="button" class="mini-btn" aria-label="Kapat">${icon('x')}</button></div>${html}`;
  document.body.append(el);
  el.querySelector('[data-dismiss]').onclick=()=>el.close();
  el.addEventListener('click',e=>{
    if(e.target===el){const r=el.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)el.close()}
  });
  el.addEventListener('close',()=>el.remove(),{once:true});
  el.showModal();return el;
}

export function campInfo(){
  const settings=read('eventSettings',{});
  const data=read('adminEvents',[]).find(event=>event.id==='2027');
  const date=(iso,backup)=>{
    const value=new Date(iso+'T12:00:00');
    return Number.isFinite(value.getTime())?value:new Date(backup+'T12:00:00');
  };
  const full=(d,year=true)=>d.toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:year?'numeric':undefined});
  const start=date(settings.start,'2027-05-10'),end=date(settings.end,'2027-05-16');
  const deadline=date(settings.deadline,'2027-04-25');
  const first=start.getFullYear()!==end.getFullYear()?full(start):start.getMonth()===end.getMonth()?start.getDate():full(start,false);
  const suffix=[8,9].includes(deadline.getMonth())?'E':'A';
  return {range:first+'–'+full(end),place:esc(data?.place||'Çağış Kampüsü, Balıkesir'),deadline:full(deadline),until:full(deadline,false).toLocaleUpperCase('tr')+'’'+suffix+' KADAR'};
}

export function registration(){
  const user=role();
  if(user==='aday'||(user==='ziyaretci'&&read('application',null)))return {path:'durum',label:'Başvuru durumum'};
  if(user!=='ziyaretci')return {path:'panel',label:'Panelime git'};
  return read('applicationDraft',null)
    ?{path:'basvuru',label:'Başvuruya devam et'}
    :{path:'basvuru',label:'Kampa başvur'};
}

// Role selection is a local preview. Only resume a destination that belongs to
// the selected workspace. Public routes (including the public Jam page) stay open.
const workspaceRoles={
  panel:Object.keys(roles),hesap:Object.keys(roles),
  egitimler:['katilimci'],yoklama:['katilimci'],belgeler:['katilimci'],
  takim:['katilimci'],teslim:['katilimci'],egitmen:['egitmen'],juri:['juri'],
  hakedis:['egitmen','organizator','yonetici'],
  yonetim:['organizator','yonetici'],organizasyon:['organizator','yonetici'],
  'galeri/onay':['organizator','yonetici'],sistem:['yonetici']
};
export function workspaceFor(path) {
  const section=path.split('/')[0];
  return Object.hasOwn(workspaceRoles,path)?workspaceRoles[path]:
    Object.hasOwn(workspaceRoles,section)?workspaceRoles[section]:null;
}
export function goToWorkspace(){
  const target=location.hash.slice(2);
  if(workspaceFor(target)?.includes(role()))go(target);
  else go(role()==='aday'?'durum':'panel');
}

// Keep transient filters and selections with their individual browser history entries.
export function viewState(){
  return globalThis.history?.state?.adaView||{};
}
export function keepView(changes){
  if(globalThis.history?.replaceState)history.replaceState({...history.state,adaView:{...viewState(),...changes}},'');
}
