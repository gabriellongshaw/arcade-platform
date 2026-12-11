const CACHE_VERSION = '11723c4833a3';
const PRECACHE = [
  "announcements/index.html",
  "assets/css/animations.css",
  "assets/css/components/account.css",
  "assets/css/components/announcements.css",
  "assets/css/components/board.css",
  "assets/css/components/buttons.css",
  "assets/css/components/controls.css",
  "assets/css/components/friends.css",
  "assets/css/components/hud.css",
  "assets/css/components/legal.css",
  "assets/css/components/modal.css",
  "assets/css/components/mode.css",
  "assets/css/components/player.css",
  "assets/css/components/polls.css",
  "assets/css/components/screens.css",
  "assets/css/components/settings.css",
  "assets/css/components/shop.css",
  "assets/css/components/view.css",
  "assets/css/fonts.css",
  "assets/css/main.css",
  "assets/css/responsive.css",
  "assets/css/variables.css",
  "assets/fonts/ProductSans-Regular.ttf",
  "assets/images/apple-touch-icon.png",
  "assets/images/icon-192.png",
  "assets/images/icon-512.png",
  "assets/images/icon-maskable-192.png",
  "assets/images/icon-maskable-512.png",
  "assets/images/icon-maskable.svg",
  "assets/images/icon.svg",
  "assets/images/preview.png",
  "assets/js/components/account.js",
  "assets/js/components/avatar.js",
  "assets/js/components/characters/fit.js",
  "assets/js/components/characters/helpers.js",
  "assets/js/components/characters/index.js",
  "assets/js/components/characters/rigs/alien.js",
  "assets/js/components/characters/rigs/astronaut.js",
  "assets/js/components/characters/rigs/bear.js",
  "assets/js/components/characters/rigs/bot.js",
  "assets/js/components/characters/rigs/bunny.js",
  "assets/js/components/characters/rigs/cat.js",
  "assets/js/components/characters/rigs/chick.js",
  "assets/js/components/characters/rigs/cow.js",
  "assets/js/components/characters/rigs/cyclops.js",
  "assets/js/components/characters/rigs/dino.js",
  "assets/js/components/characters/rigs/duck.js",
  "assets/js/components/characters/rigs/fox.js",
  "assets/js/components/characters/rigs/frog.js",
  "assets/js/components/characters/rigs/ghost.js",
  "assets/js/components/characters/rigs/koala.js",
  "assets/js/components/characters/rigs/mouse.js",
  "assets/js/components/characters/rigs/ninja.js",
  "assets/js/components/characters/rigs/owl.js",
  "assets/js/components/characters/rigs/panda.js",
  "assets/js/components/characters/rigs/penguin.js",
  "assets/js/components/characters/rigs/pig.js",
  "assets/js/components/characters/rigs/pumpkin.js",
  "assets/js/components/characters/rigs/raccoon.js",
  "assets/js/components/characters/rigs/slime.js",
  "assets/js/components/characters/rigs/snowman.js",
  "assets/js/components/characters/rigs/tiger.js",
  "assets/js/components/characters/rigs/turtle.js",
  "assets/js/components/characters/traits.js",
  "assets/js/components/controls-ui.js",
  "assets/js/components/game.js",
  "assets/js/components/gift.js",
  "assets/js/components/hats/food.js",
  "assets/js/components/hats/gadgets.js",
  "assets/js/components/hats/headwear.js",
  "assets/js/components/hats/index.js",
  "assets/js/components/hats/nature.js",
  "assets/js/components/hats/regal.js",
  "assets/js/components/hats/spec.js",
  "assets/js/components/lanes.js",
  "assets/js/components/listtools.js",
  "assets/js/components/modepreview.js",
  "assets/js/components/obstacles.js",
  "assets/js/components/particles.js",
  "assets/js/components/perspective.js",
  "assets/js/components/pickups.js",
  "assets/js/components/powerhud.js",
  "assets/js/components/preview.js",
  "assets/js/components/roadside.js",
  "assets/js/components/runner.js",
  "assets/js/components/runnerback/blob.js",
  "assets/js/components/runnerback/body.js",
  "assets/js/components/runnerback/colors.js",
  "assets/js/components/runnerback/helpers.js",
  "assets/js/components/runnerback/index.js",
  "assets/js/components/runnerback/limbs.js",
  "assets/js/components/runnerback/slide.js",
  "assets/js/components/runnerback/specs/alien.js",
  "assets/js/components/runnerback/specs/astronaut.js",
  "assets/js/components/runnerback/specs/bear.js",
  "assets/js/components/runnerback/specs/bot.js",
  "assets/js/components/runnerback/specs/bunny.js",
  "assets/js/components/runnerback/specs/cat.js",
  "assets/js/components/runnerback/specs/chick.js",
  "assets/js/components/runnerback/specs/cow.js",
  "assets/js/components/runnerback/specs/cyclops.js",
  "assets/js/components/runnerback/specs/dino.js",
  "assets/js/components/runnerback/specs/duck.js",
  "assets/js/components/runnerback/specs/fox.js",
  "assets/js/components/runnerback/specs/frog.js",
  "assets/js/components/runnerback/specs/ghost.js",
  "assets/js/components/runnerback/specs/koala.js",
  "assets/js/components/runnerback/specs/mouse.js",
  "assets/js/components/runnerback/specs/ninja.js",
  "assets/js/components/runnerback/specs/owl.js",
  "assets/js/components/runnerback/specs/panda.js",
  "assets/js/components/runnerback/specs/penguin.js",
  "assets/js/components/runnerback/specs/pig.js",
  "assets/js/components/runnerback/specs/pumpkin.js",
  "assets/js/components/runnerback/specs/raccoon.js",
  "assets/js/components/runnerback/specs/slime.js",
  "assets/js/components/runnerback/specs/snowman.js",
  "assets/js/components/runnerback/specs/tiger.js",
  "assets/js/components/runnerback/specs/turtle.js",
  "assets/js/components/runstats.js",
  "assets/js/components/settings-rows.js",
  "assets/js/components/sound.js",
  "assets/js/components/stage.js",
  "assets/js/components/textures.js",
  "assets/js/components/thirdperson.js",
  "assets/js/components/ui.js",
  "assets/js/components/version.js",
  "assets/js/components/world.js",
  "assets/js/core/achievements.js",
  "assets/js/core/ads.js",
  "assets/js/core/audio.js",
  "assets/js/core/controls.js",
  "assets/js/core/cosmetics.js",
  "assets/js/core/difficulty.js",
  "assets/js/core/dom.js",
  "assets/js/core/firebase.js",
  "assets/js/core/graphics.js",
  "assets/js/core/leaderboard.js",
  "assets/js/core/mode.js",
  "assets/js/core/motion.js",
  "assets/js/core/music.js",
  "assets/js/core/powericons.js",
  "assets/js/core/powerups.js",
  "assets/js/core/privacy.js",
  "assets/js/core/profile.js",
  "assets/js/core/pwa.js",
  "assets/js/core/quests.js",
  "assets/js/core/scrolltabs.js",
  "assets/js/core/shell.js",
  "assets/js/core/streak.js",
  "assets/js/core/theme.js",
  "assets/js/core/transition.js",
  "assets/js/core/utils.js",
  "assets/js/core/worlds.js",
  "assets/js/pages/announcements.js",
  "assets/js/pages/friends.js",
  "assets/js/pages/game.js",
  "assets/js/pages/home.js",
  "assets/js/pages/leaderboard.js",
  "assets/js/pages/mode.js",
  "assets/js/pages/player.js",
  "assets/js/pages/polls.js",
  "assets/js/pages/quests.js",
  "assets/js/pages/settings.js",
  "assets/js/pages/shop.js",
  "friends/index.html",
  "guide/index.html",
  "index.html",
  "leaderboard/index.html",
  "manifest.json",
  "mode/index.html",
  "play/index.html",
  "polls/index.html",
  "privacy/index.html",
  "profile/index.html",
  "quests/index.html",
  "settings/index.html",
  "shell.html",
  "shop/index.html"
];

const PREFIX = '{{id}}-';
const CACHE = PREFIX + CACHE_VERSION;
const HEALED = PREFIX + 'healed-2';
let takingOver = false;
const SCOPE = self.registration.scope;
const NAV_TIMEOUT = 4000;

const urlFor = path => new URL(path, SCOPE).href;

function keyFor(url) {
  const u = new URL(url);
  u.search = '';
  u.hash = '';
  if (u.pathname.endsWith('/')) u.pathname += 'index.html';
  return u.href;
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache =>
      Promise.all(PRECACHE.map(path => fetch(new Request(urlFor(path), { cache: 'reload' })).then(res => {
        if (!res.ok) throw new Error(`precache ${path}: ${res.status}`);
        return cache.put(keyFor(urlFor(path)), res);
      })).concat(fetch(urlFor('version.json'), { cache: 'reload' }).then(res => res.ok && cache.put(urlFor('version.json'), res)).catch(() => {})))
    ).then(() => caches.has(HEALED)).then(healed => {
      if (!healed || !self.registration.active) {
        takingOver = !!self.registration.active;
        return self.skipWaiting();
      }
    })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(async keys => {
      const first = !keys.includes(HEALED);
      const old = keys.filter(key => key.startsWith(PREFIX) && key !== CACHE && key !== HEALED);
      await Promise.all(old.map(key => caches.delete(key)));
      if (first) await caches.open(HEALED);
      await self.clients.claim();
      if (first && (takingOver || old.length)) {
        const windows = await self.clients.matchAll({ type: 'window' });
        windows.filter(client => client.frameType !== 'nested').forEach(client => client.navigate(client.url).catch(() => {}));
      }
    })
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data && event.data.type === 'VERSION' && event.source) event.source.postMessage({ type: 'VERSION', version: CACHE_VERSION });
});

const cacheable = res => res && res.ok && res.type === 'basic';

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  const key = keyFor(request.url);
  try {
    const res = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NAV_TIMEOUT))
    ]);
    if (cacheable(res)) cache.put(key, res.clone());
    return res;
  } catch {
    return (await cache.match(key)) || (await cache.match(keyFor(urlFor('index.html')))) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(keyFor(request.url));
  if (hit) return hit;
  const res = await fetch(request);
  if (cacheable(res)) cache.put(keyFor(request.url), res.clone());
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request.url);
  const fresh = fetch(request).then(res => {
    if (cacheable(res)) cache.put(request.url, res.clone());
    return res;
  });
  if (hit) {
    fresh.catch(() => {});
    return hit;
  }
  return fresh.catch(() => new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !request.url.startsWith(SCOPE)) return;
  if (url.pathname.includes('/api/')) return;
  if (url.pathname.endsWith('/version.json')) {
    event.respondWith(staleWhileRevalidate(request));
  } else if (request.mode === 'navigate' || request.destination === 'document' || request.destination === 'iframe') {
    event.respondWith(networkFirst(request));
  } else {
    event.respondWith(cacheFirst(request));
  }
});