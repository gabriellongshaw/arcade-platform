(function () {
  var script = document.currentScript;
  if (!script || !script.src || window.top !== window.self) return;

  var html = document.documentElement;
  var ID = html.getAttribute('data-game') || 'game';
  var NAME = html.getAttribute('data-name') || 'Game';
  var BARE = ID + ':bare';
  var REPAIRED = ID + ':repaired';
  var root = new URL('../../../', script.src);
  var WAIT = 10000;

  function bare() {
    try {
      return sessionStorage.getItem(BARE) === '1';
    } catch (e) {
      return true;
    }
  }

  function offline() {
    import('./pwa.js').catch(function () {});
  }

  function repair() {
    try {
      if (sessionStorage.getItem(REPAIRED) === '1') return false;
      sessionStorage.setItem(REPAIRED, '1');
    } catch (e) {
      return false;
    }
    var jobs = [];
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      jobs.push(
        navigator.serviceWorker.getRegistrations().then(function (regs) {
          return Promise.all(
            regs
              .filter(function (reg) {
                return reg.scope.indexOf(root.href) === 0;
              })
              .map(function (reg) {
                return reg.unregister();
              })
          );
        })
      );
    }
    if (window.caches && caches.keys) {
      jobs.push(
        caches.keys().then(function (keys) {
          return Promise.all(
            keys
              .filter(function (key) {
                return key.indexOf(ID + '-') === 0;
              })
              .map(function (key) {
                return caches.delete(key);
              })
          );
        })
      );
    }
    Promise.all(
      jobs.map(function (job) {
        return job.catch(function () {});
      })
    ).then(function () {
      location.reload();
    });
    return true;
  }

  function ready(win) {
    try {
      return !!win.__gameReady;
    } catch (e) {
      return false;
    }
  }

  function hasApp(win) {
    try {
      return !!win.document.querySelector('script[type="module"]');
    } catch (e) {
      return false;
    }
  }

  if (!html.hasAttribute('data-shell')) {
    if (bare()) {
      offline();
      setTimeout(function () {
        if (!ready(window) && hasApp(window)) repair();
      }, WAIT);
      return;
    }
    var to = location.pathname + location.search + location.hash;
    window.__gameRedirect = true;
    location.replace(new URL('shell.html', root).href + '?to=' + encodeURIComponent(to));
    return;
  }

  offline();
  var frame = document.getElementById('app');
  var lastGood = root.href;

  function target() {
    try {
      var u = new URL(new URLSearchParams(location.search).get('to') || '', location.origin);
      if (u.origin !== location.origin || /\/shell\.html$/.test(u.pathname)) return root.pathname;
      return u.pathname + u.search + u.hash;
    } catch (e) {
      return root.pathname;
    }
  }

  function bailOut() {
    try {
      sessionStorage.setItem(BARE, '1');
    } catch (e) {}
    location.replace(lastGood);
  }

  frame.addEventListener('load', function () {
    var win = frame.contentWindow;
    var href;
    var title;
    try {
      href = win.location.href;
      title = win.document.title;
    } catch (e) {
      bailOut();
      return;
    }
    if (href === 'about:blank') return;
    lastGood = href;
    document.title = title || NAME;
    try {
      history.replaceState(null, '', href);
    } catch (e) {}
    try {
      win.focus();
    } catch (e) {}
  });

  function watch() {
    setTimeout(function () {
      var win = frame.contentWindow;
      var href = '';
      try {
        href = win.location.href;
      } catch (e) {}
      if (!href || href === 'about:blank') {
        bailOut();
      } else if (!ready(win) && hasApp(win) && !repair()) {
        bailOut();
      }
    }, WAIT);
  }

  function start() {
    frame.src = target();
    lastGood = new URL(target(), location.origin).href;
    watch();
  }

  import('./audio.js')
    .then(function (m) {
      window.__gameAudio = m.audio;
    })
    .catch(function () {})
    .then(start);
})();