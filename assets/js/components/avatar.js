import { safeImageSrc } from '../core/dom.js';

const COLOURS = ['#047857', '#0e7490', '#4f46e5', '#7e22ce', '#be185d', '#b45309', '#b91c1c', '#4d7c0f'];

export function colourFor(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return COLOURS[h % COLOURS.length];
}

export function makeAvatar(person, size = 'md') {
  const name = person.username || '?';
  if (safeImageSrc(person.photo)) {
    const img = document.createElement('img');
    img.className = `friend-avatar ${size}`;
    img.src = safeImageSrc(person.photo);
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => img.replaceWith(makeAvatar({ ...person, photo: null }, size)));
    return img;
  }
  const el = document.createElement('span');
  el.className = `friend-avatar ${size}`;
  el.style.background = colourFor(person.uid || name);
  el.textContent = name.charAt(0).toUpperCase();
  return el;
}