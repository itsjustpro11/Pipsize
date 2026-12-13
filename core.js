/* PipSize — app core: storage, formatting, navigation, sheets, alerts, toasts, theme. */
(function () {
  'use strict';
  var PS = window.PS = {};
  var C = window.FXCalc;

  PS.ACCOUNTS = ['FundedNext', 'FXTM'];
  PS.INSTRUMENTS = { EURUSD: 'EUR/USD', GBPUSD: 'GBP/USD' };
  PS.SYMBOLS = { USD: '$', EUR: '€', GBP: '£', ZAR: 'R', AUD: 'A$', CAD: 'C$', CHF: 'CHF ' };

  /* ------------------------------------------------------------ storage */
  var KEYS = { calc: 'pipsize.state.v1', journal: 'pipsize.journal.v1', prefs: 'pipsize.prefs.v1' };

  function defaultBroker() {
    return { balance: '6000', currency: 'USD', usdRate: '', contractSize: '100000', pipValueManual: false, pipValue: '10',
      minLot: '0.01', maxLot: '50', lotStep: '0.01', commission: '0', spread: { EURUSD: '0', GBPUSD: '0' }, includeCosts: true };
  }
  PS.defaultBroker = defaultBroker;
  function defaultCalc() {
    return { v: 1, broker: 'FundedNext', riskPct: '1', instrument: 'EURUSD', slPips: '30', rr: 3, sizeUnit: 'lots',
      brokers: { FundedNext: defaultBroker(), FXTM: defaultBroker() } };
  }
  function defaultAccount(start) { return { startBalance: start || '6000', target: '', daily: '', maxLoss: '' }; }
  PS.defaultAccount = defaultAccount;
  function defaultJournal(calc) {
    var acc = {};
    PS.ACCOUNTS.forEach(function (a) { acc[a] = defaultAccount(calc.brokers[a].balance); });
    return { v: 1, accounts: acc, trades: [] };
  }
  function defaultPrefs() {
    return { theme: 'dark', accent: 'green', tab: 'overview', account: 'FundedNext', period: '1M', jFilter: 'all' };
  }
  PS.defaults = { calc: defaultCalc, prefs: defaultPrefs, journal: function () { return defaultJournal(PS.calc); } };

  function merge(base, saved) {
    if (!saved || typeof saved !== 'object') return base;
    Object.keys(base).forEach(function (k) {
      if (!(k in saved)) return;
      if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) base[k] = merge(base[k], saved[k]);
      else if (Array.isArray(base[k])) base[k] = Array.isArray(saved[k]) ? saved[k] : base[k];
      else if (typeof saved[k] === typeof base[k]) base[k] = saved[k];
    });
    return base;
  }
  function read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }

  PS.load = function () {
    PS.calc = merge(defaultCalc(), read(KEYS.calc));
    PS.prefs = merge(defaultPrefs(), read(KEYS.prefs));
    PS.journal = merge(defaultJournal(PS.calc), read(KEYS.journal));
    PS.journal.trades = (PS.journal.trades || []).filter(function (t) { return t && t.id && t.date; });
  };
  // Saves are synchronous: iOS can close a Home Screen app at any moment.
  PS.save = function (which) {
    (which ? [which] : ['calc', 'journal', 'prefs']).forEach(function (w) {
      try { localStorage.setItem(KEYS[w], JSON.stringify(PS[w])); } catch (e) { PS.toast('Could not save — storage is full or blocked'); }
    });
  };
  PS.KEYS = KEYS;

  /* ------------------------------------------------------------ events */
  var bus = {};
  PS.on = function (ev, fn) { (bus[ev] = bus[ev] || []).push(fn); };
  PS.emit = function (ev, data) { (bus[ev] || []).forEach(function (fn) { fn(data); }); };

  /* ------------------------------------------------------------ helpers */
  PS.$ = function (id) { return document.getElementById(id); };
  PS.qa = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  PS.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  PS.num = C.parseNumber;
  PS.uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  PS.icon = function (path, extra) { return '<svg class="i" viewBox="0 0 24 24"' + (extra || '') + '>' + path + '</svg>'; };
  PS.chev = '<svg class="chev" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 1.5L6.5 7l-5 5.5"/></svg>';

  /* ------------------------------------------------------------ accounts & money */
  PS.curCode = function (acct) {
    if (!acct || acct === 'ALL') acct = PS.ACCOUNTS[0];
    return PS.calc.brokers[acct].currency;
  };
  PS.sym = function (acct) { return PS.SYMBOLS[PS.curCode(acct)] || ''; };
  PS.sameCurrency = function () {
    var c = PS.calc.brokers[PS.ACCOUNTS[0]].currency;
    return PS.ACCOUNTS.every(function (a) { return PS.calc.brokers[a].currency === c; });
  };
  PS.viewAccount = function () {
    var a = PS.prefs.account;
    if (a === 'ALL' && !PS.sameCurrency()) a = PS.ACCOUNTS[0];
    return a;
  };
  PS.tradesFor = function (acct) {
    return PS.journal.trades.filter(function (t) { return acct === 'ALL' || t.account === acct; });
  };
  PS.startBalance = function (acct) {
    if (acct === 'ALL') return PS.ACCOUNTS.reduce(function (s, a) { return s + PS.startBalance(a); }, 0);
    var v = PS.num(PS.journal.accounts[acct].startBalance);
    return v > 0 ? v : 0;
  };
  PS.balance = function (acct) {
    return PS.startBalance(acct) + PS.tradesFor(acct).reduce(function (s, t) { return s + (Number(t.pnl) || 0); }, 0);
  };

  var MINUS = '−';
  PS.money = function (x, acct, o) {
    o = o || {};
    if (x === null || x === undefined || !isFinite(x)) return '—';
    var s = PS.sym(acct), a = Math.abs(x), body;
    if (o.compact && a >= 1000) {
      body = a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M' : (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k';
      body = body.replace('.0', '');
    } else {
      var dp = o.dp === undefined ? 2 : o.dp;
      body = a.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
    }
    var sign = x < 0 ? MINUS : (o.sign && x > 0 ? '+' : '');
    return sign + (o.noSym ? '' : s) + body;
  };
  PS.pct = function (x, dp, sign) {
    if (x === null || !isFinite(x)) return '—';
    return (x < 0 ? MINUS : sign && x > 0 ? '+' : '') + Math.abs(x).toFixed(dp === undefined ? 1 : dp) + '%';
  };
  PS.r = function (x) { return x === null || !isFinite(x) ? '—' : (x < 0 ? MINUS : '+') + Math.abs(x).toFixed(2) + 'R'; };
  PS.cls = function (x) { return x > 1e-9 ? 'pos' : x < -1e-9 ? 'neg' : ''; };
  PS.arrow = function (x) { return x > 1e-9 ? '▲' : x < -1e-9 ? '▼' : '•'; };

  /** Pip value per 1.00 lot for a broker profile (account currency). */
  PS.pipValue = function (acct) {
    var b = PS.calc.brokers[acct];
    if (b.pipValueManual) return { value: PS.num(b.pipValue), error: null };
    var cs = PS.num(b.contractSize);
    if (b.currency === 'USD') return { value: C.pipValuePerLot(cs, 1), error: null };
    var rate = PS.num(b.usdRate);
    if (!(rate > 0)) return { value: NaN, error: 'Enter today\'s USD→' + b.currency + ' rate in ' + acct + ' settings.' };
    return { value: C.pipValuePerLot(cs, rate), error: null };
  };

  /* ------------------------------------------------------------ dates */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  PS.iso = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  PS.today = function () { return PS.iso(new Date()); };
  PS.nowTime = function () { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  PS.parseISO = function (s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
  PS.addDays = function (iso, n) { var d = PS.parseISO(iso); d.setDate(d.getDate() + n); return PS.iso(d); };
  PS.fmtDay = function (iso) { return PS.parseISO(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); };
  PS.fmtLong = function (iso) { return PS.parseISO(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); };
  PS.fmtShort = function (iso) { return PS.parseISO(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };

  /* ------------------------------------------------------------ number animation */
  PS.animateNumber = function (el, to, fmt) {
    var from = typeof el._v === 'number' ? el._v : to;
    el._v = to;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || from === to) { el.textContent = fmt(to); return; }
    var t0 = performance.now(), dur = 700;
    cancelAnimationFrame(el._raf);
    (function step(now) {
      var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (k < 1) el._raf = requestAnimationFrame(step);
    })(t0);
  };

  /* ------------------------------------------------------------ segmented controls */
  PS.segHTML = function (id, options, current, extraCls) {
    var idx = Math.max(0, options.findIndex(function (o) { return String(o.v) === String(current); }));
    return '<div class="seg ' + (extraCls || '') + '" id="' + id + '" role="radiogroup" style="--n:' + options.length + ';--i:' + idx + '"><span class="thumb"></span>' +
      options.map(function (o) {
        return '<button type="button" role="radio" data-v="' + PS.esc(o.v) + '" aria-checked="' + (String(o.v) === String(current)) + '">' + PS.esc(o.label) + '</button>';
      }).join('') + '</div>';
  };
  PS.setSeg = function (seg, value) {
    var btns = PS.qa('button', seg), idx = 0;
    btns.forEach(function (b, i) { var on = String(b.dataset.v) === String(value); b.setAttribute('aria-checked', on); if (on) idx = i; });
    seg.style.setProperty('--i', idx);
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.seg > button');
    if (!b) return;
    var seg = b.parentElement;
    if (b.getAttribute('aria-checked') === 'true' && !seg.dataset.retrigger) return;
    PS.setSeg(seg, b.dataset.v);
    seg.dispatchEvent(new CustomEvent('segchange', { detail: b.dataset.v, bubbles: true }));
  });

  /* ------------------------------------------------------------ theme */
  var mqLight = matchMedia('(prefers-color-scheme: light)');
  PS.applyTheme = function () {
    var t = PS.prefs.theme;
    if (t === 'system') t = mqLight.matches ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    document.documentElement.dataset.accent = PS.prefs.accent;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', getComputedStyle(document.body).getPropertyValue('--bg').trim() || '#000');
  };
  if (mqLight.addEventListener) mqLight.addEventListener('change', function () { if (PS.prefs.theme === 'system') { PS.applyTheme(); PS.emit('theme'); } });

  /* ------------------------------------------------------------ router */
  PS.pages = {};
  PS.current = null;
  var scrollMem = {};
  PS.go = function (name, opts) {
    opts = opts || {};
    if (!PS.pages[name]) name = 'overview';
    if (PS.current === name && !opts.force) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (PS.current) scrollMem[PS.current] = window.scrollY;
    PS.current = name;
    PS.qa('.page').forEach(function (p) { p.classList.toggle('active', p.dataset.page === name); });
    PS.qa('.tab').forEach(function (t) { var on = t.dataset.tab === name; t.classList.toggle('active', on); t.setAttribute('aria-current', on ? 'page' : 'false'); });
    var page = PS.pages[name];
    PS.$('navTitle').textContent = page.title;
    if (page.render) page.render(document.querySelector('.page[data-page="' + name + '"]'));
    window.scrollTo(0, scrollMem[name] || 0);
    onScroll();
    PS.prefs.tab = name; PS.save('prefs');
    if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
  };
  PS.refresh = function () {
    if (PS.current && PS.pages[PS.current].render) PS.pages[PS.current].render(document.querySelector('.page[data-page="' + PS.current + '"]'));
  };
  function onScroll() { PS.$('navbar').classList.toggle('scrolled', window.scrollY > 34); }
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ------------------------------------------------------------ sheets */
  var openSheets = 0;
  PS.sheet = function (o) {
    var layer = document.createElement('div');
    layer.className = 'sheet-layer';
    layer.innerHTML = '<div class="sheet-backdrop"></div>' +
      '<div class="sheet-panel' + (o.auto ? ' auto' : '') + '" role="dialog" aria-modal="true" aria-label="' + PS.esc(o.title) + '">' +
      '<div class="sheet-grab"></div><div class="sheet-bar"><button type="button" class="sb-left">' + PS.esc(o.cancel === undefined ? 'Cancel' : o.cancel) + '</button>' +
      '<div class="sb-title">' + PS.esc(o.title) + '</div><button type="button" class="sb-right">' + PS.esc(o.done || '') + '</button></div>' +
      '<div class="sheet-body"></div></div>';
    var body = layer.querySelector('.sheet-body');
    var panel = layer.querySelector('.sheet-panel');
    if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.appendChild(o.body);
    if (!o.cancel && o.cancel !== undefined) layer.querySelector('.sb-left').style.visibility = 'hidden';
    if (!o.done) layer.querySelector('.sb-right').style.visibility = 'hidden';
    document.body.appendChild(layer);
    openSheets++; document.body.classList.add('lock');
    requestAnimationFrame(function () { requestAnimationFrame(function () { layer.classList.add('open'); }); });
    var closed = false;
    var api = {
      el: body, layer: layer,
      close: function () {
        if (closed) return; closed = true;
        layer.classList.remove('open');
        setTimeout(function () { layer.remove(); }, 480);
        if (--openSheets <= 0) { openSheets = 0; document.body.classList.remove('lock'); }
        if (o.onClose) o.onClose();
      },
      setDoneEnabled: function (on) { layer.querySelector('.sb-right').disabled = !on; }
    };
    layer.querySelector('.sheet-backdrop').addEventListener('click', api.close);
    layer.querySelector('.sb-left').addEventListener('click', api.close);
    layer.querySelector('.sb-right').addEventListener('click', function () {
      if (!o.onDone || o.onDone(api) !== false) api.close();
    });
    // Drag down to dismiss (grabber / title bar)
    var bar = layer.querySelector('.sheet-bar'), startY = null, lastY = 0, lastT = 0, vy = 0;
    function down(e) { if (e.target.closest('button')) return; startY = e.clientY; lastY = startY; lastT = performance.now(); layer.classList.add('dragging'); bar.setPointerCapture(e.pointerId); }
    function move(e) {
      if (startY === null) return;
      var dy = Math.max(0, e.clientY - startY);
      var now = performance.now(); vy = (e.clientY - lastY) / Math.max(1, now - lastT); lastY = e.clientY; lastT = now;
      panel.style.transform = 'translateY(' + dy + 'px)';
    }
    function up(e) {
      if (startY === null) return;
      var dy = e.clientY - startY; startY = null;
      layer.classList.remove('dragging'); panel.style.transform = '';
      if (dy > 140 || vy > 0.6) api.close();
    }
    bar.addEventListener('pointerdown', down); bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
    return api;
  };

  /* ------------------------------------------------------------ alert (iOS style) */
  PS.confirm = function (o) {
    return new Promise(function (resolve) {
      var layer = document.createElement('div');
      layer.className = 'alert-layer';
      layer.innerHTML = '<div class="alert-box" role="alertdialog" aria-modal="true"><div class="ab-txt"><h4>' + PS.esc(o.title) + '</h4>' +
        (o.message ? '<p>' + PS.esc(o.message) + '</p>' : '') + '</div><div class="ab-btns">' +
        '<button type="button" data-a="0">' + PS.esc(o.cancel || 'Cancel') + '</button>' +
        '<button type="button" data-a="1" class="' + (o.destructive ? 'destructive' : '') + '">' + PS.esc(o.ok || 'OK') + '</button></div></div>';
      document.body.appendChild(layer);
      requestAnimationFrame(function () { layer.classList.add('open'); });
      layer.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        layer.classList.remove('open'); setTimeout(function () { layer.remove(); }, 200);
        resolve(b.dataset.a === '1');
      });
    });
  };

  /* ------------------------------------------------------------ toast */
  var toastEl, toastTimer;
  PS.toast = function (msg, action) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.innerHTML = '<span class="tick">✓</span><span>' + PS.esc(msg) + '</span>' + (action ? '<button type="button">' + PS.esc(action.label) + '</button>' : '');
    if (action) toastEl.querySelector('button').onclick = function () { action.fn(); hide(); };
    clearTimeout(toastTimer);
    requestAnimationFrame(function () { toastEl.classList.add('on'); });
    toastTimer = setTimeout(hide, action ? 4500 : 2200);
    function hide() { toastEl.classList.remove('on'); }
  };

  /* ------------------------------------------------------------ files (export) */
  PS.shareFile = function (name, text, mime) {
    var blob = new Blob([text], { type: mime });
    try {
      var file = new File([blob], name, { type: mime });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: name }).catch(function () {});
      }
    } catch (e) { /* fall through */ }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
})();
