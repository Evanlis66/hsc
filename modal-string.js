/* =========================================================
   String editor / cover manager / add-to-string
   ========================================================= */

const WEIGHT_OPTIONS = [0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4];

function openStringEditor(id, preset = {}) {
  const existing = id ? state.strings.find(s => s.id === id) : null;
  const initialContent = existing?.content || preset.content || '';
  let items = normalizeStringItems(existing?.items, initialContent);
  if (!existing && Array.isArray(preset.items) && preset.items.length) {
    items = normalizeStringItems(preset.items, '');
  }
  let pickQuery = '';

  const body = `
    <div class="form-grid">
      <div class="field">
        <label for="stringNameInput">画师串名称</label>
        <input id="stringNameInput" type="text" value="${esc(existing?.name || preset.name || '')}" placeholder="例如 厚涂光影 A" autofocus maxlength="64">
      </div>
      <div class="field">
        <label>标签数量</label>
        <div class="hint" style="padding-top:9px">当前 <strong id="tagCountInline">${items.length}</strong> 枚标签；输出格式：<strong>${esc(currentFormatName())}</strong>。</div>
      </div>
    </div>

    <div class="field">
      <label>画师串内容</label>
      <div class="prompt-editor">
        <div class="prompt-items" id="promptItems"></div>
        <div class="add-tag-area">
          <input id="customTagInput" type="text" placeholder="输入任意标签，例如 wlop 或 1girl" maxlength="120">
          <button class="btn btn-soft" type="button" id="addCustomTagBtn">${icon('plus')} 添加标签</button>
        </div>
      </div>
      <div class="hint">从画师库添加时使用裸标签；权重保存在标准结构中，会按当前格式自动换算。</div>
    </div>

    <div class="artist-pick-section">
      <div class="artist-pick-search">
        ${icon('search')}
        <input id="artistPickSearch" type="search" placeholder="从画师库搜索并添加…" autocomplete="off">
      </div>
      <div class="artist-pick-list" id="artistPickList"></div>
    </div>

    <div class="editor-preview">
      <div class="editor-preview-head">
        <span>实时预览</span>
        <button class="link-btn" type="button" id="copyPreviewBtn">${icon('copy')} 复制</button>
      </div>
      <div class="preview-code" id="previewCode"></div>
    </div>

    <div class="format-conversion" id="formatConversion"></div>

    <div class="notice" style="margin-top:14px">${icon('info')}<span>画师串内部保存为画师数组与权重；当前输出格式为「${esc(currentFormatName())}」。需要调整模板可到顶部格式管理或提示词版面修改。</span></div>
  `;

  const modal = openModal({
    title: preset.large ? '大窗口编辑画师串' : (existing ? '编辑画师串' : '新建画师串'),
    subtitle: '调整顺序、增删画师、权重与格式预览',
    titleIcon: existing ? 'edit' : 'layers',
    size: preset.large ? 'modal-lg' : 'modal-md',
    body,
    footer: `${existing ? `<button class="btn btn-danger" type="button" id="deleteStringBtn">${icon('trash')} 删除</button><span class="spacer"></span>` : ''}
      <button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="saveStringBtn">${icon('check')} ${existing ? '保存修改' : '创建画师串'}</button>`
  });
  if (!modal) return;

  const itemsEl = modal.querySelector('#promptItems');
  const previewEl = modal.querySelector('#previewCode');
  const artistPickList = modal.querySelector('#artistPickList');
  const pickSearch = modal.querySelector('#artistPickSearch');
  const customInput = modal.querySelector('#customTagInput');
  const tagCountInline = modal.querySelector('#tagCountInline');

  const weightSelectHTML = (item, index) => {
    const values = [...new Set([...WEIGHT_OPTIONS, Number(item.weight) || 1])].sort((a, b) => a - b);
    return `<select class="prompt-weight-select" data-item-weight="${index}" title="调整权重" aria-label="调整权重">
      ${values.map(w => `<option value="${w}" ${Math.abs(Number(item.weight) - w) < 0.0001 ? 'selected' : ''}>${w.toFixed(1)}×</option>`).join('')}
    </select>`;
  };

  const renderItems = () => {
    if (!items.length) {
      itemsEl.innerHTML = '<div class="prompt-empty">还没有标签。可以从画师库添加，或在上方输入任意标签。</div>';
    } else {
      itemsEl.innerHTML = items.map((item, index) => `
        <div class="prompt-item">
          <span class="prompt-index">${String(index + 1).padStart(2, '0')}</span>
          <div class="prompt-item-main">
            <span class="prompt-tag" title="${esc(item.tag)}">${esc(item.tag)}</span>
            ${weightSelectHTML(item, index)}
          </div>
          <div class="prompt-item-actions">
            <button class="item-btn" type="button" data-item-up="${index}" ${index === 0 ? 'disabled' : ''} title="上移" aria-label="上移">${icon('chevron-up')}</button>
            <button class="item-btn" type="button" data-item-down="${index}" ${index === items.length - 1 ? 'disabled' : ''} title="下移" aria-label="下移">${icon('chevron-down')}</button>
            <button class="item-btn remove" type="button" data-item-remove="${index}" title="移除" aria-label="移除">${icon('close')}</button>
          </div>
        </div>
      `).join('');
    }
    const content = formatItemsForFormat(items, currentFormat());
    previewEl.textContent = content;
    const conversion = modal.querySelector('#formatConversion');
    if (conversion) {
      conversion.innerHTML = state.formats.map(format => `
        <div class="format-conversion-row ${format.id === state.currentFormatId ? 'is-current' : ''}">
          <span>${esc(format.name)}</span>
          <code>${esc(formatItemsForFormat(items, format))}</code>
        </div>
      `).join('');
    }
    if (tagCountInline) tagCountInline.textContent = items.length;
  };

  const renderPickList = () => {
    const q = pickQuery.trim().toLowerCase();
    const list = state.artists.filter(a => !q || `${a.name} ${a.tag}`.toLowerCase().includes(q)).slice(0, 24);
    if (!list.length) {
      artistPickList.innerHTML = `<div class="pick-empty">${state.artists.length ? '没有匹配的画师' : '画师库还是空的，可以先手动添加标签'}</div>`;
      return;
    }
    artistPickList.innerHTML = list.map(artist => {
      const cover = artistCover(artist);
      return `<button class="artist-pick" type="button" data-pick-artist="${esc(artist.id)}" title="添加 ${esc(artist.tag)}">
        ${cover ? `<img src="${esc(cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="pick-ph"></span>`}
        <span class="artist-pick-info"><strong>${esc(artist.name)}</strong><span>${esc(artist.tag)}</span></span>
      </button>`;
    }).join('');
  };

  const addBase = (base, weight = null) => {
    const clean = normalizeTag(base);
    if (!clean) return;
    if (items.some(item => tagKey(item.tag) === tagKey(clean))) {
      toast('这枚标签已经在画师串里了', 'info', 1800);
      return;
    }
    items.push({ tag: clean, weight: parseStringWeight(weight), artistPrefix: /^artist\s*[:：]/i.test(String(base).trim()), weightLocked: false });
    renderItems();
  };

  const addCustomTag = () => {
    const value = String(customInput?.value || '').trim();
    if (!value) { customInput?.focus(); return; }
    if (value.includes(',')) {
      toast('一次只能添加一枚标签，请逐个添加', 'info', 2600);
      return;
    }
    addBase(value);
    if (customInput) customInput.value = '';
  };

  const saveString = () => {
    if (!items.length) {
      toast('至少添加一枚标签再保存', 'error');
      customInput?.focus();
      return;
    }
    const nameInput = modal.querySelector('#stringNameInput');
    const name = (nameInput?.value || '').trim() || '未命名画师串';
    const normalized = normalizeStringItems(items, '');
    const content = formatItemsForFormat(normalized, currentFormat());
    if (existing) {
      existing.name = name;
      existing.items = normalized;
      existing.content = content;
      existing.categories = [];
      persist();
      closeModal();
      renderAll();
      toast('画师串已更新', 'success');
    } else {
      state.strings.push({
        id: uid('s'), name, content, items: normalized, categories: [],
        covers: [], coverSources: {}, coverIndex: 0, coverSource: '', favorite: false, locked: false, createdAt: Date.now()
      });
      persist();
      closeModal();
      renderAll();
      toast('画师串已创建', 'success');
    }
  };

  renderItems();
  renderPickList();

  modal.addEventListener('click', event => {
    const target = event.target;
    const up = target.closest('[data-item-up]');
    const down = target.closest('[data-item-down]');
    const remove = target.closest('[data-item-remove]');
    const pick = target.closest('[data-pick-artist]');

    if (up) {
      const index = Number(up.dataset.itemUp);
      if (index > 0) {
        [items[index - 1], items[index]] = [items[index], items[index - 1]];
        renderItems();
      }
      return;
    }
    if (down) {
      const index = Number(down.dataset.itemDown);
      if (index < items.length - 1) {
        [items[index + 1], items[index]] = [items[index], items[index + 1]];
        renderItems();
      }
      return;
    }
    if (remove) {
      items.splice(Number(remove.dataset.itemRemove), 1);
      renderItems();
      return;
    }
    if (pick) {
      const artist = state.artists.find(a => a.id === pick.dataset.pickArtist);
      if (artist) addBase(artist.tag);
      return;
    }
    if (target.closest('#addCustomTagBtn')) {
      addCustomTag();
      return;
    }
    if (target.closest('#copyPreviewBtn')) {
      copyText(formatItemsForFormat(items, currentFormat()), '画师串已复制');
      return;
    }
    if (target.closest('#deleteStringBtn') && existing) {
      showConfirm({
        title: '删除这条画师串？',
        text: `「${existing.name}」会从本机移除。`,
        confirmText: '删除画师串',
        onConfirm: () => {
          state.strings = state.strings.filter(s => s.id !== existing.id);
          if (state.keptStringId === existing.id) {
            state.keptStringId = (state.strings.find(s => s.locked) || {}).id || null;
          }
          persist();
          closeModal();
          renderAll();
          toast('画师串已删除', 'success');
        }
      });
      return;
    }
    if (target.closest('#saveStringBtn')) saveString();
  });

  modal.addEventListener('change', event => {
    const select = event.target.closest('[data-item-weight]');
    if (!select) return;
    const index = Number(select.dataset.itemWeight);
    if (items[index]) {
      items[index].weight = parseStringWeight(select.value);
      renderItems();
    }
  });

  pickSearch?.addEventListener('input', () => {
    pickQuery = pickSearch.value;
    renderPickList();
  });

  customInput?.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addCustomTag();
    }
  });
}

/* -------------------------
   String cover manager
   ------------------------- */
function openStringCoverModal(id) {
  const str = state.strings.find(s => s.id === id);
  if (!str) return;
  const previousScroll = document.querySelector('#modalRoot .modal-body')?.scrollTop || 0;
  const members = getLinkedArtists(str);
  const memberCovers = uniqueUrls([
    ...members.map(a => artistCover(a)),
    ...members.flatMap(a => (a.works || []).map(w => w.thumb || w.full))
  ].filter(Boolean)).slice(0, 36);
  const current = stringCover(str);
  const covers = str.covers || [];
  const coverIndex = clamp(str.coverIndex, 0, Math.max(0, covers.length - 1));
  const previewMosaic = memberCovers.slice(0, 4);

  const body = `
    <div class="detail-cover" style="aspect-ratio:16/9;border-radius:14px">
      ${current ? `<img src="${esc(current)}" alt="${esc(str.name)} 的封面" referrerpolicy="no-referrer">` : `
        <div style="position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:var(--text-soft);font-size:11px;gap:5px">
          ${icon('upload')} 未设置封面，请上传跑图结果或上传例图
        </div>`}
      <div class="cover-shade"></div>
    </div>
    <div class="cover-tools">
      <button class="btn btn-ghost" type="button" data-string-cover-upload>${icon('upload')} 上传跑图 / 例图</button>
      <button class="btn btn-ghost" type="button" data-string-cover-upload-local>${icon('image')} 上传本地图片</button>
      ${covers.length ? `<button class="btn btn-ghost" type="button" data-string-cover-purge>${icon('image')} 只保留当前封面</button>` : ''}
    </div>
    <div class="hint" style="margin-top:6px">当前封面来源：${str.coverSource === 'artist' ? '画师作品效果图' : str.coverSource === 'local' ? '本地上传图片' : str.coverSource === 'user' ? '用户跑图 / 上传例图' : '未设置'}</div>

    <div class="detail-section">
      <div class="detail-section-head"><h4>已选候选封面</h4><span class="hint">${covers.length} 张</span></div>
      ${covers.length ? `<div class="candidate-strip">
        ${covers.map((url, i) => `
          <div class="candidate ${i === coverIndex ? 'is-active' : ''}" data-string-cover-index="${i}" role="button" tabindex="0" title="使用这张封面">
            <img src="${esc(url)}" alt="候选封面 ${i + 1}" referrerpolicy="no-referrer">
            <button class="candidate-remove" type="button" data-string-cover-remove="${i}" title="移除" aria-label="移除">${icon('close')}</button>
          </div>
        `).join('')}
        <button class="candidate-add" type="button" data-string-cover-upload>${icon('plus')}<span>上传</span></button>
      </div>` : '<div class="hint">还没有独立封面。可以从下方选择成员画师的封面，或上传本地图片。</div>'}
    </div>

    <div class="detail-section">
      <div class="detail-section-head"><h4>成员画师的封面与作品</h4><span class="hint">点击使用</span></div>
      ${memberCovers.length ? `<div class="works-grid">
        ${memberCovers.map((url, i) => `
          <div class="work-tile" data-member-cover="${i}" role="button" tabindex="0" style="cursor:pointer">
            <img src="${esc(url)}" alt="成员封面 ${i + 1}" loading="lazy" referrerpolicy="no-referrer">
            <div class="work-tile-bar"><button class="icon-btn work-expand" type="button" style="opacity:1">${icon('check')} 使用</button></div>
          </div>
        `).join('')}
      </div>` : '<div class="hint">画师串标签还没有对应到画师库中的画师。可以先上传一张本地封面。</div>'}
    </div>
  `;

  const modal = openModal({
    title: '画师串封面',
    subtitle: `${str.name} · 可从成员封面中挑选或上传`,
    titleIcon: 'image',
    body,
    footer: `<button class="btn btn-primary" type="button" data-modal-close="1">完成</button>`
  });
  if (!modal) return;
  requestAnimationFrame(() => {
    const body = modal.querySelector('.modal-body');
    if (body) body.scrollTop = previousScroll;
  });

  const refresh = (message) => {
    openStringCoverModal(str.id);
    if (message) toast(message, 'success', 1800);
  };
  const applyCover = (url, message, source = 'artist') => {
    if (!url) return;
    let index = str.covers.indexOf(url);
    if (index === -1) {
      str.covers.push(url);
      index = str.covers.length - 1;
    }
    str.coverIndex = index;
    str.coverSource = source;
    str.coverSources = str.coverSources || {};
    str.coverSources[url] = source;
    persist();
    renderContent();
    refresh(message);
  };

  modal.addEventListener('click', event => {
    const target = event.target;
    const useMember = target.closest('[data-member-cover]');
    const selectCover = target.closest('[data-string-cover-index]');
    const removeCover = target.closest('[data-string-cover-remove]');

    if (useMember) {
      applyCover(memberCovers[Number(useMember.dataset.memberCover)], '已使用画师作品作为封面', 'artist');
      return;
    }
    if (selectCover && !removeCover) {
      str.coverIndex = clamp(Number(selectCover.dataset.stringCoverIndex), 0, str.covers.length - 1);
      str.coverSource = str.coverSources?.[str.covers[str.coverIndex]] || str.coverSource || 'user';
      persist();
      renderContent();
      refresh();
      return;
    }
    if (removeCover) {
      event.stopPropagation();
      const index = Number(removeCover.dataset.stringCoverRemove);
      const removed = str.covers[index];
      str.covers.splice(index, 1);
      if (removed && str.coverSources) delete str.coverSources[removed];
      str.coverIndex = clamp(str.coverIndex, 0, Math.max(0, str.covers.length - 1));
      persist();
      renderContent();
      refresh('候选封面已移除');
      return;
    }
    if (target.closest('[data-string-cover-upload]')) {
      pickImage(dataUrl => {
        str.covers.push(dataUrl);
        str.coverIndex = str.covers.length - 1;
        str.coverSource = 'user';
        str.coverSources = str.coverSources || {};
        str.coverSources[dataUrl] = 'user';
        persist();
        renderContent();
        refresh('跑图 / 例图封面已保存');
      });
      return;
    }
    if (target.closest('[data-string-cover-upload-local]')) {
      pickImage(dataUrl => {
        str.covers.push(dataUrl);
        str.coverIndex = str.covers.length - 1;
        str.coverSource = 'local';
        str.coverSources = str.coverSources || {};
        str.coverSources[dataUrl] = 'local';
        persist();
        renderContent();
        refresh('本地图片封面已保存');
      });
      return;
    }
    if (target.closest('[data-string-cover-reset]')) {
      str.covers = [];
      str.coverIndex = 0;
      str.coverSource = '';
      str.coverSources = {};
      persist();
      renderContent();
      refresh('已清除封面，请上传跑图结果作为封面');
    }
    if (target.closest('[data-string-cover-purge]')) {
      if (typeof purgeStringCoversKeepCurrent === 'function') purgeStringCoversKeepCurrent(str);
      return;
    }
  });
}

/* -------------------------
   Add artist to string
   ------------------------- */
function openAddToStringModal(artistId) {
  const artist = state.artists.find(a => a.id === artistId);
  if (!artist) return;
  const strings = state.strings.slice().sort((a, b) => b.createdAt - a.createdAt);

  const rows = strings.map(str => {
    const already = stringItems(str).some(item => tagKey(item.tag) === tagKey(artist.tag));
    return `<div class="search-result">
      <div class="search-thumb" style="display:flex;align-items:center;justify-content:center;color:var(--text-soft);background:var(--surface-soft)">${icon('layers')}</div>
      <div class="search-info">
        <div class="search-name">${esc(str.name)}${str.locked ? ` <span class="added-badge">${icon('pin')} 保持中</span>` : ''}</div>
        <div class="search-tag">${esc(stringOutput(str) || '空白画师串')}</div>
        <div class="search-meta">${stringItems(str).length} 个标签 · ${esc(currentFormatName())}</div>
      </div>
      <div class="search-actions">
        <button class="btn ${already ? 'btn-ghost' : 'btn-soft'}" type="button" data-add-string-row="${esc(str.id)}" ${already ? 'disabled' : ''}>
          ${already ? '已包含' : `${icon('plus')} 添加`}
        </button>
      </div>
    </div>`;
  }).join('');

  const modal = openModal({
    title: '加入画师串',
    subtitle: `${artist.name} · ${artist.tag}`,
    titleIcon: 'layers',
    body: strings.length
      ? `<div class="search-results">${rows}</div>`
      : `<div class="empty-state filtered-empty" style="border:0;background:transparent;min-height:220px">
          <div class="empty-art" style="transform:scale(.7);margin-bottom:0"><span class="empty-card"></span><span class="empty-card"></span><span class="empty-card"></span></div>
          <h2>还没有画师串</h2>
          <p>先创建一条，再把「${esc(artist.name)}」放进去。</p>
        </div>`,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="createWithArtistBtn">${icon('plus')} 新建并加入</button>`
  });
  if (!modal) return;

  modal.addEventListener('click', event => {
    const addBtn = event.target.closest('[data-add-string-row]');
    if (addBtn) {
      const str = state.strings.find(s => s.id === addBtn.dataset.addStringRow);
      if (!str) return;
      const currentItems = stringItems(str);
      if (currentItems.some(item => tagKey(item.tag) === tagKey(artist.tag))) {
        toast('这条画师串里已经包含该画师了', 'info');
        return;
      }
      str.items = [...currentItems, { tag: artist.tag, weight: null, weightLocked: false }];
      str.content = stringOutput(str);
      persist();
      closeModal();
      renderAll();
      toast(`已加入「${str.name}」`, 'success');
      return;
    }
    if (event.target.closest('#createWithArtistBtn')) {
      openStringEditor(null, { items: [{ tag: artist.tag, weight: null }] });
    }
  });
}
