/* ===================================================
   My Tasks — script.js
   =================================================== */

// ───────────────────────────────────────────────────
// State
// ───────────────────────────────────────────────────
let tasks = [];
let nextId = 1;
let dragSrcId = null;
let groupMarkers = [];
let duePendingId = null;
let activeTab = 'tasks';

let memos = [];
let nextMemoId = 1;

let resources = [];
let nextResourceId = 1;

// ───────────────────────────────────────────────────
// Init
// ───────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  setDateLabel();
  loadFromStorage();
  renderAll();
  bindInputs();
  bindMtgGroupInput();
  bindTabNav();
  bindMemoUI();
  bindResourceUI();
  bindDuePicker();
  bindBackupUI();
});

function setDateLabel() {
  const now = new Date();
  const weekdays = ['日曜日','月曜日','火曜日','水曜日','木曜日','金曜日','土曜日'];
  document.getElementById('date-label').textContent =
    `${now.getFullYear()}年${now.getMonth()+1}月${now.getDate()}日${weekdays[now.getDay()]}`;
}

// ───────────────────────────────────────────────────
// Tab Navigation
// ───────────────────────────────────────────────────
function bindTabNav() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab).classList.remove('hidden');
      activeTab = btn.dataset.tab;
      saveToStorage();
    });
  });

  // 前回のタブを復元
  if (activeTab !== 'tasks') {
    const btn = document.querySelector(`.tab-btn[data-tab="${activeTab}"]`);
    if (btn) btn.click();
  }
}

// ───────────────────────────────────────────────────
// LocalStorage
// ───────────────────────────────────────────────────
function saveToStorage() {
  localStorage.setItem('my-tasks', JSON.stringify({
    tasks, nextId, groupMarkers,
    memos, nextMemoId,
    resources, nextResourceId,
    activeTab
  }));
}

function loadFromStorage() {
  const raw = localStorage.getItem('my-tasks');
  if (raw) {
    try {
      const d      = JSON.parse(raw);
      tasks          = d.tasks          || [];
      nextId         = d.nextId         || 1;
      groupMarkers   = d.groupMarkers   || [];
      memos          = d.memos          || [];
      nextMemoId     = d.nextMemoId     || 1;
      resources      = d.resources      || [];
      nextResourceId = d.nextResourceId || 1;
      activeTab      = d.activeTab      || 'tasks';
      return;
    } catch(e) {}
  }
  // Seed data
  tasks = [
    { id: 2, text: 'UIデザインを確認する',    section: 'today',   status: 'waiting', group: null, due: null },
    { id: 3, text: 'スマホで動作テスト',       section: 'today',   status: 'done',    group: null, due: null },
    { id: 4, text: 'バックエンドの仕様を確認', section: 'tasks',   status: 'waiting', group: null, due: null },
    { id: 7, text: '締め会資料確認',            section: 'meeting', status: 'todo',    group: '1on1', due: null },
    { id: 8, text: 'AI使い方',                  section: 'meeting', status: 'todo',    group: '1on1', due: getTodayPlus(2) },
  ];
  groupMarkers = ['1on1'];
  nextId = 9;
  saveToStorage();
}

function getTodayPlus(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

// ───────────────────────────────────────────────────
// Render
// ───────────────────────────────────────────────────
function renderAll() {
  renderSection('today');
  renderSection('tasks');
  renderMtg();
  renderSection('ideas');
  updateStats();
  renderMemos();
  renderResources();
}

function renderSection(section) {
  if (section === 'meeting') { renderMtg(); return; }

  const statuses = section === 'ideas' ? ['todo'] : ['todo','waiting','review','done'];

  statuses.forEach(status => {
    const el = document.getElementById(`list-${section}-${status}`);
    if (!el) return;
    const items = tasks.filter(t => t.section === section && t.status === status && !t._sentinel);
    el.innerHTML = items.length === 0
      ? '<div class="col-empty">なし</div>'
      : items.map(t => taskCardHTML(t)).join('');
    const cntEl = document.getElementById(`cnt-${section}-${status}`);
    if (cntEl) cntEl.textContent = items.length;
  });

  const total = tasks.filter(t => t.section === section && !t._sentinel).length;
  const countEl = document.getElementById(`count-${section}`);
  if (countEl) countEl.textContent = total;

  bindCardEvents(section);
}

function renderMtg() {
  const container = document.getElementById('mtg-groups-container');
  const groups = getGroups();

  container.innerHTML = groups.map(group => {
    const items = tasks.filter(t => t.section === 'meeting' && t.group === group && !t._sentinel);
    const cardsHTML = items.length === 0
      ? '<div class="col-empty">なし</div>'
      : items.map(t => taskCardHTML(t)).join('');

    return `
    <div class="mtg-group" data-group="${escHtml(group)}">
      <div class="mtg-group-head">
        <span class="mtg-group-label">${escHtml(group)}</span>
        <button class="mtg-group-del-btn" data-group="${escHtml(group)}" title="削除">✕</button>
      </div>
      <div class="flat-col" data-section="meeting" data-status="todo" data-group="${escHtml(group)}"
           ondragover="onDragOver(event)" ondragleave="onDragLeave(event)" ondrop="onDrop(event)">
        <div class="col-body">${cardsHTML}</div>
      </div>
      <div class="section-input-row">
        <div class="task-input-wrap">
          <input class="section-input mtg-group-input" type="text" placeholder="＋ 追加..." data-group="${escHtml(group)}">
          <input class="due-input mtg-due-input" type="date" title="期限" data-group="${escHtml(group)}">
        </div>
      </div>
    </div>`;
  }).join('');

  const total = tasks.filter(t => t.section === 'meeting' && !t._sentinel).length;
  document.getElementById('count-meeting').textContent = total;

  bindMtgGroupCardEvents();
  bindMtgGroupDeleteBtns();
  bindMtgCardInputs();
}

function getGroups() {
  const seen = new Set(groupMarkers);
  tasks.filter(t => t.section === 'meeting').forEach(t => t.group && seen.add(t.group));
  return [...seen];
}

function taskCardHTML(t) {
  const isDone = t.status === 'done';
  return `
  <div class="task-card${isDone ? ' done-card' : ''}" draggable="true" data-id="${t.id}">
    <span class="drag-grip">⠿</span>
    <span class="status-dot ${t.status}" data-id="${t.id}" title="ステータスを変更"></span>
    <span class="task-text">${escHtml(t.text)}</span>
    <span class="due-wrap">${buildDueBadge(t)}</span>
    <button class="del-btn" data-id="${t.id}" title="削除">✕</button>
  </div>`;
}

function buildDueBadge(t) {
  if (!t.due) {
    return `<button class="due-add-btn" data-id="${t.id}" title="期限を設定">📅</button>`;
  }
  const today = new Date(); today.setHours(0,0,0,0);
  const due   = new Date(t.due + 'T00:00:00');
  const diff  = Math.round((due - today) / 86400000);
  let cls, label;
  if (diff < 0)       { cls = 'due-over'; label = `${Math.abs(diff)}日超過`; }
  else if (diff <= 3) { cls = 'due-soon'; label = diff === 0 ? '今日' : `あと${diff}日`; }
  else                { cls = 'due-ok';   label = `あと${diff}日`; }
  return `<span class="due-badge ${cls}" data-id="${t.id}" title="クリックで期限変更">${label}</span>`;
}

// ───────────────────────────────────────────────────
// Stats
// ───────────────────────────────────────────────────
function updateStats() {
  const visible = tasks.filter(t => !t._sentinel);
  const total = visible.length;
  const done  = visible.filter(t => t.status === 'done').length;
  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-done').textContent  = done;
  document.getElementById('stat-left').textContent  = total - done;
  const pct = total > 0 ? Math.round(done / total * 100) : 0;
  document.getElementById('progress').style.width = pct + '%';
}

// ───────────────────────────────────────────────────
// Event Binding
// ───────────────────────────────────────────────────
function bindInputs() {
  document.querySelectorAll('.section-input[data-section]').forEach(input => {
    if (input.id === 'mtg-new-group-input') return;
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const text = input.value.trim();
      if (!text) return;
      const dueEl = input.closest('.task-input-wrap')?.querySelector('.due-input');
      addTask({ text, section: input.dataset.section, status: input.dataset.status || 'todo', group: null, due: dueEl?.value || null });
      input.value = '';
      if (dueEl) dueEl.value = '';
    });
  });
}

function bindMtgGroupInput() {
  const inp = document.getElementById('mtg-new-group-input');
  if (!inp) return;
  inp.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const name = inp.value.trim();
    if (!name) return;
    addGroupMarker(name);
    inp.value = '';
  });
}

function bindMtgCardInputs() {
  document.querySelectorAll('.mtg-group-input').forEach(input => {
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const text = input.value.trim();
      if (!text) return;
      const dueEl = input.closest('.task-input-wrap')?.querySelector('.mtg-due-input');
      addTask({ text, section: 'meeting', status: 'todo', group: input.dataset.group, due: dueEl?.value || null });
      input.value = '';
      if (dueEl) dueEl.value = '';
    });
  });
}

function bindCardEvents(section) {
  const statuses = section === 'ideas' ? ['todo'] : ['todo','waiting','review','done'];
  statuses.forEach(status => {
    const listEl = document.getElementById(`list-${section}-${status}`);
    if (listEl) bindCardsIn(listEl);
  });
}

function bindMtgGroupCardEvents() {
  document.querySelectorAll('#mtg-groups-container .flat-col .col-body').forEach(body => {
    bindCardsIn(body);
  });
}

function bindCardsIn(container) {
  container.querySelectorAll('.task-card').forEach(card => {
    const id = parseInt(card.dataset.id);
    card.addEventListener('dragstart', e => onDragStart(e, id));
    card.addEventListener('dragend',   () => card.classList.remove('dragging'));
    card.addEventListener('click', e => {
      if (e.target.closest('.del-btn, .status-dot, .due-add-btn, .due-badge, .drag-grip')) return;
      if (card.querySelector('.task-edit-input')) return;
      startEditTask(id, card.querySelector('.task-text'));
    });
  });
  container.querySelectorAll('.del-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteTask(parseInt(btn.dataset.id)));
  });
  container.querySelectorAll('.status-dot').forEach(dot => {
    dot.addEventListener('click', () => cycleStatus(parseInt(dot.dataset.id)));
  });
  container.querySelectorAll('.due-add-btn, .due-badge').forEach(el => {
    el.addEventListener('click', e => promptDue(parseInt(el.dataset.id), e.currentTarget));
  });
}

function bindMtgGroupDeleteBtns() {
  document.querySelectorAll('.mtg-group-del-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteGroup(btn.dataset.group));
  });
}

// ───────────────────────────────────────────────────
// Task CRUD
// ───────────────────────────────────────────────────
function addTask({ text, section, status, group, due }) {
  tasks.push({ id: nextId++, text, section, status, group: group || null, due: due || null });
  saveToStorage();
  renderAll();
}

function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  saveToStorage();
  renderAll();
}

function cycleStatus(id) {
  const order = ['todo','waiting','review','done'];
  const t = tasks.find(t => t.id === id);
  if (!t) return;
  t.status = order[(order.indexOf(t.status) + 1) % order.length];
  saveToStorage();
  renderAll();
}

function promptDue(id, triggerEl) {
  const t = tasks.find(t => t.id === id);
  if (!t) return;
  duePendingId = id;

  const popup = document.getElementById('due-picker');
  const input = document.getElementById('due-picker-input');
  input.value = t.due || '';

  if (triggerEl) {
    const rect = triggerEl.getBoundingClientRect();
    popup.style.top  = (rect.bottom + 6) + 'px';
    popup.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 210)) + 'px';
  }

  popup.classList.remove('hidden');
  try { input.showPicker(); } catch(e) { input.focus(); }
}

function bindDuePicker() {
  const popup    = document.getElementById('due-picker');
  const input    = document.getElementById('due-picker-input');
  const clearBtn = document.getElementById('due-picker-clear-btn');

  input.addEventListener('change', () => {
    if (duePendingId === null) return;
    const t = tasks.find(t => t.id === duePendingId);
    if (t) { t.due = input.value || null; saveToStorage(); renderAll(); }
    popup.classList.add('hidden');
    duePendingId = null;
  });

  clearBtn.addEventListener('click', () => {
    if (duePendingId === null) return;
    const t = tasks.find(t => t.id === duePendingId);
    if (t) { t.due = null; saveToStorage(); renderAll(); }
    popup.classList.add('hidden');
    duePendingId = null;
  });

  document.addEventListener('click', e => {
    if (popup.classList.contains('hidden')) return;
    if (!popup.contains(e.target) && !e.target.matches('.due-add-btn, .due-badge')) {
      popup.classList.add('hidden');
      duePendingId = null;
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !popup.classList.contains('hidden')) {
      popup.classList.add('hidden');
      duePendingId = null;
    }
  });
}

function startEditTask(id, textEl) {
  if (textEl.querySelector('input, textarea')) return;
  const t = tasks.find(t => t.id === id);
  if (!t) return;

  const card     = textEl.closest('.task-card');
  const textarea = document.createElement('textarea');
  textarea.value     = t.text;
  textarea.className = 'task-edit-input';
  textarea.rows      = 1;

  textEl.textContent = '';
  textEl.appendChild(textarea);
  card.setAttribute('draggable', 'false');

  function autoResize() {
    textarea.style.height = 'auto';
    textarea.style.height = textarea.scrollHeight + 'px';
  }
  textarea.addEventListener('input', autoResize);
  textarea.focus();
  textarea.select();
  autoResize();

  function save() {
    const newText = textarea.value.trim();
    if (newText && newText !== t.text) {
      t.text = newText;
      saveToStorage();
    }
    card.setAttribute('draggable', 'true');
    renderAll();
  }

  textarea.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      textarea.removeEventListener('blur', save);
      card.setAttribute('draggable', 'true');
      renderAll();
    }
  });
  textarea.addEventListener('blur', save);
}

function clearSectionDone(section) {
  tasks = tasks.filter(t => !(t.section === section && t.status === 'done'));
  saveToStorage();
  renderAll();
}

// ───────────────────────────────────────────────────
// MTG Groups
// ───────────────────────────────────────────────────
function addGroupMarker(name) {
  if (!groupMarkers.includes(name)) groupMarkers.push(name);
  saveToStorage();
  renderAll();
}

function deleteGroup(name) {
  if (!confirm(`「${name}」グループとそのタスクをすべて削除しますか？`)) return;
  tasks = tasks.filter(t => !(t.section === 'meeting' && t.group === name));
  groupMarkers = groupMarkers.filter(g => g !== name);
  saveToStorage();
  renderAll();
}

// ───────────────────────────────────────────────────
// Drag & Drop
// ───────────────────────────────────────────────────
function onDragStart(e, id) {
  dragSrcId = id;
  e.dataTransfer.effectAllowed = 'move';
  e.currentTarget.classList.add('dragging');
}

function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  e.currentTarget.classList.add('drag-over');
}

function onDragLeave(e) {
  e.currentTarget.classList.remove('drag-over');
}

function onDrop(e) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');
  if (dragSrcId === null) return;
  const target = e.currentTarget;
  const t = tasks.find(t => t.id === dragSrcId);
  if (!t) return;
  t.section = target.dataset.section;
  t.status  = target.dataset.status;
  if (target.dataset.group) t.group = target.dataset.group;
  dragSrcId = null;
  saveToStorage();
  renderAll();
}

// ───────────────────────────────────────────────────
// Memo CRUD
// ───────────────────────────────────────────────────
function bindMemoUI() {
  document.getElementById('memo-add-btn').addEventListener('click', addMemo);
  document.getElementById('memo-input').addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addMemo();
  });
}

function addMemo() {
  const input = document.getElementById('memo-input');
  const text  = input.value.trim();
  if (!text) return;
  const now = new Date();
  memos.unshift({ id: nextMemoId++, text, date: `${now.getFullYear()}/${now.getMonth()+1}/${now.getDate()}` });
  input.value = '';
  saveToStorage();
  renderMemos();
}

function deleteMemo(id) {
  memos = memos.filter(m => m.id !== id);
  saveToStorage();
  renderMemos();
}

function renderMemos() {
  const list = document.getElementById('memo-list');
  if (!list) return;
  const countEl = document.getElementById('count-memos');
  if (countEl) countEl.textContent = memos.length;

  if (memos.length === 0) {
    list.innerHTML = '<div class="col-empty" style="padding:20px 0;">メモはありません</div>';
    return;
  }

  list.innerHTML = memos.map(m => `
    <div class="memo-card" data-id="${m.id}">
      <div class="memo-card-top">
        <p class="memo-text">${escHtml(m.text)}</p>
        <button class="del-btn" data-memo-id="${m.id}" title="削除">✕</button>
      </div>
      <div class="memo-footer">
        <span class="memo-date">${escHtml(m.date)}</span>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.del-btn[data-memo-id]').forEach(btn => {
    btn.addEventListener('click', () => deleteMemo(parseInt(btn.dataset.memoId)));
  });
}

// ───────────────────────────────────────────────────
// Resource CRUD
// ───────────────────────────────────────────────────
function bindResourceUI() {
  document.getElementById('resource-add-btn').addEventListener('click', addResource);
  document.getElementById('resource-url-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') addResource();
  });
}

function addResource() {
  const titleInput = document.getElementById('resource-title-input');
  const urlInput   = document.getElementById('resource-url-input');
  const url        = urlInput.value.trim();
  if (!url) return;
  resources.unshift({ id: nextResourceId++, title: titleInput.value.trim() || url, url });
  titleInput.value = '';
  urlInput.value   = '';
  saveToStorage();
  renderResources();
}

function deleteResource(id) {
  resources = resources.filter(r => r.id !== id);
  saveToStorage();
  renderResources();
}

function renderResources() {
  const list = document.getElementById('resource-list');
  if (!list) return;
  const countEl = document.getElementById('count-resources');
  if (countEl) countEl.textContent = resources.length;

  if (resources.length === 0) {
    list.innerHTML = '<div class="col-empty" style="padding:20px 0;">資料はありません</div>';
    return;
  }

  list.innerHTML = resources.map(r => {
    let domain = '';
    try { domain = new URL(r.url).hostname; } catch(e) {}
    const faviconHTML = domain
      ? `<img class="resource-favicon" src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32" alt="" onerror="this.style.display='none'">`
      : '';
    return `
      <div class="resource-card" data-id="${r.id}">
        ${faviconHTML}
        <div class="resource-info">
          <span class="resource-title">${escHtml(r.title)}</span>
          <a class="resource-url" href="${escHtml(r.url)}" target="_blank" rel="noopener noreferrer">${escHtml(r.url)}</a>
        </div>
        <button class="del-btn" data-res-id="${r.id}" title="削除">✕</button>
      </div>
    `;
  }).join('');

  list.querySelectorAll('.del-btn[data-res-id]').forEach(btn => {
    btn.addEventListener('click', () => deleteResource(parseInt(btn.dataset.resId)));
  });
}

// ───────────────────────────────────────────────────
// Backup
// ───────────────────────────────────────────────────
function bindBackupUI() {
  document.getElementById('export-btn').addEventListener('click', exportBackup);
  document.getElementById('import-btn').addEventListener('click', () => {
    document.getElementById('import-file').click();
  });
  document.getElementById('import-file').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        importBackup(JSON.parse(ev.target.result));
      } catch {
        alert('JSONの読み込みに失敗しました。ファイルを確認してください。');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
}

function exportBackup() {
  const data = {
    version: 1,
    exportedAt: new Date().toISOString(),
    tasks, nextId, groupMarkers,
    memos, nextMemoId,
    resources, nextResourceId,
    activeTab
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  a.href     = url;
  a.download = `my-tasks-backup-${date}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importBackup(data) {
  if (!data.tasks || !Array.isArray(data.tasks)) {
    alert('有効なバックアップファイルではありません。');
    return;
  }
  if (!confirm('現在のデータはすべて上書きされます。読み込みますか？')) return;

  tasks          = data.tasks          || [];
  nextId         = data.nextId         || 1;
  groupMarkers   = data.groupMarkers   || [];
  memos          = data.memos          || [];
  nextMemoId     = data.nextMemoId     || 1;
  resources      = data.resources      || [];
  nextResourceId = data.nextResourceId || 1;
  activeTab      = data.activeTab      || 'tasks';

  saveToStorage();
  renderAll();

  // 保存されていたタブへ切り替え
  const btn = document.querySelector(`.tab-btn[data-tab="${activeTab}"]`);
  if (btn) btn.click();
}

// ───────────────────────────────────────────────────
// Utilities
// ───────────────────────────────────────────────────
function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#039;');
}
