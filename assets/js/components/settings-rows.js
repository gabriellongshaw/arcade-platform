import { audio } from '../core/audio.js';
export { mountBlurSetting } from './blur-setting.js';

const OPTIONS = [
  { key: 'music', label: 'Music' },
  { key: 'sfx', label: 'Sound effects' }
];

export function mountAudioToggles(parent) {
  const rows = OPTIONS.map(({ key, label }) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'sound-option';
    row.dataset.silent = '';
    row.setAttribute('role', 'switch');
    const text = document.createElement('span');
    text.textContent = label;
    const track = document.createElement('span');
    track.className = 'sound-switch';
    track.setAttribute('aria-hidden', 'true');
    row.append(text, track);
    row.addEventListener('click', () => {
      row.blur();
      const on = !audio.settings[key];
      audio.set({ [key]: on });
      if (on) audio.sfx('toggle');
    });
    parent.appendChild(row);
    return { key, row };
  });
  const render = () => rows.forEach(({ key, row }) => row.setAttribute('aria-checked', String(audio.settings[key])));
  audio.subscribe(render);
  render();
  return rows.map(({ row }) => row);
}