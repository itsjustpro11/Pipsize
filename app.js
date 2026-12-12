(function () {
  'use strict';
  var C = window.FXCalc;
  var STORE_KEY = 'pipsize.state.v1';
  var SYMBOLS = { USD: '$', EUR: '€', GBP: '£', ZAR: 'R', AUD: 'A$', CAD: 'C$', CHF: 'CHF ' };
  var INSTRUMENTS = { EURUSD: 'EUR/USD', GBPUSD: 'GBP/USD' };

  // Each broker keeps independent specs. Defaults are a starting point only:
  // confirm min/max/step, commission and spread in your MT5 symbol specification.
  function defaultBroker() {
    return {
      balance: '6000', currency: 'USD', usdRate: '', contractSize: '100000',
      pipValueManual: false, pipValue: '10',
      minLot: '0.01', maxLot: '50', lotStep: '0.01',
      commission: '0', spread: { EURUSD: '0', GBPUSD: '0' }, includeCosts: true
    };
  }
  function defaults() {
    return { v: 1, broker: 'FundedNext', riskPct: '1', instrument: 'EURUSD', slPips: '30', rr: 3,
      brokers: { FundedNext: defaultBroker(), FXTM: defaultBroker() } };
  }
  function merge(base, saved) {
    if (!saved || typeof saved !== 'object') return base;
    Object.keys(base).forEach(function (k) {
      if (!(k in saved)) return;
      if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) base[k] = merge(base[k], saved[k]);
      else if (typeof saved[k] === typeof base[k]) base[k] = saved[k];
    });
    return base;
  }
  function load() {
    try { return merge(defaults(), JSON.parse(localStorage.getItem(STORE_KEY))); }
    catch (e) { return defaults(); }
  }
  // Save synchronously: iOS can kill a Home Screen app at any moment, so never defer writes.
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') save(); });
  window.addEventListener('pagehide', save);

  var state = load();
  var $ = function (id) { return document.getElementById(id); };
  var qa = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function B() { return state.brokers[state.broker]; }
  function sym() { return SYMBOLS[B().currency] || ''; }
  function money(x) {
    var neg = x < 0;
    return (neg ? '−' : '') + sym() + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function num(x, d) { return x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function pct(x) { return x.toFixed(2) + '%'; }
  function pipsTxt(x) { return (Math.round(x * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' pips'; }

  /* ---------- pip value ---------- */
  function pipValueInfo() {
    var b = B();
    if (b.pipValueManual) return { value: C.parseNumber(b.pipValue), error: null };
    var cs = C.parseNumber(b.contractSize);
    if (b.currency === 'USD') return { value: C.pipValuePerLot(cs, 1), error: null };
    var rate = C.parseNumber(b.usdRate);
    if (!(rate > 0)) return { value: NaN, error: 'Enter today\'s USD→' + b.currency + ' rate in ' + state.broker + ' settings (⚙).' };
    return { value: C.pipValuePerLot(cs, rate), error: null };
  }

  /* ---------- compute + render ---------- */
  var last;
  function compute() {
    var b = B();
    var pv = pipValueInfo();
    var r = C.calculate({
      balance: b.balance, riskPct: state.riskPct, slPips: state.slPips, rr: state.rr,
      pipValue: pv.value, contractSize: b.contractSize,
      minLot: b.minLot, maxLot: b.maxLot, lotStep: b.lotStep,
      commissionPerLot: b.commission, spreadPips: b.spread[state.instrument],
      includeCosts: b.includeCosts, currencySymbol: sym()
    });
    if (pv.error) { r.ok = false; r.errors.usdRate = pv.error; delete r.errors.pipValue; }
    return r;
  }

  function setPressed(groupAttr, value, attr) {
    qa('[data-bind="' + groupAttr + '"] button').forEach(function (btn) {
      var on = String(btn.dataset.v) === String(value);
      btn.setAttribute(attr || 'aria-checked', on ? 'true' : 'false');
    });
  }

  function render() {
    var b = B();
    var r = last = compute();
    var i = r.input;
    var cur = b.currency;

    setPressed('broker', state.broker);
    setPressed('instrument', state.instrument);
    setPressed('rr', state.rr);
    var rp = C.parseNumber(state.riskPct), sl = C.parseNumber(state.slPips);
    qa('[data-bind="riskChip"] button').forEach(function (x) { x.setAttribute('aria-pressed', Number(x.dataset.v) === rp ? 'true' : 'false'); });
    qa('[data-bind="slChip"] button').forEach(function (x) { x.setAttribute('aria-pressed', Number(x.dataset.v) === sl ? 'true' : 'false'); });

    $('balancePrefix').textContent = sym().trim();
    $('balanceCur').textContent = cur;
    $('heroInst').textContent = INSTRUMENTS[state.instrument];
    $('heroRR').textContent = '1:' + state.rr;

    // field errors (main + settings)
    qa('[data-err]').forEach(function (el) { el.textContent = r.errors[el.dataset.err] || ''; });
    ['balance', 'riskPct', 'slPips'].forEach(function (k) { $(k).parentElement.classList.toggle('bad', !!r.errors[k]); });

    var lotBtn = $('lotBtn');
    var alerts = [];
    if (!r.ok) {
      lotBtn.className = 'lot invalid';
      $('lotOut').textContent = '—';
      $('heroSub').textContent = 'Fix the highlighted input';
      ['heroLoss', 'heroLossPct', 'heroProfit', 'tpPips', 'tpProfit'].forEach(function (id) { $(id).textContent = '—'; });
      $('riskAmtLabel').textContent = '';
      var settingsErr = Object.keys(r.errors).filter(function (k) { return ['balance', 'riskPct', 'slPips'].indexOf(k) === -1; });
      settingsErr.forEach(function (k) { alerts.push({ level: 'danger', text: k === 'usdRate' ? r.errors[k] : 'Broker settings: ' + r.errors[k] }); });
      if (!settingsErr.length) alerts.push({ level: 'danger', text: Object.keys(r.errors).map(function (k) { return r.errors[k]; })[0] });
      $('rrRows').innerHTML = ''; $('breakdown').innerHTML = ''; $('ticket').innerHTML = '';
      renderAlerts(alerts.concat(r.warnings));
      renderSettingsReadout();
      return;
    }

    var d = r.lotDecimals;
    lotBtn.className = 'lot' + (r.lots === 0 ? ' zero' : '');
    $('lotOut').textContent = r.lots.toFixed(d);
    $('heroSub').textContent = num(r.units, 0) + ' units · ' + money(r.valuePerPip) + ' per pip';
    $('heroLoss').textContent = money(r.lossAtSL);
    $('heroLossPct').textContent = pct(r.lossAtSLPct);
    $('heroProfit').textContent = money(r.selected.grossProfit);
    $('riskAmtLabel').textContent = '= ' + money(r.riskAmount);

    $('tpPips').textContent = pipsTxt(r.selected.tpPips);
    $('tpProfit').textContent = money(r.selected.grossProfit);
    $('rrRows').innerHTML = r.targets.map(function (t) {
      return '<tr class="' + (t.r === state.rr ? 'sel' : '') + '"><td>1:' + t.r + '</td><td>' + pipsTxt(t.tpPips).replace(' pips', '') +
        '</td><td>' + money(t.grossProfit) + '</td><td>' + money(t.netProfit) + '</td></tr>';
    }).join('');

    var hasCosts = r.costPerLot > 0;
    $('costState').textContent = hasCosts ? (b.includeCosts ? 'costs inside budget' : 'costs on top of budget') : 'costs: not set';
    $('costState').style.color = hasCosts ? '' : 'var(--amber)';

    var rows = [
      ['Risk budget', state.riskPct + '% of ' + money(i.balance), money(r.riskAmount)],
      ['Pip value per 1.00 lot', INSTRUMENTS[state.instrument] + ' · ' + cur + ' account', money(r.pipValue)],
      ['Exact size before rounding', 'risk ÷ (stop × pip value' + (b.includeCosts && hasCosts ? ' + costs' : '') + ')', r.rawLots.toFixed(4)],
      ['Rounded down to step', 'step ' + i.lotStep + ' · min ' + i.minLot + ' · max ' + i.maxLot, r.lots.toFixed(d) + ' lots'],
      ['Loss at stop, before costs', pct(r.lossAtSLPct) + ' of balance', '<span class="neg">' + money(r.lossAtSL) + '</span>'],
      ['Est. costs', hasCosts ? 'commission + ' + (C.parseNumber(b.spread[state.instrument]) || 0) + ' pip spread' : 'set in ⚙ broker settings', money(r.estCosts)],
      ['Est. loss at stop incl. costs', pct(r.lossWithCostsPct) + ' of balance', '<span class="neg">' + money(r.lossWithCosts) + '</span>'],
      ['Risk left unused by rounding', 'always ≥ 0, never over budget', money(r.unusedRisk)],
      ['Widest stop for min lot', 'at this risk', r.maxSlForMinLot > 0 ? pipsTxt(r.maxSlForMinLot) : '—']
    ];
    $('breakdown').innerHTML = rows.map(function (x) {
      return '<dt>' + x[0] + '<span class="sub">' + x[1] + '</span></dt><dd>' + x[2] + '</dd>';
    }).join('');

    var t = ticketRows(r);
    $('ticket').innerHTML = t.map(function (x) {
      return '<dt>' + x[0] + '</dt><dd class="' + (x[2] || '') + '">' + x[1] + '</dd>';
    }).join('');

    renderAlerts(r.warnings.concat(alerts));
    renderSettingsReadout();
  }

  function ticketRows(r) {
    var b = B();
    return [
      ['Broker', state.broker + ' · ' + b.currency],
      ['Account balance', money(r.input.balance)],
      ['Risk', r.input.riskPct + '%'],
      ['Amount at risk', '<span class="neg">' + money(r.riskAmount) + '</span>'],
      ['Instrument', INSTRUMENTS[state.instrument]],
      ['Stop loss', pipsTxt(r.input.slPips)],
      ['Lot size', r.lots.toFixed(r.lotDecimals), 'hl'],
      ['Reward target', '1:' + state.rr],
      ['Take-profit distance', pipsTxt(r.selected.tpPips)],
      ['Potential profit', '<span class="pos">' + money(r.selected.grossProfit) + '</span>']
    ];
  }

  function renderAlerts(list) {
    var order = { danger: 0, warn: 1, info: 2 };
    list.sort(function (a, b) { return order[a.level] - order[b.level]; });
    $('alerts').innerHTML = list.map(function (a) { return '<div class="alert ' + a.level + '">' + escapeHtml(a.text) + '</div>'; }).join('');
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- main inputs ---------- */
  function fillMain() {
    $('balance').value = B().balance;
    $('riskPct').value = state.riskPct;
    $('slPips').value = state.slPips;
  }
  $('balance').addEventListener('input', function (e) { B().balance = e.target.value; save(); render(); });
  $('riskPct').addEventListener('input', function (e) { state.riskPct = e.target.value; save(); render(); });
  $('slPips').addEventListener('input', function (e) { state.slPips = e.target.value; save(); render(); });
  qa('input[inputmode]').forEach(function (inp) {
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); });
  });

  function bindSeg(name, fn) {
    qa('[data-bind="' + name + '"] button').forEach(function (btn) {
      btn.addEventListener('click', function () { fn(btn.dataset.v); save(); render(); });
    });
  }
  bindSeg('broker', function (v) { state.broker = v; fillMain(); });
  bindSeg('instrument', function (v) { state.instrument = v; });
  bindSeg('rr', function (v) { state.rr = Number(v); });
  bindSeg('riskChip', function (v) { state.riskPct = v; $('riskPct').value = v; });
  bindSeg('slChip', function (v) { state.slPips = v; $('slPips').value = v; });

  qa('.step-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var cur = C.parseNumber(state.slPips);
      if (!(cur > 0)) cur = 0;
      var next = Math.round((cur + Number(btn.dataset.step)) * 10) / 10;
      if (next < 1) next = cur > 1 ? 1 : cur; // never step to 0 or below
      if (next <= 0) return;
      state.slPips = String(next); $('slPips').value = state.slPips; save(); render();
    });
  });

  /* ---------- copy ---------- */
  function copy(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () {});
  }
  $('lotBtn').addEventListener('click', function () {
    if (!last || !last.ok) return;
    copy(last.lots.toFixed(last.lotDecimals), function () {
      var el = $('copied'); el.classList.add('show'); setTimeout(function () { el.classList.remove('show'); }, 1200);
    });
  });
  $('copyTicket').addEventListener('click', function () {
    if (!last || !last.ok) return;
    var tmp = document.createElement('div');
    var text = ticketRows(last).map(function (x) { tmp.innerHTML = x[1]; return x[0] + ': ' + tmp.textContent; }).join('\n') +
      '\nLoss at stop (before costs): ' + money(last.lossAtSL) + '\nEst. loss incl. costs: ' + money(last.lossWithCosts) +
      '\nPlanned risk, not a guaranteed maximum loss.';
    copy(text, function () { $('copyTicket').textContent = 'Copied'; setTimeout(function () { $('copyTicket').textContent = 'Copy'; }, 1200); });
  });

  /* ---------- settings sheet ---------- */
  var settings = $('settings');
  function getPath(obj, path) { return path.split('.').reduce(function (o, k) { return o[k]; }, obj); }
  function setPath(obj, path, v) { var ks = path.split('.'); var last = ks.pop(); ks.reduce(function (o, k) { return o[k]; }, obj)[last] = v; }

  function fillSettings() {
    var b = B();
    $('setBrokerName').textContent = state.broker;
    qa('[data-key]', settings).forEach(function (el) {
      var v = getPath(b, el.dataset.key);
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
    });
    renderSettingsReadout();
  }
  function renderSettingsReadout() {
    var b = B();
    $('rateField').hidden = b.currency === 'USD';
    $('rateCur').textContent = b.currency;
    $('pvManualField').hidden = !b.pipValueManual;
    qa('.curCode').forEach(function (el) { el.textContent = b.currency; });
    var pv = (function () { var bak = b.pipValueManual; b.pipValueManual = false; var x = pipValueInfo(); b.pipValueManual = bak; return x; })();
    $('pvAuto').textContent = pv.value > 0 ? money(pv.value) : '—';
    $('pvAuto').style.opacity = b.pipValueManual ? .45 : 1;
    qa('input[data-key]', settings).forEach(function (el) {
      if (el.type !== 'text') return;
      var k = el.dataset.key, v = el.value;
      var optional = k === 'commission' || k.indexOf('spread') === 0 || (k === 'usdRate' && b.currency === 'USD') || (k === 'pipValue' && !b.pipValueManual);
      var n = C.parseNumber(v);
      var bad = optional ? (v.trim() !== '' && !(n >= 0)) : !(n > 0);
      el.classList.toggle('bad', bad);
    });
  }
  qa('[data-key]', settings).forEach(function (el) {
    el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', function () {
      var v = el.type === 'checkbox' ? el.checked : el.value;
      setPath(B(), el.dataset.key, v);
      if (el.dataset.key === 'pipValueManual' && v) {
        var auto = (function () { var b = B(); b.pipValueManual = false; var x = pipValueInfo(); b.pipValueManual = true; return x; })();
        if (auto.value > 0) { B().pipValue = String(Math.round(auto.value * 10000) / 10000); $('s_pipValue').value = B().pipValue; }
      }
      save(); render();
    });
  });
  $('settingsBtn').addEventListener('click', function () { fillSettings(); settings.showModal(); });
  $('helpBtn').addEventListener('click', function () { $('help').showModal(); });
  qa('dialog').forEach(function (dlg) {
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); }); // tap backdrop to close
  });
  $('resetBroker').addEventListener('click', function () {
    if (!confirm('Restore default settings for ' + state.broker + '? Your balance for this broker is kept.')) return;
    var bal = B().balance;
    state.brokers[state.broker] = defaultBroker();
    B().balance = bal;
    fillSettings(); save(); render();
  });
  $('resetBtn').addEventListener('click', function () {
    if (!confirm('Reset everything to defaults? ($6,000 balance, 1% risk, 30-pip stop, both brokers)')) return;
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    state = defaults();
    fillMain(); render(); save();
  });

  /* ---------- boot ---------- */
  fillMain();
  render();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }

  window.__pipsize = { state: function () { return state; }, result: function () { return last; } }; // for tests
})();
