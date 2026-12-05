/* =========================================================
   Artist search / import / help / category dialogs
   ========================================================= */

/* -------------------------
   Danbooru search
   ------------------------- */
function openSearchModal(query = '') {
  let searchQuery = String(query || '').trim();
  let importFolderId = ui.folderId && !['all', 'uncategorized'].includes(ui.folderId) ? ui.folderId : '';
  let results = [];
  let resultsSource = 'danbooru';
  let loading = false;
  let errorMessage = '';
  let searched = false;
  let requestSeq = 0;

  const folderOptions = `<option value="">不加入文件夹</option>` + state.folders.map(folder =>
    `<option value="${esc(folder.id)}" ${folder.id === importFolderId ? 'selected' : ''}>${esc(folder.name)}</option>`
  ).join('');
  const pageWarning = (location.protocol === 'file:' || (location.protocol.startsWith('http') && location.port !== '8765'))
    ? `<div class="notice warn" style="margin-bottom:9px">${icon('info')}<span>当前页面不是通过 start.bat 的本地代理打开的。若 Danbooru 搜索失败，请运行 start.bat（需要 Python 3），它会自动用 http://127.0.0.1:8765/ 打开。</span></div>`
    : '';

  const body = `
    ${pageWarning}
    <div class="search-source-note">
      ${icon('info')}
      <span><strong>画师与作品实时检索自 Danbooru 公开 API</strong>。NovelAI 的画师标签体系基于 Danbooru；导入时会抓取该标签下 <strong>General 级</strong>作品。若 Danbooru 图片 CDN 在当前网络无法加载，会自动切换 <strong>Safebooru 备用图源</strong>。若浏览器直连失败，请关闭页面并运行项目里的 <strong>start.bat</strong>（本地代理并自动打开），或在「网络设置」配置 CORS 代理。</span>
    </div>
    <div class="search-inline">
      <label class="search-field">
        ${icon('search')}
        <input id="searchModalInput" type="search" value="${esc(searchQuery)}" placeholder="输入 Danbooru 画师名或标签，例如 wlop" autocomplete="off" autofocus>
        <button class="search-inline-btn" type="button" id="danbooruSearchBtn">搜索</button>
      </label>
      <div class="search-cat-select">
        <select id="searchImportFolder" aria-label="导入到文件夹">${folderOptions}</select>
      </div>
    </div>
    <div class="search-results" id="searchResults"></div>
    <div class="search-footer">
      <span>仅检索 Artist 分类标签 · 仅导入 General 级作品</span>
      <span><a href="https://danbooru.donmai.us" target="_blank" rel="noopener noreferrer">Danbooru ${icon('external')}</a> · <a href="https://novelai.net/image" target="_blank" rel="noopener noreferrer">NovelAI 图库 ${icon('external')}</a></span>
    </div>
  `;

  const modal = openModal({
    title: '检索画师',
    subtitle: '从 Danbooru 实时搜索并抓取作品',
    titleIcon: 'search',
    size: 'modal-md',
    body,
    footer: `<span class="hint" style="margin-right:auto">作品版权归原作者所有 · 仅本地整理</span>
      <button class="btn btn-ghost" type="button" id="danbooruNetworkBtn">${icon('sliders')} 网络设置</button>
      <button class="btn btn-ghost" type="button" data-modal-close="1">完成</button>`
  });
  if (!modal) return;

  const input = modal.querySelector('#searchModalInput');
  const resultsEl = modal.querySelector('#searchResults');
  const folderSelect = modal.querySelector('#searchImportFolder');
  const searchBtn = modal.querySelector('#danbooruSearchBtn');

  const folderForImport = () => {
    const id = folderSelect?.value || importFolderId;
    return state.folders.some(folder => folder.id === id) ? id : '';
  };

  const setSearchBusy = busy => {
    if (!searchBtn) return;
    searchBtn.disabled = busy;
    searchBtn.textContent = busy ? '搜索中…' : '搜索';
  };

  const localMatchFor = normalized => normalized
    ? state.artists.find(a => tagKey(a.tag) === tagKey(normalized) || a.name.trim().toLowerCase() === normalized.toLowerCase())
    : null;

  const renderDirect = normalized => {
    if (!normalized) return '';
    const localMatch = localMatchFor(normalized);
    if (localMatch) {
      return `<div class="direct-import">
        <div class="direct-icon">${icon('check')}</div>
        <div class="direct-import-info">
          <strong>已在画师库：${esc(localMatch.name)}</strong>
          <span>${esc(localMatch.tag)} · 点击打开详情</span>
        </div>
        <button class="btn btn-soft btn-sm" type="button" data-search-open="${esc(localMatch.id)}">${icon('external')} 打开</button>
      </div>`;
    }
    const nonLatin = /[^\x00-\x7F]/.test(normalized);
    return `<div class="direct-import">
      <div class="direct-icon">${icon('tag')}</div>
      <div class="direct-import-info">
        <strong>直接添加标签「${esc(normalized)}」</strong>
        <span>${nonLatin ? '查询包含中文/日文等非英文内容；Danbooru 标签以英文/罗马音为主，请确认这不是画师昵称。' : '会从 Danbooru 抓取该标签的 General 级作品；搜索不到时也可这样添加。'}</span>
      </div>
      <button class="btn btn-soft btn-sm" type="button" data-search-direct="${esc(normalized)}">${icon('plus')} 添加</button>
    </div>`;
  };

  const renderState = (iconName, title, text, extra = '') => `<div class="search-state">
    <div class="search-state-icon">${iconName === 'spinner' ? '<span class="spinner"></span>' : icon(iconName)}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(text)}</p>
    ${extra}
  </div>`;

  const renderResults = () => {
    const previousScroll = resultsEl.scrollTop;
    const normalized = normalizeTag(searchQuery);
    if (loading) {
      resultsEl.innerHTML = renderState('spinner', '正在请求 Danbooru', '首次请求可能需要几秒，请稍候…');
      resultsEl.scrollTop = 0;
      return;
    }
    if (errorMessage) {
      resultsEl.innerHTML = `<div class="search-state">
        <div class="search-state-icon">${icon('info')}</div>
        <h3>Danbooru 请求失败</h3>
        <p>${esc(errorMessage)}</p>
        <div class="empty-actions">
          <button class="btn btn-soft btn-sm" type="button" data-search-retry>${icon('refresh')} 重试</button>
          <button class="btn btn-ghost btn-sm" type="button" data-search-network>${icon('sliders')} 网络设置</button>
        </div>
      </div>${renderDirect(normalized)}`;
      return;
    }
    if (!searched) {
      resultsEl.innerHTML = renderState(
        'search',
        '搜索 Danbooru 画师',
        '输入画师名或标签后按 Enter / 点击搜索。Danbooru 标签以英文 / 罗马音为主，中文或日文名可能无法直接命中；可以试试 wlop、akakura 等标签。',
        `<div class="help-links" style="justify-content:center;margin-top:10px">
          <a href="https://danbooru.donmai.us/wiki_pages/help:api" target="_blank" rel="noopener noreferrer">${icon('book')} Danbooru API</a>
         </div>`
      );
      resultsEl.scrollTop = 0;
      return;
    }

    const rows = results.map(tag => {
      const rawTag = String(tag.name || '');
      const displayTag = rawTag.replace(/_/g, ' ');
      const existing = findArtistByTag(rawTag);
      const postCount = Number(tag.post_count) || 0;
      const initial = (displayTag || '?').trim().charAt(0).toUpperCase();
      const source = tag.source || resultsSource;
      const isSafebooru = source === 'safebooru';
      const isMoebooru = source === 'moebooru';
      const metaText = isMoebooru
        ? `${formatNumber(postCount)} 投稿 · ${esc(tag.siteName || '备用图源')} 标签`
        : isSafebooru
          ? `${formatNumber(postCount)} 投稿 · Safebooru 标签`
          : (postCount > 0 ? `${formatNumber(postCount)} 投稿 · Danbooru Artist` : 'Danbooru 标签 · 来自作品样本');
      const tagPageUrl = isMoebooru
        ? `${tag.siteBase || 'https://yande.re'}/post?tags=${encodeURIComponent(rawTag)}`
        : isSafebooru
          ? `https://safebooru.org/index.php?page=post&s=list&tags=${encodeURIComponent(rawTag)}`
          : danbooruTagUrl(rawTag);
      return `<div class="search-result">
        <div class="search-thumb tag-avatar">${esc(initial)}</div>
        <div class="search-info">
          <div class="search-name" title="${esc(displayTag)}">${esc(displayTag)}</div>
          ${rawTag !== displayTag ? `<div class="search-tag">${esc(rawTag)}</div>` : ''}
          <div class="search-meta">${metaText}</div>
        </div>
        <div class="search-actions">
          <a class="icon-btn" href="${esc(tagPageUrl)}" target="_blank" rel="noopener noreferrer" title="打开作品页" aria-label="打开作品页">${icon('external')}</a>
          ${existing
            ? `<button class="btn btn-ghost" type="button" data-search-open="${esc(existing.id)}">打开</button>`
            : `<button class="btn btn-soft" type="button" data-search-import="${esc(rawTag)}" data-post-count="${postCount}">${icon('download')} 导入</button>`}
        </div>
      </div>`;
    }).join('');

    const exact = normalized && results.some(tag => tagKey(tag.name) === tagKey(normalized));
    const direct = normalized && !exact ? renderDirect(normalized) : '';
    const hint = rows
      ? `<div class="hint" style="padding:2px 6px 7px">${resultsSource === 'safebooru' ? 'Danbooru 不可用，已自动改用 Safebooru 备用图源' : resultsSource === 'moebooru' ? 'Danbooru 与 Safebooru 均不可用，已改用第三级备用图源' : 'Danbooru 找到 Artist 标签'} · ${results.length} 个</div>`
      : '';
    const empty = !rows && !direct
      ? renderState('search', '没有找到画师标签', '换一个关键词，或直接添加标签后手动抓取作品。')
      : '';
    resultsEl.innerHTML = `${hint}${rows}${empty}${direct}`;
    resultsEl.scrollTop = previousScroll;
  };

  const importTag = async (rawTag, button = null, postCount = 0) => {
    const tag = normalizeTag(rawTag);
    if (!tag) return;
    if (findArtistByTag(tag)) {
      toast('这位画师已经在画师库里了', 'info');
      renderResults();
      return;
    }
    if (button) {
      button.disabled = true;
      button.innerHTML = '<span class="spinner"></span> 抓取中';
    }
    let result = { works: [], imageSource: '', imageLoadable: false, danbooruError: null, safebooruError: null };
    try {
      result = await fetchArtistImageWorks(tag, 100);
    } catch (err) {
      result.danbooruError = err;
    }
    const works = result.works;
    if (findArtistByTag(tag)) {
      toast('这位画师已经在画师库里了', 'info');
      renderResults();
      return;
    }
    const covers = uniqueUrls(works.map(w => w.thumb || w.full)).slice(0, 8);
    const folderId = folderForImport();
    const artist = {
      id: uid('a'),
      name: tag,
      tag,
      slug: slugFromTag(tag),
      posts: Number(postCount) || 0,
      categories: [],
      works,
      covers,
      coverIndex: 0,
      favorite: false,
      source: 'danbooru',
      imageSource: result.imageSource,
      createdAt: Date.now()
    };
    state.artists.push(artist);
    if (folderId) syncArtistFolders(artist.id, [folderId]);
    persist();
    renderAll();
    renderResults();
    if (works.length) {
      const sourceLabel = result.imageSource === 'safebooru'
        ? 'Safebooru 备用图片'
        : result.imageSource === 'moebooru'
          ? '第三级备用图源图片'
          : 'Danbooru 作品';
      const warning = result.imageLoadable ? '' : '（图片可能被网络拦截）';
      toast(`已添加「${tag}」，导入 ${works.length} 张${sourceLabel}${warning}`, result.imageLoadable ? 'success' : 'info', 4400);
    } else if (result.danbooruError || result.safebooruError || result.moebooruError) {
      const reason = result.danbooruError?.message || result.safebooruError?.message || result.moebooruError?.message || '网络错误';
      toast(`已添加「${tag}」，但图片抓取失败：${reason}`, 'error', 5200);
    } else {
      toast(`已添加「${tag}」，但没有找到可用图片`, 'info', 3800);
    }
  };

  const runSearch = async () => {
    searchQuery = input?.value || '';
    const q = searchQuery.trim();
    if (!q) {
      results = [];
      searched = false;
      errorMessage = '';
      loading = false;
      setSearchBusy(false);
      renderResults();
      return;
    }
    const seq = ++requestSeq;
    loading = true;
    searched = true;
    errorMessage = '';
    setSearchBusy(true);
    renderResults();
    try {
      const found = await searchArtistTags(q, 24);
      if (seq !== requestSeq) return;
      results = found.list;
      resultsSource = found.source;
      loading = false;
      setSearchBusy(false);
      renderResults();
    } catch (err) {
      if (seq !== requestSeq) return;
      results = [];
      loading = false;
      errorMessage = err?.message || '网络错误';
      setSearchBusy(false);
      renderResults();
    }
  };

  folderSelect?.addEventListener('change', () => { importFolderId = folderSelect.value; });
  searchBtn?.addEventListener('click', runSearch);
  input?.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      runSearch();
    }
  });
  modal.querySelector('#danbooruNetworkBtn')?.addEventListener('click', () => {
    openDanbooruProxyModal(searchQuery);
  });

  modal.addEventListener('click', event => {
    const importBtn = event.target.closest('[data-search-import]');
    if (importBtn) {
      importTag(importBtn.dataset.searchImport, importBtn, Number(importBtn.dataset.postCount) || 0);
      return;
    }
    const directBtn = event.target.closest('[data-search-direct]');
    if (directBtn) {
      importTag(directBtn.dataset.searchDirect, directBtn, 0);
      return;
    }
    const openBtn = event.target.closest('[data-search-open]');
    if (openBtn) {
      closeModal();
      openArtistDetail(openBtn.dataset.searchOpen);
      return;
    }
    if (event.target.closest('[data-search-retry]')) {
      runSearch();
      return;
    }
    if (event.target.closest('[data-search-network]')) {
      openDanbooruProxyModal(searchQuery);
    }
  });

  if (searchQuery) runSearch();
  else renderResults();
}

/* -------------------------
   Danbooru network settings
   ------------------------- */
function openDanbooruProxyModal(returnQuery = '') {
  const current = state.settings.danbooruProxy || '';
  const body = `
    <div class="field">
      <label for="danbooruProxyInput">CORS 代理 URL 模板（Danbooru / Safebooru）</label>
      <input id="danbooruProxyInput" type="text" value="${esc(current)}" placeholder="https://your-proxy.example/?url={url}" autofocus>
      <div class="hint">把 <code>{url}</code> 放在模板中，会替换为 URL 编码后的 API 地址。留空则使用直连和内置备用代理；手机或 GitHub Pages 建议填写自己的代理。</div>
    </div>
    <div class="notice">${icon('info')}<span>本地使用推荐运行 start.bat；GitHub Pages 和手机端没有本地代理，必须依赖可访问的 CORS 代理。代理需把请求原样转发并返回 JSON。</span></div>
  `;
  const modal = openModal({
    title: '图源网络设置',
    subtitle: '配置 Danbooru / Safebooru CORS 代理',
    titleIcon: 'sliders',
    size: 'modal-sm',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-ghost" type="button" id="clearProxyBtn">清除代理</button>
      <button class="btn btn-primary" type="button" id="saveProxyBtn">${icon('check')} 保存并重试</button>`
  });
  if (!modal) return;
  const input = modal.querySelector('#danbooruProxyInput');
  const retry = () => {
    closeModal();
    openSearchModal(returnQuery);
  };
  modal.querySelector('#saveProxyBtn')?.addEventListener('click', () => {
    const value = input?.value.trim() || '';
    if (value && !/^https?:\/\//i.test(value)) {
      toast('代理地址必须以 http(s) 开头', 'error');
      return;
    }
    state.settings.danbooruProxy = value;
    persist();
    toast(value ? '代理已保存' : '已恢复直连', 'success', 2200);
    retry();
  });
  modal.querySelector('#clearProxyBtn')?.addEventListener('click', () => {
    state.settings.danbooruProxy = '';
    persist();
    toast('已清除代理，使用直连', 'success', 2200);
    retry();
  });
}

/* -------------------------
   Import
   ------------------------- */
function openImportModal(initialTab = 'json') {
  let activeTab = ['json', 'links', 'grab'].includes(initialTab) ? initialTab : 'json';

  const body = `
    <div class="subtabs" id="importTabs">
      <button class="subtab ${activeTab === 'json' ? 'is-active' : ''}" type="button" data-import-tab="json">JSON / CSV</button>
      <button class="subtab ${activeTab === 'links' ? 'is-active' : ''}" type="button" data-import-tab="links">图片链接</button>
      <button class="subtab ${activeTab === 'grab' ? 'is-active' : ''}" type="button" data-import-tab="grab">备用抓取</button>
    </div>

    <section class="import-panel ${activeTab === 'json' ? '' : 'hidden'}" data-panel="json">
      <div class="field">
        <label for="importJsonText">粘贴 JSON / CSV</label>
        <textarea id="importJsonText" class="import-textarea" placeholder='支持本工具的备份 JSON、画师数组、CSV，或 {"artists":[...],"strings":[...]}'></textarea>
        <div class="import-file-row">
          <button class="btn btn-ghost btn-sm" type="button" id="importFileBtn">${icon('upload')} 选择文件</button>
          <span class="hint">支持 .json / .csv / .txt；文件只在本机读取。</span>
          <input id="importFileInput" type="file" accept=".json,.csv,.txt,application/json,text/csv" hidden>
        </div>
      </div>
      <div class="notice" style="margin-bottom:9px">${icon('info')}<span>导入会与现有数据合并：同一画师标签会追加作品，同名的画师串会跳过重复内容。备份文件中的分类会按名称自动对应。</span></div>
      <div class="import-example">CSV 列顺序：name,tag,works,categories
例：
WLOP,wlop,https://example.com/a.jpg|https://example.com/b.jpg,厚涂|场景

也支持画师数组：
[{"name":"WLOP","tag":"wlop","works":["https://..."]}]</div>
    </section>

    <section class="import-panel ${activeTab === 'links' ? '' : 'hidden'}" data-panel="links">
      <div class="form-grid">
        <div class="field">
          <label for="importLinkName">画师名称</label>
          <input id="importLinkName" type="text" placeholder="例如 WLOP">
        </div>
        <div class="field">
          <label for="importLinkTag">画师标签 <span class="req">*</span></label>
          <input id="importLinkTag" type="text" placeholder="例如 wlop">
        </div>
      </div>
      <div class="field">
        <label>所属文件夹</label>
        ${folderPickerHTML()}
      </div>
      <div class="field">
        <label for="importLinkUrls">图片链接</label>
        <textarea id="importLinkUrls" class="import-textarea" placeholder="每行一个图片链接；也可以直接粘贴 Danbooru / Safebooru JSON"></textarea>
        <div class="hint">图片会作为作品保存，第一张自动成为封面。网络受限时可以从「备用抓取」里复制脚本采集链接。</div>
      </div>
    </section>

    <section class="import-panel ${activeTab === 'grab' ? '' : 'hidden'}" data-panel="grab">
      <div class="notice warn" style="margin-bottom:12px">${icon('info')}<span>正常情况下直接在检索窗口导入 Danbooru 作品即可。只有在网络无法访问 Danbooru 时，才需要使用下面的 Safebooru 备用脚本；脚本只读取公开作品链接，不会登录或上传任何数据。</span></div>
      <ol class="help-steps">
        <li>先到画师库添加一位画师（或选中已有画师），在画师详情里点击「添加作品」。</li>
        <li>按提示打开 Safebooru 的作品页，按 <code>F12</code> 打开控制台。</li>
        <li>复制并运行对应的抓取脚本，脚本会把图片链接复制到剪贴板。</li>
        <li>回到本工具的「图片链接」面板粘贴，即可批量导入作品。</li>
      </ol>
      <div class="code-block" id="genericGrabScript">${esc(genericSafebooruScript())}</div>
      <div class="import-actions">
        <button class="btn btn-ghost btn-sm" type="button" id="copyGenericScriptBtn">${icon('copy')} 复制通用脚本</button>
        <a class="btn btn-ghost btn-sm" href="https://safebooru.org" target="_blank" rel="noopener noreferrer">${icon('external')} 打开 Safebooru</a>
      </div>
      <div class="hint" style="margin-top:8px">也可以用 Imageye / Web Scraper 等浏览器插件采集图片链接，再粘贴到「图片链接」面板。第三方站点的可访问性可能随网络环境变化。</div>
    </section>
  `;

  const modal = openModal({
    title: '导入数据',
    subtitle: '支持备份 JSON、CSV 与图片链接',
    titleIcon: 'upload',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="importSubmitBtn">${activeTab === 'grab' ? '去粘贴链接' : '开始导入'}</button>`
  });
  if (!modal) return;

  const tabs = modal.querySelectorAll('[data-import-tab]');
  const panels = modal.querySelectorAll('[data-panel]');
  const submitBtn = modal.querySelector('#importSubmitBtn');

  const setTab = tab => {
    activeTab = tab;
    tabs.forEach(btn => btn.classList.toggle('is-active', btn.dataset.importTab === tab));
    panels.forEach(panel => panel.classList.toggle('hidden', panel.dataset.panel !== tab));
    if (submitBtn) submitBtn.textContent = tab === 'grab' ? '去粘贴链接' : '开始导入';
  };
  tabs.forEach(btn => btn.addEventListener('click', () => setTab(btn.dataset.importTab)));

  modal.querySelector('#importFileBtn')?.addEventListener('click', () => {
    modal.querySelector('#importFileInput')?.click();
  });
  modal.querySelector('#importFileInput')?.addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const textarea = modal.querySelector('#importJsonText');
      if (textarea) textarea.value = text;
      setTab('json');
      toast('文件已读入，点击「开始导入」', 'success', 2200);
    } catch (err) {
      toast('文件读取失败', 'error');
    }
  });

  modal.querySelector('#copyGenericScriptBtn')?.addEventListener('click', () => {
    copyText(genericSafebooruScript(), '通用抓取脚本已复制');
  });

  submitBtn?.addEventListener('click', () => {
    if (activeTab === 'grab') {
      setTab('links');
      modal.querySelector('#importLinkTag')?.focus();
      return;
    }
    if (activeTab === 'links') {
      const name = modal.querySelector('#importLinkName')?.value.trim() || '';
      const tag = normalizeTag(modal.querySelector('#importLinkTag')?.value || '');
      if (!tag) { toast('请填写画师标签', 'error'); modal.querySelector('#importLinkTag')?.focus(); return; }
      const urls = modal.querySelector('#importLinkUrls')?.value || '';
      const works = parseIncomingWorks(urls);
      if (!works.length) { toast('没有识别到有效图片链接或作品 JSON', 'error'); return; }
      const folderIds = readFolderPicker(modal);
      const existing = findArtistByTag(tag);
      if (existing) {
        const before = new Set(existing.works.map(w => w.full));
        const added = works.filter(w => !before.has(w.full));
        existing.works.push(...added);
        syncArtistFolders(existing.id, [...foldersForArtist(existing.id).map(folder => folder.id), ...folderIds]);
        const coverUrl = added[0]?.full;
        if (coverUrl && !existing.covers.includes(coverUrl)) existing.covers.push(coverUrl);
        persist();
        renderAll();
        closeModal();
        toast(`已向「${existing.name}」追加 ${added.length} 张作品`, 'success', 3200);
        return;
      }
      const slug = slugFromTag(tag);
      const covers = uniqueUrls(works.map(w => w.thumb || w.full));
      const artist = {
        id: uid('a'),
        name: name || tag,
        tag,
        slug,
        posts: 0,
        categories: [],
        works,
        covers,
        coverIndex: 0,
        favorite: false,
        source: 'manual',
        createdAt: Date.now()
      };
      state.artists.push(artist);
      syncArtistFolders(artist.id, folderIds);
      persist();
      renderAll();
      closeModal();
      toast(`已导入 ${works.length} 张作品`, 'success', 3000);
      return;
    }

    const text = modal.querySelector('#importJsonText')?.value?.trim();
    if (!text) { toast('请粘贴 JSON / CSV 内容', 'error'); return; }
    const result = importStructuredText(text);
    if (!result.ok) { toast(result.message || '没有识别到可导入的数据', 'error', 3600); return; }
    closeModal();
  });
}

function genericSafebooruScript() {
  return `(async () => {
  const tag = prompt('输入画师标签（例如 wlop）');
  if (!tag) return;
  const api = 'https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=100&tags=' + encodeURIComponent(tag.replace(/\\s+/g, '_'));
  try {
    const posts = await (await fetch(api)).json();
    const urls = [...new Set(posts.map(p => p.sample_url || p.file_url).filter(Boolean))];
    if (!urls.length) throw new Error('没有找到作品，请检查标签');
    try { await navigator.clipboard.writeText(urls.join('\\n')); }
    catch (e) {
      const t = document.createElement('textarea');
      t.value = urls.join('\\n');
      document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    alert('已复制 ' + urls.length + ' 个作品链接，回到 NAI 画师串工坊粘贴导入。');
  } catch (err) {
    alert('抓取失败：' + err.message);
  }
})();`;
}

/* -------------------------
   Structured import
   ------------------------- */
function importStructuredText(text) {
  const value = String(text || '').trim();
  if (!value) return { ok: false, message: '内容为空' };
  if (value.startsWith('{') || value.startsWith('[')) {
    try {
      const data = JSON.parse(value);
      if (Array.isArray(data)) {
        if (data[0] && typeof data[0] === 'object' && (data[0].sample_url || data[0].file_url || data[0].large_file_url || data[0].preview_file_url) && !data[0].tag) {
          return { ok: false, message: '这是 Danbooru / Safebooru 作品 JSON。请到「图片链接」面板填写画师名称与标签后再导入。' };
        }
        return importArtistArray(data);
      }
      if (data && typeof data === 'object' && (Array.isArray(data.artists) || Array.isArray(data.strings))) {
        return importBackupData(data);
      }
      if (data && typeof data === 'object' && (data.tag || data.name)) {
        return importArtistArray([data]);
      }
      return { ok: false, message: 'JSON 结构无法识别' };
    } catch (err) {
      if (!value.includes(',')) return { ok: false, message: `JSON 解析失败：${err.message}` };
    }
  }
  return importCsvText(value);
}

function importBackupData(data) {
  let addedArtists = 0;
  let mergedArtists = 0;
  let addedStrings = 0;
  const categoryMap = new Map();

  for (const category of data.categories || []) {
    if (!category?.name) continue;
    const name = String(category.name).slice(0, 28);
    let target = state.categories.find(c => c.name.toLowerCase() === name.toLowerCase());
    if (!target) {
      target = { id: uid('cat'), name, createdAt: Date.now() };
      state.categories.push(target);
    }
    categoryMap.set(String(category.id), target.id);
  }

  const mapCats = list => (Array.isArray(list) ? [...new Set(list.map(id => categoryMap.get(String(id))).filter(Boolean))] : []);

  for (const raw of data.artists || []) {
    const tag = normalizeTag(raw?.tag || raw?.name);
    if (!tag) continue;
    const works = normalizeWorks(raw.works);
    const importedCovers = uniqueUrls(raw.covers || []);
    const categories = mapCats(raw.categories);
    const existing = findArtistByTag(tag);
    if (existing) {
      const before = new Set(existing.works.map(w => w.full));
      existing.works.push(...works.filter(w => !before.has(w.full)));
      existing.categories = [...new Set([...existing.categories, ...categories])];
      if (!existing.covers.length && importedCovers.length) existing.covers = importedCovers;
      existing.favorite = existing.favorite || !!raw.favorite;
      mergedArtists++;
    } else {
      const slug = String(raw.slug || slugFromTag(tag));
      const finalCovers = importedCovers.length ? importedCovers : defaultCoversFor(tag, slug, works);
      state.artists.push({
        id: uid('a'),
        name: String(raw.name || tag).slice(0, 64),
        tag,
        slug,
        posts: Number(raw.posts) || 0,
        categories,
        works,
        covers: finalCovers,
        coverIndex: clamp(parseInt(raw.coverIndex, 10) || 0, 0, Math.max(0, finalCovers.length - 1)),
        favorite: !!raw.favorite,
        source: String(raw.source || 'imported'),
        createdAt: Number(raw.createdAt) || Date.now()
      });
      addedArtists++;
    }
  }

  const stringIdMap = new Map();
  for (const raw of data.strings || []) {
    const content = String(raw?.content || '').trim();
    const name = String(raw?.name || '未命名画师串').slice(0, 64);
    if (!content) continue;
    if (state.strings.some(s => s.name === name && s.content === content)) continue;
    const covers = uniqueUrls(raw.covers || []);
    const str = {
      id: uid('s'),
      name,
      content,
      items: normalizeStringItems(raw.items, content),
      categories: mapCats(raw.categories),
      covers,
      coverIndex: clamp(parseInt(raw.coverIndex, 10) || 0, 0, Math.max(0, covers.length - 1)),
      favorite: !!raw.favorite,
      locked: !!raw.locked,
      createdAt: Number(raw.createdAt) || Date.now()
    };
    state.strings.push(str);
    stringIdMap.set(String(raw.id), str.id);
    addedStrings++;
  }

  if (data.keptStringId && stringIdMap.has(String(data.keptStringId))) {
    state.keptStringId = stringIdMap.get(String(data.keptStringId));
  } else if (!state.keptStringId) {
    state.keptStringId = (state.strings.find(s => s.locked) || {}).id || null;
  }

  let importedExtras = 0;
  if (Array.isArray(data.formats) && data.formats.length) {
    state.formats = defaultFormats().map(def => {
      const saved = data.formats.find(format => format && format.id === def.id);
      if (!saved) return state.formats.find(format => format.id === def.id) || def;
      const item = String(saved.item || def.item);
      return {
        ...def,
        name: String(saved.name || def.name),
        item: item.includes('{tag}') ? item : def.item,
        separator: String(saved.separator ?? def.separator),
        precision: Number(saved.precision) === 1 ? 1 : 2
      };
    });
    importedExtras++;
  }
  if (data.currentFormatId && state.formats.some(format => format.id === data.currentFormatId)) {
    state.currentFormatId = data.currentFormatId;
  }
  if (data.settings && typeof data.settings === 'object') {
    if (data.settings.random && typeof data.settings.random === 'object') {
      state.settings.random = {
        ...state.settings.random,
        ...data.settings.random,
        weights: { ...state.settings.random.weights, ...(data.settings.random.weights || {}) }
      };
    }
    if (data.settings.danbooruProxy) state.settings.danbooruProxy = String(data.settings.danbooruProxy || '');
  }
  if (data.promptDraft) {
    state.promptDraft = normalizePromptDraft(data.promptDraft);
    importedExtras++;
  }
  if (Array.isArray(data.promptTemplates)) {
    for (const tpl of data.promptTemplates) {
      if (!tpl || typeof tpl !== 'object') continue;
      const name = String(tpl.name || '').trim();
      if (!name || state.promptTemplates.some(item => item.name === name)) continue;
      state.promptTemplates.push({
        id: uid('tpl'),
        name: name.slice(0, 64),
        category: String(tpl.category || '').slice(0, 32),
        content: {
          normal: String(tpl.content?.normal || ''),
          negative: String(tpl.content?.negative || ''),
          artists: String(tpl.content?.artists || ''),
          string: String(tpl.content?.string || ''),
          weights: String(tpl.content?.weights || '')
        },
        createdAt: Number(tpl.createdAt) || Date.now()
      });
      importedExtras++;
    }
  }
  if (Array.isArray(data.analysisRecords)) {
    for (const record of data.analysisRecords) {
      if (!record || typeof record !== 'object' || !String(record.content || '').trim()) continue;
      state.analysisRecords.push({
        id: uid('ana'),
        name: String(record.name || '导入记录').slice(0, 80),
        type: String(record.type || '导入').slice(0, 40),
        content: String(record.content || ''),
        imageThumb: safeImageUrl(record.imageThumb || record.thumb || ''),
        createdAt: Number(record.createdAt) || Date.now()
      });
      importedExtras++;
    }
    state.analysisRecords = state.analysisRecords.sort((a, b) => b.createdAt - a.createdAt).slice(0, 80);
  }
  if (data.aiConfig && typeof data.aiConfig === 'object') {
    state.aiConfig = { ...state.aiConfig, ...data.aiConfig, apiKey: state.aiConfig.apiKey || data.aiConfig.apiKey || '' };
    importedExtras++;
  }
  state.strings.forEach(str => {
    if (!Array.isArray(str.items) || !str.items.length) str.items = normalizeStringItems(str.items, str.content);
    str.content = formatItemsForFormat(str.items, currentFormat());
  });

  if (!addedArtists && !mergedArtists && !addedStrings && !importedExtras) {
    return { ok: false, message: '备份里没有可导入的新内容' };
  }
  persist();
  renderAll();
  const parts = [];
  if (addedArtists) parts.push(`新增 ${addedArtists} 位画师`);
  if (mergedArtists) parts.push(`合并 ${mergedArtists} 位画师`);
  if (addedStrings) parts.push(`新增 ${addedStrings} 条画师串`);
  toast(`导入完成：${parts.join('、')}`, 'success', 4000);
  return { ok: true };
}

function importArtistArray(list) {
  if (!Array.isArray(list)) return { ok: false, message: '画师数组格式不正确' };
  let added = 0;
  let merged = 0;
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const tag = normalizeTag(raw.tag || raw.artist || raw.name);
    if (!tag) continue;
    const name = String(raw.name || tag).slice(0, 64);
    const categories = Array.isArray(raw.categories)
      ? raw.categories.map(c => String(c)).map(c => state.categories.find(x => x.name === c || x.id === c)?.id || createCategory(c)?.id).filter(Boolean)
      : [];
    const rawWorks = Array.isArray(raw.works) ? raw.works : (Array.isArray(raw.images) ? raw.images : (Array.isArray(raw.urls) ? raw.urls : []));
    let works = normalizeWorks(rawWorks);
    let covers = uniqueUrls(Array.isArray(raw.covers) ? raw.covers : (raw.cover ? [raw.cover] : []));
    const existing = findArtistByTag(tag);
    if (!works.length && existing) {
      existing.categories = [...new Set([...existing.categories, ...categories])];
      existing.favorite = existing.favorite || !!raw.favorite;
      merged++;
      continue;
    }
    if (!covers.length) covers = defaultCoversFor(tag, slugFromTag(tag), works);
    if (existing) {
      const before = new Set(existing.works.map(w => w.full));
      existing.works.push(...works.filter(w => !before.has(w.full)));
      existing.covers = uniqueUrls([...existing.covers, ...covers]);
      existing.categories = [...new Set([...existing.categories, ...categories])];
      existing.favorite = existing.favorite || !!raw.favorite;
      merged++;
    } else {
      state.artists.push({
        id: uid('a'),
        name,
        tag,
        slug: String(raw.slug || slugFromTag(tag)),
        posts: Number(raw.posts) || 0,
        categories,
        works,
        covers,
        coverIndex: 0,
        favorite: !!raw.favorite,
        source: 'imported',
        createdAt: Date.now()
      });
      added++;
    }
  }
  if (!added && !merged) return { ok: false, message: '没有识别到可导入的画师标签' };
  persist();
  renderAll();
  toast(`导入完成：${added ? `新增 ${added} 位画师` : ''}${added && merged ? '，' : ''}${merged ? `合并 ${merged} 位画师` : ''}`, 'success', 3600);
  return { ok: true };
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n') {
      row.push(field); rows.push(row); row = []; field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(cell => String(cell).trim()));
}

function importCsvText(text) {
  const rows = parseCsvRows(text);
  if (!rows.length) return { ok: false, message: 'CSV 内容为空' };
  const header = rows[0].map(c => c.trim().toLowerCase());
  const hasHeader = header.includes('tag') || header.includes('name') || header.includes('标签') || header.includes('名称');
  const indexOf = names => names.map(n => header.indexOf(n)).find(i => i >= 0);
  const nameIdx = hasHeader ? indexOf(['name', '名称']) : 0;
  const tagIdx = hasHeader ? indexOf(['tag', '标签', 'artist']) : 1;
  const worksIdx = hasHeader ? indexOf(['works', 'images', 'urls', '作品', '图片']) : 2;
  const catsIdx = hasHeader ? indexOf(['categories', 'category', '分类']) : 3;
  const dataRows = hasHeader ? rows.slice(1) : rows;
  const artists = [];

  for (const row of dataRows) {
    const tag = normalizeTag(row[tagIdx] || '');
    if (!tag) continue;
    const name = (row[nameIdx] || tag).trim();
    const works = (row[worksIdx] || '').split(/[|;\n]/).map(s => s.trim()).filter(Boolean);
    const categories = (row[catsIdx] || '').split(/[|;、]/).map(s => s.trim()).filter(Boolean);
    const categoryIds = categories.map(c => state.categories.find(x => x.name === c)?.id || createCategory(c)?.id).filter(Boolean);
    artists.push({ name, tag, works, categories: categoryIds });
  }
  if (!artists.length) return { ok: false, message: 'CSV 中没有识别到画师标签' };
  return importArtistArray(artists);
}

/* -------------------------
   Category dialogs
   ------------------------- */
function openCategoryModal(editId = '') {
  const category = editId ? getCategory(editId) : null;
  const body = `
    <div class="field">
      <label for="categoryNameInput">分类名称</label>
      <input id="categoryNameInput" type="text" value="${esc(category?.name || '')}" placeholder="例如 厚涂" maxlength="28" autofocus>
      <div class="hint">分类可同时用于画师与画师串，支持多选。</div>
    </div>
  `;
  const modal = openModal({
    title: category ? '重命名分类' : '新建分类',
    subtitle: category ? '修改后，画师与画师串中的引用会保留' : '给画师和画师串一个共同的归属',
    titleIcon: 'folder',
    size: 'modal-sm',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="saveCategoryBtn">${icon('check')} ${category ? '保存' : '创建'}</button>`
  });
  if (!modal) return;
  const input = modal.querySelector('#categoryNameInput');
  const save = () => {
    const name = input?.value.trim();
    if (!name) { input?.focus(); return; }
    const duplicate = state.categories.find(c => c.name.toLowerCase() === name.toLowerCase() && c.id !== category?.id);
    if (duplicate) { toast('已经有同名分类了', 'info'); return; }
    if (category) {
      category.name = name.slice(0, 28);
      persist();
      renderAll();
      closeModal();
      toast('分类已重命名', 'success');
    } else {
      const created = createCategory(name);
      if (!created) return;
      persist();
      renderAll();
      closeModal();
      toast(`已新建分类「${created.name}」`, 'success');
    }
  };
  modal.querySelector('#saveCategoryBtn')?.addEventListener('click', save);
  input?.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); save(); }
  });
}

function confirmDeleteCategory(id) {
  const category = getCategory(id);
  if (!category) return;
  const artistCount = state.artists.filter(a => a.categories.includes(id)).length;
  const stringCount = state.strings.filter(s => s.categories.includes(id)).length;
  showConfirm({
    title: `删除分类「${category.name}」？`,
    text: `分类会被移除；${artistCount} 位画师和 ${stringCount} 条画师串会变为「未分类」，但内容不会删除。`,
    confirmText: '删除分类',
    onConfirm: () => deleteCategoryById(id)
  });
}

/* -------------------------
   Help
   ------------------------- */
function openHelpModal() {
  const script = genericSafebooruScript();
  const body = `
    <div class="help-section">
      <h3>${icon('spark')} 快速上手</h3>
      <ol class="help-steps">
        <li>点击顶部的「检索」搜索 Danbooru 画师，或到「画师库」右上角手动添加；导入时会自动抓取 General 级作品。</li>
        <li>进入画师详情，上传本地封面、从作品设为封面，并把画师放进一个或多个分类。</li>
        <li>在「画师串」里新建组合，支持增删标签、上下移动和 <code>1.1::tag::</code> 权重。</li>
        <li>到「随机抓取」选择分类范围，设置数量与是否组合，生成后一键复制。</li>
      </ol>
    </div>

    <div class="help-section">
      <h3>${icon('image')} 画师检索与作品来源</h3>
      <p>画师与作品实时检索自 Danbooru 公开 API；NovelAI 的画师标签体系同样基于 Danbooru。导入画师时会优先抓取该标签下 <strong>General 级</strong>作品；如果 Danbooru 图片 CDN 在当前网络不可用，会自动改用 Safebooru 备用图源。</p>
      <ul>
        <li>搜索栏只检索 Danbooru 的 Artist 分类标签，以英文 / 罗马音为主，支持名称与别名匹配；中文或日文昵称可能无法直接命中。</li>
        <li>导入时最多保留 30 张 Danbooru 作品或 100 张 Safebooru 备用图片；都失败时可在画师详情里点击「抓取作品」重试，或手动添加链接。</li>
        <li>推荐运行项目里的 start.bat，通过本机只读代理访问 Danbooru；如果仍然失败，可在检索窗口的「网络设置」里配置自己的 CORS 代理，或使用图片链接 / JSON / CSV 导入与 Safebooru 备用脚本。</li>
      </ul>
      <div class="help-links">
        <a href="https://danbooru.donmai.us" target="_blank" rel="noopener noreferrer">${icon('external')} Danbooru</a>
        <a href="https://novelai.net/image" target="_blank" rel="noopener noreferrer">${icon('external')} NovelAI 图片库</a>
        <a href="https://safebooru.org" target="_blank" rel="noopener noreferrer">${icon('external')} Safebooru（备用）</a>
      </div>
    </div>

    <div class="help-section">
      <h3>${icon('tag')} 标签与权重</h3>
      <p>NovelAI 使用 Danbooru 风格的标签，画师标签直接写名字即可，例如 <code>wlop</code>，通常不需要 <code>artist:</code> 前缀。混合 2–3 位画师往往能得到更独特的画风。</p>
      <p>权重可使用 NovelAI 数值语法：<code>0.9::wlop::</code> 表示减弱，<code>1.2::wlop::</code> 表示加强。画师串编辑器里的权重下拉会自动生成这种写法。</p>
    </div>

    <div class="help-section">
      <h3>${icon('pin')} 锁定、保持与随机</h3>
      <p>在画师串卡片上点击图钉，会把它设为「当前保持」，并在随机生成时作为固定前缀拼入每条结果。可以锁定多条串；最近锁定的会成为当前保持。</p>
      <p>随机范围只统计分类中的画师；不选择任何分类时，从全部画师中抽取。关闭「组合多个画师」后，每条结果只抽 1 位画师。</p>
    </div>

    <div class="help-section">
      <h3>${icon('upload')} 抓取作品链接（备用方案）</h3>
      <p>正常情况下直接在检索窗口导入 Danbooru 作品即可。若网络受限，可在 Safebooru 页面执行下面的备用脚本，脚本只读取公开作品 URL，不会上传任何内容。</p>
      <pre class="code-block">${esc(script)}</pre>
      <div class="import-actions">
        <button class="btn btn-ghost btn-sm" type="button" id="helpCopyScriptBtn">${icon('copy')} 复制脚本</button>
        <a class="btn btn-ghost btn-sm" href="https://safebooru.org" target="_blank" rel="noopener noreferrer">${icon('external')} 打开 Safebooru</a>
      </div>
      <p style="margin-top:7px">在 Safebooru 按 F12 打开控制台，粘贴运行；复制到链接后，回到画师详情的「添加作品」里粘贴即可。</p>
    </div>

    <div class="help-section">
      <h3>${icon('layers')} 数据与备份</h3>
      <p>所有画师、画师串、分类、封面都保存在浏览器 localStorage 中，不会上传服务器。上传的封面会自动压缩到 1000px 内，但 localStorage 容量有限（约 5MB）；建议定期用顶部「导出」备份 JSON。</p>
      <p>导入备份会与现有数据合并；换浏览器或设备时，请先导出再导入。</p>
      <div class="credit-card"><strong>数据来源：</strong>画师与作品来自 Danbooru 公开 API；NovelAI 画师标签体系基于 Danbooru。作品与图片版权归原作者所有，本工具仅用于本地整理与提示词参考。</div>
    </div>

    <div class="help-section">
      <h3>${icon('refresh')} 本地数据</h3>
      <div class="form-actions">
        <button class="btn btn-danger btn-sm" type="button" id="clearAllDataBtn">${icon('trash')} 清空全部数据</button>
      </div>
    </div>
  `;

  const modal = openModal({
    title: '使用说明与数据来源',
    subtitle: '本机优先 · 免费 · 无账号',
    titleIcon: 'help',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-primary" type="button" data-modal-close="1">知道了</button>`
  });
  if (!modal) return;

  modal.querySelector('#helpCopyScriptBtn')?.addEventListener('click', () => {
    copyText(script, '抓取脚本已复制');
  });
  modal.querySelector('#clearAllDataBtn')?.addEventListener('click', () => {
    showConfirm({
      title: '清空所有本地数据？',
      text: '画师、画师串、分类和上传的封面都会被移除。建议先导出备份。',
      confirmText: '清空数据',
      onConfirm: () => {
        localStorage.removeItem(STORAGE_KEY);
        location.reload();
      }
    });
  });
}
