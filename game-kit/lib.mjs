import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export const sha = data => createHash('sha256').update(data).digest('hex');

export function walk(dir, base = dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full, base, out);
    else out.push(relative(base, full).split(sep).join('/'));
  }
  return out.sort();
}

export const releaseVersion = (ref, fallback) => (/^v\d+\.\d+\.\d+$/.test(ref || '') ? ref.slice(1) : fallback);

export const CONFIG_PATH = 'assets/js/game/config.js';
export const CLOUD_PATH = 'assets/js/core/cloud.js';

export async function loadConfig(root) {
  const file = join(root, CONFIG_PATH);
  if (!existsSync(file)) throw new Error(`${CONFIG_PATH} not found in ${root}. Is this a game repository?`);
  const { GAME } = await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
  return GAME;
}

const lookup = (game, view, path) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), { ...game, ...view });

export function render(source, game, view, partial, where = 'template') {
  let out = source.replace(/\{\{#if ([\w.]+)\}\}\n?([\s\S]*?)\{\{\/if\}\}\n?/g, (_, path, body) => (lookup(game, view, path) ? body : ''));
  out = out.replace(/\{\{include ([\w-]+)\}\}/g, (_, name) => render(partial(name), game, view, partial, `partial ${name}`));
  return out.replace(/\{\{([\w.]+)\}\}/g, (_, path) => {
    const value = lookup(game, view, path);
    if (value == null) throw new Error(`${where}: no value for {{${path}}}`);
    return String(value);
  });
}

export function contentSecurityPolicy(game, { play = false } = {}) {
  const extra = play && game.csp && game.csp.play ? game.csp.play : {};
  const j = (...parts) => parts.filter(Boolean).join(' ');
  return [
    "default-src 'self'",
    `script-src ${j("'self'", extra.script, 'https://www.gstatic.com', 'https://apis.google.com')}`,
    `connect-src ${j("'self'", 'https://*.googleapis.com', 'https://*.firebaseapp.com', game.firestore && 'https://*.firebaseio.com', 'https://*.vercel.app', extra.connect)}`,
    "img-src 'self' data: https:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    `frame-src ${j("'self'", 'https://*.firebaseapp.com', 'https://accounts.google.com', extra.frame)}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "manifest-src 'self'"
  ].join('; ');
}

const CSP_META = /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")([^"]*)(")/i;

export function withCsp(html, game, page) {
  if (page === '404.html') return html;
  const play = (game.csp && game.csp.playPages || []).includes(page);
  return html.replace(CSP_META, (_, a, __, c) => `${a}${contentSecurityPolicy(game, { play })}${c}`);
}

export function withGameCss(html, page, hasGameCss) {
  const href = `${'../'.repeat(page.split('/').length - 1)}assets/css/game.css`;
  const tag = `<link rel="stylesheet" href="${href}">`;
  const without = html.replace(/[ \t]*<link rel="stylesheet" href="(?:\.\.\/)*assets\/css\/game\.css">\n?/g, '');
  if (!hasGameCss) return without;
  return without.replace(/(\n?)([ \t]*)<\/head>/i, (_, nl, ind) => `\n${ind}  ${tag}\n${ind}</head>`);
}

export function manifestFor(game) {
  return `${JSON.stringify({
    id: './',
    name: game.name,
    short_name: game.name,
    description: game.manifestDescription,
    lang: 'en-GB',
    start_url: './',
    scope: './',
    display: 'standalone',
    ...(game.orientation ? { orientation: game.orientation } : {}),
    background_color: game.theme.dark,
    theme_color: game.theme.accent,
    categories: ['games'],
    icons: [
      { src: 'assets/images/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'assets/images/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'assets/images/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: 'assets/images/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: 'assets/images/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
    ]
  }, null, 2)}`;
}

const SKIP_DIRS = new Set(['api', 'server', 'tests', 'scripts', 'partials', '.github']);
const SKIP_FILES = new Set(['sw.js', 'version.json', 'package.json', 'package-lock.json', '404.html', 'platform.lock.json', 'platform.json', 'vercel.json', 'README.md', 'DEVELOPMENT.md', 'player-notes.json', 'release-titles.json']);
const CACHEABLE = new Set(['.html', '.css', '.js', '.json', '.svg', '.png', '.ttf', '.woff2', '.mp3', '.ogg', '.wav', '.glb', '.gltf', '.webp', '.jpg', '.jpeg']);

export function precache(root) {
  const files = walk(root)
    .filter(f => !f.split('/').some((p, i, a) => i < a.length - 1 && SKIP_DIRS.has(p)))
    .filter(f => !SKIP_FILES.has(f) && !f.startsWith('.') && CACHEABLE.has(f.slice(f.lastIndexOf('.')).toLowerCase()))
    .sort();
  const hash = createHash('sha256');
  for (const f of files) hash.update(f).update('\0').update(readFileSync(join(root, f))).update('\0');
  return { version: hash.digest('hex').slice(0, 12), files };
}

export const SW_BLOCK = /const CACHE_VERSION = '[^']*';\nconst PRECACHE = \[[\s\S]*?\n\];/;

export function withPrecache(sw, built) {
  if (!SW_BLOCK.test(sw)) throw new Error('sw.js is missing the CACHE_VERSION and PRECACHE block');
  return sw.replace(SW_BLOCK, () => `const CACHE_VERSION = '${built.version}';\nconst PRECACHE = ${JSON.stringify(built.files, null, 2)};`);
}