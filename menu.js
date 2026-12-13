/* PipSize — Menu: appearance, account settings, data, help. */
(function () {
  'use strict';
  var PS = window.PS, S = window.FXStats;
  var VERSION = '2.0.0';

  function ico(color, path) { return '<span class="ico" style="background:' + color + '">' + PS.icon(path) + '</span>'; }
  function navRow(id, color, path, label, value) {
    return '<button type="button" class="row has-icon" id="' + id + '">' + ico(color, path) + '<span class="grow t1">' + label + '</span>' + (value ? '<span class="val">' + value + '</span>' : '') + PS.chev + '</button>';
  }

  /* ------------------------------------------------------------ main menu */
  PS.openMenu = function () {
    var hasSample = PS.journal.trades.some(function (t) { return t.sample; });
    var body =
      '<div class="card" style="display:flex;gap:14px;align-items:center;padding:14px 16px"><div class="splash-mark" style="width:56px;height:56px;border-radius:14px;animation:none;flex:none">' +
      '<svg viewBox="0 0 64 64" style="width:36px;height:36px"><path d="M10 46 L26 28 L36 38 L54 18" fill="none" stroke="#32d74b" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="54" cy="18" r="5" fill="#32d74b"/></svg></div>' +
      '<div><div style="font-size:20px;font-weight:700;letter-spacing:-.02em">PipSize</div><div class="dim" style="font-size:14px">Journal · Calendar · Calculator · Learn</div></div></div>' +
      '<div class="section-cap">Personalise</div><div class="list">' +
      navRow('m_look', 'linear-gradient(135deg,#5e5ce6,#bf5af2)', '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor"/>', 'Appearance', ({ system: 'System', light: 'Light', dark: 'Dark', graphite: 'Graphite' })[PS.prefs.theme]) +
      '</div>' +
      '<div class="section-cap">Accounts</div><div class="list">' +
      PS.ACCOUNTS.map(function (a, i) {
        return navRow('m_acct_' + i, i ? '#ff9f0a' : '#30b0c7', '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M7 15h3"/>', a, PS.money(PS.balance(a), a));
      }).join('') + '</div><p class="foot-cap">Starting balance, prop-firm limits, currency, lot limits and trading costs.</p>' +
      '<div class="section-cap">Data</div><div class="list">' +
      navRow('m_export', '#0a84ff', '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', 'Back up everything') +
      navRow('m_import', '#32d74b', '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', 'Restore from backup') +
      navRow('m_csv', '#8e8e93', '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>', 'Export trades as CSV') +
      (hasSample ? navRow('m_sample', '#ffd60a', '<path d="M5 5h14v14H5z"/><path d="M9 9l6 6M15 9l-6 6"/>', 'Remove sample data')
        : navRow('m_sample', '#ffd60a', '<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>', 'Load sample data')) +
      '<button type="button" class="row has-icon danger" id="m_erase">' + ico('#e5322b', '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>') + '<span class="grow t1">Erase journal</span></button>' +
      '</div><p class="foot-cap">Your data is stored only on this device. Back it up regularly, because deleting the app or clearing Safari data removes it.</p>' +
      '<div class="section-cap">Help</div><div class="list">' +
      navRow('m_how', '#0a84ff', '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 17h0"/>', 'How to use PipSize') +
      navRow('m_install', '#8e8e93', '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>', 'Install on iPhone') +
      navRow('m_about', '#8e8e93', '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h0"/>', 'About & risk notice') +
      '</div><p class="foot-cap" style="text-align:center;margin-top:20px">PipSize ' + VERSION + ' · works offline</p>';
    var sh = PS.sheet({ title: 'Menu', cancel: '', done: 'Done', body: body });
    var $ = function (id) { return sh.el.querySelector('#' + id); };
    $('m_look').onclick = openAppearance;
    PS.ACCOUNTS.forEach(function (a, i) { $('m_acct_' + i).onclick = function () { PS.openAccountSettings(a); }; });
    $('m_export').onclick = exportBackup;
    $('m_import').onclick = importBackup;
    $('m_csv').onclick = exportCSV;
    $('m_sample').onclick = function () { sh.close(); if (hasSample) PS.clearSample(); else PS.loadSample(); };
    $('m_erase').onclick = function () {
      PS.confirm({ title: 'Erase all trades?', message: 'This deletes every trade in your journal on this device. Calculator settings are kept. Consider backing up first.', ok: 'Erase', destructive: true })
        .then(function (y) { if (!y) return; PS.journal.trades = []; PS.save('journal'); PS.emit('trades'); sh.close(); PS.toast('Journal erased'); });
    };
    $('m_how').onclick = openHowTo;
    $('m_install').onclick = openInstall;
    $('m_about').onclick = openAbout;
  };

  /* ------------------------------------------------------------ appearance */
  function openAppearance() {
    var themes = [
      { v: 'system', label: 'System', a: '#f2f2f7', b: '#000' },
      { v: 'light', label: 'Light', a: '#f2f2f7', b: '#f2f2f7' },
      { v: 'dark', label: 'Dark', a: '#000', b: '#000' },
      { v: 'graphite', label: 'Graphite', a: '#0b0d10', b: '#0b0d10' }
    ];
    var accents = [
      { v: 'green', c: '#30d158' }, { v: 'blue', c: '#0a84ff' }, { v: 'indigo', c: '#5e5ce6' }, { v: 'purple', c: '#bf5af2' },
      { v: 'orange', c: '#ff9f0a' }, { v: 'teal', c: '#40c8e0' }, { v: 'graphite', c: '#98989d' }
    ];
    function preview(t) {
      var card = t.v === 'light' ? '#fff' : t.v === 'graphite' ? '#15181c' : t.v === 'dark' ? '#1c1c1e' : 'linear-gradient(90deg,#fff 50%,#1c1c1e 50%)';
      var bg = t.v === 'system' ? 'linear-gradient(90deg,#f2f2f7 50%,#000 50%)' : t.a;
      return '<span class="pv" style="background:' + bg + '"><i style="background:' + card + ';height:22px"></i><i style="background:' + card + '"></i><i style="background:var(--accent);width:60%"></i><i style="background:' + card + '"></i></span>';
    }
    var body = '<div class="section-cap" style="margin-top:6px">Theme</div><div class="card"><div class="theme-cards">' +
      themes.map(function (t) { return '<button type="button" class="theme-card" data-theme-v="' + t.v + '" aria-pressed="' + (PS.prefs.theme === t.v) + '">' + preview(t) + '<span>' + t.label + '</span><span class="dotsel"></span></button>'; }).join('') +
      '</div></div><div class="section-cap">Accent colour</div><div class="card"><div class="swatches">' +
      accents.map(function (a) { return '<button type="button" class="swatch" data-accent-v="' + a.v + '" aria-label="' + a.v + '" aria-pressed="' + (PS.prefs.accent === a.v) + '" style="background:' + a.c + '"></button>'; }).join('') +
      '</div></div><p class="foot-cap">Profits are always green and losses always red, with ▲ / ▼ and +/− signs so you never rely on colour alone.</p>';
    var sh = PS.sheet({ title: 'Appearance', cancel: '', done: 'Done', body: body, auto: true });
    sh.el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-theme-v]'), a = e.target.closest('[data-accent-v]');
      if (t) { PS.prefs.theme = t.dataset.themeV; PS.qa('[data-theme-v]', sh.el).forEach(function (x) { x.setAttribute('aria-pressed', x === t); }); }
      if (a) { PS.prefs.accent = a.dataset.accentV; PS.qa('[data-accent-v]', sh.el).forEach(function (x) { x.setAttribute('aria-pressed', x === a); }); }
      if (t || a) { PS.save('prefs'); PS.applyTheme(); PS.emit('theme'); }
    });
  }

  /* ------------------------------------------------------------ account settings */
  PS.openAccountSettings = function (acct) {
    var j = PS.journal.accounts[acct], c = PS.calc.brokers[acct];
    function field(src, key, label, ph, unit, hint) {
      var v = key.split('.').reduce(function (o, k) { return o[k]; }, src === 'j' ? j : c);
      return '<div class="row" data-row="' + src + ':' + key + '"><label class="t1" for="as_' + src + key + '">' + label + '</label>' +
        '<input type="text" id="as_' + src + key + '" data-src="' + src + '" data-key="' + key + '" value="' + PS.esc(v) + '" placeholder="' + PS.esc(ph || '') + '" inputmode="decimal" autocomplete="off">' +
        (unit ? '<span class="unit">' + unit + '</span>' : '') + '</div>';
    }
    var cur = c.currency;
    var body =
      '<div class="section-cap" style="margin-top:6px">Journal</div><div class="list form">' +
      field('j', 'startBalance', 'Starting balance', '6000', '<span class="curSym">' + PS.esc(PS.sym(acct).trim()) + '</span>') +
      '</div><p class="foot-cap">The account size your journal started from. Your current balance = starting balance + every logged result.</p>' +
      '<div class="section-cap">Prop-firm challenge (optional)</div><div class="list form">' +
      field('j', 'target', 'Profit target', 'e.g. 10', '%') + field('j', 'daily', 'Daily loss limit', 'e.g. 5', '%') + field('j', 'maxLoss', 'Max loss limit', 'e.g. 10', '%') +
      '</div><p class="foot-cap">Enter the figures from your firm\'s rules. Leave blank to hide the Challenge card. These are tracking aids, not an official measurement.</p>' +
      '<div class="section-cap">Currency</div><div class="list form">' +
      '<div class="row"><label class="t1" for="as_cur">Account currency</label><select id="as_cur">' +
      ['USD', 'EUR', 'GBP', 'ZAR', 'AUD', 'CAD', 'CHF'].map(function (k) { return '<option' + (k === cur ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></div>' +
      '<div id="as_rateRow">' + field('c', 'usdRate', '1 USD =', 'e.g. 18.50', '<span id="as_rateCur">' + cur + '</span>') + '</div>' +
      '</div><p class="foot-cap" id="as_rateHint">EUR/USD and GBP/USD pips are worth USD and are converted at this rate. Update it when it moves.</p>' +
      '<div class="section-cap">Contract &amp; pip value</div><div class="list form">' +
      field('c', 'contractSize', 'Contract size', '100000', 'units') +
      '<div class="row"><span class="t1 dim">Pip value per 1.00 lot</span><span class="val num" id="as_pv">—</span></div>' +
      '<div class="row"><label class="t1" for="as_pvm">Override pip value</label><input type="checkbox" class="switch" id="as_pvm"' + (c.pipValueManual ? ' checked' : '') + '></div>' +
      '<div id="as_pvRow">' + field('c', 'pipValue', 'Manual pip value', '10') + '</div>' +
      '</div>' +
      '<div class="section-cap">Lot limits (MT5 specification)</div><div class="list form">' +
      field('c', 'minLot', 'Minimum lot', '0.01') + field('c', 'maxLot', 'Maximum lot', '50') + field('c', 'lotStep', 'Lot step', '0.01') +
      '</div><p class="foot-cap">MT5: Market Watch → right-click EURUSD → Specification. Lot size is always rounded <b>down</b> to the step.</p>' +
      '<div class="section-cap">Trading costs (estimates)</div><div class="list form">' +
      field('c', 'commission', 'Commission / lot (round turn)', '0', '<span class="curSym">' + PS.esc(PS.sym(acct).trim()) + '</span>') +
      field('c', 'spread.EURUSD', 'EUR/USD spread', '0', 'pips') + field('c', 'spread.GBPUSD', 'GBP/USD spread', '0', 'pips') +
      '<div class="row"><label class="t1" for="as_inc">Fit costs inside risk</label><input type="checkbox" class="switch" id="as_inc"' + (c.includeCosts ? ' checked' : '') + '></div>' +
      '</div><p class="foot-cap">On: the lot size shrinks so the loss at your stop plus costs stays within your risk %. Off: costs are paid on top.</p>' +
      '<div class="list" style="margin-top:24px"><button type="button" class="row danger" id="as_reset" style="justify-content:center">Restore default broker settings</button></div>';
    var sh = PS.sheet({ title: acct, cancel: '', done: 'Done', body: body });
    var el = sh.el;
    function refresh() {
      var nonUsd = c.currency !== 'USD';
      el.querySelector('#as_rateRow').classList.toggle('hidden', !nonUsd);
      el.querySelector('#as_rateHint').classList.toggle('hidden', !nonUsd);
      el.querySelector('#as_rateCur').textContent = c.currency;
      el.querySelector('#as_pvRow').classList.toggle('hidden', !c.pipValueManual);
      PS.qa('.curSym', el).forEach(function (s) { s.textContent = PS.sym(acct).trim(); });
      var bak = c.pipValueManual; c.pipValueManual = false; var auto = PS.pipValue(acct); c.pipValueManual = bak;
      el.querySelector('#as_pv').textContent = auto.value > 0 ? PS.money(auto.value, acct) : 'needs rate';
      el.querySelector('#as_pv').style.opacity = c.pipValueManual ? .4 : 1;
      PS.qa('input[data-key]', el).forEach(function (inp) {
        var k = inp.dataset.key, v = inp.value.trim(), n = PS.num(v);
        var required = ['startBalance', 'contractSize', 'minLot', 'maxLot', 'lotStep'].indexOf(k) !== -1 || (k === 'usdRate' && nonUsd) || (k === 'pipValue' && c.pipValueManual);
        var bad = required ? !(n > 0) : (v !== '' && !(n >= 0));
        if (k === 'maxLot' && n > 0 && n < PS.num(c.minLot)) bad = true;
        inp.parentElement.classList.toggle('bad', bad);
      });
    }
    function changed() { PS.save('calc'); PS.save('journal'); PS.emit('calc'); PS.emit('trades'); refresh(); }
    el.addEventListener('input', function (e) {
      var inp = e.target; if (!inp.dataset.key) return;
      var obj = inp.dataset.src === 'j' ? j : c, ks = inp.dataset.key.split('.'), last = ks.pop();
      ks.reduce(function (o, k) { return o[k]; }, obj)[last] = inp.value;
      changed();
    });
    el.querySelector('#as_cur').addEventListener('change', function (e) { c.currency = e.target.value; changed(); });
    el.querySelector('#as_pvm').addEventListener('change', function (e) {
      c.pipValueManual = e.target.checked;
      if (c.pipValueManual) { c.pipValueManual = false; var a = PS.pipValue(acct); c.pipValueManual = true; if (a.value > 0) { c.pipValue = String(Math.round(a.value * 10000) / 10000); el.querySelector('#as_cpipValue').value = c.pipValue; } }
      changed();
    });
    el.querySelector('#as_inc').addEventListener('change', function (e) { c.includeCosts = e.target.checked; changed(); });
    el.querySelector('#as_reset').onclick = function () {
      PS.confirm({ title: 'Restore broker defaults?', message: 'Resets currency, contract, lot limits and costs for ' + acct + '. Your trades and balances are kept.', ok: 'Restore' }).then(function (y) {
        if (!y) return;
        var bal = c.balance; PS.calc.brokers[acct] = PS.defaultBroker(); PS.calc.brokers[acct].balance = bal;
        PS.save('calc'); PS.emit('calc'); PS.emit('trades'); sh.close(); PS.toast('Defaults restored');
      });
    };
    refresh();
  };

  /* ------------------------------------------------------------ data */
  function stamp() { return PS.today(); }
  function exportBackup() {
    var data = { app: 'PipSize', version: 2, exported: new Date().toISOString(), calc: PS.calc, journal: PS.journal, prefs: PS.prefs };
    PS.shareFile('pipsize-backup-' + stamp() + '.json', JSON.stringify(data, null, 2), 'application/json');
  }
  function importBackup() {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var d;
        try { d = JSON.parse(rd.result); } catch (e) { PS.confirm({ title: 'Not a PipSize backup', message: 'That file could not be read.', ok: 'OK' }); return; }
        if (!d || d.app !== 'PipSize' || !d.journal || !Array.isArray(d.journal.trades)) { PS.confirm({ title: 'Not a PipSize backup', message: 'Choose a file made with "Back up everything".', ok: 'OK' }); return; }
        PS.confirm({ title: 'Restore this backup?', message: d.journal.trades.length + ' trades from ' + (d.exported || '').slice(0, 10) + '. This replaces everything on this device.', ok: 'Restore', destructive: true }).then(function (y) {
          if (!y) return;
          localStorage.setItem(PS.KEYS.calc, JSON.stringify(d.calc || {}));
          localStorage.setItem(PS.KEYS.journal, JSON.stringify(d.journal));
          if (d.prefs) localStorage.setItem(PS.KEYS.prefs, JSON.stringify(d.prefs));
          location.reload();
        });
      };
      rd.readAsText(f);
    };
    inp.click();
  }
  function exportCSV() {
    var q = function (v) { v = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = [['date', 'time', 'account', 'currency', 'pair', 'direction', 'lots', 'stop_pips', 'planned_risk', 'pips', 'net_pnl', 'r_multiple', 'outcome', 'setup', 'followed_plan', 'notes']];
    S.sortTrades(PS.journal.trades).forEach(function (t) {
      var r = S.rMultiple(t);
      rows.push([t.date, t.time, t.account, PS.curCode(t.account), PS.INSTRUMENTS[t.pair], t.dir, t.lots, t.slPips, t.risk, t.pips, t.pnl, r === null ? '' : r.toFixed(2), S.outcome(t.pnl), t.tag, t.plan === false ? 'no' : 'yes', t.notes]);
    });
    PS.shareFile('pipsize-trades-' + stamp() + '.csv', rows.map(function (r) { return r.map(q).join(','); }).join('\n'), 'text/csv');
  }

  /* ------------------------------------------------------------ sample data */
  PS.loadSample = function () {
    if (PS.journal.trades.some(function (t) { return t.sample; })) return;
    var acct = PS.prefs.account === 'ALL' ? PS.ACCOUNTS[0] : PS.prefs.account;
    var rand = S.rng(20261213), pv = PS.pipValue(acct).value || 10;
    var bal = PS.startBalance(acct) + PS.tradesFor(acct).reduce(function (s, t) { return s + t.pnl; }, 0) || 6000;
    var tags = ['London breakout', 'NY reversal', 'Trend pullback', 'Range fade'];
    var out = [];
    for (var back = 74; back >= 0; back--) {
      var iso = PS.addDays(PS.today(), -back), dow = PS.parseISO(iso).getDay();
      if (dow === 0 || dow === 6) continue;
      var n = rand() < 0.3 ? 0 : rand() < 0.7 ? 1 : 2;
      for (var k = 0; k < n; k++) {
        var sl = [12, 15, 18, 20, 25, 30, 35, 40][Math.floor(rand() * 8)];
        var risk = bal * 0.01, lots = Math.floor(risk / (sl * pv) * 100) / 100;
        if (lots < 0.01) continue;
        var planned = lots * sl * pv, plan = rand() < 0.85, win = rand() < (plan ? 0.48 : 0.2);
        var R = win ? [1.5, 2, 3, 3, 3, 4][Math.floor(rand() * 6)] : (rand() < 0.2 ? -0.5 : -1);
        if (!plan && !win) R -= 0.5;
        if (!plan && win) R = Math.min(R, 1.5);
        var pnl = Math.round(planned * R * 100) / 100;
        bal += pnl;
        out.push({ id: PS.uid(), created: Date.now() + out.length, sample: true, account: acct, pair: rand() < 0.6 ? 'EURUSD' : 'GBPUSD', dir: rand() < 0.5 ? 'long' : 'short',
          date: iso, time: (8 + Math.floor(rand() * 9)) + ':' + ['00', '15', '30', '45'][Math.floor(rand() * 4)], lots: lots, slPips: sl, risk: Math.round(planned * 100) / 100,
          pips: Math.round(sl * R * 10) / 10, pnl: pnl, tag: tags[Math.floor(rand() * tags.length)], plan: plan, notes: 'Sample trade' });
      }
    }
    out.forEach(function (t) { if (t.time.length === 4) t.time = '0' + t.time; });
    PS.journal.trades = PS.journal.trades.concat(out);
    PS.save('journal'); PS.emit('trades');
    PS.toast(out.length + ' sample trades added', { label: 'Undo', fn: PS.clearSample });
  };
  PS.clearSample = function () {
    PS.journal.trades = PS.journal.trades.filter(function (t) { return !t.sample; });
    PS.save('journal'); PS.emit('trades'); PS.toast('Sample data removed');
  };

  /* ------------------------------------------------------------ help */
  function openHowTo() {
    PS.sheet({ title: 'How to use', cancel: '', done: 'Done', body: '<div class="prose">' +
      '<h4>Before every trade</h4><ol class="steps-list">' +
      '<li>Open <b>Calculator</b>. Pick the account (FundedNext or FXTM) and check the balance. Tap <b>Use journal balance</b> to size from your latest results.</li>' +
      '<li>Confirm the risk % (default 1%) and pick EUR/USD or GBP/USD.</li>' +
      '<li>Measure your stop on TradingView in <b>pips</b> and type it in. (MT5 points ÷ 10 = pips.)</li>' +
      '<li>Enter the big lot number in MT5 as the volume. Tap it to copy.</li>' +
      '<li>If it shows <b>0.00</b>, your stop is too wide for your risk at the minimum lot. Never round up.</li></ol>' +
      '<h4>After every trade</h4><ol class="steps-list">' +
      '<li>Tap <b>+</b> (or <b>Log this trade</b> in the calculator, which fills in lots, stop and risk).</li>' +
      '<li>Choose Won, Lost or Break-even and enter the <b>net result</b> from MT5, after commission and swap.</li>' +
      '<li>Add the setup and whether you followed your plan. This powers your discipline stats.</li></ol>' +
      '<h4>Reading your numbers</h4><p><b>Overview</b> shows your balance curve, win rate, profit factor, expectancy and drawdown. <b>Calendar</b> colours each day green when you won and red when you lost overall. <b>Learn</b> explains the maths and lets you simulate your edge.</p>' +
      '<h4>Keep your data safe</h4><p>Everything stays on this iPhone. Use <b>Menu → Back up everything</b> regularly and save the file to iCloud Drive.</p></div>' });
  }
  function openInstall() {
    PS.sheet({ title: 'Install on iPhone', cancel: '', done: 'Done', auto: true, body: '<div class="prose"><ol class="steps-list">' +
      '<li>Open this app\'s web address in <b>Safari</b>.</li><li>Tap <b>Share</b> (the square with an arrow).</li>' +
      '<li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open it once from the Home Screen while online. After that it works offline.</li></ol>' +
      '<p class="dim">Updates download automatically next time you open the app with a connection.</p></div>' });
  }
  function openAbout() {
    PS.sheet({ title: 'About', cancel: '', done: 'Done', auto: true, body: '<div class="prose">' +
      '<p><b>PipSize ' + VERSION + '</b>: a trading journal, P&amp;L calendar and position-size calculator for EUR/USD and GBP/USD.</p>' +
      '<h4>Risk notice</h4><p>The loss at your stop is the <b>planned</b> risk, not a guaranteed maximum loss. Spread, commission, swap, slippage and price gaps can make real losses larger.</p>' +
      '<p>PipSize never recommends trades, direction or entries. Statistics describe past results and do not predict future ones. No reward target, win rate or simulation guarantees a profit.</p>' +
      '<h4>Privacy</h4><p>No account, no tracking, no servers. Your data never leaves this device unless you export it.</p></div>' });
  }
})();
