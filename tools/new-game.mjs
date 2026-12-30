import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = n => (args.includes(`--${n}`) ? resolve(args[args.indexOf(`--${n}`) + 1]) : null);
const [id, name] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const from = opt('from');
if (!/^[a-z][a-z0-9]{1,15}$/.test(id || '') || !name || !from) {
  console.error('Usage: node tools/new-game.mjs <id> "<Name>" --from <reference game repo> [--launcher <dir>] [--out <dir>]\nThe id is lowercase letters and digits and becomes the prefix of its Firestore collections.');
  process.exit(1);
}
const PLATFORM = fileURLToPath(new URL('../', import.meta.url));
const registryFile = join(PLATFORM, 'registry.json');
const registry = JSON.parse(readFileSync(registryFile, 'utf8'));
if (registry.games.some(g => g.id === id)) {
  console.error(`"${id}" is already in registry.json.`);
  process.exit(1);
}
const out = opt('out') || resolve(from, '..', id);
if (existsSync(out)) {
  console.error(`${out} already exists.`);
  process.exit(1);
}

if (!existsSync(join(from, 'platform.lock.json'))) {
  console.error(`${from} has no platform files yet. Run \`npm run platform\` there first (platform files are fetched, not committed).`);
  process.exit(1);
}
const lock = JSON.parse(readFileSync(join(from, 'platform.lock.json'), 'utf8'));
const refId = readFileSync(join(from, 'assets/js/game/config.js'), 'utf8').match(/id: '([a-z0-9]+)'/)[1];
const refName = readFileSync(join(from, 'assets/js/game/config.js'), 'utf8').match(/\n  name: '([^']+)'/)[1];
const managed = new Set(Object.keys(lock.files));
const skip = new Set(['node_modules', '.git', 'platform.lock.json', 'package-lock.json', 'manifest.json', 'sw.js', 'version.json', 'player-notes.json', 'release-titles.json', 'README.md', 'DEVELOPMENT.md', '.github', 'package.json', 'guide']);

const copy = (dir, base = '') => {
  for (const e of readdirSync(join(from, dir), { withFileTypes: true })) {
    const rel = join(dir, e.name).replace(/^\.\//, '');
    if (skip.has(e.name) && !dir.replace('.', '')) continue;
    if (e.isDirectory()) copy(rel);
    else if (!managed.has(rel)) {
      mkdirSync(join(out, dir), { recursive: true });
      let data = readFileSync(join(from, rel));
      if (/\.(js|mjs|html|css|json|md)$/.test(rel)) {
        data = String(data).replace(new RegExp(`\\b${refId}(Profiles|Board|Weeks|Gifts|Polls|Announcements|-)`, 'g'), `${id}$1`).replace(new RegExp(`'${refId}'`, 'g'), `'${id}'`).replace(new RegExp(`data-game="${refId}"`, 'g'), `data-game="${id}"`).replace(new RegExp(`\\b${refName}\\b`, 'g'), name);
      }
      writeFileSync(join(out, rel), data);
    }
  }
};
mkdirSync(out, { recursive: true });
copy('.');
writeFileSync(join(out, 'README.md'), `# ${name}\n\nA game in the arcade. See DEVELOPMENT.md.`);
writeFileSync(join(out, 'DEVELOPMENT.md'), `# Developing ${name}\n\nStarted from ${refName}. Replace the gameplay, items, art and API rules; the accounts, friends, polls, announcements, settings and styling come from the platform.\n\n- \`npm install\`, \`npm start\` to run, \`npm test\` to check.\n- Set \`firebase\`-related values only in the platform's \`assets/js/core/cloud.js\`. Set this game's name, colours, copy and API address in \`assets/js/game/config.js\`.\n- Deploy \`api/game.js\` as its own Vercel project with the shared project's \`FIREBASE_SERVICE_ACCOUNT\`, then put its URL in \`apiUrl\` in the config.\n- Update the platform with \`npm run platform\`.`);

const cfgFile = join(out, 'assets/js/game/config.js');
let cfg = readFileSync(cfgFile, 'utf8');
cfg = cfg.replace(/guide: true/, 'guide: false');
cfg = cfg.replace(/gabriellongshaw\/[A-Za-z0-9-]+'/, `gabriellongshaw/${name.replace(/\s+/g, '-').toLowerCase()}'`).replace(/apiUrl: '[^']*'/, `apiUrl: 'https://${id}-api.vercel.app/api/game'`).replace(/siteUrl: '[^']*'/, `siteUrl: 'https://www.gabriellongshaw.co.uk/projects/${name.replace(/\s+/g, '-').toLowerCase()}/'`);
writeFileSync(cfgFile, cfg);

execFileSync(process.execPath, [join(PLATFORM, 'tools/sync.mjs'), out, '--deploy', ...(lock.platform.ref ? ['--ref', lock.platform.ref] : []), ...(lock.platform.source ? ['--source', lock.platform.source] : [])], { stdio: 'inherit' });

registry.games.push({ id, name, repo: `gabriellongshaw/${name.replace(/\s+/g, '-').toLowerCase()}`, url: `https://www.gabriellongshaw.co.uk/projects/${name.replace(/\s+/g, '-').toLowerCase()}/`, apiUrl: `https://${id}-api.vercel.app/api/game`, firestore: {} });
writeFileSync(registryFile, JSON.stringify(registry, null, 2));

const launcher = opt('launcher');
if (launcher) {
  const file = join(launcher, 'games.json');
  const list = JSON.parse(readFileSync(file, 'utf8'));
  list.games.push({ id, name, tagline: 'A new game.', url: registry.games.at(-1).url, accent: '#7c5cff', strong: '#5b3fd6', light: '#f6f3ff', dark: '#100d1f', icon: `assets/images/games/${id}.svg` });
  writeFileSync(file, JSON.stringify(list, null, 2));
  console.log(`Added to ${file}. Put an icon at ${join(launcher, `assets/images/games/${id}.svg`)}.`);
}
console.log(`\nCreated ${out}\nNext: replace the gameplay, then regenerate the Firestore rules (npm run rules) if it reads anything directly.`);