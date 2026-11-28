/* =========================================================
   Prompt composer: four modules, templates, undo/redo
   ========================================================= */

const PROMPT_MODULES = {
  string: { name: '画师串板块', icon: 'layers', desc: '按当前格式输出的组合画师串' },
  normal: { name: '普通提示词', icon: 'edit', desc: '人物、动作、服饰、场景、画风等' },
  quality: { name: '画质提示词', icon: 'spark', desc: '画质、清晰度、细节与成片风格' }
};
let promptPersistTimer = null;
let promptLastInputAt = 0;

function promptDraft() {
  if (!state.promptDraft) state.promptDraft = defaultPromptDraft();
  return state.promptDraft;
}
function promptSnapshot() {
  return JSON.stringify({
    string: promptDraft().string,
    normal: promptDraft().normal,
    quality: promptDraft().quality,
    order: promptDraft().order,
    enabled: promptDraft().enabled
  });
}
function pushPromptUndo(snapshot = promptSnapshot()) {
  featureUI.promptUndo.push(snapshot);
  if (featureUI.promptUndo.length > 40) featureUI.promptUndo.shift();
  featureUI.promptRedo = [];
}
function schedulePromptPersist(immediate = false) {
  promptDraft().updatedAt = Date.now();
  if (immediate) {
    if (promptPersistTimer) clearTimeout(promptPersistTimer);
    promptPersistTimer = null;
    persist();
    return;
  }
  if (promptPersistTimer) clearTimeout(promptPersistTimer);
  promptPersistTimer = setTimeout(() => {
    promptPersistTimer = null;
    persist();
  }, 420);
}
function promptFieldValue(field) {
  const draft = promptDraft();
  return String(draft[field] ?? '');
}
function promptModuleOrder() {
  const draft = promptDraft();
  return draft.order.filter(id => PROMPT_MODULES[id]);
}
function promptMergePositive() {
  const draft = promptDraft();
  return promptModuleOrder()
    .filter(id => draft.enabled[id])
    .map(id => String(draft[id] || '').trim())
    .filter(Boolean)
    .join('\n\n');
}
function promptFullText() {
  return promptMergePositive();
}
function updatePromptPreview() {
  const positiveEl = $('#promptFinalPreview');
  const formatEl = $('#promptPreviewFormat');
  const countsEl = $('#promptCharCounts');
  const positive = promptMergePositive();
  if (positiveEl) positiveEl.textContent = positive || '（还没有启用的板块内容）';
  if (formatEl) formatEl.textContent = currentFormatName();
  if (countsEl) countsEl.textContent = `${positive.length} 字符`;
}
function promptModuleCardHTML(id, index, order) {
  const meta = PROMPT_MODULES[id];
  const draft = promptDraft();
  const enabled = draft.enabled[id] !== false;
  const value = draft[id] || '';
  const extra = id === 'string'
    ? `<div class="prompt-module-extra">
        <span class="format-badge">${esc(currentFormatName())}</span>
        <button class="link-btn" type="button" data-prompt-action="insert-kept">${icon('pin')} 当前保持串</button>
        <button class="link-btn" type="button" data-prompt-action="insert-random">${icon('dice')} 随机结果</button>
        <button class="link-btn" type="button" data-action="open-prompt-library">${icon('book')} 提示词库</button>
        <button class="link-btn" type="button" data-prompt-action="analyze-string">${icon('search')} 一键分析</button>
        <button class="link-btn" type="button" data-prompt-action="import-string">${icon('upload')} 导入</button>
        <button class="link-btn" type="button" data-prompt-action="large-editor">${icon('layers')} 大窗口</button>
        <button class="link-btn" type="button" data-prompt-action="save-snippet" data-snippet-kind="string">${icon('download')} 存入提示词库</button>
      </div>`
    : `<div class="prompt-module-extra">
        <button class="link-btn" type="button" data-action="open-prompt-library">${icon('book')} 提示词库</button>
        <button class="link-btn" type="button" data-prompt-action="save-snippet" data-snippet-kind="${id}">${icon('download')} 存入提示词库</button>
      </div>`;
  return `<section class="prompt-module ${enabled ? '' : 'is-disabled'}" data-prompt-module="${id}">
    <div class="prompt-module-head">
      <div class="prompt-module-title">
        <label class="scope-chip" style="font-size:10px"><input type="checkbox" data-prompt-enable="${id}" ${enabled ? 'checked' : ''}> 启用</label>
        <span class="prompt-module-icon">${icon(meta.icon)}</span>
        <div><strong>${meta.name}</strong><small>${meta.desc}</small></div>
      </div>
      <div class="prompt-module-actions">
        <button class="icon-btn" type="button" data-prompt-move="${id}" data-dir="-1" ${index === 0 ? 'disabled' : ''} title="上移" aria-label="上移">${icon('chevron-up')}</button>
        <button class="icon-btn" type="button" data-prompt-move="${id}" data-dir="1" ${index === order.length - 1 ? 'disabled' : ''} title="下移" aria-label="下移">${icon('chevron-down')}</button>
        <button class="icon-btn" type="button" data-prompt-copy-module="${id}" title="复制本板块" aria-label="复制本板块">${icon('copy')}</button>
        <button class="icon-btn" type="button" data-prompt-clear-module="${id}" title="清空本板块" aria-label="清空本板块">${icon('trash')}</button>
      </div>
    </div>
    <textarea class="prompt-textarea" data-prompt-field="${id}" placeholder="${esc(meta.desc)}" ${enabled ? '' : 'disabled'}>${esc(value)}</textarea>
    ${extra}
  </section>`;
}
function promptYearPanelHTML() {
  const draft = promptDraft();
  const items = uniqueBy(parseStringItemsText(draft.string || ''), item => tagKey(item.tag));
  const rules = new Map((draft.yearRules || []).map(rule => [tagKey(rule.tag), rule]));
  const rows = items.map(item => {
    const stored = state.artistYearLimits[tagKey(item.tag)] || {};
    const rule = rules.get(tagKey(item.tag)) || {};
    const from = Number.isFinite(Number(rule.from)) && rule.from !== null ? Number(rule.from) : (Number(stored.from) || '');
    const to = Number.isFinite(Number(rule.to)) && rule.to !== null ? Number(rule.to) : (Number(stored.to) || '');
    return `<div class="year-row">
      <span class="year-tag" title="${esc(item.tag)}">${esc(item.tag)}</span>
      <input type="number" placeholder="起始年" data-year-tag="${esc(item.tag)}" data-year-from value="${from}">
      <span class="year-dash">—</span>
      <input type="number" placeholder="结束年" data-year-tag="${esc(item.tag)}" data-year-to value="${to}">
      <span class="year-source">${stored.source === 'ai' ? 'AI 建议' : stored.source === 'danbooru' ? 'Danbooru' : ''}</span>
    </div>`;
  }).join('');
  return `<section class="prompt-year-panel ${draft.yearEnabled ? 'is-on' : ''}">
    <div class="prompt-module-head">
      <div class="prompt-module-title">
        <span class="prompt-module-icon">${icon('clock')}</span>
        <div><strong>年份限制</strong><small>仅筛选画师，不向最终提示词输出年份文本</small></div>
      </div>
      <label class="switch"><input type="checkbox" data-prompt-year-enable ${draft.yearEnabled ? 'checked' : ''}><span class="switch-track"></span></label>
    </div>
    ${draft.yearEnabled ? `
      <div class="year-toolbar">
        <button class="btn btn-soft btn-sm" type="button" data-prompt-year-action="auto">${icon('refresh')} 自动分析年份</button>
        <button class="btn btn-ghost btn-sm" type="button" data-prompt-year-action="ai" ${aiConfigReady && aiConfigReady() ? '' : 'disabled'}>${icon('spark')} AI 建议</button>
        <button class="btn btn-ghost btn-sm" type="button" data-prompt-year-action="clear">${icon('trash')} 清空年份</button>
        <button class="btn btn-ghost btn-sm" type="button" data-prompt-year-action="snippet">${icon('download')} 存为年份方案</button>
        <span class="hint">自动分析先给建议，确认后再应用；手动值优先。</span>
      </div>
      <div class="year-table">
        ${items.length ? rows : '<div class="hint">先在画师串模块插入画师，才能生成逐画师年份表。</div>'}
      </div>
    ` : '<div class="hint">开启后可为画师串中的每位画师设置独立年份 / 年代范围；年份只用于筛选，不会写入最终提示词。</div>'}
  </section>`;
}
function renderPromptView() {
  const draft = promptDraft();
  const order = promptModuleOrder();
  const formatOptions = state.formats.map(format =>
    `<option value="${esc(format.id)}" ${format.id === state.currentFormatId ? 'selected' : ''}>${esc(format.name)}</option>`
  ).join('');
  return `
    <div class="prompt-layout">
      <section class="panel prompt-composer">
        <div class="prompt-toolbar">
          <label class="mini-field prompt-format-select">输出格式<select id="promptFormatSelect">${formatOptions}</select></label>
          <span class="spacer"></span>
          <button class="btn btn-ghost btn-sm" type="button" data-prompt-action="undo">${icon('refresh')} 撤销</button>
          <button class="btn btn-ghost btn-sm" type="button" data-prompt-action="redo">${icon('refresh')} 重做</button>
          <button class="btn btn-ghost btn-sm" type="button" data-prompt-action="clean">${icon('spark')} 清理</button>
          <button class="btn btn-ghost btn-sm" type="button" data-prompt-action="dedupe">${icon('check')} 去重</button>
          <button class="btn btn-ghost btn-sm" type="button" data-prompt-action="sort">${icon('sliders')} 排序</button>
          <button class="btn btn-ghost btn-sm" type="button" data-prompt-action="templates">${icon('book')} 模板</button>
          <button class="btn btn-ghost btn-sm" type="button" data-action="open-prompt-library">${icon('layers')} 提示词库</button>
          <button class="btn btn-ghost btn-sm" type="button" data-action="open-save-current">${icon('download')} 保存模块</button>
          <button class="btn btn-ghost btn-sm" type="button" data-prompt-action="save-template">${icon('plus')} 存为模板</button>
          <button class="btn btn-danger btn-sm" type="button" data-prompt-action="clear">${icon('trash')} 清空</button>
        </div>
        <div class="prompt-insert-bar">
          <button class="btn btn-soft btn-sm" type="button" data-prompt-action="insert-kept">${icon('pin')} 当前保持串</button>
          <button class="btn btn-soft btn-sm" type="button" data-prompt-action="insert-random">${icon('dice')} 当前随机结果</button>
          <button class="btn btn-ghost btn-sm" type="button" data-action="open-favorites">${icon('folder')} 画师文件夹</button>
          <span class="hint">插入会按照「${esc(currentFormatName())}」输出，并自动去重</span>
        </div>
        <div class="prompt-modules">
          ${order.map((id, index) => promptModuleCardHTML(id, index, order)).join('')}
        </div>
        <div class="hint prompt-save-hint">${icon('info')} 只保留画师串、普通提示词、画质提示词三个板块；草稿自动保存在本机。</div>
      </section>
      <aside class="panel prompt-preview-panel">
        <div class="prompt-preview-head">
          <div><div class="eyebrow">Final Preview</div><h2>最终提示词</h2></div>
          <span class="format-badge" id="promptPreviewFormat">${esc(currentFormatName())}</span>
        </div>
        <div class="prompt-preview-actions">
          <button class="btn btn-primary btn-sm" type="button" data-prompt-copy="full">${icon('copy')} 复制完整提示词</button>
          <button class="btn btn-ghost btn-sm" type="button" data-prompt-copy="string">${icon('copy')} 复制画师串</button>
        </div>
        <div class="prompt-final-positive" id="promptFinalPreview"></div>
        <div class="prompt-char-counts" id="promptCharCounts">0 字符</div>
        <div class="prompt-preview-note">${icon('info')} 合并顺序：${promptModuleOrder().map(id => PROMPT_MODULES[id].name).join(' → ')}；禁用的板块不参与合并，最终只输出正向提示词。</div>
      </aside>
    </div>
  `;
}

/* -------------------------
   Insert helpers
   ------------------------- */
function promptAppendField(field, text, separator = '\n') {
  const draft = promptDraft();
  const current = String(draft[field] || '').trim();
  const value = String(text || '').trim();
  if (!value) return;
  draft[field] = current ? `${current}${separator}${value}` : value;
}
function promptInsertArtist(tag) {
  const clean = normalizeTag(tag);
  if (!clean) return;
  const draft = promptDraft();
  const current = splitPrompt(String(draft.artists || '').replace(/\n+/g, ','));
  const merged = uniqueBy([...current, clean], item => tagKey(item));
  pushPromptUndo();
  draft.artists = merged.join(', ');
  schedulePromptPersist();
  if (ui.tab === 'prompt') renderContent();
}
function promptInsertStringItems(items, options = {}) {
  const normalized = normalizeStringItems(items, '');
  if (!normalized.length) return;
  const draft = promptDraft();
  const existing = parseStringItemsText(draft.string || '');
  const merged = normalizeStringItems([...existing, ...normalized], '');
  pushPromptUndo();
  draft.string = formatItemsForFormat(merged, currentFormat());
  schedulePromptPersist();
  if (ui.tab === 'prompt') renderContent();
  if (!options.silent) {
    const weightCount = merged.filter(item => Number.isFinite(Number(item.weight))).length;
    toast(`已插入 ${merged.length} 个标签${weightCount && !formatSupportsWeight() ? '；当前格式不输出权重' : ''}`, 'success', 3200);
  }
}
function promptInsertNormal(text) {
  pushPromptUndo();
  promptAppendField('normal', text, ', ');
  schedulePromptPersist();
  if (ui.tab === 'prompt') renderContent();
}
function promptInsertKept() {
  const kept = state.strings.find(str => str.id === state.keptStringId && str.locked) ||
    state.strings.find(str => str.locked);
  if (!kept) { toast('还没有锁定 / 保持的画师串', 'info'); return; }
  promptInsertStringItems(stringItems(kept));
}
function promptInsertRandom() {
  const result = ui.randomResults[0];
  if (!result) { toast('还没有随机结果，请先到「随机抓取」生成', 'info'); ui.tab = 'random'; renderAll(); return; }
  promptInsertStringItems(randomResultItems(result));
}
function promptLoadWeights() {
  const kept = state.strings.find(str => str.id === state.keptStringId && str.locked) ||
    state.strings.find(str => str.locked) || state.strings[0];
  if (!kept) { toast('没有可读取的画师串', 'info'); return; }
  const items = stringItems(kept);
  const lines = items.map(item => `${item.tag}${Number.isFinite(Number(item.weight)) ? `: ${Number(item.weight).toFixed(2)}` : ': 1.00'}`);
  pushPromptUndo();
  promptDraft().weights = lines.join('\n');
  schedulePromptPersist();
  renderContent();
  toast(`已读取「${kept.name}」的权重文本`, 'success', 2600);
}
function promptCopy(kind) {
  if (kind === 'string') return copyText(promptDraft().string, `画师串已按「${currentFormatName()}」复制`);
  return copyText(promptMergePositive(), '完整正向提示词已复制');
}
function promptModuleText(id) {
  return promptDraft()[id] || '';
}

/* -------------------------
   Clean / dedupe / sort
   ------------------------- */
function cleanPromptToken(text) {
  return String(text || '').trim().replace(/^[,，]+|[,，]+$/g, '').trim();
}
function promptProcessFields(mode) {
  const draft = promptDraft();
  pushPromptUndo();
  for (const id of ['normal', 'quality']) {
    let parts = String(draft[id] || '')
      .replace(/\r/g, '\n')
      .split(/[,，\n]+/)
      .map(cleanPromptToken)
      .filter(Boolean);
    if (mode === 'dedupe' || mode === 'all') {
      parts = uniqueBy(parts, item => tagKey(item));
    }
    if (mode === 'sort' || mode === 'all') {
      parts.sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
    }
    draft[id] = parts.join(', ');
  }
  let stringItemsNow = parseStringItemsText(draft.string || '');
  if (mode === 'dedupe' || mode === 'all') {
    stringItemsNow = uniqueBy(stringItemsNow, item => tagKey(item.tag));
  }
  if (mode === 'sort' || mode === 'all') {
    stringItemsNow.sort((a, b) => a.tag.localeCompare(b.tag, 'zh-Hans-CN'));
  }
  draft.string = formatItemsForFormat(stringItemsNow, currentFormat());
  persist();
  renderContent();
  toast(mode === 'sort' ? '已排序各板块' : mode === 'dedupe' ? '已去重各板块' : '已清理并整理各板块', 'success', 2400);
}

/* -------------------------
   Undo / redo / clear
   ------------------------- */
function applyPromptSnapshot(snapshot) {
  try {
    const parsed = JSON.parse(snapshot);
    const draft = promptDraft();
    Object.assign(draft, normalizePromptDraft(parsed));
    draft.updatedAt = Date.now();
    persist();
    renderAll();
  } catch (err) { /* ignore */ }
}
function undoPrompt() {
  if (!featureUI.promptUndo.length) return;
  featureUI.promptRedo.push(promptSnapshot());
  const snapshot = featureUI.promptUndo.pop();
  applyPromptSnapshot(snapshot);
}
function redoPrompt() {
  if (!featureUI.promptRedo.length) return;
  featureUI.promptUndo.push(promptSnapshot());
  const snapshot = featureUI.promptRedo.pop();
  applyPromptSnapshot(snapshot);
}
function clearPrompt() {
  showConfirm({
    title: '清空提示词版面？',
    text: '画师串、普通提示词、画质提示词三个板块的文本都会被清空，板块顺序与启用状态保留。',
    confirmText: '清空文本',
    onConfirm: () => {
      pushPromptUndo();
      const draft = promptDraft();
      for (const id of ['string', 'normal', 'quality']) draft[id] = '';
      schedulePromptPersist(true);
      renderAll();
      toast('提示词文本已清空', 'success');
    }
  });
}

/* -------------------------
   Templates
   ------------------------- */
function templateReplace(text, template) {
  const kept = state.strings.find(str => str.id === state.keptStringId && str.locked) ||
    state.strings.find(str => str.locked);
  const random = ui.randomResults[0] ? formatItemsForFormat(randomResultItems(ui.randomResults[0]), currentFormat()) : '';
  const folder = state.folders.find(item => item.id === ui.folderId);
  const category = template.category || (folder?.name || '');
  return String(text || '')
    .replace(/\{画师串\}/g, kept ? stringOutput(kept) : '')
    .replace(/\{分类\}/g, category)
    .replace(/\{随机结果\}/g, random)
    .replace(/\{当前画师串\}/g, kept ? stringOutput(kept) : '');
}
function applyPromptTemplate(template) {
  pushPromptUndo();
  const draft = promptDraft();
  for (const id of ['string', 'normal', 'quality']) {
    draft[id] = templateReplace(template.content?.[id] || '', template);
  }
  schedulePromptPersist(true);
  closeModal();
  ui.tab = 'prompt';
  renderAll();
  toast(`已应用模板「${template.name}」`, 'success', 3000);
}
function templateRowHTML(template) {
  const preview = [template.content?.string, template.content?.normal, template.content?.quality].filter(Boolean).join(' / ').slice(0, 130);
  return `<div class="template-row">
    <div class="template-info">
      <strong>${esc(template.name)}</strong>
      <span>${esc(template.category || '未分类')} · ${esc(formatDate(template.createdAt))}</span>
      <small title="${esc(preview)}">${esc(preview || '空模板')}</small>
    </div>
    <div class="template-actions">
      <button class="btn btn-soft btn-sm" type="button" data-template-apply="${esc(template.id)}">应用</button>
      <button class="icon-btn" type="button" data-template-edit="${esc(template.id)}" title="编辑 / 重命名">${icon('edit')}</button>
      <button class="icon-btn" type="button" data-template-delete="${esc(template.id)}" title="删除">${icon('trash')}</button>
    </div>
  </div>`;
}
function openPromptTemplates() {
  const body = `
    <div class="template-toolbar">
      <label class="search-field">${icon('search')}<input id="templateSearchInput" type="search" placeholder="搜索模板名称 / 分类 / 内容…"></label>
      <button class="btn btn-primary btn-sm" type="button" id="newTemplateBtn">${icon('plus')} 保存当前为模板</button>
    </div>
    <div class="template-list" id="templateList"></div>
    <div class="hint">模板支持占位符 <code>{画师串}</code>、<code>{分类}</code>、<code>{随机结果}</code>。应用时会自动替换为当前状态。</div>
  `;
  const modal = openModal({
    title: '提示词模板',
    subtitle: '保存、搜索、编辑并复用整套提示词结构',
    titleIcon: 'book',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">关闭</button>`
  });
  if (!modal) return;
  let query = '';
  const list = modal.querySelector('#templateList');
  const renderList = () => {
    const q = query.trim().toLowerCase();
    const rows = state.promptTemplates
      .filter(tpl => !q || `${tpl.name} ${tpl.category} ${Object.values(tpl.content || {}).join(' ')}`.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt - a.createdAt);
    list.innerHTML = rows.length ? rows.map(templateRowHTML).join('') : `<div class="fav-empty">${icon('book')}<strong>还没有模板</strong><span>把当前提示词保存为模板，或先创建一个。</span></div>`;
  };
  modal.querySelector('#templateSearchInput')?.addEventListener('input', event => {
    query = event.target.value;
    renderList();
  });
  modal.querySelector('#newTemplateBtn')?.addEventListener('click', () => {
    openTemplateEditor(null);
  });
  list.addEventListener('click', event => {
    const apply = event.target.closest('[data-template-apply]');
    if (apply) {
      const tpl = state.promptTemplates.find(item => item.id === apply.dataset.templateApply);
      if (tpl) applyPromptTemplate(tpl);
      return;
    }
    const edit = event.target.closest('[data-template-edit]');
    if (edit) {
      const tpl = state.promptTemplates.find(item => item.id === edit.dataset.templateEdit);
      if (tpl) openTemplateEditor(tpl);
      return;
    }
    const del = event.target.closest('[data-template-delete]');
    if (del) {
      const tpl = state.promptTemplates.find(item => item.id === del.dataset.templateDelete);
      if (!tpl) return;
      showConfirm({
        title: '删除模板？',
        text: `「${tpl.name}」将从本机移除。`,
        confirmText: '删除模板',
        onConfirm: () => {
          state.promptTemplates = state.promptTemplates.filter(item => item.id !== tpl.id);
          persist();
          closeModal();
          toast('模板已删除', 'success');
        }
      });
    }
  });
  renderList();
}
function openTemplateEditor(template) {
  const isNew = !template;
  const source = template || { name: '', category: '', content: { ...promptDraft() } };
  const content = source.content || {};
  const body = `
    <div class="form-grid">
      <div class="field"><label>模板名称</label><input id="templateNameInput" type="text" value="${esc(source.name || '')}" maxlength="64" placeholder="例如 厚涂人物模板"></div>
      <div class="field"><label>模板分类</label><input id="templateCategoryInput" type="text" value="${esc(source.category || '')}" maxlength="32" placeholder="例如 厚涂 / 二次元"></div>
    </div>
    <div class="field"><label>画师串板块</label><textarea id="templateString" class="import-textarea">${esc(content.string || '')}</textarea></div>
    <div class="field"><label>普通提示词</label><textarea id="templateNormal" class="import-textarea">${esc(content.normal || '')}</textarea></div>
    <div class="field"><label>画质提示词</label><textarea id="templateQuality" class="import-textarea">${esc(content.quality || '')}</textarea></div>
    <div class="hint">可以使用占位符：<code>{画师串}</code>、<code>{分类}</code>、<code>{随机结果}</code>。</div>
  `;
  const modal = openModal({
    title: isNew ? '保存当前为模板' : '编辑模板',
    subtitle: '模板包含画师串、普通提示词、画质提示词三个板块',
    titleIcon: 'book',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="saveTemplateBtn">${icon('check')} 保存模板</button>`
  });
  if (!modal) return;
  modal.querySelector('#saveTemplateBtn')?.addEventListener('click', () => {
    const name = modal.querySelector('#templateNameInput')?.value.trim();
    if (!name) { toast('请填写模板名称', 'error'); return; }
    const data = {
      name,
      category: modal.querySelector('#templateCategoryInput')?.value.trim() || '',
      content: {
        string: modal.querySelector('#templateString')?.value || '',
        normal: modal.querySelector('#templateNormal')?.value || '',
        quality: modal.querySelector('#templateQuality')?.value || ''
      }
    };
    if (template) {
      Object.assign(template, data);
    } else {
      state.promptTemplates.push({ id: uid('tpl'), ...data, createdAt: Date.now() });
    }
    persist();
    closeModal();
    toast(template ? '模板已更新' : '模板已保存', 'success');
  });
}

/* -------------------------
   Prompt events
   ------------------------- */
function onPromptClick(event) {
  const target = event.target;
  const action = target.closest('[data-prompt-action]')?.dataset.promptAction;
  if (action) {
    event.preventDefault();
    if (action === 'undo') undoPrompt();
    else if (action === 'redo') redoPrompt();
    else if (action === 'clean') promptProcessFields('clean');
    else if (action === 'dedupe') promptProcessFields('dedupe');
    else if (action === 'sort') promptProcessFields('sort');
    else if (action === 'templates') openPromptTemplates();
    else if (action === 'save-template') openTemplateEditor(null);
    else if (action === 'clear') clearPrompt();
    else if (action === 'insert-kept') promptInsertKept();
    else if (action === 'insert-random') promptInsertRandom();
    else if (action === 'load-weights') promptLoadWeights();
    return;
  }
  const copy = target.closest('[data-prompt-copy]');
  if (copy) {
    event.preventDefault();
    promptCopy(copy.dataset.promptCopy);
    return;
  }
  const moduleCopy = target.closest('[data-prompt-copy-module]');
  if (moduleCopy) {
    event.preventDefault();
    const id = moduleCopy.dataset.promptCopyModule;
    copyText(promptModuleText(id), id === 'string' ? `画师串已按「${currentFormatName()}」复制` : '模块内容已复制');
    return;
  }
  const moduleClear = target.closest('[data-prompt-clear-module]');
  if (moduleClear) {
    event.preventDefault();
    const id = moduleClear.dataset.promptClearModule;
    pushPromptUndo();
    promptDraft()[id] = '';
    schedulePromptPersist(true);
    renderContent();
    return;
  }
  const move = target.closest('[data-prompt-move]');
  if (move) {
    event.preventDefault();
    const id = move.dataset.promptMove;
    const dir = Number(move.dataset.dir) || 0;
    const draft = promptDraft();
    const order = promptModuleOrder();
    const index = order.indexOf(id);
    const next = index + dir;
    if (index >= 0 && next >= 0 && next < order.length) {
      pushPromptUndo();
      [order[index], order[next]] = [order[next], order[index]];
      draft.order = order;
      schedulePromptPersist(true);
      renderContent();
    }
  }
}
function onPromptInput(event) {
  const field = event.target.closest('[data-prompt-field]')?.dataset.promptField;
  if (!field) return;
  const draft = promptDraft();
  const previous = promptSnapshot();
  draft[field] = event.target.value;
  const now = Date.now();
  if (now - featureUI.promptLastUndoAt > 700) {
    featureUI.promptLastUndoAt = now;
    pushPromptUndo(previous);
  }
  schedulePromptPersist();
  updatePromptPreview();
}
function onPromptChange(event) {
  const target = event.target;
  if (target.id === 'promptFormatSelect') {
    setCurrentFormat(target.value);
    return;
  }
  const enable = target.closest('[data-prompt-enable]')?.dataset.promptEnable;
  if (enable) {
    pushPromptUndo();
    promptDraft().enabled[enable] = !!target.checked;
    schedulePromptPersist(true);
    renderContent();
  }
}
document.addEventListener('click', onPromptClick);
document.addEventListener('input', onPromptInput);
document.addEventListener('change', onPromptChange);
document.addEventListener('focusout', event => {
  if (event.target.matches('[data-prompt-field]')) schedulePromptPersist(true);
});
