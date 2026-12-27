import { GAME } from '../game/config.js';
import { navigateTo } from '../core/transition.js';
import { matchGround } from './footer-contrast.js';

const SEMVER = /^\d+\.\d+\.\d+$/;
const release = (repo, version) => `https://github.com/${repo}/releases/tag/v${version}`;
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

function versionLink(text, href, internal) {
  const el = document.createElement('a');
  el.className = 'version-link';
  el.textContent = text;
  el.href = href;
  if (internal) {
    el.addEventListener('click', event => {
      event.preventDefault();
      navigateTo(href);
    });
  } else {
    el.target = '_blank';
    el.rel = 'noopener';
  }
  return el;
}

export async function mountVersion(parent, { href = '', inline = false } = {}) {
  if (!parent) return;
  if (inline) matchGround(parent);
  const [version, platform] = await loadVersions();
  if (!version || parent.querySelector('.version-tag')) return;
  const tag = document.createElement('div');
  tag.className = 'version-tag';
  tag.appendChild(versionLink(`${GAME.name} v${version}`, href || release(GAME.release.repo, version), Boolean(href)));
  if (platform) tag.append(' \u00b7 ', versionLink(`Platform v${platform}`, `${PLATFORM_RELEASE}${platform}`));
  parent.appendChild(tag);
}
