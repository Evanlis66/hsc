/* =========================================================
   NAI 画师串工坊 · core state, data & shared helpers
   ========================================================= */

const STORAGE_KEY = 'nai_artist_studio_v1';
const EXPORT_APP = 'NAI Artist Prompt Studio';
const DANBOORU_BASE = 'https://danbooru.donmai.us';
const SAFEBOORU_BASE = 'https://safebooru.org';
const DANBOORU_PROXIES = [
  url => `https://cors.tools/${url}`,
  url => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
  url => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`,
  url => `https://corsproxy.io/?url=${encodeURIComponent(url)}`
];
const SAFEBOORU_PROXIES = DANBOORU_PROXIES;
/* 第三级备用图源：moebooru 系站点，接口与 Danbooru 类似且不拦截公共代理 */
const MOEBOORU_SITES = [
  { key: 'yande', name: 'yande.re', base: 'https://yande.re' },
  { key: 'konachan', name: 'Konachan', base: 'https://konachan.net' }
];
const CAT_COLORS = ['#101010', '#3a3a3a', '#595959', '#787878', '#969696', '#b3b3b3', '#2a2a2a', '#6a6a6a'];

let loadNotice = '';
let state = loadState();
let ui = {
  tab: ['artists', 'strings', 'random', 'prompt', 'library', 'ai', 'saves'].includes(state.ui?.tab) ? state.ui.tab : 'artists',
  folderId: state.ui?.folderId || 'all',
  search: '',
  randomResults: []
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function icon(name, cls = '') {
  return `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeTag(raw) {
  let t = String(raw ?? '').trim();
  t = t.replace(/^artist\s*[:：]\s*/i, '');
  t = t.replace(/^[,，]+|[,，]+$/g, '').trim();
  t = t.replace(/_/g, ' ');
  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

function tagKey(tag) {
  return normalizeTag(tag).toLowerCase();
}

function slugFromTag(tag) {
  return normalizeTag(tag).replace(/\s+/g, '_');
}

function safeImageUrl(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^data:image\//i.test(s)) return s;
  try {
    const url = new URL(s, location.href);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
  } catch (err) { /* ignore */ }
  return '';
}

function uniqueUrls(list) {
  const seen = new Set();
  const out = [];
  for (const item of list || []) {
    const url = safeImageUrl(item);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
  }
  return out;
}

function uniqueBy(list, keyFn) {
  const seen = new Set();
  const out = [];
  for (const item of list || []) {
    const key = keyFn(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function formatNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '0';
  return n.toLocaleString('zh-CN');
}

function formatTime(date = new Date()) {
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatDate(ts) {
  const d = new Date(Number(ts) || Date.now());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function catColor(name) {
  let hash = 0;
  const text = String(name || '');
  for (let i = 0; i < text.length; i++) hash = ((hash * 31) + text.charCodeAt(i)) >>> 0;
  return CAT_COLORS[hash % CAT_COLORS.length];
}

function copyText(text, message = '已复制') {
  const value = String(text ?? '');
  if (!value.trim()) { toast('没有可复制的内容', 'info'); return; }
  const done = () => toast(message, 'success');
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(value).then(done).catch(() => fallbackCopy(value, done));
  } else {
    fallbackCopy(value, done);
  }
}

function fallbackCopy(value, callback) {
  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  try { document.execCommand('copy'); callback(); }
  catch (err) { toast('复制失败，请手动选择文本', 'error'); }
  finally { textarea.remove(); }
}

function toast(message, type = 'info', duration = 2800) {
  const stack = $('#toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const iconName = type === 'success' ? 'check' : 'info';
  el.innerHTML = `${icon(iconName)}<span>${esc(message)}</span>`;
  stack.appendChild(el);
  while (stack.children.length > 4) stack.firstElementChild.remove();
  setTimeout(() => {
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 240);
  }, duration);
}

function downloadFile(content, filename, type = 'application/json') {
  const blob = new Blob([content], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* -------------------------
   State
   ------------------------- */
function defaultFormats() {
  return [
    { id: 'comma', name: '格式 A · 逗号标签', item: '{tag}', separator: ', ', precision: 2, builtin: true },
    { id: 'newline', name: '格式 B · 换行标签', item: '{tag}', separator: '\\n', precision: 2, builtin: true },
    { id: 'nai_weight', name: '格式 C · NAI 权重', item: '{weight}::{artist_prefix}{tag_underscore}::', separator: ', ', precision: 2, builtin: true }
  ];
}
function defaultPromptDraft() {
  return {
    string: '',
    normal: '',
    quality: '',
    negative: '',
    artists: '',
    weights: '',
    order: ['string', 'normal', 'quality'],
    enabled: { string: true, normal: true, quality: true },
    updatedAt: 0
  };
}
function defaultState() {
  return {
    version: 2,
    artists: [],
    strings: [],
    folders: [],
    keptStringId: null,
    formats: defaultFormats(),
    currentFormatId: 'comma',
    settings: {
      sortArtists: 'recent',
      sortStrings: 'recent',
      danbooruProxy: '',
      random: {
        folderIds: [], lockedIds: [], mode: 'append', count: 3, per: 2, allowDup: false, combine: true,
        weights: { enabled: false, min: 0.8, max: 1.2, precision: 2, target: 'per', allowDup: false, preserveLocked: true }
      }
    },
    promptDraft: defaultPromptDraft(),
    promptTemplates: [],
    promptSnippets: [],
    saveModules: [],
    saveCategories: [],
    attachments: [],
    aiConfig: { baseUrl: 'https://api.openai.com/v1', model: '', apiKey: '' },
    analysisRecords: [],
    ui: { tab: 'artists', folderId: 'all' }
  };
}

const IDB_NAME = 'nai_artist_studio_v1';
const IDB_STORE = 'state';
let storageReady = false;
let storageTimer = null;
let storageDbPromise = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return normalizeState(JSON.parse(raw));
  } catch (err) {
    loadNotice = '本地数据读取失败，已为你打开一个空工作台。';
    return defaultState();
  }
}

function storageSmallSnapshot() {
  return {
    version: state.version,
    formats: state.formats,
    currentFormatId: state.currentFormatId,
    settings: state.settings,
    promptDraft: state.promptDraft,
    promptTemplates: state.promptTemplates,
    aiConfig: state.aiConfig,
    ui: state.ui
  };
}

function storageLargeSnapshot() {
  return {
    artists: state.artists,
    strings: state.strings,
    keptStringId: state.keptStringId,
    promptSnippets: state.promptSnippets,
    saveModules: state.saveModules,
    saveCategories: state.saveCategories,
    attachments: state.attachments,
    analysisRecords: state.analysisRecords,
    folders: state.folders
  };
}

function openStorageDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB 不可用')); return; }
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB 打开失败'));
  });
}

async function storageDb() {
  if (!storageDbPromise) {
    storageDbPromise = openStorageDb().catch(err => { storageDbPromise = null; throw err; });
  }
  return storageDbPromise;
}

async function idbGetLarge() {
  const db = await storageDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const request = tx.objectStore(IDB_STORE).get('large');
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

async function idbPutLarge(value) {
  const db = await storageDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(value, 'large');
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('IndexedDB 写入失败'));
  });
}

async function hydrateStateFromStorage() {
  let large = null;
  try {
    large = await idbGetLarge();
  } catch (err) {
    large = null;
  }
  if (large && typeof large === 'object') {
    state = normalizeState({ ...state, ...large });
  } else {
    const hasLarge = state.artists.length || state.strings.length || state.promptSnippets.length ||
      state.saveModules.length || state.attachments.length || state.analysisRecords.length || (state.folders || []).length;
    if (hasLarge) {
      try { await idbPutLarge(storageLargeSnapshot()); } catch (err) { /* keep localStorage fallback */ }
    }
  }
  storageReady = true;
  ui.tab = ['artists', 'strings', 'random', 'prompt', 'library', 'ai', 'saves'].includes(state.ui?.tab) ? state.ui.tab : ui.tab;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(storageSmallSnapshot())); } catch (err) { /* ignore */ }
}

function scheduleLargeSave() {
  if (!storageReady) return;
  if (storageTimer) clearTimeout(storageTimer);
  storageTimer = setTimeout(() => {
    storageTimer = null;
    idbPutLarge(storageLargeSnapshot()).catch(() => { /* 下次保存会重试 */ });
  }, 420);
}

function normalizeState(data) {
  const base = defaultState();
  if (!data || typeof data !== 'object') return base;
  const next = {
    ...base,
    ...data,
    settings: {
      ...base.settings,
      ...(data.settings || {}),
      random: {
        ...base.settings.random,
        ...((data.settings || {}).random || {}),
        weights: {
          ...base.settings.random.weights,
          ...(((data.settings || {}).random || {}).weights || {})
        }
      }
    },
    ui: { ...base.ui, ...(data.ui || {}) }
  };

  const savedFormats = Array.isArray(data.formats) ? data.formats : [];
  next.formats = defaultFormats().map(def => {
    const saved = savedFormats.find(format => format && format.id === def.id);
    if (!saved) return { ...def };
    let item = String(saved.item || def.item).slice(0, 140);
    if (def.id === 'nai_weight' && item === '{weight}::{tag}::') item = def.item;
    return {
      id: def.id,
      name: String(saved.name || def.name).slice(0, 60),
      item: item.includes('{tag}') || item.includes('{tag_underscore}') ? item : def.item,
      separator: String(saved.separator ?? def.separator).slice(0, 40),
      precision: Number(saved.precision) === 1 ? 1 : 2,
      builtin: true
    };
  });
  next.currentFormatId = next.formats.some(format => format.id === data.currentFormatId)
    ? data.currentFormatId : 'comma';

  /* 旧版「分类」数据只在这里读一次，用于迁移成画师文件夹 */
  const legacyCategories = Array.isArray(data.categories)
    ? data.categories.filter(c => c && c.id && c.name).map(c => ({
        id: String(c.id),
        name: String(c.name).slice(0, 28)
      }))
    : [];
  const legacyCatIds = new Set(legacyCategories.map(c => c.id));
  const legacyArtistCats = new Map();
  for (const raw of Array.isArray(data.artists) ? data.artists : []) {
    if (!raw || typeof raw !== 'object') continue;
    const tag = normalizeTag(raw.tag || raw.name || '');
    if (!tag) continue;
    const cats = (Array.isArray(raw.categories) ? [...new Set(raw.categories.map(String))] : []).filter(id => legacyCatIds.has(id));
    if (cats.length) legacyArtistCats.set(tagKey(tag), cats);
  }

  next.artists = (Array.isArray(data.artists) ? data.artists : []).map(a => normalizeArtist(a)).filter(Boolean);
  const currentFormat = next.formats.find(format => format.id === next.currentFormatId) || next.formats[0];
  next.strings = (Array.isArray(data.strings) ? data.strings : [])
    .map(s => normalizeString(s, currentFormat))
    .filter(Boolean);
  const artistIds = new Set(next.artists.map(artist => artist.id));
  next.folders = (Array.isArray(data.folders) ? data.folders : [])
    .filter(folder => folder && folder.id && folder.name)
    .map(folder => ({
      id: String(folder.id),
      name: String(folder.name).slice(0, 40),
      note: String(folder.note || '').slice(0, 160),
      artistIds: Array.isArray(folder.artistIds)
        ? [...new Set(folder.artistIds.map(String).filter(id => artistIds.has(id)))]
        : [],
      createdAt: Number(folder.createdAt) || Date.now(),
      updatedAt: Number(folder.updatedAt) || Number(folder.createdAt) || Date.now()
    }));
  if (!Array.isArray(data.folders) && next.artists.some(artist => artist.favorite)) {
    next.folders.push({
      id: uid('folder'),
      name: '收藏',
      note: '从旧版收藏自动迁移',
      artistIds: next.artists.filter(artist => artist.favorite).map(artist => artist.id),
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
  }
  if (legacyCategories.length) {
    for (const category of legacyCategories) {
      let folder = next.folders.find(item => item.name === category.name);
      if (!folder) {
        folder = {
          id: uid('folder'),
          name: category.name,
          note: '从旧版分类迁移',
          artistIds: [],
          createdAt: Date.now(),
          updatedAt: Date.now()
        };
        next.folders.push(folder);
      }
      for (const artist of next.artists) {
        const cats = legacyArtistCats.get(tagKey(artist.tag)) || [];
        if (cats.includes(category.id) && !folder.artistIds.includes(artist.id)) {
          folder.artistIds.push(artist.id);
        }
      }
    }
  }

  /* 旧版随机范围（分类 id）按分类名对应到迁移后的文件夹 */
  const legacyFolderIdByCategory = new Map(legacyCategories.map(category => [
    category.id,
    next.folders.find(folder => folder.name === category.name)?.id || ''
  ]));
  const legacyScopeFolderIds = (Array.isArray(data.settings?.random?.scope) ? data.settings.random.scope : [])
    .map(id => legacyFolderIdByCategory.get(String(id)))
    .filter(Boolean);

  const folderIds = new Set(next.folders.map(folder => folder.id));
  next.settings.random.folderIds = [...new Set([
    ...(Array.isArray(next.settings.random.folderIds) ? next.settings.random.folderIds.map(String) : []),
    ...legacyScopeFolderIds
  ].filter(id => folderIds.has(id)))];
  const lockedStringIds = new Set(next.strings.filter(str => str.locked).map(str => str.id));
  next.settings.random.lockedIds = Array.isArray(next.settings.random.lockedIds)
    ? [...new Set(next.settings.random.lockedIds.map(String).filter(id => lockedStringIds.has(id)))]
    : [];
  next.settings.random.mode = ['append', 'combine', 'independent'].includes(next.settings.random.mode)
    ? next.settings.random.mode
    : (next.settings.random.combine === false ? 'independent' : 'append');
  next.settings.random.count = clamp(parseInt(next.settings.random.count, 10) || 3, 1, 8);
  next.settings.random.per = clamp(parseInt(next.settings.random.per, 10) || 2, 1, 6);
  next.settings.random.allowDup = !!next.settings.random.allowDup;
  next.settings.random.combine = next.settings.random.mode !== 'independent';
  const weights = next.settings.random.weights;
  weights.enabled = !!weights.enabled;
  weights.min = clamp(Number.parseFloat(weights.min) || 0.8, 0.1, 10);
  weights.max = clamp(Number.parseFloat(weights.max) || 1.2, 0.1, 10);
  if (weights.min > weights.max) [weights.min, weights.max] = [weights.max, weights.min];
  weights.precision = Number(weights.precision) === 1 ? 1 : 2;
  weights.target = weights.target === 'whole' ? 'whole' : 'per';
  weights.allowDup = !!weights.allowDup;
  weights.preserveLocked = weights.preserveLocked !== false;
  next.settings.danbooruProxy = String(next.settings.danbooruProxy || '').trim();

  next.promptDraft = normalizePromptDraft(data.promptDraft);
  next.promptTemplates = (Array.isArray(data.promptTemplates) ? data.promptTemplates : [])
    .filter(tpl => tpl && typeof tpl === 'object')
    .map(tpl => ({
      id: String(tpl.id || uid('tpl')),
      name: String(tpl.name || '未命名模板').slice(0, 64),
      category: String(tpl.category || '').slice(0, 32),
      content: {
        normal: String(tpl.content?.normal ?? tpl.normal ?? ''),
        negative: String(tpl.content?.negative ?? tpl.negative ?? ''),
        artists: String(tpl.content?.artists ?? tpl.artists ?? ''),
        string: String(tpl.content?.string ?? tpl.string ?? ''),
        weights: String(tpl.content?.weights ?? tpl.weights ?? '')
      },
      createdAt: Number(tpl.createdAt) || Date.now()
    }));
  next.analysisRecords = (Array.isArray(data.analysisRecords) ? data.analysisRecords : [])
    .filter(record => record && typeof record === 'object')
    .map(record => ({
      id: String(record.id || uid('ana')),
      name: String(record.name || record.type || '分析记录').slice(0, 80),
      type: String(record.type || '综合分析').slice(0, 40),
      content: String(record.content || ''),
      imageThumb: safeImageUrl(record.imageThumb || record.thumb || ''),
      createdAt: Number(record.createdAt) || Date.now()
    }));
  next.promptSnippets = (Array.isArray(data.promptSnippets) ? data.promptSnippets : [])
    .filter(item => item && typeof item === 'object')
    .map(item => {
      const rawType = String(item.type || item.kind || 'normal');
      const type = rawType === 'quality' ? 'quality'
        : (rawType === 'string' || rawType === 'artists') ? 'string'
          : rawType === 'normal' ? 'normal' : 'other';
      return {
        id: String(item.id || uid('snip')),
        name: String(item.name || '未命名提示词').slice(0, 64),
        type,
        kind: type,
        content: String(item.content || ''),
        category: String(item.category || '').slice(0, 32),
        tags: String(item.tags || '').slice(0, 120),
        note: String(item.note || '').slice(0, 240),
        createdAt: Number(item.createdAt) || Date.now(),
        updatedAt: Number(item.updatedAt) || Number(item.createdAt) || Date.now()
      };
    });
  next.saveCategories = (Array.isArray(data.saveCategories) ? data.saveCategories : [])
    .filter(item => item && item.id && item.name)
    .map(item => ({ id: String(item.id), name: String(item.name).slice(0, 28), createdAt: Number(item.createdAt) || Date.now() }));
  const saveCatIds = new Set(next.saveCategories.map(item => item.id));
  next.attachments = (Array.isArray(data.attachments) ? data.attachments : [])
    .filter(item => item && typeof item === 'object')
    .map(item => ({
      id: String(item.id || uid('att')),
      name: String(item.name || '附件').slice(0, 80),
      url: safeImageUrl(item.url || item.full || ''),
      thumb: safeImageUrl(item.thumb || item.preview || item.url || ''),
      linkedType: String(item.linkedType || ''),
      linkedId: String(item.linkedId || ''),
      createdAt: Number(item.createdAt) || Date.now()
    }))
    .filter(item => item.url);
  next.saveModules = (Array.isArray(data.saveModules) ? data.saveModules : [])
    .filter(item => item && typeof item === 'object')
    .map(item => ({
      id: String(item.id || uid('save')),
      title: String(item.title || '未命名保存').slice(0, 80),
      normal: String(item.normal || ''),
      string: String(item.string || ''),
      quality: String(item.quality || ''),
      weights: String(item.weights || ''),
      formatId: String(item.formatId || next.currentFormatId),
      note: String(item.note || '').slice(0, 300),
      tags: String(item.tags || '').slice(0, 160),
      categories: Array.isArray(item.categories) ? [...new Set(item.categories.map(String).filter(id => saveCatIds.has(id)))] : [],
      attachments: Array.isArray(item.attachments) ? item.attachments.map(att => ({
        id: String(att.id || uid('att')),
        name: String(att.name || '附件').slice(0, 80),
        url: safeImageUrl(att.url || att.full || ''),
        thumb: safeImageUrl(att.thumb || att.url || '')
      })).filter(att => att.url) : [],
      coverUrl: safeImageUrl(item.coverUrl || ''),
      coverSource: ['user', 'local', 'artist'].includes(item.coverSource) ? item.coverSource : '',
      createdAt: Number(item.createdAt) || Date.now()
    }));
  next.aiConfig = {
    baseUrl: String(data.aiConfig?.baseUrl || base.aiConfig.baseUrl || '').trim(),
    model: String(data.aiConfig?.model || '').trim(),
    apiKey: String(data.aiConfig?.apiKey || '')
  };

  if (!next.strings.some(s => s.id === next.keptStringId && s.locked)) {
    next.keptStringId = (next.strings.find(s => s.locked) || {}).id || null;
  }

  if (!['artists', 'strings', 'random', 'prompt', 'library', 'ai', 'saves'].includes(next.ui.tab)) next.ui.tab = 'artists';
  const folderFilter = next.ui.folderId || 'all';
  next.ui.folderId = ['all', 'uncategorized'].includes(folderFilter) || next.folders.some(folder => folder.id === folderFilter)
    ? folderFilter : 'all';

  /* 丢弃已废弃的旧字段，避免旧备份把它们带回状态里 */
  delete next.categories;
  delete next.autoCategoryRules;
  delete next.artistYearLimits;
  delete next.settings.random.scope;
  delete next.ui.categoryId;
  return next;
}

function normalizePromptDraft(raw) {
  const base = defaultPromptDraft();
  const src = raw && typeof raw === 'object' ? raw : {};
  const draft = {
    ...base,
    ...src,
    enabled: { ...base.enabled, ...(src.enabled || {}) }
  };
  const ids = ['string', 'normal', 'quality'];
  const legacyIds = ['negative', 'artists', 'weights'];
  for (const id of [...ids, ...legacyIds]) {
    draft[id] = String(draft[id] ?? '');
  }
  for (const id of ids) {
    draft.enabled[id] = draft.enabled[id] !== false;
  }
  draft.order = Array.isArray(src.order)
    ? [...new Set(src.order.map(String).filter(id => ids.includes(id)))]
    : [];
  for (const id of ids) {
    if (!draft.order.includes(id)) draft.order.push(id);
  }
  draft.updatedAt = Number(draft.updatedAt) || 0;
  return draft;
}

function normalizeArtist(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const tag = normalizeTag(raw.tag || raw.name || '');
  if (!tag) return null;
  const works = normalizeWorks(raw.works);
  const covers = uniqueUrls(Array.isArray(raw.covers) ? raw.covers : []);
  const fallbackCovers = defaultCoversFor(tag, raw.slug || slugFromTag(tag), works);
  const finalCovers = covers.length ? covers : fallbackCovers;
  return {
    id: String(raw.id || uid('a')),
    name: String(raw.name || tag).slice(0, 64),
    tag,
    slug: String(raw.slug || slugFromTag(tag)),
    posts: Number(raw.posts) || 0,
    works,
    covers: finalCovers,
    coverIndex: clamp(parseInt(raw.coverIndex, 10) || 0, 0, Math.max(0, finalCovers.length - 1)),
    favorite: !!raw.favorite,
    held: !!raw.held,
    source: String(raw.source || 'manual'),
    createdAt: Number(raw.createdAt) || Date.now()
  };
}

function normalizeString(raw, activeFormat) {
  if (!raw || typeof raw !== 'object') return null;
  const covers = uniqueUrls(Array.isArray(raw.covers) ? raw.covers : []);
  const items = normalizeStringItems(raw.items, raw.content);
  const content = String(raw.content || '').trim() || formatItemsForFormat(items, activeFormat);
  const coverSources = {};
  if (raw.coverSources && typeof raw.coverSources === 'object') {
    for (const [url, source] of Object.entries(raw.coverSources)) {
      if (covers.includes(url) && ['user', 'local', 'artist'].includes(source)) coverSources[url] = source;
    }
  }
  return {
    id: String(raw.id || uid('s')),
    name: String(raw.name || '未命名画师串').slice(0, 64),
    content,
    items,
    covers,
    coverSources,
    coverIndex: clamp(parseInt(raw.coverIndex, 10) || 0, 0, Math.max(0, covers.length - 1)),
    coverSource: ['user', 'local', 'artist'].includes(raw.coverSource) ? raw.coverSource : (covers.length ? 'user' : ''),
    favorite: !!raw.favorite,
    locked: !!raw.locked,
    createdAt: Number(raw.createdAt) || Date.now()
  };
}

function makeRemoteWork(url, thumb, label = '', kind = 'imported', source = '') {
  const full = safeImageUrl(url);
  if (!full) return null;
  return {
    id: uid('w'), full, thumb: safeImageUrl(thumb) || full,
    label: String(label || ''), kind, source: String(source || '')
  };
}

function normalizeWorks(list) {
  let source = list;
  if (typeof source === 'string') source = parseUrlList(source);
  if (!Array.isArray(source)) return [];
  const works = [];
  for (const item of source) {
    let work = null;
    if (typeof item === 'string') {
      work = makeRemoteWork(item);
    } else if (item && typeof item === 'object') {
      const full = item.full || item.url || item.file_url || item.sample_url || item.image || '';
      const thumb = item.thumb || item.preview_url || item.thumbnail || full;
      work = makeRemoteWork(full, thumb, item.label || '', item.kind || 'imported', item.source || '');
    }
    if (work) works.push(work);
  }
  return uniqueBy(works, w => w.full);
}

function defaultCoversFor(tag, slug, works) {
  return uniqueUrls((works || []).map(w => w.thumb || w.full)).slice(0, 8);
}

function persist() {
  state.ui.tab = ui.tab;
  state.ui.folderId = ui.folderId;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storageSmallSnapshot()));
  } catch (err) {
    toast('本地配置保存失败，请检查浏览器存储权限', 'error', 4200);
    return false;
  }
  updateStorageUI(JSON.stringify(state));
  scheduleLargeSave();
  return true;
}

function commitAll() {
  persist();
  renderSidebar();
  renderMain();
}

function commitContent() {
  persist();
  renderSidebar();
  renderContent();
}

/* -------------------------
   Media
   ------------------------- */
function danbooruTagUrl(tag) {
  const safe = String(tag || '').replace(/\s+/g, '_');
  return `${DANBOORU_BASE}/posts?tags=${encodeURIComponent(`${safe} rating:g`)}`;
}
function danbooruWikiUrl(tag) {
  return `${DANBOORU_BASE}/wiki_pages/${encodeURIComponent(String(tag || '').replace(/\s+/g, '_'))}`;
}
function buildDanbooruUrl(path, params = {}) {
  const url = new URL(path, DANBOORU_BASE);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  return url.toString();
}
function applyProxyTemplate(template, apiUrl) {
  const encoded = encodeURIComponent(apiUrl);
  if (template.includes('{url}')) return template.split('{url}').join(encoded);
  if (template.includes('{raw}')) return template.split('{raw}').join(apiUrl);
  return `${template}${template.includes('?') ? '&' : '?'}url=${encoded}`;
}
function buildLocalDanbooruUrl(base, path, params = {}) {
  const url = base.startsWith('http') ? new URL(base + path) : new URL(base + path, location.href);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  return url.toString();
}
async function fetchWithTimeout(url, timeout = 12000, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, {
      ...options,
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json', ...(options.headers || {}) }
    });
  } finally {
    clearTimeout(timer);
  }
}
async function fetchDanbooruJson(path, params = {}) {
  const apiUrl = buildDanbooruUrl(path, params);
  const customProxy = String(state.settings?.danbooruProxy || '').trim();
  const attempts = [];
  const isLocalProxyOrigin = /^https?:$/.test(location.protocol) && location.port === '8765';
  if (isLocalProxyOrigin) {
    attempts.push({
      label: '本地 Danbooru 代理',
      url: buildLocalDanbooruUrl('/api/danbooru', path, params),
      timeout: 28000
    });
  } else if (location.protocol === 'file:') {
    attempts.push({
      label: '本地 Danbooru 代理',
      url: buildLocalDanbooruUrl('http://127.0.0.1:8765/api/danbooru', path, params),
      timeout: 4500
    });
  }
  if (customProxy) attempts.push({ label: '自定义代理', url: applyProxyTemplate(customProxy, apiUrl), timeout: 18000 });
  attempts.push({ label: '直连', url: apiUrl, timeout: 12000 });
  if (!customProxy) {
    DANBOORU_PROXIES.forEach((makeUrl, index) => {
      attempts.push({ label: `备用代理 ${index + 1}`, url: makeUrl(apiUrl), timeout: index === 0 ? 20000 : 12000 });
    });
  }
  let lastError = null;
  for (const attempt of attempts) {
    try {
      const response = await fetchWithTimeout(attempt.url, attempt.timeout);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data && typeof data === 'object') return data;
      throw new Error('返回内容不是 JSON');
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`Danbooru 请求失败：${lastError?.message || '网络错误'}。已自动尝试直连与公共代理仍失败，可在「网络设置」配置自己的 CORS 代理。`);
}
function filterArtistTags(data, limit = 50) {
  return (Array.isArray(data) ? data : [])
    .filter(tag => tag && tag.category === 1 && !tag.is_deprecated && Number(tag.post_count) > 0)
    .sort((a, b) => Number(b.post_count) - Number(a.post_count))
    .slice(0, limit);
}
async function searchDanbooruTagsViaPosts(query, limit = 24) {
  const q = normalizeTag(query).replace(/\s+/g, '_');
  if (!q) return [];
  const apiUrl = buildDanbooruUrl('/posts.json', { tags: q, limit: '20' });
  const response = await fetchWithTimeout(apiUrl, 8000);
  if (!response.ok) throw new Error(`Danbooru HTTP ${response.status}`);
  const posts = await response.json();
  if (!Array.isArray(posts) || !posts.length) return [];
  const counts = new Map();
  for (const post of posts) {
    String(post?.tag_string_artist || '').split(/\s+/).filter(Boolean).forEach(tag => {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    });
  }
  const list = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, post_count: 0, sample_count: count, category: 1, source: 'danbooru' }));
  if (!list.some(item => item.name.toLowerCase() === q.toLowerCase())) {
    list.unshift({ name: q, post_count: 0, sample_count: 0, category: 1, source: 'danbooru' });
  }
  return list.slice(0, clamp(Number(limit) || 24, 1, 50));
}
async function searchDanbooruArtistTags(query, limit = 24) {
  const q = normalizeTag(query).replace(/\s+/g, '_');
  if (!q) return [];
  try {
    const viaPosts = await searchDanbooruTagsViaPosts(query, limit);
    if (viaPosts.length) return viaPosts;
  } catch (err) { /* 直连不可用时继续走代理标签接口 */ }
  const max = clamp(Number(limit) || 24, 1, 50);
  const base = { 'search[category]': '1', 'search[order]': 'count' };

  const exactName = fetchDanbooruJson('/tags.json', {
    ...base,
    'search[name_matches]': q,
    limit: '8'
  }).then(data => filterArtistTags(data, 8)).catch(() => []);
  const exactAlias = fetchDanbooruJson('/tags.json', {
    ...base,
    'search[name_or_alias_matches]': q,
    limit: '8'
  }).then(data => filterArtistTags(data, 8)).catch(() => []);

  const nameHits = await exactName;
  if (nameHits.length) return nameHits.slice(0, max);
  const aliasHits = await exactAlias;
  const exact = uniqueBy([...nameHits, ...aliasHits], tag => tagKey(tag.name));
  if (exact.length) return exact.slice(0, max);

  const wildcard = await fetchDanbooruJson('/tags.json', {
    ...base,
    'search[name_matches]': `*${q}*`,
    limit: String(max)
  });
  return filterArtistTags(wildcard, max);
}
async function fetchDanbooruPosts(tag, limit = 30) {
  const safeTag = normalizeTag(tag).replace(/\s+/g, '_');
  if (!safeTag) return [];
  const data = await fetchDanbooruJson('/posts.json', {
    tags: `${safeTag} rating:g`,
    limit: String(clamp(Number(limit) || 30, 1, 100))
  });
  return (Array.isArray(data) ? data : []).filter(post => post && !post.is_banned && !post.is_deleted && post.preview_file_url);
}
function worksFromDanbooruPosts(posts) {
  return uniqueBy((Array.isArray(posts) ? posts : []).map(post => {
    const ext = String(post.file_ext || '').toLowerCase();
    if (ext && !['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return null;
    return makeRemoteWork(
      post.file_url || post.large_file_url || post.sample_file_url || post.preview_file_url,
      post.large_file_url || post.sample_file_url || post.preview_file_url,
      post.id ? `Danbooru #${post.id}` : 'Danbooru 作品',
      'danbooru',
      'danbooru'
    );
  }).filter(Boolean), work => work.full);
}
function localServiceUrl(path) {
  if (/^https?:$/.test(location.protocol) && location.port === '8765') return `/api${path}`;
  return `http://127.0.0.1:8765/api${path}`;
}
function buildSafebooruApiUrl(tag, limit = 100) {
  const url = new URL('/index.php', SAFEBOORU_BASE);
  url.searchParams.set('page', 'dapi');
  url.searchParams.set('s', 'post');
  url.searchParams.set('q', 'index');
  url.searchParams.set('json', '1');
  url.searchParams.set('tags', normalizeTag(tag).replace(/\s+/g, '_'));
  url.searchParams.set('limit', String(clamp(Number(limit) || 100, 1, 100)));
  return url.toString();
}
async function fetchSafebooruPosts(tag, limit = 100) {
  const safeTag = normalizeTag(tag).replace(/\s+/g, '_');
  if (!safeTag) return [];
  const max = clamp(Number(limit) || 100, 1, 100);
  const directUrl = buildSafebooruApiUrl(safeTag, max);
  const customProxy = String(state.settings?.danbooruProxy || '').trim();
  const isLocalPage = /^https?:$/.test(location.protocol) && location.port === '8765';
  const attempts = [];
  if (isLocalPage) {
    const localUrl = new URL(localServiceUrl('/safebooru/posts'), location.href);
    localUrl.searchParams.set('tags', safeTag);
    localUrl.searchParams.set('limit', String(max));
    attempts.push({ label: '本地 Safebooru 代理', url: localUrl.toString(), timeout: 28000 });
  } else if (location.protocol === 'file:') {
    const localUrl = new URL(`http://127.0.0.1:8765/api/safebooru/posts`);
    localUrl.searchParams.set('tags', safeTag);
    localUrl.searchParams.set('limit', String(max));
    attempts.push({ label: '本地 Safebooru 代理', url: localUrl.toString(), timeout: 5000 });
  }
  if (customProxy) attempts.push({ label: '自定义代理', url: applyProxyTemplate(customProxy, directUrl), timeout: 18000 });
  attempts.push({ label: '直连', url: directUrl, timeout: 12000 });
  if (!customProxy) {
    SAFEBOORU_PROXIES.forEach((makeUrl, index) => {
      attempts.push({ label: `备用代理 ${index + 1}`, url: makeUrl(directUrl), timeout: index === 0 ? 20000 : 12000 });
    });
  }
  let lastError = null;
  for (const attempt of attempts) {
    try {
      const response = await fetchWithTimeout(attempt.url, attempt.timeout);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = (await response.text()).trim();
      if (!text) return [];
      const data = JSON.parse(text);
      if (!Array.isArray(data)) throw new Error('返回内容不是 Safebooru JSON 数组');
      return data;
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`Safebooru 备用图源请求失败：${lastError?.message || '网络错误'}。GitHub Pages 需要可访问的 CORS 代理，可在「网络设置」填写你自己的代理。`);
}
function buildSafebooruAutocompleteUrl(query) {
  const url = new URL('/autocomplete.php', SAFEBOORU_BASE);
  url.searchParams.set('q', normalizeTag(query));
  return url.toString();
}
async function fetchSafebooruTagOptions(query) {
  const q = normalizeTag(query);
  if (!q) return [];
  const directUrl = buildSafebooruAutocompleteUrl(q);
  const customProxy = String(state.settings?.danbooruProxy || '').trim();
  const isLocalPage = /^https?:$/.test(location.protocol) && location.port === '8765';
  const attempts = [];
  if (isLocalPage) {
    attempts.push({ url: `/api/safebooru/autocomplete?q=${encodeURIComponent(q)}`, timeout: 15000 });
  }
  if (customProxy) attempts.push({ url: applyProxyTemplate(customProxy, directUrl), timeout: 18000 });
  attempts.push({ url: directUrl, timeout: 10000 });
  if (!customProxy) {
    SAFEBOORU_PROXIES.forEach((makeUrl, index) => {
      attempts.push({ url: makeUrl(directUrl), timeout: index === 0 ? 20000 : 12000 });
    });
  }
  let lastError = null;
  for (const attempt of attempts) {
    try {
      const response = await fetchWithTimeout(attempt.url, attempt.timeout);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('返回内容不是标签数组');
      return data;
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`Safebooru 标签搜索失败：${lastError?.message || '网络错误'}`);
}
async function searchSafebooruTags(query, limit = 24) {
  const data = await fetchSafebooruTagOptions(query);
  const max = clamp(Number(limit) || 24, 1, 50);
  return data.map(item => {
    const label = String(item?.label || '');
    const countMatch = label.match(/\((\d+)\)\s*$/);
    const name = String(item?.value || label.replace(/\s*\(\d+\)\s*$/, '')).trim();
    return {
      name,
      post_count: countMatch ? Number(countMatch[1]) : 0,
      category: 1,
      source: 'safebooru'
    };
  }).filter(tag => tag.name).slice(0, max);
}
function buildMoebooruUrl(site, path, params = {}) {
  const url = new URL(path, site.base);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  return url.toString();
}
async function fetchMoebooruJson(site, path, params = {}) {
  const apiUrl = buildMoebooruUrl(site, path, params);
  const customProxy = String(state.settings?.danbooruProxy || '').trim();
  const attempts = [];
  if (customProxy) attempts.push({ label: '自定义代理', url: applyProxyTemplate(customProxy, apiUrl), timeout: 18000 });
  attempts.push({ label: '直连', url: apiUrl, timeout: 10000 });
  if (!customProxy) {
    DANBOORU_PROXIES.forEach((makeUrl, index) => {
      attempts.push({ label: `备用代理 ${index + 1}`, url: makeUrl(apiUrl), timeout: index === 0 ? 20000 : 12000 });
    });
  }
  let lastError = null;
  for (const attempt of attempts) {
    try {
      const response = await fetchWithTimeout(attempt.url, attempt.timeout);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('返回内容不是 JSON 数组');
      return data;
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`${site.name} 请求失败：${lastError?.message || '网络错误'}`);
}
async function searchMoebooruTags(query, limit = 24) {
  const q = normalizeTag(query).replace(/\s+/g, '_');
  if (!q) return [];
  const max = clamp(Number(limit) || 24, 1, 50);
  const lists = await Promise.all(MOEBOORU_SITES.map(site =>
    fetchMoebooruJson(site, '/tag.json', { name: q, limit: '20' })
      .then(data => (Array.isArray(data) ? data : [])
        .filter(tag => tag && Number(tag.type) === 1 && Number(tag.count) > 0)
        .map(tag => ({
          name: String(tag.name || ''),
          post_count: Number(tag.count) || 0,
          category: 1,
          source: 'moebooru',
          siteKey: site.key,
          siteName: site.name,
          siteBase: site.base
        })))
      .catch(() => [])
  ));
  return uniqueBy(lists.flat(), tag => tagKey(tag.name)).slice(0, max);
}
function worksFromMoebooruPosts(posts, site) {
  return uniqueBy((Array.isArray(posts) ? posts : []).map(post => {
    if (!post) return null;
    if (post.rating && String(post.rating).toLowerCase() !== 's') return null;
    const ext = String(post.file_ext || '').toLowerCase();
    if (ext && !['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return null;
    const full = post.file_url || post.jpeg_url || post.sample_url || '';
    const thumb = post.sample_url || post.preview_url || full;
    const work = makeRemoteWork(
      full,
      thumb,
      post.id ? `${site.name} #${post.id}` : `${site.name} 图片`,
      site.key,
      site.key
    );
    if (work) work.grid = post.preview_url || work.thumb;
    return work;
  }).filter(Boolean), work => work.full);
}
async function fetchMoebooruPosts(tag, limit = 100) {
  const safeTag = normalizeTag(tag).replace(/\s+/g, '_');
  if (!safeTag) return { works: [], error: null };
  const max = clamp(Number(limit) || 100, 1, 100);
  let lastError = null;
  const lists = await Promise.all(MOEBOORU_SITES.map(site =>
    fetchMoebooruJson(site, '/post.json', { tags: `${safeTag} rating:s`, limit: String(max) })
      .then(posts => worksFromMoebooruPosts(posts, site))
      .catch(err => {
        lastError = err;
        return [];
      })
  ));
  const works = uniqueBy(lists.flat(), work => work.full);
  return { works, error: works.length ? null : lastError };
}
async function searchArtistTags(query, limit = 24) {
  const danbooruTask = searchDanbooruArtistTags(query, limit)
    .then(list => ({ list, source: 'danbooru' }))
    .catch(() => ({ list: [], source: 'danbooru' }));
  const safebooruTask = searchSafebooruTags(query, limit)
    .then(list => ({ list, source: 'safebooru' }))
    .catch(() => ({ list: [], source: 'safebooru' }));
  const fastDanbooru = await Promise.race([
    danbooruTask,
    new Promise(resolve => setTimeout(() => resolve({ list: [], source: 'danbooru', timeout: true }), 7000))
  ]);
  if (fastDanbooru.list.length) return fastDanbooru;
  const fallback = await Promise.race([
    safebooruTask,
    new Promise(resolve => setTimeout(() => resolve({ list: [], source: 'none' }), 18000))
  ]);
  if (fallback.list.length) return fallback;
  const moebooruList = await searchMoebooruTags(query, limit).catch(() => []);
  if (moebooruList.length) return { list: moebooruList, source: 'moebooru' };
  return fastDanbooru.timeout ? { list: [], source: 'safebooru' } : fallback;
}
function worksFromSafebooruPosts(posts) {
  return uniqueBy((Array.isArray(posts) ? posts : []).map(post => {
    const full = post.file_url || post.sample_url || post.image || '';
    const thumb = post.sample_url || post.preview_url || post.file_url || full;
    const work = makeRemoteWork(
      full,
      thumb,
      post.id ? `Safebooru #${post.id}` : 'Safebooru 图片',
      'safebooru',
      'safebooru'
    );
    if (work) work.grid = post.preview_url || post.sample_url || work.thumb;
    return work;
  }).filter(Boolean), work => work.full);
}
function isDanbooruImageUrl(url) {
  try {
    return /(^|\.)donmai\.us$/i.test(new URL(url).hostname);
  } catch (err) {
    return false;
  }
}
function isSafebooruImageUrl(url) {
  try {
    return /(^|\.)safebooru\.org$/i.test(new URL(url).hostname);
  } catch (err) {
    return false;
  }
}
function isMoebooruImageUrl(url) {
  try {
    return /(^|\.)(yande\.re|konachan\.net|konachan\.com)$/i.test(new URL(url).hostname);
  } catch (err) {
    return false;
  }
}
function probeImage(url, timeout = 4000) {
  return new Promise(resolve => {
    if (!url) {
      resolve(false);
      return;
    }
    let settled = false;
    const image = new Image();
    const finish = value => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      resolve(value);
    };
    const timer = setTimeout(() => finish(false), timeout);
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    image.referrerPolicy = 'no-referrer';
    image.src = url;
  });
}
async function fetchArtistImageWorks(tag, limit = 100) {
  const safeTag = normalizeTag(tag).replace(/\s+/g, '_');
  const max = clamp(Number(limit) || 100, 1, 100);
  let safebooruError = null;
  const safebooruPromise = fetchSafebooruPosts(safeTag, max).catch(err => {
    safebooruError = err;
    return [];
  });
  let danbooruError = null;
  let danbooruPosts = [];
  try {
    danbooruPosts = await Promise.race([
      fetchDanbooruPosts(safeTag, Math.min(30, max)),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Danbooru 请求超时，改用备用图源')), 9000))
    ]);
  } catch (err) {
    danbooruError = err;
  }
  const danbooruWorks = worksFromDanbooruPosts(danbooruPosts);
  if (danbooruWorks.length && await probeImage(danbooruWorks[0].thumb || danbooruWorks[0].full, 4000)) {
    return {
      works: danbooruWorks,
      imageSource: 'danbooru',
      imageLoadable: true,
      danbooruWorks,
      safebooruWorks: [],
      danbooruError,
      safebooruError
    };
  }
  const safebooruPosts = await safebooruPromise;
  const safebooruWorks = worksFromSafebooruPosts(safebooruPosts);
  if (safebooruWorks.length) {
    return {
      works: safebooruWorks,
      imageSource: 'safebooru',
      imageLoadable: true,
      danbooruWorks,
      safebooruWorks,
      moebooruWorks: [],
      danbooruError,
      safebooruError,
      moebooruError: null
    };
  }
  const moebooru = await fetchMoebooruPosts(safeTag, max);
  const moebooruWorks = moebooru.works;
  if (moebooruWorks.length) {
    const loadable = await probeImage(moebooruWorks[0].thumb || moebooruWorks[0].full, 5000);
    return {
      works: moebooruWorks,
      imageSource: 'moebooru',
      imageLoadable: loadable,
      danbooruWorks,
      safebooruWorks,
      moebooruWorks,
      danbooruError,
      safebooruError,
      moebooruError: null
    };
  }
  return {
    works: danbooruWorks,
    imageSource: danbooruWorks.length ? 'danbooru' : '',
    imageLoadable: false,
    danbooruWorks,
    safebooruWorks,
    moebooruWorks,
    danbooruError,
    safebooruError,
    moebooruError: moebooru.error
  };
}
function safebooruUrl(artist) {
  return `${SAFEBOORU_BASE}/index.php?page=post&s=list&tags=${encodeURIComponent(artist.tag.replace(/\s+/g, '_'))}`;
}
function artistCover(artist) {
  if (!artist.covers?.length) return '';
  return artist.covers[clamp(artist.coverIndex, 0, artist.covers.length - 1)] || artist.covers[0];
}
function stringCover(str) {
  if (!str.covers?.length) return '';
  return str.covers[clamp(str.coverIndex, 0, str.covers.length - 1)] || str.covers[0];
}
function findArtistByTag(tag) {
  const key = tagKey(tag);
  return state.artists.find(a => tagKey(a.tag) === key) || null;
}
function getLinkedArtists(str) {
  const artists = [];
  for (const item of stringItems(str)) {
    const found = findArtistByTag(item.tag);
    if (found) artists.push(found);
  }
  return uniqueBy(artists, a => a.id);
}

/* -------------------------
   Filtering
   ------------------------- */
function foldersForArtist(artistId) {
  return state.folders.filter(folder => folder.artistIds.includes(artistId));
}
function artistFolderNames(artistId) {
  return foldersForArtist(artistId).map(folder => folder.name).join(' ');
}
function ensureFolderByName(name) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 28);
  if (!clean) return null;
  let folder = state.folders.find(item => item.name.toLowerCase() === clean.toLowerCase());
  if (!folder) {
    folder = { id: uid('folder'), name: clean, note: '', artistIds: [], createdAt: Date.now(), updatedAt: Date.now() };
    state.folders.push(folder);
  }
  return folder;
}
function syncArtistFolders(artistId, folderIds) {
  const selected = new Set(folderIds || []);
  for (const folder of state.folders) {
    const has = folder.artistIds.includes(artistId);
    if (selected.has(folder.id) && !has) folder.artistIds.push(artistId);
    if (!selected.has(folder.id) && has) folder.artistIds = folder.artistIds.filter(id => id !== artistId);
    if (has !== selected.has(folder.id)) folder.updatedAt = Date.now();
  }
}
function filteredArtists() {
  const query = ui.search.trim().toLowerCase();
  const folderId = ui.folderId || 'all';
  const folder = state.folders.find(item => item.id === folderId);
  const list = state.artists.filter(a => {
    if (folderId === 'uncategorized') {
      if (foldersForArtist(a.id).length) return false;
    } else if (folder) {
      if (!folder.artistIds.includes(a.id)) return false;
    }
    if (!query) return true;
    return `${a.name} ${a.tag} ${artistFolderNames(a.id)}`.toLowerCase().includes(query);
  });
  const sort = state.settings.sortArtists || 'recent';
  if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  else if (sort === 'works') list.sort((a, b) => b.works.length - a.works.length);
  else list.sort((a, b) => b.createdAt - a.createdAt);
  return list;
}
function filteredStrings() {
  const query = ui.search.trim().toLowerCase();
  const list = state.strings.filter(s => {
    if (!query) return true;
    return `${s.name} ${s.content} ${stringItems(s).map(item => item.tag).join(' ')}`.toLowerCase().includes(query);
  });
  const sort = state.settings.sortStrings || 'recent';
  if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  else list.sort((a, b) => b.createdAt - a.createdAt);
  return list;
}

/* -------------------------
   Prompt parsing
   ------------------------- */
function splitPrompt(content) {
  const text = String(content || '');
  const parts = [];
  let buffer = '';
  let depth = 0;
  for (const ch of text) {
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) { parts.push(buffer); buffer = ''; }
    else buffer += ch;
  }
  parts.push(buffer);
  return parts.map(p => p.trim()).filter(Boolean);
}
function parsePromptItems(content) {
  return splitPrompt(content).map(raw => {
    let match = raw.match(/^([\d.]+)\s*::\s*([\s\S]+?)\s*::$/);
    if (match) return { base: match[2].trim(), weight: clamp(parseFloat(match[1]) || 1, 0.1, 10) };
    match = raw.match(/^\(([\s\S]+?):([\d.]+)\)$/);
    if (match) return { base: match[1].trim(), weight: clamp(parseFloat(match[2]) || 1, 0.1, 10) };
    return { base: raw, weight: 1 };
  }).filter(item => item.base);
}
function formatPromptItem(item) {
  const base = String(item.base || '').trim();
  if (!base) return '';
  const weight = Number(item.weight) || 1;
  if (Math.abs(weight - 1) < 0.001) return base;
  return `${Number(weight.toFixed(2))}::${base}::`;
}
function formatPrompt(items) {
  return items.map(formatPromptItem).filter(Boolean).join(', ');
}

/* -------------------------
   String formats, items & weights
   ------------------------- */
function getFormatById(id) {
  const formats = Array.isArray(state.formats) && state.formats.length ? state.formats : defaultFormats();
  return formats.find(format => format.id === id) || formats[0];
}
function currentFormat() {
  return getFormatById(state.currentFormatId);
}
function currentFormatName() {
  return currentFormat()?.name || '格式';
}
function formatSupportsWeight(format = currentFormat()) {
  return /\{weight\}/.test(String(format?.item || ''));
}
function formatWeightValue(weight, precision = 2) {
  const raw = weight === null || weight === undefined || weight === '' ? 1 : Number(weight);
  const value = Number.isFinite(raw) ? raw : 1;
  let text = value.toFixed(precision === 1 ? 1 : 2);
  text = text.replace(/(\.\d*?)0+$/, '$1');
  return text.endsWith('.') ? `${text}0` : text;
}
function decodeFormatSeparator(separator) {
  return String(separator ?? ', ').replace(/\\n/g, '\n').replace(/\\t/g, '\t');
}
function formatItemsForFormat(items, format = currentFormat()) {
  if (!format) return '';
  const precision = Number(format.precision) === 1 ? 1 : 2;
  const separator = decodeFormatSeparator(format.separator);
  return (items || []).map((item, index) => {
    const tag = normalizeTag(item.tag || item.base || '');
    if (!tag) return '';
    if (item.plain) return tag;
    return String(format.item || '{tag}')
      .replace(/\{tag\}/g, tag)
      .replace(/\{tag_underscore\}/g, tag.replace(/\s+/g, '_'))
      .replace(/\{base\}/g, tag)
      .replace(/\{artist_prefix\}/g, item.artistPrefix ? 'artist:' : '')
      .replace(/\{weight\}/g, formatWeightValue(item.weight, precision))
      .replace(/\{index\}/g, String(index + 1));
  }).filter(Boolean).join(separator);
}
function parseStringWeight(raw) {
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? clamp(value, 0.1, 10) : null;
}
function parseStringItemsText(text) {
  const normalized = String(text || '').replace(/\r/g, '\n').replace(/\n+/g, ',');
  let seenWeighted = false;
  return splitPrompt(normalized).map(raw => {
    let value = String(raw || '').trim();
    let weight = null;
    let match = value.match(/^([\d.]+)\s*::\s*([\s\S]+?)\s*::$/);
    if (match) {
      weight = parseStringWeight(match[1]);
      value = match[2];
    } else if ((match = value.match(/^\(([\s\S]+?):([\d.]+)\)$/))) {
      weight = parseStringWeight(match[2]);
      value = match[1];
    } else if ((match = value.match(/^([\s\S]+?):([\d.]+)$/))) {
      weight = parseStringWeight(match[2]);
      value = match[1];
    }
    const artistPrefix = /^artist\s*[:：]/i.test(value.trim());
    const tag = normalizeTag(value);
    if (!tag) return null;
    const explicit = weight !== null || artistPrefix;
    const plain = !explicit && seenWeighted;
    if (explicit) seenWeighted = true;
    return { tag, weight, artistPrefix, plain, weightLocked: false };
  }).filter(Boolean);
}
function normalizeStringItem(item) {
  if (typeof item === 'string') {
    const tag = normalizeTag(item);
    return tag ? { tag, weight: null, artistPrefix: /^artist\s*[:：]/i.test(item.trim()), weightLocked: false } : null;
  }
  if (!item || typeof item !== 'object') return null;
  const rawTag = item.tag || item.base || item.name || '';
  const tag = normalizeTag(rawTag);
  if (!tag) return null;
  return {
    tag,
    weight: parseStringWeight(item.weight),
    artistPrefix: item.artistPrefix === true || /^artist\s*[:：]/i.test(String(rawTag).trim()),
    plain: item.plain === true,
    weightLocked: !!item.weightLocked || !!item.lockedWeight
  };
}
function normalizeStringItems(rawItems, content = '') {
  let items = [];
  if (Array.isArray(rawItems) && rawItems.length) {
    items = rawItems.map(normalizeStringItem).filter(Boolean);
  }
  if (!items.length) items = parseStringItemsText(content);
  if (items.length && content) {
    const plainKeys = new Set(parseStringItemsText(content).filter(item => item.plain).map(item => tagKey(item.tag)));
    if (plainKeys.size) items.forEach(item => { if (plainKeys.has(tagKey(item.tag))) item.plain = true; });
  }
  return uniqueBy(items, item => tagKey(item.tag));
}
function stringItems(str) {
  if (!str) return [];
  return normalizeStringItems(str.items, str.content);
}
function stringOutput(str, formatId = state.currentFormatId) {
  return formatItemsForFormat(stringItems(str), getFormatById(formatId));
}
function syncStringItems(str) {
  str.items = stringItems(str);
  str.content = stringOutput(str);
  return str.items;
}
function setCurrentFormat(formatId) {
  if (!state.formats.some(format => format.id === formatId)) return;
  state.currentFormatId = formatId;
  state.strings.forEach(str => { str.content = stringOutput(str, formatId); });
  if (state.promptDraft && state.promptDraft.string) {
    const draftItems = parseStringItemsText(state.promptDraft.string);
    state.promptDraft.string = formatItemsForFormat(draftItems, getFormatById(formatId));
    state.promptDraft.updatedAt = Date.now();
  }
  persist();
  renderAll();
}
function parseWeightInput(raw) {
  const value = Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(value) || value < 0.1 || value > 10) return null;
  return value;
}
function randomWeightValue(min, max, precision, used = null) {
  const low = clamp(Number(min) || 0.8, 0.1, 10);
  const high = clamp(Number(max) || 1.2, 0.1, 10);
  const lo = Math.min(low, high);
  const hi = Math.max(low, high);
  const digits = precision === 1 ? 1 : 2;
  for (let attempt = 0; attempt < 30; attempt++) {
    const value = Number((lo + Math.random() * (hi - lo)).toFixed(digits));
    if (!used || !used.has(value)) return value;
  }
  return Number((lo + Math.random() * (hi - lo)).toFixed(digits));
}
function parseUrlList(text) {
  const value = String(text || '');
  if (!value.trim()) return [];
  if (/^\s*\[\s*{/.test(value) || /^\s*{/.test(value)) {
    try {
      const parsed = JSON.parse(value);
      const posts = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.posts) ? parsed.posts : []);
      return posts.map(p => (p && (p.sample_url || p.file_url || p.url || p.full)) || '').filter(Boolean);
    } catch (err) { /* fall through */ }
  }
  return value.split(/[\s,，\n\r]+/).map(s => s.trim()).filter(Boolean);
}

/* -------------------------
   Folder picker markup
   ------------------------- */
function folderPickerHTML(artistId = '') {
  const selected = new Set(foldersForArtist(artistId).map(folder => folder.id));
  const options = state.folders.length
    ? state.folders.map(folder => `<label class="cat-choice">
        <input type="checkbox" value="${esc(folder.id)}" ${selected.has(folder.id) ? 'checked' : ''}>
        <span>${esc(folder.name)}</span>
      </label>`).join('')
    : '<span class="hint">暂无画师文件夹，可在左侧新建。</span>';
  return `<div class="cat-picker folder-picker">
    <div class="cat-options">${options}</div>
    <div class="hint">同一个画师可以同时加入多个文件夹。</div>
  </div>`;
}
function readFolderPicker(root = document) {
  return $$('.folder-picker input[type="checkbox"]:checked', root).map(input => input.value);
}

/* -------------------------
   Mutations shared by main & modals
   ------------------------- */
function toggleFavorite(kind, id) {
  const item = kind === 'artist' ? state.artists.find(a => a.id === id) : state.strings.find(s => s.id === id);
  if (!item) return;
  item.favorite = !item.favorite;
  if (kind === 'artist') {
    let folder = state.folders.find(f => f.name === '收藏');
    if (item.favorite) {
      if (!folder) {
        folder = { id: uid('folder'), name: '收藏', note: '默认收藏文件夹', artistIds: [], createdAt: Date.now(), updatedAt: Date.now() };
        state.folders.unshift(folder);
      }
      if (!folder.artistIds.includes(item.id)) folder.artistIds.push(item.id);
      folder.updatedAt = Date.now();
    } else if (folder) {
      folder.artistIds = folder.artistIds.filter(artistId => artistId !== item.id);
      folder.updatedAt = Date.now();
    }
  }
  persist();
  renderSidebar();
  renderContent();
  updateTopChrome();
  toast(item.favorite ? (kind === 'artist' ? '已加入「收藏」文件夹' : '已收藏画师串') : '已取消收藏', 'success', 1800);
}
function setCover(kind, id, index) {
  const item = kind === 'artist' ? state.artists.find(a => a.id === id) : state.strings.find(s => s.id === id);
  if (!item || !item.covers?.length) return;
  item.coverIndex = clamp(Number(index) || 0, 0, item.covers.length - 1);
  persist();
  renderContent();
}
function stepCover(kind, id, direction) {
  const item = kind === 'artist' ? state.artists.find(a => a.id === id) : state.strings.find(s => s.id === id);
  if (!item || !item.covers?.length) return;
  const length = item.covers.length;
  item.coverIndex = (clamp(item.coverIndex, 0, length - 1) + Number(direction) + length) % length;
  persist();
  renderContent();
}
function toggleStringLock(id) {
  const str = state.strings.find(s => s.id === id);
  if (!str) return;
  str.locked = !str.locked;
  if (str.locked) {
    state.keptStringId = str.id;
    toast('已锁定并保持，随机时会固定拼入结果', 'success', 3000);
  } else {
    if (state.keptStringId === str.id) {
      state.keptStringId = (state.strings.find(s => s.locked && s.id !== str.id) || {}).id || null;
    }
    toast('已解除锁定', 'info', 1800);
  }
  persist();
  renderAll();
}
async function clearAllLocalData() {
  showConfirm({
    title: '清空本地数据？',
    text: '第一步确认：这会删除画师库、画师串、提示词库、保存模块、图片与配置，且不可恢复。',
    confirmText: '继续',
    onConfirm: () => {
      showConfirm({
        title: '再次确认清空',
        text: '最后确认：清空后无法恢复，建议先导出完整备份。',
        confirmText: '确认清空',
        onConfirm: async () => {
          try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* ignore */ }
          try {
            const db = await storageDb();
            db.close();
            storageDbPromise = null;
            indexedDB.deleteDatabase(IDB_NAME);
          } catch (err) { /* ignore */ }
          setTimeout(() => location.reload(), 360);
        }
      });
    }
  });
}

function openStorageSettings() {
  const status = storageReady ? 'IndexedDB 已连接' : '正在初始化本地存储';
  const body = `
    <div class="notice">${icon('info')}<span>小配置（AI 地址、模型、格式、三个板块草稿、开关）保存在 localStorage；画师库、图片、提示词库、保存模块与分析记录保存在 IndexedDB。</span></div>
    <div class="save-toolbar" style="margin-top:12px">
      <button class="btn btn-primary btn-sm" type="button" data-storage-action="open-data-space">${icon('layers')} 数据空间</button>
      <button class="btn btn-ghost btn-sm" type="button" data-storage-action="export-data">${icon('download')} 导出完整备份</button>
      <button class="btn btn-danger btn-sm" type="button" data-storage-action="clear-all">${icon('trash')} 清空本地数据</button>
    </div>
    <div class="hint">完整备份的导入请在「数据空间」里用「导入」并选择覆盖模式完成。</div>
    <div class="hint" id="storageSettingsStatus">${status} · 画师 ${state.artists.length} · 画师串 ${state.strings.length} · 提示词 ${state.promptSnippets.length} · 保存 ${state.saveModules.length}</div>
  `;
  const modal = openModal({
    title: '本地数据与保存',
    subtitle: '自动保存已开启；细粒度清理与导入导出都在数据空间',
    titleIcon: 'layers',
    size: 'modal-md',
    body,
    footer: `<button class="btn btn-ghost" type="button" data-modal-close="1">关闭</button>`
  });
  if (!modal) return;
  modal.querySelector('[data-storage-action="open-data-space"]')?.addEventListener('click', () => {
    closeModal();
    openDataSpaceModal();
  });
  modal.querySelector('[data-storage-action="export-data"]')?.addEventListener('click', exportData);
  modal.querySelector('[data-storage-action="clear-all"]')?.addEventListener('click', () => {
    closeModal();
    clearAllLocalData();
  });
}

function exportData() {
  const payload = {
    app: EXPORT_APP,
    version: 2,
    exportedAt: new Date().toISOString(),
    artists: state.artists,
    strings: state.strings,
    folders: state.folders,
    keptStringId: state.keptStringId,
    formats: state.formats,
    currentFormatId: state.currentFormatId,
    settings: { ...state.settings, danbooruProxy: state.settings.danbooruProxy },
    promptDraft: state.promptDraft,
    promptTemplates: state.promptTemplates,
    promptSnippets: state.promptSnippets,
    saveModules: state.saveModules,
    saveCategories: state.saveCategories,
    attachments: state.attachments,
    analysisRecords: state.analysisRecords,
    aiConfig: { ...state.aiConfig, apiKey: '' }
  };
  downloadFile(JSON.stringify(payload, null, 2), `nai-artist-studio-${formatDate(Date.now())}.json`);
  toast('备份已导出，可导入到其他设备', 'success', 3200);
}

/* -------------------------
   数据空间：占用查看 / 勾选清理 / 勾选导出导入
   ------------------------- */
const LOCAL_STORAGE_QUOTA = 5 * 1024 * 1024;
const DATA_SPACE_ITEMS = [
  { key: 'artists', label: '画师库（含作品图与封面）', store: 'idb' },
  { key: 'strings', label: '画师串', store: 'idb' },
  { key: 'folders', label: '画师文件夹', store: 'idb' },
  { key: 'promptSnippets', label: '提示词库', store: 'idb' },
  { key: 'saveModules', label: '保存模块', store: 'idb' },
  { key: 'saveCategories', label: '存档分类', store: 'idb' },
  { key: 'attachments', label: '附件图片', store: 'idb' },
  { key: 'analysisRecords', label: 'AI 分析记录', store: 'idb' },
  { key: 'formats', label: '画师串格式', store: 'local' },
  { key: 'promptTemplates', label: '提示词模板', store: 'local' },
  { key: 'promptDraft', label: '任务提示词草稿', store: 'local' },
  { key: 'settings', label: '网络与随机设置', store: 'local' },
  { key: 'aiConfig', label: 'AI 配置（不含 Key）', store: 'local' },
  { key: 'ui', label: '界面状态', store: 'local' }
];

function dataSpaceBytes(value) {
  if (value === undefined || value === null) return 0;
  try {
    return new Blob([JSON.stringify(value)]).size;
  } catch (err) {
    return 0;
  }
}
function dataSpaceCount(value) {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === 'object') return Object.keys(value).length;
  return value ? 1 : 0;
}
function dataSpaceUsage() {
  const rows = DATA_SPACE_ITEMS.map(item => ({
    ...item,
    bytes: dataSpaceBytes(state[item.key]),
    count: dataSpaceCount(state[item.key])
  }));
  const localBytes = dataSpaceBytes(storageSmallSnapshot());
  const idbBytes = rows.filter(row => row.store === 'idb').reduce((sum, row) => sum + row.bytes, 0);
  return { rows, localBytes, idbBytes };
}
function dataSpaceApplyDependencies(clearedKeys) {
  if (clearedKeys.includes('artists')) {
    const alive = new Set(state.artists.map(artist => artist.id));
    state.folders = (state.folders || []).map(folder => ({
      ...folder,
      artistIds: (folder.artistIds || []).filter(id => alive.has(id))
    }));
  }
  if (clearedKeys.includes('strings') && state.keptStringId && !state.strings.some(str => str.id === state.keptStringId)) {
    state.keptStringId = null;
  }
  if (clearedKeys.includes('folders') && !['all', 'uncategorized'].includes(ui.folderId) && !state.folders.some(folder => folder.id === ui.folderId)) {
    ui.folderId = 'all';
  }
  if (clearedKeys.includes('formats')) state.currentFormatId = defaultState().currentFormatId;
  if (clearedKeys.includes('ui')) {
    ui.tab = 'artists';
    ui.folderId = 'all';
  }
}
function clearDataSpace(keys) {
  const defaults = defaultState();
  const cleared = keys.filter(key => DATA_SPACE_ITEMS.some(item => item.key === key));
  if (!cleared.length) return [];
  cleared.forEach(key => { state[key] = defaults[key]; });
  dataSpaceApplyDependencies(cleared);
  state = normalizeState({ ...state });
  persist();
  renderAll();
  return cleared;
}
function exportDataSpace(keys) {
  const selected = keys.filter(key => DATA_SPACE_ITEMS.some(item => item.key === key));
  if (!selected.length) return false;
  const payload = {
    app: EXPORT_APP,
    kind: 'partial',
    version: 2,
    exportedAt: new Date().toISOString(),
    keys: selected
  };
  selected.forEach(key => {
    payload[key] = key === 'aiConfig' ? { ...state.aiConfig, apiKey: '' } : state[key];
  });
  downloadFile(JSON.stringify(payload, null, 2), `nai-data-${formatDate(Date.now())}.json`);
  return true;
}
function mergeDataSpaceValue(current, incoming) {
  if (Array.isArray(current) && Array.isArray(incoming)) {
    const tokenOf = item => (item && typeof item === 'object' && item.id) ? `id:${item.id}` : JSON.stringify(item);
    const seen = new Set(current.map(tokenOf));
    const merged = [...current];
    incoming.forEach(item => {
      const token = tokenOf(item);
      if (seen.has(token)) return;
      seen.add(token);
      merged.push(item);
    });
    return merged;
  }
  if (current && incoming && typeof current === 'object' && typeof incoming === 'object' &&
    !Array.isArray(current) && !Array.isArray(incoming)) {
    return { ...current, ...incoming };
  }
  return incoming;
}
function importDataSpace(data, keys, mode = 'replace') {
  const source = data && typeof data === 'object' ? data : null;
  if (!source) throw new Error('文件内容不是有效的 JSON 对象');
  const selected = keys.filter(key => DATA_SPACE_ITEMS.some(item => item.key === key) && source[key] !== undefined);
  if (!selected.length) throw new Error('所选项目在文件里不存在');
  selected.forEach(key => {
    state[key] = mode === 'merge' ? mergeDataSpaceValue(state[key], source[key]) : source[key];
  });
  if (selected.includes('aiConfig')) state.aiConfig = { ...state.aiConfig, apiKey: state.aiConfig.apiKey };
  state = normalizeState({ ...state });
  dataSpaceApplyDependencies([]);
  persist();
  renderAll();
  return selected;
}
function openDataSpaceModal() {
  const usage = dataSpaceUsage();
  const rowsHtml = usage.rows.map((row, index) => `
    <label class="dataspace-row" style="--i:${Math.min(index, 14)}">
      <input type="checkbox" data-ds-key="${esc(row.key)}">
      <span class="dataspace-name">${esc(row.label)}</span>
      <span class="dataspace-store">${row.store === 'idb' ? 'IndexedDB' : 'localStorage'}</span>
      <span class="dataspace-count">${formatNumber(row.count)} 项</span>
      <span class="dataspace-size">${formatBytes(row.bytes)}</span>
    </label>`).join('');
  const body = `
    <div class="notice">${icon('info')}<span>勾选后可以只清理、只导出或只导入这些数据，未勾选的内容不会被动。导入时只会写入勾选的项目。</span></div>
    <div class="dataspace-summary">
      <div class="dataspace-bar">
        <div class="dataspace-bar-head"><span>localStorage 小配置</span><span id="dsLocalText"></span></div>
        <div class="storage-meter"><span id="dsLocalFill"></span></div>
      </div>
      <div class="dataspace-bar">
        <div class="dataspace-bar-head"><span>IndexedDB 大数据</span><span id="dsIdbText"></span></div>
        <div class="hint" id="dsEstimate">浏览器实际占用计算中…</div>
      </div>
    </div>
    <div class="dataspace-toolbar">
      <button class="btn btn-ghost btn-sm" type="button" data-ds-action="select-all">全选</button>
      <button class="btn btn-ghost btn-sm" type="button" data-ds-action="invert">反选</button>
      <button class="btn btn-ghost btn-sm" type="button" data-ds-action="select-idb">只选大数据</button>
      <span class="hint" id="dsSelected" style="margin-left:auto">未选择任何项目</span>
    </div>
    <div class="dataspace-list" id="dsList">${rowsHtml}</div>
    <input id="dsImportFile" type="file" accept=".json,application/json" hidden>
  `;
  const footer = `
    <button class="btn btn-danger btn-sm" type="button" data-ds-action="clear">${icon('trash')} 清理所选</button>
    <button class="btn btn-ghost btn-sm" type="button" data-ds-action="export">${icon('download')} 导出所选</button>
    <button class="btn btn-ghost btn-sm" type="button" data-ds-action="import-replace">${icon('upload')} 导入覆盖</button>
    <button class="btn btn-ghost btn-sm" type="button" data-ds-action="import-merge">${icon('upload')} 导入合并</button>
    <button class="btn btn-ghost" type="button" data-modal-close="1">关闭</button>`;
  const modal = openModal({
    title: '数据空间',
    subtitle: '查看各类数据占用，按需清理、导出或导入',
    titleIcon: 'layers',
    size: 'modal-md',
    body,
    footer
  });
  if (!modal) return;

  const localText = modal.querySelector('#dsLocalText');
  const localFill = modal.querySelector('#dsLocalFill');
  const idbText = modal.querySelector('#dsIdbText');
  const selectedEl = modal.querySelector('#dsSelected');
  const fileInput = modal.querySelector('#dsImportFile');
  if (localText) localText.textContent = `${formatBytes(usage.localBytes)} / ${formatBytes(LOCAL_STORAGE_QUOTA)}`;
  if (localFill) localFill.style.width = `${Math.min(100, (usage.localBytes / LOCAL_STORAGE_QUOTA) * 100)}%`;
  if (idbText) idbText.textContent = formatBytes(usage.idbBytes);
  if (navigator.storage?.estimate) {
    navigator.storage.estimate().then(estimate => {
      const el = modal.querySelector('#dsEstimate');
      if (el) el.textContent = `浏览器实际占用 ${formatBytes(estimate.usage || 0)} / 可用配额 ${formatBytes(estimate.quota || 0)}`;
    }).catch(() => {
      const el = modal.querySelector('#dsEstimate');
      if (el) el.textContent = '浏览器未提供配额信息';
    });
  } else {
    const el = modal.querySelector('#dsEstimate');
    if (el) el.textContent = '当前浏览器不支持配额查询';
  }

  const boxes = () => Array.from(modal.querySelectorAll('[data-ds-key]'));
  const selectedKeys = () => boxes().filter(box => box.checked).map(box => box.dataset.dsKey);
  const refreshSelected = () => {
    const keys = selectedKeys();
    if (!selectedEl) return;
    if (!keys.length) {
      selectedEl.textContent = '未选择任何项目';
      return;
    }
    const bytes = usage.rows.filter(row => keys.includes(row.key)).reduce((sum, row) => sum + row.bytes, 0);
    selectedEl.textContent = `已选 ${keys.length} 项 · ${formatBytes(bytes)}`;
  };
  const labelsOf = keys => usage.rows.filter(row => keys.includes(row.key)).map(row => row.label).join('、');
  let importMode = 'replace';

  modal.querySelector('#dsList')?.addEventListener('change', refreshSelected);
  modal.querySelector('[data-ds-action="select-all"]')?.addEventListener('click', () => {
    boxes().forEach(box => { box.checked = true; });
    refreshSelected();
  });
  modal.querySelector('[data-ds-action="invert"]')?.addEventListener('click', () => {
    boxes().forEach(box => { box.checked = !box.checked; });
    refreshSelected();
  });
  modal.querySelector('[data-ds-action="select-idb"]')?.addEventListener('click', () => {
    boxes().forEach(box => {
      const row = usage.rows.find(item => item.key === box.dataset.dsKey);
      box.checked = !!row && row.store === 'idb';
    });
    refreshSelected();
  });
  modal.querySelector('[data-ds-action="clear"]')?.addEventListener('click', () => {
    const keys = selectedKeys();
    if (!keys.length) {
      toast('请先勾选要清理的数据', 'info');
      return;
    }
    showConfirm({
      title: '清理所选数据？',
      text: `将清空：${labelsOf(keys)}。清理后无法恢复，建议先导出备份。`,
      confirmText: '确认清理',
      onConfirm: () => {
        const cleared = clearDataSpace(keys);
        toast(`已清理 ${cleared.length} 项数据`, 'success', 3200);
        closeModal();
        openDataSpaceModal();
      }
    });
  });
  modal.querySelector('[data-ds-action="export"]')?.addEventListener('click', () => {
    const keys = selectedKeys();
    if (!keys.length) {
      toast('请先勾选要导出的数据', 'info');
      return;
    }
    if (exportDataSpace(keys)) toast(`已导出 ${keys.length} 项数据`, 'success', 3200);
  });
  const startImport = mode => {
    if (!selectedKeys().length) {
      toast('请先勾选要导入的数据', 'info');
      return;
    }
    importMode = mode;
    fileInput?.click();
  };
  modal.querySelector('[data-ds-action="import-replace"]')?.addEventListener('click', () => startImport('replace'));
  modal.querySelector('[data-ds-action="import-merge"]')?.addEventListener('click', () => startImport('merge'));
  fileInput?.addEventListener('change', event => {
    const file = event.target.files?.[0];
    if (!file) return;
    const keys = selectedKeys();
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = importDataSpace(JSON.parse(String(reader.result || '{}')), keys, importMode);
        toast(`已${importMode === 'merge' ? '合并' : '覆盖'}导入 ${imported.length} 项数据`, 'success', 3400);
        closeModal();
        openDataSpaceModal();
      } catch (err) {
        toast(`导入失败：${err.message}`, 'error', 4200);
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  });
  refreshSelected();
}

/* -------------------------
   Image upload
   ------------------------- */
function pickImage(callback) {
  const input = document.querySelector('#hiddenFileInput');
  if (!input) return;
  input.value = '';
  const onChange = async () => {
    input.removeEventListener('change', onChange);
    const file = input.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      callback(dataUrl);
    } catch (err) {
      toast(err?.message || '图片处理失败，请换一张试试', 'error');
    }
  };
  input.addEventListener('change', onChange);
  input.click();
}

async function compressImageFile(file, maxDim = 1000, quality = 0.82) {
  if (!file || !String(file.type).startsWith('image/')) throw new Error('请选择图片文件');
  if (file.size > 20 * 1024 * 1024) throw new Error('图片超过 20MB，请先压缩后再上传');

  let source = null;
  let objectUrl = '';
  try {
    if ('createImageBitmap' in window) source = await createImageBitmap(file);
  } catch (err) { source = null; }

  if (!source) {
    objectUrl = URL.createObjectURL(file);
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('图片读取失败'));
      img.src = objectUrl;
    });
  }

  try {
    const width = source.width || source.naturalWidth || 1;
    const height = source.height || source.naturalHeight || 1;
    const ratio = Math.min(1, maxDim / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) dataUrl = canvas.toDataURL('image/jpeg', quality);
    return dataUrl;
  } finally {
    source?.close?.();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}


