import { ACTIONS, KEY_SLOTS, PAD_SLOTS, TOUCH_SCHEMES, controls, keyName, padName } from '../core/controls.js';
import { PAD_NOTE, TOUCH_NOTE, TOUCH_ROWS } from '../game/controls.js';
import { audio } from '../core/audio.js';
import { hideToast, showToast } from './account.js';

const CSS = new URL('../../css/components/controls.css', import.meta.url).href;

let open = false;

export function ensureStyles() {
  if (document.querySelector('link[data-controls-css]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = CSS;
  link.dataset.controlsCss = '';
  document.head.insertBefore(link, document.querySelector('link[href$="responsive.css"]'));
}

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function connectedPad() {
  return navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) || null : null;
}

function nextPadButton(cancelled) {
  return new Promise(resolve => {
    const start = connectedPad();
    const held = new Set();
    if (start) start.buttons.forEach((b, i) => b.pressed && held.add(i));
    const tick = () => {
      if (cancelled()) return resolve(null);
      const pad = connectedPad();
      if (pad) {
        for (let i = 0; i < pad.buttons.length; i++) {
          const down = pad.buttons[i].pressed || pad.buttons[i].value > 0.6;
          if (down && !held.has(i)) return resolve(i);
          if (!down) held.delete(i);
        }
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
}

function touchRow({ mode, label, hint }) {
  const row = el('div', 'controls-row controls-touch-row');
  const name = el('div', 'controls-name');
  name.append(el('span', '', label), el('small', '', hint));
  const options = TOUCH_SCHEMES[mode];
  const segment = el('div', 'sound-segment controls-segment');
  segment.setAttribute('role', 'radiogroup');
  segment.setAttribute('aria-label', `${label} touch controls`);
  segment.append(el('span', 'sound-pill'));
  const buttons = options.map(({ key, label: text }) => {
    const b = el('button', 'sound-segment-btn', text);
    b.type = 'button';
    b.dataset.silent = '';
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => {
      b.blur();
      if (controls.setTouch(mode, key)) audio.sfx('toggle');
    });
    segment.appendChild(b);
    return { key, b };
  });
  const render = () =>
    buttons.forEach(({ key, b }, i) => {
      const on = controls.touch(mode) === key;
      b.setAttribute('aria-checked', String(on));
      if (on) segment.style.setProperty('--i', i);
    });
  render();
  row.append(name, segment);
  return { row, render };
}

export function createControlsEditor() {
  ensureStyles();
  const root = el('div', 'controls-editor');
  const body = el('div', 'controls-body');
  root.append(body);
  let capture = null;
  let dead = false;

  const touchHead = el('h3', 'controls-head', 'Touchscreen');
  const touchList = el('div', 'controls-list');
  const touchRows = TOUCH_ROWS.map(touchRow);
  touchRows.forEach(({ row }) => touchList.appendChild(row));
  const touchNote = el('p', 'controls-note', TOUCH_NOTE);
  const syncTouch = () => touchRows.forEach(({ render: r }) => r());
  const unsubscribe = controls.subscribe(syncTouch);

  const inDialog = () => !!document.querySelector('.controls-overlay');
  const notify = text => showToast(text, { duration: 2600, top: inDialog() });

  function endCapture() {
    if (!capture) return;
    const old = capture;
    capture = null;
    controls.release();
    hideToast();
    if (old.stop) old.stop();
  }

  function claim(id, btn) {
    if (!capture) return btn;
    endCapture();
    render();
    return body.querySelector(`[data-id="${id}"]`) || btn;
  }

  function slotButton(label, text, onActivate) {
    const b = el('button', 'controls-slot');
    b.append(el('span', 'controls-slot-label', text || '\u2014'));
    b.type = 'button';
    b.dataset.silent = '';
    b.setAttribute('aria-label', label);
    b.classList.toggle('empty', !text);
    b.addEventListener('click', () => onActivate(b));
    return b;
  }

  function listening(btn, text) {
    btn.classList.add('listening');
    btn.replaceChildren(el('span', 'controls-slot-label', text));
  }

  function render(flash) {
    if (dead) return;
    const keep = document.activeElement && root.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    body.replaceChildren();
    const keyHead = el('h3', 'controls-head', 'Keyboard');
    const keyList = el('div', 'controls-list');
    for (const { id, label, hint } of ACTIONS) {
      const row = el('div', 'controls-row');
      const name = el('div', 'controls-name');
      name.append(el('span', '', label), el('small', '', hint));
      const slots = el('div', 'controls-slots');
      controls.keys(id).slice(0, KEY_SLOTS).forEach((code, slot) => {
        const b = slotButton(`${label}, key ${slot + 1}: ${keyName(code) || 'not set'}. Press to change.`, keyName(code), btn => startKey(id, slot, btn));
        b.dataset.id = `k:${id}:${slot}`;
        slots.appendChild(b);
      });
      row.append(name, slots);
      keyList.appendChild(row);
    }

    const padHead = el('h3', 'controls-head', 'Gamepad');
    const pad = connectedPad();
    const padNote = el('p', 'controls-note', pad ? `Connected: ${pad.id}` : 'No gamepad found. Connect one and press any button on it.');
    const padList = el('div', 'controls-list');
    for (const { id, label } of ACTIONS) {
      const row = el('div', 'controls-row');
      const name = el('div', 'controls-name');
      name.append(el('span', '', label));
      const slots = el('div', 'controls-slots');
      controls.pad(id).slice(0, PAD_SLOTS).forEach((n, slot) => {
        const b = slotButton(`${label}, gamepad button ${slot + 1}: ${padName(n) || 'not set'}. Press to change.`, padName(n), btn => startPad(id, slot, btn));
        b.dataset.id = `p:${id}:${slot}`;
        slots.appendChild(b);
      });
      row.append(name, slots);
      padList.appendChild(row);
    }
    const fixed = el('p', 'controls-note', PAD_NOTE);
    body.append(keyHead, keyList, padHead, padNote, padList, fixed);
    if (TOUCH_ROWS.length) body.append(touchHead, touchList, touchNote);
    if (TOUCH_ROWS.length) syncTouch();
    if (keep) {
      const again = body.querySelector(`[data-id="${keep}"]`);
      if (again) again.focus();
    }
    if (flash) {
      const bound = body.querySelector(`[data-id="${flash}"]`);
      if (bound) bound.classList.add('bound');
    }
  }

  const cancelAction = () => ({ label: 'Cancel', onClick: () => cancelCapture() });

  function cancelCapture() {
    if (!capture) return;
    endCapture();
    render();
    notify('Cancelled.');
  }

  function startKey(action, slot, pressed) {
    const id = `k:${action}:${slot}`;
    if (pressed.classList.contains('listening')) return cancelCapture();
    const btn = claim(id, pressed);
    controls.hold();
    const token = {};
    capture = token;
    listening(btn, 'Press key');
    showToast('Press the new key. Backspace clears, Escape cancels.', { duration: Infinity, action: cancelAction(), top: inDialog() });
    const onKey = e => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (capture !== token) return;
      if (e.code === 'Escape') return cancelCapture();
      endCapture();
      if (e.code === 'Backspace' || e.code === 'Delete') {
        controls.setKey(action, slot, '');
        notify('Cleared.');
      } else if (controls.setKey(action, slot, e.code)) {
        audio.sfx('toggle');
        notify(`${ACTIONS.find(a => a.id === action).label} is now ${keyName(e.code)}.`);
      } else {
        notify('That key cannot be used. Tab and Enter keep their normal jobs.');
      }
      render(id);
    };
    token.stop = () => window.removeEventListener('keydown', onKey, true);
    window.addEventListener('keydown', onKey, true);
  }

  async function startPad(action, slot, pressed) {
    const id = `p:${action}:${slot}`;
    if (pressed.classList.contains('listening')) return cancelCapture();
    const btn = claim(id, pressed);
    if (!connectedPad()) {
      notify('Connect a gamepad and press any button on it first.');
      return;
    }
    controls.hold();
    const token = {};
    capture = token;
    listening(btn, 'Press button');
    showToast('Press the new gamepad button. Escape cancels.', { duration: Infinity, action: cancelAction(), top: inDialog() });
    const onKey = e => {
      if (e.code !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      cancelCapture();
    };
    token.stop = () => window.removeEventListener('keydown', onKey, true);
    window.addEventListener('keydown', onKey, true);
    const cancel = () => capture !== token;
    const n = await nextPadButton(cancel);
    if (cancel()) return;
    endCapture();
    controls.setPad(action, slot, n);
    audio.sfx('toggle');
    notify(`${ACTIONS.find(a => a.id === action).label} is now ${padName(n)}.`);
    render(id);
  }

  const onPad = () => {
    if (!capture) render();
  };
  window.addEventListener('gamepadconnected', onPad);
  window.addEventListener('gamepaddisconnected', onPad);
  render();

  return {
    node: root,
    get capturing() {
      return !!capture;
    },
    cancel: cancelCapture,
    reset() {
      endCapture();
      controls.reset();
      notify('Controls reset to the defaults.');
      render();
    },
    destroy() {
      dead = true;
      if (capture && capture.stop) capture.stop();
      endCapture();
      unsubscribe();
      window.removeEventListener('gamepadconnected', onPad);
      window.removeEventListener('gamepaddisconnected', onPad);
    }
  };
}

export function openControls() {
  if (open) return;
  open = true;
  document.dispatchEvent(new CustomEvent('game:controls-open'));
  const returnTo = document.activeElement;

  const overlay = el('div', 'controls-overlay');
  const dialog = el('div', 'controls-dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'controls-title');
  dialog.tabIndex = -1;
  const title = el('h2', 'controls-title', 'Controls');
  title.id = 'controls-title';
  const editor = createControlsEditor();

  const foot = el('div', 'controls-foot');
  const reset = el('button', 'secondary-button', 'Reset');
  reset.type = 'button';
  reset.addEventListener('click', () => editor.reset());
  const done = el('button', 'button', 'Done');
  done.type = 'button';
  foot.append(reset, done);

  dialog.append(title, editor.node, foot);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);

  let frame = 0;

  function close() {
    if (overlay.classList.contains('closing')) return;
    editor.destroy();
    window.removeEventListener('keydown', onDialogKey, true);
    if (returnTo && returnTo.focus) returnTo.focus();
    const finish = () => {
      overlay.remove();
      open = false;
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
    cancelAnimationFrame(frame);
    overlay.classList.add('closing');
    overlay.classList.remove('shown');
    setTimeout(finish, 240);
  }

  function onDialogKey(e) {
    if (editor.capturing) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    } else if (e.key === 'Tab') {
      const items = [...dialog.querySelectorAll('button')];
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  window.addEventListener('keydown', onDialogKey, true);
  done.addEventListener('click', close);
  overlay.addEventListener('pointerdown', e => {
    if (e.target === overlay) close();
  });
  dialog.focus();
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => overlay.classList.add('shown'));
  });
}