import { GAME } from '../game/config.js';
import { profile } from '../core/profile.js';
import { mountAccount } from '../components/account.js';
import { detectTouch } from '../core/theme.js';
import { initPageFadeIn, navigateTo } from '../core/transition.js';
import { initGraphics } from '../core/graphics.js';
import { initAudio } from '../core/audio.js';
import { mountVersion } from '../components/version.js';
import { mountAudioToggles, mountBlurSetting } from '../components/settings-rows.js';
import { createControlsEditor } from '../components/controls-ui.js';
import { initGamepadNav } from '../core/controls.js';

const $ = id => document.getElementById(id);

document.addEventListener('DOMContentLoaded', () => {
  detectTouch();
  initGraphics();
  initPageFadeIn();
  initGamepadNav();
  profile.init();
  initAudio(1);
  mountAccount($('account'));
  mountVersion(document.querySelector('.shop-inner'), { href: '../announcements/' });

  $('about-source').href = `https://github.com/gabriellongshaw/${GAME.name.replace(/ /g, '-').toLowerCase()}`;

  mountAudioToggles($('sound-group'));
  mountBlurSetting($('graphics-group'), 'Blur effects');

  const editor = createControlsEditor();
  $('controls-host').appendChild(editor.node);
  $('controls-reset').addEventListener('click', () => editor.reset());
  window.addEventListener('pagehide', () => editor.destroy());

  $('back-btn').addEventListener('click', () => navigateTo('../'));

  document.querySelectorAll('.settings-card a.sound-link:not([target])').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      navigateTo(link.getAttribute('href'));
    });
  });

  document.querySelectorAll('.button, .leave-button').forEach(el => {
    el.addEventListener('touchstart', () => el.classList.add('hover'), { passive: true });
    const remove = () => el.classList.remove('hover');
    el.addEventListener('touchend', remove, { passive: true });
    el.addEventListener('touchcancel', remove, { passive: true });
  });
});