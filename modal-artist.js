/* =========================================================
   Artist detail / editor / artwork import
   ========================================================= */

function artistDetailWorksHTML(artist) {
  if (!artist.works.length) {
    return '<div class="work-empty">还没有作品。可从 Danbooru 抓取，或手动添加图片链接。</div>';
  }
  return artist.works.map((work, index) => `
    <div class="work-tile" data-work-index="${index}" role="button" tabindex="0" aria-label="查看第 ${index + 1} 张作品">
      <img src="${esc(work.grid || work.thumb || work.full)}" alt="${esc(work.label || artist.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">
      <span class="work-badge">${work.kind === 'danbooru' ? 'Danbooru' : (work.kind === 'safebooru' ? 'Safebooru' : '作品')}</span>
      <div class="work-tile-bar">
        <button class="icon-btn" type="button" data-work-cover="${index}" title="设为封面" aria-label="设为封面">${icon('image')}</button>
        <button class="icon-btn" type="button" data-work-remove="${index}" title="移除这张作品" aria-label="移除这张作品">${icon('trash')}</button>
        <button class="icon-btn work-expand" type="button" data-work-open="${index}" title="查看大图">${icon('eye')} 查看</button>
      </div>
    </div>
  `).join('');
}

function artistDetailHTML(artist) {
  const cover = artistCover(artist);
  const covers = artist.covers || [];
  const coverIndex = clamp(artist.coverIndex, 0, Math.max(0, covers.length - 1));
  const initial = (artist.name || '?').trim().charAt(0).toUpperCase();
  const safebooruCount = artist.works.filter(work => work.kind === 'safebooru').length;

  return `
    <div class="detail-layout">
      <div class="detail-left">
        <div class="detail-cover">
          <span class="cover-fallback">${esc(initial)}</span>
          ${cover ? `<img id="detailCoverImage" src="${esc(cover)}" alt="${esc(artist.name)} 的封面" referrerpolicy="no-referrer">` : ''}
          <div class="cover-shade"></div>
          ${covers.length > 1 ? `
            <button class="cover-nav prev" type="button" data-detail-cover-step="-1" aria-label="上一张封面">${icon('chevron-left')}</button>
            <button class="cover-nav next" type="button" data-detail-cover-step="1" aria-label="下一张封面">${icon('chevron-right')}</button>
            <div class="cover-dots">
              ${covers.map((_, i) => `<button class="cover-dot ${i === coverIndex ? 'is-active' : ''}" type="button" data-detail-cover-index="${i}" aria-label="封面 ${i + 1}"></button>`).join('')}
            </div>
          ` : ''}
        </div>
        <div class="cover-tools">
          <button class="btn btn-ghost" type="button" data-detail-upload-cover>${icon('upload')} 上传封面</button>
          <button class="btn btn-ghost" type="button" data-detail-add-works>${icon('plus')} 添加作品</button>
        </div>
        <div class="candidate-strip">
          ${covers.map((url, i) => `
            <div class="candidate ${i === coverIndex ? 'is-active' : ''}" data-detail-cover-index="${i}" role="button" tabindex="0" title="使用这张封面">
              <img src="${esc(url)}" alt="候选封面 ${i + 1}" referrerpolicy="no-referrer">
              ${covers.length > 1 ? `<button class="candidate-remove" type="button" data-detail-cover-remove="${i}" title="移除候选封面" aria-label="移除候选封面">${icon('close')}</button>` : ''}
            </div>
          `).join('')}
          <button class="candidate-add" type="button" data-detail-upload-cover title="上传本地图片">${icon('plus')}<span>上传</span></button>
        </div>
      </div>
      <div class="detail-right">
        <h2 class="detail-name">${esc(artist.name)}</h2>
        <div class="detail-tag">
          <code>${esc(artist.tag)}</code>
          <button class="mini-btn" type="button" data-detail-copy-tag>${icon('copy')} 复制</button>
        </div>
        <div class="detail-stats">
          <div class="stat"><div class="stat-value" id="detailWorkStat">${artist.works.length}</div><div class="stat-label">作品</div></div>
          <div class="stat"><div class="stat-value" id="detailFolderStat">${foldersForArtist(artist.id).length}</div><div class="stat-label">文件夹</div></div>
          <div class="stat"><div class="stat-value">${artist.posts ? formatNumber(artist.posts) : formatDate(artist.createdAt)}</div><div class="stat-label">${artist.posts ? 'Danbooru 投稿' : '添加日期'}</div></div>
        </div>

        <div class="detail-section">
          <div class="detail-section-head"><h4>所属文件夹</h4><span class="hint">可多选</span></div>
          ${folderPickerHTML(artist.id)}
        </div>

        <div class="detail-actions">
          <button class="btn ${artist.favorite ? 'btn-soft' : 'btn-ghost'}" type="button" data-detail-fav>
            ${icon(artist.favorite ? 'heart-fill' : 'heart')} ${artist.favorite ? '已收藏' : '收藏'}
          </button>
          <button class="btn btn-ghost" type="button" data-detail-add-string>${icon('plus')} 加入画师串</button>
          <button class="btn btn-ghost" type="button" data-detail-edit>${icon('edit')} 编辑信息</button>
          <button class="btn btn-soft" type="button" data-detail-add-works>${icon('upload')} 添加作品</button>
        </div>

        <div class="detail-links">
          <a class="source-link" href="${esc(danbooruTagUrl(artist.tag))}" target="_blank" rel="noopener noreferrer">${icon('external')} Danbooru 作品</a>
          <a class="source-link" href="${esc(safebooruUrl(artist))}" target="_blank" rel="noopener noreferrer">${icon('external')} Safebooru 备用</a>
          <a class="source-link" href="https://novelai.net/image" target="_blank" rel="noopener noreferrer">${icon('external')} NovelAI 图库</a>
        </div>

        <div class="detail-danger">
          <button class="btn btn-danger" type="button" data-detail-delete>${icon('trash')} 删除画师</button>
        </div>
      </div>
    </div>

    <section class="works-section">
      <div class="works-head">
        <h3>${icon('image')} 作品库 <span>${artist.works.length} 张</span></h3>
        <div class="works-head-actions">
          <button class="btn btn-ghost btn-sm" type="button" data-detail-purge-works>${icon('image')} 只保留封面</button>
          <button class="btn btn-ghost btn-sm" type="button" data-detail-fetch-danbooru>${icon('download')} 抓取作品</button>
          <button class="btn btn-soft btn-sm" type="button" data-detail-add-works>${icon('plus')} 添加作品</button>
        </div>
      </div>
      ${safebooruCount ? `<div class="sample-note">${icon('info')}<span>其中 ${safebooruCount} 张图片来自 Safebooru 备用图源（Danbooru 图片 CDN 在当前网络无法访问）；画师标签与搜索仍来自 Danbooru。</span></div>` : ''}
      <div class="works-grid">${artistDetailWorksHTML(artist)}</div>
    </section>
  `;
}

function openArtistDetail(id) {
  const artist = state.artists.find(a => a.id === id);
  if (!artist) return;
  const modalBody = document.querySelector('#modalRoot .modal-body');
  const previousScroll = modalBody ? modalBody.scrollTop : 0;
  const modal = openModal({
    title: '画师详情',
    subtitle: '封面、分类与作品会自动保存到本地',
    titleIcon: 'spark',
    size: 'modal-lg',
    body: artistDetailHTML(artist),
    footer: `<span class="hint" style="margin-right:auto">所有改动自动保存</span>
      <button class="btn btn-ghost" type="button" data-modal-close="1">关闭</button>`
  });
  if (!modal) return;
  requestAnimationFrame(() => {
    const body = modal.querySelector('.modal-body');
    if (body) body.scrollTop = previousScroll;
  });
  bindArtistDetail(modal, artist);
}

function bindArtistDetail(modal, artist) {
  const refresh = (message) => {
    const top = modal.querySelector('.modal-body')?.scrollTop || 0;
    openArtistDetail(artist.id);
    requestAnimationFrame(() => {
      const nextBody = document.querySelector('#modalRoot .modal-body');
      if (nextBody) nextBody.scrollTop = top;
    });
    if (message) toast(message, 'success', 2000);
  };

  const applyCover = (url, message = '封面已更新') => {
    if (!url) return;
    let index = artist.covers.indexOf(url);
    if (index === -1) {
      artist.covers.push(url);
      index = artist.covers.length - 1;
    }
    artist.coverIndex = index;
    persist();
    renderContent();
    refresh(message);
  };

  modal.addEventListener('click', event => {
    const target = event.target;
    const workCoverBtn = target.closest('[data-work-cover]');
    const workRemoveBtn = target.closest('[data-work-remove]');
    const workOpenBtn = target.closest('[data-work-open]');
    const workTile = target.closest('[data-work-index]');

    if (workCoverBtn) {
      event.preventDefault();
      const work = artist.works[Number(workCoverBtn.dataset.workCover)];
      if (work) applyCover(work.full, '已设为封面');
      return;
    }
    if (workRemoveBtn) {
      event.preventDefault();
      const index = Number(workRemoveBtn.dataset.workRemove);
      const work = artist.works[index];
      if (!work) return;
      showConfirm({
        title: '移除这张作品？',
        text: '只会从这位画师的作品库中移除，不会影响已保存的候选封面。',
        confirmText: '移除',
        onConfirm: () => {
          artist.works.splice(index, 1);
          persist();
          renderContent();
          refresh('作品已移除');
        }
      });
      return;
    }
    if (workOpenBtn || workTile) {
      event.preventDefault();
      const index = Number(workOpenBtn?.dataset.workOpen ?? workTile?.dataset.workIndex ?? 0);
      showLightbox(artist.works, index, {
        title: artist.name,
        onSetCover: work => applyCover(work.full, '已设为封面')
      });
      return;
    }

    const coverStep = target.closest('[data-detail-cover-step]');
    if (coverStep) {
      const delta = Number(coverStep.dataset.detailCoverStep) || 0;
      const length = artist.covers.length;
      if (!length) return;
      artist.coverIndex = (clamp(artist.coverIndex, 0, length - 1) + delta + length) % length;
      persist();
      renderContent();
      refresh();
      return;
    }
    const coverIndexBtn = target.closest('[data-detail-cover-index]');
    if (coverIndexBtn && !target.closest('[data-detail-cover-remove]')) {
      const index = Number(coverIndexBtn.dataset.detailCoverIndex);
      artist.coverIndex = clamp(index, 0, artist.covers.length - 1);
      persist();
      renderContent();
      refresh();
      return;
    }
    const removeCoverBtn = target.closest('[data-detail-cover-remove]');
    if (removeCoverBtn) {
      event.stopPropagation();
      const index = Number(removeCoverBtn.dataset.detailCoverRemove);
      if (artist.covers.length <= 1) return;
      artist.covers.splice(index, 1);
      artist.coverIndex = clamp(artist.coverIndex, 0, artist.covers.length - 1);
      persist();
      renderContent();
      refresh('候选封面已移除');
      return;
    }
    if (target.closest('[data-detail-upload-cover]')) {
      pickImage(dataUrl => {
        artist.covers.push(dataUrl);
        artist.coverIndex = artist.covers.length - 1;
        persist();
        renderContent();
        refresh('本地封面已保存');
      });
      return;
    }
    if (target.closest('[data-detail-purge-works]')) {
      if (typeof purgeArtistsKeepCover === 'function') purgeArtistsKeepCover([artist.id]);
      return;
    }
    if (target.closest('[data-detail-add-works]')) {
      openAddWorksModal(artist.id);
      return;
    }
    if (target.closest('[data-detail-fetch-danbooru]')) {
      const btn = target.closest('button');
      const original = btn?.innerHTML;
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner"></span> 抓取中';
      }
      toast('正在抓取作品并检测可用图源…', 'info', 2200);
      fetchDanbooruWorksForArtist(artist).then(({ added, works, replaced, imageSource, imageLoadable }) => {
        if (added.length) {
          const source = imageSource === 'safebooru' ? 'Safebooru 备用图片' : imageSource === 'moebooru' ? '第三级备用图源图片' : '作品';
          refresh(`已抓取 ${added.length} 张${source}${replaced ? `，替换 ${replaced} 张旧图` : ''}`);
        } else if (replaced) {
          refresh(`已替换 ${replaced} 张无法加载的 Danbooru 图片`);
        } else if (works.length) {
          refresh('抓取到的作品已经在库里');
        } else if (!imageLoadable) {
          refresh('没有找到可用图片，Danbooru 图片可能被网络拦截');
        } else {
          refresh('没有找到可用图片');
        }
      }).catch(err => {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = original;
        }
        toast(err?.message || '作品抓取失败', 'error', 5000);
      });
      return;
    }
    if (target.closest('[data-detail-copy-tag]')) {
      copyText(artist.tag, '画师标签已复制');
      return;
    }
    if (target.closest('[data-detail-add-string]')) {
      openAddToStringModal(artist.id);
      return;
    }
    if (target.closest('[data-detail-edit]')) {
      openArtistEditor(artist.id);
      return;
    }
    if (target.closest('[data-detail-fav]')) {
      artist.favorite = !artist.favorite;
      persist();
      renderSidebar();
      renderContent();
      refresh(artist.favorite ? '已加入收藏' : '已取消收藏');
      return;
    }
    if (target.closest('[data-detail-delete]')) {
      showConfirm({
        title: '删除这位画师？',
        text: `「${artist.name}」及其作品、封面会从本机移除。已保存的画师串不会改变。`,
        confirmText: '删除画师',
        onConfirm: () => {
          state.artists = state.artists.filter(a => a.id !== artist.id);
          persist();
          closeModal();
          renderAll();
          toast('画师已删除', 'success');
        }
      });
    }
  });

  modal.addEventListener('change', event => {
    const input = event.target.closest('.folder-picker input[type="checkbox"]');
    if (!input) return;
    syncArtistFolders(artist.id, readFolderPicker(modal));
    persist();
    renderSidebar();
    renderContent();
    const stat = modal.querySelector('#detailFolderStat');
    if (stat) stat.textContent = foldersForArtist(artist.id).length;
  });
}

async function fetchDanbooruWorksForArtist(artist, limit = 100) {
  const result = await fetchArtistImageWorks(artist.tag, limit);
  const works = result.works;
  if (!works.length) return { ...result, added: [], replaced: 0 };
  let replaced = 0;
  if (result.imageSource && result.imageSource !== 'danbooru') {
    const before = artist.works.length;
    const staleKinds = ['danbooru', 'safebooru', 'yande', 'konachan'];
    artist.works = artist.works.filter(work => !staleKinds.includes(work.kind));
    replaced = before - artist.works.length;
    artist.covers = artist.covers.filter(url => !isDanbooruImageUrl(url) && !isSafebooruImageUrl(url) && !isMoebooruImageUrl(url));
  }
  const existing = new Set(artist.works.map(work => work.full));
  const added = works.filter(work => !existing.has(work.full));
  artist.works.push(...added);
  if (added.length || replaced) {
    artist.covers = uniqueUrls([...artist.covers, ...added.map(work => work.thumb || work.full)]).slice(0, 24);
    if (!artist.covers.length) artist.covers = defaultCoversFor(artist.tag, artist.slug, artist.works);
    artist.coverIndex = clamp(artist.coverIndex || 0, 0, Math.max(0, artist.covers.length - 1));
    persist();
    renderContent();
  }
  return { ...result, added, works, replaced };
}

/* -------------------------
   Artist editor
   ------------------------- */
function openArtistEditor(id) {
  const existing = id ? state.artists.find(a => a.id === id) : null;
  let uploadedCover = null;
  const existingWorks = existing ? existing.works : [];
  const cover = existing ? artistCover(existing) : '';

  const body = `
    <div class="form-grid">
      <div class="field">
        <label for="artistNameInput">显示名称</label>
        <input id="artistNameInput" type="text" value="${esc(existing?.name || '')}" placeholder="例如 WLOP" autofocus maxlength="64">
      </div>
      <div class="field">
        <label for="artistTagInput">画师标签 <span class="req">*</span></label>
        <input id="artistTagInput" type="text" value="${esc(existing?.tag || '')}" placeholder="例如 wlop" maxlength="120">
        <div class="hint">直接填写 NovelAI 画师标签，无需 <code>artist:</code> 前缀；空格可用下划线。</div>
      </div>
    </div>

    <div class="field">
      <label>所属文件夹</label>
      ${folderPickerHTML(existing?.id || '')}
    </div>

    <div class="field">
      <label for="artistWorksInput">作品图片链接 <span class="hint" style="font-weight:400">（可选）</span></label>
      <textarea id="artistWorksInput" class="import-textarea" style="min-height:96px" placeholder="每行一个图片链接；也可以直接粘贴 Danbooru / Safebooru JSON">${esc(existingWorks.map(w => w.full).join('\n'))}</textarea>
      <div class="hint">支持 http(s) 图片链接；也可以保存后在详情页从 Danbooru 抓取。已导入的作品会追加，不会覆盖。</div>
    </div>

    <div class="field" style="margin-top:14px">
      <label>封面</label>
      <div style="display:flex;align-items:center;gap:12px">
        <div class="candidate is-active" id="artistCoverPreview" style="width:64px;height:80px;border-width:1px">
          ${cover || uploadedCover ? `<img src="${esc(uploadedCover || cover)}" alt="封面预览">` : `<span class="hint" style="font-size:9px">无封面</span>`}
        </div>
        <div>
          <button class="btn btn-ghost btn-sm" type="button" id="artistCoverPick">${icon('upload')} 上传本地封面</button>
          <div class="hint" style="margin-top:4px">自动压缩到 1000px 内，保存在本机。</div>
        </div>
      </div>
    </div>

    <div class="notice" style="margin-top:14px">${icon('info')}<span>保存后可在详情页点击「从 Danbooru 抓取」，获取该标签的 General 级作品。</span></div>
  `;

  const modal = openModal({
    title: existing ? '编辑画师' : '添加画师',
    subtitle: '标签、分类与封面会一起保存在本机',
    titleIcon: existing ? 'edit' : 'plus',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="artistSaveBtn">${icon('check')} ${existing ? '保存修改' : '添加画师'}</button>`
  });
  if (!modal) return;

  const nameInput = modal.querySelector('#artistNameInput');
  const tagInput = modal.querySelector('#artistTagInput');
  const worksInput = modal.querySelector('#artistWorksInput');

  tagInput?.addEventListener('blur', () => {
    if (nameInput && !nameInput.value.trim()) {
      const tag = normalizeTag(tagInput.value);
      if (tag) nameInput.value = tag;
    }
  });

  modal.querySelector('#artistCoverPick')?.addEventListener('click', () => {
    pickImage(dataUrl => {
      uploadedCover = dataUrl;
      const preview = modal.querySelector('#artistCoverPreview');
      if (preview) preview.innerHTML = `<img src="${esc(dataUrl)}" alt="封面预览">`;
    });
  });

  modal.querySelector('#artistSaveBtn')?.addEventListener('click', () => {
    const tag = normalizeTag(tagInput?.value || '');
    if (!tag) { toast('请填写画师标签', 'error'); tagInput?.focus(); return; }
    if (tag.includes(',')) { toast('画师标签只能是一枚标签，不能包含逗号', 'error'); tagInput?.focus(); return; }
    const duplicate = state.artists.find(a => tagKey(a.tag) === tagKey(tag) && a.id !== existing?.id);
    if (duplicate) { toast('画师库里已经有这条标签了', 'error'); return; }
    const name = (nameInput?.value || '').trim() || tag;
    const folderIds = readFolderPicker(modal);
    const rawText = String(worksInput?.value || '').trim();
    const newWorks = parseIncomingWorks(rawText);
    if (rawText && !newWorks.length) {
      toast('没有识别到有效的图片链接或作品 JSON', 'error');
      return;
    }
    const slug = slugFromTag(tag);
    const now = Date.now();

    if (existing) {
      existing.name = name;
      existing.tag = tag;
      existing.slug = slug;
      syncArtistFolders(existing.id, folderIds);
      const before = new Set(existing.works.map(w => w.full));
      const appended = newWorks.filter(w => !before.has(w.full));
      existing.works.push(...appended);
      const covers = [...existing.covers, ...appended.map(w => w.thumb || w.full)];
      if (uploadedCover) covers.push(uploadedCover);
      existing.covers = uniqueUrls(covers);
      if (!existing.covers.length) existing.covers = defaultCoversFor(tag, slug, existing.works);
      existing.coverIndex = uploadedCover
        ? Math.max(0, existing.covers.indexOf(uploadedCover))
        : clamp(existing.coverIndex, 0, Math.max(0, existing.covers.length - 1));
      persist();
      closeModal();
      renderAll();
      openArtistDetail(existing.id);
      toast('画师信息已更新', 'success');
      return;
    }

    const works = uniqueBy([...newWorks], w => w.full);
    let covers = [];
    if (uploadedCover) covers.push(uploadedCover);
    covers.push(...works.map(w => w.thumb || w.full));
    covers = uniqueUrls(covers);
    if (!covers.length) covers = defaultCoversFor(tag, slug, works);
    const artist = {
      id: uid('a'),
      name,
      tag,
      slug,
      posts: 0,
      categories: [],
      works,
      covers,
      coverIndex: 0,
      favorite: false,
      source: 'manual',
      createdAt: now
    };
    state.artists.push(artist);
    syncArtistFolders(artist.id, folderIds);
    persist();
    closeModal();
    renderAll();
    openArtistDetail(artist.id);
    toast('画师已添加', 'success');
  });
}

/* -------------------------
   Add artwork links
   ------------------------- */
function parseIncomingWorks(text) {
  const value = String(text || '').trim();
  if (!value) return [];
  if (value.startsWith('[')) {
    try {
      const array = JSON.parse(value);
      if (Array.isArray(array)) {
        if (array[0] && typeof array[0] === 'object' && (array[0].large_file_url || array[0].file_url || array[0].preview_file_url || array[0].sample_url || array[0].preview_url || array[0].url)) {
          return uniqueBy(array.map(post => makeRemoteWork(
            post.large_file_url || post.file_url || post.sample_url || post.url || post.image || post.preview_file_url,
            post.preview_file_url || post.preview_url || post.thumbnail || post.sample_url || post.file_url,
            post.id ? `作品 #${post.id}` : '作品',
            'imported',
            post.source || 'imported'
          )).filter(Boolean), w => w.full);
        }
      }
    } catch (err) { /* fall through */ }
  }
  return uniqueBy(parseUrlList(value).map(url => makeRemoteWork(url)).filter(Boolean), w => w.full);
}

function openAddWorksModal(artistId) {
  const artist = state.artists.find(a => a.id === artistId);
  if (!artist) return;
  const body = `
    <div class="notice" style="margin-bottom:12px">${icon('info')}<span>优先从 Danbooru 直接抓取 General 级作品；也可以手动粘贴图片链接或 JSON。这里只保存链接，不上传文件到服务器。</span></div>
    <div class="modal-section" style="margin-top:0">
      <div class="modal-section-title">${icon('download')} 抓取作品</div>
      <p class="hint" style="margin-bottom:8px">标签「${esc(artist.tag)}」 · 优先 Danbooru；若图片 CDN 不可用，自动切换 Safebooru 备用图源，最多 100 张 · <a href="${esc(danbooruTagUrl(artist.tag))}" target="_blank" rel="noopener noreferrer">打开 Danbooru 作品页</a></p>
      <button class="btn btn-primary btn-sm" type="button" id="fetchDanbooruWorksBtn">${icon('download')} 抓取作品</button>
      <span class="hint" id="danbooruFetchStatus" style="margin-left:8px"></span>
    </div>
    <div class="field" style="margin-top:16px">
      <label for="worksUrlInput">手动导入图片链接 / JSON</label>
      <textarea id="worksUrlInput" class="import-textarea" placeholder="每行一个图片链接，或直接粘贴 Danbooru / Safebooru 的 JSON 数组"></textarea>
      <div class="hint">Danbooru 的 large_file_url / file_url / preview_file_url、Safebooru 的 sample_url / file_url 会自动识别。</div>
    </div>
    <label class="scope-chip" style="width:fit-content"><input id="worksSetCover" type="checkbox" checked> 把第一张新作品设为封面</label>
    <div class="hint" style="margin-top:10px">网络无法访问 Danbooru 时，可到 Safebooru 使用帮助中的抓取脚本或 Imageye 等浏览器插件采集图片链接，再粘贴到这里。</div>
  `;
  const modal = openModal({
    title: '添加作品',
    subtitle: `${artist.name} · 支持 Danbooru / Safebooru 图源与手动链接`,
    titleIcon: 'image',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="addWorksBtn">${icon('plus')} 添加作品</button>`
  });
  if (!modal) return;

  modal.querySelector('#fetchDanbooruWorksBtn')?.addEventListener('click', async event => {
    const btn = event.currentTarget;
    const status = modal.querySelector('#danbooruFetchStatus');
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> 抓取中…';
    if (status) status.textContent = '正在请求 Danbooru…';
    const setCover = !!modal.querySelector('#worksSetCover')?.checked;
    try {
      const { added, works, replaced, imageSource } = await fetchDanbooruWorksForArtist(artist);
      if (setCover && added[0]) {
        const url = added[0].full;
        if (!artist.covers.includes(url)) artist.covers.push(url);
        artist.coverIndex = artist.covers.indexOf(url);
      }
      persist();
      closeModal();
      openArtistDetail(artist.id);
      const source = imageSource === 'safebooru' ? 'Safebooru 备用图片' : imageSource === 'moebooru' ? '第三级备用图源图片' : '作品';
      toast(added.length
        ? `已抓取 ${added.length} 张${source}${replaced ? `，替换 ${replaced} 张旧图` : ''}`
        : (works.length ? '抓取到的作品已经在库里' : '没有找到可用图片'), added.length ? 'success' : 'info', 4200);
    } catch (err) {
      btn.disabled = false;
      btn.innerHTML = original;
      if (status) status.textContent = err?.message || '抓取失败';
      toast(err?.message || '作品抓取失败', 'error', 5000);
    }
  });

  modal.querySelector('#addWorksBtn')?.addEventListener('click', () => {
    const input = modal.querySelector('#worksUrlInput');
    const works = parseIncomingWorks(input?.value || '');
    if (!works.length) { toast('没有识别到有效作品链接', 'error'); input?.focus(); return; }
    const before = new Set(artist.works.map(w => w.full));
    const added = works.filter(w => !before.has(w.full));
    if (!added.length) { toast('这些作品已经在作品库里了', 'info'); return; }
    artist.works.push(...added);
    artist.covers = uniqueUrls([...artist.covers, ...added.map(w => w.thumb || w.full)]).slice(0, 24);
    const setCover = !!modal.querySelector('#worksSetCover')?.checked;
    if (setCover && added[0]) {
      const url = added[0].full;
      if (!artist.covers.includes(url)) artist.covers.push(url);
      artist.coverIndex = artist.covers.indexOf(url);
    } else {
      artist.coverIndex = clamp(artist.coverIndex || 0, 0, Math.max(0, artist.covers.length - 1));
    }
    persist();
    renderContent();
    closeModal();
    openArtistDetail(artist.id);
    toast(`已添加 ${added.length} 张作品`, 'success');
  });
}
