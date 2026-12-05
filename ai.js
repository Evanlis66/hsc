/* =========================================================
   AI image analysis: chat, API settings, records
   ========================================================= */

const AI_TEMPLATES = [
  { id: 'pose', name: '人物动作 / 姿势', prompt: '请分析这张图中人物的动作、姿势、身体朝向与镜头关系，用简洁中文描述，并给出可用的英文正向提示词标签。只输出正向提示词，不要负向提示词；这部分属于普通提示词。' },
  { id: 'outfit', name: '服饰与外观', prompt: '请分析这张图中人物的服饰、配件、材质、颜色与整体外观，用简洁中文描述，并给出可用的英文正向提示词标签。只输出正向提示词，不要负向提示词；这部分属于普通提示词。' },
  { id: 'face', name: '发型 / 面部 / 表情', prompt: '请分析这张图中人物的发型、发色、面部特征、表情与妆容，用简洁中文描述，并给出可用的英文正向提示词标签。只输出正向提示词，不要负向提示词；这部分属于普通提示词。' },
  { id: 'scene', name: '场景与环境', prompt: '请分析这张图的场景、环境、背景元素、时间与天气，用简洁中文描述，并给出可用的英文正向提示词标签。只输出正向提示词，不要负向提示词；这部分属于普通提示词。' },
  { id: 'style', name: '画风与光影', prompt: '请分析这张图的画风、笔触、色彩、光影、构图与氛围，用简洁中文描述，并给出可用的英文正向提示词标签。只输出正向提示词，不要负向提示词；这部分属于普通提示词。' },
  { id: 'quality', name: '画质提示词', prompt: '请只输出适合这张图的英文画质提示词，例如 masterpiece、best quality、highres、detailed、sharp focus 等；只输出正向提示词，不要负向提示词，也不要描述人物或场景内容。只返回 JSON：{"quality":"画质提示词"}' },
  { id: 'full', name: '综合完整提示词', prompt: '请综合分析这张图的人物动作、服饰、面部、场景、画风与光影。只输出正向提示词，不要负向提示词，不要输出画师串。请先给出简洁中文分析，然后按以下 JSON 输出，便于我拆分：{"normal":"普通提示词，描述人物、动作、服饰、场景、画风","quality":"画质提示词，例如 masterpiece, best quality, highres"}' }
];

const aiUI = {
  images: [],
  selectedId: null,
  replaceTargetId: null,
  messages: [],
  busy: false,
  currentTemplate: ''
};

function aiSelectedImage() {
  return aiUI.images.find(image => image.id === aiUI.selectedId) || null;
}
function aiConfigReady() {
  const config = state.aiConfig;
  return !!(String(config.baseUrl || '').trim() && String(config.model || '').trim());
}
function aiEndpoint() {
  const base = String(state.aiConfig.baseUrl || '').trim().replace(/\/$/, '');
  return `${base}/chat/completions`;
}
function aiHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const key = String(state.aiConfig.apiKey || '').trim();
  if (key) headers.Authorization = `Bearer ${key}`;
  return headers;
}
function aiParseExtraParams() {
  const raw = String(state.aiConfig.extraParams || '').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('必须是 JSON 对象');
    return parsed;
  } catch (err) {
    toast(`请求参数不是有效 JSON：${err.message}`, 'error', 4200);
    return null;
  }
}
function aiStatusHTML() {
  if (!aiConfigReady()) {
    return `<span class="ai-status is-warn">${icon('info')} 未配置 API</span>`;
  }
  return `<span class="ai-status is-ok">${icon('check')} ${esc(state.aiConfig.model)}</span>`;
}
function aiImageStripHTML() {
  return aiUI.images.map(image => `
    <div class="ai-thumb ${image.id === aiUI.selectedId ? 'is-active' : ''}" data-ai-select="${esc(image.id)}">
      <img src="${esc(image.thumb || image.dataUrl)}" alt="${esc(image.name)}" loading="lazy" referrerpolicy="no-referrer">
      <button class="ai-thumb-remove" type="button" data-ai-remove="${esc(image.id)}" aria-label="删除图片">${icon('close')}</button>
    </div>
  `).join('');
}
function aiSelectedHTML() {
  const image = aiSelectedImage();
  if (!image) {
    return `<div class="ai-image-empty">${icon('image')}<strong>还没有参考图</strong><span>上传本地图片、粘贴图片链接，或直接开始对话。</span></div>`;
  }
  return `<div class="ai-selected">
    <img src="${esc(image.dataUrl)}" alt="${esc(image.name)}" referrerpolicy="no-referrer">
    <div class="ai-selected-bar">
      <span title="${esc(image.name)}">${esc(image.name)}</span>
      <button class="icon-btn" type="button" data-ai-action="replace" title="替换图片">${icon('upload')}</button>
      <button class="icon-btn" type="button" data-ai-enlarge="${esc(image.id)}" title="放大">${icon('eye')}</button>
      <button class="icon-btn" type="button" data-ai-remove="${esc(image.id)}" title="删除">${icon('trash')}</button>
    </div>
  </div>`;
}
function aiImagePanelHTML() {
  return `
    <div class="panel-title">${icon('image')} 参考图片</div>
    <div class="ai-image-actions">
      <button class="btn btn-soft btn-sm" type="button" data-ai-action="upload">${icon('upload')} 上传图片</button>
      <div class="ai-link-add">
        <input id="aiImageUrlInput" type="url" placeholder="粘贴图片链接…">
        <button class="btn btn-ghost btn-sm" type="button" data-ai-action="add-url">${icon('link')} 添加</button>
      </div>
    </div>
    <div class="ai-image-stage">${aiSelectedHTML()}</div>
    ${aiUI.images.length > 1 ? `<div class="ai-image-strip">${aiImageStripHTML()}</div>` : ''}
    <div class="ai-template-section">
      <div class="section-label">内置分析模板 <span class="hint">填入输入框后可修改</span></div>
      <div class="ai-template-grid">
        ${AI_TEMPLATES.map(template => `<button class="ai-template" type="button" data-ai-template="${esc(template.id)}"><strong>${esc(template.name)}</strong><span>${esc(template.prompt.slice(0, 48))}…</span></button>`).join('')}
      </div>
    </div>
  `;
}
function aiMessageHTML(message) {
  if (message.role === 'user') {
    return `<div class="ai-message user">
      ${message.imageThumb ? `<img class="ai-message-image" src="${esc(message.imageThumb)}" alt="">` : ''}
      <div class="ai-bubble">${esc(message.content)}</div>
    </div>`;
  }
  return `<div class="ai-message assistant">
    <div class="ai-result-card">
      <div class="ai-result-head"><span>${icon('spark')} 分析结果</span>${message.recordId ? `<span class="added-badge">${icon('check')} 已存记录</span>` : ''}</div>
      <div class="ai-result-content">${esc(message.content)}</div>
      <div class="ai-result-actions">
        <button class="link-btn" type="button" data-ai-copy-message="${esc(message.id)}">${icon('copy')} 复制</button>
        <button class="link-btn" type="button" data-ai-insert-message="${esc(message.id)}" data-target="positive">写入普通提示词</button>
        <button class="link-btn" type="button" data-ai-split-message="${esc(message.id)}">拆分填入普通/画质</button>
      </div>
    </div>
  </div>`;
}
function aiChatHTML() {
  if (!aiUI.messages.length) {
    return `<div class="ai-chat-empty">${icon('spark')}<strong>把图片交给 AI 分析</strong><span>选择内置模板，或直接问：人物动作是什么？画面光影如何？</span></div>`;
  }
  return aiUI.messages.map(aiMessageHTML).join('');
}
function renderAiView() {
  if (!aiUI.selectedId && aiUI.images.length) aiUI.selectedId = aiUI.images[0].id;
  return `
    <div class="ai-layout">
      <section class="panel ai-image-panel" id="aiImagePanel">${aiImagePanelHTML()}</section>
      <section class="panel ai-chat-panel">
        <div class="ai-chat-head">
          <div><div class="eyebrow">Vision Chat</div><h2>图片分析对话</h2></div>
          <div class="ai-chat-status">${aiStatusHTML()}
            <button class="btn btn-ghost btn-sm" type="button" data-ai-action="describe">${icon('spark')} 描述生成提示词</button>
            <button class="btn btn-ghost btn-sm" type="button" data-ai-action="settings">${icon('sliders')} API 设置</button>
            <button class="btn btn-ghost btn-sm" type="button" data-ai-action="clear-chat">${icon('trash')} 清空对话</button>
          </div>
        </div>
        ${aiConfigReady() ? '' : `<div class="notice warn">${icon('info')}<span>还没有配置兼容 OpenAI 的 API。先在「API 设置」填写地址、模型和 Key；Key 只保存在本机浏览器。</span></div>`}
        <div class="ai-chat-messages" id="aiChatMessages">${aiChatHTML()}</div>
        <div class="ai-chat-input">
          <textarea id="aiChatInput" placeholder="针对当前选中图片提问，Enter 发送，Shift+Enter 换行…" rows="3"></textarea>
          <div class="ai-chat-send-row">
            <span class="hint">分析默认针对当前选中图片；结果会自动保存到「分析记录」。</span>
            <button class="btn btn-primary btn-sm" type="button" data-ai-action="send" ${aiUI.busy ? 'disabled' : ''}>${aiUI.busy ? '分析中…' : '发送'}</button>
          </div>
        </div>
      </section>
    </div>
    <input type="file" id="aiImageFile" accept="image/*" multiple hidden>
  `;
}
function refreshAiImagePanel() {
  const panel = $('#aiImagePanel');
  if (panel) panel.innerHTML = aiImagePanelHTML();
}
function refreshAiChat() {
  const messages = $('#aiChatMessages');
  if (messages) {
    messages.innerHTML = aiChatHTML();
    messages.scrollTop = messages.scrollHeight;
  }
  const statuses = $$('.ai-chat-status');
  statuses.forEach(el => {
    const first = el.querySelector('.ai-status');
    if (first) first.outerHTML = aiStatusHTML();
  });
}
function makeImageThumb(dataUrl, max = 260) {
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      try { resolve(canvas.toDataURL('image/jpeg', 0.78)); }
      catch (err) { resolve(dataUrl); }
    };
    image.onerror = () => resolve(dataUrl);
    image.src = dataUrl;
  });
}
async function addAiImageSource(dataUrl, name = '图片') {
  const safe = safeImageUrl(dataUrl);
  if (!safe) { toast('图片地址无效', 'error'); return; }
  const thumb = await makeImageThumb(safe, 220);
  const image = { id: uid('img'), name: String(name || '图片').slice(0, 80), dataUrl: safe, thumb };
  aiUI.images.push(image);
  aiUI.selectedId = image.id;
  refreshAiImagePanel();
}
async function replaceAiImage(id, dataUrl, name) {
  const safe = safeImageUrl(dataUrl);
  if (!safe) return;
  const image = aiUI.images.find(item => item.id === id);
  if (!image) return addAiImageSource(safe, name);
  image.dataUrl = safe;
  image.thumb = await makeImageThumb(safe, 220);
  image.name = String(name || image.name || '图片').slice(0, 80);
  aiUI.selectedId = image.id;
  refreshAiImagePanel();
}
function handleAiFileInput(input) {
  const files = Array.from(input?.files || []);
  if (!files.length) return;
  let replaceId = aiUI.replaceTargetId;
  aiUI.replaceTargetId = null;
  files.forEach(file => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const data = String(reader.result || '');
      if (replaceId) {
        const target = replaceId;
        replaceId = null;
        replaceAiImage(target, data, file.name);
      } else {
        addAiImageSource(data, file.name);
      }
    };
    reader.readAsDataURL(file);
  });
  input.value = '';
}
function selectAiImage(id) {
  if (!aiUI.images.some(image => image.id === id)) return;
  aiUI.selectedId = id;
  refreshAiImagePanel();
}
function removeAiImage(id) {
  aiUI.images = aiUI.images.filter(image => image.id !== id);
  if (aiUI.selectedId === id) aiUI.selectedId = aiUI.images[0]?.id || null;
  refreshAiImagePanel();
}
function enlargeAiImage(id) {
  const image = aiUI.images.find(item => item.id === id);
  if (!image) return;
  return openModal({
    title: image.name || '图片预览',
    subtitle: '当前选中图片',
    titleIcon: 'image',
    size: 'modal-lg',
    body: `<div class="ai-preview-large"><img src="${esc(image.dataUrl)}" alt="${esc(image.name)}" referrerpolicy="no-referrer"></div>`,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">关闭</button>`
  });
}
function addAiImageUrl() {
  const input = $('#aiImageUrlInput');
  const url = safeImageUrl(input?.value || '');
  if (!url) { toast('请输入有效的 http(s) 图片链接', 'error'); input?.focus(); return; }
  addAiImageSource(url, url.split('/').pop()?.slice(0, 50) || '链接图片');
  if (input) input.value = '';
}
function useAiTemplate(id) {
  const template = AI_TEMPLATES.find(item => item.id === id);
  const input = $('#aiChatInput');
  if (!template || !input) return;
  input.value = template.prompt;
  aiUI.currentTemplate = template.name;
  input.focus();
}
function aiBuildMessages(text) {
  const selected = aiSelectedImage();
  const history = aiUI.messages
    .filter(message => message.role === 'user' || message.role === 'assistant')
    .slice(-10)
    .map(message => ({ role: message.role, content: String(message.content || '') }));
  const userText = String(text || '').trim() || '请分析这张图片。';
  const currentContent = selected
    ? [{ type: 'text', text: userText }, { type: 'image_url', image_url: { url: selected.dataUrl } }]
    : userText;
  return {
    messages: [
      { role: 'system', content: '你是一名专业的图像分析与提示词助手。请用中文简洁回答，并在合适时给出英文 Danbooru 风格标签。只输出正向提示词，不要输出负向提示词；提示词要区分「普通提示词」和「画质提示词」，除非用户明确要求，不要输出画师串。' },
      ...history,
      { role: 'user', content: currentContent }
    ],
    selected
  };
}
async function aiRequestContent(messages, maxTokens = 1200) {
  const extra = aiParseExtraParams();
  if (extra === null) return null;
  const body = {
    model: state.aiConfig.model,
    messages,
    max_tokens: maxTokens,
    ...extra
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  let response;
  try {
    response = await fetch(aiEndpoint(), {
      method: 'POST',
      headers: aiHeaders(),
      body: JSON.stringify(body),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
  const raw = await response.text();
  if (!response.ok) {
    let detail = raw.slice(0, 300);
    try {
      const parsed = JSON.parse(raw);
      detail = parsed.error?.message || parsed.message || detail;
    } catch (err) { /* ignore */ }
    if (response.status === 401) detail = 'API Key 无效或没有权限。' + detail;
    throw new Error(`HTTP ${response.status}：${detail}`);
  }
  let data;
  try { data = JSON.parse(raw); }
  catch (err) { throw new Error('API 返回的不是 JSON，可能是代理地址返回了网页'); }
  let content = data.choices?.[0]?.message?.content;
  if (Array.isArray(content)) content = content.map(part => part.text || '').join('\n');
  content = String(content || '').trim();
  if (!content) throw new Error('API 没有返回分析文本');
  return content;
}
async function sendAiMessage() {
  if (aiUI.busy) return;
  const input = $('#aiChatInput');
  const text = String(input?.value || '').trim();
  if (!text && !aiSelectedImage()) {
    toast('请先上传图片或输入问题', 'info');
    input?.focus();
    return;
  }
  if (!aiConfigReady()) {
    toast('请先在 API 设置中填写 API 地址与模型', 'info', 3200);
    openAiSettings();
    return;
  }
  if (aiParseExtraParams() === null) return;
  const selected = aiSelectedImage();
  const userText = text || '请分析这张图片。';
  const apiMessages = aiBuildMessages(userText).messages;
  aiUI.messages.push({
    role: 'user',
    content: userText,
    imageThumb: selected ? selected.thumb : ''
  });
  if (input) input.value = '';
  aiUI.busy = true;
  refreshAiChat();
  const sendBtn = $('[data-ai-action="send"]');
  if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = '分析中…'; }
  try {
    const content = await aiRequestContent(apiMessages, 1200);
    if (content === null) return;
    const record = {
      id: uid('ana'),
      name: `${aiUI.currentTemplate || '对话分析'} · ${formatDate()}`,
      type: aiUI.currentTemplate || '对话分析',
      content,
      imageThumb: selected?.thumb || '',
      createdAt: Date.now()
    };
    state.analysisRecords.unshift(record);
    state.analysisRecords = state.analysisRecords.slice(0, 80);
    persist();
    aiUI.messages.push({
      role: 'assistant',
      content,
      recordId: record.id,
      id: uid('msg')
    });
    aiUI.currentTemplate = '';
    refreshAiChat();
    toast('分析完成，已保存到分析记录', 'success', 3200);
  } catch (err) {
    const message = err?.name === 'AbortError'
      ? '请求超时，请检查 API 地址或网络。'
      : /Failed to fetch|Load failed|NetworkError/i.test(String(err?.message))
        ? '请求失败，可能是跨域限制或网络问题。请在 API 设置中填写你自己的代理 / 转发地址。'
        : (err?.message || '分析失败');
    toast(message, 'error', 6200);
    aiUI.messages.push({ role: 'assistant', content: `请求失败：${message}`, id: uid('msg'), error: true });
    refreshAiChat();
  } finally {
    aiUI.busy = false;
    const btn = $('[data-ai-action="send"]');
    if (btn) { btn.disabled = false; btn.textContent = '发送'; }
  }
}

/* -------------------------
   描述生成提示词
   ------------------------- */
const AI_DESCRIBE_SYSTEM = '你是一名 NovelAI 提示词助手。用户会用中文或英文粗略描述想要的画面，请你把它扩写成可直接使用的英文正向提示词。要求：只输出正向提示词，不要输出负向提示词；不要输出画师串，也不要输出 artist: 标签；普通提示词描述人物、动作、服饰、场景、画风与光影，使用 Danbooru 风格英文标签并用逗号分隔；画质提示词只写 masterpiece、best quality、highres、detailed、sharp focus 之类。只返回 JSON：{"normal":"普通提示词","quality":"画质提示词"}';
function openAiDescribeModal() {
  if (!aiConfigReady()) {
    toast('请先在 API 设置中填写 API 地址与模型', 'info', 3200);
    openAiSettings();
    return;
  }
  const body = `
    <div class="notice" style="margin-bottom:12px">${icon('info')}<span>用一句话或一段话描述想要的画面，AI 会扩写成英文正向提示词；只生成普通提示词与画质提示词，不输出负向提示词和画师串。</span></div>
    <div class="field">
      <label>画面描述</label>
      <textarea id="aiDescribeInput" class="import-textarea" rows="5" placeholder="例如：雨后的黄昏街道，穿白色连衣裙的少女撑着透明雨伞回头微笑，电影感光影"></textarea>
    </div>
    <div class="ai-test-row">
      <button class="btn btn-soft btn-sm" type="button" id="aiDescribeRun">${icon('spark')} 生成提示词</button>
      <span class="hint" id="aiDescribeStatus"></span>
    </div>
    <div class="field">
      <label>普通提示词</label>
      <textarea id="aiDescribeNormal" class="import-textarea" rows="4" placeholder="生成后显示，可继续修改"></textarea>
    </div>
    <div class="field">
      <label>画质提示词</label>
      <textarea id="aiDescribeQuality" class="import-textarea" rows="2" placeholder="生成后显示，可继续修改"></textarea>
    </div>
  `;
  const modal = openModal({
    title: '描述生成提示词',
    subtitle: 'AI 根据你的描述写正向提示词',
    titleIcon: 'spark',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">关闭</button>
      <button class="btn btn-soft" type="button" id="aiDescribeCopy">${icon('copy')} 复制</button>
      <button class="btn btn-primary" type="button" id="aiDescribeApply">${icon('check')} 填入提示词版面</button>`
  });
  if (!modal) return;
  const input = modal.querySelector('#aiDescribeInput');
  const normalEl = modal.querySelector('#aiDescribeNormal');
  const qualityEl = modal.querySelector('#aiDescribeQuality');
  const statusEl = modal.querySelector('#aiDescribeStatus');
  const runBtn = modal.querySelector('#aiDescribeRun');

  modal.querySelector('#aiDescribeRun')?.addEventListener('click', async () => {
    const text = String(input?.value || '').trim();
    if (!text) { toast('请先写一句画面描述', 'info'); input?.focus(); return; }
    runBtn.disabled = true;
    if (statusEl) statusEl.textContent = '正在生成…';
    try {
      const content = await aiRequestContent([
        { role: 'system', content: AI_DESCRIBE_SYSTEM },
        { role: 'user', content: text }
      ], 1200);
      if (content === null) return;
      const fields = splitAnalysisContent(content);
      if (!fields.normal && !fields.quality) throw new Error('AI 没有返回可用的提示词');
      if (normalEl) normalEl.value = fields.normal || content;
      if (qualityEl) qualityEl.value = fields.quality || '';
      state.analysisRecords.unshift({
        id: uid('ana'),
        name: `描述生成 · ${formatDate()}`,
        type: '描述生成',
        content,
        imageThumb: '',
        createdAt: Date.now()
      });
      state.analysisRecords = state.analysisRecords.slice(0, 80);
      persist();
      if (statusEl) statusEl.textContent = '已生成，可继续修改后填入版面';
      toast('提示词已生成', 'success', 3000);
    } catch (err) {
      const message = err?.name === 'AbortError'
        ? '请求超时，请检查 API 地址或网络。'
        : /Failed to fetch|Load failed|NetworkError/i.test(String(err?.message))
          ? '请求失败，可能是跨域限制或网络问题。请在 API 设置中填写你自己的代理 / 转发地址。'
          : (err?.message || '生成失败');
      if (statusEl) statusEl.textContent = `失败：${message}`;
      toast(message, 'error', 6200);
    } finally {
      runBtn.disabled = false;
    }
  });

  modal.querySelector('#aiDescribeCopy')?.addEventListener('click', () => {
    const text = [normalEl?.value, qualityEl?.value].map(v => String(v || '').trim()).filter(Boolean).join('\n');
    if (!text) { toast('还没有可复制的内容', 'info'); return; }
    copyText(text, '提示词已复制');
  });

  modal.querySelector('#aiDescribeApply')?.addEventListener('click', () => {
    const normal = String(normalEl?.value || '').trim();
    const quality = String(qualityEl?.value || '').trim();
    if (!normal && !quality) { toast('请先生成或填写提示词', 'info'); return; }
    applyAnalysisToPrompt(JSON.stringify({ normal, quality }));
  });

  input?.focus();
}

/* -------------------------
   API settings
   ------------------------- */
function openAiSettings() {
  const config = state.aiConfig;
  const body = `
    <div class="notice" style="margin-bottom:12px">${icon('info')}<span>API Key 只保存在当前浏览器本地，不会写入代码、导出配置或日志。建议使用有限额度的 Key。</span></div>
    <div class="field"><label>OpenAI 基础地址</label><input id="aiBaseUrl" type="text" value="${esc(config.baseUrl)}" placeholder="https://api.openai.com/v1"></div>
    <div class="field"><label>API Key</label><input id="aiApiKey" type="password" value="${esc(config.apiKey)}" placeholder="sk-..." autocomplete="off"></div>
    <div class="field">
      <label>模型名称</label>
      <input id="aiModel" type="text" value="${esc(config.model)}" placeholder="先拉取模型，或手动输入支持视觉的模型">
      <select id="aiModelSelect" class="ai-model-select" hidden><option value="">选择已拉取的模型…</option></select>
      <div class="hint" id="aiModelHint">可手动输入模型名称；拉取成功后也可以用下拉选择。</div>
    </div>
    <div class="ai-test-row"><button class="btn btn-soft btn-sm" type="button" id="fetchModelsBtn">${icon('layers')} 拉取模型</button><button class="btn btn-ghost btn-sm" type="button" id="testAiBtn">${icon('refresh')} 测试连接</button><span class="hint" id="aiTestStatus"></span></div>
    <div class="hint" style="margin-top:8px">拉取模型会请求「基础地址 + /models」。失败时会保留已填内容，并根据 HTTP 状态提示地址、Key、跨域或服务商支持问题。</div>
  `;
  const modal = openModal({
    title: 'AI API 设置',
    subtitle: '兼容 OpenAI Chat Completions 格式',
    titleIcon: 'sliders',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">取消</button>
      <button class="btn btn-primary" type="button" id="saveAiSettingsBtn">${icon('check')} 保存设置</button>`
  });
  if (!modal) return;
  const readConfig = () => ({
    baseUrl: modal.querySelector('#aiBaseUrl')?.value.trim() || '',
    apiKey: modal.querySelector('#aiApiKey')?.value || '',
    model: modal.querySelector('#aiModel')?.value.trim() || ''
  });
  const errorHint = (err, statusCode) => {
    if (statusCode === 401 || statusCode === 403) return 'Key 错误或无权限（HTTP ' + statusCode + '）';
    if (statusCode === 404) return '地址错误，或服务商不支持该接口（HTTP 404）';
    if (statusCode) return `服务商接口异常（HTTP ${statusCode}）`;
    if (err instanceof TypeError) return '跨域被拦截或网络不可达，请检查地址和浏览器跨域设置';
    return err?.message || '未知错误';
  };
  const modelInput = modal.querySelector('#aiModel');
  const modelSelect = modal.querySelector('#aiModelSelect');
  modelSelect?.addEventListener('change', () => {
    if (modelSelect.value && modelInput) modelInput.value = modelSelect.value;
  });
  modelInput?.addEventListener('input', () => {
    if (!modelSelect) return;
    const match = [...modelSelect.options].some(option => option.value === modelInput.value.trim());
    modelSelect.value = match ? modelInput.value.trim() : '';
  });
  modal.querySelector('#fetchModelsBtn')?.addEventListener('click', async () => {
    const next = readConfig();
    if (!next.baseUrl) { toast('请先填写 OpenAI 基础地址', 'error'); return; }
    const button = modal.querySelector('#fetchModelsBtn');
    const status = modal.querySelector('#aiTestStatus');
    const endpoint = `${next.baseUrl.replace(/\/$/, '')}/models`;
    button.disabled = true;
    if (status) status.textContent = '正在拉取模型…';
    let statusCode = 0;
    try {
      const response = await fetch(endpoint, {
        headers: next.apiKey ? { Authorization: `Bearer ${next.apiKey}` } : {}
      });
      statusCode = response.status;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const rawList = Array.isArray(data.data) ? data.data : (Array.isArray(data.models) ? data.models : []);
      const models = rawList.map(item => typeof item === 'string' ? item : (item.id || item.name || '')).filter(Boolean);
      if (!models.length) throw new Error('接口没有返回模型列表，服务商可能不支持 /models');
      const select = modal.querySelector('#aiModelSelect');
      if (select) {
        select.innerHTML = '<option value="">选择已拉取的模型…</option>' +
          models.map(id => `<option value="${esc(id)}">${esc(id)}</option>`).join('');
        select.hidden = false;
      }
      const modelInput = modal.querySelector('#aiModel');
      if (modelInput && !modelInput.value.trim()) modelInput.value = models[0];
      if (select && modelInput && models.includes(modelInput.value.trim())) select.value = modelInput.value.trim();
      const hint = modal.querySelector('#aiModelHint');
      if (hint) hint.textContent = `已拉取 ${models.length} 个模型，可从下方下拉选择，也可以继续手动输入。`;
      if (status) status.textContent = `已拉取 ${models.length} 个模型`;
      toast(`已拉取 ${models.length} 个模型，可从下拉选择`, 'success', 3600);
    } catch (err) {
      const message = errorHint(err, statusCode);
      if (status) status.textContent = `拉取失败：${message}`;
      toast(`拉取模型失败：${message}`, 'error', 5200);
    } finally {
      button.disabled = false;
    }
  });
  modal.querySelector('#saveAiSettingsBtn')?.addEventListener('click', () => {
    state.aiConfig = readConfig();
    persist();
    closeModal();
    renderContent();
    toast('API 设置已保存', 'success');
  });
  modal.querySelector('#testAiBtn')?.addEventListener('click', async () => {
    const next = readConfig();
    const status = modal.querySelector('#aiTestStatus');
    if (!next.baseUrl || !next.model) { toast('请先填写基础地址和模型名称', 'error'); return; }
    const button = modal.querySelector('#testAiBtn');
    button.disabled = true;
    if (status) status.textContent = '正在测试连接…';
    const previous = state.aiConfig;
    state.aiConfig = next;
    let statusCode = 0;
    try {
      const response = await fetch(aiEndpoint(), {
        method: 'POST',
        headers: aiHeaders(),
        body: JSON.stringify({
          model: next.model,
          messages: [{ role: 'user', content: 'ping' }],
          max_tokens: 1
        })
      });
      statusCode = response.status;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (status) status.textContent = '连接成功';
      toast('API 连接成功', 'success');
    } catch (err) {
      const message = errorHint(err, statusCode);
      if (status) status.textContent = `失败：${message}`;
      toast(`连接失败：${message}`, 'error', 5200);
    } finally {
      state.aiConfig = previous;
      button.disabled = false;
    }
  });
}

/* -------------------------
   Analysis records
   ------------------------- */
function splitAnalysisContent(content) {
  const text = String(content || '').trim();
  let parsed = null;
  try {
    const cleaned = text.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch (err) { parsed = null; }
  if (parsed && typeof parsed === 'object') {
    return {
      normal: String(parsed.normal || parsed.prompt || parsed.tags || ''),
      quality: String(parsed.quality || parsed.quality_prompt || ''),
      string: String(parsed.string || parsed.artist_string || parsed.artists_string || '')
    };
  }
  const fields = { string: '', normal: '', quality: '' };
  const labels = [
    { key: 'string', re: /^(?:画师串|画师串板块|画师|artists?|string)\s*[:：]\s*/i },
    { key: 'quality', re: /^(?:画质|画质提示词|quality)\s*[:：]\s*/i },
    { key: 'normal', re: /^(?:普通提示词|提示词|prompt|tags?)\s*[:：]\s*/i }
  ];
  let current = '';
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = labels.find(label => label.re.test(trimmed));
    if (match) {
      current = match.key;
      fields[current] = trimmed.replace(match.re, '').trim();
    } else if (current) {
      fields[current] += `\n${trimmed}`;
    }
  }
  if (!fields.normal && !fields.quality) fields.normal = text;
  return fields;
}
function applyAnalysisToPrompt(content) {
  const fields = splitAnalysisContent(content);
  pushPromptUndo();
  const draft = promptDraft();
  if (fields.normal) draft.normal = fields.normal;
  if (fields.quality) draft.quality = fields.quality;
  schedulePromptPersist(true);
  closeModal();
  ui.tab = 'prompt';
  persist();
  renderAll();
  toast('分析结果已填入普通提示词 / 画质提示词', 'success', 3600);
}
function analysisRecordRow(record) {
  const preview = String(record.content || '').slice(0, 150);
  return `<div class="analysis-row">
    <div class="analysis-thumb">${record.imageThumb ? `<img src="${esc(record.imageThumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : icon('image')}</div>
    <div class="analysis-info">
      <strong>${esc(record.name)}</strong>
      <span>${esc(record.type)} · ${esc(formatDate(record.createdAt))}</span>
      <small title="${esc(record.content)}">${esc(preview)}</small>
    </div>
    <div class="analysis-actions">
      <button class="icon-btn" type="button" data-analysis-copy="${esc(record.id)}" title="复制">${icon('copy')}</button>
      <button class="btn btn-soft btn-sm" type="button" data-analysis-insert="${esc(record.id)}">写入普通提示词</button>
      <button class="btn btn-ghost btn-sm" type="button" data-analysis-split="${esc(record.id)}">填入普通/画质</button>
      <button class="icon-btn" type="button" data-analysis-rename="${esc(record.id)}" title="重命名">${icon('edit')}</button>
      <button class="icon-btn" type="button" data-analysis-delete="${esc(record.id)}" title="删除">${icon('trash')}</button>
    </div>
  </div>`;
}
function openAnalysisRecords() {
  const body = `
    <div class="template-toolbar">
      <label class="search-field">${icon('search')}<input id="analysisSearchInput" type="search" placeholder="搜索分析记录…"></label>
      <span class="hint">结果已自动保存</span>
    </div>
    <div class="analysis-list" id="analysisList"></div>
  `;
  const modal = openModal({
    title: '分析记录',
    subtitle: '搜索、复制、重命名，或写回提示词版面',
    titleIcon: 'book',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">关闭</button>`
  });
  if (!modal) return;
  let query = '';
  const list = modal.querySelector('#analysisList');
  const renderList = () => {
    const q = query.trim().toLowerCase();
    const rows = state.analysisRecords.filter(record =>
      !q || `${record.name} ${record.type} ${record.content}`.toLowerCase().includes(q)
    );
    list.innerHTML = rows.length ? rows.map(analysisRecordRow).join('') : `<div class="fav-empty">${icon('spark')}<strong>还没有分析记录</strong><span>配置 API 后上传图片分析，结果会自动保存。</span></div>`;
  };
  modal.querySelector('#analysisSearchInput')?.addEventListener('input', event => {
    query = event.target.value;
    renderList();
  });
  list.addEventListener('click', event => {
    const copy = event.target.closest('[data-analysis-copy]');
    if (copy) {
      const record = state.analysisRecords.find(item => item.id === copy.dataset.analysisCopy);
      if (record) copyText(record.content, '分析结果已复制');
      return;
    }
    const insert = event.target.closest('[data-analysis-insert]');
    if (insert) {
      const record = state.analysisRecords.find(item => item.id === insert.dataset.analysisInsert);
      if (!record) return;
      promptInsertNormal(record.content);
      closeModal();
      ui.tab = 'prompt';
      persist();
      renderAll();
      return;
    }
    const split = event.target.closest('[data-analysis-split]');
    if (split) {
      const record = state.analysisRecords.find(item => item.id === split.dataset.analysisSplit);
      if (record) applyAnalysisToPrompt(record.content);
      return;
    }
    const rename = event.target.closest('[data-analysis-rename]');
    if (rename) {
      const record = state.analysisRecords.find(item => item.id === rename.dataset.analysisRename);
      if (!record) return;
      const name = window.prompt('重命名分析记录', record.name);
      if (name && name.trim()) {
        record.name = name.trim().slice(0, 80);
        persist();
        renderList();
        toast('已重命名', 'success');
      }
      return;
    }
    const del = event.target.closest('[data-analysis-delete]');
    if (del) {
      const record = state.analysisRecords.find(item => item.id === del.dataset.analysisDelete);
      if (!record) return;
      showConfirm({
        title: '删除分析记录？',
        text: `「${record.name}」将从本机移除。`,
        confirmText: '删除记录',
        onConfirm: () => {
          state.analysisRecords = state.analysisRecords.filter(item => item.id !== record.id);
          persist();
          renderList();
          toast('记录已删除', 'success');
        }
      });
    }
  });
  renderList();
}

/* -------------------------
   AI events
   ------------------------- */
function onAiClick(event) {
  const target = event.target;
  const globalAction = target.closest('[data-action]')?.dataset.action;
  if (globalAction === 'open-ai-settings') {
    event.preventDefault();
    openAiSettings();
    return;
  }
  if (globalAction === 'open-analysis-records') {
    event.preventDefault();
    openAnalysisRecords();
    return;
  }
  const action = target.closest('[data-ai-action]')?.dataset.aiAction;
  if (action) {
    if (action === 'upload') {
      event.preventDefault();
      aiUI.replaceTargetId = null;
      $('#aiImageFile')?.click();
      return;
    }
    if (action === 'replace') {
      event.preventDefault();
      aiUI.replaceTargetId = aiUI.selectedId;
      $('#aiImageFile')?.click();
      return;
    }
    if (action === 'add-url') { event.preventDefault(); addAiImageUrl(); return; }
    if (action === 'describe') { event.preventDefault(); openAiDescribeModal(); return; }
    if (action === 'settings') { event.preventDefault(); openAiSettings(); return; }
    if (action === 'send') { event.preventDefault(); sendAiMessage(); return; }
    if (action === 'clear-chat') {
      event.preventDefault();
      if (!aiUI.messages.length) { toast('对话已经是空的', 'info'); return; }
      showConfirm({
        title: '清空对话？',
        text: '图片和分析记录会保留，只清空当前对话上下文。',
        confirmText: '清空对话',
        onConfirm: () => { aiUI.messages = []; refreshAiChat(); }
      });
      return;
    }
  }
  const select = target.closest('[data-ai-select]');
  if (select) { selectAiImage(select.dataset.aiSelect); return; }
  const remove = target.closest('[data-ai-remove]');
  if (remove) { event.preventDefault(); removeAiImage(remove.dataset.aiRemove); return; }
  const enlarge = target.closest('[data-ai-enlarge]');
  if (enlarge) { event.preventDefault(); enlargeAiImage(enlarge.dataset.aiEnlarge); return; }
  const template = target.closest('[data-ai-template]');
  if (template) { event.preventDefault(); useAiTemplate(template.dataset.aiTemplate); return; }
  const copyMsg = target.closest('[data-ai-copy-message]');
  if (copyMsg) {
    const message = aiUI.messages.find(item => item.id === copyMsg.dataset.aiCopyMessage);
    if (message) copyText(message.content, '分析结果已复制');
    return;
  }
  const insertMsg = target.closest('[data-ai-insert-message]');
  if (insertMsg) {
    const message = aiUI.messages.find(item => item.id === insertMsg.dataset.aiInsertMessage);
    if (!message) return;
    promptInsertNormal(message.content);
    ui.tab = 'prompt';
    persist();
    renderAll();
    toast('已写入提示词版面', 'success');
    return;
  }
  const splitMsg = target.closest('[data-ai-split-message]');
  if (splitMsg) {
    const message = aiUI.messages.find(item => item.id === splitMsg.dataset.aiSplitMessage);
    if (message) applyAnalysisToPrompt(message.content);
  }
}
function onAiChange(event) {
  if (event.target.id === 'aiImageFile') handleAiFileInput(event.target);
}
function onAiKeydown(event) {
  if (event.target.id === 'aiChatInput' && event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    sendAiMessage();
  }
}
document.addEventListener('click', onAiClick);
document.addEventListener('change', onAiChange);
document.addEventListener('keydown', onAiKeydown);
