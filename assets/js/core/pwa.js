import { GAME } from '../game/config.js';
import { watchServiceWorker } from '../components/update-toast.js';

export function registerServiceWorker() {
  watchServiceWorker(new URL('../../../sw.js', import.meta.url), GAME.toast);
}

registerServiceWorker();