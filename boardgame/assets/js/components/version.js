let pending = null;

const read = async name => {
  const res = await fetch(new URL(`../../../${name}`, import.meta.url), { cache: 'no-cache' });
  return res.ok ? res.json() : null;
};

function loadVersion() {
  if (!pending) {
    pending = Promise.all([read('version.json'), read('release.json')])
      .then(([data, release]) => (data && /^\d+\.\d+\.\d+$/.test(data.version) && release ? { version: data.version, name: release.name, repo: release.repo } : null))
      .catch(() => null);
  }
  return pending;
}

export async function mountVersion(parent, { inline = false } = {}) {
  if (!parent) return;
  const info = await loadVersion();
  if (!info || parent.querySelector('.version-tag')) return;
  const { version, name, repo } = info;
  if (inline) {
    const el = document.createElement('a');
    el.className = 'credits-link version-tag';
    el.textContent = `v${version}`;
    el.href = `https://github.com/${repo}/releases/tag/v${version}`;
    el.target = '_blank';
    el.rel = 'noopener';
    const parts = parent.querySelectorAll('p');
    const last = parts[parts.length - 1] || parent;
    last.append(' · ', el);
    return;
  }
  const el = document.createElement('span');
  el.className = 'version-tag';
  el.textContent = `${name} v${version}`;
  parent.appendChild(el);
}