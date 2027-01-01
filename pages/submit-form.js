import {api, download, session, upload} from '../client.js'
import {dialog, esc, icon, refresh, toast} from '../core.js'

const covers = {kiyi:'Kıyı', fener:'Fener', ruzgari:'Uçurtma'}
const steps = ['Oyun', 'Görseller', 'Teslim']
const labels = {
  title:'Oyunun adı', genre:'Tür', engine:'Oyun motoru', technologies:'Teknolojiler ve araçlar',
  description:'Açıklama', controls:'Nasıl oynanır?', source:'Kaynak kod bağlantısı',
  url:'İndirme bağlantısı', video:'Tanıtım videosu bağlantısı'
}

export const isUploadedVideo = value => Boolean(value && !/^https:\/\//i.test(value))
const imageUrl = id => Object.hasOwn(covers,id) ? 'assets/'+id+'.webp' : download(id)

function filePicker(field, text) {
  const accept = field === 'file' ? '.html' : field === 'video' ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp'
  return `<label class="sf-file">
    ${icon('upload',18)} ${text}
    <input type="file" accept="${accept}" aria-label="${text}" data-upload="${field}" ${field==='screenshots'?'multiple':''}>
  </label>`
}

function gallery(state) {
  const choices = Object.entries(covers)
  if (state.customCover) choices.push([state.customCover,'Kendi kapağın'])
  return `<div class="sf-choices">${choices.map(([id,name])=>`
    <label>
      <img src="${esc(imageUrl(id))}" alt="">
      <span><input type="radio" name="cover" value="${esc(id)}" ${id===state.cover?'checked':''}>${esc(name)}</span>
    </label>`).join('')}</div>`
}

function screenshots(ids) {
  return ids.map((id,i)=>`<div>
    <img src="${esc(download(id))}" alt="Ekran görüntüsü ${i+1}">
    <button class="mini-btn" type="button" data-remove="${i}" aria-label="${i+1}. ekran görüntüsünü kaldır">${icon('x',18)}</button>
  </div>`).join('')
}

export function formHtml(data) {
  const game = data.versions[0] || {}
  const field = (key,placeholder,max=1000,rows=0) => {
    const url = ['url','video','source'].includes(key)
    const value = key==='video' && isUploadedVideo(game.video) ? '' : esc(game[key] ?? (key==='source'?data.team.repo:''))
    const attrs = `name="${key}" maxlength="${max}" placeholder="${placeholder}" ${['url','video'].includes(key)?'':'required'}`
    return `<label class="field">${labels[key]}${rows
      ? `<textarea ${attrs} rows="${rows}">${value}</textarea>`
      : `<input ${attrs} type="${url?'url':'text'}" value="${value}">`}</label>`
  }
  return `<form class="sf-form paper" novalidate>
    <div class="between"><h2>${game.version?'Yeni sürüm':'Oyun bilgileri'}</h2><span class="badge gold">Sürüm ${(game.version||0)+1}</span></div>
    <div class="sf-steps" role="group" aria-label="Teslim adımları">
      ${steps.map((name,i)=>`<button type="button" data-step="${i}" ${i===0?'aria-current="step"':''}><span>${i+1}</span>${name}</button>`).join('')}
    </div>

    <fieldset class="stack" data-panel>
      <legend>Oyun kartı</legend>
      ${field('title','Oyunun adını yaz',90)}
      <div class="grid2">${field('genre','Örn. Bulmaca',70)}${field('engine','Örn. Godot',70)}</div>
      ${field('technologies','Örn. GDScript, Aseprite',300)}
      ${field('description','Hikâyeyi ve oyuncunun hedefini anlat.',2000,4)}
      ${field('controls','Kontrolleri ve oyun kurallarını yaz.',1000,3)}
    </fieldset>

    <fieldset class="stack" data-panel hidden>
      <legend>Görseller ve video</legend>
      <div>
        <h3>Kapak görseli</h3>
        <p class="fine muted">Bir kapak seç veya kendi görselini yükle. JPG, PNG ya da WebP kullanabilirsin. Her görsel en fazla 10 MB olabilir.</p>
        <div data-covers></div>
        ${filePicker('cover','Kapak yükle')}
      </div>
      <div>
        <h3>Ekran görüntüleri <small class="muted fine" data-count></small></h3>
        <div class="sf-shots" data-shots></div>
        ${filePicker('screenshots','Ekran görüntüsü ekle')}
      </div>
      <div class="sf-trailer">
        <h3>Tanıtım videosu <small class="fine muted">İsteğe bağlı</small></h3>
        <div class="tabs" role="group" aria-label="Tanıtım videosu kaynağı">
          <button type="button" data-video-source="url">${icon('link',16)} Bağlantı</button>
          <button type="button" data-video-source="upload">${icon('upload',16)} Dosya</button>
        </div>
        <div data-video-url>${field('video','https://')}</div>
        <div data-video-upload hidden>
          <p class="fine muted">En fazla 40 MB boyutunda MP4 veya WebM yükleyebilirsin.</p>
          <video controls playsinline preload="metadata" aria-label="Tanıtım videosu ön izlemesi" hidden></video>
          <div class="row sf-package">
            ${filePicker('video','Video seç')}
            <button type="button" class="arrow" data-video-remove hidden>Videoyu kaldır ${icon('x',18)}</button>
          </div>
        </div>
      </div>
    </fieldset>

    <fieldset class="stack" data-panel hidden>
      <legend>Teslim ve ekip</legend>
      <div class="sf-summary">
        <img alt="" data-cover-summary>
        <div><h3>Görseller ve video</h3><span data-media-summary class="fine muted"></span></div>
        <button type="button" class="mini-btn" data-edit-media aria-label="Görselleri ve videoyu düzenle">${icon('pencil',18)}</button>
      </div>
      <div>
        <h3>Oyun paketi</h3>
        <p class="fine muted">İndirme bağlantısını paylaş veya 10 MB’a kadar tek bir HTML dosyası yükle. Tarayıcıda oynanabilmesi için tüm kaynakları dosyaya göm.</p>
        <div class="row sf-package">
          ${filePicker('file','HTML dosyası seç')}
          <button type="button" class="arrow" data-file-remove hidden><span></span>${icon('x',18)}</button>
        </div>
      </div>
      ${field('url','https://')}
      ${field('source','https://github.com/…')}
      <h3>Takımın görevleri</h3>
      ${data.members.map(member=>{
        const duty = game.members?.find(m=>m.id===member.id)?.duty
        return `<label class="field">${esc(member.name)}
          <input name="duty-${esc(member.id)}" value="${esc(duty)}" placeholder="Oyuna katkısı" maxlength="120" required>
        </label>`
      }).join('')}
    </fieldset>

    <div class="sf-feedback" hidden>
      <div class="sf-status" role="status" hidden><span></span><progress max="100" aria-label="Yükleme ilerlemesi"></progress></div>
      <p class="sf-error" role="alert" hidden></p>
    </div>
    <div class="between sf-actions">
      <button class="btn line" type="button" data-prev hidden>${icon('arrow-left',17)} Geri</button>
      <button class="btn sun" type="submit">Devam et ${icon('arrow-right',18)}</button>
    </div>
  </form>`
}

function validateField(input, state) {
  const value = input.value.trim()
  let message = ''
  if (input.required && !value) message = 'Bu alanı doldur.'
  if (input.name === 'url' && !state.file && !value) message = 'Bir indirme bağlantısı gir veya HTML dosyası seç.'
  if (input.type==='url' && value) {
    try {
      const url = new URL(value)
      if (!/^https:\/\//i.test(value) || /[\s\\]/.test(value) || url.protocol!=='https:' || url.username || url.password)
        message = 'Kullanıcı bilgisi içermeyen bir HTTPS bağlantısı gir.'
    } catch { message = 'https:// ile başlayan geçerli bir bağlantı gir.' }
  }
  input.setCustomValidity(message)
  return input.checkValidity()
}

export function mountForm(root,data) {
  const form = root.querySelector('.sf-form')
  if (!form) return
  const eventId = session.event.id
  const latest = data.versions[0] || {}
  const state = {
    file: latest.file || '', fileName:'Kayıtlı oyun dosyası',
    video: isUploadedVideo(latest.video) ? latest.video : '',
    videoSource: isUploadedVideo(latest.video) ? 'upload' : 'url',
    cover: latest.cover || 'kiyi',
    customCover: Object.hasOwn(covers,latest.cover) ? '' : latest.cover,
    screenshots: [...(latest.screenshots || [])]
  }
  const get = selector => form.querySelector(selector)
  const panels = [...form.querySelectorAll('[data-panel]')]
  const tabs = [...form.querySelectorAll('[data-step]')]
  const submit = get('[type="submit"]')
  const error = get('.sf-error')
  const feedback = get('.sf-feedback')
  const status = get('.sf-status')
  const remove = get('[data-file-remove]')
  let step = 0, pending = false
  const trailer = () => state.videoSource==='upload' ? state.video : get('[name=video]').value.trim()

  function syncVideo() {
    const uploadMode = state.videoSource==='upload'
    const video = get('.sf-trailer video')
    for (const button of form.querySelectorAll('[data-video-source]')) {
      button.setAttribute('aria-pressed',String(button.dataset.videoSource===state.videoSource))
    }
    if (!uploadMode) video.pause()
    get('[data-video-url]').hidden = uploadMode
    get('[name=video]').disabled = uploadMode
    get('[data-video-upload]').hidden = !uploadMode
    video.hidden = get('[data-video-remove]').hidden = !state.video
    if (state.video) {
      video.src = download(state.video)
    } else if (video.hasAttribute('src')) {
      video.removeAttribute('src')
      video.load()
    }
  }
  syncVideo()
  form.querySelectorAll('[data-video-source]').forEach(button=>button.onclick=()=>{
    state.videoSource=button.dataset.videoSource
    feedback.hidden = true
    syncVideo()
  })
  get('[data-video-remove]').onclick = ()=>{
    state.video = ''
    syncVideo()
    get('[data-upload=video]').focus()
  }

  function syncFiles() {
    get('[data-covers]').innerHTML = gallery(state)
    get('[data-count]').textContent = state.screenshots.length+' / 6'
    get('[data-shots]').innerHTML = screenshots(state.screenshots)
    get('[data-upload="screenshots"]').closest('label').hidden = state.screenshots.length >= 6
    remove.hidden = !state.file
    remove.querySelector('span').textContent = state.fileName
    remove.setAttribute('aria-label',state.fileName+' dosyasını kaldır')
    get('[name="url"]').setCustomValidity('')
  }
  syncFiles()
  form.oninput = e => {
    e.target.setCustomValidity('')
    if (e.target.name==='cover') state.cover = e.target.value
  }
  remove.onclick = () => {
    state.file = ''
    syncFiles()
    get('[data-upload="file"]').focus()
  }
  get('[data-shots]').onclick = e => {
    const button = e.target.closest('[data-remove]')
    if (!button) return
    state.screenshots.splice(Number(button.dataset.remove),1)
    syncFiles()
    get('[data-upload="screenshots"]').focus()
  }

  function showStep(index) {
    if (pending) return
    get('.sf-trailer video').pause()
    step = index
    panels.forEach((panel,i)=>panel.hidden = i!==step)
    tabs.forEach((tab,i)=>i===step?tab.setAttribute('aria-current','step'):tab.removeAttribute('aria-current'))
    get('[data-prev]').hidden = !step
    submit.innerHTML = step===2 ? 'Teslim et '+icon('send',17) : 'Devam et '+icon('arrow-right',18)
    feedback.hidden = true
    if (step===2) {
      get('[data-cover-summary]').src = imageUrl(state.cover)
      const count = state.screenshots.length
      const shots = count ? count+' ekran görüntüsü' : 'Ekran görüntüsü yok'
      const video = trailer() ? (state.videoSource==='upload'?'Video yüklendi':'Video bağlantısı eklendi') : 'Video yok'
      get('[data-media-summary]').textContent = shots+' · '+video
    }
    tabs[step].focus({preventScroll:true})
    form.scrollIntoView({block:'start'})
  }
  tabs.forEach((tab,i)=>tab.onclick=()=>showStep(i))
  get('[data-edit-media]').onclick=()=>showStep(1)
  get('[data-prev]').onclick = ()=>showStep(step-1)

  function setPending(value) {
    pending = value
    for (const control of [...tabs,...panels,submit,get('[data-prev]')]) control.disabled = value
    status.hidden = !value
    feedback.hidden = !value && error.hidden
  }
  form.onchange = async e => {
    const field = e.target.dataset.upload
    if (!field || pending) return
    const files = Array.from(e.target.files)
    e.target.value = ''
    if (!files.length) return
    error.hidden = true
    const kind = field==='file'?'game':field==='video'?'media':'cover'
    const progress = status.querySelector('progress')
    progress.value = 0
    const anchor = e.target.closest('.sf-package') || e.target.closest('label')
    anchor.after(feedback)
    setPending(true)
    try {
      if (field==='screenshots' && files.length+state.screenshots.length>6) {
        throw new Error('En fazla 6 ekran görüntüsü ekleyebilirsin.')
      }
      for (const [index,file] of files.entries()) {
        if (!form.isConnected || eventId!==session.event.id) return
        const limit = kind==='media' ? 40 : 10
        if (!file.size || file.size>limit*1024*1024) throw new Error('Boş olmayan, en fazla '+limit+' MB boyutunda bir dosya seç.')
        if (kind==='game' && !/\.html$/i.test(file.name)) throw new Error('Tek bir .html dosyası seç.')
        if (kind==='cover' && !/\.(jpe?g|png|webp)$/i.test(file.name)) throw new Error('JPG, PNG veya WebP biçiminde bir görsel seç.')
        if (kind==='media' && !/\.(mp4|webm)$/i.test(file.name)) throw new Error('MP4 veya WebM biçiminde bir video seç.')
        const label = (files.length>1 ? (index+1)+' / '+files.length+' · ' : '') + file.name
        status.querySelector('span').textContent = label+' yükleniyor…'
        progress.value = 0
        const id = await upload(file,kind,percent=>{
          progress.value=percent
          if (percent===100) status.querySelector('span').textContent=label+' kontrol ediliyor…'
        })
        if (!form.isConnected || eventId!==session.event.id) return
        if (field==='screenshots') state.screenshots.push(id)
        if (field==='cover') state.customCover = state.cover = id
        if (field==='file') {state.file = id; state.fileName = file.name}
        if (field==='video') {state.video=id;syncVideo()}
        else syncFiles()
      }
      toast('Yükleme tamamlandı.')
    } catch (err) {
      error.textContent = err.message
      error.hidden = false
    } finally {
      setPending(false)
    }
  }

  form.onsubmit = e => {
    e.preventDefault()
    if (pending) return
    for (let i=step===2?0:step; i<=step; i++) {
      const fields = panels[i].querySelectorAll('input:not([type=file],[type=radio]),textarea')
      for (const input of fields) {
        if (input.disabled) continue
        if (!validateField(input,state)) {
          if (step!==i) showStep(i)
          input.reportValidity()
          return
        }
      }
    }
    if (step<2) return showStep(step+1)
    const value = key => form.elements.namedItem(key).value.trim()
    const baseVersion = latest.version || 0
    const body = {
      ...Object.fromEntries(Object.keys(labels).map(key=>[key,value(key)])),
      cover:state.cover, screenshots:state.screenshots, file:state.file, video:trailer(),
      members:data.members.map(({id})=>({id,duty:value('duty-'+id)})), baseVersion
    }
    const modal = dialog('Teslimi onayla',`<div class="stack">
      <p><strong>${esc(body.title)}</strong> oyununu ${esc(data.team.name)} takımı adına ${baseVersion+1}. sürüm olarak göndereceksin.</p>
      <p class="fine muted">Organizatör onayladığında oyun sayfası, kaynak bağlantısı ve ekip bilgileri herkese açık olacak.</p>
      <p class="sf-error" role="alert" hidden></p>
      <div class="row"><button class="btn sun" data-confirm>Onayla ve gönder ${icon('send',17)}</button>
      <button class="btn line" data-cancel>Geri dön</button></div>
    </div>`)
    const confirm = modal.querySelector('[data-confirm]')
    const cancel = modal.querySelector('[data-cancel]')
    const close = modal.querySelector('[data-dismiss]')
    const alert = modal.querySelector('.sf-error')
    cancel.onclick = ()=>modal.close()
    modal.oncancel = evt => { if (pending) evt.preventDefault() }
    confirm.onclick = async () => {
      if (pending || !form.isConnected || eventId!==session.event.id) return
      pending = true
      confirm.disabled = cancel.disabled = close.disabled = true
      confirm.textContent = 'Gönderiliyor…'
      alert.hidden = true
      try {
        await api('/submissions',body)
        modal.close()
        if (!form.isConnected) return
        toast('Sürüm '+(baseVersion+1)+' teslim edildi.')
        refresh()
      } catch (err) {
        pending = false
        confirm.disabled = cancel.disabled = close.disabled = false
        alert.textContent = err.message
        alert.hidden = false
        confirm.textContent = 'Yeniden dene'
      }
    }
  }
}
