import { GAME } from '../game/config.js';
import { CLOUD } from '../core/cloud.js';
import { profile } from '../core/profile.js';
import { hideEl, isQuiet, reducedMotion, showEl } from '../core/motion.js';
import { navigateTo } from '../core/transition.js';
import { setSvg, setIconText, safeImageSrc } from '../core/dom.js';

let toastEl = null;
let toastTimer = 0;

export function showToast(text, { duration = 3800, action = null, top = false } = {}) {
  if (!text) return;
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    toastEl.setAttribute('role', 'status');
    document.body.appendChild(toastEl);
  }
  const label = document.createElement('span');
  label.textContent = text;
  toastEl.replaceChildren(label);
  toastEl.classList.toggle('has-action', !!action);
  toastEl.classList.toggle('top', top);
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'toast-action';
    button.dataset.silent = '';
    button.textContent = action.label;
    button.addEventListener('click', () => {
      hideToast();
      action.onClick();
    });
    toastEl.appendChild(button);
  }
  void toastEl.offsetWidth;
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  if (Number.isFinite(duration)) toastTimer = setTimeout(hideToast, duration);
}

export function hideToast() {
  clearTimeout(toastTimer);
  if (toastEl) toastEl.classList.remove('visible');
}

function messageFor(e) {
  const code = (e && e.code) || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'auth/unauthorized-domain') return 'This domain is not authorised for sign-in yet.';
  if (code === 'auth/operation-not-allowed') return 'Google sign-in is not enabled yet.';
  if (code === 'auth/account-exists-with-different-credential') return 'That email is already used with another sign-in method.';
  if (code === 'auth/network-request-failed') return 'Network error. Try again.';
  if (code === 'game/not-ready') return 'Still connecting. Try again in a moment.';
  return 'Sign-in failed. Try again.';
}

export async function signInFlow() {
  try {
    await profile.signIn();
  } catch (e) {
    showToast(messageFor(e));
  }
}

const GOOGLE_ICON =
  '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><defs><clipPath id="g-clip"><path d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></clipPath><filter id="g-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="4.2"/></filter></defs><path fill="#EA4335" stroke="#EA4335" stroke-width=".7" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" stroke="#4285F4" stroke-width=".7" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" stroke="#FBBC05" stroke-width=".7" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" stroke="#34A853" stroke-width=".7" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/><g clip-path="url(#g-clip)"><g filter="url(#g-blur)"><path fill="#EA4335" stroke="#EA4335" stroke-width=".7" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" stroke="#4285F4" stroke-width=".7" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" stroke="#FBBC05" stroke-width=".7" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" stroke="#34A853" stroke-width=".7" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></g></g></svg>';

const USER_ICON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';

export const accountUrl = () => `${CLOUD.arcade.url}profile/?from=${GAME.id}`;

export function openAccount() {
  window.top.location.href = accountUrl();
}

export function wireArcadeLinks(scope = document) {
  scope.querySelectorAll('[data-arcade]').forEach(link => {
    link.href = CLOUD.arcade.url;
    link.target = '_top';
  });
}

export function mountAccount(el, root = '../') {
  wireArcadeLinks();
  let lastError = null;
  let mode = null;
  let chip = null;
  const onProfile = /\/profile\/?$/.test(window.location.pathname) && !window.location.search;

  function makeAvatar(photo, name) {
    const avatar = document.createElement(photo && safeImageSrc(photo) ? 'img' : 'span');
    avatar.className = 'account-avatar';
    if (photo && safeImageSrc(photo)) {
      avatar.src = safeImageSrc(photo);
      avatar.alt = '';
      avatar.referrerPolicy = 'no-referrer';
    } else if (name) {
      avatar.textContent = name.charAt(0).toUpperCase();
    } else {
      setSvg(avatar, USER_ICON);
    }
    return avatar;
  }

  function buildChip() {
    const button = document.createElement('button');
    button.className = 'account-chip';
    button.setAttribute('aria-label', 'Account menu');
    button.setAttribute('aria-haspopup', 'menu');
    const avatar = makeAvatar(null, null);
    const label = document.createElement('span');
    label.className = 'account-name';
    button.append(avatar, label);
    const menu = document.createElement('div');
    menu.className = 'account-menu hidden';
    if (!onProfile) {
      const mine = document.createElement('button');
      mine.className = 'account-menu-item';
      mine.textContent = 'Profile';
      mine.addEventListener('click', e => {
        e.stopPropagation();
        hideEl(menu);
        navigateTo(`${root}profile/`);
      });
      menu.appendChild(mine);
    }
    const arcade = document.createElement('a');
    arcade.className = 'account-menu-item';
    arcade.href = CLOUD.arcade.url;
    arcade.target = '_top';
    arcade.textContent = 'More games';
    if (!document.querySelector('.home-nav')) menu.appendChild(arcade);
    const out = document.createElement('button');
    out.className = 'account-menu-item';
    out.textContent = 'Sign out';
    out.addEventListener('click', async e => {
      e.stopPropagation();
      hideEl(menu);
      try {
        await profile.signOut();
      } catch {
        showToast('Could not sign out. Try again.');
      }
    });
    menu.appendChild(out);
    button.addEventListener('click', e => {
      e.stopPropagation();
      if (menu.classList.contains('hidden') || menu.classList.contains('closing')) showEl(menu);
      else hideEl(menu);
    });
    chip = { button, menu, avatar, label, key: '' };
    return [button, menu];
  }

  function buildButton() {
    chip = null;
    const btn = document.createElement('button');
    btn.className = 'secondary-button account-btn';
    btn.setAttribute('aria-label', 'Sign in');
    setIconText(btn, GOOGLE_ICON, 'Sign in', { labelClass: 'account-btn-label' });
    btn.addEventListener('click', () => {
      btn.blur();
      signInFlow();
    });
    return [btn];
  }

  function swap(next) {
    const animate = mode !== null && !reducedMotion() && !isQuiet();
    [...el.children].forEach(node => {
      if (!animate) {
        node.remove();
        return;
      }
      node.classList.add('account-leaving');
      setTimeout(() => node.remove(), 220);
    });
    el.append(...next);
    if (!animate) return;
    next.forEach(node => node.classList.add('account-entering'));
    setTimeout(() => next.forEach(node => node.classList.remove('account-entering')), 520);
  }

  function render() {
    const { status, syncing, error } = profile.session;
    const { uid, username, displayName } = profile.state;
    const photo = profile.avatar;
    const name = displayName || username || profile.state.name;
    const anon = profile.state.anon;
    el.classList.toggle('hidden', status === 'unavailable' && (!uid || anon));
    el.classList.toggle('pending', status === 'loading' && !uid);

    const signedIn = status === 'in' || ((status === 'unavailable' || status === 'loading') && uid && !anon);
    const next = signedIn ? 'chip' : 'button';
    if (next !== mode) {
      swap(signedIn ? buildChip() : buildButton());
      mode = next;
    }
    if (signedIn) {
      const key = `${photo || ''}|${name || ''}`;
      if (chip.key !== key) {
        const avatar = makeAvatar(photo, name);
        chip.avatar.replaceWith(avatar);
        chip.avatar = avatar;
        chip.key = key;
      }
      chip.label.textContent = syncing ? 'Syncing' : (name || 'Account').split(' ')[0];
    } else {
      const btn = el.querySelector('.account-btn:not(.account-leaving)');
      if (btn) btn.disabled = status === 'loading';
    }

    if (error && error !== lastError) {
      showToast(GAME.messages.saveError[error] || GAME.messages.saveError.offline);
    }
    lastError = error;
  }

  document.addEventListener('click', () => {
    const menu = el.querySelector('.account-menu');
    if (menu) hideEl(menu);
  });

  profile.subscribe(render);
  render();
}