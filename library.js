/* =========================================================
   Prompt library: typed prompt entries, import analysis,
   AI selection and insertion into the three task panels.
   ========================================================= */

const LIBRARY_TYPES = {
  normal: '普通提示词',
  quality: '画质提示词',
  string: '画师串',
  other: '其他'
};

const LIBRARY_QUALITY_WORDS = [
  'masterpiece', 'best quality', 'high quality', 'highres', 'ultra detailed', 'extremely detailed',
  '8k', '4k', 'sharp focus', 'detailed', 'intricate', 'absurdres', 'official art', 'finely detailed',
  '画质', '高清', '精细', '细节', '杰作'
];

const libraryUI = {
  search: '',
  type: '',
  category: '',
  sort: 'recent',
  importMode: 'blank',
  importBlocks: [],
  importAnalyses: []
};

function libraryTypeOf(item) {
  if (LIBRARY_TYPES[item?.type]) return item.type;
  const kind = item?.kind;
  return kind === 'quality' ? 'quality' : (kind === 'string' || kind === 'artists') ? 'string' : kind === 'normal' ? 'normal' : 'other';
}

function libraryEntries() {
  return state.promptSnippets.map(item => ({
    ...item,
    type: libraryTypeOf(item),
    category: String(item.category || ''),
    tags: String(item.tags || ''),
    note: String(item.note || '')
  }));
}

function libraryCategories() {
  return [...new Set(libraryEntries().map(item => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
}

function libraryTypeBadge(type) {
  return `<span class="format-badge">${esc(LIBRARY_TYPES[type] || '其他')}</span>`;
}

function renderLibraryView() {
  return `
    <section class="panel">
      <div class="save-toolbar">
        <label class="search-field">${icon('search')}<input id="librarySearchInput" type="search" placeholder="搜索名称 / 内容 / 分类 / 标签…" value="${esc(libraryUI.search)}"></label>
        <select id="libraryTypeFilter">
          <option value="">全部类型</option>
          ${Object.entries(LIBRARY_TYPES).map(([id, name]) => `<option value="${id}" ${libraryUI.type === id ? 'selected' : ''}>${esc(name)}</option>`).join('')}
        </select>
        <select id="libraryCategoryFilter">
          <option value="">全部分类</option>
          ${libraryCategories().map(name => `<option value="${esc(name)}" ${libraryUI.category === name ? 'selected' : ''}>${esc(name)}</option>`).join('')}
        </select>
        <select id="librarySortSelect">
          <option value="recent" ${libraryUI.sort === 'recent' ? 'selected' : ''}>最近添加</option>
          <option value="name" ${libraryUI.sort === 'name' ? 'selected' : ''}>按名称</option>
          <option value="type" ${libraryUI.sort === 'type' ? 'selected' : ''}>按类型</option>
        </select>
      </div>
      <div class="result-summary" id="librarySummary"></div>
      <div class="template-list" id="libraryList"></div>
    </section>
  `;
}

function filteredLibraryEntries() {
  const query = libraryUI.search.trim().toLowerCase();
  let rows = libraryEntries().filter(item => {
    if (libraryUI.type && item.type !== libraryUI.type) return false;
    if (libraryUI.category && item.category !== libraryUI.category) return false;
    if (!query) return true;
    return `${item.name} ${item.content} ${item.category} ${item.tags} ${item.note}`.toLowerCase().includes(query);
  });
  if (libraryUI.sort === 'name') rows.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  else if (libraryUI.sort === 'type') rows.sort((a, b) => libraryTypeOf(a).localeCompare(libraryTypeOf(b)) || b.createdAt - a.createdAt);
  else rows.sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
  return rows;
}

function libraryCardHTML(item) {
  const type = libraryTypeOf(item);
  return `<div class="template-row" data-library-id="${esc(item.id)}">
    <div class="template-info">
      <strong>${esc(item.name)} ${libraryTypeBadge(type)}</strong>
      <span>${esc(item.category || '未分类')}${item.tags ? ` · ${esc(item.tags)}` : ''}</span>
      <small title="${esc(item.content)}">${esc(String(item.content || '').slice(0, 220))}</small>
      ${item.note ? `<small>备注：${esc(item.note)}</small>` : ''}
    </div>
    <div class="template-actions">
      <button class="btn btn-soft btn-sm" type="button" data-library-insert="${esc(item.id)}">${icon('plus')} 插入</button>
      <button class="icon-btn" type="button" data-library-copy="${esc(item.id)}" title="复制内容">${icon('copy')}</button>
      <button class="icon-btn" type="button" data-library-edit="${esc(item.id)}" title="编辑">${icon('edit')}</button>
      <button class="icon-btn" type="button" data-library-delete="${esc(item.id)}" title="删除">${icon('trash')}</button>
    </div>
  </div>`;
}

function renderLibraryList() {
  const list = $('#libraryList');
  if (!list) return;
  const rows = filteredLibraryEntries();
  list.innerHTML = rows.length
    ? rows.map(libraryCardHTML).join('')
    : `<div class="fav-empty">${icon('layers')}<strong>提示词库还是空的</strong><span>新建、导入，或把任务板块内容存入提示词库。</span></div>`;
  const summary = $('#librarySummary');
  if (summary) summary.innerHTML = `共 <strong>${rows.length}</strong> 条提示词`;
}

function applyLibraryEntry(entry, targetType = '') {
  if (!entry) return;
  const type = targetType || libraryTypeOf(entry);
  if (type === 'other') {
    openLibraryTargetChooser(entry.id);
    return;
  }
  const content = String(entry.content || '').trim();
  if (!content) { toast('这条提示词没有内容', 'info'); return; }
  pushPromptUndo();
  if (type === 'string') {
    const items = parseStringItemsText(content);
    if (!items.length) { toast('没有识别到画师串标签', 'error'); return; }
    promptInsertStringItems(items, { silent: true });
  } else {
    promptAppendField(type, content, ', ');
    schedulePromptPersist();
  }
  if (ui.tab === 'prompt') renderContent();
  toast(`已插入「${LIBRARY_TYPES[type]}」板块`, 'success', 2600);
}

function openLibraryTargetChooser(id) {
  const entry = libraryEntries().find(item => item.id === id);
  if (!entry) return;
  const modal = openModal({
    title: '选择插入板块',
    subtitle: '「其他」类型不会自动塞进错误板块',
    titleIcon: 'layers',
    size: 'modal-sm',
    body: `<div class="notice">${icon('info')}<span>这条提示词被归为「其他」，请选择要写入的板块，或先编辑类型。</span></div>
      <div class="ai-template-grid" style="margin-top:10px">
        <button class="ai-template" type="button" data-library-target="normal"><strong>普通提示词</strong><span>人物、动作、服饰、场景等</span></button>
        <button class="ai-template" type="button" data-library-target="quality"><strong>画质提示词</strong><span>画质、清晰度、细节</span></button>
        <button class="ai-template" type="button" data-library-target="string"><strong>画师串</strong><span>按当前格式输出画师标签</span></button>
      </div>`,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>`
  });
  if (!modal) return;
  modal.querySelectorAll('[data-library-target]').forEach(button => {
    button.addEventListener('click', () => {
      closeModal();
      applyLibraryEntry(entry, button.dataset.libraryTarget);
    });
  });
}

function openLibraryEditor(id = '') {
  const entry = id ? state.promptSnippets.find(item => item.id === id) : null;
  const type = entry ? libraryTypeOf(entry) : 'normal';
  const body = `
    <div class="form-grid">
      <div class="field"><label>名称</label><input id="libraryNameInput" type="text" maxlength="64" value="${esc(entry?.name || '')}" placeholder="例如 柔光厚涂画质"></div>
      <div class="field"><label>类型</label><select id="libraryTypeInput">${Object.entries(LIBRARY_TYPES).map(([value, name]) => `<option value="${value}" ${type === value ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></div>
    </div>
    <div class="form-grid">
      <div class="field"><label>分类</label><input id="libraryCategoryInput" type="text" maxlength="32" list="libraryCategoryOptions" value="${esc(entry?.category || '')}" placeholder="例如 厚涂 / 画质"><datalist id="libraryCategoryOptions">${libraryCategories().map(name => `<option value="${esc(name)}"></option>`).join('')}</datalist></div>
      <div class="field"><label>标签（逗号分隔）</label><input id="libraryTagsInput" type="text" maxlength="120" value="${esc(entry?.tags || '')}" placeholder="例如 光影, 细节"></div>
    </div>
    <div class="field"><label>内容</label><textarea id="libraryContentInput" class="import-textarea" style="min-height:170px">${esc(entry?.content || '')}</textarea></div>
    <div class="field"><label>备注</label><textarea id="libraryNoteInput" class="import-textarea" style="min-height:56px">${esc(entry?.note || '')}</textarea></div>
  `;
  const modal = openModal({
    title: entry ? '编辑提示词' : '新建提示词',
    subtitle: '按类型插入任务版面，不确定类型可放入「其他」',
    titleIcon: 'layers',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="librarySaveBtn">${icon('check')} 保存</button>`
  });
  if (!modal) return;
  modal.querySelector('#librarySaveBtn')?.addEventListener('click', () => {
    const name = modal.querySelector('#libraryNameInput')?.value.trim();
    const content = modal.querySelector('#libraryContentInput')?.value.trim();
    if (!name) { toast('请填写名称', 'error'); return; }
    if (!content) { toast('请填写内容', 'error'); return; }
    const data = {
      name,
      type: modal.querySelector('#libraryTypeInput')?.value || 'other',
      content,
      category: modal.querySelector('#libraryCategoryInput')?.value.trim() || '',
      tags: modal.querySelector('#libraryTagsInput')?.value.trim() || '',
      note: modal.querySelector('#libraryNoteInput')?.value.trim() || '',
      updatedAt: Date.now()
    };
    data.kind = data.type;
    if (entry) Object.assign(entry, data);
    else state.promptSnippets.unshift({ id: uid('snip'), ...data, createdAt: Date.now() });
    persist();
    closeModal();
    renderAll();
    toast(entry ? '提示词已更新' : '提示词已加入库', 'success');
  });
}

function deleteLibraryEntry(id) {
  const entry = libraryEntries().find(item => item.id === id);
  if (!entry) return;
  showConfirm({
    title: '删除这条提示词？',
    text: `「${entry.name}」会从提示词库移除，此操作不可恢复。`,
    confirmText: '删除',
    onConfirm: () => {
      state.promptSnippets = state.promptSnippets.filter(item => item.id !== id);
      persist();
      renderAll();
      toast('提示词已删除', 'success');
    }
  });
}

function openPromptLibrary() {
  ui.tab = 'library';
  renderAll();
}

/* -------------------------
   Import & classification
   ------------------------- */
function splitLibraryBlocks(text, mode = 'blank') {
  const raw = String(text || '').trim();
  if (!raw) return [];
  if (mode === 'single') return [raw];
  if (mode === 'line') return raw.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  return raw.split(/\n\s*\n+/).map(block => block.trim()).filter(Boolean);
}

function classifyLibraryText(text) {
  const value = String(text || '');
  if (/(\d+(?:\.\d+)?\s*::|artist\s*[:：])/i.test(value)) return 'string';
  const lower = value.toLowerCase();
  if (LIBRARY_QUALITY_WORDS.some(word => lower.includes(word))) return 'quality';
  if (/[,，]/.test(value)) return 'normal';
  return 'other';
}

function libraryImportName(text, index) {
  const first = String(text || '').split(/\r?\n/)[0].trim();
  return (first || `导入提示词 ${index + 1}`).slice(0, 64);
}

function analyzeLibraryBlocks(blocks) {
  return blocks.map((content, index) => {
    const type = classifyLibraryText(content);
    return {
      content,
      type,
      name: libraryImportName(content, index),
      category: LIBRARY_TYPES[type] || '其他',
      tags: ''
    };
  });
}

function libraryImportPreviewHTML() {
  if (!libraryUI.importAnalyses.length) return '<div class="hint">还没有分析结果。</div>';
  return libraryUI.importAnalyses.map((item, index) => `
    <div class="import-block" data-library-import-index="${index}">
      <div class="form-grid">
        <div class="field"><label>名称</label><input type="text" data-library-import-name value="${esc(item.name)}" maxlength="64"></div>
        <div class="field"><label>类型</label><select data-library-import-type>${Object.entries(LIBRARY_TYPES).map(([value, name]) => `<option value="${value}" ${item.type === value ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></div>
      </div>
      <div class="form-grid">
        <div class="field"><label>分类</label><input type="text" data-library-import-category value="${esc(item.category)}" maxlength="32"></div>
        <div class="field"><label>标签</label><input type="text" data-library-import-tags value="${esc(item.tags || '')}" maxlength="120"></div>
      </div>
      <div class="hint" style="white-space:pre-wrap;max-height:96px;overflow:auto">${esc(item.content)}</div>
    </div>
  `).join('');
}

function openLibraryImport() {
  libraryUI.importBlocks = [];
  libraryUI.importAnalyses = [];
  const body = `
    <div class="field">
      <label>粘贴提示词 / 多段用空行分隔</label>
      <textarea id="libraryImportText" class="import-textarea" style="min-height:150px" placeholder="masterpiece, best quality, 1girl, ..."></textarea>
    </div>
    <div class="save-toolbar">
      <label class="btn btn-ghost btn-sm">${icon('upload')} 上传文本<input id="libraryImportFile" type="file" accept=".txt,.csv,.json,text/plain" hidden></label>
      <label class="mini-field">分段方式<select id="libraryImportMode"><option value="blank">空行分段</option><option value="line">逐行一条</option><option value="single">整段一条</option></select></label>
      <button class="btn btn-soft btn-sm" type="button" id="libraryAnalyzeBtn">${icon('search')} 分析并分类</button>
      <button class="btn btn-ghost btn-sm" type="button" id="libraryAiClassifyBtn">${icon('spark')} AI 分类</button>
    </div>
    <div id="libraryImportPreview" class="import-preview">${libraryImportPreviewHTML()}</div>
    <div class="hint">分析结果会先预览；类型可手动修改，确认后才会写入提示词库。</div>
  `;
  const modal = openModal({
    title: '导入提示词',
    subtitle: '先分析类型，确认后加入提示词库',
    titleIcon: 'upload',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="libraryImportConfirmBtn">${icon('check')} 确认加入提示词库</button>`
  });
  if (!modal) return;
  const textarea = modal.querySelector('#libraryImportText');
  const preview = modal.querySelector('#libraryImportPreview');
  const modeSelect = modal.querySelector('#libraryImportMode');
  const analyze = () => {
    libraryUI.importBlocks = splitLibraryBlocks(textarea.value, modeSelect.value);
    libraryUI.importAnalyses = analyzeLibraryBlocks(libraryUI.importBlocks);
    preview.innerHTML = libraryImportPreviewHTML();
  };
  modal.querySelector('#libraryImportFile')?.addEventListener('change', event => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      textarea.value = String(reader.result || '');
      analyze();
    };
    reader.readAsText(file);
    event.target.value = '';
  });
  modal.querySelector('#libraryAnalyzeBtn')?.addEventListener('click', analyze);
  modal.querySelector('#libraryAiClassifyBtn')?.addEventListener('click', async () => {
    if (!aiConfigReady()) { toast('请先在 AI 设置中配置基础地址和模型', 'info'); return; }
    const blocks = splitLibraryBlocks(textarea.value, modeSelect.value);
    if (!blocks.length) { toast('还没有可分类的内容', 'info'); return; }
    const button = modal.querySelector('#libraryAiClassifyBtn');
    button.disabled = true;
    try {
      const data = await taskAiJson('请把下面的每条提示词分类为 normal、quality、string、other 之一。只返回 JSON 对象：{"types":["normal","quality"]}，types 的顺序与输入一致。\n\n' + JSON.stringify(blocks));
      const types = Array.isArray(data.types) ? data.types : (Array.isArray(data) ? data : []);
      libraryUI.importAnalyses = blocks.map((content, index) => {
        const raw = String(types[index] || '').toLowerCase();
        const type = LIBRARY_TYPES[raw] ? raw : classifyLibraryText(content);
        return {
          content,
          type,
          name: libraryImportName(content, index),
          category: LIBRARY_TYPES[type] || '其他',
          tags: ''
        };
      });
      preview.innerHTML = libraryImportPreviewHTML();
      toast('AI 分类完成，可手动调整后导入', 'success');
    } catch (err) {
      libraryUI.importAnalyses = analyzeLibraryBlocks(blocks);
      preview.innerHTML = libraryImportPreviewHTML();
      toast(`AI 分类失败，已回退本地规则：${err.message}`, 'info', 4200);
    } finally {
      button.disabled = false;
    }
  });
  modal.querySelector('#libraryImportConfirmBtn')?.addEventListener('click', () => {
    if (!libraryUI.importAnalyses.length) { toast('请先分析内容', 'info'); return; }
    let added = 0;
    preview.querySelectorAll('[data-library-import-index]').forEach(row => {
      const index = Number(row.dataset.libraryImportIndex);
      const source = libraryUI.importAnalyses[index];
      if (!source) return;
      const name = row.querySelector('[data-library-import-name]')?.value.trim() || source.name;
      const type = row.querySelector('[data-library-import-type]')?.value || source.type;
      const category = row.querySelector('[data-library-import-category]')?.value.trim() || '';
      const tags = row.querySelector('[data-library-import-tags]')?.value.trim() || '';
      state.promptSnippets.unshift({
        id: uid('snip'),
        name: name.slice(0, 64),
        type,
        kind: type,
        content: source.content,
        category: category.slice(0, 32),
        tags: tags.slice(0, 120),
        note: '',
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
      added++;
    });
    persist();
    closeModal();
    renderAll();
    toast(`已加入 ${added} 条提示词`, 'success');
  });
}

/* -------------------------
   AI selection
   ------------------------- */
function libraryAiSelectionIds(data) {
  const ids = new Set();
  for (const type of ['normal', 'quality', 'string']) {
    const list = Array.isArray(data?.[type]) ? data[type] : [];
    for (const item of list) {
      const id = typeof item === 'string' ? item : (item?.id || item?.name || '');
      if (id) ids.add(String(id));
    }
  }
  return ids;
}

async function openLibraryAiPicker() {
  if (!aiConfigReady()) { toast('请先在 AI 设置中配置基础地址和模型', 'info'); return; }
  const entries = libraryEntries();
  if (!entries.length) { toast('提示词库还是空的', 'info'); return; }
  const draft = promptDraft();
  const payload = entries.slice(0, 80).map(item => ({
    id: item.id,
    name: item.name,
    type: libraryTypeOf(item),
    category: item.category,
    tags: item.tags,
    note: item.note,
    content: String(item.content || '').slice(0, 260)
  }));
  const prompt = `你是提示词库选词助手。根据当前任务版面，从提示词库中挑选最合适的条目。\n当前画师串：${draft.string}\n当前普通提示词：${draft.normal}\n当前画质提示词：${draft.quality}\n提示词库：${JSON.stringify(payload)}\n只返回 JSON：{"normal":["id"],"quality":["id"],"string":["id"]}。不要选择 type 为 other 的条目，不要编造 id。`;
  let selected = [];
  try {
    const data = await taskAiJson(prompt);
    const ids = libraryAiSelectionIds(data);
    selected = entries.filter(item => ids.has(item.id) && libraryTypeOf(item) !== 'other');
  } catch (err) {
    toast(`AI 选提示词失败：${err.message}`, 'error', 4600);
    return;
  }
  if (!selected.length) { toast('AI 没有选出可用条目', 'info'); return; }
  const body = `
    <div class="notice">${icon('info')}<span>AI 选出 ${selected.length} 条。确认后会按类型写入对应板块，不会写入「其他」。</span></div>
    <div class="template-list" style="margin-top:10px">${selected.map(item => `
      <div class="template-row">
        <div class="template-info">
          <strong>${esc(item.name)} ${libraryTypeBadge(libraryTypeOf(item))}</strong>
          <span>${esc(item.category || '未分类')}${item.tags ? ` · ${esc(item.tags)}` : ''}</span>
          <small title="${esc(item.content)}">${esc(String(item.content || '').slice(0, 180))}</small>
        </div>
      </div>
    `).join('')}</div>
  `;
  const modal = openModal({
    title: 'AI 选提示词预览',
    subtitle: '确认后按类型填入任务板块',
    titleIcon: 'spark',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="libraryAiApplyBtn">${icon('check')} 确认填入</button>`
  });
  if (!modal) return;
  modal.querySelector('#libraryAiApplyBtn')?.addEventListener('click', () => {
    for (const item of selected) applyLibraryEntry(item, libraryTypeOf(item));
    closeModal();
    ui.tab = 'prompt';
    schedulePromptPersist(true);
    renderAll();
    toast(`已按类型填入 ${selected.length} 条提示词`, 'success', 3600);
  });
}

/* -------------------------
   Events
   ------------------------- */
function onLibraryClick(event) {
  const target = event.target;
  const action = target.closest('[data-action]')?.dataset.action;
  if (action === 'open-prompt-library') {
    event.preventDefault();
    openPromptLibrary();
    return;
  }
  if (action === 'library-new') {
    event.preventDefault();
    openLibraryEditor();
    return;
  }
  if (action === 'library-import') {
    event.preventDefault();
    openLibraryImport();
    return;
  }
  if (action === 'library-ai-pick') {
    event.preventDefault();
    openLibraryAiPicker();
    return;
  }
  const insert = target.closest('[data-library-insert]');
  if (insert) {
    event.preventDefault();
    const entry = libraryEntries().find(item => item.id === insert.dataset.libraryInsert);
    if (entry) applyLibraryEntry(entry);
    return;
  }
  const copy = target.closest('[data-library-copy]');
  if (copy) {
    event.preventDefault();
    const entry = libraryEntries().find(item => item.id === copy.dataset.libraryCopy);
    if (entry) copyText(entry.content, '提示词内容已复制');
    return;
  }
  const edit = target.closest('[data-library-edit]');
  if (edit) {
    event.preventDefault();
    openLibraryEditor(edit.dataset.libraryEdit);
    return;
  }
  const del = target.closest('[data-library-delete]');
  if (del) {
    event.preventDefault();
    deleteLibraryEntry(del.dataset.libraryDelete);
  }
}

function onLibraryInput(event) {
  if (event.target.id === 'librarySearchInput') {
    libraryUI.search = event.target.value;
    renderLibraryList();
  }
}

function onLibraryChange(event) {
  if (event.target.id === 'libraryTypeFilter') {
    libraryUI.type = event.target.value;
    renderLibraryList();
  } else if (event.target.id === 'libraryCategoryFilter') {
    libraryUI.category = event.target.value;
    renderLibraryList();
  } else if (event.target.id === 'librarySortSelect') {
    libraryUI.sort = event.target.value;
    renderLibraryList();
  }
}

document.addEventListener('click', onLibraryClick);
document.addEventListener('input', onLibraryInput);
document.addEventListener('change', onLibraryChange);


