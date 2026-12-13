import { graphics } from '../core/graphics.js';

const BLUR_MODES = [
  { key: 'auto', label: 'Auto' },
  { key: 'on', label: 'On' },
  { key: 'off', label: 'Off' }
];

export function mountBlurSetting(parent, label = 'Blur') {
  const setting = document.createElement('div');
  setting.className = 'sound-setting';
  const text = document.createElement('span');
  text.textContent = label;
  const segment = document.createElement('div');
  segment.className = 'sound-segment';
  const pill = document.createElement('span');
  pill.className = 'sound-pill';
  pill.setAttribute('aria-hidden', 'true');
  segment.appendChild(pill);
  segment.setAttribute('role', 'radiogroup');
  segment.setAttribute('aria-label', 'Blur effects');

  const buttons = BLUR_MODES.map(({ key, label: name }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sound-segment-btn';
    b.dataset.silent = '';
    b.setAttribute('role', 'radio');
    b.textContent = name;
    b.addEventListener('click', () => {
      b.blur();
      graphics.setMode(key);
    });
    segment.appendChild(b);
    return { key, b };
  });

  setting.append(text, segment);
  parent.appendChild(setting);

  const render = () =>
    buttons.forEach(({ key, b }, i) => {
      const on = graphics.mode === key;
      b.setAttribute('aria-checked', String(on));
      if (on) segment.style.setProperty('--i', i);
    });
  graphics.subscribe(render);
  render();
  return setting;
}