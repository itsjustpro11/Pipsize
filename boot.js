/* PipSize — boot: load data, wire navigation, play the splash, register offline cache. */
(function () {
  'use strict';
  var PS = window.PS;
  var t0 = performance.now();

  PS.load();
  PS.applyTheme();
  PS.pages.calc.init();

  PS.qa('.tab').forEach(function (t) { t.addEventListener('click', function () { PS.go(t.dataset.tab); }); });
  PS.$('menuBtn').addEventListener('click', PS.openMenu);
  PS.$('addBtn').addEventListener('click', function () {
    if (PS.current === 'calc') PS.$('logFromCalc').click(); else PS.editTrade(null);
  });
  PS.on('trades', function () { if (PS.current !== 'calc') PS.refresh(); });
  PS.on('theme', function () { if (PS.current !== 'calc') PS.refresh(); });
  window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (PS.pages[h] && h !== PS.current) PS.go(h); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') PS.save(); });
  // Re-draw charts after rotation / resize so they stay crisp.
  var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (PS.current !== 'calc') PS.refresh(); }, 200); });

  var start = location.hash.slice(1);
  PS.go(PS.pages[start] ? start : (PS.pages[PS.prefs.tab] ? PS.prefs.tab : 'overview'), { force: true });

  // Splash: hold for the logo animation, then dissolve into the app.
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hold = reduce ? 150 : Math.max(0, 1450 - (performance.now() - t0));
  setTimeout(function () {
    var s = PS.$('splash');
    s.classList.add('out');
    setTimeout(function () { s.remove(); }, 700);
  }, hold);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
  window.__pipsize = PS; // for automated tests
})();
