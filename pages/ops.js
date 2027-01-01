import {banner,icon,stamp,esc,refresh,dialog,toast} from '../core.js'
import {api,session,upload,download} from '../client.js'
import {asCsv,asWorkbook} from './admin-export.js'

let data
export async function load(){
  data = await api('/ops')
}

const routes = {
  ayarlar: ['Etkinlik ayarları','degirmen','Tarihler, kontenjan ve görsel kimlik'],
  gorevler: ['Görev dağılımı','kare-2','Hazırlıkları organizatörler arasında paylaştır ve tamamlanan işleri işaretle.'],
  butce: ['Bütçe','liman','Gelirlerden harcamaları ve onaylı eğitmen hakedişlerini düşerek kalan bütçeyi izle.'],
  sponsorlar: ['Sponsorlar','yelken','Kampın destekçilerini tanıt, nakdi ve ayni katkıları kaydet.'],
  kaynaklar: ['Kaynaklar ve ikram','kare-4','Takımlara ekipman ve çalışma alanı ayır, günün menülerini planla.'],
  duyurular: ['Duyurular','iskele','Duyuru ve hatırlatma planı'],
  belgeler: ['Belge yönetimi','kutuphane','Belge şablonları ve doğrulama']
}
const archived = () => session.event.state==='archived'
const money = n => (n/100).toLocaleString('tr-TR',{minimumFractionDigits:n%100?2:0})+' ₺'
const day = value => new Date(value+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric', month:'long',year:'numeric'})
const field = (name,label,value='',type='text',attrs='maxlength="90"',required=true) => `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs} ${required?'required':''}></label>`
const pick = (name,label,values,value,required=true) => `<label class="field">${label}<select name="${name}" ${required?'required':''}>${values.map(([k,v])=>`<option value="${esc(k)}" ${k===value?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`
const area = (name,label,value='',required=true)=>`<label class="field">${label}<textarea name="${name}" rows="3" maxlength="350" ${required?'required':''}>${esc(value)}</textarea></label>`
const button = (cmd,label,glyph,attrs='',style='btn')=>`<button type="button" class="${style}" data-op="${cmd}" ${attrs}>${icon(glyph,17)}${label}</button>`
const add = (key,title)=> archived()?'':button('edit',title,'plus',`data-collection="${key}"`,'btn small')
const empty = label => `<div class="op-blank">${icon('waves',31)}<p>${label}</p></div>`
const link = (name,label=routes[name][0])=>`<a class="arrow" href="#/organizasyon/${name}">${label} ${icon('arrow-right',17)}</a>`
const head = (name,action='')=>`<div class="between op-head"><h2>${name}</h2>${action}</div>`
const illustration = art => `<div class="op-art" aria-hidden="true"><img src="assets/${art}.webp" alt=""></div>`
const line = (name,value)=>`<div class="op-pairline"><span>${esc(name)}</span><b>${esc(value)}</b></div>`
const edition = (key,item) => {
  if (archived()) return ''
  const attrs=`data-collection="${key}" data-id="${item.id}"`
  return `<div class="op-edit">
    ${button('edit','','pencil',`${attrs} aria-label="${esc(item.name)} kaydını düzenle"`,'op-round')}
    ${button('remove','','trash-2',`${attrs} aria-label="${esc(item.name)} kaydını sil"`,'op-round')}
  </div>`
}

function taskLine(task,compact=false){
  return `<div class="op-entry ${task.done?'is-done':''}">
    <label class="op-tick"><input type="checkbox" aria-label="${esc(task.name)} tamamlandı" data-done="${task.id}" ${task.done?'checked':''} ${archived()?'disabled':''}></label>
    <div class="op-main"><strong>${esc(task.name)}</strong><small>${esc(task.assignee)} · ${day(task.date)}</small></div>
    ${task.avatar?`<img class="op-avatar" alt="" src="assets/avatar-${task.avatar}.webp">`:''}
    ${compact?'':edition('tasks',task)}
  </div>`
}

function home(){
  const todo=data.tasks.filter(t=>!t.done)
  const notes={
    butce:`${money(data.totals.expense)} toplam gider`,
    kaynaklar:`${data.inventory.length} kaynak · ${data.meals.length} öğün`,
    sponsorlar:`${data.sponsors.length} destekçi · ${money(data.totals.sponsorship)} nakdi katkı`,
    gorevler:`${todo.length} açık görev`
  }
  return `<div class="op-columns">
    <section class="op-index">
      <p class="eyebrow">Kamp defteri</p>
      <h2>Organizasyon işleri</h2>
      ${Object.entries(routes).map(([key,[title,art,desc]])=>`<a href="#/organizasyon/${key}">
        <span class="op-stamp" aria-hidden="true"><img alt="" src="assets/${art}.webp"></span>
        <span class="op-topic"><b>${title}</b><small>${notes[key]||desc}</small></span>${icon('arrow-up-right',19)}
      </a>`).join('')}
    </section>
    <aside class="paper op-agenda">
      <div class="op-imprint" aria-hidden="true">${stamp('JAM ADASI','anchor')}</div>
      <p class="eyebrow">Ekip notları</p>
      <h2>Sıradaki işler</h2>
      <p class="muted">${todo.length? `${data.tasks.length} görevden ${todo.length} tanesi açık.` : 'Bekleyen görev yok.'}</p>
      <div class="op-lines">${todo.slice(0,3).map(t=>taskLine(t,true)).join('')}</div>
      ${link('gorevler','Tüm görevler')}
      ${illustration('atolye')}
    </aside>
  </div>`
}

function expenseCategories(){
  const costs = new Map()
  for (const t of data.budget) if (t.kind==='Gider') costs.set(t.category,(costs.get(t.category)||0)+t.amount)
  if (data.totals.fees) costs.set('Eğitim',(costs.get('Eğitim')||0)+data.totals.fees)
  return [...costs].sort((a,b)=>b[1]-a[1])
}

function budget(){
  const {income,expense,fees,sponsorship,balance}=data.totals
  const costs=expenseCategories()
  return `<div class="op-columns op-ledger">
    <section>${head('Gelir ve giderler',add('budget','Kalem ekle'))}
      <div class="op-lines">${data.budget.map(t=>`<div class="op-entry">
        <div class="op-main"><strong>${esc(t.name)}</strong><small>${esc(t.category)} · ${t.kind}</small></div>
        <b class="op-amount ${t.kind==='Gelir'?'op-positive':''}">${t.kind==='Gelir'?'+':'−'}${money(t.amount)}</b>
        ${edition('budget',t)}</div>`).join('')}
        <a class="op-entry" href="#/organizasyon/sponsorlar"><div class="op-main"><strong>Nakdi destekler</strong><small>Sponsorlar · Gelir</small></div><b class="op-amount op-positive">${sponsorship?"+":""}${money(sponsorship)}</b>${icon('arrow-up-right',19)}</a>
        <a class="op-entry" href="#/hakedis"><div class="op-main"><strong>Eğitmen hakedişleri</strong><small>Onaylanan ve ödenen tutarlar · Gider</small></div><b class="op-amount">${fees?"−":""}${money(fees)}</b>${icon('arrow-up-right',19)}</a>
      </div>
      <p class="muted fine">Sponsorların nakdi desteği ve onaylı hakedişler otomatik eklenir. Bu tutarları tekrar girme.</p>
    </section>
    <aside class="paper op-note">${illustration('iskele')}<p class="eyebrow">Hesap özeti</p><h2>${balance<0?'Bütçe açığı':'Kalan bütçe'}</h2>
      <p class="op-total">${money(Math.abs(balance))}</p>
      <div class="op-stripe"><i style="width:${income?Math.min(100,expense/income*100):expense?100:0}%"></i></div>
      ${line('Toplam gelir',money(income))}${line('Toplam gider',money(expense))}
      ${costs.length?`<h3>Gider dağılımı</h3>${costs.map(([category,amount])=>line(category,money(amount))).join('')}`:''}
      <h3>Maliyet raporu</h3>
      <div class="op-exports">
        ${button('report','CSV','download','title="CSV indir"','btn line small')}
        ${button('workbook','Excel','sheet','title="Excel XML çalışma kitabı indir"','btn line small')}
        ${button('print','Yazdır / PDF','printer','','btn small')}
      </div>
    </aside>
  </div>${printableReport()}`
}

function sponsors(){
  return `<div class="op-columns">
    <section>${head('Destekçiler',add('sponsors','Sponsor ekle'))}
      <div class="op-lines">${data.sponsors.map(s=>`<div class="op-entry">
        <div class="op-logo">${s.logo?`<img src="${esc(download(s.logo))}" alt="">`:icon('handshake',26)}</div>
        <div class="op-main"><small>${esc(s.category)}</small>
        <strong>${s.url?`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)} ${icon('arrow-up-right',16)}</a>`:esc(s.name)}</strong>
        ${s.cash?`<b class="op-positive">${money(s.cash)}</b>`:''}
        ${s.in_kind?`<p>${esc(s.in_kind)}</p>`:''}</div>${edition('sponsors',s)}
      </div>`).join('')||empty('Henüz sponsor eklenmedi.')}</div>
    </section>
    <aside class="paper op-note">${illustration('liman')}<p class="eyebrow">Destek özeti</p><h2>Nakdi katkı</h2>
      <p class="op-total">${money(data.totals.sponsorship)}</p>
      ${line('Nakdi destek veren',data.sponsors.filter(s=>s.cash).length)}
      ${line('Ayni destek veren',data.sponsors.filter(s=>s.in_kind).length)}
      <p class="fine muted">Sponsor adı, logo, kategori ve bağlantı etkinlik sayfasında görünür. Destek ayrıntılarını yalnızca yönetim ekibi görür.</p>
      ${link('butce','Bütçeyi incele')}
    </aside>
  </div>`
}

const assignedTeam=item=>data.teams.find(t=>t.id===item.team_id)
const holder=item=>item.team_id?assignedTeam(item)?.name||'Takım değişti, yeniden ata':'Atanmadı'
function supplies(){
  return `<div class="grid2 op-stock">
    <section>${head('Ekipman ve alanlar',add('inventory','Kaynak ekle'))}
      <div class="op-lines">${data.inventory.map(t=>`<div class="op-entry">
        <span class="op-qty">${icon(t.kind==='workspace'?'armchair':'package',22)}</span><div class="op-main">
        <small>${t.kind==='workspace'?t.qty+' kişilik çalışma alanı':t.qty+' adet ekipman'}</small><strong>${esc(t.name)}</strong>
        <small>${esc(t.location)} · ${esc(holder(t))}</small>
        ${t.kind==='workspace'&&assignedTeam(t)?.size>t.qty?`<small class="op-warning">${assignedTeam(t).size} kişilik takım için ek yer gerekiyor.</small>`:''}
        ${t.kind==='equipment'&&!archived()&&(data.teams.length||t.team_id)?button('assign','Tahsis et','arrow-right',
          `data-collection="inventory" data-id="${t.id}" aria-label="Tahsis et · ${esc(t.name)} · ${esc(t.location)} · ${esc(holder(t))}"`,'arrow'):''}
        </div>${edition('inventory',t)}
      </div>`).join('')||empty('Henüz ekipman veya alan eklenmedi.')}</div>
    </section>
    <section class="paper op-cafe">${illustration('kare-4')}${head('Öğünler',add('meals','Öğün ekle'))}
      <div class="op-lines">${data.meals.map(m=>`<div class="op-entry">
        <div class="op-main"><small>${day(m.date)} · ${esc(m.time)}</small><strong>${esc(m.name)}</strong>
        <p>${esc(m.menu)}</p><small>${m.qty} kişilik</small></div>${edition('meals',m)}
      </div>`).join('')||empty('Henüz öğün planlanmadı.')}</div>
    </section>
  </div>`
}

function tasks(){
  const items=data.tasks, done=items.filter(t=>t.done).length
  return `<div class="op-columns">
    <section>${head('Ekip görevleri',data.organizers.length?add('tasks','Görev ekle'):'')}
      ${!data.organizers.length?'<p class="muted">Görev atamak için sistem yöneticisinin bu etkinliğe organizatör eklemesi gerekiyor.</p>':''}
      <div class="op-lines">${items.map(t=>taskLine(t)).join('')||empty('Henüz ekip görevi yok.')}</div>
    </section>
    <aside class="paper op-note">${illustration('kare-2')}<p class="eyebrow">İş bölümü</p>
      <h2>${done} / ${items.length} tamamlandı</h2>
      <div class="op-stripe"><i style="width:${items.length?done/items.length*100:0}%"></i></div>
      ${data.organizers.map(o=>line(o.name,items.filter(t=>!t.done&&t.person===o.id).length+' açık')).join('')}
      ${archived()?'':link('duyurular','Hatırlatma planla')}
    </aside>
  </div>`
}
const pages={butce:budget,kaynaklar:supplies,gorevler:tasks,sponsorlar:sponsors}

export function render(route,parts){
  const key=Object.hasOwn(pages,parts[1])?parts[1]:''
  const [title,,description]=routes[key]||['Organizasyon',null,'Ekip görevlerinden etkinlik bütçesine kadar kampın tüm hazırlıklarını buradan yönet.']
  return `${banner({title,description,eyebrow:esc(session.event.name)+' · Organizasyon'})}<div class="op-area wrap section">
    ${archived()?'<p class="badge op-archive">Arşiv kaydı · Yalnızca görüntüleme</p>':''}
    ${key?pages[key]():home()}</div>`
}

function modal(title,html,label,saveChanges) {
  const d=dialog(title,`<form class="stack op-form">${html}
    <p role="alert" hidden></p>
    <div class="row"><button class="btn" type="submit">${label}</button>
    <button class="arrow" type="button" data-cancel>Vazgeç</button></div>
  </form>`)
  const form=d.querySelector('form')
  const error=form.querySelector('[role=alert]')
  const submit=form.querySelector('button[type=submit]')
  d.querySelector('[data-cancel]').onclick=()=>d.close()
  form.onsubmit=async e=>{
    e.preventDefault()
    if(submit.disabled)return
    error.hidden=true
    submit.disabled=true
    submit.textContent='Kaydediliyor…'
    try {
      const fields=Object.fromEntries(new FormData(form))
      for(const key of Object.keys(fields)) if(typeof fields[key]==='string') fields[key]=fields[key].trim()
      const message=await saveChanges(fields,form)
      if(!d.isConnected)return
      d.close()
      refresh()
      toast(message)
    } catch (problem) {
      error.textContent=problem.message
      error.hidden=false
      error.scrollIntoView({block:'nearest'})
    } finally {
      submit.disabled=false
      submit.textContent=label
    }
  }
  return form
}

const versionOf = item => item.id?{id:item.id,version:item.version}:{}
const quantity = (item,label)=>field('qty',label,item.qty??1,'number','min="1" max="99999"')
const price = (key,label,cents,min)=>field(key,label,cents==null?'':(cents/100).toFixed(2),'number',`min="${min}" max="999999999.99" step="0.01"`)
const category = item => field('category','Kategori',item.category,'text','maxlength="50"')
function edit(key,item={}){
  const title={budget:'Bütçe kalemi',inventory:'Kaynak',meals:'Öğün',tasks:'Ekip görevi',sponsors:'Sponsor'}[key]
  const name=label=>field('name',label,item.name)
  const {start,end}=session.event
  const fields={
    budget:()=>name('Açıklama')+pick('kind','İşlem türü',[['Gider','Gider'],['Gelir','Gelir']],item.kind)
      +category(item)+price('amount','Tutar (₺)',item.amount,0.01),
    inventory:()=>pick('kind','Tür',[['equipment','Ekipman'],['workspace','Çalışma alanı']],item.kind)
      +name('Kaynak adı')+quantity(item,'Adet')+field('location','Konum',item.location)
      +pick('team_id','Takım',[['','Atanmadı'],...data.teams.map(t=>[t.id,t.name])],item.team_id,false),
    meals:()=>name('Öğün adı')+`<div class="op-pair">
      ${field('date','Tarih',item.date||start,'date',`min="${start}" max="${end}"`)}
      ${field('time','Saat',item.time||'12:00','time','')}</div>`+quantity(item,'Kişi sayısı')+area('menu','Menü',item.menu),
    tasks:()=>name('Görev')+pick('person','Sorumlu',data.organizers.map(o=>[o.id,o.name]),item.person)
      +field('date','Son gün',item.date||start,'date',''),
    sponsors:()=>name('Sponsor adı')+category(item)
      +field('url','İnternet sitesi (isteğe bağlı)',item.url,'url','placeholder="https://" pattern="https://.*" maxlength="500"',false)
      +`<div class="field">Logo (isteğe bağlı)
        <div class="op-upload">
          <label class="btn small line">${icon('upload',16)} Dosya seç
            <input name="file" type="file" aria-label="Dosya seç (sponsor logosu)" aria-describedby="op-formats" accept="image/jpeg,image/png,image/webp">
          </label>
          <span class="fine muted" data-filename>Dosya seçilmedi</span>
        </div>
        <small class="fine muted" id="op-formats">JPG, PNG veya WebP · En fazla 10 MB</small></div>
        <progress max="100" aria-label="Logo yükleniyor" hidden></progress>
        ${item.logo?'<label class="row"><input type="checkbox" name="clear"> Mevcut logoyu kaldır</label>':''}`
      +price('cash','Nakdi destek (₺)',item.cash??0,0)+area('in_kind','Ayni destek (varsa)',item.in_kind,false)
  }
  const form=modal(title,fields[key](),'Kaydet',async (values,form)=>{
    if(key==='sponsors'){
      const {file,clear}=values
      delete values.file
      delete values.clear
      values.cash=Math.round(Number(values.cash)*100)
      values.url=values.url||null
      if(!values.cash&&!values.in_kind)throw Error('Nakdi destek tutarı veya ayni destek açıklaması ekle.')
      values.logo=clear?null:item.logo||null
      if(file.name) {
        if(file.size>10*1024*1024)throw Error('Logo en fazla 10 MB olabilir.')
        const progress=form.querySelector('progress')
        progress.hidden=false
        try {
          values.logo=await upload(file,'sponsor',value=>{progress.value=value})
        } finally {progress.hidden=true}
        if(!form.isConnected)return
      }
    }
    if(key==='tasks'){
      values.person=Number(values.person)
      values.done=item.done||false
    }
    if(key==='inventory')values.team_id=Number(values.team_id)||null
    if(key==='inventory'||key==='meals')values.qty=Number(values.qty)
    if(key==='budget')values.amount=Math.round(Number(values.amount)*100)
    await api('/ops/'+key,{...versionOf(item),...values})
    return title+' kaydedildi.'
  })
  if(key==='sponsors'){
    const file=form.elements.file
    file.onchange=()=>{form.querySelector('[data-filename]').textContent=file.files[0]?.name||'Dosya seçilmedi'}
  }
  if(key==='inventory'){
    const kind=form.elements.kind
    const update=()=>{form.elements.qty.parentElement.firstChild.textContent=kind.value==='workspace'?'Kapasite (kişi)':'Adet'}
    kind.onchange=update
    update()
  }
}

function assign(item){
  const options=data.teams.filter(t=>item.team_id!==t.id).map(t=>[t.id,t.name])
  if(item.team_id)options.push(['stock','Ortak stoka iade'])
  const form=modal('Ekipman tahsisi',`
    <div><strong>${esc(item.name)}</strong><p class="muted fine">${esc(holder(item))} · ${esc(item.location)} · ${item.qty} adet</p></div>
    ${pick('team_id','Hedef',[['','Seç'],...options],'')}
    ${field('qty','Aktarılacak adet',1,'number',`min="1" max="${item.qty}"`)}
    ${field('location','Yeni konum',item.location)}
    <p class="fine muted" role="status"></p>`,'Aktar',async values=>{
    await api('/ops/inventory/assign',{...versionOf(item),qty:Number(values.qty),location:values.location,
      team_id:values.team_id==='stock'?null:Number(values.team_id)})
    return 'Ekipman tahsisi kaydedildi.'
  })
  const qty=form.elements.qty
  const update=()=>{
    const remaining=item.qty-qty.valueAsNumber
    form.querySelector('[role=status]').textContent=qty.validity.valid?
      remaining?`Mevcut kayıtta ${remaining} adet kalacak.`:'Bu kayıttaki ekipmanın tamamı aktarılacak.':
      `1 ile ${item.qty} arasında bir sayı gir.`
  }
  qty.oninput=update
  update()
}

function removeItem(key,item){
  modal('Kaydı sil',`<p><strong>${esc(item.name)}</strong> kaydı silinecek. Bu işlem geri alınamaz.</p>`,'Kaydı sil',async ()=>{
    await api('/ops/'+key+'/remove',versionOf(item))
    return 'Kayıt silindi.'
  })
}

function reportTables(){
  const {income,expense,fees,balance}=data.totals
  return [
    {title:'Maliyet özeti',headers:['Etkinlik','Kalem','Tutar (₺)'],rows:[
      [session.event.name,'Toplam gelir',income/100],[session.event.name,'Etkinlik maliyeti',expense/100],
      [session.event.name,'Bakiye',balance/100]
    ]},
    {title:'Gider dağılımı',headers:['Kategori','Tutar (₺)'],rows:expenseCategories().map(([name,value])=>[name,value/100])},
    {title:'İşlemler',headers:['Açıklama','İşlem','Kategori','Tutar (₺)'],rows:[
      ...data.budget.map(t=>[t.name,t.kind,t.category,t.amount/100]),
      ...data.sponsors.filter(s=>s.cash).map(s=>[s.name,'Gelir','Sponsor',s.cash/100]),
      ['Eğitmen hakedişleri','Gider','Eğitim',fees/100]
    ]},
    {title:'Ayni destekler',headers:['Sponsor','Kategori','Destek'],rows:data.sponsors.filter(s=>s.in_kind).map(s=>[s.name,s.category,s.in_kind])}
  ].filter(t=>t.rows.length)
}

function printableReport(){
  return `<article class="op-print">
    <h1>Etkinlik maliyet raporu</h1>
    <p>${esc(session.event.name)} · ${day(session.event.start)} – ${day(session.event.end)}</p>
    ${reportTables().map(({title,headers,rows})=>`<table><caption>${title}</caption>
      <thead><tr>${headers.map(label=>`<th>${label}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(values=>`<tr>${values.map(v=>typeof v==='number'?
        `<td class="op-number">${money(Math.round(v*100))}</td>`:`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('')}
  </article>`
}

function costReport(csv){
  const tables=reportTables()
  const file=new Blob([csv?asCsv(tables):asWorkbook(tables)],{
    type:csv?'text/csv;charset=utf-8':'application/vnd.ms-excel;charset=utf-8'
  })
  const a=document.createElement('a')
  a.href=URL.createObjectURL(file)
  a.download=`maliyet-${session.event.id}.${csv?'csv':'xml'}`
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

export function mount(root){
  const panel=root.querySelector('.op-area')
  panel.addEventListener('change',async ({target})=>{
    if(!target.matches('[data-done]'))return
    const {id,version,person,name,date}=data.tasks.find(t=>t.id===Number(target.dataset.done))
    target.disabled=true
    try {
      await api('/ops/tasks',{id,version,person,name,date,done:target.checked})
      if(!panel.isConnected)return
      refresh()
      toast(target.checked?'Görev tamamlandı.':'Görev yeniden açıldı.')
    } catch(error) {
      target.checked=!target.checked
      target.disabled=false
      toast(error.message)
    }
  })
  panel.addEventListener('click',e=>{
    const button=e.target.closest('[data-op]')
    if(!button)return
    const {op,collection,id}=button.dataset
    if(op==='report'||op==='workbook')return costReport(op==='report')
    if(op==='print')return window.print()
    const item=data[collection].find(t=>t.id===Number(id))
    if(op==='assign')return assign(item)
    if(op==='edit')edit(collection,item)
    if(op==='remove')removeItem(collection,item)
  })
}
