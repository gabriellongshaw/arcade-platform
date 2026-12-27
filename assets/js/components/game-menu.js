import { GAME } from '../game/config.js';
import { CLOUD } from '../core/cloud.js';
import { navigateTo } from '../core/transition.js';
import { mountNavMenu } from './nav-menu.js';

const ROOT = new URL('../../../', import.meta.url).href;
const ICON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';

function watchBadges(button, nav) {
  const dot = document.createElement('span');
  button.append(dot);
  const pairs = ['quests', 'friends']
    .map(name => ({ source: nav.querySelector(`#${name}-badge`), copy: document.querySelector(`.nav-menu #menu-${name}-badge`) }))
    .filter(pair => pair.source && pair.copy);
  const update = () => {
    let hidden = 0;
    for (const { source, copy } of pairs) {
      const waiting = source.classList.contains('hidden') ? 0 : Number(source.textContent) || 0;
      copy.textContent = waiting;
      copy.classList.toggle('hidden', !waiting);
      if (!source.parentElement.offsetParent) hidden += waiting;
    }
    dot.textContent = hidden;
    dot.className = hidden ? 'badge-dot' : 'badge-dot hidden';
    button.setAttribute('aria-label', hidden ? `Menu, ${hidden} waiting` : 'Menu');
  };
  const observer = new MutationObserver(update);
  pairs.forEach(({ source }) => observer.observe(source, { attributes: true, childList: true }));
  new ResizeObserver(update).observe(nav);
  update();
}

export function mountGameMenu(parent) {
  if (!parent || parent.querySelector('.menu-button')) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'nav-button menu-button';
  button.setAttribute('aria-label', 'Menu');
  button.setAttribute('aria-haspopup', 'dialog');
  button.innerHTML = `${ICON}<span class="nav-label">Menu</span>`;
  parent.prepend(button);

  const page = path => `${ROOT}${path}`;
  mountNavMenu(
    button,
    [
      ['Play', [
        { icon: 'quests', label: 'Quests', hint: 'Goals and rewards', href: page('quests/'), badge: 'menu-quests-badge' },
        { icon: 'leaderboard', label: 'Leaderboard', hint: 'Top scores', href: page('leaderboard/') },
        { icon: 'guide', label: 'How to play', hint: 'Rules, controls and tips', href: page('guide/') },
        { icon: 'games', label: 'More games', hint: 'Every game in the Arcade', href: CLOUD.arcade.url, top: true }
      ]],
      ['Community', [
        { icon: 'friends', label: 'Friends', hint: 'Requests and gifts', href: page('friends/'), badge: 'menu-friends-badge' },
        { icon: 'polls', label: 'Polls', hint: 'Vote and have your say', href: page('polls/') },
        { icon: 'news', label: 'News', hint: `What\u2019s new in ${GAME.name}`, href: page('announcements/') }
      ]],
      ['About', [
        { icon: 'privacy', label: 'Privacy', hint: 'What is saved and why', href: page('privacy/') },
        { icon: 'code', label: 'Source code', hint: `${GAME.name} on GitHub`, href: `https://github.com/${GAME.release.repo}`, external: true },
        { icon: 'website', label: 'Gabriel Longshaw', hint: 'Made these games. Visit the website', href: 'https://www.gabriellongshaw.co.uk', external: true, name: true }
      ]]
    ],
    { navigate: navigateTo }
  );
  watchBadges(button, parent);
}