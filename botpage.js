/* PipSize — Bot: test the automated strategy on practice or imported prices, then run it on MT5. */
(function () {
  'use strict';
  var PS = window.PS, B = window.FXBot;
  var KEY = 'pipsize.bot.v1';
  var PAIRS = { EURUSD: { start: 1.08, vol: 0.0009 }, GBPUSD: { start: 1.27, vol: 0.0012 } };
  var imported = null;      // { name, bars } kept in memory only
  var last = null;          // last backtest result

  function defaults() {
    return { source: 'practice', pair: 'EURUSD', seed: 11, riskPct: '1', rr: 3, atrMult: '1.5', breakEven: false,
      maxTradesDay: '2', dailyLossPct: '4', maxDDPct: '9', startHour: '7', endHour: '20' };
  }
  var st = (function () {
    var d = defaults();
    try { var s = JSON.parse(localStorage.getItem(KEY) || '{}'); Object.keys(d).forEach(function (k) { if (s[k] !== undefined) d[k] = s[k]; }); } catch (e) { /* ignore */ }
    return d;
  })();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage full */ } }
  PS.bot = { state: st, defaults: defaults };

  var LIMITS = {
    riskPct: [0.1, 2, 'Risk per trade must be between 0.1% and 2%.'],
    atrMult: [0.5, 4, 'Stop multiple must be between 0.5 and 4.'],
    maxTradesDay: [1, 10, 'Trades per day must be 1 to 10.'],
    dailyLossPct: [1, 10, 'Daily loss limit must be 1% to 10%.'],
    maxDDPct: [2, 20, 'Max loss must be 2% to 20%.'],
    startHour: [0, 23, 'Start hour must be 0 to 23.'],
    endHour: [1, 24, 'End hour must be 1 to 24.']
  };
  function validate() {
    var errs = {};
    Object.keys(LIMITS).forEach(function (k) {
      var v = PS.num(st[k]), L = LIMITS[k];
      if (!(v >= L[0] && v <= L[1])) errs[k] = L[2];
    });
    if (!errs.startHour && !errs.endHour && PS.num(st.endHour) <= PS.num(st.startHour)) errs.endHour = 'End hour must be after the start hour.';
    return errs;
  }

  /** Account settings come from the calculator's selected broker profile. */
  function account() {
    var acct = PS.calc.broker, b = PS.calc.brokers[acct], pv = PS.pipValue(acct);
    var sp = PS.num(b.spread && b.spread[st.pair]);
    return { acct: acct, balance: PS.num(b.balance), pipValue: pv.value, pvError: pv.error, minLot: PS.num(b.minLot), maxLot: PS.num(b.maxLot),
      lotStep: PS.num(b.lotStep), commission: PS.num(b.commission) || 0, spread: sp > 0 ? sp : 1.0, spreadSet: sp > 0 };
  }
  function params(a) {
    return { riskPct: PS.num(st.riskPct), rr: Number(st.rr), atrMult: PS.num(st.atrMult), breakEven: !!st.breakEven,
      maxTradesDay: Math.round(PS.num(st.maxTradesDay)), dailyLossPct: PS.num(st.dailyLossPct), maxDDPct: PS.num(st.maxDDPct),
      startHour: Math.round(PS.num(st.startHour)), endHour: Math.round(PS.num(st.endHour)),
      balance: a.balance, pipValue: a.pipValue, minLot: a.minLot, maxLot: a.maxLot, lotStep: a.lotStep,
      commissionPerLot: a.commission, spreadPips: a.spread, maxSpread: Math.max(2, a.spread * 2) };
  }
  function bars() {
    if (st.source === 'import') return imported ? imported.bars : null;
    var p = PAIRS[st.pair];
    return B.practiceBars({ seed: Number(st.seed) || 1, n: 4000, start: p.start, vol: p.vol });
  }

  /* ------------------------------------------------------------ markup helpers */
  function rule(n, title, text) {
    return '<div class="bot-rule"><span class="n">' + n + '</span><div><b>' + title + '</b><p>' + text + '</p></div></div>';
  }
  function field(key, label, unit, mode) {
    return '<div class="row" data-bot="' + key + '"><label class="t1" for="b_' + key + '">' + label + '</label>' +
      '<input type="text" id="b_' + key + '" data-k="' + key + '" value="' + PS.esc(st[key]) + '" inputmode="' + (mode || 'decimal') + '" autocomplete="off">' +
      (unit ? '<span class="unit">' + unit + '</span>' : '') + '</div>';
  }
  function step(n, html) { return '<li><span class="n">' + n + '</span><div>' + html + '</div></li>'; }
  function fmtDate(t) { return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }

  /* ------------------------------------------------------------ results */
  function renderResults(el) {
    var out = el.querySelector('#bt_out');
    var a = account();
    if (!last) { out.innerHTML = ''; return; }
    var r = last, s = r.stats, acct = a.acct, cur = function (x, o) { return PS.money(x, acct, o); };
    var net = s.n ? s.net : 0, netPct = net / r.params.balance * 100;
    var verdict;
    if (r.halted) verdict = '<div class="verdict neg">▼ Stopped by the max-loss guard on ' + fmtDate(r.halted.t) + '. On a funded account this would have ended the challenge.</div>';
    else if (s.n < 30) verdict = '<div class="verdict">• Only ' + s.n + ' trades. Too few to judge any strategy: you need 100 or more.</div>';
    else if (s.expectancy > 0) verdict = '<div class="verdict pos">▲ Positive over this test. That is not a forecast: test other periods and run it on demo first.</div>';
    else verdict = '<div class="verdict neg">▼ Lost money over this test after costs.</div>';

    var h = '<div class="section-h"><h2>Results</h2><span class="sim-tag">' + (r.source === 'import' ? 'Backtest' : 'Simulated') + '</span></div>' +
      '<div class="card bt-hero"><div class="k">Net result · ' + s.n + ' trades</div>' +
      '<div class="v ' + PS.cls(net) + '">' + PS.arrow(net) + ' ' + cur(net, { sign: true }) + '</div>' +
      '<div class="s">' + PS.pct(netPct, 1, true) + ' on ' + cur(r.params.balance) + ' · ' + fmtDate(r.from) + ' to ' + fmtDate(r.to) + '</div>' +
      '<div id="bt_chart" style="margin-top:10px"></div>' + verdict + '</div>' +
      '<div class="tiles">' +
      tile('Win rate', s.winRate === null ? '—' : Math.round(s.winRate * 100) + '%', s.wins + ' won · ' + s.losses + ' lost' + (s.be ? ' · ' + s.be + ' even' : '')) +
      tile('Breakeven win rate', (100 / (1 + r.params.rr)).toFixed(0) + '%', 'needed at 1:' + r.params.rr + ' before costs') +
      tile('Profit factor', s.profitFactor === null ? '—' : s.profitFactor === Infinity ? '∞' : s.profitFactor.toFixed(2), 'gross won ÷ gross lost') +
      tile('Expectancy', s.avgR === null ? '—' : PS.r(s.avgR), 'average per trade', PS.cls(s.avgR)) +
      tile('Max drawdown', s.maxDrawdown ? PS.pct(-s.maxDrawdownPct, 1) : '0%', s.maxDrawdown ? cur(-s.maxDrawdown) + ' peak to trough' : 'none', s.maxDrawdown ? 'neg' : '') +
      tile('Longest losing run', s.longestLoss + (s.longestLoss === 1 ? ' trade' : ' trades'), 'in a row') +
      '</div>';

    var sk = r.skipped, skipRows = [
      ['Outside trading hours', sk.session], ['Daily trade limit', sk.maxTrades], ['Daily loss limit', sk.dailyLoss],
      ['Spread too wide', sk.spread], ['Stop wider than 50 pips', sk.tooWide], ['Lot below broker minimum', sk.belowMin]
    ].filter(function (x) { return x[1] > 0; });
    h += '<div class="card"><div class="card-h"><h3>What the bot did</h3><span class="sub">' + r.bars.toLocaleString('en-US') + ' hourly bars</span></div>' +
      '<table class="mini"><tbody><tr><td>Setups found</td><td>' + sk.signals + '</td></tr><tr><td>Trades taken</td><td>' + s.n + '</td></tr>' +
      skipRows.map(function (x) { return '<tr><td class="dim">Skipped: ' + x[0] + '</td><td>' + x[1] + '</td></tr>'; }).join('') +
      '<tr><td>Hit target</td><td>' + r.trades.filter(function (t) { return t.reason === 'Target'; }).length + '</td></tr>' +
      '<tr><td>Hit stop</td><td>' + r.trades.filter(function (t) { return /^Stop/.test(t.reason); }).length + '</td></tr>' +
      (r.params.breakEven ? '<tr><td>Closed at entry (break-even)</td><td>' + r.trades.filter(function (t) { return /Break-even/.test(t.reason); }).length + '</td></tr>' : '') +
      '<tr><td>Costs paid</td><td class="neg">' + cur(-r.trades.reduce(function (x, t) { return x + t.lots * (r.params.commissionPerLot + r.params.spreadPips * r.params.pipValue); }, 0)) + '</td></tr>' +
      '</tbody></table><p class="hint">Costs: ' + r.params.spreadPips + '-pip spread' + (r.params.commissionPerLot ? ' + ' + cur(r.params.commissionPerLot) + ' commission per lot' : '') + '. Stops are filled at the stop price unless the bar opens beyond it (a gap).</p></div>';

    if (r.trades.length) {
      var list = r.trades.slice(-40).reverse();
      h += '<div class="section-h"><h2>Trades</h2><button type="button" class="link" id="bt_csv">Export CSV</button></div><div class="list">' +
        list.map(function (t) {
          var o = t.pnl > 0.005 ? 'win' : t.pnl < -0.005 ? 'loss' : 'be';
          return '<div class="row trade-row"><span class="badge ' + o + '">' + (o === 'win' ? '▲' : o === 'loss' ? '▼' : '•') + '</span>' +
            '<span class="grow"><span class="t1">' + (t.dir === 'long' ? 'Buy' : 'Sell') + ' ' + t.lots.toFixed(2) + ' · ' + PS.esc(t.reason) + '</span>' +
            '<span class="t2 dim" style="display:block">' + fmtDate(t.entryTime) + ' ' + t.time + ' · stop ' + t.slPips + ' pips</span></span>' +
            '<span class="amt ' + PS.cls(t.pnl) + '">' + cur(t.pnl, { sign: true }) + '<small>' + PS.r(t.R) + '</small></span></div>';
        }).join('') + '</div>' + (r.trades.length > 40 ? '<p class="hint">Showing the latest 40 of ' + r.trades.length + '. Export CSV for all of them.</p>' : '');
    }
    out.innerHTML = h;

    var pts = r.equity.map(function (p, i) { return { y: p.v, label: i ? 'After trade ' + i : 'Start', sub: cur(p.v) + ' · ' + fmtDate(p.t) }; });
    if (pts.length < 2) pts.push({ y: pts[0].y, label: 'End', sub: cur(pts[0].y) });
    PS.charts.line(out.querySelector('#bt_chart'), pts, { height: 160, tone: net >= 0 ? 'pos' : 'neg', baseline: r.params.balance,
      fmtY: function (v) { return cur(v, { compact: true }); }, axisL: 'Start', axisR: s.n + ' trades', aria: 'Backtest balance' });
    var csv = out.querySelector('#bt_csv');
    if (csv) csv.onclick = function () {
      var rows = [['entry_time', 'exit_time', 'direction', 'lots', 'entry', 'stop', 'target', 'exit', 'stop_pips', 'pips', 'pnl', 'R', 'reason']].concat(r.trades.map(function (t) {
        return [new Date(t.entryTime).toISOString().slice(0, 16), new Date(t.exitTime).toISOString().slice(0, 16), t.dir, t.lots, t.entry.toFixed(5), t.sl.toFixed(5), t.tp.toFixed(5), t.exit.toFixed(5), t.slPips, t.pips, t.pnl.toFixed(2), t.R === null ? '' : t.R.toFixed(2), t.reason];
      }));
      PS.shareFile('pipsize-bot-backtest.csv', rows.map(function (x) { return x.join(','); }).join('\n'), 'text/csv');
    };
  }
  function tile(k, v, s, cls) { return '<div class="tile"><div class="k">' + k + '</div><div><div class="v ' + (cls || '') + '">' + v + '</div><div class="s">' + s + '</div></div></div>'; }

  function run(el) {
    var errs = validate();
    PS.qa('[data-bot]', el).forEach(function (row) { row.classList.toggle('bad', !!errs[row.dataset.bot]); });
    var msg = el.querySelector('#bt_err');
    var a = account();
    var problems = Object.keys(errs).map(function (k) { return errs[k]; });
    if (!(a.balance > 0)) problems.push('Set a balance in the Calculator first.');
    if (!(a.pipValue > 0)) problems.push(a.pvError || 'Pip value is not set for ' + a.acct + '.');
    var data = bars();
    if (!data) problems.push('Import a price file first, or switch to Practice prices.');
    if (problems.length) { msg.innerHTML = problems.map(PS.esc).join('<br>'); msg.hidden = false; return; }
    msg.hidden = true;
    var btn = el.querySelector('#bt_run');
    btn.classList.add('busy'); btn.disabled = true;
    setTimeout(function () {
      last = B.backtest(data, params(a));
      last.source = st.source;
      renderResults(el);
      btn.classList.remove('busy'); btn.disabled = false;
      var top = el.querySelector('#bt_out').getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top: top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, 30);
  }

  function dataCard() {
    if (st.source === 'import') {
      return '<div class="list form"><div class="row"><span class="t1">' + (imported ? PS.esc(imported.name) : 'No file yet') + '</span>' +
        '<label class="btn sm tinted file-btn">' + (imported ? 'Replace' : 'Choose file') + '<input type="file" id="bt_file" accept=".csv,.txt,text/csv,text/plain"></label></div>' +
        (imported ? '<div class="row"><span class="t1 dim">Bars</span><span class="val num">' + imported.bars.length.toLocaleString('en-US') + ' · ' + fmtDate(imported.bars[0].t) + ' to ' + fmtDate(imported.bars[imported.bars.length - 1].t) + '</span></div>' : '') +
        '</div><p class="hint">Use <b>H1 bars</b>. In MT5 on a computer: View → Symbols → Bars → pick the symbol and H1 → Request → Export Bars. CSV files with date, open, high, low and close columns also work. The file stays on this device.</p>';
    }
    return '<div class="list form"><div class="row"><span class="t1">Pair</span>' + PS.segHTML('bt_pair', [{ v: 'EURUSD', label: 'EUR/USD' }, { v: 'GBPUSD', label: 'GBP/USD' }], st.pair, 'full') + '</div>' +
      '<div class="row"><span class="t1">Price set #' + PS.esc(st.seed) + '</span><button type="button" class="btn sm tinted" id="bt_seed">New prices</button></div></div>' +
      '<p class="hint">About 8 months of made-up hourly prices. They are random, so no strategy has a real edge on them: use them to see how the risk rules, streaks and drawdowns behave. Import real MT5 history to test the strategy itself.</p>';
  }

  function heroHTML() {
    var a = account(), p = params(a), risk = a.balance * p.riskPct / 100;
    return '<div class="bh-top"><div class="bot-badge" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16h5"/></svg></div>' +
        '<div><h3>Trend Pullback</h3><p>EUR/USD · GBP/USD · 1-hour chart</p></div></div>' +
        rule(1, 'Trend', 'Buys only when the 50 EMA is above the 200 EMA and price is above the 200. Sells only in the opposite case.') +
        rule(2, 'Pullback', 'Waits for a dip: buys when RSI(14) climbs back above 40, sells when it drops back below 60.') +
        rule(3, 'Stop', 'Stop = 1-hour ATR × ' + PS.esc(st.atrMult) + ', at least 8 pips. Skips the trade if the stop would be wider than 50 pips.') +
        rule(4, 'Target', 'Target = stop × ' + st.rr + ' (1:' + st.rr + '). Size = ' + PS.esc(st.riskPct) + '% of balance' + (risk > 0 ? ' (' + PS.money(risk, a.acct) + ')' : '') + ', rounded down to the lot step.') +
        '<div class="bot-guards"><span class="pill">Max ' + PS.esc(st.maxTradesDay) + ' trades/day</span><span class="pill">Daily stop −' + PS.esc(st.dailyLossPct) + '%</span><span class="pill">Max loss −' + PS.esc(st.maxDDPct) + '%</span><span class="pill">' + PS.esc(st.startHour) + ':00–' + PS.esc(st.endHour) + ':00</span></div>';
  }
  function inputsHTML() {
    return [['InpRiskPct', st.riskPct], ['InpRR', st.rr], ['InpATRMult', st.atrMult], ['InpBreakEven', st.breakEven ? 'true' : 'false'], ['InpMaxTradesDay', st.maxTradesDay],
          ['InpDailyLossPct', st.dailyLossPct], ['InpMaxLossPct', st.maxDDPct], ['InpStartHour', st.startHour], ['InpEndHour', st.endHour]]
          .map(function (x) { return '<tr><td class="mono">' + x[0] + '</td><td>' + PS.esc(x[1]) + '</td></tr>'; }).join('');
  }

  PS.pages.bot = {
    title: 'Bot',
    render: function (el) {
      var a = account();
      var h = '<h1 class="large-title">Bot</h1><p class="page-sub">A fully automated strategy for MT5. Test it here first.</p>';

      h += '<div class="card bot-hero" id="bot_hero">' + heroHTML() + '</div>';

      h += '<div class="section-h"><h2>Backtest</h2></div>' +
        '<div class="field"><div class="lab"><span>Prices</span></div>' + PS.segHTML('bt_src', [{ v: 'practice', label: 'Practice prices' }, { v: 'import', label: 'My MT5 data' }], st.source) + '</div>' +
        '<div id="bt_data">' + dataCard() + '</div>' +
        '<div class="section-cap">Strategy</div><div class="list form">' +
        '<div class="row"><span class="t1">Reward : risk</span>' + PS.segHTML('bt_rr', [{ v: 3, label: '1:3' }, { v: 4, label: '1:4' }, { v: 5, label: '1:5' }], st.rr) + '</div>' +
        field('atrMult', 'Stop size', '× ATR') +
        '<div class="row"><label class="t1" for="b_be">Move stop to entry at +1R</label><input type="checkbox" class="switch" id="b_be"' + (st.breakEven ? ' checked' : '') + '></div></div>' +
        '<div class="section-cap">Risk guards</div><div class="list form">' +
        field('riskPct', 'Risk per trade', '%') + field('maxTradesDay', 'Max trades per day', '', 'numeric') +
        field('dailyLossPct', 'Daily loss limit', '%') + field('maxDDPct', 'Total loss limit', '%') +
        field('startHour', 'First trading hour', ':00', 'numeric') + field('endHour', 'Last trading hour', ':00', 'numeric') + '</div>' +
        '<p class="hint">Balance, lot limits, pip value and costs come from your ' + PS.esc(a.acct) + ' settings in the Calculator' + (a.spreadSet ? '' : ' (no spread set, so a 1-pip spread is assumed)') + '. Hours are broker server time.</p>' +
        '<div class="err-box" id="bt_err" hidden></div>' +
        '<button type="button" class="btn" id="bt_run" style="margin-top:16px"><span class="lbl">Run backtest</span><span class="spin" aria-hidden="true"></span></button>' +
        '<div id="bt_out"></div>';

      h += '<div class="section-h"><h2>Run it on MT5</h2></div><div class="card"><ol class="steps">' +
        step(1, '<b>Use MT5 on a Windows PC or a VPS.</b> The iPhone MT5 app cannot run bots. A VPS keeps it running when your computer is off. You can still watch trades from your iPhone.') +
        step(2, 'Get <b>PipSizeBot.mq5</b> below. In MT5: File → Open Data Folder → MQL5 → Experts, and paste it there. Open it in MetaEditor and press <b>Compile</b>.') +
        step(3, '<b>Backtest it first:</b> View → Strategy Tester → Expert: PipSizeBot, Symbol EURUSD, Timeframe H1, Modelling "Every tick based on real ticks", at least 2 years.') +
        step(4, 'Drag it onto an <b>EURUSD H1</b> chart on a <b>demo account</b>. Turn on <b>Algo Trading</b> in the toolbar. Run it on demo for at least a month.') +
        step(5, 'Only then consider a live or funded account. <b>Check your FundedNext or FXTM account rules on Expert Advisors first.</b> Use a different Magic number for each chart.') +
        '</ol><button type="button" class="btn tinted" id="bt_ea">Get PipSizeBot.mq5</button>' +
        '<div class="section-cap" style="margin:18px 4px 7px">Your settings in MT5 (Inputs tab)</div>' +
        '<table class="mini" id="bt_inputs"><tbody>' + inputsHTML() +
        '</tbody></table></div>';

      h += '<div class="section-h"><h2>Practise on BacktestingMax</h2></div><div class="card"><ol class="steps">' +
        step(1, 'Open an <b>EUR/USD 1-hour</b> chart and pick a start date in the past.') +
        step(2, 'Add indicators: <b>EMA 50</b>, <b>EMA 200</b>, <b>RSI 14</b> with lines at 40 and 60, and <b>ATR 14</b>.') +
        step(3, 'Step forward bar by bar. Only act on a <b>closed</b> bar that matches rules 1 and 2 above. Enter at the next bar\'s open.') +
        step(4, 'Stop = ATR × ' + PS.esc(st.atrMult) + ' in pips (minimum 8). Get the lot size from the <b>Calculator</b>, set the target at 1:' + st.rr + '.') +
        step(5, 'Do at least 100 trades. Compare your win rate and drawdown with the backtest here. Manual replay shows you how it <i>feels</i> to follow the rules through a losing run.') +
        '</ol><p class="hint">Log practice trades with the setup name "Practice" so they don\'t mix with your real results, or keep them in a separate account.</p></div>';

      h += '<div class="card warn-card"><h3>Before you let it trade real money</h3><ul>' +
        '<li>Past results, and results on practice prices, do not predict future results. Every strategy has losing periods.</li>' +
        '<li>The bot has no news filter. Consider switching it off around big releases like NFP and rate decisions.</li>' +
        '<li>Stops can slip in fast markets and over weekends, so a loss can be bigger than planned.</li>' +
        '<li>Never raise the risk to "win back" losses. The guards are there to protect the account.</li></ul></div>' +
        '<p class="disclaimer">Educational tool. PipSize does not give trade recommendations, and nothing here guarantees a profit. You are responsible for any account you run the bot on.</p>';

      el.innerHTML = h;
      bind(el);
      if (last) renderResults(el);
    }
  };

  function bind(el) {
    el.querySelector('#bt_src').addEventListener('segchange', function (e) { st.source = e.detail; save(); el.querySelector('#bt_data').innerHTML = dataCard(); bindData(el); });
    el.querySelector('#bt_rr').addEventListener('segchange', function (e) { st.rr = Number(e.detail); save(); refreshText(el); });
    el.querySelector('#b_be').addEventListener('change', function (e) { st.breakEven = e.target.checked; save(); refreshText(el); });
    PS.qa('input[data-k]', el).forEach(function (inp) {
      inp.addEventListener('input', function () { st[inp.dataset.k] = inp.value.trim(); save(); inp.closest('.row').classList.remove('bad'); });
      inp.addEventListener('input', function () { refreshText(el); });
    });
    el.querySelector('#bt_run').addEventListener('click', function () { run(el); });
    el.querySelector('#bt_ea').addEventListener('click', function () {
      fetch('PipSizeBot.mq5').then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
        .then(function (t) { PS.shareFile('PipSizeBot.mq5', t, 'text/plain'); })
        .catch(function () { PS.toast('Couldn\'t load the file. Connect once, then try again'); });
    });
    bindData(el);
  }
  // Update the rule summary and the MT5 inputs table in place (keeps focus and results).
  function refreshText(el) {
    el.querySelector('#bot_hero').innerHTML = heroHTML();
    el.querySelector('#bt_inputs tbody').innerHTML = inputsHTML();
  }
  function bindData(el) {
    var pair = el.querySelector('#bt_pair');
    if (pair) pair.addEventListener('segchange', function (e) { st.pair = e.detail; save(); });
    var seed = el.querySelector('#bt_seed');
    if (seed) seed.addEventListener('click', function () { st.seed = (Number(st.seed) || 1) + 1; save(); el.querySelector('#bt_data').innerHTML = dataCard(); bindData(el); run(el); });
    var file = el.querySelector('#bt_file');
    if (file) file.addEventListener('change', function () {
      var f = file.files && file.files[0]; if (!f) return;
      if (f.size > 25 * 1024 * 1024) { PS.toast('File too large (max 25 MB)'); return; }
      var rd = new FileReader();
      rd.onload = function () {
        var res = B.parseBars(rd.result);
        if (res.error) { var m = el.querySelector('#bt_err'); m.textContent = res.error; m.hidden = false; return; }
        imported = { name: f.name, bars: res.bars };
        el.querySelector('#bt_err').hidden = true;
        el.querySelector('#bt_data').innerHTML = dataCard(); bindData(el);
        PS.toast('Loaded ' + res.bars.length.toLocaleString('en-US') + ' bars' + (res.skipped ? ' (' + res.skipped + ' rows skipped)' : ''));
      };
      rd.readAsText(f);
    });
  }
})();
