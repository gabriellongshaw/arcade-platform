import { hideEl, showEl } from '../core/motion.js';
import { setSvg } from '../core/dom.js';
import { navigateTo } from '../core/transition.js';
import { openControls } from './controls-ui.js';
import { mountAudioToggles, mountBlurSetting } from './settings-rows.js';

const SETTINGS_URL = new URL('../../../settings/', import.meta.url).href;

const ICON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h9"/><path d="M17 7h3"/><circle cx="15" cy="7" r="2"/><path d="M4 17h3"/><path d="M11 17h9"/><circle cx="9" cy="17" r="2"/></svg>';

export function mountSound(parent, { className = 'sound-btn', first = false, link = 'settings' } = {}) {
  const root = document.createElement('div');
  root.className = 'sound-control';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.dataset.silent = '';
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', 'false');
  setSvg(btn, ICON);
  btn.setAttribute('aria-label', 'Settings');
  btn.title = 'Settings';

  const menu = document.createElement('div');
  menu.className = 'sound-menu hidden';
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', 'Settings');

  mountAudioToggles(menu);

  const divider = document.createElement('div');
  divider.className = 'sound-divider';
  menu.appendChild(divider);
  mountBlurSetting(menu);

  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'sound-link';
  more.dataset.silent = '';
  const moreLabel = document.createElement('span');
  const chevron = document.createElement('span');
  chevron.className = 'sound-link-arrow';
  chevron.setAttribute('aria-hidden', 'true');
  setSvg(chevron, '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>');
  more.append(moreLabel, chevron);
  if (link === 'controls') {
    moreLabel.textContent = 'Controls';
    more.setAttribute('aria-haspopup', 'dialog');
  } else {
    moreLabel.textContent = 'All settings';
  }
  more.addEventListener('click', () => {
    close();
    if (link === 'controls') openControls();
    else navigateTo(SETTINGS_URL);
  });
  const rule = document.createElement('div');
  rule.className = 'sound-divider';
  menu.append(rule, more);

  const isOpen = () => !menu.classList.contains('hidden') && !menu.classList.contains('closing');

  const place = () => {
    const room = 8;
    const width = menu.offsetWidth;
    const box = btn.getBoundingClientRect();
    const left = box.right - width;
    const shift = left < room ? room - left : Math.min(0, window.innerWidth - room - box.right);
    menu.style.right = 'auto';
    menu.style.left = `${box.right - width - box.left + shift}px`;
    const origin = box.left + box.width / 2 - (box.right - width + shift);
    menu.style.transformOrigin = `${Math.round(origin)}px top`;
  };

  const open = () => {
    showEl(menu);
    place();
    btn.setAttribute('aria-expanded', 'true');
  };

  const close = () => {
    hideEl(menu);
    btn.setAttribute('aria-expanded', 'false');
  };

  btn.addEventListener('click', () => {
    btn.blur();
    if (isOpen()) close();
    else open();
  });

  document.addEventListener(
    'pointerdown',
    e => {
      if (isOpen() && !root.contains(e.target)) close();
    },
    true
  );

  root.append(btn, menu);
  if (first) parent.prepend(root);
  else parent.appendChild(root);
  return root;
}