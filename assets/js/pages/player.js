import { profile } from '../core/profile.js';
import { GAME } from '../game/config.js';
import { ITEMS } from '../core/cosmetics.js';
import { readPalette, onThemeChange, detectTouch, isDark } from '../core/theme.js';
import { createLookScene, drawLookTo } from '../components/look.js';
import { mountAccount, openAccount, showToast, signInFlow } from '../components/account.js';
import { makeAvatar } from '../components/avatar.js';
import { initPageFadeIn, navigateBack } from '../core/transition.js';
import { reducedMotion, setCoins, setShown } from '../core/motion.js';
import { initGraphics } from '../core/graphics.js';
import { initAudio, audio } from '../core/audio.js';
import { mountSound } from '../components/sound.js';
import { openGift } from '../components/gift.js';
import { button, messageFor } from '../components/ui.js';
import { mountVersion } from '../components/version.js';
import { initGamepadNav } from '../core/controls.js';

const $ = id => document.getElementById(id);

const LOCKED_TEXT = { signedin: 'Only signed-in players can see this profile.', friends: 'Only friends can see this profile.' };

const text = (tag, className, value) => {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = value;
  return el;
};

const number = value => Number(value || 0).toLocaleString('en-GB');

document.addEventListener('DOMContentLoaded', () => {
  detectTouch();
  initGraphics();
  initPageFadeIn();
  initGamepadNav();
  profile.init();
  initAudio(1);
  mountSound(document.querySelector('.shop-bar-right'), { first: true });
  mountAccount($('account'));
  mountVersion(document.querySelector('.shop-inner'), { href: '../announcements/' });

  const params = new URLSearchParams(window.location.search);
  const wantedName = (params.get('u') || '').trim().toLowerCase();
  const wantedId = (params.get('id') || '').trim();

  const note = $('note');
  const content = $('content');
  let person = null;
  let status = 'loading';
  let loading = false;
  let busy = false;
  let staggered = false;
  let built = false;
  let palette = readPalette();
  let lookCanvas = null;
  let lookScene = null;
  let builtKey = '';

  const backTarget = () => (targetsSelf() ? '../' : profile.session.status === 'in' ? '../friends/' : '../leaderboard/');
  const targetsSelf = () => (!wantedName && !wantedId) || (wantedName && wantedName === profile.state.username) || (wantedId && wantedId === profile.state.uid);

  async function act(fn, success, sound) {
    if (busy) return false;
    busy = true;
    try {
      const out = await fn();
      if (success) showToast(typeof success === 'function' ? success(out) : success);
      if (sound) audio.sfx(sound);
      return true;
    } catch (e) {
      audio.sfx('error');
      showToast(messageFor(e));
      return false;
    } finally {
      busy = false;
    }
  }

  async function load() {
    if (loading || !profile.canView) return;
    if (targetsSelf() && !profile.state.username) {
      person = null;
      status = 'setup';
      render();
      return;
    }
    if (status === 'setup') status = 'loading';
    loading = true;
    const body = wantedId ? { uid: wantedId } : wantedName ? { username: wantedName } : { uid: profile.state.uid };
    try {
      const out = await profile.api('viewProfile', body);
      person = out.person;
      status = 'ready';
    } catch (e) {
      person = null;
      status = e && (e.code === 'no-user' || e.code === 'username') ? 'missing' : 'error';
    }
    loading = false;
    render();
  }

  const reload = () => load();

  function badge(label, className = '') {
    return text('span', `player-badge ${className}`.trim(), label);
  }

  function heroCard() {
    const card = document.createElement('div');
    card.className = 'friend-card player-hero';
    const self = person.relation === 'self';
    const photo = self ? profile.avatar : person.photo;
    card.appendChild(makeAvatar({ uid: person.uid, username: person.username, photo }, 'xl'));
    card.appendChild(text('h1', 'player-name', person.displayName || `@${person.username}`));
    if (person.displayName) card.appendChild(text('p', 'player-handle', `@${person.username}`));
    const badges = document.createElement('div');
    badges.className = 'player-badges';
    if (self) badges.appendChild(badge('You', 'accent'));
    if (person.relation === 'friend') badges.appendChild(badge('Friends', 'accent'));
    if (person.favourite) badges.appendChild(badge('★ Favourite', 'star'));
    if (person.relation === 'in') badges.appendChild(badge('Sent you a request'));
    if (person.relation === 'out') badges.appendChild(badge('Request sent'));
    if (person.relation === 'blocked') badges.appendChild(badge('Blocked'));
    if (badges.children.length) card.appendChild(badges);
    if (self) {
      const edit = button('Edit profile and privacy', 'secondary-button small', openAccount);
      edit.classList.add('player-edit');
      card.appendChild(edit);
    }
    return card;
  }

  function setupCard() {
    const card = document.createElement('div');
    card.className = 'friend-card';
    card.append(
      text('p', 'friend-title', 'Set up your profile'),
      text('p', 'friend-hint', 'Choose your username and photo on the Arcade. They are used in every game.'),
      button('Set up profile', 'secondary-button small', openAccount)
    );
    return card;
  }

  function statsGrid() {
    const stats = person.stats;
    const grid = document.createElement('div');
    grid.className = 'player-stats';
    const tiles = [
      [GAME.copy.bestLabel || 'Best score', number(stats.best)],
      [GAME.copy.runsLabel || 'Runs', number(stats.runs)],
      ['Items', `${stats.items} / ${ITEMS.length}`],
      ['Friends', number(stats.friends)]
    ];
    tiles.forEach(([label, value], index) => {
      const tile = document.createElement('div');
      tile.className = 'player-stat';
      tile.style.setProperty('--n', index);
      tile.append(text('span', 'player-stat-value', value), text('span', 'player-stat-label', label));
      grid.appendChild(tile);
    });
    return grid;
  }

  function lookCard() {
    const card = document.createElement('div');
    card.className = 'friend-card player-look';
    lookCanvas = document.createElement('canvas');
    lookCanvas.setAttribute('role', 'img');
    lookCanvas.setAttribute('aria-label', GAME.copy.lookAria);
    card.appendChild(lookCanvas);
    lookScene = createLookScene(person.look.equipped, isDark());
    requestAnimationFrame(drawLook);
    return card;
  }

  function drawLook() {
    if (!lookCanvas || !person || !person.look || !lookCanvas.isConnected) return;
    drawLookTo(lookCanvas, palette, person.look.equipped, lookScene);
  }

  function lockedNote() {
    const box = document.createElement('div');
    box.className = 'player-empty';
    box.appendChild(text('p', 'player-private', LOCKED_TEXT[person.locked] || 'This profile is private.'));
    if (person.relation === 'guest') box.appendChild(button('Sign in', 'secondary-button', () => signInFlow()));
    return box;
  }

  function privateNote() {
    const hidden = [];
    if (person.hidden.stats) hidden.push('stats');
    if (person.hidden.look) hidden.push('look');
    if (person.hidden.photo) hidden.push('photo');
    if (!hidden.length) return null;
    const list = hidden.length > 1 ? `${hidden.slice(0, -1).join(', ')} and ${hidden[hidden.length - 1]}` : hidden[0];
    return text('p', 'player-private', `This player keeps their ${list} private.`);
  }

  function confirmAction(question, fn, success, sound) {
    return () => {
      if (!window.confirm(question)) return;
      act(fn, success, sound).then(ok => ok && reload());
    };
  }

  function actionsRow() {
    const stack = document.createElement('div');
    stack.className = 'player-actions';
    const who = `@${person.username}`;
    const group = (...items) => {
      const el = document.createElement('div');
      el.className = 'player-actions-group';
      items.forEach(item => el.appendChild(item));
      stack.appendChild(el);
    };
    const blockBtn = () =>
      button('Block', 'tertiary-button danger', confirmAction(`Block ${who}? They will be removed from your friends and won't be able to find you or send you requests.`, () => profile.api('block', { uid: person.uid }), `${who} blocked.`));

    switch (person.relation) {
      case 'friend': {
        const fav = button(person.favourite ? '★ Favourited' : '☆ Favourite', `secondary-button${person.favourite ? ' on' : ''}`, async () => {
          const next = !person.favourite;
          const ok = await act(() => profile.api('favourite', { uid: person.uid, on: next }), next ? `${who} added to favourites.` : `${who} removed from favourites.`);
          if (ok) reload();
        });
        fav.setAttribute('aria-pressed', String(!!person.favourite));
        group(button('Gift', 'button', () => openGift({ uid: person.uid, username: person.username }, reload)));
        group(fav, button('Unfriend', 'secondary-button', confirmAction(`Remove ${who} from your friends?`, () => profile.api('removeFriend', { uid: person.uid }), 'Friend removed.')));
        group(blockBtn());
        break;
      }
      case 'in':
        group(
          button('Accept', 'button', async () => {
            const ok = await act(() => profile.api('respond', { uid: person.uid, accept: true }), `You and ${who} are friends.`, 'claim');
            if (ok) reload();
          }),
          button('Decline', 'secondary-button', async () => {
            const ok = await act(() => profile.api('respond', { uid: person.uid, accept: false }));
            if (ok) reload();
          })
        );
        group(blockBtn());
        break;
      case 'out':
        group(
          button('Cancel request', 'secondary-button', async () => {
            const ok = await act(() => profile.api('removeFriend', { uid: person.uid }), 'Request cancelled.');
            if (ok) reload();
          })
        );
        group(blockBtn());
        break;
      case 'blocked':
        group(
          button('Unblock', 'button', async () => {
            const ok = await act(() => profile.api('unblock', { uid: person.uid }), `${who} unblocked.`);
            if (ok) reload();
          })
        );
        break;
      case 'self':
        break;
      case 'guest':
        group(button('Sign in to add friends', 'button', () => signInFlow()));
        break;
      default: {
        const request = button(person.canRequest ? 'Add friend' : 'Not accepting requests', 'button', async () => {
          const ok = await act(
            () => profile.api('request', { username: person.username }),
            out => (out.accepted ? 'You are now friends.' : 'Friend request sent.'),
            'request'
          );
          if (ok) reload();
        });
        request.disabled = !person.canRequest;
        group(request);
        group(blockBtn());
      }
    }
    return stack;
  }

  const structureKey = () => JSON.stringify([status, person, profile.state.username, profile.state.displayName, profile.avatar]);

  function emptyState(message, label, onClick) {
    const box = document.createElement('div');
    box.className = 'player-empty';
    box.appendChild(text('p', 'quest-empty', message));
    if (label) box.appendChild(button(label, 'secondary-button', onClick));
    return box;
  }

  function render() {
    const signedIn = profile.session.status === 'in' && !!profile.state.uid;
    const viewing = signedIn || !targetsSelf();
    setShown(note, !viewing && profile.session.status === 'out');
    setShown(content, viewing);
    setCoins($('wallet'), profile.state.coins);
    if (!viewing) return;
    const key = structureKey();
    if (built && key === builtKey && content.firstElementChild) return;
    builtKey = key;
    built = false;
    lookCanvas = null;
    content.replaceChildren();
    if (status === 'loading' && !profile.canView && (profile.session.status === 'unavailable' || profile.session.error)) {
      content.appendChild(emptyState('Could not load this profile.', 'Try again', () => window.location.reload()));
      return;
    }
    if (status === 'loading') {
      content.appendChild(text('p', 'quest-empty', 'Loading'));
      return;
    }
    if (status === 'setup') {
      content.appendChild(setupCard());
      return;
    }
    if (status === 'missing') {
      content.appendChild(emptyState("This profile isn't available.", 'Back', () => navigateBack(backTarget())));
      return;
    }
    if (status === 'error' || !person) {
      content.appendChild(emptyState('Could not load this profile.', 'Try again', () => {
        status = 'loading';
        render();
        load();
      }));
      return;
    }
    content.appendChild(heroCard());
    if (person.locked && person.relation !== 'blocked') content.appendChild(lockedNote());
    else if (person.relation !== 'blocked') {
      if (person.stats) content.appendChild(statsGrid());
      if (person.look) content.appendChild(lookCard());
      const hidden = privateNote();
      if (hidden) content.appendChild(hidden);
    }
    if (person.relation !== 'self') content.appendChild(actionsRow());
    built = true;
    if (!staggered && !reducedMotion()) {
      staggered = true;
      content.classList.add('stagger');
      setTimeout(() => content.classList.remove('stagger'), 900);
    }
  }

  $('note-signin').addEventListener('click', () => signInFlow());
  $('back-btn').addEventListener('click', () => navigateBack(backTarget()));

  let wasReady = false;
  profile.subscribe(() => {
    const ready = profile.canView && !profile.session.syncing;
    if (ready && !wasReady) load();
    else render();
    wasReady = ready;
  });

  onThemeChange(() => {
    palette = readPalette();
    if (person && person.look) {
      lookScene = createLookScene(person.look.equipped, isDark());
      drawLook();
    }
  });

  window.addEventListener('resize', drawLook);

  window.addEventListener('pageshow', event => {
    if (event.persisted) window.location.reload();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && profile.canView && status === 'ready') load();
  });

  document.querySelectorAll('.button, .secondary-button, .leave-button').forEach(el => {
    el.addEventListener('touchstart', () => el.classList.add('hover'), { passive: true });
    const remove = () => el.classList.remove('hover');
    el.addEventListener('touchend', remove, { passive: true });
    el.addEventListener('touchcancel', remove, { passive: true });
  });

  render();
});ms) => {
      const el = document.createElement('div');
      el.className = 'player-actions-group';
      items.forEach(item => el.appendChild(item));
      stack.appendChild(el);
    };
    const blockBtn = () =>
      button('Block', 'tertiary-button danger', confirmAction(`Block ${who}? They will be removed from your friends and won't be able to find you or send you requests.`, () => profile.api('block', { uid: person.uid }), `${who} blocked.`));

    switch (person.relation) {
      case 'friend': {
        const fav = button(person.favourite ? '★ Favourited' : '☆ Favourite', `secondary-button${person.favourite ? ' on' : ''}`, async () => {
          const next = !person.favourite;
          const ok = await act(() => profile.api('favourite', { uid: person.uid, on: next }), next ? `${who} added to favourites.` : `${who} removed from favourites.`);
          if (ok) reload();
        });
        fav.setAttribute('aria-pressed', String(!!person.favourite));
        group(button('Gift', 'button', () => openGift({ uid: person.uid, username: person.username }, reload)));
        group(fav, button('Unfriend', 'secondary-button', confirmAction(`Remove ${who} from your friends?`, () => profile.api('removeFriend', { uid: person.uid }), 'Friend removed.')));
        group(blockBtn());
        break;
      }
      case 'in':
        group(
          button('Accept', 'button', async () => {
            const ok = await act(() => profile.api('respond', { uid: person.uid, accept: true }), `You and ${who} are friends.`, 'claim');
            if (ok) reload();
          }),
          button('Decline', 'secondary-button', async () => {
            const ok = await act(() => profile.api('respond', { uid: person.uid, accept: false }));
            if (ok) reload();
          })
        );
        group(blockBtn());
        break;
      case 'out':
        group(
          button('Cancel request', 'secondary-button', async () => {
            const ok = await act(() => profile.api('removeFriend', { uid: person.uid }), 'Request cancelled.');
            if (ok) reload();
          })
        );
        group(blockBtn());
        break;
      case 'blocked':
        group(
          button('Unblock', 'button', async () => {
            const ok = await act(() => profile.api('unblock', { uid: person.uid }), `${who} unblocked.`);
            if (ok) reload();
          })
        );
        break;
      case 'self':
        break;
      case 'guest':
        group(button('Sign in to add friends', 'button', () => signInFlow()));
        break;
      default: {
        const request = button(person.canRequest ? 'Add friend' : 'Not accepting requests', 'button', async () => {
          const ok = await act(
            () => profile.api('request', { username: person.username }),
            out => (out.accepted ? 'You are now friends.' : 'Friend request sent.'),
            'request'
          );
          if (ok) reload();
        });
        request.disabled = !person.canRequest;
        group(request);
        group(blockBtn());
      }
    }
    return stack;
  }

  function switchRow(title, desc, on, onChange) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'setting-row';
    row.setAttribute('role', 'switch');
    row.setAttribute('aria-checked', String(on));
    const label = document.createElement('span');
    label.className = 'setting-text';
    label.append(text('span', 'setting-title', title), text('span', 'setting-desc', desc));
    const track = document.createElement('span');
    track.className = 'setting-switch';
    track.setAttribute('aria-hidden', 'true');
    row.append(label, track);
    row.addEventListener('click', () => {
      row.blur();
      const next = row.getAttribute('aria-checked') !== 'true';
      row.setAttribute('aria-checked', String(next));
      onChange(next);
    });
    return row;
  }

  function selectRow({ key, title, desc, labels }) {
    const row = document.createElement('label');
    row.className = 'setting-row';
    const label = document.createElement('span');
    label.className = 'setting-text';
    label.append(text('span', 'setting-title', title), text('span', 'setting-desc', desc));
    const select = document.createElement('select');
    select.className = 'setting-select';
    select.setAttribute('aria-label', title);
    Object.entries(labels).forEach(([value, name]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = name;
      select.appendChild(option);
    });
    select.value = profile.state.privacy[key];
    if (controls) controls.selects[key] = select;
    select.addEventListener('change', async () => {
      const ok = await queued(() => profile.api('setPrivacy', { [key]: select.value }), 'Saved.');
      if (!ok) select.value = profile.state.privacy[key];
    });
    row.append(label, select);
    return row;
  }

  function settingsCards() {
    const cards = [];
    controls = { selects: {}, searchable: null, board: null };
    const privacy = document.createElement('div');
    privacy.className = 'friend-card setting-card';
    privacy.appendChild(text('p', 'setting-heading', 'Privacy'));
    PRIVACY_ROWS.forEach(row => privacy.appendChild(selectRow(row)));
    controls.searchable = switchRow('Show me in search', 'Let players find you by name or username', profile.state.searchable, on => {
      queued(() => profile.api('setSearchable', { on }), 'Saved.').then(ok => ok || syncControls());
    });
    controls.board = switchRow('Show me on leaderboards', 'Your score appears with your first name and last initial', profile.state.publicBoard, on => {
      profile.setPublicBoard(on);
      showToast('Saved.');
    });
    privacy.append(controls.searchable, controls.board);
    cards.push(privacy);

    const blocked = document.createElement('div');
    blocked.className = 'friend-card setting-card';
    blocked.appendChild(text('p', 'setting-heading', 'Blocked players'));
    if (!social.blocked.length) blocked.appendChild(text('p', 'blocked-empty', "You haven't blocked anyone."));
    social.blocked.forEach(other => {
      const row = document.createElement('div');
      row.className = 'blocked-row';
      const names = document.createElement('div');
      names.className = 'friend-names';
      names.append(text('span', 'friend-handle', other.displayName || `@${other.username}`));
      if (other.displayName) names.appendChild(text('span', 'friend-sub', `@${other.username}`));
      const unblock = button('Unblock', 'secondary-button small', async () => {
        const ok = await act(() => profile.api('unblock', { uid: other.uid }), `@${other.username} unblocked.`);
        if (ok) reload();
      });
      row.append(makeAvatar({ uid: other.uid, username: other.username, photo: null }), names, unblock);
      blocked.appendChild(row);
    });
    cards.push(blocked);
    return cards;
  }

  function syncControls() {
    if (!controls) return;
    Object.entries(controls.selects).forEach(([key, select]) => {
      if (document.activeElement !== select && select.value !== profile.state.privacy[key]) select.value = profile.state.privacy[key];
    });
    controls.searchable.setAttribute('aria-checked', String(profile.state.searchable));
    controls.board.setAttribute('aria-checked', String(profile.state.publicBoard));
  }

  const structureKey = () => JSON.stringify([status, person, social.blocked, editing, profile.state.username, profile.state.displayName, profile.avatar]);

  function emptyState(message, label, onClick) {
    const box = document.createElement('div');
    box.className = 'player-empty';
    box.appendChild(text('p', 'quest-empty', message));
    if (label) box.appendChild(button(label, 'secondary-button', onClick));
    return box;
  }

  function render() {
    const signedIn = profile.session.status === 'in' && !!profile.state.uid;
    const viewing = signedIn || !targetsSelf();
    setShown(note, !viewing && profile.session.status === 'out');
    setShown(content, viewing);
    setCoins($('wallet'), profile.state.coins);
    if (!viewing) return;
    if (editing && built && status === 'ready' && content.firstElementChild) {
      swapTop();
      return;
    }
    const key = structureKey();
    if (built && key === builtKey && content.firstElementChild) {
      syncControls();
      return;
    }
    builtKey = key;
    controls = null;
    built = false;
    lookCanvas = null;
    content.replaceChildren();
    if (status === 'loading' && !profile.canView && (profile.session.status === 'unavailable' || profile.session.error)) {
      content.appendChild(emptyState('Could not load this profile.', 'Try again', () => window.location.reload()));
      return;
    }
    if (status === 'loading') {
      content.appendChild(text('p', 'quest-empty', 'Loading'));
      return;
    }
    if (status === 'setup') {
      content.appendChild(editorCard());
      return;
    }
    if (status === 'missing') {
      content.appendChild(emptyState("This profile isn't available.", 'Back', () => navigateBack(backTarget())));
      return;
    }
    if (status === 'error' || !person) {
      content.appendChild(emptyState('Could not load this profile.', 'Try again', () => {
        status = 'loading';
        render();
        load();
      }));
      return;
    }
    content.appendChild(topCard());
    if (person.locked && person.relation !== 'blocked') content.appendChild(lockedNote());
    else if (person.relation !== 'blocked') {
      if (person.stats) content.appendChild(statsGrid());
      if (person.look) content.appendChild(lookCard());
      const hidden = privateNote();
      if (hidden) content.appendChild(hidden);
    }
    if (person.relation !== 'self') content.appendChild(actionsRow());
    else settingsCards().forEach(card => content.appendChild(card));
    built = true;
    if (!staggered && !reducedMotion()) {
      staggered = true;
      content.classList.add('stagger');
      setTimeout(() => content.classList.remove('stagger'), 900);
    }
  }

  $('note-signin').addEventListener('click', () => signInFlow());
  $('back-btn').addEventListener('click', () => navigateBack(backTarget()));

  let wasReady = false;
  profile.subscribe(() => {
    const ready = profile.canView && !profile.session.syncing;
    if (ready && !wasReady) load();
    else render();
    wasReady = ready;
  });

  onThemeChange(() => {
    palette = readPalette();
    if (person && person.look) {
      lookScene = createLookScene(person.look.equipped, isDark());
      drawLook();
    }
  });

  window.addEventListener('resize', drawLook);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && profile.canView && status === 'ready') load();
  });

  document.querySelectorAll('.button, .secondary-button, .leave-button').forEach(el => {
    el.addEventListener('touchstart', () => el.classList.add('hover'), { passive: true });
    const remove = () => el.classList.remove('hover');
    el.addEventListener('touchend', remove, { passive: true });
    el.addEventListener('touchcancel', remove, { passive: true });
  });

  render();
});