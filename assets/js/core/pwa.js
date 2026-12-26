import { GAME } from '../game/config.js';
import { showUpdateToast } from '../components/update-toast.js';

const SHOW_DELAY = 1200;
const RECHECK = 30 * 60 * 1000;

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
  if (window.top !== window.self) return;
  showUpdateToast({ ...GAME.toast, onReload: () => applyUpdate(reg, worker) });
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