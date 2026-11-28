/* =========================================================
   Modal / confirm / lightbox primitives
   ========================================================= */

let activeModalEl = null;
let activeLightboxEl = null;
let confirmEl = null;
let lightboxKeydown = null;

function syncScrollLock() {
  const hasOverlay = !!document.querySelector('#modalRoot')?.children.length ||
    !!document.querySelector('#lightboxRoot')?.children.length ||
    !!document.body.querySelector('.confirm-layer');
  document.documentElement.classList.toggle('modal-open', hasOverlay);
  document.body.classList.toggle('modal-open', hasOverlay);
}

function openModal({ title, subtitle = '', body = '', footer = '', size = '', titleIcon = '', onMount = null, bodyClass = '' }) {
  const root = document.querySelector('#modalRoot');
  if (!root) return null;
  document.body.querySelector('.confirm-layer')?.remove();
  confirmEl = null;
  root.innerHTML = `
    <div class="modal-layer">
      <div class="modal-backdrop" data-modal-close="1"></div>
      <section class="modal ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1">
        <header class="modal-head">
          <div class="modal-head-copy">
            <div class="modal-title">${titleIcon ? icon(titleIcon) : ''}<span>${esc(title)}</span></div>
            ${subtitle ? `<div class="modal-subtitle">${esc(subtitle)}</div>` : ''}
          </div>
          <button class="modal-close" type="button" aria-label="关闭弹窗">${icon('close')}</button>
        </header>
        <div class="modal-body ${bodyClass}">${body}</div>
        ${footer ? `<footer class="modal-footer">${footer}</footer>` : ''}
      </section>
    </div>
  `;
  const modal = root.querySelector('.modal');
  activeModalEl = modal;
  root.querySelectorAll('[data-modal-close]').forEach(el => el.addEventListener('click', closeModal));
  root.querySelector('.modal-close')?.addEventListener('click', closeModal);
  syncScrollLock();
  if (typeof onMount === 'function') onMount(modal);
  requestAnimationFrame(() => {
    const focusable = modal.querySelector('[autofocus], input, textarea, select, button:not(.modal-close)');
    (focusable || modal).focus?.({ preventScroll: true });
  });
  return modal;
}

function closeModal() {
  const root = document.querySelector('#modalRoot');
  if (!root || !root.children.length) return;
  root.innerHTML = '';
  activeModalEl = null;
  syncScrollLock();
}

function showConfirm({ title = '确认操作', text = '', confirmText = '确认', cancelText = '取消', danger = true, onConfirm = null }) {
  document.body.querySelector('.confirm-layer')?.remove();
  const layer = document.createElement('div');
  layer.className = 'confirm-layer';
  layer.innerHTML = `
    <div class="confirm-card" role="alertdialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="confirm-icon">${icon(danger ? 'trash' : 'info')}</div>
      <div class="confirm-title">${esc(title)}</div>
      <div class="confirm-text">${esc(text)}</div>
      <div class="confirm-actions">
        <button class="btn btn-ghost" type="button" data-confirm-cancel>${esc(cancelText)}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-confirm-ok>${esc(confirmText)}</button>
      </div>
    </div>
  `;
  document.body.appendChild(layer);
  confirmEl = layer;
  syncScrollLock();
  const close = () => {
    layer.remove();
    if (confirmEl === layer) confirmEl = null;
    syncScrollLock();
  };
  const ok = () => {
    close();
    if (typeof onConfirm === 'function') onConfirm();
  };
  layer.querySelector('[data-confirm-cancel]')?.addEventListener('click', close);
  layer.querySelector('[data-confirm-ok]')?.addEventListener('click', ok);
  layer.addEventListener('click', e => { if (e.target === layer) close(); });
  requestAnimationFrame(() => layer.querySelector('[data-confirm-ok]')?.focus());
}

function showLightbox(items, startIndex = 0, options = {}) {
  const list = (Array.isArray(items) ? items : []).filter(item => item && safeImageUrl(item.full || item.thumb));
  if (!list.length) return;
  const root = document.querySelector('#lightboxRoot');
  if (!root) return;
  let index = clamp(Number(startIndex) || 0, 0, list.length - 1);
  const onSetCover = typeof options.onSetCover === 'function' ? options.onSetCover : null;
  const title = options.title || '作品预览';

  root.innerHTML = `
    <div class="lightbox-layer">
      <div class="lightbox-top">
        <span class="lightbox-title">${esc(title)}</span>
        <span class="lightbox-counter"></span>
        <div class="lightbox-actions">
          ${onSetCover ? `<button class="btn" type="button" data-lightbox-cover>${icon('image')}<span>设为封面</span></button>` : ''}
          <button class="icon-btn" type="button" data-lightbox-close aria-label="关闭预览">${icon('close')}</button>
        </div>
      </div>
      <div class="lightbox-stage">
        ${list.length > 1 ? `<button class="lightbox-nav prev" type="button" data-lightbox-prev aria-label="上一张">${icon('chevron-left')}</button>` : ''}
        <img class="lightbox-img" alt="${esc(title)}" referrerpolicy="no-referrer">
        ${list.length > 1 ? `<button class="lightbox-nav next" type="button" data-lightbox-next aria-label="下一张">${icon('chevron-right')}</button>` : ''}
      </div>
      <div class="lightbox-caption"></div>
    </div>
  `;
  activeLightboxEl = root.firstElementChild;

  const img = root.querySelector('.lightbox-img');
  const counter = root.querySelector('.lightbox-counter');
  const caption = root.querySelector('.lightbox-caption');
  const coverButton = root.querySelector('[data-lightbox-cover]');

  const render = () => {
    const item = list[index];
    img.style.opacity = '1';
    img.src = safeImageUrl(item.full || item.thumb);
    counter.textContent = `${index + 1} / ${list.length}`;
    caption.textContent = item.label || (item.kind === 'danbooru' ? 'Danbooru 作品' : '作品图片');
  };
  const close = () => {
    root.innerHTML = '';
    activeLightboxEl = null;
    if (lightboxKeydown) {
      document.removeEventListener('keydown', lightboxKeydown);
      lightboxKeydown = null;
    }
    syncScrollLock();
  };
  const go = delta => {
    if (list.length < 2) return;
    index = (index + delta + list.length) % list.length;
    render();
  };
  const setCover = () => {
    if (onSetCover) onSetCover(list[index]);
  };

  img.addEventListener('error', () => {
    img.style.opacity = '.18';
    caption.textContent = '图片加载失败，可能原图已失效';
  });
  root.querySelector('[data-lightbox-close]')?.addEventListener('click', close);
  root.querySelector('[data-lightbox-prev]')?.addEventListener('click', () => go(-1));
  root.querySelector('[data-lightbox-next]')?.addEventListener('click', () => go(1));
  coverButton?.addEventListener('click', setCover);
  root.querySelector('.lightbox-layer')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) close();
  });
  root.querySelector('.lightbox-stage')?.addEventListener('click', e => {
    if (e.target.classList.contains('lightbox-stage')) close();
  });
  lightboxKeydown = e => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
  };
  document.addEventListener('keydown', lightboxKeydown);
  render();
  syncScrollLock();
}

function closeLightbox() {
  const root = document.querySelector('#lightboxRoot');
  if (!root) return;
  root.innerHTML = '';
  activeLightboxEl = null;
  if (lightboxKeydown) {
    document.removeEventListener('keydown', lightboxKeydown);
    lightboxKeydown = null;
  }
  syncScrollLock();
}

function handleEscapeLayers() {
  if (activeLightboxEl) { closeLightbox(); return true; }
  if (confirmEl) { confirmEl.remove(); confirmEl = null; syncScrollLock(); return true; }
  if (activeModalEl) { closeModal(); return true; }
  return false;
}
