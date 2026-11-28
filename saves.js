/* =========================================================
   Save modules & attachments
   ========================================================= */

const saveUI = {
  search: '',
  categoryId: 'all',
  tag: '',
  sort: 'recent',
  attachmentReplaceId: null
};

function saveCategoryName(id) {
  return state.saveCategories.find(cat => cat.id === id)?.name || '未分类';
}
function saveRecordCategories(record) {
  return (record.categories || []).map(saveCategoryName).filter(Boolean);
}
function saveRecordAttachments(record) {
  return (record.attachments || []).filter(att => att && att.url);
}
function filteredSaveModules() {
  const q = saveUI.search.trim().toLowerCase();
  const tag = saveUI.tag.trim().toLowerCase();
  let list = state.saveModules.filter(record => {
    if (saveUI.categoryId !== 'all' && !(record.categories || []).includes(saveUI.categoryId)) return false;
    if (tag && !String(record.tags || '').toLowerCase().includes(tag)) return false;
    if (!q) return true;
    return `${record.title} ${record.normal} ${record.string} ${record.quality} ${record.note} ${record.tags}`.toLowerCase().includes(q);
  });
  if (saveUI.sort === 'title') list = list.slice().sort((a, b) => a.title.localeCompare(b.title, 'zh-Hans-CN'));
  else list = list.slice().sort((a, b) => b.createdAt - a.createdAt);
  return list;
}
function attachmentThumbHTML(attachment) {
  return `<div class="attachment-thumb" data-attachment-id="${esc(attachment.id)}">
    <img src="${esc(attachment.thumb || attachment.url)}" alt="${esc(attachment.name)}" loading="lazy" referrerpolicy="no-referrer">
    <div class="attachment-thumb-actions">
      <button type="button" class="attach-mini" data-attachment-enlarge="${esc(attachment.id)}" title="放大">${icon('eye')}</button>
      <button type="button" class="attach-mini" data-attachment-copy="${esc(attachment.id)}" title="复制链接">${icon('copy')}</button>
      <button type="button" class="attach-mini" data-attachment-replace="${esc(attachment.id)}" title="替换">${icon('upload')}</button>
      <button type="button" class="attach-mini danger" data-attachment-delete="${esc(attachment.id)}" title="删除">${icon('trash')}</button>
    </div>
  </div>`;
}
function renderAttachmentPanel() {
  return `<section class="panel attachment-panel">
    <div class="saves-section-head">
      <div><div class="eyebrow">Attachments</div><h2>${icon('image')} 附件 / 例图</h2></div>
      <div class="saves-actions">
        <button class="btn btn-soft btn-sm" type="button" data-save-action="upload-attachment">${icon('upload')} 上传</button>
        <div class="attachment-url-add"><input id="attachmentUrlInput" type="url" placeholder="粘贴图片链接"><button class="btn btn-ghost btn-sm" type="button" data-save-action="add-attachment-url">${icon('link')} 添加</button></div>
      </div>
    </div>
    <p class="hint">附件独立保存，不会混入提示词文本；可关联到保存模块记录。</p>
    <div class="attachment-strip">
      ${state.attachments.length ? state.attachments.map(attachment => attachmentThumbHTML(attachment)).join('') : `<div class="fav-empty" style="min-height:120px">${icon('image')}<strong>还没有附件</strong><span>上传本地图片或粘贴图片链接。</span></div>`}
    </div>
  </section>`;
}
function saveRecordCard(record) {
  const attachments = saveRecordAttachments(record);
  const cats = saveRecordCategories(record);
  const cover = record.coverUrl || attachments[0]?.url || '';
  const coverSource = record.coverSource === 'user' ? '用户跑图 / 例图' : record.coverSource === 'local' ? '本地上传' : record.coverSource === 'artist' ? '画师作品' : '';
  const excerpt = [record.string, record.normal, record.quality].filter(Boolean).join(' / ').slice(0, 150);
  return `<article class="save-card">
    ${cover ? `<div class="save-card-cover"><img src="${esc(cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">${coverSource ? `<span>${esc(coverSource)}</span>` : ''}</div>` : ''}
    <div class="save-card-main">
      <div class="save-card-head"><h3>${esc(record.title)}</h3><span class="format-badge">${esc(getFormatById(record.formatId)?.name || '格式')}</span></div>
      <p class="save-card-excerpt" title="${esc(excerpt)}">${esc(excerpt || '空记录')}</p>
      <div class="save-card-meta">${cats.length ? cats.map(name => `<span class="cat-chip">${esc(name)}</span>`).join('') : '<span class="cat-chip muted">未分类</span>'}${record.tags ? `<span class="save-tags">${esc(record.tags)}</span>` : ''}<span class="hint">${esc(formatDate(record.createdAt))}</span></div>
      ${attachments.length ? `<div class="save-card-thumbs">${attachments.slice(0, 4).map(att => `<img src="${esc(att.thumb || att.url)}" alt="${esc(att.name)}" loading="lazy" referrerpolicy="no-referrer" data-save-attachment-open="${esc(att.id)}">`).join('')}${attachments.length > 4 ? `<span class="save-more">+${attachments.length - 4}</span>` : ''}</div>` : ''}
    </div>
    <div class="save-card-actions">
      <button class="btn btn-primary btn-sm" type="button" data-save-load="${esc(record.id)}">${icon('upload')} 载入</button>
      <button class="icon-btn" type="button" data-save-copy="${esc(record.id)}" title="复制完整提示词">${icon('copy')}</button>
      <button class="icon-btn" type="button" data-save-duplicate="${esc(record.id)}" title="复制记录">${icon('layers')}</button>
      <button class="icon-btn" type="button" data-save-edit="${esc(record.id)}" title="编辑">${icon('edit')}</button>
      <button class="icon-btn" type="button" data-save-delete="${esc(record.id)}" title="删除">${icon('trash')}</button>
    </div>
  </article>`;
}
function renderSavesView() {
  const records = filteredSaveModules();
  const categoryOptions = `<option value="all">全部分类</option>` + state.saveCategories.map(cat =>
    `<option value="${esc(cat.id)}" ${saveUI.categoryId === cat.id ? 'selected' : ''}>${esc(cat.name)}</option>`
  ).join('');
  return `
    <div class="saves-layout">
      ${renderAttachmentPanel()}
      <section class="panel save-records-panel">
        <div class="save-toolbar">
          <label class="search-field">${icon('search')}<input id="saveSearchInput" type="search" value="${esc(saveUI.search)}" placeholder="搜索标题 / 提示词 / 备注…"></label>
          <select id="saveCategoryFilter">${categoryOptions}</select>
          <input id="saveTagFilter" type="search" value="${esc(saveUI.tag)}" placeholder="标签筛选">
          <select id="saveSortSelect"><option value="recent" ${saveUI.sort === 'recent' ? 'selected' : ''}>最近保存</option><option value="title" ${saveUI.sort === 'title' ? 'selected' : ''}>按标题</option></select>
          <button class="btn btn-primary btn-sm" type="button" data-save-action="new-record">${icon('plus')} 新建保存</button>
        </div>
        <div class="save-category-bar">
          ${state.saveCategories.map(cat => `<span class="cat-chip">${esc(cat.name)}<button type="button" data-save-category-rename="${esc(cat.id)}" class="chip-mini">${icon('edit')}</button><button type="button" data-save-category-delete="${esc(cat.id)}" class="chip-mini">${icon('close')}</button></span>`).join('')}
          <button class="link-btn" type="button" data-save-action="new-category">${icon('plus')} 新建保存分类</button>
        </div>
        <div class="save-list">
          ${records.length ? records.map(saveRecordCard).join('') : `<div class="fav-empty" style="min-height:240px">${icon('download')}<strong>还没有保存模块</strong><span>把当前任务提示词保存下来，之后可以一键载入。</span></div>`}
        </div>
      </section>
    </div>
  `;
}

function openSaveCategoryModal(id = '') {
  const category = id ? state.saveCategories.find(cat => cat.id === id) : null;
  const modal = openModal({
    title: category ? '重命名保存分类' : '新建保存分类',
    titleIcon: 'folder',
    size: 'modal-sm',
    body: `<div class="field"><label>分类名称</label><input id="saveCategoryName" type="text" maxlength="28" value="${esc(category?.name || '')}" placeholder="例如 厚涂跑图"></div>`,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="saveSaveCategoryBtn">${icon('check')} 保存</button>`
  });
  if (!modal) return;
  modal.querySelector('#saveSaveCategoryBtn')?.addEventListener('click', () => {
    const name = modal.querySelector('#saveCategoryName')?.value.trim();
    if (!name) { toast('请填写分类名称', 'error'); return; }
    if (state.saveCategories.some(cat => cat.name === name && cat.id !== category?.id)) { toast('分类已存在', 'info'); return; }
    if (category) category.name = name;
    else state.saveCategories.push({ id: uid('scat'), name, createdAt: Date.now() });
    persist();
    closeModal();
    if (ui.tab === 'saves') renderAll();
    toast(category ? '分类已更新' : '分类已新建', 'success');
  });
}
function deleteSaveCategory(id) {
  const category = state.saveCategories.find(cat => cat.id === id);
  if (!category) return;
  showConfirm({
    title: '删除保存分类？',
    text: `「${category.name}」会从保存模块的分类中移除，记录本身不会删除。`,
    confirmText: '删除分类',
    onConfirm: () => {
      state.saveCategories = state.saveCategories.filter(cat => cat.id !== id);
      state.saveModules.forEach(record => {
        record.categories = record.categories.filter(catId => catId !== id);
      });
      if (saveUI.categoryId === id) saveUI.categoryId = 'all';
      persist();
      renderAll();
      toast('保存分类已删除', 'success');
    }
  });
}

function saveEditorAttachments(selected = []) {
  return `<div class="save-attachment-editor" id="saveAttachmentEditor">
    ${state.attachments.length ? state.attachments.map(att => `<label class="save-attachment-option"><input type="checkbox" value="${esc(att.id)}" ${selected.some(item => item.id === att.id) ? 'checked' : ''}><img src="${esc(att.thumb || att.url)}" alt="">${esc(att.name)}</label>`).join('') : '<div class="hint">附件库为空，可以在下方上传或添加链接。</div>'}
  </div>`;
}
function presetSaveFromPrompt() {
  const draft = promptDraft();
  return {
    title: `任务保存 ${formatDate()}`,
    normal: draft.normal,
    string: draft.string,
    quality: draft.quality,
    formatId: state.currentFormatId,
    note: '',
    tags: '',
    categories: [],
    attachments: []
  };
}
function openSaveEditor(record = null, fromCurrent = false) {
  const source = record || (fromCurrent ? presetSaveFromPrompt() : {
    title: '', normal: '', string: '', quality: '',
    formatId: state.currentFormatId, note: '', tags: '', categories: [], attachments: []
  });
  const categoryChecks = state.saveCategories.map(cat => `<label class="cat-choice"><input type="checkbox" value="${esc(cat.id)}" ${source.categories?.includes(cat.id) ? 'checked' : ''}><span>${esc(cat.name)}</span></label>`).join('');
  const body = `
    <div class="form-grid">
      <div class="field"><label>标题</label><input id="saveTitle" type="text" maxlength="80" value="${esc(source.title)}"></div>
      <div class="field"><label>标签（逗号分隔）</label><input id="saveTags" type="text" maxlength="160" value="${esc(source.tags)}"></div>
    </div>
    <div class="field"><label>格式</label><select id="saveFormat">${state.formats.map(format => `<option value="${esc(format.id)}" ${format.id === source.formatId ? 'selected' : ''}>${esc(format.name)}</option>`).join('')}</select></div>
    <div class="field"><label>画师串</label><textarea id="saveString" class="import-textarea">${esc(source.string)}</textarea></div>
    <div class="field"><label>普通提示词</label><textarea id="saveNormal" class="import-textarea">${esc(source.normal)}</textarea></div>
    <div class="field"><label>画质提示词</label><textarea id="saveQuality" class="import-textarea">${esc(source.quality)}</textarea></div>
    <div class="field"><label>备注</label><textarea id="saveNote" class="import-textarea" style="min-height:60px">${esc(source.note)}</textarea></div>
    <div class="field"><label>分类</label><div class="cat-choice-grid" id="saveCategoryChecks">${categoryChecks || '<span class="hint">还没有保存分类</span>'}</div><div class="inline-category-add"><input id="newSaveCategoryInput" type="text" maxlength="28" placeholder="新建保存分类"><button class="btn btn-ghost btn-sm" type="button" id="addSaveCategoryInline">${icon('plus')} 添加</button></div></div>
    <div class="field"><label>关联附件 / 例图</label>${saveEditorAttachments(source.attachments || [])}<div class="hint">在「附件 / 例图」模块上传或添加链接后，这里可勾选关联。</div></div>
  `;
  const modal = openModal({
    title: record ? '编辑保存模块' : '保存任务提示词',
    subtitle: '独立保存完整跑图记录，不影响画师串收藏',
    titleIcon: 'download',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="saveModuleBtn">${icon('check')} ${record ? '保存修改' : '保存记录'}</button>`
  });
  if (!modal) return;
  modal.querySelector('#addSaveCategoryInline')?.addEventListener('click', () => {
    const input = modal.querySelector('#newSaveCategoryInput');
    const name = input?.value.trim();
    if (!name) { input?.focus(); return; }
    let category = state.saveCategories.find(cat => cat.name === name);
    if (!category) {
      category = { id: uid('scat'), name, createdAt: Date.now() };
      state.saveCategories.push(category);
      persist();
    }
    const container = modal.querySelector('#saveCategoryChecks');
    if (container && !container.querySelector(`input[value="${category.id}"]`)) {
      container.querySelector('.hint')?.remove();
      container.insertAdjacentHTML('beforeend', `<label class="cat-choice"><input type="checkbox" value="${esc(category.id)}" checked><span>${esc(category.name)}</span></label>`);
    }
    if (input) input.value = '';
  });
  modal.querySelector('#saveModuleBtn')?.addEventListener('click', () => {
    const title = modal.querySelector('#saveTitle')?.value.trim() || `任务保存 ${formatTime()}`;
    const categories = [...modal.querySelectorAll('#saveCategoryChecks input:checked')].map(input => input.value);
    const attachments = [...modal.querySelectorAll('#saveAttachmentEditor input:checked')].map(input => {
      const att = state.attachments.find(item => item.id === input.value);
      return att ? { id: att.id, name: att.name, url: att.url, thumb: att.thumb } : null;
    }).filter(Boolean);
    const data = {
      title,
      normal: modal.querySelector('#saveNormal')?.value || '',
      string: modal.querySelector('#saveString')?.value || '',
      quality: modal.querySelector('#saveQuality')?.value || '',
      formatId: modal.querySelector('#saveFormat')?.value || state.currentFormatId,
      note: modal.querySelector('#saveNote')?.value || '',
      tags: modal.querySelector('#saveTags')?.value || '',
      categories,
      attachments,
      coverUrl: attachments[0]?.url || record?.coverUrl || '',
      coverSource: attachments.length ? 'user' : (record?.coverSource || '')
    };
    if (record) Object.assign(record, data);
    else state.saveModules.unshift({ id: uid('save'), ...data, createdAt: Date.now() });
    persist();
    closeModal();
    ui.tab = 'saves';
    renderAll();
    toast(record ? '保存模块已更新' : '任务提示词已保存', 'success');
  });
}
function loadSaveRecord(id) {
  const record = state.saveModules.find(item => item.id === id);
  if (!record) return;
  const draft = promptDraft();
  pushPromptUndo();
  draft.string = record.string || '';
  draft.normal = record.normal || '';
  draft.quality = record.quality || '';
  if (state.formats.some(format => format.id === record.formatId)) state.currentFormatId = record.formatId;
  schedulePromptPersist(true);
  ui.tab = 'prompt';
  renderAll();
  toast(`已载入「${record.title}」`, 'success', 3200);
}
function copySaveRecord(id) {
  const record = state.saveModules.find(item => item.id === id);
  if (!record) return;
  const format = getFormatById(record.formatId);
  const stringOutputText = record.string
    ? formatItemsForFormat(parseStringItemsText(record.string), format)
    : '';
  copyText([stringOutputText, record.normal, record.quality].filter(Boolean).join('\n\n'), '保存模块提示词已复制');
}
function openAttachmentPreview(attachment) {
  if (!attachment) return;
  openModal({
    title: attachment.name || '附件预览',
    titleIcon: 'image',
    size: 'modal-lg',
    body: `<div class="ai-preview-large"><img src="${esc(attachment.url)}" alt="${esc(attachment.name)}" referrerpolicy="no-referrer"></div>`,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">关闭</button>`
  });
}
function addAttachmentFromUrl() {
  const input = $('#attachmentUrlInput');
  const url = safeImageUrl(input?.value || '');
  if (!url) { toast('请输入有效的 http(s) 图片链接', 'error'); input?.focus(); return; }
  state.attachments.unshift({
    id: uid('att'),
    name: url.split('/').pop()?.slice(0, 60) || '链接附件',
    url,
    thumb: url,
    linkedType: '',
    linkedId: '',
    createdAt: Date.now()
  });
  persist();
  renderAll();
  toast('附件已添加', 'success');
}
function addAttachmentFromFile() {
  pickImage(dataUrl => {
    const attachment = {
      id: uid('att'),
      name: `本地例图 ${state.attachments.length + 1}`,
      url: dataUrl,
      thumb: dataUrl,
      linkedType: '',
      linkedId: '',
      createdAt: Date.now()
    };
    if (saveUI.attachmentReplaceId) {
      const existing = state.attachments.find(item => item.id === saveUI.attachmentReplaceId);
      if (existing) Object.assign(existing, { url: dataUrl, thumb: dataUrl });
      saveUI.attachmentReplaceId = null;
    } else {
      state.attachments.unshift(attachment);
    }
    persist();
    renderAll();
    toast('附件已保存', 'success');
  });
}
function deleteAttachment(id) {
  const attachment = state.attachments.find(item => item.id === id);
  if (!attachment) return;
  showConfirm({
    title: '删除附件？',
    text: '只会从附件库移除；已保存记录中的副本不会删除。',
    confirmText: '删除附件',
    onConfirm: () => {
      state.attachments = state.attachments.filter(item => item.id !== id);
      persist();
      renderAll();
      toast('附件已删除', 'success');
    }
  });
}
function onSavesClick(event) {
  const target = event.target;
  if (target.closest('[data-save-action="new-record"]')) {
    event.preventDefault();
    openSaveEditor(null, false);
    return;
  }
  if (target.closest('[data-save-action="new-category"]')) {
    event.preventDefault();
    openSaveCategoryModal();
    return;
  }
  if (target.closest('[data-save-action="upload-attachment"]')) {
    event.preventDefault();
    saveUI.attachmentReplaceId = null;
    addAttachmentFromFile();
    return;
  }
  if (target.closest('[data-save-action="add-attachment-url"]')) {
    event.preventDefault();
    addAttachmentFromUrl();
    return;
  }
  if (target.closest('[data-action="open-save-current"]')) {
    event.preventDefault();
    openSaveEditor(null, true);
    return;
  }
  const load = target.closest('[data-save-load]');
  if (load) { event.preventDefault(); loadSaveRecord(load.dataset.saveLoad); return; }
  const copy = target.closest('[data-save-copy]');
  if (copy) { event.preventDefault(); copySaveRecord(copy.dataset.saveCopy); return; }
  const duplicate = target.closest('[data-save-duplicate]');
  if (duplicate) {
    event.preventDefault();
    const record = state.saveModules.find(item => item.id === duplicate.dataset.saveDuplicate);
    if (record) {
      state.saveModules.unshift({
        ...record,
        id: uid('save'),
        title: `${record.title} 副本`,
        createdAt: Date.now()
      });
      persist();
      renderAll();
      toast('保存记录已复制', 'success');
    }
    return;
  }
  const edit = target.closest('[data-save-edit]');
  if (edit) {
    event.preventDefault();
    const record = state.saveModules.find(item => item.id === edit.dataset.saveEdit);
    if (record) openSaveEditor(record);
    return;
  }
  const del = target.closest('[data-save-delete]');
  if (del) {
    event.preventDefault();
    const record = state.saveModules.find(item => item.id === del.dataset.saveDelete);
    if (!record) return;
    showConfirm({
      title: '删除保存模块？', text: `「${record.title}」将从本机移除。`, confirmText: '删除记录',
      onConfirm: () => {
        state.saveModules = state.saveModules.filter(item => item.id !== record.id);
        persist();
        renderAll();
        toast('保存记录已删除', 'success');
      }
    });
    return;
  }
  const renameCat = target.closest('[data-save-category-rename]');
  if (renameCat) { event.preventDefault(); openSaveCategoryModal(renameCat.dataset.saveCategoryRename); return; }
  const delCat = target.closest('[data-save-category-delete]');
  if (delCat) { event.preventDefault(); deleteSaveCategory(delCat.dataset.saveCategoryDelete); return; }
  const attachmentDelete = target.closest('[data-attachment-delete]');
  if (attachmentDelete) { event.preventDefault(); deleteAttachment(attachmentDelete.dataset.attachmentDelete); return; }
  const attachmentReplace = target.closest('[data-attachment-replace]');
  if (attachmentReplace) {
    event.preventDefault();
    saveUI.attachmentReplaceId = attachmentReplace.dataset.attachmentReplace;
    addAttachmentFromFile();
    return;
  }
  const attachmentCopy = target.closest('[data-attachment-copy]');
  if (attachmentCopy) {
    event.preventDefault();
    const att = state.attachments.find(item => item.id === attachmentCopy.dataset.attachmentCopy);
    if (att) copyText(att.url, '附件链接已复制');
    return;
  }
  const attachmentEnlarge = target.closest('[data-attachment-enlarge]');
  if (attachmentEnlarge) {
    event.preventDefault();
    openAttachmentPreview(state.attachments.find(item => item.id === attachmentEnlarge.dataset.attachmentEnlarge));
    return;
  }
  const recordAttachment = target.closest('[data-save-attachment-open]');
  if (recordAttachment) {
    event.preventDefault();
    let found = state.attachments.find(item => item.id === recordAttachment.dataset.saveAttachmentOpen);
    if (!found) {
      for (const record of state.saveModules) {
        found = (record.attachments || []).find(item => item.id === recordAttachment.dataset.saveAttachmentOpen);
        if (found) break;
      }
    }
    openAttachmentPreview(found);
  }
}
function onSavesInput(event) {
  if (event.target.id === 'saveSearchInput') { saveUI.search = event.target.value; renderSavesOnlyList(); return; }
  if (event.target.id === 'saveTagFilter') { saveUI.tag = event.target.value; renderSavesOnlyList(); return; }
}
function renderSavesOnlyList() {
  if (ui.tab !== 'saves') return;
  const list = document.querySelector('.save-list');
  if (!list) return;
  const records = filteredSaveModules();
  list.innerHTML = records.length ? records.map(saveRecordCard).join('') : `<div class="fav-empty" style="min-height:240px">${icon('download')}<strong>没有匹配的保存模块</strong><span>调整搜索或筛选条件。</span></div>`;
}
function onSavesChange(event) {
  if (event.target.id === 'saveCategoryFilter') { saveUI.categoryId = event.target.value; renderSavesOnlyList(); return; }
  if (event.target.id === 'saveSortSelect') { saveUI.sort = event.target.value; renderSavesOnlyList(); }
}
document.addEventListener('click', onSavesClick);
document.addEventListener('input', onSavesInput);
document.addEventListener('change', onSavesChange);
