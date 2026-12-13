/* PipSize — Learn: interactive lessons on the maths of trading. */
(function () {
  'use strict';
  var PS = window.PS, S = window.FXStats;
  var st = { w: 40, R: 3, risk: 1, trades: 100, limit: 10, loss: 20, streakN: 100 };
  var simTimer;

  function slider(id, label, min, max, step, val, fmt) {
    var p = (val - min) / (max - min) * 100;
    return '<div class="slider"><div class="top"><span>' + label + '</span><b id="' + id + '_v">' + fmt(val) + '</b></div>' +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" style="--p:' + p + '%" aria-label="' + PS.esc(label) + '"></div>';
  }
  function bindSlider(el, id, key, fmt, cb) {
    var inp = el.querySelector('#' + id);
    inp.addEventListener('input', function () {
      var v = Number(inp.value); st[key] = v;
      inp.style.setProperty('--p', (v - inp.min) / (inp.max - inp.min) * 100 + '%');
      el.querySelector('#' + id + '_v').textContent = fmt(v);
      cb();
    });
  }
  function lesson(color, icon, title, sub, body) {
    return '<div class="card lesson"><div class="lh"><div class="ic" style="background:' + color + '">' + PS.icon(icon) + '</div><div><h3>' + title + '</h3><p>' + sub + '</p></div></div><div class="body">' + body + '</div></div>';
  }
  var pc0 = function (v) { return v + '%'; };
  var rr = function (v) { return '1:' + v; };
  function riskAmt() {
    var b = PS.calc.brokers[PS.calc.broker];
    var r = PS.num(b.balance) * PS.num(PS.calc.riskPct) / 100;
    return r > 0 ? r : null;
  }

  function edgeOut(el) {
    var w = st.w / 100, e = S.expectancyR(w, st.R), be = S.breakevenWinRate(st.R), ra = riskAmt();
    el.querySelector('#edge_out').innerHTML =
      '<div class="result-band"><div><div class="k">Expectancy</div><div class="v ' + PS.cls(e) + '">' + PS.r(e) + '</div><div class="s">per trade</div></div>' +
      '<div><div class="k">Breakeven win rate</div><div class="v">' + (be * 100).toFixed(1) + '%</div><div class="s">at ' + rr(st.R) + '</div></div></div>' +
      (ra ? '<p class="hint" style="margin:8px 2px 0">Risking ' + PS.money(ra, PS.calc.broker) + ' a trade (your calculator setting), 100 trades like this average out to about <b class="' + PS.cls(e) + '">' + PS.money(e * ra * 100, PS.calc.broker, { sign: true }) + '</b> before costs.</p>' : '') +
      '<div class="verdict ' + (e > 0 ? 'pos' : e < 0 ? 'neg' : '') + '">' + (e > 0 ? '▲ Positive edge' : e < 0 ? '▼ Negative edge: this loses money over time' : '• No edge') + '</div>';
    PS.qa('#be_table tr[data-r]', el).forEach(function (tr) { tr.classList.toggle('sel', Number(tr.dataset.r) === st.R); });
  }

  function streakOut(el) {
    var q = 1 - st.w / 100, n = st.streakN;
    var likely = S.likelyLongestLosingStreak(q, n);
    var rows = [5, 8, 10, 15].map(function (k) {
      var p = S.probLosingStreak(q, n, k);
      return '<tr><td>' + k + ' losses in a row</td><td>' + (p < 0.001 ? '&lt;0.1%' : (p * 100).toFixed(p < 0.1 ? 1 : 0) + '%') + '</td><td class="neg">' + PS.pct(-(1 - S.equityAfterLosses(1, k)) * 100, 1) + '</td><td class="neg">' + PS.pct(-(1 - S.equityAfterLosses(2, k)) * 100, 1) + '</td></tr>';
    }).join('');
    el.querySelector('#streak_out').innerHTML =
      '<div class="result-band"><div><div class="k">Expect a losing run of</div><div class="v">' + likely + ' trades</div><div class="s">more likely than not, in ' + n + ' trades</div></div>' +
      '<div><div class="k">Drawdown from that run</div><div class="v neg">' + PS.pct(-(1 - S.equityAfterLosses(1, likely)) * 100, 1) + '</div><div class="s">risking 1% each time</div></div></div>' +
      '<table class="mini" style="margin-top:12px"><thead><tr><th>In ' + n + ' trades</th><th>Chance</th><th>At 1%</th><th>At 2%</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }

  function recoveryOut(el) {
    var g = S.recoveryGainPct(st.loss);
    el.querySelector('#rec_out').innerHTML = '<div class="result-band"><div><div class="k">Account down</div><div class="v neg">' + PS.pct(-st.loss, 0) + '</div></div>' +
      '<div><div class="k">Gain needed to recover</div><div class="v pos">' + PS.pct(g, 1, true) + '</div></div></div>';
  }

  function simOut(el) {
    clearTimeout(simTimer);
    simTimer = setTimeout(function () {
      var sim = S.monteCarlo({ winRate: st.w / 100, R: st.R, riskPct: st.risk, trades: st.trades, paths: 600, seed: 11, ddLimitPct: st.limit });
      PS.charts.fan(el.querySelector('#sim_chart'), sim, { limit: 1 - st.limit / 100 });
      var f = sim.final, pc = function (v) { return PS.pct((v - 1) * 100, 1, true); };
      el.querySelector('#sim_out').innerHTML =
        '<div class="result-band"><div><div class="k">Median result</div><div class="v ' + PS.cls(f.p50 - 1) + '">' + pc(f.p50) + '</div><div class="s">9 in 10: ' + pc(f.p5) + ' to ' + pc(f.p95) + '</div></div>' +
        '<div><div class="k">Ended in profit</div><div class="v">' + Math.round(sim.probProfit * 100) + '%</div><div class="s">of ' + sim.paths + ' simulated runs</div></div>' +
        '<div><div class="k">Hit the −' + st.limit + '% limit</div><div class="v ' + (sim.probBreach > 0.2 ? 'neg' : '') + '">' + Math.round(sim.probBreach * 100) + '%</div><div class="s">below starting balance</div></div>' +
        '<div><div class="k">Typical worst drawdown</div><div class="v neg">' + PS.pct(-sim.medianMaxDD * 100, 1) + '</div><div class="s">median, peak to trough</div></div></div>';
    }, 60);
  }

  PS.pages.learn = {
    title: 'Learn',
    render: function (el) {
      var acct = PS.viewAccount(), my = S.summarize(PS.tradesFor(acct), 0);
      var hasMine = my.winRate !== null && my.payoff !== null && (my.wins + my.losses) >= 5;
      var h = '<h1 class="large-title">Learn</h1><p class="page-sub">The maths behind every trade. Move the sliders.</p>';

      h += lesson('#0a84ff', '<path d="M4 19h16M7 15l3-4 3 2 4-6"/>', 'Your edge in one number', 'Expectancy: what an average trade is worth',
        '<p>Your win rate alone tells you nothing. A trader who wins 35% of the time can make money, and one who wins 70% can lose it. What matters is how often you win <i>and</i> how big wins are compared with losses.</p>' +
        '<div class="formula">Expectancy (R) = win% × reward − loss% × 1<br>Breakeven win% = 1 ÷ (1 + reward)</div>' +
        slider('l_w', 'Win rate', 5, 90, 1, st.w, pc0) + slider('l_R', 'Reward : risk', 0.5, 6, 0.5, st.R, rr) +
        (hasMine ? '<button class="btn sm tinted" type="button" id="l_mine" style="margin:-2px 0 12px">Use my journal: ' + Math.round(my.winRate * 100) + '% at ' + rr(Math.round(my.payoff * 2) / 2) + '</button>' : '') +
        '<div id="edge_out"></div>' +
        '<table class="mini" id="be_table" style="margin-top:14px"><thead><tr><th>Target</th><th>Breakeven win rate</th><th>At 40% wins</th></tr></thead><tbody>' +
        [1, 2, 3, 4, 5].map(function (R) { var e = S.expectancyR(0.4, R); return '<tr data-r="' + R + '"><td>1:' + R + '</td><td>' + (S.breakevenWinRate(R) * 100).toFixed(1) + '%</td><td class="' + PS.cls(e) + '">' + PS.r(e) + '</td></tr>'; }).join('') +
        '</tbody></table><p class="hint">R means "units of risk". If you risk $60, +3R is +$180 and −1R is −$60. Costs, and targets that don\'t get hit, lower these numbers in practice.</p>');

      h += lesson('#bf5af2', '<path d="M3 12h4l3-8 4 16 3-8h4"/>', 'Losing streaks are normal', 'What randomness does to a good strategy',
        '<p>Even with a real edge, long losing runs are not a sign that something is broken. They are maths. Knowing the numbers in advance helps you stick to your risk instead of revenge-trading.</p>' +
        slider('l_w2', 'Win rate', 5, 90, 1, st.w, pc0) + slider('l_n', 'Number of trades', 20, 500, 10, st.streakN, function (v) { return v + ' trades'; }) +
        '<div id="streak_out"></div><p class="hint">Chances are exact for independent trades with a fixed win rate. Real trades can cluster, which makes streaks more likely, not less.</p>');

      h += lesson('#ff9f0a', '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>', 'Simulate your next ' + st.trades + ' trades', 'Thousands of futures from the same edge',
        '<p>The same win rate and target can lead to very different results over a real run of trades. This simulation replays them hundreds of times, risking a fixed % of your balance each trade.</p>' +
        slider('s_w', 'Win rate', 5, 90, 1, st.w, pc0) + slider('s_R', 'Reward : risk', 0.5, 6, 0.5, st.R, rr) +
        slider('s_risk', 'Risk per trade', 0.25, 5, 0.25, st.risk, function (v) { return v + '%'; }) +
        '<div class="field"><div class="lab"><span>Trades</span></div>' + PS.segHTML('s_n', [{ v: 50, label: '50' }, { v: 100, label: '100' }, { v: 200, label: '200' }], st.trades) + '</div>' +
        '<div class="field"><div class="lab"><span>Loss limit</span><span class="aside">e.g. your prop-firm max loss</span></div>' + PS.segHTML('s_lim', [{ v: 5, label: '5%' }, { v: 8, label: '8%' }, { v: 10, label: '10%' }, { v: 12, label: '12%' }], st.limit) + '</div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin:4px 0 0"><span class="sim-tag">Simulated</span><span class="dim" style="font-size:12px">Touch the chart to inspect</span></div>' +
        '<div id="sim_chart" style="margin-top:8px"></div>' +
        '<div class="legend"><span><i style="background:var(--accent);opacity:.3"></i>9 in 10 runs</span><span><i style="background:var(--accent);opacity:.55"></i>Middle half</span><span><i class="line" style="background:var(--accent)"></i>Median</span><span><i class="line" style="background:var(--neg)"></i>Loss limit</span></div>' +
        '<div id="sim_out" style="margin-top:12px"></div><p class="hint">Simulated outcomes, not a forecast. It assumes every trade either hits the stop (−1R) or the target, with no costs, slippage or partial exits.</p>');

      h += lesson('#e5322b', '<path d="M4 6l7 7 3-3 6 6"/><path d="M20 11v5h-5"/>', 'The drawdown trap', 'Losses are harder to undo than to make',
        '<p>Percentage losses and gains are not symmetrical. Lose 50% and you need +100% just to get back to where you started. This is why small, fixed risk matters more than any setup.</p>' +
        '<div class="formula">Gain needed = loss ÷ (100% − loss)</div>' +
        slider('l_loss', 'Drawdown', 5, 80, 1, st.loss, function (v) { return '−' + v + '%'; }) + '<div id="rec_out"></div>' +
        '<table class="mini" style="margin-top:14px"><thead><tr><th>Risk per trade</th><th>After 5 losses</th><th>After 10</th><th>To recover 10</th></tr></thead><tbody>' +
        [0.5, 1, 2, 5].map(function (r) {
          var a5 = (1 - S.equityAfterLosses(r, 5)) * 100, a10 = (1 - S.equityAfterLosses(r, 10)) * 100;
          return '<tr' + (r === 1 ? ' class="sel"' : '') + '><td>' + r + '%</td><td class="neg">' + PS.pct(-a5, 1) + '</td><td class="neg">' + PS.pct(-a10, 1) + '</td><td>' + PS.pct(S.recoveryGainPct(a10), 1, true) + '</td></tr>';
        }).join('') + '</tbody></table>');

      h += lesson('#30b0c7', '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12h8M12 8v8"/>', 'Pips, points & lots', 'How the calculator gets its number',
        '<p>On EUR/USD and GBP/USD a <b>pip</b> is the 4th decimal place (0.0001). MT5 quotes 5 decimals, so its <b>points</b> are tenths of a pip: <b>10 points = 1 pip</b>.</p>' +
        '<table class="mini" style="margin-bottom:12px"><thead><tr><th>Lot size</th><th>Units</th><th>Value of 1 pip*</th></tr></thead><tbody>' +
        '<tr><td>1.00 standard</td><td>100,000</td><td>$10.00</td></tr><tr><td>0.10 mini</td><td>10,000</td><td>$1.00</td></tr><tr><td>0.01 micro</td><td>1,000</td><td>$0.10</td></tr></tbody></table>' +
        '<div class="formula">Risk $ = balance × risk% ÷ 100<br>Lots  = risk $ ÷ (stop pips × $10)<br><br>$6,000 × 1% = $60<br>$60 ÷ (30 × $10) = 0.20 lots</div>' +
        '<p>The result is always rounded <b>down</b> to your broker\'s lot step, so you never risk more than you planned.</p>' +
        '<p class="hint">*For a USD account. On another account currency the pip value is converted at the current exchange rate.</p>');

      h += lesson('#32d74b', '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/>', 'Planned risk vs real loss', 'Why your stop is not a guarantee',
        '<p>Your stop is an order to close at a price, not a promise to get that price. During news, weekend gaps or thin liquidity, price can jump past your stop and fill you lower. That is <b>slippage</b>.</p>' +
        '<p>Spread and commission are paid on every trade, win or lose. A 1-pip spread on a 10-pip stop is 10% extra risk. On a 50-pip stop it\'s 2%. Tight stops make costs matter much more.</p>' +
        '<p class="hint">The calculator can fit commission and spread inside your risk budget. Turn it on in Broker &amp; account settings.</p>');

      h += '<p class="disclaimer">Educational content only. Nothing here is a recommendation to buy or sell, and no target or win rate guarantees a profit.</p>';
      el.innerHTML = h;

      var syncW = function () {
        ['l_w', 'l_w2', 's_w'].forEach(function (id) { var i = el.querySelector('#' + id); i.value = st.w; i.style.setProperty('--p', (st.w - 5) / 85 * 100 + '%'); el.querySelector('#' + id + '_v').textContent = st.w + '%'; });
        ['l_R', 's_R'].forEach(function (id) { var i = el.querySelector('#' + id); i.value = st.R; i.style.setProperty('--p', (st.R - 0.5) / 5.5 * 100 + '%'); el.querySelector('#' + id + '_v').textContent = rr(st.R); });
      };
      var all = function () { syncW(); edgeOut(el); streakOut(el); simOut(el); };
      bindSlider(el, 'l_w', 'w', pc0, all);
      bindSlider(el, 'l_R', 'R', rr, all);
      bindSlider(el, 'l_w2', 'w', pc0, all);
      bindSlider(el, 'l_n', 'streakN', function (v) { return v + ' trades'; }, function () { streakOut(el); });
      bindSlider(el, 's_w', 'w', pc0, all);
      bindSlider(el, 's_R', 'R', rr, all);
      bindSlider(el, 's_risk', 'risk', function (v) { return v + '%'; }, function () { simOut(el); });
      bindSlider(el, 'l_loss', 'loss', function (v) { return '−' + v + '%'; }, function () { recoveryOut(el); });
      el.querySelector('#s_n').addEventListener('segchange', function (e) { st.trades = Number(e.detail); simOut(el); });
      el.querySelector('#s_lim').addEventListener('segchange', function (e) { st.limit = Number(e.detail); simOut(el); });
      var mine = el.querySelector('#l_mine');
      if (mine) mine.onclick = function () { st.w = Math.round(my.winRate * 100); st.R = Math.min(6, Math.max(0.5, Math.round(my.payoff * 2) / 2)); all(); };
      edgeOut(el); streakOut(el); recoveryOut(el); simOut(el);
    }
  };
})();
