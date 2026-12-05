/* =========================================================
   Task tools: string analysis/import, snippets, large editor
   ========================================================= */

const SNIPPET_KINDS = {
  normal: '普通提示词',
  artists: '画师模块',
  string: '画师串',
  quality: '画质提示词',
  weights: '权重文本'
};

function detectStringFormat(raw) {
  const text = String(raw || '');
  if (/\d+(?:\.\d+)?\s*::/.test(text)) return 'NAI 双冒号权重';
  if (/\(\s*[^)]+:\s*\d+(?:\.\d+)?\s*\)/.test(text)) return '括号权重';
  if ((text.match(/\n/g) || []).length >= 1 && !/[,，]/.test(text)) return '换行分隔';
  if (/[,，]/.test(text)) return '逗号分隔';
  return '纯标签';
}

function parseTokenWeight(token) {
  let value = String(token || '').trim();
  let weight = null;
  let match = value.match(/^([\d.]+)\s*::\s*([\s\S]+?)\s*::$/);
  if (match) { weight = Number.parseFloat(match[1]); value = match[2]; }
  else if ((match = value.match(/^\(([\s\S]+?):([\d.]+)\)$/))) { weight = Number.parseFloat(match[2]); value = match[1]; }
  else if ((match = value.match(/^([\s\S]+?):([\d.]+)$/))) { weight = Number.parseFloat(match[2]); value = match[1]; }
  const artistPrefix = /^artist\s*[:：]/i.test(value.trim());
  return { tag: normalizeTag(value), weight, artistPrefix, raw: token };
}

function analyzeStringLocal(text) {
  const raw = String(text || '').trim();
  const tokens = splitPrompt(raw.replace(/\r/g, '\n').replace(/\n+/g, ','));
  const known = new Set(state.artists.map(artist => tagKey(artist.tag)));
  const items = [];
  const normal = [];
  const suspicious = [];
  const seen = new Set();
  for (const token of tokens) {
    const parsed = parseTokenWeight(token);
    if (!parsed.tag) continue;
    const key = tagKey(parsed.tag);
    const explicit = parsed.weight !== null || /::/.test(token) || parsed.artistPrefix;
    if (parsed.weight !== null && (!Number.isFinite(parsed.weight) || parsed.weight < 0.1 || parsed.weight > 10)) {
      suspicious.push(`权重超出 0.1–10：${token}`);
    }
    if (seen.has(key)) suspicious.push(`重复标签：${parsed.tag}`);
    seen.add(key);
    if (explicit || known.has(key)) {
      items.push({
        tag: parsed.tag,
        weight: parsed.weight !== null && Number.isFinite(parsed.weight) ? clamp(parsed.weight, 0.1, 10) : null,
        artistPrefix: parsed.artistPrefix,
        weightLocked: false
      });
    } else {
      normal.push(parsed.tag);
    }
  }
  if ((raw.match(/::/g) || []).length % 2 === 1) suspicious.push('双冒号数量不成对');
  if ((raw.match(/\(/g) || []).length !== (raw.match(/\)/g) || []).length) suspicious.push('括号数量不成对');
  return {
    raw,
    format: detectStringFormat(raw),
    items: uniqueBy(items, item => tagKey(item.tag)),
    normal: normal.join(', '),
    suspicious,
    tokenCount: tokens.length
  };
}

function formatPreviewList(items = formatSampleItems()) {
  return state.formats.map(format => {
    const text = formatItemsForFormat(items, format);
    return `<div class="format-preview"><span>${esc(format.name)}</span><code>${esc(text)}</code></div>`;
  }).join('');
}

function analysisHTML(analysis) {
  const items = analysis.items || [];
  return `
    <div class="analysis-summary">
      <div><span>识别格式</span><strong>${esc(analysis.format)}</strong></div>
      <div><span>画师项</span><strong>${items.length}</strong></div>
      <div><span>普通提示词</span><strong>${analysis.normal ? '有' : '无'}</strong></div>
      <div><span>可疑项</span><strong>${analysis.suspicious.length}</strong></div>
    </div>
    <div class="field">
      <label>识别到的画师与权重</label>
      <div class="analysis-tag-list">
        ${items.length ? items.map(item => `<span class="analysis-tag">${item.artistPrefix ? '<em>artist:</em>' : ''}${esc(item.tag)}${Number.isFinite(Number(item.weight)) ? `<em>${formatWeightValue(item.weight)}</em>` : ''}</span>`).join('') : '<span class="hint">没有识别到画师项。</span>'}
      </div>
    </div>
    <div class="field">
      <label>普通提示词边界</label>
      <div class="preview-code">${esc(analysis.normal || '（无）')}</div>
    </div>
    ${analysis.suspicious.length ? `<div class="notice warn">${icon('info')}<span>${analysis.suspicious.map(esc).join('；')}</span></div>` : `<div class="notice">${icon('check')}<span>本地规则未发现明显异常。</span></div>`}
    <div class="format-list compact">${formatPreviewList(items)}</div>
  `;
}

async function taskAiJson(promptText) {
  if (!state.aiConfig.baseUrl || !state.aiConfig.model) throw new Error('尚未配置 AI API');
  const extra = aiParseExtraParams();
  if (extra === null) throw new Error('额外请求参数不是有效 JSON');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 70000);
  let response;
  try {
    response = await fetch(aiEndpoint(), {
      method: 'POST',
      headers: aiHeaders(),
      body: JSON.stringify({
        model: state.aiConfig.model,
        messages: [
          { role: 'system', content: '你是结构化数据解析器。只输出 JSON，不要输出多余解释。' },
          { role: 'user', content: promptText }
        ],
        max_tokens: 1600,
        ...extra
      }),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
  const raw = await response.text();
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = JSON.parse(raw);
  let content = data.choices?.[0]?.message?.content;
  if (Array.isArray(content)) content = content.map(part => part.text || '').join('\n');
  const text = String(content || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('AI 没有返回 JSON');
  return JSON.parse(text.slice(start, end + 1));
}

async function aiAnalyzeString(text) {
  const local = analyzeStringLocal(text);
  try {
    const data = await taskAiJson('请解析下面的画师串。返回 JSON：{"artists":[{"tag":"画师名","weight":1.2}],"normal":"普通提示词","format":"格式说明"}。只返回 JSON。\n\n' + text);
    const artists = Array.isArray(data.artists)
      ? data.artists.map(item => {
          if (typeof item === 'string') {
            return {
              tag: normalizeTag(item),
              weight: null,
              artistPrefix: /^artist\s*[:：]/i.test(item.trim()),
              weightLocked: false
            };
          }
          const rawTag = String(item.tag || item.name || '');
          return {
            tag: normalizeTag(rawTag),
            weight: parseStringWeight(item.weight),
            artistPrefix: item.artistPrefix === true || /^artist\s*[:：]/i.test(rawTag.trim()),
            weightLocked: false
          };
        }).filter(item => item.tag)
      : [];
    if (!artists.length && !String(data.normal || '').trim()) throw new Error('AI 结果为空');
    return {
      ...local,
      items: artists.length ? uniqueBy(artists, item => tagKey(item.tag)) : local.items,
      normal: String(data.normal || '').trim() || local.normal,
      format: String(data.format || local.format),
      source: 'ai'
    };
  } catch (err) {
    toast(`AI 解析失败，已回退本地规则：${err.message}`, 'info', 4200);
    return { ...local, source: 'local' };
  }
}

function openStringAnalysisModal(text = '') {
  const modal = openModal({
    title: '一键分析画师串',
    subtitle: '本地规则 + 可选 AI，结果只作建议',
    titleIcon: 'search',
    size: 'modal-md',
    body: `<div class="field"><label>画师串文本</label><textarea id="analysisTextInput" class="import-textarea" style="min-height:110px">${esc(text || promptDraft().string || '')}</textarea></div><div id="analysisPreview"></div>`,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">关闭</button>
      <button class="btn btn-ghost" type="button" id="analysisAiBtn">${icon('spark')} AI 智能解析</button>
      <button class="btn btn-primary" type="button" id="analysisLocalBtn">${icon('check')} 本地快速分析</button>`
  });
  if (!modal) return;
  const input = modal.querySelector('#analysisTextInput');
  const preview = modal.querySelector('#analysisPreview');
  const renderLocal = () => {
    preview.innerHTML = analysisHTML(analyzeStringLocal(input.value));
  };
  modal.querySelector('#analysisLocalBtn')?.addEventListener('click', renderLocal);
  modal.querySelector('#analysisAiBtn')?.addEventListener('click', async () => {
    const button = modal.querySelector('#analysisAiBtn');
    button.disabled = true;
    button.textContent = 'AI 分析中…';
    const result = await aiAnalyzeString(input.value);
    preview.innerHTML = analysisHTML(result) + `<div class="hint">来源：${result.source === 'ai' ? 'AI 建议（已二次校验）' : '本地规则'}</div>`;
    button.disabled = false;
    button.textContent = 'AI 智能解析';
  });
  renderLocal();
}

/* -------------------------
   String import
   ------------------------- */
function splitImportBlocks(text, splitMode = 'auto') {
  const raw = String(text || '').trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((item, index) => {
        if (typeof item === 'string') return { name: `导入 ${index + 1}`, text: item };
        return {
          name: String(item.name || item.title || `导入 ${index + 1}`),
          text: String(item.string || item.content || item.prompt || item.value || '')
        };
      }).filter(block => block.text.trim());
    }
  } catch (err) { /* not JSON */ }
  const lines = raw.split(/\r?\n/);
  if (lines.length > 1 && /name\s*,\s*(string|content|prompt)/i.test(lines[0])) {
    const headers = lines[0].split(',').map(value => value.trim().toLowerCase());
    const nameIndex = headers.findIndex(value => value === 'name' || value === 'title');
    const textIndex = headers.findIndex(value => ['string', 'content', 'prompt', 'value'].includes(value));
    if (textIndex >= 0) {
      return lines.slice(1).filter(Boolean).map((line, index) => {
        const cols = line.split(',');
        return { name: cols[nameIndex] || `导入 ${index + 1}`, text: (cols[textIndex] || '').trim() };
      }).filter(block => block.text);
    }
  }
  const blocks = raw.split(/\n\s*\n+/).map((block, index) => ({
    name: `导入串 ${index + 1}`,
    text: block.trim()
  })).filter(block => block.text);
  if ((splitMode === 'single' || (splitMode === 'auto' && shouldMergePromptBlocks(blocks))) && blocks.length) {
    return [{ name: '导入串 1', text: blocks.map(block => block.text).join('\n\n') }];
  }
  return blocks;
}

function shouldMergePromptBlocks(blocks) {
  if (blocks.length < 2) return false;
  const parsed = blocks.map(block => {
    const items = parseStringItemsText(block.text);
    return {
      weighted: items.filter(item => !item.plain).length,
      plain: items.filter(item => item.plain).length
    };
  });
  if (parsed.some(entry => !entry.weighted)) return false;
  const tail = parsed[parsed.length - 1];
  return tail.plain > 0 && parsed.slice(0, -1).every(entry => entry.plain === 0);
}

function plainNormalItems(text) {
  return splitPrompt(String(text || '')).map(tag => ({
    tag: normalizeTag(tag), weight: null, artistPrefix: false, plain: true, weightLocked: false
  })).filter(item => item.tag);
}

function importPreviewHTML(blocks, analyses, format = currentFormat()) {
  return blocks.map((block, index) => {
    const analysis = analyses[index];
    return `<div class="import-block">
      <div class="import-block-head"><strong>${esc(block.name)}</strong><span>${esc(analysis.format)}</span></div>
      <div class="analysis-tag-list">${analysis.items.map(item => `<span class="analysis-tag">${item.artistPrefix ? '<em>artist:</em>' : ''}${esc(item.tag)}${Number.isFinite(Number(item.weight)) ? `<em>${formatWeightValue(item.weight)}</em>` : ''}</span>`).join('') || '<span class="hint">无画师项</span>'}</div>
      ${analysis.normal ? `<div class="hint">普通提示词：${esc(analysis.normal)}</div>` : ''}
      ${analysis.suspicious.length ? `<div class="hint" style="color:var(--text-soft)">可疑：${esc(analysis.suspicious.join('；'))}</div>` : ''}
      <div class="format-conversion" style="margin-top:6px">${state.formats.map(fmt => `<div class="format-conversion-row ${fmt.id === format.id ? 'is-current' : ''}"><span>${esc(fmt.name)}</span><code>${esc(formatItemsForFormat(analysis.items, fmt))}</code></div>`).join('')}
        ${analysis.normal ? `<div class="format-conversion-row"><span>含普通提示词（${esc(format.name)}）</span><code>${esc(formatItemsForFormat([...analysis.items, ...plainNormalItems(analysis.normal)], format))}</code></div>` : ''}
      </div>
    </div>`;
  }).join('');
}

function openStringImportModal(mode = 'library') {
  const body = `
    <div class="field">
      <label>粘贴文本 / 多段用空行分隔</label>
      <textarea id="importStringText" class="import-textarea" style="min-height:120px" placeholder="例如：1.2::miaaao_miao::, 1.1::jiyub::"></textarea>
    </div>
    <div class="template-toolbar import-toolbar">
      <button class="btn btn-ghost btn-sm" type="button" id="importReadClipboard">${icon('copy')} 读剪贴板</button>
      <label class="btn btn-ghost btn-sm">${icon('upload')} 上传文件<input id="importStringFile" type="file" accept=".txt,.json,.csv,text/plain" hidden></label>
      <label class="mini-field import-format-field">目标格式<select id="importTargetFormat">${state.formats.map(format => `<option value="${esc(format.id)}" ${format.id === state.currentFormatId ? 'selected' : ''}>${esc(format.name)}</option>`).join('')}</select></label>
    </div>
    <div class="template-toolbar import-toolbar import-toolbar-sub">
      <label class="mini-field">解析方式<select id="importParseMode"><option value="local">本地规则</option><option value="ai">AI 智能解析</option></select></label>
      <label class="mini-field">分段方式<select id="importSplitMode"><option value="auto">自动识别</option><option value="block">空行分段</option><option value="single">整段一条</option></select></label>
      <button class="btn btn-soft btn-sm" type="button" id="importParseBtn">${icon('search')} 解析预览</button>
    </div>
    <div id="importStringPreview" class="import-preview"></div>
    <div class="hint">导入前可手动修改文本并重新解析；自动识别会把「加权画师 + 末尾普通提示词」视为同一条，多段可用空行分隔。AI 结果会做前端校验，失败时回退本地规则。</div>
  `;
  const modal = openModal({
    title: '一键导入画师串',
    subtitle: mode === 'favorite' ? '导入后会收藏到收藏夹' : '识别格式、权重与普通提示词边界',
    titleIcon: 'upload',
    size: 'modal-import',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-ghost" type="button" id="importAddArtistsBtn">${icon('tag')} 画师入库</button>
      <button class="btn btn-soft" type="button" id="importPromptBtn">${icon('book')} 插入提示词</button>
      <button class="btn btn-primary" type="button" id="importSaveStringsBtn">${icon('plus')} 导入为画师串</button>`
  });
  if (!modal) return;
  let blocks = [];
  let analyses = [];
  const textarea = modal.querySelector('#importStringText');
  const preview = modal.querySelector('#importStringPreview');
  const targetFormat = modal.querySelector('#importTargetFormat');
  const parseMode = modal.querySelector('#importParseMode');
  const readFile = file => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      textarea.value = String(reader.result || '');
      parseAll();
    };
    reader.readAsText(file);
  };
  const parseAll = async () => {
    blocks = splitImportBlocks(textarea.value, modal.querySelector('#importSplitMode')?.value || 'auto');
    if (!blocks.length) {
      preview.innerHTML = `<div class="hint">还没有可解析的内容。</div>`;
      analyses = [];
      return;
    }
    if (parseMode.value === 'ai') {
      analyses = [];
      for (const block of blocks) analyses.push(await aiAnalyzeString(block.text));
    } else {
      analyses = blocks.map(block => analyzeStringLocal(block.text));
    }
    preview.innerHTML = importPreviewHTML(blocks, analyses, getFormatById(targetFormat.value));
  };
  modal.querySelector('#importParseBtn')?.addEventListener('click', parseAll);
  modal.querySelector('#importSplitMode')?.addEventListener('change', parseAll);
  modal.querySelector('#importReadClipboard')?.addEventListener('click', async () => {
    try {
      textarea.value = await navigator.clipboard.readText();
      parseAll();
    } catch (err) {
      toast('剪切板读取失败，请手动粘贴', 'error');
    }
  });
  modal.querySelector('#importStringFile')?.addEventListener('change', event => {
    readFile(event.target.files?.[0]);
    event.target.value = '';
  });
  targetFormat?.addEventListener('change', () => {
    if (analyses.length) preview.innerHTML = importPreviewHTML(blocks, analyses);
  });
  modal.querySelector('#importAddArtistsBtn')?.addEventListener('click', () => {
    if (!analyses.length) { toast('请先解析', 'info'); return; }
    let added = 0;
    for (const analysis of analyses) {
      for (const item of analysis.items) {
        if (findArtistByTag(item.tag)) continue;
        state.artists.push({
          id: uid('a'), name: item.tag, tag: item.tag, slug: slugFromTag(item.tag),
          posts: 0, works: [], covers: [], coverIndex: 0,
          favorite: false, source: 'manual', createdAt: Date.now()
        });
        added++;
      }
    }
    persist();
    renderAll();
    toast(added ? `已加入 ${added} 位画师` : '画师库里都已经有这些标签了', 'success');
  });
  modal.querySelector('#importSaveStringsBtn')?.addEventListener('click', () => {
    if (!analyses.length) { toast('请先解析', 'info'); return; }
    let added = 0;
    let addedArtists = 0;
    const format = getFormatById(targetFormat.value);
    for (let i = 0; i < blocks.length; i++) {
      const analysis = analyses[i];
      const items = normalizeStringItems([...analysis.items, ...plainNormalItems(analysis.normal)], '');
      if (!items.length) continue;
      for (const item of items) {
        if (item.plain || findArtistByTag(item.tag)) continue;
        state.artists.push({
          id: uid('a'), name: item.tag, tag: item.tag, slug: slugFromTag(item.tag),
          posts: 0, works: [], covers: [], coverIndex: 0,
          favorite: false, source: 'manual', createdAt: Date.now()
        });
        addedArtists++;
      }
      const content = formatItemsForFormat(items, format);
      if (state.strings.some(str => str.content === content)) continue;
      state.strings.push({
        id: uid('s'), name: blocks[i].name || `导入串 ${formatTime()}`,
        content, items,
        covers: [], coverIndex: 0,
        favorite: mode === 'favorite', locked: false, createdAt: Date.now()
      });
      added++;
    }
    persist();
    renderAll();
    closeModal();
    toast(added || addedArtists ? `已导入 ${added} 条画师串，补充 ${addedArtists} 位画师` : '没有新增画师串（可能是重复项）', added ? 'success' : 'info', 3800);
  });
  modal.querySelector('#importPromptBtn')?.addEventListener('click', () => {
    if (!analyses.length) { toast('请先解析', 'info'); return; }
    const allItems = normalizeStringItems(analyses.flatMap(analysis => analysis.items), '');
    const normal = analyses.map(analysis => analysis.normal).filter(Boolean).join(', ');
    const format = getFormatById(targetFormat.value);
    pushPromptUndo();
    state.currentFormatId = format.id;
    promptDraft().string = formatItemsForFormat(allItems, format);
    if (normal) promptInsertNormal(normal);
    persist();
    closeModal();
    ui.tab = 'prompt';
    renderAll();
    toast('已插入当前提示词版面', 'success');
  });
  if (mode === 'prompt') {
    textarea.value = promptDraft().string || '';
    parseAll();
  }
}

/* -------------------------
   Large string editor
   ------------------------- */
function openLargeStringEditor() {
  const kept = state.strings.find(str => str.id === state.keptStringId && str.locked) ||
    state.strings.find(str => str.locked);
  if (kept) {
    openStringEditor(kept.id, { large: true });
    return;
  }
  const items = parseStringItemsText(promptDraft().string || '');
  openStringEditor(null, { large: true, items, name: '大窗口编辑' });
}

/* -------------------------
   Prompt snippets
   ------------------------- */
function snippetContentForKind(kind) {
  return promptDraft()[kind] || '';
}
function openSnippetEditor(kind = 'normal', content = '', existing = null) {
  const modal = openModal({
    title: existing ? '编辑提示词片段' : '保存提示词片段',
    subtitle: existing ? '' : `保存为「${SNIPPET_KINDS[kind] || '片段'}」`,
    titleIcon: 'layers',
    size: 'modal-sm',
    body: `
      <div class="form-grid">
        <div class="field"><label>名称</label><input id="snippetName" type="text" value="${esc(existing?.name || '')}" maxlength="64" placeholder="例如 柔光厚涂"></div>
        <div class="field"><label>分类</label><input id="snippetCategory" type="text" value="${esc(existing?.category || '')}" maxlength="32" placeholder="例如 厚涂 / 画质"></div>
      </div>
      <div class="field"><label>标签（逗号分隔）</label><input id="snippetTags" type="text" value="${esc(existing?.tags || '')}" maxlength="120"></div>
      <div class="field"><label>备注</label><textarea id="snippetNote" class="import-textarea" style="min-height:56px">${esc(existing?.note || '')}</textarea></div>
      <div class="field"><label>片段内容</label><textarea id="snippetContent" class="import-textarea" style="min-height:120px">${esc(existing?.content ?? content)}</textarea></div>
    `,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="saveSnippetBtn">${icon('check')} 保存片段</button>`
  });
  if (!modal) return;
  modal.querySelector('#saveSnippetBtn')?.addEventListener('click', () => {
    const name = modal.querySelector('#snippetName')?.value.trim();
    if (!name) { toast('请填写片段名称', 'error'); return; }
    const value = modal.querySelector('#snippetContent')?.value || '';
    if (!value.trim()) { toast('片段内容不能为空', 'error'); return; }
    const data = {
      name,
      kind,
      type: kind === 'quality' ? 'quality' : (kind === 'string' || kind === 'artists') ? 'string' : kind === 'normal' ? 'normal' : 'other',
      content: value,
      category: modal.querySelector('#snippetCategory')?.value.trim() || '',
      tags: modal.querySelector('#snippetTags')?.value.trim() || '',
      note: modal.querySelector('#snippetNote')?.value.trim() || '',
      updatedAt: Date.now()
    };
    if (existing) Object.assign(existing, data);
    else state.promptSnippets.unshift({ id: uid('snip'), ...data, createdAt: Date.now() });
    persist();
    closeModal();
    toast(existing ? '片段已更新' : '片段已保存', 'success');
  });
}
function insertSnippet(snippet) {
  if (snippet.kind === 'year') {
    toast('年份方案功能已移除，这条旧片段可以删除', 'info', 3600);
    return;
  }
  const field = ['normal', 'artists', 'string', 'quality', 'weights'].includes(snippet.kind) ? snippet.kind : 'normal';
  const draft = promptDraft();
  const current = String(draft[field] || '').trim();
  const value = String(snippet.content || '').trim();
  if (!value) return;
  pushPromptUndo();
  draft[field] = current ? `${current}${field === 'weights' ? '\n' : ', '}${value}` : value;
  schedulePromptPersist(true);
  ui.tab = 'prompt';
  renderAll();
  toast(`已插入到「${SNIPPET_KINDS[snippet.kind] || '提示词'}」`, 'success');
}
function openPromptSnippets(filterKind = '') {
  const body = `
    <div class="template-toolbar">
      <label class="search-field">${icon('search')}<input id="snippetSearch" type="search" placeholder="搜索片段名称 / 标签 / 内容…"></label>
      <select id="snippetKindFilter">
        <option value="">全部类型</option>
        ${Object.entries(SNIPPET_KINDS).map(([id, name]) => `<option value="${id}" ${filterKind === id ? 'selected' : ''}>${name}</option>`).join('')}
      </select>
      <button class="btn btn-primary btn-sm" type="button" id="newSnippetBtn">${icon('plus')} 新建片段</button>
    </div>
    <div class="template-list" id="snippetList"></div>
  `;
  const modal = openModal({
    title: '提示词片段',
    subtitle: '普通提示词 / 画质 / 画师串独立收藏',
    titleIcon: 'layers',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">关闭</button>`
  });
  if (!modal) return;
  let query = '';
  let kind = filterKind;
  const list = modal.querySelector('#snippetList');
  const render = () => {
    const q = query.trim().toLowerCase();
    const rows = state.promptSnippets
      .filter(item => (!kind || item.kind === kind) && (!q || `${item.name} ${item.category} ${item.tags} ${item.content}`.toLowerCase().includes(q)))
      .sort((a, b) => b.createdAt - a.createdAt);
    list.innerHTML = rows.length ? rows.map(item => `
      <div class="template-row">
        <div class="template-info">
          <strong>${esc(item.name)} <span class="format-badge">${esc(SNIPPET_KINDS[item.kind] || item.kind)}</span></strong>
          <span>${esc(item.category || '未分类')} ${item.tags ? `· ${esc(item.tags)}` : ''}</span>
          <small>${esc(String(item.content || '').slice(0, 140))}</small>
        </div>
        <div class="template-actions">
          <button class="btn btn-soft btn-sm" type="button" data-snippet-insert="${esc(item.id)}">插入</button>
          <button class="icon-btn" type="button" data-snippet-copy="${esc(item.id)}" title="复制片段内容">${icon('copy')}</button>
          <button class="icon-btn" type="button" data-snippet-edit="${esc(item.id)}">${icon('edit')}</button>
          <button class="icon-btn" type="button" data-snippet-delete="${esc(item.id)}">${icon('trash')}</button>
        </div>
      </div>
    `).join('') : `<div class="fav-empty">${icon('layers')}<strong>还没有片段</strong><span>在提示词模块或年份面板里保存片段。</span></div>`;
  };
  modal.querySelector('#snippetSearch')?.addEventListener('input', event => { query = event.target.value; render(); });
  modal.querySelector('#snippetKindFilter')?.addEventListener('change', event => { kind = event.target.value; render(); });
  modal.querySelector('#newSnippetBtn')?.addEventListener('click', () => openSnippetEditor(kind || 'normal', ''));
  list.addEventListener('click', event => {
    const insert = event.target.closest('[data-snippet-insert]');
    if (insert) {
      const item = state.promptSnippets.find(snippet => snippet.id === insert.dataset.snippetInsert);
      if (item) { closeModal(); insertSnippet(item); }
      return;
    }
    const edit = event.target.closest('[data-snippet-edit]');
    if (edit) {
      const item = state.promptSnippets.find(snippet => snippet.id === edit.dataset.snippetEdit);
      if (item) openSnippetEditor(item.kind, item.content, item);
      return;
    }
    const copy = event.target.closest('[data-snippet-copy]');
    if (copy) {
      const item = state.promptSnippets.find(snippet => snippet.id === copy.dataset.snippetCopy);
      if (item) copyText(item.content, '片段内容已复制');
      return;
    }
    const del = event.target.closest('[data-snippet-delete]');
    if (del) {
      const item = state.promptSnippets.find(snippet => snippet.id === del.dataset.snippetDelete);
      if (!item) return;
      showConfirm({
        title: '删除片段？', text: `「${item.name}」将从本机移除。`, confirmText: '删除片段',
        onConfirm: () => {
          state.promptSnippets = state.promptSnippets.filter(snippet => snippet.id !== item.id);
          persist();
          render();
          toast('片段已删除', 'success');
        }
      });
    }
  });
  render();
}

/* -------------------------
   Task events
   ------------------------- */
function onTaskClick(event) {
  const target = event.target;
  const promptAction = target.closest('[data-prompt-action]')?.dataset.promptAction;
  if (promptAction) {
    if (promptAction === 'analyze-string') {
      event.preventDefault();
      openStringAnalysisModal(promptDraft().string || '');
      return;
    }
    if (promptAction === 'import-string') {
      event.preventDefault();
      openStringImportModal('prompt');
      return;
    }
    if (promptAction === 'large-editor') {
      event.preventDefault();
      openLargeStringEditor();
      return;
    }
    if (promptAction === 'snippets') {
      event.preventDefault();
      openPromptSnippets();
      return;
    }
    if (promptAction === 'save-snippet') {
      event.preventDefault();
      const kind = target.closest('[data-snippet-kind]')?.dataset.snippetKind || 'normal';
      openSnippetEditor(kind, snippetContentForKind(kind));
      return;
    }
  }
  if (target.closest('[data-action="open-string-import"]')) {
    event.preventDefault();
    const actionEl = target.closest('[data-action="open-string-import"]');
    openStringImportModal(actionEl.dataset.importMode || 'library');
    return;
  }
  if (target.closest('[data-action="open-string-analysis"]')) {
    event.preventDefault();
    openStringAnalysisModal(promptDraft().string || '');
    return;
  }
  if (target.closest('[data-action="open-large-editor"]')) {
    event.preventDefault();
    const actionEl = target.closest('[data-action="open-large-editor"]');
    if (actionEl.dataset.id) openStringEditor(actionEl.dataset.id, { large: true });
    else openLargeStringEditor();
  }
}
document.addEventListener('click', onTaskClick);
