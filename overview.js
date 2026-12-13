/* PipSize — Overview dashboard. */
(function () {
  'use strict';
  var PS = window.PS, S = window.FXStats;
  var lastBal = null;

  var PERIODS = [{ v: '1W', label: '1W' }, { v: '1M', label: '1M' }, { v: '3M', label: '3M' }, { v: 'YTD', label: 'YTD' }, { v: 'ALL', label: 'All' }];
  var PERIOD_TXT = { '1W': 'Past week', '1M': 'Past month', '3M': 'Past 3 months', 'YTD': 'Year to date', 'ALL': 'All time' };
  PS.periodStart = function (p) {
    var t = PS.today();
    if (p === '1W') return PS.addDays(t, -6);
    if (p === '1M') return PS.addDays(t, -29);
    if (p === '3M') return PS.addDays(t, -89);
    if (p === 'YTD') return t.slice(0, 4) + '-01-01';
    return null;
  };

  function greeting() {
    var h = new Date().getHours();
    return (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ' · ' + new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  PS.emptyState = function (title, text, withSample) {
    return '<div class="card empty"><div class="art">' + PS.icon('<path d="M4 18l5-6 4 4 7-9"/><circle cx="20" cy="7" r="1.4" fill="currentColor"/>') + '</div>' +
      '<h3>' + title + '</h3><p>' + text + '</p>' +
      '<button class="btn" type="button" data-act="log">' + PS.icon('<path d="M12 5v14M5 12h14"/>') + 'Log a trade</button>' +
      (withSample ? '<button class="btn tinted" type="button" data-act="sample">Explore with sample data</button>' : '') + '</div>';
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'log') PS.editTrade(null);
    if (b.dataset.act === 'sample') PS.loadSample();
    if (b.dataset.act === 'goto') PS.go(b.dataset.to);
  });

  function tile(k, v, s, cls, extra) {
    return '<div class="tile"><div class="k">' + k + (extra || '') + '</div><div><div class="v ' + (cls || '') + '">' + v + '</div>' + (s ? '<div class="s">' + s + '</div>' : '') + '</div></div>';
  }

  function challenge(acct, allStats) {
    if (!acct) return '';
    var a = PS.journal.accounts[acct];
    var start = PS.startBalance(acct), bal = start + allStats.net;
    var tgt = PS.num(a.target), daily = PS.num(a.daily), maxL = PS.num(a.maxLoss);
    if (!(tgt > 0) && !(daily > 0) && !(maxL > 0)) return '';
    var rows = '';
    if (tgt > 0) {
      var goal = start * tgt / 100, prog = Math.max(0, Math.min(1, allStats.net / goal));
      rows += '<div class="prog-row"><div class="top"><span>Profit target ' + tgt + '%</span><b class="' + PS.cls(allStats.net) + '">' + PS.money(allStats.net, acct, { sign: true }) + '</b></div>' +
        '<div class="progress pos"><i style="width:' + (prog * 100).toFixed(1) + '%"></i></div><div class="bot">' + (prog >= 1 ? 'Target reached ✓' : PS.money(goal - allStats.net, acct) + ' to go · ' + Math.round(prog * 100) + '% complete') + '</div></div>';
    }
    if (maxL > 0) {
      var floor = start * (1 - maxL / 100), room = bal - floor, used = Math.max(0, Math.min(1, (start - bal) / (start * maxL / 100)));
      var tone = room <= 0 ? 'neg' : used > 0.75 ? 'warn' : 'pos';
      rows += '<div class="prog-row"><div class="top"><span>Max loss ' + maxL + '%</span><b>' + (room <= 0 ? '<span class="neg">▼ Breached</span>' : PS.money(room, acct) + ' left') + '</b></div>' +
        '<div class="progress ' + tone + '"><i style="width:' + (used * 100).toFixed(1) + '%"></i></div><div class="bot">Floor ' + PS.money(floor, acct) + ' · ' + Math.round(used * 100) + '% of allowance used</div></div>';
    }
    if (daily > 0) {
      var todayPnl = PS.tradesFor(acct).filter(function (t) { return t.date === PS.today(); }).reduce(function (s, t) { return s + t.pnl; }, 0);
      var lim = start * daily / 100, usedD = Math.max(0, Math.min(1, -todayPnl / lim));
      var toneD = -todayPnl >= lim ? 'neg' : usedD > 0.75 ? 'warn' : 'pos';
      rows += '<div class="prog-row"><div class="top"><span>Today · daily limit ' + daily + '%</span><b class="' + PS.cls(todayPnl) + '">' + PS.money(todayPnl, acct, { sign: true }) + '</b></div>' +
        '<div class="progress ' + toneD + '"><i style="width:' + (usedD * 100).toFixed(1) + '%"></i></div><div class="bot">' + PS.money(Math.max(0, lim + Math.min(0, todayPnl)), acct) + ' of ' + PS.money(lim, acct) + ' daily allowance left</div></div>';
    }
    return '<div class="section-h"><h2>Challenge</h2><span class="pill">' + PS.esc(acct) + '</span></div><div class="card">' + rows +
      '<p class="hint" style="margin:12px 0 0">Based on closed trades and your starting balance. Your firm may measure limits on equity or the start-of-day balance, so check its rules.</p></div>';
  }


  function discipline(acct, trades, startEq) {
    var d = S.disciplineScore(trades, startEq, PS.num(PS.calc.riskPct) || 1);
    if (!d) return '';
    var label = d.score >= 85 ? 'Excellent' : d.score >= 70 ? 'Good' : d.score >= 50 ? 'Needs work' : 'Off plan';
    var tone = d.score >= 70 ? 'pos' : d.score >= 50 ? '' : 'neg';
    var R = 34, c = 2 * Math.PI * R, off = c * (1 - d.score / 100);
    function bar(name, v, note) {
      var p = v === null ? null : Math.round(v * 100);
      return '<div class="prog-row"><div class="top"><span>' + name + '</span><b>' + (p === null ? '<span class="faint">no data</span>' : p + '%') + '</b></div>' +
        '<div class="progress ' + (p === null ? '' : p >= 80 ? 'pos' : p >= 50 ? 'warn' : 'neg') + '"><i style="width:' + (p || 0) + '%"></i></div><div class="bot">' + note + '</div></div>';
    }
    return '<div class="card disc"><div class="disc-top"><div class="score-ring"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="' + R + '" class="bg"/>' +
      '<circle cx="40" cy="40" r="' + R + '" class="fg" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 40 40)"/></svg><b>' + d.score + '</b></div>' +
      '<div><div class="eyebrow">Discipline score</div><div class="disc-label ' + tone + '">' + label + '</div><div class="dim" style="font-size:13px;line-height:1.35">How closely you trade your rules, not how much you make. ' + d.n + ' trades.</div></div></div>' +
      bar('Followed my plan', d.plan, 'Worth 50 points') +
      bar('Risk within ' + (PS.num(PS.calc.riskPct) || 1) + '% rule', d.risk, 'Worth 30 points · planned risk vs balance at the time') +
      bar('Respected stops', d.stops, 'Worth 20 points · losses no bigger than planned risk (+10%)') + '</div>';
  }

  function breakdown(title, groups, acct) {
    if (!groups.length) return '';
    return '<div class="card"><div class="card-h"><h3>' + title + '</h3></div>' + groups.map(function (g) {
      var tot = g.wins + g.losses || 1;
      return '<div class="break-row"><div><div class="n">' + PS.esc(g.key) + '</div><div class="m">' + g.n + ' trade' + (g.n === 1 ? '' : 's') + ' · ' + (g.winRate === null ? '—' : Math.round(g.winRate * 100) + '% won') + '</div></div>' +
        '<div class="r ' + PS.cls(g.net) + '">' + PS.money(g.net, acct, { sign: true }) + '</div>' +
        '<div class="bar"><i class="w" style="width:' + (g.wins / tot * 100) + '%"></i><i class="l" style="width:' + (g.losses / tot * 100) + '%"></i></div></div>';
    }).join('') + '</div>';
  }

  PS.pages.overview = {
    title: 'Overview',
    render: function (el) {
      var acct = PS.viewAccount();
      var accts = PS.ACCOUNTS.map(function (a) { return { v: a, label: a }; });
      if (PS.sameCurrency()) accts.push({ v: 'ALL', label: 'All' });
      var head = '<h1 class="large-title">Overview</h1><p class="page-sub">' + greeting() + '</p>' + PS.segHTML('ov_acct', accts, acct, 'lg acct-switch');
      var all = PS.tradesFor(acct);

      if (!all.length) {
        el.innerHTML = head + PS.emptyState(PS.journal.trades.length ? 'No trades on this account yet' : 'Your trading, by the numbers',
          'Log trades to see your balance curve, win rate, profit factor, drawdown and a calendar of winning and losing days.', !PS.journal.trades.length);
        bind(el); return;
      }

      var start = PS.startBalance(acct);
      var sAll = S.summarize(all, start);
      var from = PS.periodStart(PS.prefs.period);
      var before = from ? all.filter(function (t) { return t.date < from; }) : [];
      var inP = from ? all.filter(function (t) { return t.date >= from; }) : all;
      var pStart = start + before.reduce(function (s, t) { return s + t.pnl; }, 0);
      var sP = S.summarize(inP, pStart);
      var bal = sAll.endEquity;
      var deltaPct = pStart > 0 ? sP.net / pStart * 100 : null;

      var h = head;
      h += '<div class="card hero-bal"><div class="eyebrow"><span>Balance' + (acct === 'ALL' ? ' · all accounts' : '') + '</span><span class="pill">' + PS.curCode(acct) + '</span></div>' +
        '<div class="big-num" id="ov_bal">' + PS.money(bal, acct) + '</div>' +
        '<div class="delta ' + PS.cls(sP.net) + '"><span>' + PS.arrow(sP.net) + ' ' + PS.money(sP.net, acct, { sign: true }) + (deltaPct === null ? '' : ' (' + PS.pct(deltaPct, 2, true) + ')') + '</span><span class="per">' + PERIOD_TXT[PS.prefs.period] + '</span></div>' +
        '<div id="ov_chart"></div>' + PS.segHTML('ov_period', PERIODS, PS.prefs.period, 'period') + '</div>';

      h += challenge(acct === 'ALL' ? null : acct, sAll);
      h += discipline(acct, inP, pStart);

      if (!sP.n) {
        h += '<div class="card"><p class="dim" style="margin:0;text-align:center">No trades in this period. Pick a longer range above.</p></div>';
      } else {
        var days = S.byDay(inP), dayList = Object.keys(days).sort().map(function (k) { return days[k]; });
        var best = dayList.reduce(function (a, d) { return !a || d.pnl > a.pnl ? d : a; }, null);
        var worst = dayList.reduce(function (a, d) { return !a || d.pnl < a.pnl ? d : a; }, null);
        var streakTxt = sP.streak > 0 ? sP.streak + ' won' : sP.streak < 0 ? -sP.streak + ' lost' : '—';
        h += '<div class="section-h"><h2>Performance</h2><span class="dim" style="font-size:15px">' + PERIOD_TXT[PS.prefs.period] + '</span></div>';
        h += '<div class="tiles">' +
          '<div class="tile ring-tile">' + PS.charts.ring(sP.wins, sP.losses, 62) + '<div><div class="k">Win rate</div><div class="v">' + (sP.winRate === null ? '—' : Math.round(sP.winRate * 100) + '%') + '</div><div class="s">' + sP.wins + ' won · ' + sP.losses + ' lost' + (sP.be ? ' · ' + sP.be + ' BE' : '') + '</div></div></div>' +
          tile('Net P&amp;L', PS.money(sP.net, acct, { sign: true, compact: Math.abs(sP.net) >= 1e5 }), sP.n + ' trade' + (sP.n === 1 ? '' : 's'), PS.cls(sP.net)) +
          tile('Profit factor', sP.profitFactor === null ? '—' : sP.profitFactor === Infinity ? '∞' : sP.profitFactor.toFixed(2), 'Won ' + PS.money(sP.grossProfit, acct, { compact: true }) + ' · lost ' + PS.money(-sP.grossLoss, acct, { compact: true }), sP.profitFactor >= 1 ? 'pos' : sP.profitFactor !== null ? 'neg' : '') +
          tile('Expectancy', PS.money(sP.expectancy, acct, { sign: true }), 'per trade' + (sP.avgR !== null ? ' · ' + PS.r(sP.avgR) : ''), PS.cls(sP.expectancy)) +
          tile('Payoff ratio', sP.payoff === null ? '—' : sP.payoff.toFixed(2) + '×', 'Avg win ' + PS.money(sP.avgWin, acct, { compact: true }) + ' · loss ' + PS.money(sP.avgLoss === null ? null : -sP.avgLoss, acct, { compact: true })) +
          tile('Max drawdown', sP.maxDrawdown > 0 ? PS.money(-sP.maxDrawdown, acct) : PS.money(0, acct), PS.pct(-sP.maxDrawdownPct, 1) + ' from peak', sP.maxDrawdown > 0 ? 'neg' : '') +
          tile('Streak', streakTxt, 'Longest: ' + sP.longestWin + ' won · ' + sP.longestLoss + ' lost', sP.streak > 0 ? 'pos' : sP.streak < 0 ? 'neg' : '') +
          tile('Best day', PS.money(best.pnl, acct, { sign: true }), PS.fmtShort(best.date) + ' · worst ' + PS.money(worst.pnl, acct, { sign: true, compact: true }), PS.cls(best.pnl)) +
          '</div>';

        var barDays = dayList.slice(-30);
        h += '<div class="section-h"><h2>Daily P&amp;L</h2><span class="dim" style="font-size:15px">' + barDays.length + ' trading day' + (barDays.length === 1 ? '' : 's') + '</span></div><div class="card"><div id="ov_bars"></div></div>';

        // The maths of your trading
        if (sP.payoff !== null && sP.winRate !== null) {
          var be = S.breakevenWinRate(sP.payoff);
          var edge = sP.winRate - be;
          h += '<div class="card"><div class="insight"><div class="ic">' + PS.icon('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>') + '</div><div>' +
            '<p>Your average win is <b>' + sP.payoff.toFixed(2) + '×</b> your average loss, so you need to win <b>' + Math.round(be * 100) + '%</b> of trades to break even. You are winning <b class="' + (edge >= 0 ? 'pos' : 'neg') + '">' + Math.round(sP.winRate * 100) + '%</b>.</p>' +
            '<p>' + (edge >= 0 ? 'That is ' + Math.round(edge * 100) + ' points of edge on this sample.' : 'That is ' + Math.round(-edge * 100) + ' points short of breakeven on this sample.') + ' Small samples swing a lot: judge it over 50+ trades. <a href="#learn" data-act="goto" data-to="learn" style="color:var(--accent)">Learn the maths →</a></p>' +
            '</div></div></div>';
        }

        h += '<div class="section-h"><h2>Breakdown</h2></div>';
        h += breakdown('By pair', S.groupBy(inP, function (t) { return PS.INSTRUMENTS[t.pair]; }), acct);
        h += breakdown('By direction', S.groupBy(inP, function (t) { return t.dir === 'short' ? 'Short' : 'Long'; }), acct);
        if (inP.some(function (t) { return t.plan === false; })) h += breakdown('Discipline', S.groupBy(inP, function (t) { return t.plan === false ? 'Broke my plan' : 'Followed my plan'; }), acct);
        var tagged = inP.filter(function (t) { return t.tag; });
        if (tagged.length) h += breakdown('By setup', S.groupBy(tagged, function (t) { return t.tag; }).slice(0, 6), acct);
      }

      var recent = S.sortTrades(all).reverse().slice(0, 5);
      h += '<div class="section-h"><h2>Recent trades</h2><button class="link" type="button" data-act="goto" data-to="journal">See all</button></div>' +
        '<div class="list">' + recent.map(PS.tradeRow).join('') + '</div>';
      h += '<p class="disclaimer">Statistics describe your past results. They are not predictions, and they do not account for open positions.</p>';

      el.innerHTML = h;

      // number animation from the previously shown balance
      var balEl = el.querySelector('#ov_bal');
      if (lastBal !== null) { balEl._v = lastBal; PS.animateNumber(balEl, bal, function (v) { return PS.money(v, acct); }); }
      lastBal = bal;

      // charts
      if (sP.n) {
        var pts = sP.curve.map(function (p, i) {
          return i === 0 ? { y: p.equity, label: PS.money(p.equity, acct), sub: 'Start of period' }
            : { y: p.equity, label: PS.money(p.equity, acct), sub: PS.fmtShort(p.date) + ' · <span class="' + PS.cls(p.pnl) + '">' + PS.money(p.pnl, acct, { sign: true }) + '</span>' };
        });
        PS.charts.line(el.querySelector('#ov_chart'), pts, {
          tone: sP.net >= 0 ? 'pos' : 'neg', baseline: pStart, aria: 'Balance over time',
          fmtY: function (v) { return PS.money(v, acct, { compact: true }); },
          axisL: PS.fmtShort(inP.length ? S.sortTrades(inP)[0].date : PS.today()), axisR: PS.fmtShort(S.sortTrades(inP).pop().date)
        });
        var bd = S.byDay(inP), keys = Object.keys(bd).sort().slice(-30);
        PS.charts.bars(el.querySelector('#ov_bars'), keys.map(function (k) {
          var d = bd[k];
          return { value: d.pnl, label: PS.fmtDay(k), sub: '<span class="' + PS.cls(d.pnl) + '">' + PS.arrow(d.pnl) + ' ' + PS.money(d.pnl, acct, { sign: true }) + '</span> · ' + d.n + ' trade' + (d.n === 1 ? '' : 's') };
        }), { aria: 'Daily profit and loss', axisL: PS.fmtShort(keys[0]), axisR: PS.fmtShort(keys[keys.length - 1]) });
      } else {
        el.querySelector('#ov_chart').innerHTML = '<div class="chart-empty">No trades in this period</div>';
      }
      bind(el);
    }
  };

  function bind(el) {
    var a = el.querySelector('#ov_acct');
    if (a) a.addEventListener('segchange', function (e) { PS.prefs.account = e.detail; PS.save('prefs'); lastBal = null; PS.refresh(); });
    var p = el.querySelector('#ov_period');
    if (p) p.addEventListener('segchange', function (e) { PS.prefs.period = e.detail; PS.save('prefs'); PS.refresh(); });
  }
})();
