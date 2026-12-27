const CSS = new URL('../../css/components/nav-menu.css', import.meta.url).href;
const CLOSE_MS = 240;
const CLOSE_ICON =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

const PATHS = {
  privacy: '<path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6Z"/>',
  quests: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  leaderboard: '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M17 5h3v2a3 3 0 0 1-3 3"/><path d="M7 5H4v2a3 3 0 0 0 3 3"/>',
  friends: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  polls: '<path d="M5 21v-7"/><path d="M12 21V4"/><path d="M19 21v-11"/>',
  news: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  games: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  guide: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  settings: '<path d="M4 7h9"/><path d="M17 7h3"/><circle cx="15" cy="7" r="2"/><path d="M4 17h3"/><path d="M11 17h9"/><circle cx="9" cy="17" r="2"/>',
  code: '<path d="m8 8-5 4 5 4"/><path d="m16 8 5 4-5 4"/>',
  website: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3 3 15 0 18-3-3-3-15 0-18"/>'
};

function iconFor(name) {
  const span = el('span', { className: 'menu-icon', ariaHidden: 'true' });
  span.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
  return span;
}

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

function ensureStyles() {
  if (document.querySelector('link[data-nav-menu-css]')) return;
  const link = el('link', { rel: 'stylesheet', href: CSS });
  link.dataset.navMenuCss = '';
  document.head.insertBefore(link, document.querySelector('link[href$="responsive.css"]'));
}

function row(item, current) {
  const link = el('a', { className: 'menu-row', href: item.href });
  if (item.external) Object.assign(link, { target: '_blank', rel: 'noopener' });
  if (item.top) link.target = '_top';
  const here = Boolean(item.id) && item.id === current;
  if (here) link.setAttribute('aria-current', 'page');
  link.append(
    el('span', { className: 'menu-name' }, el('span', { className: item.name ? 'menu-credit' : '', textContent: item.label }), el('small', { textContent: item.hint })),
    el('span', { className: 'menu-arrow', textContent: here ? 'Here' : item.external ? '\u2197' : '\u203a', ariaHidden: 'true' })
  );
  if (PATHS[item.icon]) link.prepend(iconFor(item.icon));
  if (item.badge) link.lastChild.before(el('span', { className: 'badge-dot hidden', id: item.badge }));
  return link;
}

export function mountNavMenu(button, sections, { current = '', navigate = null } = {}) {
  if (!button) return;
  ensureStyles();
  const closeButton = el('button', { className: 'icon-button', type: 'button', ariaLabel: 'Close menu' });
  closeButton.innerHTML = CLOSE_ICON;
  closeButton.dataset.padBack = '';
  const body = el('nav', { className: 'menu-body', ariaLabel: 'Menu' });
  sections.forEach(([heading, items], index) => {
    const section = el('section', { className: 'menu-section' }, el('h3', { textContent: heading }), ...items.map(item => row(item, current)));
    section.style.setProperty('--i', index);
    body.append(section);
  });
  const dialog = el('dialog', { className: 'nav-menu', tabIndex: -1 }, el('div', { className: 'menu-head' }, el('h2', { id: 'menu-title', textContent: 'Menu' }), closeButton), body);
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'menu-title');
  document.body.append(dialog);

  let timer = 0;
  let frame = 0;
  const finish = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    dialog.classList.remove('shown', 'closing');
    if (dialog.open) dialog.close();
  };
  const close = () => {
    if (!dialog.open || dialog.classList.contains('closing')) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
    cancelAnimationFrame(frame);
    dialog.classList.add('closing');
    dialog.classList.remove('shown');
    timer = setTimeout(finish, CLOSE_MS);
  };

  button.addEventListener('click', () => {
    if (dialog.open) return;
    dialog.showModal();
    dialog.focus();
    body.scrollTop = 0;
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => dialog.classList.add('shown'));
    });
  });
  closeButton.addEventListener('click', close);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (event.target === dialog) return close();
    if (!link) return;
    close();
    if (!navigate || link.target || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    navigate(link.href);
  });
  window.addEventListener('pageshow', finish);
}