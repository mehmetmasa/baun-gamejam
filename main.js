import {session,api,switchEvent} from './client.js';
import {read,save} from './core.js';
import {boat} from './brand.js';
import {dialog,esc,go,icon,profile,role,setRole,toast,banner,campInfo,registration,roles,workspaceFor} from './core.js';

const pages={
  home:[''],atlas:['sayfalar'],guide:['kamp','sss'],apply:['basvuru','durum'],archive:['etkinlikler','arsiv'],
  account:['giris','panel','hesap'],news:['duyurular','bildirimler'],album:['galeri'],docs:['belge','belgeler'],
  team:['takim','jam'],submission:['teslim'],pay:['hakedis'],learn:['program','egitimler','yoklama','egitmen'],
  games:['oyunlar','oyun','sonuclar','juri'],admin:['yonetim'],events:['sistem'],ops:['organizasyon']
};
const subpages={
 'yonetim/basvurular':'admission','yonetim/puanlama':'admission','yonetim/egitimler':'learn',
 'yonetim/takimlar':'team','yonetim/teslimler':'submission','yonetim/oduller':'games',
 'organizasyon/ayarlar':'events','organizasyon/duyurular':'news','organizasyon/belgeler':'docs',
 'sistem/kullanicilar':'users','egitmen/destek':'team'
};
// Load page styles without changing the open page. Activate just that page's
// dependencies, in the same order on a deep link and after client navigation.
const sheets=new Map();
const extraStyles={
  account:['news'],home:['docs','play'],games:['jury-admin','play','submission'],
  learn:['schedule'],submission:['submit-form','play'],team:['team-admin'],admission:['admin']
};
function loadStyles(moduleName){
 return Promise.all([moduleName,...(extraStyles[moduleName]||[])].map(name=>{
  if(!sheets.has(name))sheets.set(name,new Promise((resolve,reject)=>{
    const sheet=document.createElement('link');
    sheet.rel='stylesheet';
    sheet.media='not all';
    sheet.href='pages/'+name+'.css';
    sheet.onload=()=>resolve(sheet);
    sheet.onerror=()=>{sheets.delete(name);sheet.remove();reject(new Error('Stil yüklenemedi.'))};
    const next=[...document.querySelectorAll('link[data-page-style]')].find(el=>el.dataset.pageStyle>name);
    sheet.dataset.pageStyle=name;
    (next||document.querySelector('#theme-style')).before(sheet);
  }));
  return sheets.get(name);
 }));
}
function activateStyles(styles){
 document.querySelectorAll('link[data-page-style]').forEach(sheet=>{
  sheet.media=styles.includes(sheet)?'all':'not all';
 });
}
const departments={
 yonetim:['yonetim','yonetim/basvurular','yonetim/puanlama','yonetim/egitimler','yonetim/takimlar','yonetim/teslimler','yonetim/oduller','yonetim/raporlar'],
 organizasyon:['organizasyon','organizasyon/ayarlar','organizasyon/gorevler','organizasyon/butce','organizasyon/kaynaklar','organizasyon/sponsorlar','organizasyon/duyurular','organizasyon/belgeler'],
 sistem:['sistem','sistem/kullanicilar']
};
const nav={
  bildirimler:['Bildirimler','bell'],
  'yonetim/puanlama':['Seçim ölçütleri','sliders-horizontal'],'yonetim/egitimler':['Eğitimler','presentation'],
  'yonetim/teslimler':['Teslimler','flag'],'yonetim/raporlar':['Raporlar','chart-no-axes-combined'],
  'organizasyon/ayarlar':['Ayarlar','settings-2'],'organizasyon/gorevler':['Görevler','list-checks'],
  'organizasyon/butce':['Bütçe','wallet'],'organizasyon/kaynaklar':['Kaynaklar','package-open'],
  'organizasyon/sponsorlar':['Sponsorlar','handshake'],'organizasyon/duyurular':['Duyurular','megaphone'],
  'organizasyon/belgeler':['Belgeler','scroll-text'],
  sayfalar:['Site haritası','layout-grid'],
  '':['Ana sayfa','map'],kamp:['Kamp rehberi','compass'],program:['Kamp programı','calendar-days'],duyurular:['Duyurular','megaphone'],
  basvuru:['Kampa başvur','ticket'],sss:['Sık sorulan sorular','circle-help'],durum:['Başvuru durumum','mail-open'],
  etkinlikler:['Etkinlikler','calendar-range'],oyunlar:['Oyunlar','gamepad-2'],sonuclar:['Sonuçlar ve ödüller','trophy'],
  galeri:['Kamp albümü','images'],arsiv:['Geçmiş kamplar','archive'],belge:['Belge doğrula','badge-check'],
  giris:['Giriş yap','user-round'],hesap:['Hesabım','settings-2'],panel:['Panelim','book-open'],
  takim:['Takımım','users-round'],jam:['Game Jam','timer'],teslim:['Oyun teslimi','upload'],belgeler:['Belgelerim','scroll-text'],
  egitimler:['Eğitimlerim','notebook-pen'],yoklama:['Yoklama','scan-line'],egitmen:['Atölyelerim','presentation'],'egitmen/destek':['Takım desteği','messages-square'],hakedis:['Hakediş','wallet'],
  juri:['Değerlendirme','star'],yonetim:['Kamp yönetimi','compass'],organizasyon:['Organizasyon','clipboard-list'],sistem:['Etkinlik yönetimi','settings-2'],
  'sistem/kullanicilar':['Kullanıcılar','users-round'],'galeri/onay':['Albüm onayı','image-plus'],
  'yonetim/basvurular':['Başvurular','inbox'],'yonetim/takimlar':['Takımlar','users-round'],'yonetim/oduller':['Ödüller','award'],
};
const rolesNav={
  katilimci:['panel','egitimler','yoklama','takim','jam','teslim','belgeler'],
  aday:['panel','durum','program'],
  egitmen:['panel','egitmen','egitmen/destek','hakedis','program'],
  juri:['panel','juri','oyunlar','sonuclar'],
  organizator:['panel','yonetim','organizasyon','hakedis','galeri/onay'],
  yonetici:['panel','sistem','sistem/kullanicilar','yonetim','organizasyon']
};
rolesNav.yardimci=rolesNav.egitmen;
const link=(key,cls='',text,withIcon=true)=>`<a class="${cls}" href="#/${key}"${location.hash==='#/'+key?' aria-current="page"':''}>${withIcon?icon(nav[key]?.[1]||'arrow-right',18):''}${text||nav[key]?.[0]}</a>`;
const brand=()=>`<a class="sitebrand" href="#/" aria-label="Jam Adası ana sayfa">${session.config.logo==='boat'?boat:icon(session.config.logo,40)}<span><b>BAÜN</b>Oyun Geliştirme Kampı</span></a>`;
const header=document.querySelector('#siteheader');
const primary=[['kamp','Kamp rehberi'],['program','Program'],['jam','Game Jam'],['oyunlar','Oyunlar'],['duyurular','Duyurular']];
function themeButton(){
 const dark=document.documentElement.dataset.mode==='dark';
 return `<button data-theme aria-label="${dark?'Açık':'Koyu'} temaya geç" title="${dark?'Açık':'Koyu'} tema">${icon(dark?'sun':'moon',20)}</button>`;
}
const eventLabel=()=>esc(session.event.name)+' · '+session.event.start.slice(0,4);
function applyTheme(){
 const html=document.documentElement;
 const config=session.config;
 if(config.customColor)html.style.setProperty('--sun',config.color);
 else html.style.removeProperty('--sun');
 html.style.setProperty('--art-footer','url("assets/'+config.background+'.webp")');
 html.style.setProperty('--font-display',({serif:'Georgia,serif',sans:'var(--font-ui)',display:"'Fraunces',Georgia,serif"})[config.font]);
 html.dataset.font=config.font;
 html.dataset.mode=read('mode','light')==='dark'?'dark':'light';
}
function switcher(){
 return `<button class="event-switch" data-events aria-label="Etkinlik değiştir, ${eventLabel()}">${icon('calendar-range',17)}<span>${eventLabel()}</span>${icon('chevrons-up-down',16)}</button>`;
}
function eventMenu(){
 const phases={application:'Başvuru',camp:'Eğitim',jam:'Game Jam',results:'Sonuçlar'};
 const d=dialog('Etkinlik değiştir',`<div class="season-list">${session.events.map(e=>`
  <button type="button" data-id="${esc(e.id)}" aria-current="${e.id===session.event.id}">
    <img alt="" src="assets/${e.config.cover}.webp">
    <span><strong>${esc(e.name)}</strong><small>${e.start.slice(0,4)} · ${e.state==='draft'?'Taslak':e.state==='archived'?'Arşiv':phases[e.phase]}</small></span>
    ${icon(e.id===session.event.id?'check':'chevron-right')}
  </button>`).join('')}</div><a class="arrow" href="#/etkinlikler">Tüm etkinlikler ${icon('arrow-right',17)}</a>`);
 d.querySelectorAll('[data-id]').forEach(button=>button.onclick=()=>{
   const path=location.hash.slice(2);
   const [section,sub]=path.split('/');
   const area=section+'/'+sub;
   const target=Object.hasOwn(subpages,area)||(Object.hasOwn(departments,section)&&departments[section].includes(area))?area:
     workspaceFor(path)?section:'';
   d.close();
   if(button.dataset.id!==session.event.id)switchEvent(button.dataset.id,target);
 });
}
const bell=()=>`<a class="mail-bell" href="#/bildirimler" aria-label="Bildirimler, ${session.unread} okunmamış">${icon('bell',20)}${session.unread?'<b>'+session.unread+'</b>':''}</a>`;
function navigation(route){
 const user=profile(),cta=registration();
 const current=({oyun:'oyunlar',sonuclar:'oyunlar'})[route]||route;
 const action=cta.label;
 return `<div class="masthead">${brand()}
  <nav class="direct-nav" aria-label="Kamp sayfaları">
   ${primary.map(([path,label])=>`<a href="#/${path}"${current===path?' aria-current="page"':''}>${label}</a>`).join('')}
  </nav>
  <div class="sea-tools${route?'':' island-tools'}">
    ${user.id?`${bell()}<a href="#/panel" class="user-journal"${route==='panel'?' aria-current="page"':''}>${icon('layout-grid',17)} Panelim</a><button class="avatar-btn" data-account aria-label="Hesap menüsü"><img alt="" src="assets/avatar-${user.id}.webp"></button>`:`
     <a class="sign-in" href="#/giris" aria-label="Giriş yap"${route==='giris'?' aria-current="page"':''}>${icon('user-round',18)}<span>Giriş yap</span></a>
     ${link(cta.path,'nav-action',action,false)}`}
    ${themeButton()}<button data-menu aria-label="Menü" aria-haspopup="dialog">${icon('menu',23)}</button>
  </div>
 </div>${route && (user.id||session.event.state!=='published'||session.event.phase!=='application')?`<div class="context-bar"><div class="wrap">${switcher()}<span>${session.event.state==='archived'?'Arşiv · Salt okunur':session.event.state==='draft'?'Taslak ön izlemesi':campInfo().range}</span></div></div>`:''}`;
}
function setHeader(route){
 header.classList.toggle('island-header',!route);
 header.classList.toggle('over-art',!route);
 header.innerHTML=navigation(route);
}
const identity=()=>`<div class="row"><img src="assets/avatar-${profile().id}.webp" alt="" class="menu-face"><div><b>${esc(profile().name)}</b><p class="fine muted">${profile().label} · ${eventLabel()}</p></div></div>`;
function openMenu(){
 const section=(title,items)=>`<div class="menu-section"><span class="eyebrow">${title}</span>${items.map(k=>link(k,'',k==='basvuru'?cta.label:null)).join('')}</div>`;
 const signed=!!profile().id;
 const cta=registration();
 const campus=['','kamp','program','jam','duyurular','sss'];
 const discover=['oyunlar','sonuclar','galeri','etkinlikler','arsiv','belge'];
 const personal=signed?[...rolesNav[role()].filter(k=>!campus.includes(k)&&!discover.includes(k)),'bildirimler','hesap']:
    ['giris',...(cta.path==='basvuru'?['basvuru']:[]),'durum','sayfalar'];
 const d=dialog('Menü',`<div class="menu-context between">${switcher()}${themeButton()}</div><div class="menu-groups">
   ${section('Kamp',campus)}
   ${section('Oyunlar ve arşiv',discover)}
   ${section(signed?profile().label:'Hesap ve başvuru',personal)}
  </div><div class="between menu-end">
   ${signed?identity():`<p class="muted">${cta.path==='basvuru'?'Son başvuru <b>'+campInfo().deadline+'</b>':eventLabel()}</p>`}
   ${signed?`<div class="row">${link('sayfalar','arrow','Site haritası',false)}${link('giris','btn small','Rol değiştir',false)}</div>`:link(cta.path,'btn',cta.label)}
  </div>`);
 d.classList.add('ada-menu');
}
function accountMenu(){
 const d=dialog('Kamp kartım',`${identity()}${link('panel','account-item','Panelim')}
 ${link('bildirimler','account-item')}${link('hesap','account-item')}${link('giris','account-item','Rol değiştir')}
 <button data-logout class="account-item">${icon('log-out',18)}Çıkış yap</button>`);
 d.classList.add('account-card');
 d.querySelector('[data-logout]').onclick=async()=>{await api('/auth/logout',{});session.user=null;setRole('ziyaretci');d.close();location.assign('/#/')}
}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-theme]')){
    const next=document.documentElement.dataset.mode==='dark'?'light':'dark';
    save('mode',next);
    const html=document.documentElement;
    // Switch foregrounds and surfaces in the same frame, including open dialogs.
    html.classList.add('changing-theme');
    html.dataset.mode=next;
    requestAnimationFrame(()=>requestAnimationFrame(()=>html.classList.remove('changing-theme')));
    const button=e.target.closest('[data-theme]');
    const restoreFocus=button.matches(':focus-visible');
    const parent=button.parentElement;
    document.querySelectorAll('[data-theme]').forEach(b=>b.outerHTML=themeButton());
    if(restoreFocus)parent.querySelector('[data-theme]').focus({preventScroll:true});
    return;
 }
 if(e.target.closest('[data-events]')){document.querySelector('dialog[open]')?.close();eventMenu();return}
 if(!e.target.closest('#siteheader'))return;
 if(e.target.closest('[data-menu]'))openMenu();
 if(e.target.closest('[data-account]'))accountMenu();
});
function setFooter(route){
 const cta=registration();
 const invitation=cta.path==='basvuru'?[esc(session.event.name)+' · Başvuru','Son başvuru <span>'+campInfo().deadline+' · 23.59</span>']
   :cta.path==='durum'?['Başvurunu takip et','Davetini ve güncel durumunu kontrol et.']
   :[cta.path==='panel'?'Kamp panelin':esc(session.event.name),campInfo().range+' · '+campInfo().place];
 const col=(name,links)=>`<nav aria-label="${name}"><h3>${name}</h3>${links.map(k=>link(k,'','',false)).join('')}</nav>`;
 document.getElementById('footer').innerHTML=`
 ${!route?`<section class="footer-invite">
    <div class="wrap"><div><h2>${invitation[0]}</h2><p>${invitation[1]}</p></div>
    <a class="btn sun" href="#/${cta.path}">${cta.label} ${icon('arrow-right',18)}</a></div>
 </section>`:''}
  <div class="wrap"><div class="foot-top"><div>${brand()}<p>${campInfo().range}<br>${campInfo().place}</p></div>
 ${col('Jam Adası',['kamp','program','duyurular','sss'])}${col('Keşfet',['etkinlikler','oyunlar','sonuclar','galeri','arsiv'])}
 ${col('Hesap ve belgeler',profile().id?['panel','hesap','belge','sayfalar']:['giris','basvuru','durum','belge','sayfalar'])}</div>
 <div class="between foot-base"><button class="back-harbor" type="button" aria-label="Sayfanın başına dön">${icon('arrow-up',18)} Başa dön</button><span>Balıkesir Üniversitesi · Oyun Geliştirme Kampı</span><a href="#/" class="row">${icon('map',17)} Ada haritası</a></div></div>`;
 document.querySelector('.back-harbor').onclick=()=>{
   document.getElementById('page').focus({preventScroll:true});
   window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 };
}
function roleNav(root,route,parts){
 const key=role();
 const inWorkspace=workspaceFor(parts.join('/'))||(key==='katilimci'&&route==='jam')||(key==='aday'&&['durum','basvuru'].includes(route));
 if(!rolesNav[key]||!inWorkspace)return;
 const links=departments[route]||rolesNav[key];
 const area=parts.slice(0,2).join('/');
 const active=route==='basvuru'?'durum':links.includes(area)?area:route;
 const slot=root.querySelector('.panorama');
 if(!slot)return;
 slot.insertAdjacentHTML('afterend',`<div class="rolebar">
  <nav class="wrap" aria-label="Kamp paneli">${links.map(k=>link(k,'',k===route&&departments[route]?'Genel bakış':undefined,!departments[route])).join('')}</nav></div>`);
 root.querySelector(`.rolebar [href="#/${active}"]`)?.setAttribute('aria-current','page');
}
// The current page is the heading below the trail. Each level is a real return link.
function trail(root,route,parts){
 const intro=root.querySelector('.pano-text');
 if(!intro)return;
 const parents=[''];
 if((workspaceFor(parts.join('/'))||route==='jam'&&role()==='katilimci')&&route!=='panel')parents.push('panel');
 if(route==='oyun'||route==='sonuclar')parents.push('oyunlar');
 else if(route==='arsiv')parents.push('etkinlikler');
 else if(parts[1]&&nav[route]&&!(route==='program'&&Number(parts[1]))&&route!=='sss')parents.push(route);
 const path=parents.map((k,i)=>`<span>${i?icon('chevron-right',14):''}${link(k,'',k?nav[k][0]:'Ana sayfa',false)}</span>`).join('');
 intro.insertAdjacentHTML('beforebegin',`<nav class="wrap page-path" aria-label="Üst sayfalar">${icon('arrow-left',16)}${path}</nav>`);
}
function entryHint(root,requested,allowed){
 const label=nav[requested]?.[0];
 if(!allowed||!label)return;
 const info=root.querySelector('.pano-heading p');
 if(info)info.textContent=allowed.length===Object.keys(roles).length
  ?`“${label}” sayfasına devam etmek için giriş yap.`
  :`“${label}” sayfası için ${allowed.map(r=>roles[r][0]).join(' veya ')} hesabıyla devam et.`;
}
let cleanup,version=0,activeEntry=0;
const offsets=new Map();
const previousPages=new Map();
function followMap(){
 const update=()=>header.classList.toggle('over-art',window.scrollY<24);
 update();
 window.addEventListener('scroll',update,{passive:true});
 return ()=>window.removeEventListener('scroll',update);
}
function followTabs(page){
 const bar=page.querySelector('.rolebar nav');
 if(!bar)return;
 const active=bar.querySelector('a[aria-current]');
 const update=()=>{
   bar.classList.toggle('has-previous',bar.scrollLeft>1);
   bar.classList.toggle('has-next',bar.scrollLeft+bar.clientWidth<bar.scrollWidth-1);
 };
 bar.addEventListener('scroll',update,{passive:true});
 const observer=new ResizeObserver(()=>{
   if(active)bar.scrollLeft=Math.max(0,active.offsetLeft-(bar.clientWidth-active.offsetWidth)/2);
   update();
 });
 observer.observe(bar);
 if(active)observer.observe(active);
 return observer;
}
function rememberPosition(){
 if(activeEntry&&history.state?.adaEntry===activeEntry)offsets.set(activeEntry,{top:window.scrollY,hash:location.hash||'#/'});
}
async function show(same=false){
 const id=++version;
 const incoming=await api('/session');
 if(id!==version)return;
 Object.assign(session,incoming);
 applyTheme();
 const parts=location.hash.replace(/^#\/?/,'').split('/').map(x=>{try{return decodeURIComponent(x)}catch{return ''}});
 const requested=parts[0],allowed=workspaceFor(parts.join('/'));
 if(allowed&&!allowed.includes(role())){
   const match=session.user?.roles.find(key=>allowed.includes(key));
   if(match)setRole(match);
 }
 const gate=allowed&&!allowed.includes(role());
 const route=gate?'giris':requested;
 const alias=parts.slice(0,2).join('/');
 const moduleName=!gate&&Object.hasOwn(subpages,alias)?subpages[alias]:Object.keys(pages).find(k=>pages[k].includes(route));
 if(!history.state?.adaEntry){
   history.replaceState({...history.state,adaEntry:Date.now()+id},'');
   const last=offsets.get(activeEntry);
   if(last)previousPages.set(history.state.adaEntry,last.hash);
 }
 const entry=history.state.adaEntry;
 const scroll=same?window.scrollY:offsets.get(entry)?.top||0;
 if(!same){
   document.querySelectorAll('dialog[open]').forEach(el=>el.close());
   const toast=document.getElementById('toast');
   if(toast.dataset.page!==location.hash)toast.classList.remove('show');
 }
 const page=document.createElement('main');page.id='page';page.tabIndex=-1;
 let module,styles=[];
 if(moduleName)[module,styles]=await Promise.all([import('./pages/'+moduleName+'.js'),loadStyles(moduleName)]);
 if(id!==version)return;
 await module?.load?.(route,gate?[route]:parts);
 if(id!==version)return;
 if(typeof cleanup==='function')cleanup();
 cleanup=null;
 activateStyles(styles);
 setHeader(route);setFooter(route);
 page.innerHTML=module ? module.render(route,gate?[route]:parts) : banner({title:'Sayfa bulunamadı',actions:link('','btn sun')});
 if(route){
   trail(page,route,gate?[route]:parts);
   if(gate)entryHint(page,requested,allowed);
   else roleNav(page,route,parts);
 }
 document.getElementById('page').replaceWith(page);
 document.title=route?(page.querySelector('h1')?.textContent.trim()||'Kamp')+' · '+session.event.name:session.event.name+' · BAÜN Oyun Geliştirme Kampı';
 activeEntry=entry;
 if(!same)page.focus({preventScroll:true});
 window.scrollTo({top:scroll,left:0,behavior:'instant'});
 const tabObserver=followTabs(page);
 const unmount=module?.mount?.(page,route,gate?[route]:parts);
 const stopFollowing=route?null:followMap();
 cleanup=()=>{tabObserver?.disconnect();stopFollowing?.();if(typeof unmount==='function')unmount()};
 rememberPosition();
 if(scroll&&!same)window.scrollTo({top:scroll,left:0,behavior:'instant'});
}
window.addEventListener('scroll',rememberPosition,{passive:true});
function start(same=false){
 const active=version+1;
 document.querySelector('#page').setAttribute('aria-busy','true');
 show(same).catch(e=>{
 if(active!==version)return;
 console.error(e);
 header.classList.remove('island-header','over-art');
 document.querySelector('#page').removeAttribute('aria-busy');
 document.querySelector('#page').innerHTML=banner({title:'Sayfa açılamadı',description:esc(e.status?e.message:'Bağlantıyı kontrol edip tekrar dene.'),actions:'<a href="/#/" class="btn sun">Haritaya dön</a><button type="button" class="btn" data-retry>Yeniden dene</button>'});
 document.querySelector('[data-retry]').onclick=()=>start();
})}
window.addEventListener('unhandledrejection',e=>{
 const message=e.reason?.status?e.reason.message:'İşlem tamamlanamadı. Lütfen tekrar dene.';
 const modal=document.querySelector('dialog[open]');
 if(!modal)return toast(message);
 let alert=modal.querySelector('.request-error');
 if(!alert){alert=document.createElement('p');alert.className='request-error';alert.role='alert';modal.append(alert)}
 alert.textContent=message;
 alert.scrollIntoView({block:'nearest'});
});
window.addEventListener('hashchange',()=>start());
window.addEventListener('ada-refresh',()=>start(true));
document.addEventListener('click',e=>{
 const a=e.target.closest?.('a[href^="#/"]');
 if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.defaultPrevented)return;
 rememberPosition();
 if(a.hash===previousPages.get(activeEntry)&&a.closest('.page-path,.pano-actions,.lr-detail-nav,.news-letter')){
   e.preventDefault();history.back();return;
 }
 if(a.hash===(location.hash||'#/')){e.preventDefault();offsets.delete(activeEntry);start()}
});
if('scrollRestoration' in history)history.scrollRestoration='manual';
start();
document.querySelector('.skip').onclick=e=>{e.preventDefault();document.getElementById('page').focus()}
