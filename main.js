import {boat} from './brand.js';
import {dialog,esc,go,icon,profile,role,setRole,toast,banner,campInfo,registration,roles,workspaceFor} from './core.js';

const pages={
  home:[''],atlas:['sayfalar'],guide:['kamp','sss'],apply:['basvuru','durum'],archive:['etkinlikler','arsiv'],
  account:['giris','panel','hesap'],news:['duyurular'],album:['galeri'],docs:['belge','belgeler'],
  team:['takim','jam','teslim'],learn:['program','egitimler','yoklama','egitmen','hakedis'],
  games:['oyunlar','oyun','sonuclar','juri'],admin:['yonetim','sistem'],ops:['organizasyon']
};
const nav={
  sayfalar:['Tüm ekranlar','layout-grid'],
  '':['Ana sayfa','map'],kamp:['Kamp rehberi','compass'],program:['Kamp programı','calendar-days'],duyurular:['Duyurular','megaphone'],
  basvuru:['Kampa başvur','ticket'],sss:['Sık sorulan sorular','circle-help'],durum:['Başvuru durumum','mail-open'],
  etkinlikler:['Etkinlikler','calendar-range'],oyunlar:['Oyunlar','gamepad-2'],sonuclar:['Sonuçlar ve ödüller','trophy'],
  galeri:['Kamp albümü','images'],arsiv:['Geçmiş kamplar','archive'],belge:['Belge doğrula','badge-check'],
  giris:['Giriş ve rol seçimi','user-round'],hesap:['Hesabım','settings-2'],panel:['Panelim','book-open'],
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
const link=(key,cls='',text,withIcon=true)=>`<a class="${cls}" href="#/${key}"${location.hash==='#/'+key?' aria-current="page"':''}>${withIcon?icon(nav[key][1],18):''}${text||nav[key][0]}</a>`;
const brand=`<a class="sitebrand" href="#/" aria-label="Jam Adası ana sayfa">${boat}<span><b>BAÜN</b>Oyun Geliştirme Kampı</span></a>`;
const header=document.querySelector('#siteheader');
const primary=[['kamp','Kamp rehberi'],['program','Program'],['oyunlar','Oyunlar'],['duyurular','Duyurular'],['sss','SSS']];
function navigation(route){
 const user=profile(),cta=registration();
 const current=({oyun:'oyunlar',sonuclar:'oyunlar'})[route]||route;
 const action=cta.label;
 return `<div class="masthead">${brand}
  <nav class="direct-nav" aria-label="Kamp sayfaları">
   ${primary.map(([path,label])=>`<a href="#/${path}"${current===path?' aria-current="page"':''}>${label}</a>`).join('')}
  </nav>
  <div class="sea-tools">
    ${user.id?`${route==='panel'?'':`<a href="#/panel" class="user-journal">${icon('layout-grid',17)} Panelim</a>`}<button class="avatar-btn" data-account aria-label="Hesap menüsü"><img alt="" src="assets/avatar-${user.id}.webp"></button>`:`
     ${route==='giris'?'':`<a class="sign-in" href="#/giris" aria-label="Giriş yap">${icon('user-round',18)}<span>Giriş yap</span></a>`}
     ${['basvuru','durum','kamp','giris','jam'].includes(route)?'':link(cta.path,'nav-action',action,false)}`}
    <button data-menu aria-label="Menü" aria-haspopup="dialog">${icon('menu',23)}</button>
  </div>
 </div>`;
}
function setHeader(route){
 const user=profile();
 header.classList.toggle('island-header',!route);
 if(!route){
  header.innerHTML=`${brand}
   <nav class="island-tools" aria-label="Kamp">
    ${user.id?`<button data-account aria-label="Hesap menüsü"><img src="assets/avatar-${user.id}.webp" alt=""></button>`:`<a href="#/giris" aria-label="Giriş yap">${icon('user-round',22)}</a>`}
    <button data-menu aria-haspopup="dialog">Menü ${icon('waves',21)}</button>
   </nav>`;
  return;
 }
 header.innerHTML=navigation(route);
}
const identity=()=>`<div class="row"><img src="assets/avatar-${profile().id}.webp" alt="" class="menu-face"><div><b>${esc(profile().name)}</b><p class="fine muted">${profile().label} · 2027</p></div></div>`;
function openMenu(){
 const section=(title,items)=>`<div class="menu-section"><span class="eyebrow">${title}</span>${items.map(k=>link(k,'',k==='basvuru'?cta.label:null)).join('')}</div>`;
 const signed=!!profile().id;
 const cta=registration();
 const personal=signed?rolesNav[role()]:[...(cta.path==='basvuru'?['basvuru']:[]),'durum','giris','belge'];
 const d=dialog('Menü',`<div class="menu-groups">
   ${signed?section(profile().label,personal):''}
   ${section('Kamp',['','kamp','program','jam','duyurular','sss'].filter(k=>!personal.includes(k)))}
   ${signed?'':section('Başvuru ve belgeler',personal)}
   ${section('Oyunlar ve arşiv',['oyunlar','sonuclar','galeri','etkinlikler','arsiv',...(signed?['belge']:[])].filter(k=>!personal.includes(k)))}
  </div><div class="between menu-end">
   ${signed?identity():`<p class="muted">Son başvuru <b>${campInfo().deadline}</b></p>`}
   ${signed?`<div class="row">${link('hesap','arrow','Hesabım',false)}${link('giris','btn small','Rol değiştir',false)}</div>`:link(cta.path,'btn',cta.label)}
  </div>`);
 d.classList.add('ada-menu');
}
function accountMenu(){
 const d=dialog('Kamp kartım',`${identity()}${link('panel','account-item','Panelim')}
 ${link('hesap','account-item')}${link('giris','account-item','Rol değiştir')}
 <button data-logout class="account-item">${icon('log-out',18)}Çıkış yap</button>`);
 d.classList.add('account-card');
 d.querySelector('[data-logout]').onclick=()=>{setRole('ziyaretci');d.close();go('');toast('Çıkış yaptın.')}
}
document.addEventListener('click',e=>{
 if(!e.target.closest('#siteheader,.page-nav'))return;
 if(e.target.closest('[data-menu]'))openMenu();
 if(e.target.closest('[data-account]'))accountMenu();
});
function setFooter(route){
 const cta=registration();
 const invitation=cta.path==='basvuru'?['Jam Adası’na katıl','Son başvuru <span>'+campInfo().deadline+' · 23.59</span>']
   :cta.path==='durum'?['Başvurunu takip et','Davetini ve güncel durumunu kontrol et.']
   :['Kamp panelin',campInfo().range+' · '+campInfo().place];
 const col=(name,links)=>`<nav aria-label="${name}"><h3>${name}</h3>${links.map(k=>link(k,'','',false)).join('')}</nav>`;
 document.getElementById('footer').innerHTML=`
 ${!route?`<section class="footer-invite">
    <div class="wrap"><div><h2>${invitation[0]}</h2><p>${invitation[1]}</p></div>
    <a class="btn sun" href="#/${cta.path}">${cta.label} ${icon('arrow-right',18)}</a></div>
 </section>`:''}
  <div class="wrap"><div class="foot-top"><div>${brand}<p>${campInfo().range}<br>${campInfo().place}</p></div>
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
 const inWorkspace=workspaceFor(parts.join('/'))||(key==='katilimci'&&route==='jam')||(key==='aday'&&route==='durum');
 if(!rolesNav[key]||!inWorkspace||route==='panel')return;
 const links=rolesNav[key].filter(k=>k!=='panel');
 const active=links.includes(parts.join('/'))?parts.join('/'):route;
 const slot=root.querySelector('.panorama');
 if(!slot)return;
 slot.insertAdjacentHTML('afterend',`<div class="rolebar">
  <nav class="wrap" aria-label="Kamp paneli">${links.map(k=>link(k)).join('')}</nav></div>`);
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
 const path=parents.map(k=>link(k,'',k?nav[k][0]:'Ana sayfa',false)).join(icon('chevron-right',14));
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
function followMap(page){
 const map=page.querySelector('#baj27');
 const bar=page.querySelector('.page-nav');
 const observer=new IntersectionObserver(([entry])=>{bar.hidden=entry.isIntersecting},{rootMargin:'-90px 0px 0px'});
 observer.observe(map);
 return ()=>observer.disconnect();
}
function rememberPosition(){
 if(activeEntry&&history.state?.adaEntry===activeEntry)offsets.set(activeEntry,{top:window.scrollY,hash:location.hash||'#/'});
}
async function show(same=false){
 const id=++version;
 const parts=location.hash.replace(/^#\/?/,'').split('/').map(x=>{try{return decodeURIComponent(x)}catch{return ''}});
 const requested=parts[0],allowed=workspaceFor(parts.join('/'));
 const gate=allowed&&!allowed.includes(role());
 const route=gate?'giris':requested;
 const moduleName=Object.keys(pages).find(k=>pages[k].includes(route));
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
 let module;
 if(moduleName)module=await import('./pages/'+moduleName+'.js');
 if(id!==version)return;
 if(typeof cleanup==='function')cleanup();
 cleanup=null;
 setHeader(route);setFooter(route);
 page.innerHTML=module ? module.render(route,gate?[route]:parts) : banner({title:'Sayfa bulunamadı',actions:link('','btn sun')});
 if(!route){
   const bar=document.createElement('div');
   bar.className='page-nav';
   bar.hidden=true;
   bar.innerHTML=navigation('');
   page.querySelector('.hm-home').prepend(bar);
 }else{
   trail(page,route,gate?[route]:parts);
   if(gate)entryHint(page,requested,allowed);
   else roleNav(page,route,parts);
 }
 document.getElementById('page').replaceWith(page);
 document.title=(route?(page.querySelector('h1')?.textContent.trim()||'Kamp')+' · Jam Adası':'Jam Adası · BAÜN Oyun Geliştirme Kampı');
 activeEntry=entry;
 if(!same)page.focus({preventScroll:true});
 window.scrollTo({top:scroll,left:0,behavior:'instant'});
 const unmount=module?.mount?.(page,route,gate?[route]:parts);
 const stopFollowing=route?null:followMap(page);
 cleanup=()=>{stopFollowing?.();if(typeof unmount==='function')unmount()};
 rememberPosition();
 if(scroll&&!same)window.scrollTo({top:scroll,left:0,behavior:'instant'});
}
window.addEventListener('scroll',rememberPosition,{passive:true});
function start(same=false){show(same).catch(e=>{
 console.error(e);
 document.querySelector('#page').innerHTML=banner({title:'Sayfa açılamadı',art:'iskele',actions:'<a href="#/" class="btn sun">Haritaya dön</a>'});
})}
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
