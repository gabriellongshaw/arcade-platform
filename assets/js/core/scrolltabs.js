const done = new WeakSet();
const HIDDEN = 6;
const EDGE = 40;

export function scrollTabs(tabs) {
  if (!tabs || done.has(tabs)) return;
  done.add(tabs);
  tabs.classList.add('tabs-scroll');
  let first = true;
  let shown = null;
  let wrap = null;

  const wrapUp = () => {
    const parent = tabs.parentNode;
    if (wrap || !parent || parent.classList?.contains('tabs-wrap')) return;
    wrap = document.createElement('div');
    wrap.className = 'tabs-wrap';
    const max = getComputedStyle(tabs).maxWidth;
    if (max && max !== 'none') wrap.style.maxWidth = max;
    parent.insertBefore(wrap, tabs);
    wrap.appendChild(tabs);
    fade();
  };

  const fade = () => {
    if (!wrap) return;
    const max = tabs.scrollWidth - tabs.clientWidth;
    const far = max > HIDDEN;
    wrap.classList.toggle('fade-l', far && tabs.scrollLeft > HIDDEN / 2);
    wrap.classList.toggle('fade-r', far && max - tabs.scrollLeft > HIDDEN / 2);
  };

  const place = () => {
    const pill = tabs.querySelector('.tab-pill');
    const active = tabs.querySelector('.tab.active') || tabs.querySelector('.tab');
    if (!pill || !active) return;
    tabs.style.setProperty('--pill-x', `${active.offsetLeft}px`);
    tabs.style.setProperty('--pill-w', `${active.offsetWidth}px`);
    if (active !== shown) {
      shown = active;
      const left = tabs.scrollLeft;
      const view = tabs.clientWidth;
      const start = active.offsetLeft - EDGE;
      const end = active.offsetLeft + active.offsetWidth + EDGE;
      if (start < left || end > left + view) {
        const to = Math.max(0, active.offsetLeft - (view - active.offsetWidth) / 2);
        tabs.scrollTo({ left: to, behavior: first ? 'auto' : 'smooth' });
      }
    }
    if (first) requestAnimationFrame(() => tabs.classList.add('tabs-ready'));
    first = false;
  };

  const update = () => {
    place();
    fade();
  };

  tabs.addEventListener('scroll', fade, { passive: true });
  new MutationObserver(records => {
    if (records.some(r => r.target !== tabs)) update();
  }).observe(tabs, { attributes: true, attributeFilter: ['class'], subtree: true, childList: true });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(update).observe(tabs);
  window.addEventListener('resize', update);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(update);
  update();
  wrapUp();
  if (!wrap) queueMicrotask(wrapUp);
}

export function scrollAllTabs(root = document) {
  root.querySelectorAll('.tabs').forEach(scrollTabs);
}