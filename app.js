/* =========================================================
   NAI 画师串工坊 · rendering, random studio & interactions
   ========================================================= */

/* -------------------------
   Sidebar
   ------------------------- */
function renderSidebar() {
  const sidebar = $('#sidebar');
  if (!sidebar) return;
  const folderRows = state.folders.map(folder => {
    const active = ui.folderId === folder.id;
    return `<div class="side-item ${active ? 'is-active' : ''}" data-action="select-folder" data-id="${esc(folder.id)}" role="button" tabindex="0">
      ${icon('folder')}<span class="side-name">${esc(folder.name)}</span>
    </div>`;
  }).join('');

  sidebar.innerHTML = `
    <div class="side-section">
      <div class="side-title-row"><span class="side-title">画师浏览</span></div>
      <div class="side-nav">
        <button class="side-item ${ui.folderId === 'all' ? 'is-active' : ''}" type="button" data-action="select-folder" data-id="all">
          ${icon('grid')}<span class="side-name">全部画师</span>
        </button>
        <button class="side-item ${ui.folderId === 'uncategorized' ? 'is-active' : ''}" type="button" data-action="select-folder" data-id="uncategorized">
          ${icon('folder')}<span class="side-name">未分类</span>
        </button>
      </div>
    </div>
    <div class="side-section">
      <div class="side-title-row">
        <span class="side-title">画师文件夹</span>
        <span class="side-title-actions">
          <button class="side-mini-btn" type="button" data-action="new-folder" title="新建文件夹" aria-label="新建文件夹">${icon('plus')}</button>
        </span>
      </div>
      <div class="side-nav">
        ${folderRows}
        <button class="add-cat-btn" type="button" data-action="new-folder">${icon('plus')} 新建文件夹</button>
        <button class="side-item" type="button" data-action="open-favorites">
          ${icon('sliders')}<span class="side-name">管理文件夹</span>
        </button>
      </div>
    </div>
    <div class="storage-card">
      <div class="storage-head">${icon('layers')} 本地存储</div>
      <div class="storage-meter" id="storageMeter"><span id="storageFill"></span></div>
      <div class="storage-meta">
        <span id="storageCounts">${state.artists.length} 画师 · ${state.strings.length} 画师串</span>
        <span id="storageSize">计算中</span>
      </div>
      <div class="storage-actions">
        <button class="btn btn-ghost" type="button" data-action="export-data">${icon('download')} 导出</button>
        <button class="btn btn-ghost" type="button" data-action="open-import">${icon('upload')} 导入</button>
      </div>
    </div>
    <div class="side-note">${icon('info')} 数据只保存在当前浏览器，换设备请先导出备份。</div>
  `;
  updateStorageUI();
}

function updateStorageUI(serialized) {
  const raw = serialized || JSON.stringify(state);
  const bytes = new Blob([raw]).size;
  const fill = $('#storageFill');
  const meter = $('#storageMeter');
  const counts = $('#storageCounts');
  const size = $('#storageSize');
  if (counts) counts.textContent = `${state.artists.length} 画师 · ${state.strings.length} 画师串`;
  if (size) size.textContent = `${formatBytes(bytes)} / 约 5 MB`;
  if (fill) fill.style.width = `${Math.min(100, (bytes / (5 * 1024 * 1024)) * 100)}%`;
  if (meter) meter.classList.toggle('is-warn', bytes > 3.8 * 1024 * 1024);
}

/* -------------------------
   Main & tabs
   ------------------------- */
function renderAll() {
  renderSidebar();
  renderMain();
  if (typeof updateTopChrome === 'function') updateTopChrome();
}

function renderMain() {
  const main = $('#main');
  if (!main) return;
  const tab = ui.tab;
  const meta = {
    artists: { eyebrow: 'Artist Library', title: '画师库', desc: '检索画师、整理分类，为每一位画师挑一张顺眼的封面。' },
    strings: { eyebrow: 'Prompt Strings', title: '画师串', desc: '把常用的组合收进来，随时复制、编辑、锁定与复用。' },
    random: { eyebrow: 'Random Studio', title: '随机抓取', desc: '从选定分类里抽签，组合出下一支值得尝试的画风。' },
    prompt: { eyebrow: 'Prompt Composer', title: '提示词版面', desc: '画师串、普通提示词、画质提示词三个板块独立编辑，按当前格式合并输出正向提示词。' },
    library: { eyebrow: 'Prompt Library', title: '提示词库', desc: '管理自己的普通提示词、画质提示词与画师串，导入分析后按类型填入任务版面。' },
    ai: { eyebrow: 'Vision Analysis', title: 'AI 图片分析', desc: '上传图片，用兼容 OpenAI 的接口分析画面，并把结果写回提示词。' },
    saves: { eyebrow: 'Saved Tasks', title: '保存模块', desc: '独立保存完整跑图提示词与例图，随时一键载入任务版面。' }
  }[tab] || { eyebrow: 'Studio', title: '工作台', desc: '' };

  let headActions = '';
  if (tab === 'artists') {
    headActions = `
      <button class="btn btn-ghost" type="button" data-action="open-import">${icon('upload')} 导入</button>
      <button class="btn btn-primary" type="button" data-action="open-artist-editor">${icon('plus')} 添加画师</button>`;
  } else if (tab === 'strings') {
    headActions = `<button class="btn btn-ghost" type="button" data-action="open-string-import" data-import-mode="library">${icon('upload')} 导入画师串</button>
      <button class="btn btn-primary" type="button" data-action="open-string-editor">${icon('plus')} 新建画师串</button>`;
  } else if (tab === 'prompt') {
    headActions = `<button class="btn btn-ghost" type="button" data-action="open-format-manager">${icon('sliders')} ${esc(currentFormatName())}</button>
      <button class="btn btn-ghost" type="button" data-action="open-favorites">${icon('folder')} 画师文件夹</button>`;
  } else if (tab === 'ai') {
    headActions = `<button class="btn btn-ghost" type="button" data-action="open-ai-settings">${icon('sliders')} API 设置</button>
      <button class="btn btn-ghost" type="button" data-action="open-analysis-records">${icon('book')} 分析记录</button>`;
  } else if (tab === 'library') {
    headActions = `<button class="btn btn-ghost" type="button" data-action="library-new">${icon('plus')} 新建提示词</button>
      <button class="btn btn-ghost" type="button" data-action="library-import">${icon('upload')} 导入</button>
      <button class="btn btn-primary" type="button" data-action="library-ai-pick">${icon('spark')} AI 选提示词</button>`;
  } else if (tab === 'saves') {
    headActions = `<button class="btn btn-ghost" type="button" data-save-action="new-record">${icon('plus')} 新建保存</button>
      <button class="btn btn-primary" type="button" data-action="open-save-current">${icon('download')} 保存当前提示词</button>`;
  } else if (state.artists.length === 0) {
    headActions = `<button class="btn btn-ghost" type="button" data-action="set-tab" data-tab="artists">${icon('grid')} 去添加画师</button>`;
  }

  const keepBar = (tab === 'strings' || tab === 'random') ? keepBarHTML() : '';
  const toolbar = (tab === 'random' || tab === 'prompt' || tab === 'library' || tab === 'ai' || tab === 'saves') ? '' : toolbarHTML(tab);

  main.innerHTML = `
    <section class="page-head">
      <div>
        <div class="eyebrow">${meta.eyebrow}</div>
        <h1>${meta.title}</h1>
        <p class="page-desc">${meta.desc}</p>
      </div>
      <div class="head-actions">${headActions}</div>
    </section>
    <div class="tabs" role="tablist" aria-label="工作区">
      <button class="tab ${tab === 'artists' ? 'is-active' : ''}" type="button" role="tab" data-action="set-tab" data-tab="artists" aria-selected="${tab === 'artists'}">
        ${icon('grid')} 画师库 <span class="tab-count">${state.artists.length}</span>
      </button>
      <button class="tab ${tab === 'strings' ? 'is-active' : ''}" type="button" role="tab" data-action="set-tab" data-tab="strings" aria-selected="${tab === 'strings'}">
        ${icon('layers')} 画师串 <span class="tab-count">${state.strings.length}</span>
      </button>
      <button class="tab ${tab === 'random' ? 'is-active' : ''}" type="button" role="tab" data-action="set-tab" data-tab="random" aria-selected="${tab === 'random'}">
        ${icon('dice')} 随机抓取
      </button>
      <button class="tab ${tab === 'prompt' ? 'is-active' : ''}" type="button" role="tab" data-action="set-tab" data-tab="prompt" aria-selected="${tab === 'prompt'}">
        ${icon('book')} 提示词
      </button>
      <button class="tab ${tab === 'ai' ? 'is-active' : ''}" type="button" role="tab" data-action="set-tab" data-tab="ai" aria-selected="${tab === 'ai'}">
        ${icon('spark')} AI 分析
      </button>
      <button class="tab ${tab === 'saves' ? 'is-active' : ''}" type="button" role="tab" data-action="set-tab" data-tab="saves" aria-selected="${tab === 'saves'}">
        ${icon('download')} 保存模块 <span class="tab-count">${state.saveModules.length}</span>
      </button>
    </div>
    ${keepBar}
    ${toolbar}
    <div class="content" id="contentArea"></div>
  `;
  renderContent();
}

function toolbarHTML(tab) {
  const isArtists = tab === 'artists';
  const sort = isArtists ? (state.settings.sortArtists || 'recent') : (state.settings.sortStrings || 'recent');
  const summary = isArtists
    ? `共 <strong>${filteredArtists().length}</strong> 位画师`
    : `共 <strong>${filteredStrings().length}</strong> 条画师串`;
  const placeholder = isArtists ? '在当前分类中筛选…' : '搜索名称或画师串…';
  return `
    <div class="toolbar">
      <div class="toolbar-left" id="toolbarSummary">
        <span class="result-summary">${summary}</span>
        ${activeFilterChipsHTML()}
        ${isArtists ? `<button class="btn btn-ghost btn-sm" type="button" data-action="toggle-artist-select">${featureUI.artistSelectMode ? '完成选择' : '选择'}</button>` : ''}
      </div>
      <div class="toolbar-right">
        <label class="local-search">
          ${icon('search')}
          <input id="localSearch" type="search" value="${esc(ui.search)}" placeholder="${placeholder}" aria-label="筛选当前列表">
        </label>
        <div class="select-wrap">
          <select id="sortSelect" aria-label="排序方式">
            <option value="recent" ${sort === 'recent' ? 'selected' : ''}>最近添加</option>
            <option value="name" ${sort === 'name' ? 'selected' : ''}>按名称</option>
            ${isArtists ? `<option value="works" ${sort === 'works' ? 'selected' : ''}>作品数量</option>` : ''}
          </select>
          ${icon('chevron-down', 'select-caret')}
        </div>
      </div>
    </div>
  `;
}

function updateToolbarSummary() {
  const summary = $('#toolbarSummary');
  if (!summary) return;
  const isArtists = ui.tab === 'artists';
  const count = isArtists ? filteredArtists().length : filteredStrings().length;
  const text = isArtists ? `共 <strong>${count}</strong> 位画师` : `共 <strong>${count}</strong> 条画师串`;
  summary.innerHTML = `<span class="result-summary">${text}</span>${activeFilterChipsHTML()}`;
}

function activeFilterChipsHTML() {
  const chips = [];
  if (ui.tab === 'artists' && ui.folderId && ui.folderId !== 'all') {
    const folder = state.folders.find(item => item.id === ui.folderId);
    const label = ui.folderId === 'uncategorized' ? '未分类' : (folder?.name || '文件夹');
    chips.push(`<span class="filter-chip">${icon('folder')} ${esc(label)}<button type="button" data-action="clear-folder" aria-label="清除文件夹筛选">${icon('close')}</button></span>`);
  }
  if (ui.search.trim()) {
    chips.push(`<span class="filter-chip">${icon('search')} ${esc(ui.search.trim())}<button type="button" data-action="clear-search" aria-label="清除搜索">${icon('close')}</button></span>`);
  }
  return chips.join('');
}

function keepBarHTML() {
  const kept = state.strings.find(s => s.id === state.keptStringId && s.locked) || state.strings.find(s => s.locked);
  if (!kept) return '';
  const keptOutput = stringOutput(kept);
  const lockedCount = state.strings.filter(s => s.locked).length;
  return `
    <div class="keep-bar">
      <div class="keep-icon">${icon('pin')}</div>
      <div class="keep-main">
        <div class="keep-label">当前保持</div>
        <div class="keep-name">
          <strong>${esc(kept.name)}</strong>
          <span class="keep-content">${esc(keptOutput)}</span>
        </div>
      </div>
      <div class="keep-actions">
        ${lockedCount > 1 ? `<span class="keep-extra">已锁定 ${lockedCount} 条</span>` : ''}
        <button class="btn btn-soft btn-sm" type="button" data-action="copy-string" data-id="${esc(kept.id)}">${icon('copy')} 复制</button>
        <button class="icon-btn" type="button" data-action="toggle-lock" data-id="${esc(kept.id)}" title="解除保持" aria-label="解除保持">${icon('close')}</button>
      </div>
    </div>
  `;
}

/* -------------------------
   Content
   ------------------------- */
function renderContent() {
  const area = $('#contentArea');
  if (!area) return;
  if (ui.tab === 'artists') area.innerHTML = artistsContentHTML();
  else if (ui.tab === 'strings') area.innerHTML = stringsContentHTML();
  else if (ui.tab === 'random') area.innerHTML = randomContentHTML();
  else if (ui.tab === 'prompt') area.innerHTML = renderPromptView();
  else if (ui.tab === 'library') { area.innerHTML = renderLibraryView(); renderLibraryList(); }
  else if (ui.tab === 'ai') area.innerHTML = renderAiView();
  else if (ui.tab === 'saves') area.innerHTML = renderSavesView();
  else area.innerHTML = artistsContentHTML();
  if (ui.tab === 'prompt') updatePromptPreview();
  updateToolbarSummary();
}

function artistsContentHTML() {
  const list = filteredArtists();
  if (!state.artists.length) {
    return emptyStateHTML({
      title: '把画师灵感，收进一个工作台',
      text: '从 Danbooru 检索画师、抓取作品，为每位画师挑封面。数据只留在本机，随时可以带走。',
      actions: `<button class="btn btn-primary" type="button" data-action="open-search">${icon('search')} 检索画师</button>
        <button class="btn btn-ghost" type="button" data-action="open-artist-editor">${icon('plus')} 手动添加</button>
        <button class="btn btn-ghost" type="button" data-action="open-import">${icon('upload')} 导入数据</button>`,
      note: '画师与作品通过 Danbooru 公开 API 获取，需要网络连接。'
    });
  }
  if (!list.length) {
    return emptyStateHTML({
      title: '当前筛选下没有画师',
      text: '换一个分类，或清除搜索条件再试试。',
      actions: `<button class="btn btn-soft" type="button" data-action="clear-filter">${icon('refresh')} 清除筛选</button>
        <button class="btn btn-ghost" type="button" data-action="open-artist-editor">${icon('plus')} 添加画师</button>`,
      filtered: true
    });
  }
  const selected = featureUI.artistSelection;
  const batchBar = featureUI.artistSelectMode ? `<div class="artist-batch-bar">
    <span class="result-summary">已选 <strong>${selected.size}</strong> 位画师</span>
    <span class="spacer"></span>
    <button class="btn btn-ghost btn-sm" type="button" data-action="batch-artist-select-all">全选当前</button>
    <button class="btn btn-ghost btn-sm" type="button" data-action="batch-artist-clear" ${selected.size ? '' : 'disabled'}>清除选择</button>
    <button class="btn btn-ghost btn-sm" type="button" data-action="batch-artist-purge" ${selected.size ? '' : 'disabled'}>${icon('image')} 只保留封面</button>
    <button class="btn btn-primary btn-sm" type="button" data-action="batch-artist-folders" ${selected.size ? '' : 'disabled'}>${icon('folder')} 加入文件夹</button>
  </div>` : '';
  return `${batchBar}<div class="artist-grid">${list.map((artist, index) => artistCardHTML(artist, index)).join('')}</div>`;
}

function stringsContentHTML() {
  const list = filteredStrings();
  if (!state.strings.length) {
    return emptyStateHTML({
      title: '把喜欢的组合留下来',
      text: '把常用画师组合保存为画师串，支持权重、排序、锁定与一键复制。',
      actions: `<button class="btn btn-primary" type="button" data-action="open-string-editor">${icon('plus')} 新建画师串</button>
        <button class="btn btn-ghost" type="button" data-action="set-tab" data-tab="random">${icon('dice')} 随机生成</button>`,
      note: '提示：锁定一条画师串后，它会成为「当前保持」，随机时固定拼入结果。'
    });
  }
  if (!list.length) {
    return emptyStateHTML({
      title: '当前筛选下没有画师串',
      text: '可以清除筛选，或者直接新建一条常用组合。',
      actions: `<button class="btn btn-soft" type="button" data-action="clear-filter">${icon('refresh')} 清除筛选</button>
        <button class="btn btn-ghost" type="button" data-action="open-string-editor">${icon('plus')} 新建画师串</button>`,
      filtered: true
    });
  }
  return `<div class="string-grid">${list.map((str, index) => stringCardHTML(str, index)).join('')}</div>`;
}

function emptyStateHTML({ title, text, actions = '', note = '', filtered = false }) {
  return `
    <div class="empty-state ${filtered ? 'filtered-empty' : ''}">
      <div class="empty-art">
        <span class="empty-card"></span>
        <span class="empty-card"></span>
        <span class="empty-card"></span>
        <span class="empty-spark">✦</span>
      </div>
      <h2>${esc(title)}</h2>
      <p>${esc(text)}</p>
      ${actions ? `<div class="empty-actions">${actions}</div>` : ''}
      ${note ? `<p class="empty-note">${esc(note)}</p>` : ''}
    </div>
  `;
}

/* -------------------------
   Cards
   ------------------------- */
function artistCardHTML(artist, index) {
  const covers = artist.covers || [];
  const cover = artistCover(artist);
  const coverIndex = clamp(artist.coverIndex, 0, Math.max(0, covers.length - 1));
  const initial = (artist.name || artist.tag || '?').trim().charAt(0).toUpperCase();
  const cats = foldersForArtist(artist.id).map(folder => `<span class="cat-chip"><span class="dot" style="--dot:${catColor(folder.name)}"></span>${esc(folder.name)}</span>`);
  const catsHTML = cats.slice(0, 2).join('') + (cats.length > 2 ? `<span class="cat-chip">+${cats.length - 2}</span>` : '');
  const sourceLabel = artist.posts ? `${formatNumber(artist.posts)} 投稿` : `${artist.works.length} 张图`;

  return `
    <article class="artist-card ${featureUI.artistSelection.has(artist.id) ? 'is-selected' : ''}" style="--i:${Math.min(index, 12)}">
      <div class="card-cover" data-action="open-artist" data-id="${esc(artist.id)}" role="button" tabindex="0" aria-label="查看 ${esc(artist.name)}">
        <span class="cover-fallback">${esc(initial)}</span>
        ${cover ? `<img class="cover-img" src="${esc(cover)}" alt="${esc(artist.name)} 的封面" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}
        <div class="cover-shade"></div>
        ${featureUI.artistSelectMode ? `<label class="artist-select-check"><input type="checkbox" data-artist-select="${esc(artist.id)}" ${featureUI.artistSelection.has(artist.id) ? 'checked' : ''}> 选择</label>` : ''}
        <button class="icon-btn cover-fav ${artist.favorite ? 'is-active' : ''}" type="button" data-action="toggle-favorite" data-kind="artist" data-id="${esc(artist.id)}" title="${artist.favorite ? '取消收藏' : '收藏画师'}" aria-label="${artist.favorite ? '取消收藏' : '收藏画师'}">
          ${icon(artist.favorite ? 'heart-fill' : 'heart')}
        </button>
        ${covers.length > 1 ? `
          <button class="cover-nav prev" type="button" data-action="cover-step" data-kind="artist" data-id="${esc(artist.id)}" data-dir="-1" aria-label="上一张封面">${icon('chevron-left')}</button>
          <button class="cover-nav next" type="button" data-action="cover-step" data-kind="artist" data-id="${esc(artist.id)}" data-dir="1" aria-label="下一张封面">${icon('chevron-right')}</button>
          <div class="cover-dots">
            ${covers.slice(0, 5).map((_, i) => `<button class="cover-dot ${i === coverIndex ? 'is-active' : ''}" type="button" data-action="set-cover" data-kind="artist" data-id="${esc(artist.id)}" data-index="${i}" aria-label="封面 ${i + 1}"></button>`).join('')}
          </div>
        ` : ''}
        <span class="cover-tag" title="${esc(artist.tag)}">${esc(artist.tag)}</span>
        <span class="cover-count">${icon('image')} ${artist.works.length} 张</span>
      </div>
      <div class="card-body">
        <div class="card-title-row">
          <h3 class="card-title" data-action="open-artist" data-id="${esc(artist.id)}" title="${esc(artist.name)}">${esc(artist.name)}</h3>
          <span class="card-sub">${esc(sourceLabel)}</span>
        </div>
        <div class="cat-row card-cats">${catsHTML || '<span class="cat-chip muted">未分类</span>'}</div>
        <div class="card-actions">
          <button class="btn btn-ghost" type="button" data-action="open-artist" data-id="${esc(artist.id)}">${icon('image')} 作品 ${artist.works.length}</button>
          <span class="spacer"></span>
          <button class="icon-btn" type="button" data-action="copy-tag" data-id="${esc(artist.id)}" title="复制画师标签" aria-label="复制画师标签">${icon('copy')}</button>
          <button class="icon-btn" type="button" data-action="open-add-to-string" data-id="${esc(artist.id)}" title="加入画师串" aria-label="加入画师串">${icon('plus')}</button>
        </div>
      </div>
    </article>
  `;
}

function stringCardHTML(str, index) {
  const explicitCover = stringCover(str);
  const explicitCoverIndex = clamp(str.coverIndex || 0, 0, Math.max(0, (str.covers?.length || 1) - 1));
  const items = stringItems(str);
  const formatted = stringOutput(str);
  const members = getLinkedArtists(str);
  const weightCount = items.filter(item => Number.isFinite(Number(item.weight))).length;
  let coverHTML = '';
  if (explicitCover) {
    const initial = (str.name || '串').trim().charAt(0);
    coverHTML = `<span class="cover-fallback">${esc(initial)}</span><img class="cover-img" src="${esc(explicitCover)}" alt="${esc(str.name)} 的封面" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
  } else {
    coverHTML = `<div class="cover-empty">${icon('upload')}<span>请上传跑图结果作为封面</span></div>`;
  }
  const sourceLabel = str.coverSource === 'artist' ? '画师作品'
    : str.coverSource === 'local' ? '本地上传'
      : str.coverSource === 'user' ? '用户跑图 / 例图' : '';
  const cats = [];
  const catsHTML = '';

  return `
    <article class="string-card ${str.locked ? 'is-locked' : ''}" style="--i:${Math.min(index, 12)}">
      <div class="card-cover string-cover" data-action="open-string-cover" data-id="${esc(str.id)}" role="button" tabindex="0" aria-label="管理 ${esc(str.name)} 的封面">
        ${coverHTML}
        <div class="cover-shade"></div>
        ${str.locked ? `<span class="lock-badge">${icon('pin')} 保持中</span>` : ''}
        ${sourceLabel ? `<span class="cover-source-badge">${esc(sourceLabel)}</span>` : ''}
        <button class="icon-btn cover-fav ${str.favorite ? 'is-active' : ''}" type="button" data-action="toggle-favorite" data-kind="string" data-id="${esc(str.id)}" title="${str.favorite ? '取消收藏' : '收藏画师串'}" aria-label="${str.favorite ? '取消收藏' : '收藏画师串'}">
          ${icon(str.favorite ? 'heart-fill' : 'heart')}
        </button>
        ${explicitCover && str.covers.length > 1 ? `
          <button class="cover-nav prev" type="button" data-action="cover-step" data-kind="string" data-id="${esc(str.id)}" data-dir="-1" aria-label="上一张封面">${icon('chevron-left')}</button>
          <button class="cover-nav next" type="button" data-action="cover-step" data-kind="string" data-id="${esc(str.id)}" data-dir="1" aria-label="下一张封面">${icon('chevron-right')}</button>
          <div class="cover-dots">
            ${str.covers.slice(0, 5).map((_, i) => `<button class="cover-dot ${i === explicitCoverIndex ? 'is-active' : ''}" type="button" data-action="set-cover" data-kind="string" data-id="${esc(str.id)}" data-index="${i}" aria-label="封面 ${i + 1}"></button>`).join('')}
          </div>
        ` : ''}
        <span class="cover-tag">${esc(currentFormatName())} · ${items.length} 标签</span>
      </div>
      <div class="card-body">
        <div class="card-title-row">
          <h3 class="card-title" data-action="open-string-editor" data-id="${esc(str.id)}" title="${esc(str.name)}">${esc(str.name)}</h3>
        </div>
        <p class="prompt-preview" title="${esc(str.content)}">${esc(str.content || '空白画师串')}</p>
        <div class="card-actions">
          <button class="btn btn-soft" type="button" data-action="copy-string" data-id="${esc(str.id)}">${icon('copy')} 复制画师串</button>
          <span class="spacer"></span>
          <button class="icon-btn pin-btn ${str.locked ? 'is-active' : ''}" type="button" data-action="toggle-lock" data-id="${esc(str.id)}" title="${str.locked ? '解除保持' : '锁定并保持'}" aria-label="${str.locked ? '解除保持' : '锁定并保持'}">${icon('pin')}</button>
          <button class="icon-btn" type="button" data-action="open-string-weights" data-id="${esc(str.id)}" title="编辑权重" aria-label="编辑权重">${icon('sliders')}</button>
          <button class="icon-btn" type="button" data-action="open-large-editor" data-id="${esc(str.id)}" title="打开大窗口编辑" aria-label="打开大窗口编辑">${icon('layers')}</button>
          <button class="icon-btn" type="button" data-action="open-string-editor" data-id="${esc(str.id)}" title="编辑画师串" aria-label="编辑画师串">${icon('edit')}</button>
        </div>
      </div>
    </article>
  `;
}

/* -------------------------
   Random studio
   ------------------------- */
function getRandomPool() {
  const settings = state.settings.random;
  const folderIds = settings.folderIds || [];
  if (folderIds.length) {
    const ids = new Set(state.folders.filter(folder => folderIds.includes(folder.id)).flatMap(folder => folder.artistIds));
    return state.artists.filter(artist => ids.has(artist.id) && (typeof yearRuleAllowsArtist !== 'function' || yearRuleAllowsArtist(artist)));
  }
  return state.artists.filter(artist => typeof yearRuleAllowsArtist !== 'function' || yearRuleAllowsArtist(artist));
}

function randomContentHTML() {
  const settings = state.settings.random;
  const weights = settings.weights;
  const pool = getRandomPool();
  const locked = state.strings.filter(s => s.locked && s.content.trim());
  const lockedIds = settings.lockedIds || [];
  const effectiveLocked = lockedIds.length ? locked.filter(str => lockedIds.includes(str.id)) : locked;
  const folderIds = settings.folderIds || [];
  const folderChips = state.folders.map(folder => {
    const on = folderIds.includes(folder.id);
    return `<label class="scope-chip ${on ? 'on' : ''}">
      <input type="checkbox" data-random-folder="${esc(folder.id)}" ${on ? 'checked' : ''}>
      ${icon('folder')} ${esc(folder.name)}
    </label>`;
  }).join('');

  const lockedHTML = locked.length
    ? locked.map(s => {
        const checked = !lockedIds.length || lockedIds.includes(s.id);
        return `<label class="scope-chip ${checked ? 'on' : ''}" style="width:100%"><input type="checkbox" data-random-locked="${esc(s.id)}" ${checked ? 'checked' : ''}>${icon('pin')} ${esc(s.name)}</label>`;
      }).join('')
    : '<div class="hint">还没有锁定画师串。锁定后会作为固定项参与随机。</div>';

  return `
    <div class="random-layout">
      <section class="panel settings-panel">
        <div class="panel-title">${icon('sliders')} 随机设置</div>
        <p class="panel-desc">从画师文件夹或全部画师库抽取。锁定画师串会固定保留，锁定串中的画师不参与随机池。</p>

        <div class="setting-block">
          <div class="setting-label">
            <span>画师来源</span>
            <button class="link-btn" type="button" data-action="folder-scope-none">全部画师库</button>
          </div>
          <div class="scope-grid" id="folderScopeGrid">
            ${folderChips || '<div class="scope-empty">还没有画师文件夹；未选择文件夹时会从全部画师库抽取。</div>'}
          </div>
          <div class="hint" style="margin-top:7px">${folderIds.length ? `只从所选 ${folderIds.length} 个文件夹抽取` : `未选择文件夹：从全部画师库抽取（${pool.length} 位）`}</div>
        </div>

        <div class="setting-block">
          <div class="setting-row">
            <div class="setting-row-copy"><strong>生成条数</strong><small>一次生成几条候选画师串</small></div>
            <div class="stepper">
              <button type="button" data-action="random-step" data-field="count" data-delta="-1" ${settings.count <= 1 ? 'disabled' : ''} aria-label="减少生成条数">${icon('chevron-down')}</button>
              <span class="stepper-value">${settings.count}</span>
              <button type="button" data-action="random-step" data-field="count" data-delta="1" ${settings.count >= 8 ? 'disabled' : ''} aria-label="增加生成条数">${icon('chevron-up')}</button>
            </div>
          </div>
          <div class="setting-row">
            <div class="setting-row-copy"><strong>每串追加画师数</strong><small>锁定串之外再随机加入几位画师</small></div>
            <div class="stepper">
              <button type="button" data-action="random-step" data-field="per" data-delta="-1" ${settings.per <= 1 ? 'disabled' : ''} aria-label="减少画师数">${icon('minus')}</button>
              <span class="stepper-value">${settings.per}</span>
              <button type="button" data-action="random-step" data-field="per" data-delta="1" ${settings.per >= 6 ? 'disabled' : ''} aria-label="增加画师数">${icon('plus')}</button>
            </div>
          </div>
          <div class="setting-row">
            <div class="setting-row-copy"><strong>允许重复</strong><small>同一串内可以重复抽到画师</small></div>
            <label class="switch"><input type="checkbox" data-random-setting="allowDup" ${settings.allowDup ? 'checked' : ''}><span class="switch-track"></span></label>
          </div>
          <div class="setting-row">
            <div class="setting-row-copy"><strong>处理方式</strong><small>锁定串与随机新增项如何组合</small></div>
            <select class="random-mode-select" data-random-setting="mode">
              <option value="append" ${settings.mode === 'append' ? 'selected' : ''}>追加模式</option>
              <option value="combine" ${settings.mode === 'combine' ? 'selected' : ''}>组合模式</option>
              <option value="independent" ${settings.mode === 'independent' ? 'selected' : ''}>独立模式</option>
            </select>
          </div>
          <div class="hint" style="margin-top:5px">${settings.mode === 'append' ? '追加：每条结果从一个锁定串出发，再追随机画师。' : settings.mode === 'combine' ? '组合：所有锁定串合并成一个基础，再追随机画师。' : '独立：锁定串原样输出，随机画师单独生成结果。'}</div>
        </div>

        <div class="setting-block">
          <div class="setting-row">
            <div class="setting-row-copy"><strong>随机权重</strong><small>当前格式：${esc(currentFormatName())}${formatSupportsWeight() ? '' : '（此格式不输出权重）'}</small></div>
            <label class="switch"><input type="checkbox" data-random-weight="enabled" ${weights.enabled ? 'checked' : ''}><span class="switch-track"></span></label>
          </div>
          ${weights.enabled ? `
            <div class="weight-settings-grid">
              <label class="mini-field">最小权重<input type="number" min="0.1" max="10" step="0.05" data-random-weight="min" value="${weights.min}"></label>
              <label class="mini-field">最大权重<input type="number" min="0.1" max="10" step="0.05" data-random-weight="max" value="${weights.max}"></label>
              <label class="mini-field">精度<select data-random-weight="precision"><option value="1" ${weights.precision === 1 ? 'selected' : ''}>1 位</option><option value="2" ${weights.precision === 2 ? 'selected' : ''}>2 位</option></select></label>
              <label class="mini-field">作用对象<select data-random-weight="target"><option value="per" ${weights.target === 'per' ? 'selected' : ''}>每画师单独</option><option value="whole" ${weights.target === 'whole' ? 'selected' : ''}>整串统一</option></select></label>
            </div>
            <div class="setting-row"><div class="setting-row-copy"><strong>允许重复权重</strong><small>关闭时尽量为每个画师生成不同权重</small></div><label class="switch"><input type="checkbox" data-random-weight="allowDup" ${weights.allowDup ? 'checked' : ''}><span class="switch-track"></span></label></div>
            <div class="setting-row"><div class="setting-row-copy"><strong>保留锁定串权重</strong><small>锁定画师串及其权重不参与随机</small></div><label class="switch"><input type="checkbox" data-random-weight="preserveLocked" ${weights.preserveLocked ? 'checked' : ''}><span class="switch-track"></span></label></div>
          ` : ''}
        </div>

        <div class="setting-block">
          <div class="setting-label"><span>已锁定 / 保持</span><span class="hint">${effectiveLocked.length} / ${locked.length} 条参与</span></div>
          <div class="scope-grid" style="flex-direction:column">${lockedHTML}</div>
        </div>

        <button class="random-generate" type="button" data-action="random-generate">${icon('dice')} 随机抓取画师串</button>
        <p class="random-hint">结果严格按「${esc(currentFormatName())}」输出；锁定串及其权重会作为固定项保留。</p>
      </section>

      <section class="results-panel">
        <div class="results-head">
          <div class="results-title">
            <h2>本次结果</h2>
            <span>${ui.randomResults.length ? `${ui.randomResults.length} 条候选` : '等待抽取'}</span>
          </div>
          ${ui.randomResults.length ? `<div class="results-actions">
            <button class="btn btn-soft btn-sm" type="button" data-action="random-copy-all">${icon('copy')} 全部复制</button>
          </div>` : ''}
        </div>
        <div id="randomResultsArea">${randomResultsHTML()}</div>
      </section>
    </div>
  `;
}

function randomResultsHTML() {
  if (!ui.randomResults.length) {
    return `
      <div class="random-empty">
        <div class="random-empty-art">${icon('dice')}</div>
        <h3>让灵感掷一次骰子</h3>
        <p>选好分类范围，设置数量，然后点击「随机抓取画师串」。<br>锁定一条常用串，它会连同权重固定在每次结果里。</p>
      </div>
    `;
  }
  return `<div class="result-list">
    ${ui.randomResults.map((result, index) => {
      const members = (result.artistIds || []).map(id => state.artists.find(a => a.id === id)).filter(Boolean);
      const thumbs = members.slice(0, 6).map(a => {
        const cover = artistCover(a);
        return cover ? `<img class="member-thumb" src="${esc(cover)}" alt="${esc(a.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '';
      }).join('');
      const content = formatItemsForFormat(result.items || [], currentFormat());
      const weightCount = (result.items || []).filter(item => Number.isFinite(Number(item.weight))).length;
      return `<article class="result-card" style="--i:${index}">
        <div class="result-head">
          <span class="result-index">${String(index + 1).padStart(2, '0')}</span>
          <span class="result-title">候选画师串 <span class="format-badge">${esc(currentFormatName())}</span></span>
          <div class="result-actions">
            <button class="icon-btn" type="button" data-action="random-copy" data-index="${index}" title="复制这条" aria-label="复制这条">${icon('copy')}</button>
            <button class="icon-btn" type="button" data-action="random-favorite" data-index="${index}" title="收藏为新画师串" aria-label="收藏为新画师串">${icon('heart')}</button>
            <button class="icon-btn" type="button" data-action="random-save-module" data-index="${index}" title="加入保存模块" aria-label="加入保存模块">${icon('download')}</button>
            <button class="icon-btn" type="button" data-action="random-insert-prompt" data-index="${index}" title="写入提示词版面" aria-label="写入提示词版面">${icon('book')}</button>
            <button class="icon-btn result-save" type="button" data-action="random-save" data-index="${index}" title="存为画师串" aria-label="存为画师串">${icon('plus')}</button>
          </div>
        </div>
        <div class="result-content">${esc(content)}</div>
        <div class="result-split"><span>${icon('pin')} 锁定：${result.lockedNames?.length ? esc(result.lockedNames.join('、')) : '无'}</span><span>${icon('plus')} 新增：${result.pickedTags?.length ? esc(result.pickedTags.join('、')) : '无'}</span></div>
        <div class="result-foot">
          <div class="result-members">${thumbs || `<span class="result-note">${icon('tag')} 自由标签组合</span>`}${members.length > 6 ? `<span class="result-member-more">+${members.length - 6}</span>` : ''}</div>
          <span class="result-note">${weightCount ? `${icon('sliders')} ${weightCount} 个权重 · ` : ''}${result.lockedIds?.length ? `${icon('pin')} 含 ${result.lockedIds.length} 条锁定串` : `${members.length} 位画师`}</span>
        </div>
      </article>`;
    }).join('')}
  </div>`;
}

function buildWeightedResultItems(locked, picked, settings) {
  const config = settings.weights;
  const supports = formatSupportsWeight();
  const lockedItems = locked.flatMap(str => stringItems(str).map(item => ({
    ...item,
    weightLocked: true
  })));
  const pickedItems = picked.map(artist => ({
    tag: artist.tag,
    weight: null,
    weightLocked: false
  }));
  const items = [...lockedItems, ...pickedItems];
  if (config.enabled && supports) {
    if (config.target === 'whole') {
      const weight = randomWeightValue(config.min, config.max, config.precision);
      for (const item of items) {
        if (item.weightLocked && config.preserveLocked) continue;
        item.weight = weight;
      }
    } else {
      const used = new Set();
      for (const item of items) {
        if (item.weightLocked && config.preserveLocked) continue;
        const weight = randomWeightValue(config.min, config.max, config.precision, config.allowDup ? null : used);
        item.weight = weight;
        if (!config.allowDup) used.add(weight);
      }
    }
  }
  return { items, supportsWeight: supports };
}

function pickRandomArtists(pool, per, settings, excludedKeys) {
  const picked = [];
  const used = new Set();
  let guard = 0;
  while (picked.length < per && guard < per * 120) {
    guard++;
    if (!pool.length) break;
    const candidate = pool[Math.floor(Math.random() * pool.length)];
    if (excludedKeys.has(tagKey(candidate.tag))) {
      if (used.size + excludedKeys.size >= pool.length) break;
      continue;
    }
    if (!settings.allowDup && used.has(candidate.id)) {
      if (used.size >= pool.length) break;
      continue;
    }
    used.add(candidate.id);
    picked.push(candidate);
  }
  return picked;
}

function randomResultFrom(baseLocked, picked, settings, mode) {
  const { items } = buildWeightedResultItems(baseLocked, picked, settings);
  if (!items.length) return null;
  const content = formatItemsForFormat(items, currentFormat());
  if (!content.trim()) return null;
  const lockedArtists = baseLocked.flatMap(str => getLinkedArtists(str));
  const artistIds = uniqueBy([...lockedArtists, ...picked], a => a.id).map(a => a.id);
  return {
    id: uid('res'),
    content,
    items,
    artistIds,
    lockedIds: baseLocked.map(str => str.id),
    lockedNames: baseLocked.map(str => str.name),
    pickedTags: picked.map(artist => artist.tag),
    mode,
    formatId: state.currentFormatId,
    formatName: currentFormatName()
  };
}

function generateRandom() {
  if (typeof validateYearLimitsForRandom === 'function' && !validateYearLimitsForRandom()) return;
  const settings = state.settings.random;
  const mode = settings.mode || 'append';
  const pool = getRandomPool();
  const lockedAll = state.strings.filter(s => s.locked && stringItems(s).length);
  const selectedLockedIds = settings.lockedIds || [];
  const locked = selectedLockedIds.length ? lockedAll.filter(str => selectedLockedIds.includes(str.id)) : lockedAll;
  if (!pool.length && !locked.length) {
    toast('当前范围内没有画师，请先添加画师或调整文件夹 / 分类范围', 'error');
    return;
  }
  if (settings.weights.enabled && !formatSupportsWeight()) {
    toast(`当前格式「${currentFormatName()}」不输出权重，本次随机不会包含权重；可切换格式 C 或自定义带 {weight} 的模板`, 'info', 5200);
  }
  const count = clamp(settings.count, 1, 8);
  const per = clamp(settings.per, 1, 6);
  const lockedTagKeys = new Set(locked.flatMap(s => stringItems(s)).map(item => tagKey(item.tag)));
  const results = [];
  const seen = new Set();

  const pushResult = result => {
    if (!result || seen.has(result.content)) return;
    seen.add(result.content);
    results.push(result);
  };

  if (mode === 'independent') {
    for (const str of locked) {
      const items = stringItems(str).map(item => ({ ...item, weightLocked: true }));
      const content = formatItemsForFormat(items, currentFormat());
      if (!content.trim()) continue;
      const artists = getLinkedArtists(str);
      results.push({
        id: uid('res'),
        content,
        items,
        artistIds: artists.map(artist => artist.id),
        lockedIds: [str.id],
        lockedNames: [str.name],
        pickedTags: [],
        mode,
        formatId: state.currentFormatId,
        formatName: currentFormatName()
      });
    }
    for (let i = 0; i < count; i++) {
      const picked = pickRandomArtists(pool, per, settings, lockedTagKeys);
      pushResult(randomResultFrom([], picked, settings, mode));
    }
  } else {
    for (let i = 0; i < count; i++) {
      const baseLocked = mode === 'combine'
        ? locked
        : (locked.length ? [locked[i % locked.length]] : []);
      const picked = pickRandomArtists(pool, per, settings, lockedTagKeys);
      pushResult(randomResultFrom(baseLocked, picked, settings, mode));
    }
  }

  if (!results.length) {
    toast('本次没有生成内容，请检查范围或设置', 'error');
    return;
  }
  ui.randomResults = results;
  renderContent();
  toast(`已生成 ${results.length} 条画师串 · ${currentFormatName()}`, 'success');
}

function saveRandomResult(index) {
  const result = ui.randomResults[index];
  if (!result) return;
  const items = normalizeStringItems(result.items, result.content);
  const scopeCats = (state.settings.random.scope || []).filter(id => id !== '__uncat__' && getCategory(id));
  state.strings.push({
    id: uid('s'),
    name: `随机串 ${formatTime()}`,
    content: formatItemsForFormat(items, currentFormat()),
    items,
    categories: scopeCats,
    covers: [],
    coverIndex: 0,
    coverSource: '',
    favorite: false,
    locked: false,
    createdAt: Date.now()
  });
  persist();
  renderAll();
  toast('已存为画师串，可到「画师串」里继续编辑', 'success', 3400);
}

function saveRandomResultToModule(index) {
  const result = ui.randomResults[index];
  if (!result) return;
  const items = normalizeStringItems(result.items, result.content);
  state.saveModules.unshift({
    id: uid('save'),
    title: `随机结果 ${formatTime()}`,
    string: formatItemsForFormat(items, currentFormat()),
    normal: '',
    quality: '',
    formatId: state.currentFormatId,
    note: '来自随机抓取',
    tags: '随机',
    categories: [],
    attachments: [],
    createdAt: Date.now()
  });
  persist();
  renderAll();
  toast('已加入保存模块', 'success', 3000);
}

/* -------------------------
   Purge works, keep cover
   ------------------------- */
function purgeArtistsKeepCover(ids) {
  const artists = [...new Set(ids || [])].map(id => state.artists.find(artist => artist.id === id)).filter(Boolean);
  if (!artists.length) return;
  const missing = artists.filter(artist => !artistCover(artist));
  if (missing.length) {
    toast(`有 ${missing.length} 位画师还没有封面，请先设置封面后再清除`, 'error', 4600);
    return;
  }
  const rows = artists.map(artist => {
    const cover = artistCover(artist);
    const extraCovers = Math.max(0, (artist.covers || []).length - 1);
    const count = artist.works.length + extraCovers;
    return { artist, cover, count };
  });
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const body = `
    <div class="notice warn">${icon('info')}<span>只保留每位画师当前封面，清除其他作品图片与候选封面 URL。此操作不可恢复。</span></div>
    <div class="template-list" style="margin-top:10px">${rows.map(row => `
      <div class="template-row">
        <div class="fav-cover" style="width:48px;height:58px">${row.cover ? `<img src="${esc(row.cover)}" alt="" referrerpolicy="no-referrer">` : ''}</div>
        <div class="template-info">
          <strong>${esc(row.artist.name)}</strong>
          <span>保留当前封面 · 将清除 ${row.count} 张</span>
        </div>
      </div>
    `).join('')}</div>
    <div class="hint" style="margin-top:8px">共保留 ${rows.length} 张封面，将清除 ${total} 张图片 / URL。</div>
  `;
  const modal = openModal({
    title: '只保留封面',
    subtitle: '清除预览',
    titleIcon: 'image',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-danger" type="button" id="confirmPurgeBtn">${icon('trash')} 确认清除 ${total} 张</button>`
  });
  if (!modal) return;
  modal.querySelector('#confirmPurgeBtn')?.addEventListener('click', () => {
    for (const row of rows) {
      row.artist.works = [];
      row.artist.covers = [row.cover];
      row.artist.coverIndex = 0;
    }
    persist();
    closeModal();
    renderAll();
    toast(`已只保留封面，清除 ${total} 张图片 / URL`, 'success', 3600);
  });
}

function purgeStringCoversKeepCurrent(str) {
  if (!str) return;
  const current = (str.covers || [])[str.coverIndex] || '';
  if (!current) { toast('这条画师串还没有封面，请先上传跑图或选择封面', 'info', 3600); return; }
  const extra = Math.max(0, (str.covers || []).length - 1);
  showConfirm({
    title: '只保留当前封面？',
    text: `将保留当前封面，清除另外 ${extra} 张候选封面。此操作不可恢复。`,
    confirmText: '只保留封面',
    onConfirm: () => {
      str.covers = [current];
      str.coverIndex = 0;
      persist();
      closeModal();
      renderAll();
      toast('已只保留当前封面', 'success');
    }
  });
}

/* -------------------------
   Events
   ------------------------- */
function bindGlobalEvents() {
  document.addEventListener('click', onGlobalClick);
  document.addEventListener('change', onGlobalChange);
  document.addEventListener('input', onGlobalInput);
  document.addEventListener('keydown', onGlobalKeydown);
  document.addEventListener('error', onImageError, true);
}

function onGlobalClick(event) {
  if (event.target.closest('[data-artist-select]')) return;
  const actionEl = event.target.closest('[data-action]');
  if (!actionEl || actionEl.disabled) return;
  const action = actionEl.dataset.action;
  const id = actionEl.dataset.id || '';
  const kind = actionEl.dataset.kind || '';

  switch (action) {
    case 'go-home':
      event.preventDefault();
      ui.tab = 'artists';
      ui.categoryId = 'all';
      ui.search = '';
      persist();
      renderAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'set-tab':
      event.preventDefault();
      ui.tab = ['artists', 'strings', 'random', 'prompt', 'library', 'ai', 'saves'].includes(actionEl.dataset.tab) ? actionEl.dataset.tab : 'artists';
      ui.search = '';
      persist();
      renderAll();
      break;
    case 'select-category':
      ui.categoryId = id || 'all';
      persist();
      renderSidebar();
      renderMain();
      break;
    case 'select-folder':
      ui.folderId = id || 'all';
      ui.tab = 'artists';
      ui.search = '';
      persist();
      renderAll();
      break;
    case 'clear-folder':
      ui.folderId = 'all';
      persist();
      renderAll();
      break;
    case 'new-folder':
      if (typeof openFolderEditor === 'function') openFolderEditor(null);
      break;
    case 'clear-category':
      ui.categoryId = 'all';
      persist();
      renderSidebar();
      renderMain();
      break;
    case 'clear-search':
      ui.search = '';
      renderMain();
      break;
    case 'clear-filter':
      ui.categoryId = 'all';
      ui.search = '';
      persist();
      renderSidebar();
      renderMain();
      break;
    case 'open-search':
      event.preventDefault();
      if (event.target.id === 'globalSearchInput') return;
      openSearchModal($('#globalSearchInput')?.value || '');
      break;
    case 'open-import':
      openImportModal();
      break;
    case 'export-data':
      exportData();
      break;
    case 'toggle-artist-select':
      event.preventDefault();
      featureUI.artistSelectMode = !featureUI.artistSelectMode;
      featureUI.artistSelection.clear();
      renderContent();
      break;
    case 'batch-artist-select-all':
      event.preventDefault();
      filteredArtists().forEach(artist => featureUI.artistSelection.add(artist.id));
      renderContent();
      break;
    case 'batch-artist-clear':
      event.preventDefault();
      featureUI.artistSelection.clear();
      renderContent();
      break;
    case 'batch-artist-folders':
      event.preventDefault();
      if (featureUI.artistSelection.size) openAddArtistsToFolders([...featureUI.artistSelection]);
      break;
    case 'batch-artist-purge':
      event.preventDefault();
      if (featureUI.artistSelection.size && typeof purgeArtistsKeepCover === 'function') {
        purgeArtistsKeepCover([...featureUI.artistSelection]);
      }
      break;
    case 'save-now':
      saveNow();
      break;
    case 'open-storage-settings':
      openStorageSettings();
      break;
    case 'open-help':
      openHelpModal();
      break;
    case 'add-category':
      openCategoryModal();
      break;
    case 'rename-cat':
      openCategoryModal(id);
      break;
    case 'delete-cat':
      confirmDeleteCategory(id);
      break;
    case 'inline-add-cat': {
      event.preventDefault();
      const picker = actionEl.closest('.cat-picker');
      const input = picker?.querySelector('.cat-inline input');
      const name = input?.value.trim();
      if (!name) { input?.focus(); break; }
      const existing = state.categories.find(c => c.name.toLowerCase() === name.toLowerCase());
      const category = createCategory(name);
      if (!category) break;
      persist();
      renderSidebar();
      if (!existing) {
        const options = picker.querySelector('.cat-options');
        options?.querySelector('.hint')?.remove();
        options?.insertAdjacentHTML('beforeend', catChoiceHTML(category, true));
        const addedInput = options ? Array.from(options.querySelectorAll('input[type="checkbox"]')).find(input => input.value === category.id) : null;
        addedInput?.dispatchEvent(new Event('change', { bubbles: true }));
        toast(`已新建分类「${category.name}」`, 'success', 1800);
      } else {
        toast('该分类已存在', 'info', 1800);
      }
      if (input) input.value = '';
      break;
    }
    case 'open-artist':
      openArtistDetail(id);
      break;
    case 'open-artist-editor':
      openArtistEditor(id || null);
      break;
    case 'open-string-editor':
      openStringEditor(id || null);
      break;
    case 'open-string-cover':
      openStringCoverModal(id);
      break;
    case 'open-add-to-string':
      openAddToStringModal(id);
      break;
    case 'toggle-favorite':
      toggleFavorite(kind, id);
      break;
    case 'set-cover':
      setCover(kind, id, Number(actionEl.dataset.index));
      break;
    case 'cover-step':
      stepCover(kind, id, actionEl.dataset.dir);
      break;
    case 'copy-tag': {
      const artist = state.artists.find(a => a.id === id);
      if (artist) copyText(artist.tag, '画师标签已复制');
      break;
    }
    case 'copy-string': {
      const str = state.strings.find(s => s.id === id);
      if (str) copyText(stringOutput(str), `已按「${currentFormatName()}」复制`);
      break;
    }
    case 'toggle-lock':
      toggleStringLock(id);
      break;
    case 'random-step': {
      const field = actionEl.dataset.field === 'per' ? 'per' : 'count';
      const delta = Number(actionEl.dataset.delta) || 0;
      const max = field === 'count' ? 8 : 6;
      state.settings.random[field] = clamp((Number(state.settings.random[field]) || 1) + delta, 1, max);
      persist();
      renderContent();
      break;
    }
    case 'scope-all':
      state.settings.random.scope = [
        ...state.categories.map(c => c.id),
        ...(state.artists.some(a => !a.categories.length) ? ['__uncat__'] : [])
      ];
      persist();
      renderContent();
      break;
    case 'scope-none':
      state.settings.random.scope = [];
      persist();
      renderContent();
      break;
    case 'folder-scope-none':
      state.settings.random.folderIds = [];
      persist();
      renderContent();
      break;
    case 'random-generate':
      generateRandom();
      break;
    case 'random-copy-all':
      copyText(ui.randomResults.map(r => formatItemsForFormat(randomResultItems(r), currentFormat())).join('\n'), `全部结果已按「${currentFormatName()}」复制`);
      break;
    case 'random-copy': {
      const result = ui.randomResults[Number(actionEl.dataset.index)];
      if (result) copyText(formatItemsForFormat(randomResultItems(result), currentFormat()), `已按「${currentFormatName()}」复制`);
      break;
    }
    case 'random-save':
      saveRandomResult(Number(actionEl.dataset.index));
      break;
    case 'random-save-module':
      saveRandomResultToModule(Number(actionEl.dataset.index));
      break;
  }
}

function onGlobalChange(event) {
  const target = event.target;
  if (target.matches('[data-artist-select]')) {
    const id = target.dataset.artistSelect;
    if (target.checked) featureUI.artistSelection.add(id);
    else featureUI.artistSelection.delete(id);
    target.closest('.artist-card')?.classList.toggle('is-selected', target.checked);
    const bar = $('.artist-batch-bar .result-summary');
    if (bar) bar.innerHTML = `已选 <strong>${featureUI.artistSelection.size}</strong> 位画师`;
    document.querySelectorAll('[data-action="batch-artist-folders"], [data-action="batch-artist-purge"], [data-action="batch-artist-clear"]').forEach(button => {
      button.disabled = !featureUI.artistSelection.size;
    });
    return;
  }
  if (target.id === 'sortSelect') {
    if (ui.tab === 'artists') state.settings.sortArtists = target.value;
    else state.settings.sortStrings = target.value;
    persist();
    renderContent();
    return;
  }
  if (target.matches('[data-cat]') && target.closest('#scopeGrid')) {
    const cat = target.dataset.cat;
    const scope = new Set(state.settings.random.scope || []);
    if (target.checked) scope.add(cat); else scope.delete(cat);
    state.settings.random.scope = [...scope];
    persist();
    target.closest('.scope-chip')?.classList.toggle('on', target.checked);
    const counter = $('#randomPoolCount');
    if (counter) counter.textContent = `范围内 ${getRandomPool().length} 位画师`;
    return;
  }
  if (target.matches('[data-random-locked]')) {
    const locked = state.strings.filter(str => str.locked && str.content.trim());
    const selected = [...document.querySelectorAll('[data-random-locked]:checked')].map(input => input.dataset.randomLocked);
    state.settings.random.lockedIds = selected.length >= locked.length ? [] : selected;
    persist();
    renderContent();
    return;
  }
  if (target.matches('[data-random-folder]')) {
    const id = target.dataset.randomFolder;
    const set = new Set(state.settings.random.folderIds || []);
    if (target.checked) set.add(id); else set.delete(id);
    state.settings.random.folderIds = [...set];
    persist();
    renderContent();
    return;
  }
  if (target.matches('[data-random-setting]')) {
    const key = target.dataset.randomSetting;
    if (key === 'mode') state.settings.random.mode = target.value;
    else state.settings.random[key] = !!target.checked;
    if (key === 'mode') state.settings.random.combine = target.value !== 'independent';
    persist();
    renderContent();
  }
}

function onGlobalInput(event) {
  if (event.target.id === 'localSearch') {
    ui.search = event.target.value;
    renderContent();
    updateToolbarSummary();
  }
}

function onGlobalKeydown(event) {
  if (event.key === 'Escape') {
    if (typeof handleEscapeLayers === 'function' && handleEscapeLayers()) return;
  }
  if (event.key === 'Enter' && event.target.matches('.cat-inline input')) {
    event.preventDefault();
    event.target.closest('.cat-inline')?.querySelector('[data-action="inline-add-cat"]')?.click();
    return;
  }
  if (event.key === 'Enter' && event.target.id === 'globalSearchInput') {
    event.preventDefault();
    openSearchModal(event.target.value || '');
    return;
  }
  if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
    const tag = document.activeElement?.tagName;
    if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) && !document.querySelector('.modal-layer')) {
      event.preventDefault();
      $('#globalSearchInput')?.focus();
    }
    return;
  }
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('[role="button"][data-action]')) {
    if (event.target.tagName !== 'BUTTON') {
      event.preventDefault();
      event.target.click();
    }
  }
}

function onImageError(event) {
  if (event.target instanceof HTMLImageElement) {
    event.target.classList.add('img-broken');
  }
}

/* -------------------------
   Init
   ------------------------- */
async function init() {
  bindGlobalEvents();
  if (typeof hydrateStateFromStorage === 'function') {
    try { await hydrateStateFromStorage(); } catch (err) { /* use in-memory state */ }
  }
  renderAll();
  if (loadNotice) setTimeout(() => toast(loadNotice, 'info', 4200), 300);
  if (location.protocol === 'file:') {
    setTimeout(() => toast('Danbooru 检索建议运行 start.bat 后用本地代理打开', 'info', 5200), 900);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
