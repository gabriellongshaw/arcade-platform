import { GAME } from '../game/config.js';
import { ACTIONS, DEFAULT_KEYS, DEFAULT_PAD, DEFAULT_TOUCH, TOUCH_SCHEMES, stickActions } from '../game/controls.js';

export { ACTIONS, DEFAULT_KEYS, DEFAULT_PAD, DEFAULT_TOUCH, TOUCH_SCHEMES };

const STORE = `${GAME.id}:controls`;

export const KEY_SLOTS = 3;
export const PAD_SLOTS = 2;

const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'Left stick', 'Right stick', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home'];

export const padName = n => (n >= 0 ? PAD_NAMES[n] || `Button ${n}` : '');

const KEY_NAMES = { Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', Backspace: 'Backspace', Backquote: '`', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'" };

export function keyName(code) {
  if (!code) return '';
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return `Num ${code.slice(6)}`;
  return code.replace(/([a-z])([A-Z0-9])/g, '$1 $2');
}

export const RESERVED_KEYS = ['Tab', 'Enter', 'NumpadEnter'];

const copy = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, [...v]]));

let keys = copy(DEFAULT_KEYS);
let pad = copy(DEFAULT_PAD);
let touch = { ...DEFAULT_TOUCH };
const listeners = new Set();
let capturing = 0;

const validKey = v => typeof v === 'string' && (v === '' || (/^[A-Za-z0-9]{1,20}$/.test(v) && !RESERVED_KEYS.includes(v)));

function clean(raw) {
  const nextKeys = copy(DEFAULT_KEYS);
  const nextPad = copy(DEFAULT_PAD);
  if (raw && typeof raw === 'object') {
    for (const { id } of ACTIONS) {
      const k = raw.keys && raw.keys[id];
      if (Array.isArray(k)) nextKeys[id] = Array.from({ length: KEY_SLOTS }, (_, i) => (validKey(k[i]) ? k[i] : ''));
      const p = raw.pad && raw.pad[id];
      if (Array.isArray(p)) nextPad[id] = Array.from({ length: PAD_SLOTS }, (_, i) => (Number.isInteger(p[i]) && p[i] >= 0 && p[i] < 32 ? p[i] : -1));
    }
  }
  const nextTouch = { ...DEFAULT_TOUCH };
  for (const mode of Object.keys(TOUCH_SCHEMES)) {
    const v = raw && raw.touch && raw.touch[mode];
    if (TOUCH_SCHEMES[mode].some(o => o.key === v)) nextTouch[mode] = v;
  }
  return { keys: nextKeys, pad: nextPad, touch: nextTouch };
}

function load() {
  try {
    const out = clean(JSON.parse(localStorage.getItem(STORE)));
    keys = out.keys;
    pad = out.pad;
    touch = out.touch;
  } catch {}
}

function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify({ keys, pad, touch }));
  } catch {}
  listeners.forEach(fn => fn());
}

load();

export const controls = {
  keys: action => [...keys[action]],
  pad: action => [...pad[action]],
  all: () => ({ keys: copy(keys), pad: copy(pad), touch: { ...touch } }),
  touch: mode => touch[mode],

  setTouch(mode, value) {
    if (!TOUCH_SCHEMES[mode] || !TOUCH_SCHEMES[mode].some(o => o.key === value)) return false;
    touch[mode] = value;
    save();
    return true;
  },

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  actionForKey(code) {
    for (const { id } of ACTIONS) if (keys[id].includes(code)) return id;
    return null;
  },

  setKey(action, slot, code) {
    if (!keys[action] || slot < 0 || slot >= KEY_SLOTS || !validKey(code)) return false;
    if (code) {
      for (const { id } of ACTIONS) keys[id] = keys[id].map((c, i) => (c === code && !(id === action && i === slot) ? '' : c));
    }
    keys[action][slot] = code;
    save();
    return true;
  },

  setPad(action, slot, button) {
    if (!pad[action] || slot < 0 || slot >= PAD_SLOTS || !Number.isInteger(button) || button < -1 || button > 31) return false;
    if (button >= 0) {
      for (const { id } of ACTIONS) pad[id] = pad[id].map((b, i) => (b === button && !(id === action && i === slot) ? -1 : b));
    }
    pad[action][slot] = button;
    save();
    return true;
  },

  reset() {
    keys = copy(DEFAULT_KEYS);
    pad = copy(DEFAULT_PAD);
    touch = { ...DEFAULT_TOUCH };
    save();
  },

  get capturing() {
    return capturing > 0;
  },
  hold() {
    capturing += 1;
  },
  release() {
    capturing = Math.max(0, capturing - 1);
  }
};

export function padActions() {
  const down = new Set();
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  for (const p of pads) {
    for (const { id } of ACTIONS) {
      if (pad[id].some(b => b >= 0 && p.buttons[b] && (p.buttons[b].pressed || p.buttons[b].value > 0.6))) down.add(id);
    }
    stickActions(p).forEach(a => down.add(a));
  }
  return down;
}

export const padConnected = () => !!navigator.getGamepads && [...navigator.getGamepads()].some(Boolean);

export function createInput({ press, release, enabled = () => true }) {
  const heldKeys = new Map();
  let raf = 0;
  let before = new Set();

  const onKeyDown = e => {
    if (controls.capturing || e.ctrlKey || e.metaKey || e.altKey) return;
    const action = controls.actionForKey(e.code);
    if (!action) return;
    if (!enabled()) return;
    e.preventDefault();
    if (e.repeat) return;
    heldKeys.set(e.code, action);
    press(action);
  };

  const onKeyUp = e => {
    const action = heldKeys.get(e.code);
    if (!action) return;
    heldKeys.delete(e.code);
    release(action);
  };

  const poll = () => {
    raf = requestAnimationFrame(poll);
    if (controls.capturing || !enabled()) return;
    const now = padActions();
    for (const a of now) if (!before.has(a)) press(a);
    for (const a of before) if (!now.has(a)) release(a);
    before = now;
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  if (navigator.getGamepads) raf = requestAnimationFrame(poll);
  const onBlur = () => {
    for (const action of new Set(heldKeys.values())) release(action);
    heldKeys.clear();
    for (const a of before) release(a);
    before = new Set();
  };
  window.addEventListener('blur', onBlur);

  return {
    stop() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    }
  };
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const visible = el => {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const s = getComputedStyle(el);
  return s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[hidden], .hidden, [inert]');
};

function scopeRoot() {
  const dialogs = [...document.querySelectorAll('[role="dialog"][aria-modal="true"], .overlay:not(.hidden)')].filter(visible);
  return dialogs.length ? dialogs[dialogs.length - 1] : document;
}

function candidates() {
  return [...scopeRoot().querySelectorAll(FOCUSABLE)].filter(visible);
}

const center = el => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

export function moveFocus(dir) {
  const list = candidates();
  if (!list.length) return;
  const cur = list.includes(document.activeElement) ? document.activeElement : null;
  let target = null;
  if (!cur) {
    target = list[0];
  } else {
    const c = center(cur);
    let best = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const p = center(el);
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
      if (along <= 1) continue;
      const across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      const score = along + across * 2.2;
      if (score < best) {
        best = score;
        target = el;
      }
    }
  }
  if (!target) return;
  document.documentElement.dataset.input = 'pad';
  target.focus();
  target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

const BACK_SELECTORS = '[data-pad-back], #back-btn, #menu-btn, .leave-button';

export function initGamepadNav({ enabled = () => true } = {}) {
  if (!navigator.getGamepads || initGamepadNav.started) return;
  initGamepadNav.started = true;
  let before = new Set();
  let held = { dir: null, since: 0, last: 0 };
  const REPEAT_DELAY = 420;
  const REPEAT_RATE = 140;

  const loop = now => {
    requestAnimationFrame(loop);
    if (!padConnected() || controls.capturing || !enabled()) {
      before = new Set();
      return;
    }
    const pads = [...navigator.getGamepads()].filter(Boolean);
    const pressed = new Set();
    for (const p of pads) {
      p.buttons.forEach((b, i) => (b.pressed || b.value > 0.6) && pressed.add(i));
      const x = p.axes[0] || 0;
      const y = p.axes[1] || 0;
      if (x < -0.6) pressed.add(14);
      if (x > 0.6) pressed.add(15);
      if (y < -0.6) pressed.add(12);
      if (y > 0.6) pressed.add(13);
    }
    const fresh = i => pressed.has(i) && !before.has(i);
    const dir = pressed.has(12) ? 'up' : pressed.has(13) ? 'down' : pressed.has(14) ? 'left' : pressed.has(15) ? 'right' : null;
    if (dir) {
      if (held.dir !== dir) {
        held = { dir, since: now, last: now };
        moveFocus(dir);
      } else if (now - held.since > REPEAT_DELAY && now - held.last > REPEAT_RATE) {
        held.last = now;
        moveFocus(dir);
      }
    } else held = { dir: null, since: 0, last: 0 };
    if (fresh(0)) {
      const el = document.activeElement;
      if (el && el !== document.body && candidates().includes(el)) {
        document.documentElement.dataset.input = 'pad';
        el.click();
      } else moveFocus('down');
    }
    if (fresh(1)) {
      const back = [...scopeRoot().querySelectorAll(BACK_SELECTORS)].find(visible);
      if (back) back.click();
    }
    before = pressed;
  };
  requestAnimationFrame(loop);
  window.addEventListener('pointerdown', () => delete document.documentElement.dataset.input);
  window.addEventListener('keydown', () => delete document.documentElement.dataset.input);
}