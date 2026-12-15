if ('serviceWorker' in navigator && document.currentScript) {
  const root = new URL('../../../', document.currentScript.src);
  navigator.serviceWorker.register(new URL('service-worker.js', root).pathname, { scope: root.pathname });
}