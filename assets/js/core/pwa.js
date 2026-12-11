import { GAME } from '../game/config.js';

let toast = null;

const FONT = new URL('../../fonts/ProductSans-Regular.ttf', import.meta.url).href;

const STYLE = `
@font-face{font-family:ProductSansRegular;src:url('${FONT}') format('truetype');font-display:swap}
.game-update{${GAME.toast.light};position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom));z-index:2147483647;box-sizing:border-box;display:flex;align-items:center;gap:14px;width:max-content;max-width:min(92vw,440px);padding:12px 12px 12px 18px;border:1px solid var(--line);border-radius:22px;background:var(--bg);color:var(--fg);box-shadow:var(--shadow);font-family:ProductSansRegular,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;transform:translate(-50%,0);animation:gameUpdateIn .45s cubic-bezier(.34,1.3,.5,1) backwards}
@media (prefers-color-scheme:dark){.game-update{${GAME.toast.dark}}}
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

const SHOW_DELAY = 1200;
const RECHECK = 30 * 60 * 1000;

function dismissToast(style) {
  const node = toast;
  if (!node) return;
  const done = () => {
    node.remove();
    style.remove();
    if (toast === node) toast = null;
  };
  node.classList.add('leaving');
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) done();
  else setTimeout(done, 200);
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
  if (!waiting || waiting.state === 'activating' || waiting.state === 'activated' || waiting.state === 'redundant') {
    reload();
    return;
  }
  try {
    waiting.postMessage({ type: 'SKIP_WAITING' });
  } catch {
    reload();
    return;
  }
  setTimeout(reload, 3000);
}

function showUpdate(reg, worker) {
  if (toast || !document.body || window.top !== window.self) return;
  const style = document.createElement('style');
  style.textContent = STYLE;
  toast = make('div', 'game-update');
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  const text = make('div', 'game-update-text');
  text.append(make('span', 'game-update-title', 'Update available'), make('span', 'game-update-sub', 'Reload to get the latest version.'));
  const apply = make('button', 'game-update-apply', 'Reload');
  apply.type = 'button';
  apply.addEventListener('click', () => {
    apply.disabled = true;
    apply.textContent = 'Updating…';
    applyUpdate(reg, worker);
  });
  const dismiss = make('button', 'game-update-later', 'Later');
  dismiss.type = 'button';
  dismiss.setAttribute('aria-label', 'Dismiss update notice');
  dismiss.addEventListener('click', () => dismissToast(style));
  toast.append(text, make('div', 'game-update-actions'));
  toast.lastChild.append(apply, dismiss);
  document.head.append(style);
  document.body.append(toast);
}

function watch(reg) {
  const check = worker => {
    if (!worker || worker.state !== 'installed' || !navigator.serviceWorker.controller) return;
    setTimeout(() => {
      if (reg.waiting === worker && worker.state === 'installed') showUpdate(reg, worker);
    }, SHOW_DELAY);
  };
  check(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing;
    if (worker) worker.addEventListener('statechange', () => check(worker));
  });

  let last = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - last < RECHECK) return;
    last = Date.now();
    reg.update().catch(() => {});
  });
}

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const go = () =>
    navigator.serviceWorker
      .register(new URL('../../../sw.js', import.meta.url), { updateViaCache: 'none' })
      .then(watch)
      .catch(() => {});
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
}

registerServiceWorker();