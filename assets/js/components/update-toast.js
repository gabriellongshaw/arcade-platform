let toast = null;

const LATER = 'update-later';
const GAP = 15000;
const EVERY = 60000;

const postponed = (value) => {
  try {
    if (value === undefined) return sessionStorage.getItem(LATER) === '1';
    if (value) sessionStorage.setItem(LATER, '1');
    else sessionStorage.removeItem(LATER);
  } catch {}
  return value === true;
};

const FONT = new URL('../../fonts/ProductSans-Regular.ttf', import.meta.url).href;

const STYLE = `
@font-face{font-family:ProductSansRegular;src:url('${FONT}') format('truetype');font-display:swap}
.game-update{__LIGHT__;position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom));z-index:2147483647;box-sizing:border-box;display:flex;align-items:center;gap:14px;width:max-content;max-width:min(92vw,440px);padding:12px 12px 12px 18px;border:1px solid var(--line);border-radius:22px;background:var(--bg);color:var(--fg);box-shadow:var(--shadow);font-family:ProductSansRegular,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;transform:translate(-50%,0);animation:gameUpdateIn .45s cubic-bezier(.34,1.3,.5,1) backwards}
@media (prefers-color-scheme:dark){.game-update{__DARK__}}
.game-update.leaving{pointer-events:none;animation:gameUpdateOut .2s ease both}
.game-update-text{display:flex;flex-direction:column;gap:2px;min-width:0}
.game-update-title{font-size:.95rem;font-weight:700;line-height:1.2}
.game-update-sub{font-size:.8rem;line-height:1.25;color:var(--meta)}
.game-update-actions{display:flex;gap:6px;flex-shrink:0}
.game-update button{box-sizing:border-box;min-height:36px;padding:0 16px;border:0;border-radius:999px;font:inherit;font-size:.88rem;font-weight:700;cursor:pointer;touch-action:manipulation;transition:background .2s ease,transform .15s ease}
.game-update button:active{transform:scale(.97)}
.game-update-apply{background:var(--accent);color:var(--on-accent)}
.game-update-apply:disabled{opacity:.7;cursor:default}
.game-update-later{background:var(--soft);color:var(--fg)}
.game-update-later:hover{background:var(--soft-hover)}
.game-update.later{gap:0;padding:6px}
.game-update.later .game-update-apply{min-height:40px}
@keyframes gameUpdateIn{from{opacity:0;transform:translate(-50%,16px) scale(.94)}to{opacity:1;transform:translate(-50%,0) scale(1)}}
@keyframes gameUpdateOut{from{opacity:1;transform:translate(-50%,0) scale(1)}to{opacity:0;transform:translate(-50%,12px) scale(.94)}}
@media (prefers-reduced-motion:reduce){.game-update,.game-update.leaving{animation:none}.game-update button{transition:none}}
@media (max-width:380px){.game-update{flex-direction:column;align-items:stretch;gap:10px;padding:14px}.game-update-actions button{flex:1}}
`;

const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function collapse(apply) {
  toast.classList.add('later');
  apply.textContent = 'Update now';
  toast.replaceChildren(apply);
}

export function showUpdateToast({ light, dark, onReload }) {
  if (toast || !document.body) return;
  const style = document.createElement('style');
  style.textContent = STYLE.replace('__LIGHT__', () => light).replace('__DARK__', () => dark);
  toast = make('div', 'game-update');
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  const text = make('div', 'game-update-text');
  text.append(make('span', 'game-update-title', 'Update available'), make('span', 'game-update-sub', 'Reload to get the latest version.'));
  const apply = make('button', 'game-update-apply', 'Reload');
  apply.type = 'button';
  apply.addEventListener('click', () => {
    apply.disabled = true;
    apply.textContent = 'Updating\u2026';
    postponed(false);
    onReload();
  });
  const dismiss = make('button', 'game-update-later', 'Later');
  dismiss.type = 'button';
  dismiss.addEventListener('click', () => {
    postponed(true);
    collapse(apply);
  });
  toast.append(text, make('div', 'game-update-actions'));
  toast.lastChild.append(apply, dismiss);
  if (postponed()) collapse(apply);
  document.head.append(style);
  document.body.append(toast);
}

function applyUpdate(reg, worker) {
  let reloaded = false;
  const reload = () => {
    if (reloaded) return;
    reloaded = true;
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
  const waiting = reg.waiting || worker;
  if (!waiting || ['activating', 'activated', 'redundant'].includes(waiting.state)) return reload();
  try {
    waiting.postMessage({ type: 'SKIP_WAITING' });
  } catch {
    return reload();
  }
  setTimeout(reload, 3000);
}

function watch(reg, colours) {
  const check = worker => {
    if (window.top !== window.self || !worker || worker.state !== 'installed' || !navigator.serviceWorker.controller) return;
    setTimeout(() => {
      if (reg.waiting === worker && worker.state === 'installed') showUpdateToast({ ...colours, onReload: () => applyUpdate(reg, worker) });
    }, 250);
  };
  check(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing;
    if (worker) worker.addEventListener('statechange', () => check(worker));
  });

  let last = 0;
  const poll = () => {
    if (document.hidden || Date.now() - last < GAP) return;
    last = Date.now();
    reg.update().catch(() => {});
  };
  poll();
  setInterval(poll, EVERY);
  document.addEventListener('visibilitychange', poll);
  ['focus', 'online', 'pageshow'].forEach(name => window.addEventListener(name, poll));
}

export function watchServiceWorker(url, colours) {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const go = () =>
    navigator.serviceWorker
      .register(url, { updateViaCache: 'none' })
      .then(reg => watch(reg, colours))
      .catch(() => {});
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
}