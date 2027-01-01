import {banner,icon,esc,stamp,role,toast,registration,keepView,viewState,refresh,dialog} from '../core.js';
import {api,session} from '../client.js';

const audiences = {
  all:'Herkese açık', aday:'Başvuru sahipleri', katilimci:'Katılımcılar', egitmen:'Eğitmenler',
  yardimci:'Yardımcı eğitmenler', juri:'Jüri üyeleri', organizator:'Organizatörler'
};
const statuses = {queued:'Sırada',sending:'Gönderiliyor',sent:'Gönderildi',failed:'Başarısız',expired:'Süresi doldu'};
const labels = ['Kamptan','Program','Başvuru','Arşiv','Game Jam'];
const formatTime = new Intl.DateTimeFormat('tr-TR',{
  dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Istanbul'
});
const time = ms => `<time datetime="${new Date(ms).toISOString()}">${formatTime.format(ms)}</time>`;
const empty = text => `<p class="news-empty muted">${text}</p>`;
const manage = () => ['organizator','yonetici'].includes(role()) && session.event.state !== 'archived';
const illustration = '<aside class="post-illo"><img class="post-illustration" src="assets/posta.webp" alt=""></aside>';
const allRead = '<button class="arrow" data-mark>'+icon('check-check',19)+'Tümünü okundu say</button>';
const context = () => session.event.id + '/' + (session.user?.id || 0);
let feed = [], bulletins, inbox, workspace;

export async function loadNews(){
  const scope = context();
  const result = await api('/news');
  if (scope === context()) feed = result.items;
}
export function getNews(){ return feed }

export async function load(route,parts){
  const scope = context();
  const {page=1,news='Tümü',newsPage=1,mailPage=1,mailStatus='all'} = viewState();
  if (route === 'organizasyon') {
    const data = await api('/alerts/manage?'+new URLSearchParams({newsPage,mailPage,status:mailStatus}));
    if (scope === context()) workspace = data;
  } else if (route === 'bildirimler') {
    const data = await api('/alerts?'+new URLSearchParams({page}));
    if (scope === context()) inbox = data;
  } else {
    const query = parts[1] ? {id:parts[1]} : {page};
    if (!parts[1] && news !== 'Tümü') query.label = news;
    const data = await api('/news?'+new URLSearchParams(query));
    if (scope !== context()) return;
    bulletins = data;
    const item = data.items.find(n => n.id === parts[1]);
    if (session.user && item && !item.read) {
      const {unread} = await api('/news/read',{id:item.id});
      if (scope === context()) session.unread = unread;
      item.read = true;
    }
  }
}

function pages(page,count,key='page'){
  if (count < 2) return '';
  return `<nav class="news-pager between" aria-label="Sayfalama">
    <button class="btn small line" data-pager="${key}" value="${page-1}" ${page<=1?'disabled':''}>${icon('arrow-left',16)}Önceki</button>
    <span class="fine" aria-live="polite">${page} / ${count}</span>
    <button class="btn small line" data-pager="${key}" value="${page+1}" ${page>=count?'disabled':''}>Sonraki${icon('arrow-right',16)}</button>
  </nav>`;
}

export function rows(items){
  return items.map(n => `<a href="#/duyurular/${encodeURIComponent(n.id)}" class="news-row" data-tag="${esc(n.label)}">
    <img loading="lazy" src="assets/${esc(n.art)}.webp" alt=""><div>
    <small>${esc(n.date)} <i>·</i> ${esc(n.label)}${session.user && !n.read?'<b aria-label="Okunmadı"></b>':''}</small>
    <h3>${esc(n.title)}</h3></div>${icon('arrow-up-right',24)}</a>`).join('');
}

function bulletin(id){
  if (id) {
    const n = bulletins.items.find(x => x.id === id);
    if (!n) return banner({title:'Duyuruya ulaşılamıyor',actions:'<a class="btn" href="#/duyurular">Duyurulara dön</a>'});
    const action = n.path === 'basvuru' ? registration() : {path:n.path,label:n.action};
    return banner({eyebrow:'Ada postası · '+esc(n.label),title:esc(n.title)})+`
      <section class="wrap section news-letter"><div class="paper">
        <div class="between"><a class="arrow" href="#/duyurular">${icon('arrow-left',17)}Duyurular</a><time class="fine">${esc(n.date)}</time></div>
        <div class="news-message">${esc(n.text)}</div>
        <p><b>${esc(session.event.name)} ekibi</b></p>
        <div class="between news-sign"><a class="btn" href="#/${esc(action.path)}">${esc(action.label)}${icon('arrow-right',18)}</a>${stamp('ADA POSTASI','mail')}</div>
      </div></section>`;
  }
  const selected = viewState().news || 'Tümü';
  const filters = [...new Set(['Tümü',...bulletins.labels,selected])];
  return banner({title:'Duyurular',eyebrow:'Ada postası',description:'Başvuru tarihlerinden program değişikliklerine, kamptan haberler.',
    actions:manage()?'<a class="btn" href="#/organizasyon/duyurular">'+icon('pen-line',18)+'Duyuruları yönet</a>':''})+`
    <section class="wrap section news-page">${illustration}<div>
      <div class="between"><div class="tabs" role="group" aria-label="Duyuru türü">
        ${filters.map(tag => `<button aria-pressed="${tag===selected}" data-news="${esc(tag)}">${esc(tag)}</button>`).join('')}
      </div>${session.user && bulletins.unread?allRead:''}</div>
      <div class="news-list">${rows(bulletins.items)||empty(selected==='Tümü'?'Bu etkinlikte henüz duyuru yok.':'Bu konuda duyuru yok.')}</div>
      ${pages(bulletins.page,bulletins.pages)}
    </div></section>`;
}

function notifications(){
  const {unread} = inbox;
  return banner({title:'Bildirimlerim',eyebrow:esc(session.event.name),
    description:unread ? `${unread} okunmamış bildirimin var.` : 'Okunmamış bildirimin yok.',
    actions:unread ? allRead : ''})+`
    <section class="wrap section news-page">${illustration}<div class="news-inbox">
      ${inbox.items.map(n=>`<article>
        <div class="between fine muted">
          <div class="row">${!n.read?'<span class="badge gold">Yeni</span>':''}${time(n.created_at)}</div>
          ${!n.read?`<button class="arrow" data-read="${n.id}">${icon('check',16)}Okundu say</button>`:''}
        </div>
        <h2>${esc(n.subject)}</h2><p>${esc(n.body)}</p>
      </article>`).join('') || empty('Bu etkinlikte sana gelen bildirimler burada görünecek.')}
      ${pages(inbox.page,inbox.pages)}
      <a class="arrow" href="#/duyurular">Kamp duyuruları ${icon('arrow-right',17)}</a>
    </div></section>`;
}

function compose(){
  return `<div class="news-compose">
    <form class="stack paper" data-compose>
      <h2>Yeni duyuru</h2>
      <label class="field">Başlık<input required minlength="3" maxlength="160" name="title"></label>
      <label class="field">Duyuru metni<textarea required rows="6" minlength="5" maxlength="4000" name="text"></textarea></label>
      <div class="grid2">
        <label class="field">Konu<select name="label">${labels.map(label=>`<option>${label}</option>`).join('')}</select></label>
        <label class="field">Kimler görebilir?<select name="role">${Object.entries(audiences).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>
      </div>
      <label class="field">Yayın zamanı (Türkiye saati)<input type="datetime-local" name="date">
        <small class="fine muted">Hemen yayımlamak için boş bırak.</small>
      </label>
      <label class="row"><input type="checkbox" name="email">Ayrıca e-posta gönder</label>
      <div><button class="btn">${icon('mail-open',18)}Ön izle ve onayla</button></div>
    </form>
    <aside class="news-advice stack">
      <img src="assets/yelken.webp" alt="">
      <h3>Duyuru kime gider?</h3>
      <p>Herkese açık duyuruları ziyaretçiler de görebilir. Etkinlikte rolü olan herkes bildirim alır. Bir rol seçersen duyurunu yalnızca o gruba gönderirsin.</p>
      <h3>Otomatik hatırlatmalar</h3>
      <p>Başvuru, davet yanıtı, eğitim, oyun teslimi ve jüri değerlendirmesi için son 24 saatte ilgili kişilere birer hatırlatma gönderilir.</p>
    </aside>
  </div>`;
}

function publications(){
  const now = Date.now();
  const pending = workspace.news.filter(n=>n.publish_at>now);
  const published = workspace.news.filter(n=>n.publish_at<=now);
  const list = (items,title) => !items.length?'':`<section><h2>${title}</h2>
    ${items.map(n=>`<article class="news-entry">
      <div><p class="fine muted">${time(n.publish_at)} · ${esc(audiences[n.role])} · ${esc(n.label)}${n.email?' · E-posta':''}</p>
        <details><summary>${esc(n.title)}</summary><p>${esc(n.text)}</p></details>
      </div>
      ${n.publish_at>now?`<button class="btn small line" data-cancel="${esc(n.id)}">Yayını iptal et</button>`:
        !n.dispatched_at?'<span class="badge">Yayımlandı · Bildirimler sırada</span>':''}
    </article>`).join('')}
  </section>`;
  return `<div class="stack">${list(pending,'Planlanan duyurular')}${list(published,'Yayımlanan duyurular')}
    ${workspace.news.length?'':empty('Henüz duyuru yok.')}
    ${pages(workspace.newsPage,workspace.newsPages,'newsPage')}</div>`;
}

function templates(){
  return `<section class="news-templates"><h2>E-posta şablonları</h2>
    <p class="muted">Düzenlediğin şablon bu etkinlikteki yeni e-postalara uygulanır.</p>
    ${workspace.templates.map(t=>`<article class="news-entry">
      <div><h3>${esc(t.label)}</h3><p class="muted">${esc(t.subject)}</p></div>
      <button class="btn small line" data-edit="${esc(t.category)}">${icon('pen-line',16)}Düzenle</button>
    </article>`).join('')}
  </section>`;
}

function outbox(){
  const {mail,counts,mailPage,mailPages} = workspace;
  const selected = viewState().mailStatus || 'all';
  return `<section class="news-mail">
    <div class="between"><h2>Giden e-postalar</h2><button class="arrow" data-reload>${icon('refresh-cw',17)}Yenile</button></div>
    <div class="tabs" role="group" aria-label="Gönderim durumu">
      ${Object.entries({all:'Tümü',...statuses}).map(([key,title])=>`<button aria-pressed="${key===selected}" data-status="${key}">${title} (${counts[key]??0})</button>`).join('')}
    </div>
    ${mail.map(m=>`<article class="news-entry" data-delivery="${esc(m.status)}">
      <div>
        <p class="fine muted">${time(m.sent_at || m.created_at)} · ${esc(m.recipient)}</p>
        <h3>${esc(m.subject)}</h3>
      </div>
      <div class="row"><span class="fine muted">${m.attempts} deneme</span>
        <span class="badge" data-state="${esc(m.status)}">${esc(statuses[m.status])}</span>
        ${m.status==='failed'?`<button class="btn small line" data-retry="${m.id}">Yeniden dene</button>`:''}
      </div>
    </article>`).join('')}
    ${mail.length?'':empty('Bu durumda e-posta yok.')}
    ${pages(mailPage,mailPages,'mailPage')}
  </section>`;
}

function administration(){
  const panes = {write:'Duyuru yaz',history:'Yayın takvimi',templates:'Şablonlar',mail:'Giden kutusu'};
  const active = Object.hasOwn(panes,viewState().postPane) ? viewState().postPane : 'write';
  return banner({title:'Duyuru yönetimi',eyebrow:esc(session.event.name),
    actions:'<a class="arrow" href="#/duyurular">Duyurulara git '+icon('arrow-up-right',18)+'</a>'})+`
    <div class="wrap section stack news-admin">
      <div class="tabs" role="group" aria-label="Duyuru yönetimi">
        ${Object.entries(panes).map(([id,label])=>`<button data-pane="${id}" aria-pressed="${active===id}">${label}</button>`).join('')}
      </div>
      ${workspace.smtp?'':'<p class="news-warning">'+icon('info',19)+'E-posta sunucusu ayarlanmamış. Uygulama içi bildirimler çalışır, e-postalar gönderilemez.</p>'}
      ${Object.entries({write:compose,history:publications,templates,mail:outbox}).map(([id,renderPane])=>
        `<div data-post="${id}" ${active===id?'':'hidden'}>${renderPane()}</div>`).join('')}
    </div>`;
}

export function render(route,parts){
  if (route === 'organizasyon') return administration();
  if (route === 'bildirimler') return notifications();
  return bulletin(parts[1]);
}

async function save(button,path,data,message,afterSave){
  const modal = button.closest('dialog');
  const scope = context();
  const url = location.href;
  button.disabled = true;
  button.setAttribute('aria-busy','true');
  try {
    await api(path,data);
    if (scope !== context() || url !== location.href) return;
    afterSave?.();
    modal?.close();
    toast(message);
    refresh();
  } catch (error) {
    if (modal?.open) modal.querySelector('[role=alert]').textContent = error.message;
    else if (button.isConnected) toast(error.message);
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

function confirmAction(title,html,action,...args){
  const modal = dialog(title,`<div class="stack news-confirm">
    ${html}<p role="alert"></p>
    <div class="between"><button class="btn line" data-close>Vazgeç</button><button class="btn" data-confirm>${action}</button></div></div>`);
  modal.querySelector('[data-close]').onclick = () => modal.close();
  modal.querySelector('[data-confirm]').onclick = e => save(e.currentTarget,...args);
}

function preview(form){
  const {title,text,label,role,email,date} = Object.fromEntries(new FormData(form));
  const when = date ? Date.parse(date+':00+03:00') : 0;
  if (date && (!Number.isFinite(when)||when<=Date.now())) {
    form.elements.date.setCustomValidity('İleri bir tarih seç veya hemen yayımlamak için alanı boş bırak.');
    form.reportValidity();
    return;
  }
  const data = {title:title.trim(),text:text.trim(),label,role,publish_at:when,email:!!email};
  confirmAction('Duyuru ön izlemesi',`
    <div class="row"><span class="badge gold">${esc(audiences[role])}</span><span class="muted fine">${esc(label)} · ${when?time(when):'Hemen'}</span></div>
    <h3>${esc(data.title)}</h3><p class="news-copy">${esc(data.text)}</p>
    <p class="muted fine">${email?'Uygulama içi bildirim ve e-posta kuyruğu':'Yalnızca uygulama içi bildirim'} · Yayımlanan duyuru geri alınamaz.</p>`,
    when?'Yayını planla':'Yayımla','/news',data,when?'Yayın planlandı.':'Duyuru yayımlandı.',()=>{
      form.reset();
      keepView({postPane:'history',newsPage:1});
    });
}

function editTemplate(item){
  const modal = dialog(item.label,`<form class="stack news-confirm">
    <label class="field">Konu<input name="subject" required minlength="3" maxlength="200" value="${esc(item.subject)}"></label>
    <label class="field">E-posta metni<textarea name="body" required minlength="5" maxlength="4000" rows="8">${esc(item.body)}</textarea></label>
    <p class="muted fine">Yalnızca e-posta metninde, bir kez <b>{{mesaj}}</b> kullan. Alıcının adı için {{ad}}, etkinlik adı için {{etkinlik}}, konu için {{konu}} ekleyebilirsin.</p>
    ${item.category==='invitation'?'<p class="fine muted">İlk kabul e-postasına tek kullanımlık katılım bağlantısı otomatik eklenir.</p>':''}
    <p role="alert"></p><div><button class="btn">Şablonu kaydet</button></div>
  </form>`);
  const form = modal.querySelector('form');
  form.elements.body.oninput = () => form.elements.body.setCustomValidity('');
  form.elements.subject.oninput = () => form.elements.subject.setCustomValidity('');
  form.onsubmit = e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (data.subject.includes('{{mesaj}}')) {
      form.elements.subject.setCustomValidity('Konudan {{mesaj}} alanını kaldır.');
      form.reportValidity();
      return;
    }
    if (data.body.split('{{mesaj}}').length !== 2) {
      form.elements.body.setCustomValidity('Metinde bir kez {{mesaj}} kullan.');
      form.reportValidity();
      return;
    }
    save(form.querySelector('button'),'/alerts/templates',{...data,category:item.category},'Şablon güncellendi.');
  };
}

function updateList(changes){
  keepView(changes);
  refresh();
}

let draft;
function managePost(root){
  const tabs = root.querySelectorAll('[data-pane]');
  tabs.forEach(button=>button.onclick=()=>{
    const key = button.dataset.pane;
    keepView({postPane:key});
    tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab===button)));
    root.querySelectorAll('[data-post]').forEach(pane=>pane.hidden=pane.dataset.post!==key);
  });
  root.querySelectorAll('[data-status]').forEach(button=>button.onclick=()=>
    updateList({mailStatus:button.dataset.status,mailPage:1}));
  const form = root.querySelector('[data-compose]');
  // Keep the unfinished announcement in memory when the user pages through the outbox.
  const key = context()+'/'+history.state?.adaEntry;
  if (draft?.key===key) {
    for (const [name,value] of draft.fields) {
      if (name==='email') form.elements.email.checked=true;
      else form.elements[name].value=value;
    }
  }
  draft = null;
  form.elements.date.oninput = () => form.elements.date.setCustomValidity('');
  form.onsubmit = e => { e.preventDefault(); preview(form) };
  root.querySelector('[data-reload]').onclick = refresh;
  root.querySelectorAll('[data-edit]').forEach(button=>button.onclick = () => {
    editTemplate(workspace.templates.find(t=>t.category===button.dataset.edit));
  });
  root.querySelectorAll('[data-retry]').forEach(button=>button.onclick = () => {
    const item = workspace.mail.find(m=>m.id===Number(button.dataset.retry));
    confirmAction('Yeniden gönderilsin mi?',`<p>“${esc(item.subject)}” konulu ileti ${esc(item.recipient)} için yeniden sıraya alınacak.</p>`,
      'Yeniden dene','/alerts/retry',{id:item.id},'E-posta yeniden sıraya alındı.');
  });
  root.querySelectorAll('[data-cancel]').forEach(button=>button.onclick = () => {
    const item = workspace.news.find(n=>n.id===button.dataset.cancel);
    if (item.publish_at<=Date.now()) {
      toast('Duyuru yayımlandı. Artık iptal edilemez.');
      refresh();
      return;
    }
    confirmAction('Yayın iptal edilsin mi?',`<p>“${esc(item.title)}” duyurusu ve bildirimleri yayın takviminden kaldırılacak.</p>`,
      'Yayını iptal et','/news/cancel',{id:item.id},'Planlanan yayın iptal edildi.');
  });
  return () => {
    if (key===context()+'/'+history.state?.adaEntry && (form.elements.title.value || form.elements.text.value)) {
      draft = {key,fields:new FormData(form)};
    }
  };
}

export function mount(root,route){
  root.querySelectorAll('[data-pager]').forEach(button=>button.onclick=()=>{
    root.querySelector('[data-post]:not([hidden]),.news-page')?.scrollIntoView({block:'start'});
    updateList({[button.dataset.pager]:Number(button.value)});
  });
  if (route === 'organizasyon') return managePost(root);
  const notices = route === 'bildirimler';
  const mark = root.querySelector('[data-mark]');
  if (mark) mark.onclick = () => save(mark,notices?'/alerts/read':'/news/read',{},'Tümü okundu olarak işaretlendi.');
  root.querySelectorAll('[data-read]').forEach(button=>button.onclick=()=>{
    save(button,'/alerts/read',{id:Number(button.dataset.read)},'Bildirim okundu olarak işaretlendi.');
  });
  root.querySelectorAll('[data-news]').forEach(button=>button.onclick=()=>
    updateList({news:button.dataset.news,page:1}));
}
