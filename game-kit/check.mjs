import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CONFIG_PATH, loadConfig, manifestFor, precache, sha, walk as listFiles, withCsp, withGameCss, withPrecache } from './lib.mjs';

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function exportsOf(file, seen = new Set()) {
  if (seen.has(file) || !existsSync(file)) return new Set();
  seen.add(file);
  const text = readFileSync(file, 'utf8');
  const names = new Set();
  for (const m of text.matchAll(/export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+([\w$]+)/g)) names.add(m[1]);
  for (const m of text.matchAll(/export\s*\{([^}]*)\}(?:\s*from\s*['"]([^'"]+)['"])?/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop();
      if (name) names.add(name);
    }
  }
  for (const m of text.matchAll(/export\s*\*\s*from\s*['"]([^'"]+)['"]/g)) for (const n of exportsOf(resolve(dirname(file), m[1]), seen)) names.add(n);
  if (/export\s+default\b/.test(text)) names.add('default');
  return names;
}

export function checkStatic(out) {
  const problems = [];
  const files = walk(out).filter(f => !/[\\/](node_modules|\.git|\.github|partials)[\\/]/.test(f));
  const missing = (from, spec) => {
    const clean = spec.split('#')[0].split('?')[0];
    if (!clean) return;
    const target = clean.endsWith('/') ? join(resolve(dirname(from), clean), 'index.html') : resolve(dirname(from), clean);
    if (!existsSync(target)) problems.push(`${relative(out, from)}: "${spec}" does not exist`);
  };
  for (const f of files) {
    const text = f.endsWith('.js') || f.endsWith('.mjs') || f.endsWith('.html') || f.endsWith('.css') ? readFileSync(f, 'utf8') : '';
    if (f.endsWith('.js') || f.endsWith('.mjs')) {
      for (const m of text.matchAll(/(?:import|export)\s[^'"`;]*?from\s*['"](\.[^'"]+)['"]/g)) missing(f, m[1]);
      for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"](\.[^'"]+)['"]/g)) {
        const target = resolve(dirname(f), m[2]);
        if (!existsSync(target)) continue;
        const have = exportsOf(target);
        for (const part of m[1].split(',')) {
          const name = part.trim().split(/\s+as\s+/)[0];
          if (name && !have.has(name)) problems.push(`${relative(out, f)}: "${m[2]}" does not export ${name}`);
        }
      }
      for (const m of text.matchAll(/import\s*\(\s*['"](\.[^'"]+)['"]/g)) missing(f, m[1]);
      for (const m of text.matchAll(/import\s*['"](\.[^'"]+)['"]/g)) missing(f, m[1]);
      const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
      if (r.status !== 0) problems.push(`${relative(out, f)}: syntax error\n${r.stderr}`);
    } else if (f.endsWith('.html')) {
      if (/\{\{|\}\}/.test(text)) problems.push(`${relative(out, f)}: unrendered template token`);
      for (const m of text.matchAll(/(?:href|src)="([^"#:]+?)"/g)) if (!/^(?:https?:|data:|mailto:|\/\/)/.test(m[1])) missing(f, m[1]);
    } else if (f.endsWith('.css')) {
      for (const m of text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) if (!/^(?:https?:|data:)/.test(m[1])) missing(f, m[1]);
    }
  }
  return problems;
}

export async function checkRepo(root) {
  const problems = [];
  const read = rel => readFileSync(join(root, rel), 'utf8');
  let game;
  try {
    game = await loadConfig(root);
  } catch (e) {
    return [e.message];
  }

  const lockFile = join(root, 'platform.lock.json');
  if (!existsSync(lockFile)) problems.push('platform.lock.json is missing. Run `npm run platform` to sync the platform.');
  else {
    const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
    const ejected = new Set(game.ejected || []);
    for (const [rel, hash] of Object.entries(lock.files || {})) {
      if (ejected.has(rel)) continue;
      if (!existsSync(join(root, rel))) problems.push(`${rel}: synced from the platform but missing. Run \`npm run platform\`.`);
      else if (sha(readFileSync(join(root, rel))) !== hash) problems.push(`${rel}: edited locally but owned by the platform. Change it in the platform repo, or add it to "ejected" in ${CONFIG_PATH} to make it this game's own.`);
    }
    for (const rel of ejected) if (!(rel in (lock.files || {})) && !existsSync(join(root, rel))) problems.push(`ejected "${rel}" does not exist.`);
  }

  const manifest = existsSync(join(root, 'manifest.json')) ? read('manifest.json') : '';
  if (manifest !== manifestFor(game)) problems.push('manifest.json does not match the game config. Run `npm run platform`.');

  const hasGameCss = existsSync(join(root, 'assets/css/game.css'));
  for (const rel of listFiles(root).filter(f => f.endsWith('.html') && !f.startsWith('partials/') && !f.startsWith('.'))) {
    const html = read(rel);
    if (withGameCss(withCsp(html, game, rel), rel, hasGameCss) !== html) problems.push(`${rel}: Content-Security-Policy or game.css link is out of date. Run \`npm run platform\`.`);
  }

  if (existsSync(join(root, 'sw.js'))) {
    const sw = read('sw.js');
    if (withPrecache(sw, precache(root)) !== sw) problems.push('sw.js precache is out of date. Run `npm run sw`.');
  } else problems.push('sw.js is missing.');

  problems.push(...checkStatic(root));
  return problems;
}

// A site that shares only part of the platform (a board game) has no game config.
// Check what it does have: the fetched files are untouched, every file the pages,
// scripts, manifest and service worker point at exists, and the release files are valid.
export function checkSite(root) {
  const problems = [];
  const lockFile = join(root, 'platform.lock.json');
  if (!existsSync(lockFile)) problems.push('platform.lock.json is missing. Run `npm run platform` to fetch the platform.');
  else {
    for (const [rel, hash] of Object.entries(JSON.parse(readFileSync(lockFile, 'utf8')).files || {})) {
      if (!existsSync(join(root, rel))) problems.push(`${rel}: fetched from the platform but missing. Run \`npm run platform\`.`);
      else if (sha(readFileSync(join(root, rel))) !== hash) problems.push(`${rel}: edited locally but owned by the platform. Change it in the platform repo instead.`);
    }
  }
  const json = rel => {
    try {
      return JSON.parse(readFileSync(join(root, rel), 'utf8'));
    } catch {
      problems.push(`${rel} is missing or not valid JSON.`);
      return null;
    }
  };
  const release = json('release.json');
  if (release && !(release.name && /^[\w.-]+\/[\w.-]+$/.test(release.repo || ''))) problems.push('release.json needs a name and a repo like "owner/name".');
  const version = json('version.json');
  if (version && !/^\d+\.\d+\.\d+$/.test(version.version || '')) problems.push('version.json needs a version like 1.2.3.');
  const manifest = json('manifest.json');
  for (const icon of (manifest && manifest.icons) || []) if (!existsSync(join(root, icon.src))) problems.push(`manifest.json: ${icon.src} not found`);
  if (existsSync(join(root, 'service-worker.js'))) {
    const sw = readFileSync(join(root, 'service-worker.js'), 'utf8');
    const list = /const STATIC = \[([\s\S]*?)\];/.exec(sw);
    for (const m of list ? list[1].matchAll(/'(\/[^']*)'/g) : []) {
      const rel = m[1].slice(1);
      const target = join(root, rel);
      if (rel && !existsSync(rel.endsWith('/') ? join(target, 'index.html') : target)) problems.push(`service-worker.js: ${m[1]} is cached but does not exist`);
    }
  }
  problems.push(...checkStatic(root));
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(process.argv[2] || '.');
  const problems = existsSync(join(root, CONFIG_PATH)) ? await checkRepo(root) : checkSite(root);
  console.log(problems.length ? `${problems.length} problem(s)` : 'check: ok');
  for (const p of problems) console.log(`  ${p}`);
  process.exit(problems.length ? 1 : 0);
}