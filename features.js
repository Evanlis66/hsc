/* =========================================================
   Features: formats, weights, favorites, top chrome
   ========================================================= */

const featureUI = {
  promptUndo: [],
  promptRedo: [],
  promptLastUndoAt: 0,
  artistSelectMode: false,
  artistSelection: new Set()
};

function updateTopChrome() {
  const nameEl = $('#topFormatName');
  if (nameEl) nameEl.textContent = currentFormatName().replace(/^格式\s*[A-C]\s*·\s*/, '');
}

/* -------------------------
   Format manager
   ------------------------- */
function formatSampleItems() {
  return [
    { tag: 'wlop', weight: 1.3, artistPrefix: true },
    { tag: 'guweiz', weight: 0.9 },
    { tag: 'ciloranko', weight: 1 }
  ];
}
function formatManagerCard(format, selected) {
  const supports = formatSupportsWeight(format);
  return `<div class="format-card ${selected ? 'is-current' : ''}" data-format-card="${esc(format.id)}">
    <div class="format-card-head">
      <label class="scope-chip ${selected ? 'on' : ''}" style="font-size:11px">
        <input type="radio" name="formatCurrent" value="${esc(format.id)}" ${selected ? 'checked' : ''}> 当前使用
      </label>
      <span class="format-card-id">${esc(format.id)}</span>
    </div>
    <div class="form-grid">
      <div class="field">
        <label>格式名称</label>
        <input type="text" data-format-field="name" data-format-id="${esc(format.id)}" value="${esc(format.name)}" maxlength="60">
      </div>
      <div class="field">
        <label>小数精度</label>
        <select data-format-field="precision" data-format-id="${esc(format.id)}">
          <option value="1" ${format.precision === 1 ? 'selected' : ''}>1 位</option>
          <option value="2" ${format.precision === 2 ? 'selected' : ''}>2 位</option>
        </select>
      </div>
    </div>
    <div class="field">
      <label>单项模板</label>
      <input type="text" data-format-field="item" data-format-id="${esc(format.id)}" value="${esc(format.item)}" placeholder="{weight}::{artist_prefix}{tag_underscore}::">
      <div class="hint">可用占位符：<code>{tag}</code>、<code>{tag_underscore}</code>、<code>{artist_prefix}</code>、<code>{weight}</code>、<code>{index}</code>。模板含 <code>{weight}</code> 时才输出权重。</div>
    </div>
    <div class="field">
      <label>分隔符</label>
      <input type="text" data-format-field="separator" data-format-id="${esc(format.id)}" value="${esc(format.separator)}" placeholder=", 或 \n">
      <div class="hint">换行写 <code>\\n</code>。格式 A 用逗号，格式 B 用换行。</div>
    </div>
    <div class="format-preview">
      <span>预览</span>
      <code data-format-preview="${esc(format.id)}">${esc(formatItemsForFormat(formatSampleItems(), format))}</code>
    </div>
    <div class="hint">${supports ? '支持权重输出' : '不输出权重'} · 当前共 ${formatSampleItems().length} 个示例标签</div>
  </div>`;
}
function openFormatManager() {
  const body = `
    <div class="notice" style="margin-bottom:12px">${icon('info')}<span>画师串内部统一保存为「标签 + 权重」结构。这里修改三种输出模板；随机、复制、插入与最终提示词都会严格使用当前格式。</span></div>
    <div class="format-list">
      ${state.formats.map(format => formatManagerCard(format, format.id === state.currentFormatId)).join('')}
    </div>
  `;
  const modal = openModal({
    title: '画师串格式管理',
    subtitle: '三种格式可编辑，选择当前输出格式',
    titleIcon: 'sliders',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="saveFormatsBtn">${icon('check')} 保存格式</button>`
  });
  if (!modal) return;

  const readFormats = () => state.formats.map(format => {
    const name = modal.querySelector(`[data-format-id="${format.id}"][data-format-field="name"]`)?.value || format.name;
    const item = modal.querySelector(`[data-format-id="${format.id}"][data-format-field="item"]`)?.value || format.item;
    const separator = modal.querySelector(`[data-format-id="${format.id}"][data-format-field="separator"]`)?.value ?? format.separator;
    const precision = Number(modal.querySelector(`[data-format-id="${format.id}"][data-format-field="precision"]`)?.value) === 1 ? 1 : 2;
    return { ...format, name: name.trim() || format.name, item: item.trim() || format.item, separator, precision };
  });
  const updatePreviews = () => {
    for (const format of readFormats()) {
      const el = modal.querySelector(`[data-format-preview="${format.id}"]`);
      if (el) el.textContent = formatItemsForFormat(formatSampleItems(), format);
    }
  };
  modal.addEventListener('input', event => {
    if (event.target.matches('[data-format-field]')) updatePreviews();
  });
  modal.addEventListener('change', event => {
    if (event.target.matches('[data-format-field]')) updatePreviews();
  });
  modal.querySelector('#saveFormatsBtn')?.addEventListener('click', () => {
    const formats = readFormats();
    const invalid = formats.find(format => !format.item.includes('{tag}'));
    if (invalid) {
      toast(`格式「${invalid.name}」的单项模板必须包含 {tag}`, 'error', 4200);
      return;
    }
    const selected = modal.querySelector('input[name="formatCurrent"]:checked')?.value;
    state.formats = formats;
    state.currentFormatId = formats.some(format => format.id === selected) ? selected : state.currentFormatId;
    state.strings.forEach(str => { str.content = stringOutput(str, state.currentFormatId); });
    if (state.promptDraft && state.promptDraft.string) {
      const parts = parseStringItemsText(state.promptDraft.string);
      state.promptDraft.string = formatItemsForFormat(parts, getFormatById(state.currentFormatId));
      state.promptDraft.updatedAt = Date.now();
    }
    persist();
    closeModal();
    renderAll();
    toast(`输出格式已切换到「${currentFormatName()}」`, 'success', 3000);
  });
}

/* -------------------------
   Weight editor
   ------------------------- */
function openStringWeights(id) {
  const str = state.strings.find(item => item.id === id);
  if (!str) return;
  const baseItems = stringItems(str);
  if (!baseItems.length) {
    toast('这条画师串还没有标签', 'info');
    return;
  }
  let draftItems = baseItems.map(item => ({ ...item }));
  const supports = formatSupportsWeight();
  const body = `
    <div class="notice ${supports ? '' : 'warn'}" style="margin-bottom:12px">${icon('info')}<span>当前格式「${esc(currentFormatName())}」${supports ? '会输出权重。' : '不输出权重；权重仍会保存，切换到含 {weight} 的格式即可显示。'}</span></div>
    <div class="weight-editor-layout">
      <div class="field">
        <label>整串权重文本（可粘贴带权重文本后解析）</label>
        <textarea id="weightTextInput" class="import-textarea" placeholder="例如：1.2::wlop::, guweiz, (ciloranko:0.9)">${esc(formatItemsForFormat(draftItems, currentFormat()))}</textarea>
        <div class="hint">支持 <code>1.2::tag::</code>、<code>(tag:1.2)</code>、<code>tag:1.2</code> 与逗号 / 换行分隔。</div>
      </div>
      <div class="weight-batch-row">
        <label class="mini-field">批量权重<input id="batchWeightInput" type="number" min="0.1" max="10" step="0.05" placeholder="1.10"></label>
        <button class="btn btn-soft btn-sm" type="button" id="applyBatchWeightBtn">应用到全部</button>
        <button class="btn btn-ghost btn-sm" type="button" data-weight-adjust="-0.05">−0.05</button>
        <button class="btn btn-ghost btn-sm" type="button" data-weight-adjust="0.05">+0.05</button>
        <button class="btn btn-ghost btn-sm" type="button" id="parseWeightTextBtn">解析文本</button>
      </div>
      <div class="weight-random-row">
        <label class="mini-field">随机范围小<input id="weightRandomMin" type="number" min="0.1" max="10" step="0.05" value="${state.settings.random.weights.min}"></label>
        <label class="mini-field">大<input id="weightRandomMax" type="number" min="0.1" max="10" step="0.05" value="${state.settings.random.weights.max}"></label>
        <label class="mini-field">精度<select id="weightRandomPrecision"><option value="1" ${state.settings.random.weights.precision === 1 ? 'selected' : ''}>1 位</option><option value="2" ${state.settings.random.weights.precision === 2 ? 'selected' : ''}>2 位</option></select></label>
        <button class="btn btn-soft btn-sm" type="button" id="randomizeWeightsBtn">${icon('dice')} 重新随机权重</button>
      </div>
      <div class="weight-item-list" id="weightItemList"></div>
      <div class="format-preview">
        <span>当前格式预览</span>
        <code id="weightFormatPreview"></code>
      </div>
    </div>
  `;
  const modal = openModal({
    title: '编辑权重',
    subtitle: `${str.name} · 手动权重 / 批量 / 随机`,
    titleIcon: 'sliders',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="saveWeightsBtn">${icon('check')} 保存权重</button>`
  });
  if (!modal) return;

  const list = modal.querySelector('#weightItemList');
  const preview = modal.querySelector('#weightFormatPreview');
  const textArea = modal.querySelector('#weightTextInput');
  const renderRows = () => {
    list.innerHTML = draftItems.map((item, index) => `
      <div class="weight-item-row">
        <span class="weight-index">${String(index + 1).padStart(2, '0')}</span>
        <span class="weight-tag" title="${esc(item.tag)}">${esc(item.tag)}</span>
        <input type="number" min="0.1" max="10" step="0.05" data-weight-index="${index}" value="${Number.isFinite(Number(item.weight)) ? Number(item.weight) : ''}" placeholder="1.00">
        <label class="scope-chip" style="font-size:10px"><input type="checkbox" data-weight-lock="${index}" ${item.weightLocked ? 'checked' : ''}> 锁定</label>
      </div>
    `).join('');
    if (preview) preview.textContent = formatItemsForFormat(draftItems, currentFormat());
  };
  const readInputs = () => {
    list.querySelectorAll('[data-weight-index]').forEach(input => {
      const index = Number(input.dataset.weightIndex);
      if (!draftItems[index]) return;
      const raw = input.value.trim();
      if (!raw) { draftItems[index].weight = null; return; }
      const value = parseWeightInput(raw);
      if (value === null) {
        toast(`第 ${index + 1} 个权重需在 0.1–10 之间`, 'error', 3600);
        return;
      }
      draftItems[index].weight = value;
    });
    list.querySelectorAll('[data-weight-lock]').forEach(input => {
      const index = Number(input.dataset.weightLock);
      if (draftItems[index]) draftItems[index].weightLocked = !!input.checked;
    });
  };
  const refreshTextArea = () => {
    if (textArea) textArea.value = formatItemsForFormat(draftItems, currentFormat());
  };
  renderRows();

  list.addEventListener('change', () => {
    readInputs();
    refreshTextArea();
    if (preview) preview.textContent = formatItemsForFormat(draftItems, currentFormat());
  });
  list.addEventListener('input', () => {
    if (preview) preview.textContent = formatItemsForFormat(draftItems, currentFormat());
  });
  modal.querySelector('#applyBatchWeightBtn')?.addEventListener('click', () => {
    const input = modal.querySelector('#batchWeightInput');
    const value = parseWeightInput(input?.value || '');
    if (value === null) { toast('请输入 0.1–10 之间的批量权重', 'error'); input?.focus(); return; }
    readInputs();
    draftItems.forEach(item => { if (!item.weightLocked) item.weight = value; });
    renderRows();
    refreshTextArea();
  });
  modal.querySelectorAll('[data-weight-adjust]').forEach(button => {
    button.addEventListener('click', () => {
      readInputs();
      const delta = Number(button.dataset.weightAdjust) || 0;
      const precision = currentFormat().precision === 1 ? 1 : 2;
      draftItems.forEach(item => {
        if (item.weightLocked) return;
        const base = Number.isFinite(Number(item.weight)) ? Number(item.weight) : 1;
        item.weight = Number(clamp(base + delta, 0.1, 10).toFixed(precision));
      });
      renderRows();
      refreshTextArea();
    });
  });
  modal.querySelector('#parseWeightTextBtn')?.addEventListener('click', () => {
    const parsed = parseStringItemsText(textArea?.value || '');
    if (!parsed.length) { toast('没有解析到有效标签', 'error'); textArea?.focus(); return; }
    draftItems = parsed;
    renderRows();
    toast(`已解析 ${parsed.length} 个标签`, 'success', 2400);
  });
  modal.querySelector('#randomizeWeightsBtn')?.addEventListener('click', () => {
    readInputs();
    const min = Number(modal.querySelector('#weightRandomMin')?.value);
    const max = Number(modal.querySelector('#weightRandomMax')?.value);
    const precision = Number(modal.querySelector('#weightRandomPrecision')?.value) === 1 ? 1 : 2;
    if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0.1 || max > 10 || min > max) {
      toast('随机范围需在 0.1–10 且最小值不大于最大值', 'error', 4200);
      return;
    }
    const used = new Set();
    draftItems.forEach(item => {
      if (item.weightLocked) return;
      const weight = randomWeightValue(min, max, precision, used);
      item.weight = weight;
      used.add(weight);
    });
    renderRows();
    refreshTextArea();
    toast('已重新随机未锁定的权重', 'success', 2200);
  });
  modal.querySelector('#saveWeightsBtn')?.addEventListener('click', () => {
    readInputs();
    str.items = normalizeStringItems(draftItems, '');
    str.content = formatItemsForFormat(str.items, currentFormat());
    persist();
    closeModal();
    renderAll();
    toast(supports ? '权重已保存' : '权重已保存；当前格式不会输出权重', 'success', 3400);
  });
}

/* -------------------------
   Random result helpers
   ------------------------- */
function randomResultItems(result) {
  return normalizeStringItems(result?.items, result?.content || '');
}
function favoriteRandomResult(index) {
  const result = ui.randomResults[index];
  if (!result) return;
  const items = randomResultItems(result);
  state.strings.push({
    id: uid('s'),
    name: `随机串 ${formatTime()}`,
    content: formatItemsForFormat(items, currentFormat()),
    items,
    covers: [], coverIndex: 0, favorite: true, locked: false, createdAt: Date.now()
  });
  persist();
  renderAll();
  toast('已收藏为新画师串', 'success');
}
function insertRandomResultPrompt(index) {
  const result = ui.randomResults[index];
  if (!result) return;
  promptInsertStringItems(randomResultItems(result));
  ui.tab = 'prompt';
  persist();
  renderAll();
  toast('随机结果已写入提示词版面', 'success');
}

/* -------------------------
   Feature events
   ------------------------- */
function onFeatureClick(event) {
  const target = event.target;
  const actionEl = target.closest('[data-action]');
  const action = actionEl?.dataset.action || '';
  if (action === 'open-favorites') {
    event.preventDefault();
    openFavoritesDrawer();
    return;
  }
  if (action === 'open-format-manager') {
    event.preventDefault();
    openFormatManager();
    return;
  }
  if (action === 'open-string-weights') {
    event.preventDefault();
    openStringWeights(actionEl.dataset.id);
    return;
  }
  if (action === 'random-favorite') {
    event.preventDefault();
    favoriteRandomResult(Number(actionEl.dataset.index));
    return;
  }
  if (action === 'random-insert-prompt') {
    event.preventDefault();
    insertRandomResultPrompt(Number(actionEl.dataset.index));
    return;
  }
}

function onFeatureChange(event) {
  const target = event.target;
  if (target.matches('[data-random-weight]')) {
    const key = target.dataset.randomWeight;
    const weights = state.settings.random.weights;
    if (key === 'enabled' || key === 'allowDup' || key === 'preserveLocked') {
      weights[key] = !!target.checked;
      persist();
      renderContent();
      return;
    }
    if (key === 'precision') {
      weights.precision = Number(target.value) === 1 ? 1 : 2;
      persist();
      renderContent();
      return;
    }
    if (key === 'target') {
      weights.target = target.value === 'whole' ? 'whole' : 'per';
      persist();
      renderContent();
      return;
    }
    if (key === 'min' || key === 'max') {
      const value = Number.parseFloat(target.value);
      if (!Number.isFinite(value) || value < 0.1 || value > 10) {
        toast('权重范围需在 0.1–10 之间', 'error');
        renderContent();
        return;
      }
      weights[key] = value;
      if (weights.min > weights.max) {
        toast('最小权重不能大于最大权重', 'error');
        weights[key] = key === 'min' ? weights.max : weights.min;
        renderContent();
        return;
      }
      persist();
      renderContent();
      return;
    }
  }
}

document.addEventListener('click', onFeatureClick);
document.addEventListener('change', onFeatureChange);

/* =========================================================
   Artist folders (replaces the mixed favorites drawer)
   ========================================================= */
const folderUI = {
  selectedId: '',
  search: '',
  artistSearch: '',
  sort: 'recent',
  selection: new Set(),
  modal: null
};

function folderArtists(folder) {
  const ids = new Set(folder?.artistIds || []);
  return state.artists.filter(artist => ids.has(artist.id));
}

function selectedFolder() {
  return state.folders.find(folder => folder.id === folderUI.selectedId) || null;
}

function openFavoritesDrawer() {
  openFolderManager();
}

function openFolderManager() {
  folderUI.selectedId = state.folders[0]?.id || '';
  folderUI.selection.clear();
  folderUI.search = '';
  folderUI.artistSearch = '';
  const modal = openModal({
    title: '画师文件夹',
    subtitle: '文件夹里只放单个画师；画师串请用画师串收藏 / 保存模块管理',
    titleIcon: 'folder',
    size: 'modal-lg',
    body: `<div id="folderManagerBody"></div>`,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">关闭</button>`
  });
  if (!modal) return;
  folderUI.modal = modal;
  renderFolderManagerBody();
}

function renderFolderManagerBody() {
  const body = folderUI.modal?.querySelector('#folderManagerBody');
  if (!body) return;
  const query = folderUI.search.trim().toLowerCase();
  let folders = state.folders.filter(folder => !query || `${folder.name} ${folder.note}`.toLowerCase().includes(query));
  if (folderUI.sort === 'name') folders.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  else folders.sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
  if (folderUI.selectedId && !folders.some(folder => folder.id === folderUI.selectedId) && !query) {
    folderUI.selectedId = folders[0]?.id || '';
  }
  const folder = selectedFolder();
  const folderRows = folders.map(item => `
    <div class="folder-row ${item.id === folderUI.selectedId ? 'is-active' : ''}" data-folder-select="${esc(item.id)}" role="button" tabindex="0">
      <span class="folder-icon">${icon('folder')}</span>
      <span class="folder-name" title="${esc(item.name)}">${esc(item.name)}</span>
      <span class="folder-row-actions">
        <button class="side-mini-btn" type="button" data-folder-edit="${esc(item.id)}" title="重命名 / 备注">${icon('edit')}</button>
        <button class="side-mini-btn danger" type="button" data-folder-delete="${esc(item.id)}" title="删除文件夹">${icon('trash')}</button>
      </span>
    </div>
  `).join('');
  const selectedArtists = folder ? folderArtists(folder).filter(artist => {
    const q = folderUI.artistSearch.trim().toLowerCase();
    return !q || `${artist.name} ${artist.tag}`.toLowerCase().includes(q);
  }) : [];
  const selection = folder ? selectedArtists.filter(artist => folderUI.selection.has(artist.id)) : [];
  const artistRows = selectedArtists.map(artist => {
    const cover = artistCover(artist);
    return `<div class="folder-artist-row ${folderUI.selection.has(artist.id) ? 'is-selected' : ''}">
      <label class="fav-check"><input type="checkbox" data-folder-artist-select="${esc(artist.id)}" ${folderUI.selection.has(artist.id) ? 'checked' : ''}></label>
      <div class="folder-artist-cover">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span>${esc((artist.name || '?').charAt(0))}</span>`}</div>
      <div class="folder-artist-info">
        <strong data-folder-open-artist="${esc(artist.id)}" title="打开画师详情">${esc(artist.name)} ${artist.held ? icon('pin') : ''}</strong>
        <span>${esc(artist.tag)} · ${artist.works.length} 张图</span>
      </div>
      <div class="folder-artist-actions">
        <button class="icon-btn" type="button" data-folder-hold="${esc(artist.id)}" title="${artist.held ? '取消保持' : '保持画师'}">${icon('pin')}</button>
        <button class="icon-btn" type="button" data-folder-remove-artist="${esc(artist.id)}" title="从文件夹移除">${icon('close')}</button>
      </div>
    </div>`;
  }).join('');
  body.innerHTML = `
    <div class="folder-layout">
      <aside class="folder-side">
        <div class="folder-side-head">
          <strong>文件夹</strong>
          <button class="btn btn-soft btn-sm" type="button" data-folder-action="new">${icon('plus')} 新建</button>
        </div>
        <div class="folder-filter-row">
          <input id="folderSearchInput" type="search" placeholder="搜索文件夹…" value="${esc(folderUI.search)}">
          <select id="folderSortSelect"><option value="recent" ${folderUI.sort === 'recent' ? 'selected' : ''}>最近</option><option value="name" ${folderUI.sort === 'name' ? 'selected' : ''}>名称</option></select>
        </div>
        <div class="folder-list">${folderRows || `<div class="fav-empty" style="min-height:160px">${icon('folder')}<strong>还没有文件夹</strong><span>新建一个画师文件夹开始整理。</span></div>`}</div>
      </aside>
      <section class="folder-main">
        ${folder ? `
          <div class="folder-main-head">
            <div>
              <h3>${esc(folder.name)}</h3>
              <p>${esc(folder.note || '没有备注')}</p>
            </div>
            <div class="folder-main-actions">
              <button class="btn btn-ghost btn-sm" type="button" data-folder-edit="${esc(folder.id)}">${icon('edit')} 编辑</button>
              <button class="btn btn-ghost btn-sm" type="button" data-folder-action="add-artists">${icon('plus')} 添加画师</button>
            </div>
          </div>
          <div class="folder-toolbar">
            <input id="folderArtistSearch" type="search" placeholder="搜索文件夹内画师…" value="${esc(folderUI.artistSearch)}">
            <label class="scope-chip"><input type="checkbox" data-folder-select-all ${selectedArtists.length && selection.length === selectedArtists.length ? 'checked' : ''}> 全选</label>
            <span class="hint">${selectedArtists.length} 位 · 已选 ${selection.length}</span>
          </div>
          <div class="folder-batch-actions">
            <button class="btn btn-ghost btn-sm" type="button" data-folder-batch="remove" ${selection.length ? '' : 'disabled'}>${icon('close')} 移除</button>
            <button class="btn btn-ghost btn-sm" type="button" data-folder-batch="copy" ${selection.length ? '' : 'disabled'}>${icon('copy')} 复制画师名</button>
            <button class="btn btn-ghost btn-sm" type="button" data-folder-batch="random" ${selection.length ? '' : 'disabled'}>${icon('dice')} 随机抽取</button>
            <button class="btn btn-ghost btn-sm" type="button" data-folder-batch="add-string" ${selection.length ? '' : 'disabled'}>${icon('plus')} 加入当前画师串</button>
            <button class="btn btn-ghost btn-sm" type="button" data-folder-batch="hold" ${selection.length ? '' : 'disabled'}>${icon('pin')} 锁定 / 保持</button>
            <button class="btn btn-ghost btn-sm" type="button" data-folder-batch="prompt" ${selection.length ? '' : 'disabled'}>${icon('book')} 插入提示词</button>
            <button class="btn btn-ghost btn-sm" type="button" data-folder-batch="purge" ${selection.length ? '' : 'disabled'}>${icon('image')} 只保留封面</button>
            <button class="btn btn-ghost btn-sm" type="button" data-folder-batch="add-folders" ${selection.length ? '' : 'disabled'}>${icon('folder')} 加入其他文件夹</button>
          </div>
          <div class="folder-artist-list">${artistRows || `<div class="fav-empty" style="min-height:180px">${icon('tag')}<strong>文件夹是空的</strong><span>点击「添加画师」把画师放进这个文件夹。</span></div>`}</div>
        ` : `<div class="fav-empty" style="min-height:360px">${icon('folder')}<strong>选择或新建一个文件夹</strong><span>文件夹只收纳单个画师，可同时加入多个文件夹。</span></div>`}
      </section>
    </div>
  `;
  bindFolderBodyEvents(body);
}

function bindFolderBodyEvents(body) {
  body.querySelector('#folderSearchInput')?.addEventListener('input', event => {
    folderUI.search = event.target.value;
    renderFolderManagerBody();
  });
  body.querySelector('#folderSortSelect')?.addEventListener('change', event => {
    folderUI.sort = event.target.value;
    renderFolderManagerBody();
  });
  body.querySelector('#folderArtistSearch')?.addEventListener('input', event => {
    folderUI.artistSearch = event.target.value;
    renderFolderManagerBody();
  });
  body.querySelector('[data-folder-select-all]')?.addEventListener('change', event => {
    const folder = selectedFolder();
    if (!folder) return;
    const visible = folderArtists(folder);
    if (event.target.checked) visible.forEach(artist => folderUI.selection.add(artist.id));
    else folderUI.selection.clear();
    renderFolderManagerBody();
  });
  body.querySelectorAll('[data-folder-select]').forEach(row => {
    row.addEventListener('click', event => {
      if (event.target.closest('button')) return;
      folderUI.selectedId = row.dataset.folderSelect;
      folderUI.selection.clear();
      folderUI.artistSearch = '';
      renderFolderManagerBody();
    });
  });
  body.querySelectorAll('[data-folder-artist-select]').forEach(input => {
    input.addEventListener('change', event => {
      const id = event.target.dataset.folderArtistSelect;
      if (event.target.checked) folderUI.selection.add(id);
      else folderUI.selection.delete(id);
      renderFolderManagerBody();
    });
  });
  body.querySelectorAll('[data-folder-open-artist]').forEach(el => {
    el.addEventListener('click', () => {
      closeModal();
      openArtistDetail(el.dataset.folderOpenArtist);
    });
  });
  body.querySelectorAll('[data-folder-hold]').forEach(button => {
    button.addEventListener('click', () => toggleArtistHeld(button.dataset.folderHold));
  });
  body.querySelectorAll('[data-folder-remove-artist]').forEach(button => {
    button.addEventListener('click', () => removeArtistFromFolder(button.dataset.folderRemoveArtist));
  });
  body.querySelectorAll('[data-folder-edit]').forEach(button => {
    button.addEventListener('click', event => {
      event.stopPropagation();
      openFolderEditor(state.folders.find(folder => folder.id === button.dataset.folderEdit));
    });
  });
  body.querySelectorAll('[data-folder-delete]').forEach(button => {
    button.addEventListener('click', event => {
      event.stopPropagation();
      deleteFolder(button.dataset.folderDelete);
    });
  });
  body.querySelectorAll('[data-folder-action]').forEach(button => {
    button.addEventListener('click', () => {
      const action = button.dataset.folderAction;
      if (action === 'new') openFolderEditor(null);
      else if (action === 'add-artists') openAddArtistsPicker(folderUI.selectedId);
    });
  });
  body.querySelectorAll('[data-folder-batch]').forEach(button => {
    button.addEventListener('click', () => runFolderBatch(button.dataset.folderBatch));
  });
}

function openFolderEditor(folder = null) {
  const body = `
    <div class="field"><label>文件夹名称</label><input id="folderNameInput" type="text" maxlength="40" value="${esc(folder?.name || '')}" placeholder="例如 厚涂 / 光影 / 常驻画师"></div>
    <div class="field"><label>备注</label><textarea id="folderNoteInput" class="import-textarea" style="min-height:80px">${esc(folder?.note || '')}</textarea></div>
  `;
  const modal = openModal({
    title: folder ? '编辑文件夹' : '新建画师文件夹',
    subtitle: '文件夹只收纳单个画师，可重复加入多个文件夹',
    titleIcon: 'folder',
    size: 'modal-sm',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="folderSaveBtn">${icon('check')} 保存</button>`
  });
  if (!modal) return;
  modal.querySelector('#folderSaveBtn')?.addEventListener('click', () => {
    const name = modal.querySelector('#folderNameInput')?.value.trim();
    if (!name) { toast('请填写文件夹名称', 'error'); return; }
    const note = modal.querySelector('#folderNoteInput')?.value.trim() || '';
    if (folder) {
      folder.name = name.slice(0, 40);
      folder.note = note.slice(0, 160);
      folder.updatedAt = Date.now();
    } else {
      const created = { id: uid('folder'), name: name.slice(0, 40), note: note.slice(0, 160), artistIds: [], createdAt: Date.now(), updatedAt: Date.now() };
      state.folders.unshift(created);
      folderUI.selectedId = created.id;
    }
    persist();
    closeModal();
    renderAll();
    openFolderManager();
    toast(folder ? '文件夹已更新' : '文件夹已创建', 'success');
  });
}

function deleteFolder(id) {
  const folder = state.folders.find(item => item.id === id);
  if (!folder) return;
  showConfirm({
    title: '删除文件夹？',
    text: `「${folder.name}」会被删除，里面的画师不会从画师库移除。`,
    confirmText: '删除文件夹',
    onConfirm: () => {
      state.folders = state.folders.filter(item => item.id !== id);
      if (ui.folderId === id) ui.folderId = 'all';
      if (folderUI.selectedId === id) folderUI.selectedId = state.folders[0]?.id || '';
      persist();
      renderAll();
      renderFolderManagerBody();
      toast('文件夹已删除', 'success');
    }
  });
}

function toggleArtistHeld(id) {
  const artist = state.artists.find(item => item.id === id);
  if (!artist) return;
  artist.held = !artist.held;
  persist();
  renderFolderManagerBody();
  toast(artist.held ? `已保持「${artist.name}」` : `已取消保持「${artist.name}」`, 'success', 2200);
}

function removeArtistFromFolder(id) {
  const folder = selectedFolder();
  if (!folder) return;
  folder.artistIds = folder.artistIds.filter(artistId => artistId !== id);
  folder.updatedAt = Date.now();
  folderUI.selection.delete(id);
  persist();
  renderAll();
  renderFolderManagerBody();
  toast('已从文件夹移除', 'success', 2200);
}

function folderSelectedArtists() {
  const folder = selectedFolder();
  if (!folder) return [];
  return state.artists.filter(artist => folder.artistIds.includes(artist.id) && folderUI.selection.has(artist.id));
}

function runFolderBatch(action) {
  const folder = selectedFolder();
  const selected = folderSelectedArtists();
  if (!folder || !selected.length) return;
  if (action === 'remove') {
    const ids = new Set(selected.map(artist => artist.id));
    folder.artistIds = folder.artistIds.filter(id => !ids.has(id));
    folder.updatedAt = Date.now();
    folderUI.selection.clear();
    persist();
    renderAll();
    renderFolderManagerBody();
    toast(`已从文件夹移除 ${selected.length} 位画师`, 'success');
    return;
  }
  if (action === 'copy') {
    copyText(selected.map(artist => artist.name || artist.tag).join(', '), '画师名已复制');
    return;
  }
  if (action === 'random') {
    const artist = selected[Math.floor(Math.random() * selected.length)];
    if (artist) {
      copyText(artist.name || artist.tag, `随机抽取：${artist.name || artist.tag}`);
    }
    return;
  }
  if (action === 'add-string' || action === 'prompt') {
    promptInsertStringItems(selected.map(artist => ({ tag: artist.tag, weight: null, weightLocked: false })));
    toast(`已把 ${selected.length} 位画师加入画师串板块`, 'success');
    return;
  }
  if (action === 'hold') {
    const next = !selected.every(artist => artist.held);
    selected.forEach(artist => { artist.held = next; });
    persist();
    renderAll();
    renderFolderManagerBody();
    toast(next ? `已保持 ${selected.length} 位画师` : `已取消保持 ${selected.length} 位画师`, 'success');
    return;
  }
  if (action === 'purge') {
    if (typeof purgeArtistsKeepCover === 'function') purgeArtistsKeepCover(selected.map(artist => artist.id));
    else toast('清除功能尚未准备好', 'info');
    return;
  }
  if (action === 'add-folders') {
    openAddArtistsToFolders(selected.map(artist => artist.id), folder.id);
  }
}

function openAddArtistsToFolders(artistIds = [], sourceFolderId = '') {
  const ids = [...new Set((artistIds || []).filter(Boolean))];
  const folders = state.folders;
  const body = `
    <div class="notice">${icon('info')}<span>同一个画师可以加入多个文件夹；已在目标文件夹中的画师会自动跳过。</span></div>
    ${folders.length ? `<div class="cat-choice-grid" style="margin-top:10px">${folders.map(folder => {
      const existing = ids.filter(id => folder.artistIds.includes(id)).length;
      return `<label class="cat-choice"><input type="checkbox" value="${esc(folder.id)}" ${sourceFolderId && folder.id === sourceFolderId ? '' : ''}><span>${esc(folder.name)}</span>${existing ? `<small class="hint">已存在 ${existing}</small>` : ''}</label>`;
    }).join('')}</div>` : `<div class="fav-empty" style="min-height:150px">${icon('folder')}<strong>还没有文件夹</strong><span>先在画师文件夹里新建一个。</span></div>`}
    <div class="inline-category-add" style="margin-top:10px"><input id="quickFolderName" type="text" maxlength="40" placeholder="快速新建文件夹"><button class="btn btn-ghost btn-sm" type="button" id="quickFolderCreate">${icon('plus')} 新建</button></div>
  `;
  const modal = openModal({
    title: '加入画师文件夹',
    subtitle: ids.length ? `已选择 ${ids.length} 位画师` : '从当前文件夹选择画师',
    titleIcon: 'folder',
    size: 'modal-sm',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="applyAddFoldersBtn">${icon('check')} 加入所选文件夹</button>`
  });
  if (!modal) return;
  const addToFolders = (folderIds) => {
    if (!folderIds.length) { toast('请选择至少一个文件夹', 'info'); return; }
    let added = 0;
    let skipped = 0;
    for (const folderId of folderIds) {
      const folder = state.folders.find(item => item.id === folderId);
      if (!folder) continue;
      for (const id of ids) {
        if (folder.artistIds.includes(id)) { skipped++; continue; }
        folder.artistIds.push(id);
        added++;
      }
      folder.updatedAt = Date.now();
    }
    persist();
    closeModal();
    renderAll();
    if (folderUI.modal) renderFolderManagerBody();
    toast(`已加入 ${added} 次${skipped ? `，跳过已存在 ${skipped} 次` : ''}`, 'success', 3600);
  };
  modal.querySelector('#applyAddFoldersBtn')?.addEventListener('click', () => {
    const folderIds = [...modal.querySelectorAll('.cat-choice-grid input:checked')].map(input => input.value);
    addToFolders(folderIds);
  });
  modal.querySelector('#quickFolderCreate')?.addEventListener('click', () => {
    const input = modal.querySelector('#quickFolderName');
    const name = input?.value.trim();
    if (!name) { input?.focus(); return; }
    const folder = { id: uid('folder'), name: name.slice(0, 40), note: '', artistIds: [], createdAt: Date.now(), updatedAt: Date.now() };
    state.folders.unshift(folder);
    persist();
    let grid = modal.querySelector('.cat-choice-grid');
    if (!grid) {
      const empty = modal.querySelector('.fav-empty');
      if (empty) {
        empty.insertAdjacentHTML('beforebegin', '<div class="cat-choice-grid" style="margin-top:10px"></div>');
        empty.remove();
        grid = modal.querySelector('.cat-choice-grid');
      }
    }
    if (grid) grid.insertAdjacentHTML('beforeend', `<label class="cat-choice"><input type="checkbox" value="${esc(folder.id)}" checked><span>${esc(folder.name)}</span></label>`);
    input.value = '';
    toast('文件夹已创建', 'success', 2200);
  });
}

function openAddArtistsPicker(folderId) {
  const folder = state.folders.find(item => item.id === folderId);
  if (!folder) return;
  let query = '';
  const body = `
    <div class="search-inline"><label class="search-field">${icon('search')}<input id="folderPickSearch" type="search" placeholder="搜索画师库…"></label></div>
    <div class="folder-pick-list" id="folderPickList"></div>
  `;
  const modal = openModal({
    title: `添加画师到「${folder.name}」`,
    subtitle: '已在文件夹中的画师会显示为已存在并自动跳过',
    titleIcon: 'plus',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="folderPickApply">${icon('check')} 加入文件夹</button>`
  });
  if (!modal) return;
  const list = modal.querySelector('#folderPickList');
  const render = () => {
    const q = query.trim().toLowerCase();
    const artists = state.artists.filter(artist => !q || `${artist.name} ${artist.tag}`.toLowerCase().includes(q));
    list.innerHTML = artists.length ? artists.map(artist => {
      const exists = folder.artistIds.includes(artist.id);
      const cover = artistCover(artist);
      return `<label class="folder-pick-row ${exists ? 'is-exists' : ''}">
        <input type="checkbox" value="${esc(artist.id)}" ${exists ? 'disabled checked' : ''}>
        <span class="folder-pick-cover">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : esc((artist.name || '?').charAt(0))}</span>
        <span class="folder-pick-info"><strong>${esc(artist.name)}</strong><small>${esc(artist.tag)}</small></span>
        ${exists ? '<span class="added-badge">已存在</span>' : ''}
      </label>`;
    }).join('') : `<div class="fav-empty" style="min-height:160px">${icon('tag')}<strong>没有匹配的画师</strong><span>换个关键词，或先去画师库添加。</span></div>`;
  };
  render();
  modal.querySelector('#folderPickSearch')?.addEventListener('input', event => {
    query = event.target.value;
    render();
  });
  modal.querySelector('#folderPickApply')?.addEventListener('click', () => {
    const ids = [...modal.querySelectorAll('#folderPickList input:checked:not(:disabled)')].map(input => input.value);
    if (!ids.length) { toast('请选择要加入的画师', 'info'); return; }
    let added = 0;
    for (const id of ids) {
      if (folder.artistIds.includes(id)) continue;
      folder.artistIds.push(id);
      added++;
    }
    folder.updatedAt = Date.now();
    const skipped = ids.length - added;
    persist();
    closeModal();
    renderAll();
    openFolderManager();
    if (folderUI.modal) renderFolderManagerBody();
    toast(`已加入 ${added} 位画师${skipped ? `，跳过已存在 ${skipped} 位` : ''}`, 'success', 3600);
  });
}
