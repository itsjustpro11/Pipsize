/* PipSize — Position-size calculator page (maths in calc.js). */
(function () {
  'use strict';
  var PS = window.PS, C = window.FXCalc;
  var $ = PS.$, qa = PS.qa;
  var last = null;

  function B() { return PS.calc.brokers[PS.calc.broker]; }
  function acct() { return PS.calc.broker; }
  function money(x) { return PS.money(x, acct()); }
  function pct(x) { return x.toFixed(2) + '%'; }
  function pipsTxt(x) { return (Math.round(x * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' pips'; }
  function save() { PS.save('calc'); }

  function compute() {
    var b = B(), pv = PS.pipValue(acct());
    var r = C.calculate({
      balance: b.balance, riskPct: PS.calc.riskPct, slPips: PS.calc.slPips, rr: PS.calc.rr,
      pipValue: pv.value, contractSize: b.contractSize, minLot: b.minLot, maxLot: b.maxLot, lotStep: b.lotStep,
      commissionPerLot: b.commission, spreadPips: b.spread[PS.calc.instrument], includeCosts: b.includeCosts, currencySymbol: PS.sym(acct())
    });
    if (pv.error) { r.ok = false; r.errors.usdRate = pv.error; delete r.errors.pipValue; }
    return r;
  }

  function render() {
    var b = B(), r = last = compute(), i = r.input;
    PS.setSeg(document.querySelector('[data-bind="broker"]'), PS.calc.broker);
    PS.setSeg(document.querySelector('[data-bind="instrument"]'), PS.calc.instrument);
    PS.setSeg(document.querySelector('[data-bind="rr"]'), PS.calc.rr);
    PS.setSeg(document.querySelector('[data-bind="sizeUnit"]'), PS.calc.sizeUnit);
    var rp = PS.num(PS.calc.riskPct), sl = PS.num(PS.calc.slPips);
    qa('[data-bind="riskChip"] button').forEach(function (x) { x.setAttribute('aria-pressed', Number(x.dataset.v) === rp); });
    qa('[data-bind="slChip"] button').forEach(function (x) { x.setAttribute('aria-pressed', Number(x.dataset.v) === sl); });
    $('balancePrefix').textContent = PS.sym(acct()).trim();
    $('balanceCur').textContent = b.currency;
    $('heroInst').textContent = PS.INSTRUMENTS[PS.calc.instrument];
    $('heroRR').textContent = '1:' + PS.calc.rr;
    qa('#view [data-err]').forEach(function (el) { el.textContent = r.errors[el.dataset.err] || ''; });
    ['balance', 'riskPct', 'slPips'].forEach(function (k) { $(k).parentElement.classList.toggle('bad', !!r.errors[k]); });

    // offer the journal balance (start + closed P&L) when it differs
    var jb = PS.balance(acct()), hasTrades = PS.tradesFor(acct()).length > 0;
    var sync = $('syncBal');
    if (hasTrades && Math.abs(jb - PS.num(b.balance)) > 0.005) {
      sync.classList.remove('hidden');
      sync.innerHTML = PS.icon('<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>', ' style="width:16px;height:16px"') + 'Use journal balance ' + PS.money(jb, acct());
      sync.onclick = function () { b.balance = String(Math.round(jb * 100) / 100); $('balance').value = b.balance; save(); render(); };
    } else sync.classList.add('hidden');

    var lotBtn = $('lotBtn'), alerts = [];
    if (!r.ok) {
      lotBtn.className = 'lot invalid';
      $('lotOut').textContent = '—';
      $('heroSub').textContent = 'Fix the highlighted input';
      ['heroLoss', 'heroLossPct', 'heroProfit', 'tpPips', 'tpProfit'].forEach(function (id) { $(id).textContent = '—'; });
      $('riskAmtLabel').textContent = '';
      Object.keys(r.errors).forEach(function (k) {
        if (['balance', 'riskPct', 'slPips'].indexOf(k) === -1) alerts.push({ level: 'danger', text: k === 'usdRate' ? r.errors[k] : PS.calc.broker + ' settings: ' + r.errors[k] });
      });
      $('rrRows').innerHTML = ''; $('breakdown').innerHTML = ''; $('ticket').innerHTML = '';
      $('logFromCalc').disabled = true; $('logFromCalc').style.opacity = .4;
      renderAlerts(alerts.concat(r.warnings));
      return;
    }
    $('logFromCalc').disabled = false; $('logFromCalc').style.opacity = '';
    var d = r.lotDecimals;
    var asUnits = PS.calc.sizeUnit === 'units';
    var unitsTxt = Math.round(r.units).toLocaleString('en-US');
    var shown = asUnits ? unitsTxt : r.lots.toFixed(d);
    lotBtn.className = 'lot' + (r.lots === 0 ? ' zero' : '') + (asUnits ? ' units' + (shown.length > 7 ? ' long' : '') : '');
    $('lotOut').textContent = shown;
    $('lotUnit').textContent = asUnits ? 'units' : 'lots';
    $('heroSub').textContent = (asUnits ? r.lots.toFixed(d) + ' lots' : unitsTxt + ' units') + ' · ' + money(r.valuePerPip) + ' per pip';
    $('heroLoss').textContent = PS.money(-r.lossAtSL, acct());
    $('heroLossPct').textContent = pct(r.lossAtSLPct);
    $('heroProfit').textContent = PS.money(r.selected.grossProfit, acct(), { sign: true });
    $('riskAmtLabel').textContent = '= ' + money(r.riskAmount);
    $('tpPips').textContent = pipsTxt(r.selected.tpPips);
    $('tpProfit').textContent = PS.money(r.selected.grossProfit, acct(), { sign: true });
    $('rrRows').innerHTML = r.targets.map(function (t) {
      return '<tr class="' + (t.r === PS.calc.rr ? 'sel' : '') + '"><td>1:' + t.r + '</td><td>' + pipsTxt(t.tpPips).replace(' pips', '') + '</td><td>' + money(t.grossProfit) + '</td><td>' + money(t.netProfit) + '</td></tr>';
    }).join('');

    var hasCosts = r.costPerLot > 0;
    var cs = $('costState');
    cs.textContent = hasCosts ? (b.includeCosts ? 'Costs inside budget' : 'Costs on top') : 'Costs not set';
    cs.className = 'pill' + (hasCosts ? '' : ' warn');
    var rows = [
      ['Risk budget', PS.calc.riskPct + '% of ' + money(i.balance), money(r.riskAmount)],
      ['Pip value per 1.00 lot', PS.INSTRUMENTS[PS.calc.instrument] + ' · ' + b.currency + ' account', money(r.pipValue)],
      ['Exact size before rounding', 'risk ÷ (stop × pip value' + (b.includeCosts && hasCosts ? ' + costs' : '') + ')', r.rawLots.toFixed(4)],
      ['Rounded down to step', 'step ' + i.lotStep + ' · min ' + i.minLot + ' · max ' + i.maxLot, r.lots.toFixed(d) + ' lots'],
      ['Loss at stop, before costs', pct(r.lossAtSLPct) + ' of balance', '<span class="neg">' + PS.money(-r.lossAtSL, acct()) + '</span>'],
      ['Est. costs', hasCosts ? 'commission + ' + (PS.num(b.spread[PS.calc.instrument]) || 0) + ' pip spread' : 'add them in broker settings', money(r.estCosts)],
      ['Est. loss at stop incl. costs', pct(r.lossWithCostsPct) + ' of balance', '<span class="neg">' + PS.money(-r.lossWithCosts, acct()) + '</span>'],
      ['Risk left unused by rounding', 'always ≥ 0, never over budget', money(r.unusedRisk)],
      ['Widest stop for the minimum lot', 'at this risk', r.maxSlForMinLot > 0 ? pipsTxt(r.maxSlForMinLot) : '—']
    ];
    $('breakdown').innerHTML = rows.map(function (x) { return '<dt>' + x[0] + '<span class="sub">' + x[1] + '</span></dt><dd>' + x[2] + '</dd>'; }).join('');
    $('ticket').innerHTML = ticketRows(r).map(function (x) { return '<dt>' + x[0] + '</dt><dd class="' + (x[2] || '') + '">' + x[1] + '</dd>'; }).join('');
    renderAlerts(r.warnings);
  }

  function ticketRows(r) {
    return [
      ['Broker', PS.calc.broker + ' · ' + B().currency],
      ['Account balance', money(r.input.balance)],
      ['Risk', r.input.riskPct + '%'],
      ['Amount at risk', '<span class="neg">' + money(r.riskAmount) + '</span>'],
      ['Instrument', PS.INSTRUMENTS[PS.calc.instrument]],
      ['Stop loss', pipsTxt(r.input.slPips)],
      ['Lot size', r.lots.toFixed(r.lotDecimals), PS.calc.sizeUnit === 'units' ? '' : 'hl'],
      ['Contract size', Math.round(r.units).toLocaleString('en-US') + ' units', PS.calc.sizeUnit === 'units' ? 'hl' : ''],
      ['Reward target', '1:' + PS.calc.rr],
      ['Take-profit distance', pipsTxt(r.selected.tpPips)],
      ['Potential profit', '<span class="pos">' + money(r.selected.grossProfit) + '</span>']
    ];
  }
  function renderAlerts(list) {
    var order = { danger: 0, warn: 1, info: 2 };
    list.sort(function (a, b) { return order[a.level] - order[b.level]; });
    $('alerts').innerHTML = list.map(function (a) { return '<div class="alert ' + a.level + '"><span>' + PS.esc(a.text) + '</span></div>'; }).join('');
  }
  function fill() { $('balance').value = B().balance; $('riskPct').value = PS.calc.riskPct; $('slPips').value = PS.calc.slPips; }

  function init() {
    $('balance').addEventListener('input', function (e) { B().balance = e.target.value; save(); render(); });
    $('riskPct').addEventListener('input', function (e) { PS.calc.riskPct = e.target.value; save(); render(); });
    $('slPips').addEventListener('input', function (e) { PS.calc.slPips = e.target.value; save(); render(); });
    qa('#view input[inputmode]').forEach(function (inp) { inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); }); });
    document.querySelector('[data-bind="broker"]').addEventListener('segchange', function (e) { PS.calc.broker = e.detail; fill(); save(); render(); });
    document.querySelector('[data-bind="instrument"]').addEventListener('segchange', function (e) { PS.calc.instrument = e.detail; save(); render(); });
    document.querySelector('[data-bind="rr"]').addEventListener('segchange', function (e) { PS.calc.rr = Number(e.detail); save(); render(); });
    document.querySelector('[data-bind="sizeUnit"]').addEventListener('segchange', function (e) { PS.calc.sizeUnit = e.detail; save(); render(); });
    qa('[data-bind="riskChip"] button').forEach(function (b) { b.addEventListener('click', function () { PS.calc.riskPct = b.dataset.v; $('riskPct').value = b.dataset.v; save(); render(); }); });
    qa('[data-bind="slChip"] button').forEach(function (b) { b.addEventListener('click', function () { PS.calc.slPips = b.dataset.v; $('slPips').value = b.dataset.v; save(); render(); }); });
    qa('.step-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cur = PS.num(PS.calc.slPips); if (!(cur > 0)) cur = 0;
        var next = Math.round((cur + Number(btn.dataset.step)) * 10) / 10;
        if (next < 1) next = cur > 1 ? 1 : cur;
        if (next <= 0) return;
        PS.calc.slPips = String(next); $('slPips').value = PS.calc.slPips; save(); render();
      });
    });
    $('lotBtn').addEventListener('click', function () {
      if (!last || !last.ok || !navigator.clipboard) return;
      var txt = PS.calc.sizeUnit === 'units' ? String(Math.round(last.units)) : last.lots.toFixed(last.lotDecimals);
      navigator.clipboard.writeText(txt).then(function () {
        var el = $('copied'); el.classList.add('show'); setTimeout(function () { el.classList.remove('show'); }, 1200);
      }, function () {});
    });
    $('copyTicket').addEventListener('click', function () {
      if (!last || !last.ok || !navigator.clipboard) return;
      var tmp = document.createElement('div');
      var text = ticketRows(last).map(function (x) { tmp.innerHTML = x[1]; return x[0] + ': ' + tmp.textContent; }).join('\n') +
        '\nLoss at stop (before costs): ' + money(last.lossAtSL) + '\nEst. loss incl. costs: ' + money(last.lossWithCosts) + '\nPlanned risk, not a guaranteed maximum loss.';
      navigator.clipboard.writeText(text).then(function () { PS.toast('Trade ticket copied'); }, function () {});
    });
    $('logFromCalc').addEventListener('click', function () {
      if (!last || !last.ok) return;
      PS.editTrade(null, { account: acct(), pair: PS.calc.instrument, lots: last.lots.toFixed(last.lotDecimals), slPips: PS.calc.slPips, risk: last.lossAtSL });
    });
    $('brokerSettingsBtn').addEventListener('click', function () { PS.openAccountSettings(acct()); });
    PS.on('trades', function () { if (PS.current === 'calc') render(); });
    PS.on('calc', function () { fill(); if (PS.current === 'calc') render(); });
    fill();
  }

  PS.pages.calc = { title: 'Calculator', init: init, render: function () { render(); } };
})();
