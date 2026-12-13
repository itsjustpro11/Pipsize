/* PipSize — trade rows and the log / edit trade sheet. */
(function () {
  'use strict';
  var PS = window.PS, S = window.FXStats;

  PS.tradeRow = function (t) {
    var o = S.outcome(t.pnl), r = S.rMultiple(t);
    var badge = o === 'win' ? '▲' : o === 'loss' ? '▼' : '•';
    var sub = [PS.fmtShort(t.date), t.time, t.tag].filter(Boolean).map(PS.esc).join(' · ');
    return '<button type="button" class="row trade-row" data-trade="' + PS.esc(t.id) + '">' +
      '<span class="badge ' + o + '" aria-label="' + (o === 'win' ? 'Won' : o === 'loss' ? 'Lost' : 'Break-even') + '">' + badge + '</span>' +
      '<span class="grow"><span class="t1">' + PS.INSTRUMENTS[t.pair] + ' · ' + (t.dir === 'short' ? 'Short' : 'Long') +
      (t.sample ? '<span class="sample-tag">SAMPLE</span>' : '') + '</span><span class="t2 dim" style="display:block">' + sub + '</span></span>' +
      '<span class="amt ' + PS.cls(t.pnl) + '">' + PS.money(t.pnl, t.account, { sign: true }) + '<small>' + (r === null ? t.account : PS.r(r)) + '</small></span></button>';
  };

  // One delegated handler opens any trade row anywhere in the app.
  document.addEventListener('click', function (e) {
    var row = e.target.closest('[data-trade]');
    if (!row) return;
    var t = PS.journal.trades.find(function (x) { return x.id === row.dataset.trade; });
    if (t) PS.editTrade(t);
  });

  PS.deleteTrade = function (id) {
    var i = PS.journal.trades.findIndex(function (t) { return t.id === id; });
    if (i < 0) return;
    var removed = PS.journal.trades.splice(i, 1)[0];
    PS.save('journal'); PS.emit('trades');
    PS.toast('Trade deleted', { label: 'Undo', fn: function () { PS.journal.trades.push(removed); PS.save('journal'); PS.emit('trades'); } });
  };

  function fmt2(x) { return String(Math.round(x * 100) / 100); }

  /**
   * Open the trade editor. existing: a trade to edit, or null.
   * prefill: optional fields for a new trade (account, pair, lots, slPips, risk, date, tpPips).
   */
  PS.editTrade = function (existing, prefill) {
    prefill = prefill || {};
    var acct0 = existing ? existing.account : (prefill.account || (PS.prefs.account !== 'ALL' ? PS.prefs.account : PS.calc.broker));
    var f = existing ? {
      account: existing.account, pair: existing.pair, dir: existing.dir || 'long', date: existing.date, time: existing.time || '',
      lots: String(existing.lots || ''), sl: existing.slPips ? String(existing.slPips) : '', risk: existing.risk ? fmt2(existing.risk) : '',
      outcome: S.outcome(existing.pnl), pips: existing.pips !== undefined && existing.pips !== null ? String(existing.pips) : '',
      amount: existing.pnl ? fmt2(Math.abs(existing.pnl)) : '', tag: existing.tag || '', plan: existing.plan !== false, notes: existing.notes || ''
    } : {
      account: acct0, pair: prefill.pair || PS.calc.instrument, dir: 'long', date: prefill.date || PS.today(), time: PS.nowTime(),
      lots: prefill.lots ? String(prefill.lots) : '', sl: prefill.slPips ? String(prefill.slPips) : '', risk: prefill.risk ? fmt2(prefill.risk) : '',
      outcome: 'win', pips: '', amount: '', tag: '', plan: true, notes: ''
    };
    var riskEdited = !!(existing && existing.risk) || !!prefill.risk;
    var amountEdited = !!existing;

    var tags = Array.from(new Set(PS.journal.trades.map(function (t) { return t.tag; }).filter(Boolean))).slice(0, 30);
    var row = function (label, input, extra) { return '<div class="row' + (extra || '') + '"><label class="t1">' + label + '</label>' + input + '</div>'; };
    var txt = function (id, val, ph, mode) { return '<input type="text" id="' + id + '" value="' + PS.esc(val) + '" placeholder="' + PS.esc(ph || '') + '" inputmode="' + (mode || 'decimal') + '" autocomplete="off">'; };

    var html =
      '<div class="section-cap" style="margin-top:6px">Trade</div><div class="list form">' +
        '<div class="row">' + PS.segHTML('t_acct', PS.ACCOUNTS.map(function (a) { return { v: a, label: a }; }), f.account, 'full lg') + '</div>' +
        row('Pair', PS.segHTML('t_pair', [{ v: 'EURUSD', label: 'EUR/USD' }, { v: 'GBPUSD', label: 'GBP/USD' }], f.pair)) +
        row('Direction', PS.segHTML('t_dir', [{ v: 'long', label: 'Long' }, { v: 'short', label: 'Short' }], f.dir)) +
        row('Date', '<input type="date" id="t_date" value="' + PS.esc(f.date) + '">') +
        row('Time', '<input type="time" id="t_time" value="' + PS.esc(f.time) + '">') +
      '</div>' +
      '<div class="section-cap">Size &amp; risk</div><div class="list form">' +
        row('Lots', txt('t_lots', f.lots, '0.20'), '" id="r_lots') +
        row('Stop loss', txt('t_sl', f.sl, '30') + '<span class="unit">pips</span>') +
        row('Planned risk', txt('t_risk', f.risk, 'auto'), '" id="r_risk') +
      '</div><p class="foot-cap" id="t_riskHint">Planned risk fills in automatically from lots × stop × pip value.</p>' +
      '<div class="section-cap">Result</div><div class="list form">' +
        '<div class="row stack">' + PS.segHTML('t_out', [{ v: 'win', label: '▲ Won' }, { v: 'loss', label: '▼ Lost' }, { v: 'be', label: 'Break-even' }], f.outcome, 'lg') + '</div>' +
        row('Pips gained / lost', txt('t_pips', f.pips, 'optional') + '<span class="unit">pips</span>') +
        row('Net result', txt('t_amt', f.amount, '0.00'), '" id="r_amt') +
        '<div class="row"><span class="t1 dim">R-multiple</span><span class="val num" id="t_r">—</span></div>' +
      '</div><p class="foot-cap">Enter the net result MT5 shows after commission and swap. Pips fill it in automatically as an estimate.</p>' +
      '<div class="section-cap">Review</div><div class="list form">' +
        row('Setup', '<input type="text" id="t_tag" value="' + PS.esc(f.tag) + '" placeholder="e.g. London breakout" list="t_tags" inputmode="text" autocomplete="off">') +
        '<datalist id="t_tags">' + tags.map(function (t) { return '<option value="' + PS.esc(t) + '">'; }).join('') + '</datalist>' +
        '<div class="row"><label class="t1" for="t_plan">Followed my plan</label><input type="checkbox" class="switch" id="t_plan"' + (f.plan ? ' checked' : '') + '></div>' +
        '<div class="row stack"><textarea id="t_notes" placeholder="Notes: why you took it, what you learned">' + PS.esc(f.notes) + '</textarea></div>' +
      '</div>' +
      (existing ? '<div class="list" style="margin-top:24px"><button type="button" class="row danger" id="t_del" style="justify-content:center">Delete trade</button></div>' : '');

    var sh = PS.sheet({ title: existing ? 'Edit trade' : 'Log trade', done: existing ? 'Save' : 'Add', body: html, onDone: save });
    var el = sh.el, $ = function (id) { return el.querySelector('#' + id); };

    function pv() { return PS.pipValue(f.account).value; }
    function calcRisk() {
      var lots = PS.num(f.lots), sl = PS.num(f.sl), v = pv();
      return lots > 0 && sl > 0 && v > 0 ? lots * sl * v : null;
    }
    function signed() {
      var a = Math.abs(PS.num(f.amount));
      if (f.outcome === 'be') return 0;
      if (!(a >= 0)) return NaN;
      return f.outcome === 'loss' ? -a : a;
    }
    function update() {
      if (!riskEdited) { var r = calcRisk(); f.risk = r === null ? '' : fmt2(r); $('t_risk').value = f.risk; }
      var pips = PS.num(f.pips), lots = PS.num(f.lots), v = pv();
      if (!amountEdited && pips >= 0 && lots > 0 && v > 0) { f.amount = fmt2(Math.abs(pips) * lots * v); $('t_amt').value = f.amount; }
      var be = f.outcome === 'be';
      $('t_amt').disabled = be; $('t_pips').disabled = be;
      if (be) { $('t_amt').value = '0'; }
      var pnl = signed(), risk = PS.num(f.risk);
      $('t_r').textContent = risk > 0 && isFinite(pnl) ? PS.r(pnl / risk) : '—';
      $('t_r').className = 'val num ' + PS.cls(pnl);
      $('t_amt').style.color = be ? '' : f.outcome === 'loss' ? 'var(--neg-ink)' : 'var(--pos-ink)';
      $('t_amt').previousElementSibling.textContent = 'Net result (' + PS.curCode(f.account) + ')';
      var okLots = PS.num(f.lots) > 0, okAmt = be || PS.num(f.amount) > 0;
      el.querySelector('#r_lots').classList.toggle('bad', f.lots !== '' && !okLots);
      el.querySelector('#r_amt').classList.toggle('bad', f.amount !== '' && !okAmt);
      sh.setDoneEnabled(!!f.date && okLots && okAmt);
    }
    function save() {
      var pnl = signed();
      var t = existing || { id: PS.uid(), created: Date.now() };
      t.account = f.account; t.pair = f.pair; t.dir = f.dir; t.date = f.date; t.time = f.time;
      t.lots = PS.num(f.lots); t.slPips = PS.num(f.sl) > 0 ? PS.num(f.sl) : null;
      t.risk = PS.num(f.risk) > 0 ? PS.num(f.risk) : null;
      t.pips = f.pips !== '' && isFinite(PS.num(f.pips)) ? (f.outcome === 'loss' ? -Math.abs(PS.num(f.pips)) : Math.abs(PS.num(f.pips))) : null;
      t.pnl = Math.round(pnl * 100) / 100;
      t.tag = f.tag.trim(); t.plan = f.plan; t.notes = f.notes.trim();
      if (!existing) PS.journal.trades.push(t);
      delete t.sample;
      PS.save('journal'); PS.emit('trades');
      PS.toast(existing ? 'Trade updated' : 'Trade logged');
    }

    $('t_acct').addEventListener('segchange', function (e) { f.account = e.detail; update(); });
    $('t_pair').addEventListener('segchange', function (e) { f.pair = e.detail; });
    $('t_dir').addEventListener('segchange', function (e) { f.dir = e.detail; });
    $('t_out').addEventListener('segchange', function (e) { f.outcome = e.detail; if (e.detail !== 'be' && f.amount === '0') { f.amount = ''; $('t_amt').value = ''; } update(); });
    $('t_date').addEventListener('change', function (e) { f.date = e.target.value; update(); });
    $('t_time').addEventListener('change', function (e) { f.time = e.target.value; });
    $('t_lots').addEventListener('input', function (e) { f.lots = e.target.value; update(); });
    $('t_sl').addEventListener('input', function (e) { f.sl = e.target.value; update(); });
    $('t_risk').addEventListener('input', function (e) { f.risk = e.target.value; riskEdited = e.target.value !== ''; update(); });
    $('t_pips').addEventListener('input', function (e) { f.pips = e.target.value; update(); });
    $('t_amt').addEventListener('input', function (e) { f.amount = e.target.value; amountEdited = e.target.value !== ''; update(); });
    $('t_tag').addEventListener('input', function (e) { f.tag = e.target.value; });
    $('t_plan').addEventListener('change', function (e) { f.plan = e.target.checked; });
    $('t_notes').addEventListener('input', function (e) { f.notes = e.target.value; });
    if (existing) $('t_del').addEventListener('click', function () {
      PS.confirm({ title: 'Delete this trade?', message: 'It will be removed from your journal, calendar and stats.', ok: 'Delete', destructive: true })
        .then(function (yes) { if (yes) { sh.close(); PS.deleteTrade(existing.id); } });
    });
    update();
  };
})();
