import {banner, dialog, esc, icon, refresh, toast} from '../core.js';
import {api, session} from '../client.js';

const trDate = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
});
const date = ms => trDate.format(ms);
// datetime-local has no time zone. Keep input and display on the same Türkiye clock.
const localTime = ms => new Date(ms + 3 * 3600000).toISOString().slice(0, 16);
const timestamp = value => Date.parse(value + ':00+03:00');
const specialty = p => p.track === 'designer' ? 'Tasarımcı' : 'Programcı';
const action = (key, label, symbol, cls = 'btn line small') =>
  `<button type="button" class="${cls}" data-ta="${key}">${icon(symbol, 17)}${label}</button>`;
const reasonField = `<label class="field">Değişiklik gerekçesi
  <textarea name="reason" required minlength="3" maxlength="300" rows="3" placeholder="Neden değişiklik yapıyorsun?"></textarea>
</label>`;

function personRow(person, editable) {
  return `<li class="ta-person">
    <span><strong>${esc(person.name)}</strong><small class="muted">${specialty(person)}</small></span>
    <span class="ta-idea ${person.complete ? '' : 'ta-missing'}">${icon(person.complete ? 'circle-check' : 'circle-dashed', 16)}
      ${person.complete ? 'Kart hazır' : 'Kart eksik'}</span>
    ${editable ? `<button type="button" class="mini-btn" data-move="${person.id}" aria-label="${esc(person.name)} için takım seç" title="Takım seç">${icon('arrow-right-left', 18)}</button>` : ''}
  </li>`;
}

function teamCard(team, people, mutable) {
  const status = team.finalVersion ? `Sürüm ${team.finalVersion} kesinleşti` : team.submissions ? `${team.submissions} sürüm · Onay bekliyor` : 'Teslim bekliyor';
  return `<article class="paper ta-team">
    <header class="between"><h3>${esc(team.name)}</h3><span class="badge ${team.finalVersion ? 'gold' : ''}">${status}</span></header>
    ${people.length ? `<ul>${people.map(p => personRow(p, mutable)).join('')}</ul>` : '<p class="muted">Bu takımda henüz kimse yok.</p>'}
    <div class="ta-progress fine">
      <div class="between"><b>${team.done} / ${team.tasks} görev tamamlandı</b><span>${team.notes} günlük kaydı</span></div>
      <progress aria-label="${esc(team.name)} görevleri" value="${team.done}" max="${team.tasks || 1}"></progress>
      ${team.open ? `<p>${icon('messages-square', 16)} ${team.open} destek talebi yanıt bekliyor.</p>` : ''}
    </div>
  </article>`;
}

function historyEntries(history) {
  return history.map(item => `<article tabindex="-1">
      <div class="between"><strong>${esc(item.actor)}</strong><span class="muted fine">${date(item.created_at)}</span></div>
      <p>${esc(item.reason)}</p>
      ${item.roster.map(group => `<p class="fine muted"><b>${esc(group.name)}</b> · ${group.members.map(esc).join(', ') || 'Üye yok'}</p>`).join('')}
    </article>`).join('');
}

function teamHistory(history, count, before) {
  return `<details class="ta-history">
    <summary>Dağılım geçmişi <span class="badge">${count}</span></summary>
    ${history.length ? historyEntries(history) : '<p class="muted">Henüz bir dağılım kaydı yok.</p>'}
    ${before ? `<button type="button" class="btn small line" data-history-before="${before}">Önceki kayıtları göster</button>` : ''}
  </details>`;
}

export function adminView({settings: s, start, end, now, participants, teams, history, historyCount, historyBefore, extensions}) {
  const mutable = session.event.state !== 'archived';
  const submitted = teams.some(team => team.submissions > 0);
  const missing = participants.filter(p => !p.complete);
  const unassigned = participants.filter(p => p.teamId == null);
  const coders = participants.filter(p => p.track === 'programmer').length;
  const grouped = Map.groupBy(participants, p => p.teamId);
  const status = now < start ? 'Başlamadı' : now < end ? 'Yarışma sürüyor' : 'Süre doldu';
  return banner({
    title: 'Takımlar ve Game Jam', eyebrow: esc(session.event.name),
    description: mutable ? 'Takımları oluştur, fikir kartlarını ve oyunların ilerleyişini takip et.' : 'Arşivdeki takım dağılımı ve yarışma kayıtları.',
    actions: mutable ? action('settings', 'Jam ayarları', 'sliders-horizontal', 'btn') : ''
  }) + `<div class="wrap section ta-admin">
    <section class="paper ta-schedule">
      <div class="ta-theme">
        <p class="eyebrow">${icon('flag',17)} Yarışma teması</p>
        <h2>${esc(s.theme || 'Tema belirlenmedi')}</h2>
        <span class="badge gold">${status}</span>
      </div>
      <dl>
        <div><dt>Fikir kartı son tarihi</dt><dd>${date(s.ideaDeadline)}</dd></div>
        <div><dt>Tema açıklanışı</dt><dd>${date(start)}</dd></div>
        <div><dt>Son teslim</dt><dd>${date(end)}</dd></div>
      </dl>
      ${mutable ? action('extend', 'Süreyi uzat', 'timer') : ''}
    </section>
    ${extensions.length ? `<details class="ta-history">
      <summary>Süre uzatmaları <span class="badge">${extensions.length}</span></summary>
      ${extensions.map(entry=>`<article>
        <div class="between"><strong>${esc(entry.actor)}</strong><span class="muted fine">${date(entry.created_at)}</span></div>
        <p>${esc(entry.reason)}</p>
        <p class="fine muted">${date(entry.previous)} → ${date(entry.deadline)}</p>
      </article>`).join('')}
    </details>` : ''}
    <section class="stack">
      <header class="between">
        <div><h2>Takım dağılımı</h2>
        <p class="muted">${coders} programcı · ${participants.length - coders} tasarımcı · ${teams.length} takım</p></div>
        ${mutable && !submitted ? action('preview', 'Dağılımı ön izle', 'shuffle', 'btn sun') : ''}
      </header>
      <div class="ta-rules">
        <p>${icon('users-round', 18)} <b>Planlanan dağılım</b> · ${s.teamCount} takım, her birinde ${s.programmers} programcı ve ${s.designers} tasarımcı</p>
        ${mutable && submitted ? '<p>Oyun teslim edildiği için yeniden dağıtım kapalı. Üyeleri tek tek değiştirebilirsin.</p>' : ''}
        ${missing.length ? `<details><summary>${missing.length} kişinin fikir kartı eksik</summary><p>${missing.map(p => esc(p.name)).join(', ')}</p></details>`
          : participants.length ? `<p>${icon('circle-check', 17)} Tüm fikir kartları hazır.</p>` : '<p>Kesin kaydını tamamlayan katılımcılar burada görünecek.</p>'}
      </div>
      ${unassigned.length ? `<article class="ta-team paper">
        <h3>Takım bekleyenler <span class="badge">${unassigned.length}</span></h3>
        <ul class="ta-unassigned">${unassigned.map(p => personRow(p, mutable && teams.length)).join('')}</ul>
      </article>` : ''}
      <div class="grid2">${teams.map(team => teamCard(team, grouped.get(team.id) || [], mutable)).join('')}</div>
      ${teams.length ? `<div><a class="arrow" href="#/yonetim/teslimler">Oyun teslimlerini incele ${icon('arrow-right', 17)}</a></div>` : ''}
    </section>
    ${teamHistory(history, historyCount, historyBefore)}
  </div>`;
}

function editDialog(title, body, label, endpoint, payload, confirmation) {
  const modal = dialog(title, `<form class="stack ta-editor">
    ${body}
    <p role="alert" hidden tabindex="-1"></p>
    <div class="row"><button type="submit" class="btn sun">${label}</button><button type="button" class="btn line" data-cancel>Vazgeç</button></div>
  </form>`);
  const form = modal.querySelector('form');
  const error = form.querySelector('[role=alert]');
  const submit = form.querySelector('[type=submit]');
  const cancel = form.querySelector('[data-cancel]');
  const dismiss = modal.querySelector('[data-dismiss]');
  const extra = form.querySelector('[data-ta=again]');
  let saving = false;
  modal.oncancel = e => { if (saving) e.preventDefault(); };
  cancel.onclick = () => modal.close();
  form.onsubmit = async e => {
    e.preventDefault();
    if (submit.disabled) return;
    error.hidden = true;
    const values = Object.fromEntries(new FormData(form));
    saving = submit.disabled = cancel.disabled = dismiss.disabled = true;
    if (extra) extra.disabled = true;
    try {
      await api('/teams/' + endpoint, payload(values));
      if (!modal.open) return;
      modal.close();
      refresh();
      toast(confirmation);
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
      error.focus();
    } finally {
      saving = submit.disabled = cancel.disabled = dismiss.disabled = false;
      if (extra) extra.disabled = false;
    }
  };
  return modal;
}

function promptRow(field = {}) {
  return `<div class="ta-prompt" data-prompt-id="${esc(field.id || '')}">
    <label class="field">Alan adı<input name="promptLabel" required maxlength="48" value="${esc(field.label || '')}" placeholder="Örn. Ses efekti"></label>
    <button class="mini-btn" type="button" aria-label="Alanı kaldır" title="Alanı kaldır" data-prompt-remove>${icon('x', 18)}</button>
    <label class="field">Girdi türü
      <select name="promptKind">${[['text','Kısa metin'],['sentence','Uzun metin'],['color','Renk seçici']].map(([value,label]) =>
        `<option value="${value}" ${field.kind === value ? 'selected' : ''}>${label}</option>`).join('')}
      </select>
    </label>
    <label class="field">Adet<input type="number" name="promptCount" required min="1" max="6" value="${field.count ?? 1}"></label>
  </div>`;
}

function editSettings({settings: s}) {
  const count = (name, label, max, min = 0) => `<label class="field">${label}
    <input type="number" name="${name}" required min="${min}" max="${max}" value="${s[name]}"></label>`;
  const original = localTime(s.ideaDeadline);
  const modal = editDialog('Jam ayarları', `
    <label class="field">Yarışma teması<input name="theme" required maxlength="150" value="${esc(s.theme)}"></label>
    <p class="muted fine">Tema yarışmanın başlangıcında açıklanır. <a class="arrow" href="#/organizasyon/ayarlar">Etkinlik takvimini düzenle ${icon('arrow-right', 16)}</a></p>
    <fieldset><legend>Takım başına dağılım</legend>
      <div class="ta-fields">${count('teamCount','Takım sayısı',100,1)}${count('programmers','Programcı',20)}${count('designers','Tasarımcı',20)}</div>
      <output class="fine muted"></output>
    </fieldset>
    <fieldset><legend>Fikir kartı</legend>
      <div class="ta-fields">${count('concepts','Kavram',6)}${count('colors','Renk',6)}${count('sentences','Cümle',6)}</div>
      <p class="fine muted ta-help">Kullanmayacağın alanlara 0 yaz. İstersen en fazla 6 özel alan ekleyebilirsin.</p>
      <div class="ta-prompts">${s.prompts.map(promptRow).join('')}</div>
      <button type="button" class="btn small line" data-prompt-add>${icon('plus', 17)} Özel alan ekle</button>
      <p class="fine muted ta-help" data-changed hidden>Alanları değiştirirsen katılımcıların kartlarını tamamlaması gerekebilir. Değişmeyen alanlardaki yanıtlar korunur.</p>
    </fieldset>
    <label class="field">Fikir kartı son tarihi (Türkiye saati)
      <input type="datetime-local" name="ideaDeadline" required value="${original}"></label>
    <p class="muted fine">Bu ayarları kaydetmek mevcut takım dağılımını değiştirmez.</p>`,
    'Ayarları kaydet', 'settings', v => {
      const result = {theme: v.theme.trim(), ideaDeadline: v.ideaDeadline === original ? s.ideaDeadline : timestamp(v.ideaDeadline)};
      for (const key of ['teamCount','programmers','designers','concepts','colors','sentences']) result[key] = Number(v[key]);
      if (result.programmers + result.designers < 1 || result.programmers + result.designers > 20) throw new Error('Her takımda 1–20 kişi olmalı.');
      result.prompts = [...form.querySelectorAll('.ta-prompt')].map(row => ({
        id: row.dataset.promptId || undefined, label: row.querySelector('[name=promptLabel]').value.trim(),
        kind: row.querySelector('[name=promptKind]').value, count: Number(row.querySelector('[name=promptCount]').value)
      }));
      if (!result.concepts && !result.colors && !result.sentences && !result.prompts.length) throw new Error('Fikir kartı için en az bir alan seç.');
      return result;
    }, 'Jam ayarları kaydedildi.');
  const form = modal.querySelector('form');
  const list = form.querySelector('.ta-prompts');
  const add = form.querySelector('[data-prompt-add]');
  const changed = form.querySelector('[data-changed]');
  const update = () => {
    const v = Object.fromEntries(new FormData(form));
    const size = Number(v.programmers) + Number(v.designers);
    form.querySelector('output').value = `Takım başına ${size} kişi, toplam ${size * Number(v.teamCount)} katılımcı.`;
    add.disabled = list.children.length >= 6;
  };
  add.onclick = () => {
    list.insertAdjacentHTML('beforeend', promptRow());
    changed.hidden = false;
    update();
    list.lastElementChild.querySelector('input').focus();
  };
  list.onclick = e => {
    const remove = e.target.closest('[data-prompt-remove]');
    if (!remove) return;
    remove.closest('.ta-prompt').remove();
    changed.hidden = false;
    update();
    add.focus();
  };
  list.parentElement.oninput = () => { changed.hidden = false; };
  form.oninput = update;
  update();
}

function extendTime({end}) {
  editDialog('Teslim süresini uzat', `
    <p>Mevcut son teslim <strong>${date(end)}</strong>. En fazla 30 gün ekleyebilirsin.</p>
    <p class="fine muted">Yeni saat etkinlik tarihleri içinde ve sonuçların açıklanmasından önce olmalı. Gerekirse önce <a class="arrow" href="#/organizasyon/ayarlar">etkinlik takvimini</a> veya <a class="arrow" href="#/yonetim/oduller">sonuç saatini</a> değiştir.</p>
    <p class="fine muted">Onayladığında yeni teslim saati tüm katılımcılara bildirilir.</p>
    <label class="field">Yeni son teslim (Türkiye saati)
      <input name="end" type="datetime-local" required min="${localTime(end + 60000)}" max="${localTime(end + 30 * 86400000)}"></label>
    ${reasonField}`, 'Süreyi uzat', 'extend', v => ({end: timestamp(v.end), reason: v.reason.trim()}), 'Teslim süresi uzatıldı.');
}

function moveMember({teams, participants, settings}, person) {
  const current = teams.find(t => t.id === person.teamId);
  const targets = teams.filter(t => t !== current);
  const modal = editDialog('Takımı değiştir', `
    <p><strong>${esc(person.name)}</strong><br>${specialty(person)} · ${esc(current?.name || 'Takım bekliyor')}</p>
    <label class="field">Yeni takım<select name="team" required>
      <option value="">İşlem seç</option>
      ${targets.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}
      ${current ? '<option value="remove">Takımdan çıkar</option>' : ''}
    </select></label>
    <div data-swap hidden></div>
    ${current ? '<p class="fine muted">Üye eski takımın dosyalarına ve çalışma alanına erişimini kaybeder.</p>' : ''}
    ${reasonField}`, 'Değişikliği onayla', 'move', v => ({
      userId: person.id, teamId: v.team === 'remove' ? null : Number(v.team),
      ...(v.swap ? {swapId: Number(v.swap)} : {}), reason: v.reason.trim()
    }), 'Takım üyeliği güncellendi.');
  const teamSelect = modal.querySelector('[name=team]');
  const swap = modal.querySelector('[data-swap]');
  teamSelect.onchange = () => {
    const targets = participants.filter(p => p.teamId === Number(teamSelect.value) && p.track === person.track);
    const full = targets.length >= (person.track === 'designer' ? settings.designers : settings.programmers);
    swap.hidden = !targets.length || !current;
    swap.innerHTML = swap.hidden ? '' : `<label class="field">Yer değiştireceği üye
      <select name="swap" ${full ? 'required' : ''}><option value="">${full ? 'Bir üye seç' : 'Doğrudan taşı'}</option>
        ${targets.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}
      </select></label>`;
  };
}

function preview({teams, participants}) {
  const participantsById = new Map(participants.map(p => [p.id, p]));
  let groups;
  const modal = editDialog('Dağılım ön izlemesi', `
    <div class="between"><p role="status"></p>${action('again', 'Yeniden dağıt', 'shuffle')}</div>
    <div class="ta-proposal"></div>
    ${teams.length ? '<p><strong>Onaylarsan mevcut takımlar değişir.</strong> Üyeler önceki çalışma alanlarındaki görev ve günlük kayıtlarına erişemez.</p>' : ''}
    ${reasonField}`, 'Dağılımı onayla', 'generate',
    v => ({groups, reason: v.reason.trim()}), 'Takımlar oluşturuldu.');
  const again = modal.querySelector('[data-ta=again]');
  const submit = modal.querySelector('[type=submit]');
  const status = modal.querySelector('[role=status]');
  const proposal = modal.querySelector('.ta-proposal');
  async function shuffle() {
    again.disabled = submit.disabled = true;
    status.textContent = 'Dağılım hazırlanıyor…';
    proposal.replaceChildren();
    try {
      ({groups} = await api('/teams/preview', {}));
      proposal.innerHTML = groups.map((group, i) => `<article><b>${i+1}. takım</b>
        ${group.map(id => {
          const p = participantsById.get(id);
          if (!p) throw new Error('Katılımcı listesi değişti. Sayfayı yenile.');
          return `<div class="between fine">${esc(p.name)} <span class="muted">${specialty(p)}</span></div>`;
        }).join('')}</article>`).join('');
      const total = groups.flat().length;
      status.textContent = `${groups.length} takım · ${total} kişi` + (total < participants.length ? ` · ${participants.length-total} kişi dışarıda` : '');
      submit.disabled = false;
    } catch (err) { status.textContent = err.message; }
    finally { again.disabled = false; }
  }
  again.onclick = shuffle;
  shuffle();
}

export function mountAdmin(root, data) {
  const older = root.querySelector('[data-history-before]');
  if (older) older.onclick = async () => {
    older.disabled = true;
    try {
      const {history, historyBefore} = await api('/teams/history?before=' + older.dataset.historyBefore);
      if (!older.isConnected) return;
      const last = older.previousElementSibling;
      older.insertAdjacentHTML('beforebegin', historyEntries(history));
      if (history.length) last.nextElementSibling.focus();
      if (historyBefore) older.dataset.historyBefore = historyBefore;
      else older.remove();
    } catch (error) {
      toast(error.message);
    } finally { older.disabled = false; }
  };
  if (session.event.state === 'archived') return;
  const actions = {settings: editSettings, extend: extendTime, preview};
  root.querySelectorAll('[data-ta]').forEach(button => {
    button.onclick = () => actions[button.dataset.ta](data);
  });
  root.querySelectorAll('[data-move]').forEach(button => {
    button.onclick = () => moveMember(data, data.participants.find(p => p.id === Number(button.dataset.move)));
  });
}
