import { GAME } from '../game/config.js';
import { navigateTo } from '../core/transition.js';
import { matchGround } from './footer-contrast.js';

const SEMVER = /^\d+\.\d+\.\d+$/;
const PLATFORM_RELEASE = 'https://github.com/gabriellongshaw/arcade-platform/releases/tag/v';

let pending = null;

async function read(path, pick) {
  try {
    const res = await fetch(new URL(path, import.meta.url), { cache: 'no-cache' });
    if (!res.ok) return null;
    const version = pick(await res.json());
    return SEMVER.test(version) ? version : null;
  } catch {
    return null;
  }
}

function loadVersions() {
  if (!pending) {
    pending = Promise.all([
      read('../../../version.json', data => data.version),
      read('../../../platform.lock.json', data => data.platform.version)
    ]);
  }
  return pending;
}

function gameLink(text, className, href) {
  const el = document.createElement(href ? 'a' : 'span');
  el.className = className;
  el.textContent = text;
  if (href) {
    el.href = href;
    el.addEventListener('click', event => {
      event.preventDefault();
      navigateTo(href);
    });
  }
  return el;
}

function platformLink(version, className) {
  const el = document.createElement('a');
  el.className = className;
  el.textContent = `Platform v${version}`;
  el.href = `${PLATFORM_RELEASE}${version}`;
  el.target = '_blank';
  el.rel = 'noopener';
  return el;
}

export async function mountVersion(parent, { href = '', inline = false } = {}) {
  if (!parent) return;
  if (inline) matchGround(parent);
  const [version, platform] = await loadVersions();
  if (!version || parent.querySelector('.version-tag')) return;
  if (inline) {
    const parts = parent.querySelectorAll('p');
    const last = parts[parts.length - 1] || parent;
    last.append(' \u00b7 ', gameLink(`v${version}`, 'credits-link version-tag', href));
    if (platform) {
      const line = document.createElement('p');
      line.appendChild(platformLink(platform, 'credits-link'));
      parent.appendChild(line);
    }
    return;
  }
  const tag = document.createElement('div');
  tag.className = 'version-tag';
  tag.appendChild(gameLink(`${GAME.name} v${version}`, 'version-link', href));
  if (platform) tag.append(' \u00b7 ', platformLink(platform, 'version-link'));
  parent.appendChild(tag);
}
