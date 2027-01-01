import { api, session } from '../client.js';
import { banner, dialog, esc, icon, keepView, refresh, toast, viewState } from '../core.js';

const format = options => new Intl.DateTimeFormat('tr-TR', { timeZone:'UTC', ...options });
const weekday = format({weekday:'long'});
const abbreviated = format({weekday:'short'});
const calendarDate = format({month:'long',day:'numeric'});
const fullDate = format({year:'numeric', month:'long',day:'numeric'});
const dateValue = day => new Date(day+'T00:00:00Z');
const artwork = ['kare-1','kiyi','iskele','kare-2','kare-5','kare-3','kare-6'];
const staffLabel = role => role==='egitmen'?'Eğitmen':'Yardımcı eğitmen';

export function programDays(){
  const {start,end} = session.event;
  const days = [];
  const cursor = dateValue(start), last = dateValue(end);
  while (cursor <= last) {
    days.push({
      day:cursor.toISOString().slice(0,10), number:cursor.getUTCDate(),
      name:weekday.format(cursor), short:abbreviated.format(cursor)
    });
    cursor.setUTCDate(cursor.getUTCDate()+1);
  }
  return days;
}

function agenda(data){
  return [
    ...data.lessons.map(lesson=>({...lesson,lesson})),
    ...data.activities
  ].sort((a,b)=>a.day.localeCompare(b.day)||a.time.localeCompare(b.time));
}

export function dayEvents(index,data){
  const day = programDays()[index]?.day;
  return agenda(data).filter(item=>item.day===day).map(item=>({
    time:item.time.replace(':','.'), name:item.title, location:item.room, lesson:item.lesson, jam:item.id===null
  }));
}

function dayStrip(days,index) {
  const offset = Math.floor(index/7)*7;
  return `<div class="lr-days sc-days" role="group" aria-label="Kamp günleri">
    ${days.slice(offset,offset+7).map(({day,name,number,short},i)=>`
      <button type="button" data-day="${i+offset}" aria-label="${fullDate.format(dateValue(day))} ${name}" aria-pressed="${index===i+offset}">
        <span class="lr-dayname"><span>${name}</span><span class="lr-short">${short}</span><b>${number}</b></span>
      </button>`).join('')}
  </div>`;
}

function timeline(item){
  const {time,name,location,lesson} = item;
  const lead = lesson?.staff.find(person=>person.role==='egitmen');
  return `<div class="lr-stop">
    <time datetime="${esc(time.replace('.',':'))}">${esc(time)}</time>
    <div class="lr-dot${lesson?' highlight':''}"></div>
    <div class="lr-stop__body">
      <h3>${esc(name)}</h3>
      <div class="lr-meta">${icon('map-pin',15)} ${esc(location)}${lesson?' · '+esc(lesson.minutes)+' dk':''}</div>
      ${lesson?`<div class="row lr-teacher">
        ${lead?`${lead.avatar?`<img class="lr-photo" src="assets/avatar-${Number(lead.avatar)}.webp" alt="">`:icon('presentation',18)}<span>${esc(lead.name)}</span>`:''}
        <a href="#/program/${Number(lesson.id)}" class="arrow" aria-label="${esc(name)} atölyesinin ayrıntıları">Atölye ayrıntıları ${icon('arrow-up-right',16)}</a>
      </div>`:item.jam?`<a href="#/jam" class="arrow">Game Jam’i incele ${icon('arrow-right',17)}</a>`:''}
    </div>
  </div>`;
}

function dayPlan(days,index,data) {
  const day = days[index];
  const items = dayEvents(index,data);
  const featured = items.find(item=>item.lesson)?.lesson;
  const minutes = items.reduce((sum,item)=>sum+(item.lesson?.minutes||0),0);
  const dayTitle = calendarDate.format(dateValue(day.day));
  const later = agenda(data).find(item=>item.day>day.day);
  return `${dayStrip(days,index)}
    <div class="lr-program-body">
      <div>
        <div class="lr-dayhead">
          <div aria-live="polite">
            <small class="eyebrow">${index+1}. gün${minutes?' · '+minutes+' dk eğitim':''}</small>
            <h2>${dayTitle} <em>${day.name}</em></h2>
          </div>
          <div class="lr-directions">
            <button type="button" data-delta="-1" aria-label="Önceki gün" ${index===0?'disabled':''}>${icon('arrow-left',19)}</button>
            <button type="button" data-delta="1" aria-label="Sonraki gün" ${index===days.length-1?'disabled':''}>${icon('arrow-right',19)}</button>
          </div>
        </div>
        <div class="lr-timeplan">${items.map(timeline).join('') || `
          <div class="sc-empty"><p>Bugün için programda bir kayıt yok.</p>
          ${later?`<a class="arrow" href="#/program/${esc(later.day)}">${calendarDate.format(dateValue(later.day))} programı ${icon('arrow-right',17)}</a>`:''}</div>`}
        </div>
      </div>
      <aside class="lr-postcard">
        <div class="lr-frame"><img src="assets/${artwork[index%artwork.length]}.webp" alt=""></div>
        ${featured ? `<div class="lr-caption">
          <span class="eyebrow">Günün atölyesi</span>
          <h3>${esc(featured.title)}</h3>
          <p>${esc(featured.description)}</p>
          <a class="btn small" href="#/program/${Number(featured.id)}">Atölyeyi incele ${icon('arrow-right',17)}</a>
        </div>` : `<div class="lr-caption"><span class="eyebrow">${esc(session.event.name)}</span>
          <h3>${esc(session.event.place)}</h3>
          <a class="arrow" href="#/jam">Game Jam’i incele ${icon('arrow-right',17)}</a>
        </div>`}
      </aside>
    </div>`;
}

function selectedDay(days,slug){
  const today = new Date(Date.now()+3*3600000).toISOString().slice(0,10);
  return Math.max(0,days.findIndex(d=>d.day===(slug||today)));
}

function calendar(parts,data){
  const days = programDays();
  const index = selectedDay(days,parts[1]);
  const {start,end,place} = session.event;
  const range = fullDate.formatRange(dateValue(start),dateValue(end));
  return `<div class="lr sc-program">
    ${banner({title:'Kamp programı',eyebrow:esc(range+' · '+place),
      description:'Gün seçerek atölyeleri, eğitmenleri ve buluşma yerlerini incele. Tüm saatler Türkiye saatidir.',
      actions:days.length>7?`<label class="field">Tarihe git<input type="date" data-jump min="${esc(start)}" max="${esc(end)}" value="${days[index].day}"></label>`:''})}
    <div class="wrap section lr-body" data-plan>${dayPlan(days,index,data)}</div>
  </div>`;
}

function mountCalendar(root,parts,data){
  const days = programDays();
  let current = selectedDay(days,parts[1]);
  const plan = root.querySelector('[data-plan]');
  const jump = root.querySelector('[data-jump]');
  function select(index,delta){
    if (!days[index]) return;
    current = index;
    history.replaceState(history.state,'','#/program/'+days[index].day);
    if(jump) jump.value = days[index].day;
    plan.innerHTML = dayPlan(days,index,data);
    const arrow = delta && plan.querySelector(`[data-delta="${delta}"]:enabled`);
    (arrow||plan.querySelector('[data-day][aria-pressed=true]')).focus({preventScroll:true});
  }
  jump?.addEventListener('change',()=>select(days.findIndex(d=>d.day===jump.value)));
  plan.addEventListener('click',event=>{
    const button = event.target.closest('button');
    if (!button) return;
    if(button.hasAttribute('data-day')) select(Number(button.dataset.day));
    if(button.hasAttribute('data-delta')) select(current+Number(button.dataset.delta),Number(button.dataset.delta));
  });
  plan.addEventListener('keydown',event=>{
    if(!event.target.matches('[data-day]'))return;
    const target = {ArrowLeft:current-1,ArrowRight:current+1,Home:0,End:days.length-1}[event.key];
    if(target==null)return;
    event.preventDefault();
    select((target+days.length)%days.length);
  });
}

function plannerRows(data,date) {
  const archived = session.event.state==='archived';
  let previous;
  return agenda(data).filter(item=>!date||item.day===date).map(item=>{
    const header = item.day!==previous;
    previous = item.day;
    const type = item.lesson?'lesson':'activity';
    const day = dateValue(item.day);
    const locked = item.id===null ? 'Yarışma takvimine bağlı' : item.finalized ? 'Yoklama tamamlandı' : item.open ? 'Yoklama açık' :
      item.editLock==='attendance' ? 'Yoklama kaydı var' : item.editLock==='pay' ? 'Hakediş kaydı var' : '';
    return `${header?`<h3 class="sc-daylabel">${calendarDate.format(day)} · ${weekday.format(day)}</h3>`:''}
      <article class="sc-entry">
        <time>${esc(item.time.replace(':','.'))}</time>
        <div class="stack">
          <strong>${esc(item.title)}</strong>
          <span class="muted fine">${esc(item.room)} · ${item.lesson?`${esc(item.minutes)} dk`:item.id===null?'Game Jam':'Buluşma'}</span>
          ${item.lesson?`<span class="fine">${item.staff.map(member=>esc(member.name)).join(' · ')}</span>`:''}
          <div class="row">
            ${item.lesson?`<a class="arrow" href="#/yonetim/egitimler/${Number(item.id)}">Yoklama ve içerik ${icon('arrow-up-right',16)}</a>`:''}
            ${locked?`<span class="badge">${icon('lock',14)} ${locked}</span>`:archived?'':`<span class="sc-actions">
              <button class="btn small line" data-edit="${type}" data-id="${Number(item.id)}" aria-label="${esc(item.title)} kaydını düzenle">Düzenle</button>
              <button class="mini-btn" data-delete="${type}" data-id="${Number(item.id)}" aria-label="${esc(item.title)} kaydını sil">${icon('trash-2',17)}</button>
            </span>`}
          </div>
        </div>
      </article>`;
  }).join('')||'<p class="sc-empty muted">Bu tarihlerde henüz bir oturum yok.</p>';
}

function rosterRows(roster,atRiskOnly=false){
  return roster.filter(p=>!atRiskOnly||p.summary.atRisk).map(({name,summary})=>{
    const state = summary.atRisk?'Eşiğin altında':summary.eligible?'Koşulu sağladı':'Beklemede';
    return `<li class="sc-person">
      <div><strong>${esc(name)}</strong><p class="fine muted">${summary.completed} / ${summary.total} oturum tamamlandı</p></div>
      <meter min="0" max="100" value="${summary.rate}" aria-label="${esc(name)} devam oranı"></meter>
      <b>${summary.completed>(summary.excused||0)?'%'+summary.rate:'—'}</b>
      <span class="badge ${summary.atRisk?'gold':''}">${state}</span>
    </li>`;
  }).join('')||`<li class="sc-empty muted">${atRiskOnly?'Devam eşiğinin altında katılımcı yok.':'Etkinliğe henüz katılımcı atanmadı.'}</li>`;
}

function field(title,key,value,attributes=''){
  return `<label class="field">${title}<input name="${key}" required value="${esc(value)}" ${attributes}></label>`;
}

function rulesForm(settings,archived){
  const {threshold,lateCredit,qrSeconds} = settings;
  return `<form class="paper stack" data-rules>
    <h3>Devam koşulları</h3>
    <p class="fine muted">Mazeretli oturumlar hesap dışında kalır. Mazeretsiz devamsızlık sıfır puan sayılır.</p>
    <fieldset class="stack" ${archived?'disabled':''}>
      ${field('En düşük devam oranı (%)','threshold',threshold,'type="number" min="0" max="100"')}
      ${field('Geç katılımın karşılığı (%)','lateCredit',lateCredit,'type="number" min="0" max="100"')}
      ${field('QR geçerlilik süresi (saniye)','qrSeconds',qrSeconds,'type="number" min="15" max="900"')}
      ${archived?'':'<button class="btn" type="submit">Ayarları kaydet</button>'}
    </fieldset>
  </form>`;
}

function selectedFilter(){
  const {scheduleDate,scheduleEvent} = viewState();
  return scheduleEvent===session.event.id ? scheduleDate||'' : '';
}

function planner(data){
  const {state,name} = session.event;
  const archived = state==='archived';
  const date = selectedFilter();
  const risk = data.roster.filter(person=>person.summary.atRisk).length;
  return `<div class="lr sc-manager">
    ${banner({title:'Eğitim planı',eyebrow:esc(name),description:archived?'Arşivdeki programı ve devam durumlarını incele.':'Atölyelere eğitmen ata, programı güncelle ve devam durumlarını izle.',
      actions:archived?'':`<button class="btn" data-new="lesson">${icon('plus',17)} Atölye ekle</button>
        <button class="btn line" data-new="activity">Buluşma ekle</button>`})}
    <div class="wrap section lr-body">
      <div class="lr-layout">
        <section>
          <div class="between lr-sectionhead"><h2>Program</h2>
            <a class="arrow" href="#/program">Takvimi aç ${icon('calendar-days',17)}</a></div>
          <select aria-label="Güne göre filtrele" data-filter>
            <option value="">Tüm günler</option>
            ${programDays().map(d=>`<option value="${d.day}" ${date===d.day?'selected':''}>${calendarDate.format(dateValue(d.day))} ${d.name}</option>`).join('')}
          </select>
          <div data-rows>${plannerRows(data,date)}</div>
        </section>
        <aside>${rulesForm(data.settings,archived)}</aside>
      </div>
      <section class="sc-roster">
        <div class="between">
          <h2>Devam durumu</h2>
          <label class="row"><input type="checkbox" data-risk> Yalnızca %${data.settings.threshold} altında kalanlar (${risk})</label>
        </div>
        <ul data-roster aria-live="polite">${rosterRows(data.roster)}</ul>
      </section>
    </div>
  </div>`;
}

function staffChoices(staff,selected){
  const people = new Map();
  for (const {id,name,role} of staff){
    if(!people.has(id)) people.set(id,{name,roles:[]});
    people.get(id).roles.push(role);
  }
  return `<fieldset class="stack">
    <legend>Eğitim ekibi</legend>
    <span class="muted fine">En az bir eğitmen seç. Birden fazla eğitmen ve yardımcı atayabilirsin.</span>
    ${Array.from(people,([id,person])=>`
      <label class="field">${esc(person.name)}
        <select name="staff-${Number(id)}">
          <option value="">Atanmadı</option>
          ${person.roles.map(role=>`<option value="${esc(role)}" ${selected.some(p=>p.id===id&&p.role===role)?'selected':''}>${staffLabel(role)}</option>`).join('')}
        </select>
      </label>`).join('')}
    ${staff.some(person=>person.role==='egitmen')?'':'<p class="sc-error">Önce sistem yöneticisinin bu etkinliğe bir eğitmen ataması gerekiyor.</p>'}
  </fieldset>`;
}

function editFields(type,item,staff){
  const {start,end} = session.event;
  const lesson = type==='lesson';
  return `${field('Başlık','title',item.title||'','minlength="2" maxlength="120"')}
    ${lesson?`<label class="field">Açıklama<textarea name="description" minlength="2" maxlength="2000" required>${esc(item.description)}</textarea></label>`:''}
    ${field('Konum','room',item.room||'','minlength="2" maxlength="120"')}
    <div class="grid2">
      ${field('Tarih','day',item.day||selectedFilter()||start,`type="date" min="${esc(start)}" max="${esc(end)}"`)}
      ${field('Başlangıç saati','time',item.time||'10:00','type="time"')}
    </div>
    ${lesson?field('Süre (dakika)','minutes',item.minutes??60,'type="number" min="1" max="720"')+staffChoices(staff,item.staff||[]):''}
    ${session.event.state==='published'?'<p class="muted fine">Kaydettiğinde program güncellenir ve değişiklik katılımcılara bildirilir.</p>':''}`;
}

function readFields(type,id,form){
  const fields = new FormData(form);
  const values = {id,title:fields.get('title').trim(),room:fields.get('room').trim(),
    day:fields.get('day'),time:fields.get('time')};
  if(type==='lesson'){
    values.description = fields.get('description').trim();
    values.minutes = Number(fields.get('minutes'));
    values.staff = Array.from(fields).filter(([key,role])=>key.startsWith('staff-')&&role)
      .map(([key,role])=>({id:Number(key.slice(6)),role}));
    if(!values.staff.some(p=>p.role==='egitmen'))throw new Error('En az bir eğitmen seç.');
  }
  return values;
}

function changeDialog(title,content,submit,save){
  const popup = dialog(title,`<form class="stack sc-dialog">${content}
    <p class="sc-error" role="alert" hidden></p>
    <div class="row"><button class="btn" type="submit">${submit}</button>
      <button class="btn line" type="button" data-cancel>Vazgeç</button></div>
  </form>`);
  const form = popup.querySelector('form');
  const error = form.querySelector('[role=alert]');
  form.querySelector('[data-cancel]').onclick = ()=>popup.close();
  form.onsubmit = async event=>{
    event.preventDefault();
    const button = form.querySelector('[type=submit]');
    if(button.disabled)return;
    button.disabled = true;
    button.textContent = 'Kaydediliyor…';
    error.hidden = true;
    try {
      await save(form);
      popup.close();
      toast('Değişiklik kaydedildi.');
      refresh();
    } catch (reason) {
      error.textContent = reason.message;
      error.hidden = false;
      button.disabled = false;
      button.textContent = submit;
    }
  };
}

function mountPlanner(root,data) {
  root.querySelector('[data-filter]').onchange = event=>{
    const date = event.target.value;
    keepView({scheduleDate:date,scheduleEvent:session.event.id});
    root.querySelector('[data-rows]').innerHTML = plannerRows(data,date);
  };
  root.querySelector('[data-risk]').onchange = event=>{
    root.querySelector('[data-roster]').innerHTML = rosterRows(data.roster,event.target.checked);
  };
  if(session.event.state==='archived')return;
  root.querySelector('[data-rules]').onsubmit = event=>{
    event.preventDefault();
    const values = Object.fromEntries(Array.from(new FormData(event.target),([key,value])=>[key,Number(value)]));
    changeDialog('Devam koşullarını güncelle',
      `<p>Devam oranları %${values.threshold} eşiğine ve geç katılım için %${values.lateCredit} karşılığa göre yeniden hesaplanacak. Yeni QR kodları ${values.qrSeconds} saniye geçerli olacak.</p>`,
      'Koşulları güncelle',()=>api('/learn/settings',values));
  };
  root.addEventListener('click',event=>{
    const button = event.target.closest('[data-new],[data-edit],[data-delete]');
    if(!button)return;
    const action = button.dataset;
    const type = action.edit||action.new||action.delete;
    const list = type==='lesson'?data.lessons:data.activities;
    const item = list.find(entry=>entry.id===Number(action.id))||{};
    const label = type==='lesson'?'Atölye':'Buluşma';
    if(action.delete){
      changeDialog(label+' kaydını sil',
        `<p>“${esc(item.title)}” programdan kaldırılacak. Bu işlemi geri alamazsın.</p>`,
        'Sil',()=>api('/learn/'+type+'/'+item.id+'/delete',{}));
    } else {
      changeDialog(label+(action.new?' ekle':' düzenle'),editFields(type,item,data.staff),'Kaydet',async form=>{
        const values = readFields(type,item.id,form);
        await api('/learn/'+type,values);
        if(selectedFilter())keepView({scheduleDate:values.day,scheduleEvent:session.event.id});
      });
    }
  });
}

export function schedule(route,parts,data){
  return route==='program'?calendar(parts,data):planner(data);
}

export function mountSchedule(root,route,parts,data){
  return route==='program'?mountCalendar(root,parts,data):mountPlanner(root,data);
}
