import { signIn, signOut, start, watch } from './auth.js';

const GOOGLE_ICON =
  '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>';

const USER_ICON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';

const node = (tag, className, text) => {
  const made = document.createElement(tag);
  if (className) made.className = className;
  if (text !== undefined) made.textContent = text;
  return made;
};

let toastEl = null;
let toastTimer = 0;

function toast(text) {
  if (!text) return;
  if (!toastEl) {
    toastEl = node('div', 'toast');
    toastEl.setAttribute('role', 'status');
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = text;
  void toastEl.offsetWidth;
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 3800);
}

function messageFor(e) {
  const code = (e && e.code) || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'auth/unauthorized-domain') return 'This domain is not authorised for sign-in yet.';
  if (code === 'auth/operation-not-allowed') return 'Google sign-in is not enabled yet.';
  if (code === 'auth/account-exists-with-different-credential') return 'That email is already used with another sign-in method.';
  if (code === 'auth/network-request-failed') return 'Network error. Try again.';
  return 'Sign-in failed. Try again.';
}

function avatarFor(user) {
  if (user.photo) {
    const img = node('img', 'account-avatar');
    img.src = user.photo;
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    return img;
  }
  const span = node('span', 'account-avatar');
  if (user.name) span.textContent = user.name.charAt(0).toUpperCase();
  else span.innerHTML = USER_ICON;
  return span;
}

export function mountAccount(el, { profileUrl = null } = {}) {
  if (!el) return;
  let mode = null;
  let userKey = '';

  const closeMenu = () => {
    const menu = el.querySelector('.account-menu');
    if (menu) menu.classList.add('hidden');
  };

  function signInButton() {
    const button = node('button', 'secondary-button account-btn');
    button.type = 'button';
    button.setAttribute('aria-label', 'Sign in');
    button.innerHTML = GOOGLE_ICON;
    button.append(node('span', 'account-btn-label', 'Sign in'));
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await signIn();
      } catch (e) {
        toast(messageFor(e));
      }
      button.disabled = false;
    });
    return [button];
  }

  function chip(user) {
    const button = node('button', 'account-chip');
    button.type = 'button';
    button.setAttribute('aria-label', 'Account menu');
    button.setAttribute('aria-haspopup', 'menu');
    button.append(avatarFor(user));
    const menu = node('div', 'account-menu hidden');
    if (profileUrl) {
      const mine = node('a', 'account-menu-item', 'Profile');
      mine.href = profileUrl;
      menu.append(mine);
    }
    const out = node('button', 'account-menu-item', 'Sign out');
    out.type = 'button';
    out.addEventListener('click', async event => {
      event.stopPropagation();
      closeMenu();
      try {
        await signOut();
      } catch {
        toast('Could not sign out. Try again.');
      }
    });
    menu.append(out);
    button.addEventListener('click', event => {
      event.stopPropagation();
      menu.classList.toggle('hidden');
    });
    return [button, menu];
  }

  function render({ status, user }) {
    el.classList.toggle('hidden', status === 'unavailable');
    el.classList.toggle('pending', status === 'loading');
    if (status === 'loading' || status === 'unavailable') return;
    const next = status === 'in' ? 'chip' : 'button';
    const key = user ? `${user.photo || ''}|${user.name || ''}` : '';
    if (next === mode && key === userKey) return;
    mode = next;
    userKey = key;
    el.replaceChildren(...(status === 'in' ? chip(user) : signInButton()));
  }

  document.addEventListener('click', closeMenu);
  watch(render);
  start();
}