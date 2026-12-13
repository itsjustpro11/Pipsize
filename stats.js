/*
 * PipSize — journal statistics and trading-maths helpers.
 * Pure functions, no DOM. Used by the app (window.FXStats) and by the Node tests.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FXStats = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var EPS = 1e-9;

  function outcome(pnl) { return pnl > EPS ? 'win' : pnl < -EPS ? 'loss' : 'be'; }

  function tradeKey(t) { return (t.date || '') + 'T' + (t.time || '00:00'); }

  function sortTrades(trades) {
    return trades.slice().sort(function (a, b) {
      var k = tradeKey(a).localeCompare(tradeKey(b));
      return k !== 0 ? k : (a.created || 0) - (b.created || 0);
    });
  }

  /** R-multiple: result as a multiple of the planned risk. null when risk is unknown. */
  function rMultiple(t) { return t.risk > 0 ? t.pnl / t.risk : null; }

  /**
   * Summary statistics over a list of trades.
   * Win rate counts wins ÷ (wins + losses): break-even trades are excluded from it.
   * Drawdown is measured on the closed-trade equity curve starting at startEquity.
   */
  function summarize(trades, startEquity) {
    startEquity = startEquity || 0;
    var ts = sortTrades(trades);
    var s = {
      n: ts.length, wins: 0, losses: 0, be: 0,
      grossProfit: 0, grossLoss: 0, net: 0,
      rSum: 0, rCount: 0,
      maxDrawdown: 0, maxDrawdownPct: 0,
      streak: 0, longestWin: 0, longestLoss: 0,
      curve: [{ i: 0, date: null, equity: startEquity, pnl: 0 }]
    };
    var eq = startEquity, peak = startEquity;
    ts.forEach(function (t, idx) {
      var p = Number(t.pnl) || 0;
      var o = outcome(p);
      if (o === 'win') {
        s.wins++; s.grossProfit += p;
        s.streak = s.streak > 0 ? s.streak + 1 : 1;
        s.longestWin = Math.max(s.longestWin, s.streak);
      } else if (o === 'loss') {
        s.losses++; s.grossLoss += p;
        s.streak = s.streak < 0 ? s.streak - 1 : -1;
        s.longestLoss = Math.max(s.longestLoss, -s.streak);
      } else {
        s.be++; // break-even leaves the streak unchanged
      }
      s.net += p;
      eq += p;
      if (eq > peak) peak = eq;
      var dd = peak - eq;
      if (dd > s.maxDrawdown) s.maxDrawdown = dd;
      if (peak > 0 && dd / peak * 100 > s.maxDrawdownPct) s.maxDrawdownPct = dd / peak * 100;
      var r = rMultiple(t);
      if (r !== null) { s.rSum += r; s.rCount++; }
      s.curve.push({ i: idx + 1, date: t.date, equity: eq, pnl: p, id: t.id });
    });
    var decisive = s.wins + s.losses;
    s.endEquity = eq;
    s.winRate = decisive ? s.wins / decisive : null;
    s.profitFactor = s.grossLoss < -EPS ? s.grossProfit / -s.grossLoss : (s.grossProfit > EPS ? Infinity : null);
    s.avgWin = s.wins ? s.grossProfit / s.wins : null;
    s.avgLoss = s.losses ? s.grossLoss / s.losses : null;
    s.payoff = s.wins && s.losses ? s.avgWin / -s.avgLoss : null;
    s.expectancy = s.n ? s.net / s.n : null;
    s.avgR = s.rCount ? s.rSum / s.rCount : null;
    return s;
  }

  /** Map of 'YYYY-MM-DD' → { date, pnl, n, wins, losses, be, trades } */
  function byDay(trades) {
    var m = {};
    sortTrades(trades).forEach(function (t) {
      var d = m[t.date] || (m[t.date] = { date: t.date, pnl: 0, n: 0, wins: 0, losses: 0, be: 0, trades: [] });
      var p = Number(t.pnl) || 0;
      d.pnl += p; d.n++; d.trades.push(t);
      var o = outcome(p);
      if (o === 'win') d.wins++; else if (o === 'loss') d.losses++; else d.be++;
    });
    return m;
  }

  /** Group trades by a key function → sorted list of { key, net, n, wins, losses, winRate } */
  function groupBy(trades, keyFn) {
    var m = {};
    trades.forEach(function (t) {
      var k = keyFn(t);
      var g = m[k] || (m[k] = { key: k, net: 0, n: 0, wins: 0, losses: 0 });
      var p = Number(t.pnl) || 0;
      g.net += p; g.n++;
      var o = outcome(p);
      if (o === 'win') g.wins++; else if (o === 'loss') g.losses++;
    });
    return Object.keys(m).map(function (k) {
      var g = m[k];
      g.winRate = g.wins + g.losses ? g.wins / (g.wins + g.losses) : null;
      return g;
    }).sort(function (a, b) { return b.net - a.net; });
  }


  /**
   * Discipline score, 0–100. Transparent weighting:
   *   50 pts  plan adherence   — share of trades marked "followed my plan"
   *   30 pts  risk control     — share of trades whose planned risk was within 110 % of your risk % of the balance at the time
   *   20 pts  stop respect     — share of losing trades that lost no more than 110 % of the planned risk
   * Components with no data score neutral (risk 50 %, stops 100 %). Needs at least 3 trades.
   */
  function disciplineScore(trades, startEquity, riskPct) {
    var ts = sortTrades(trades);
    if (ts.length < 3) return null;
    var eq = startEquity, planOk = 0, riskKnown = 0, riskOk = 0, lossKnown = 0, lossOk = 0;
    ts.forEach(function (t) {
      if (t.plan !== false) planOk++;
      if (t.risk > 0 && eq > 0) { riskKnown++; if (t.risk / eq * 100 <= riskPct * 1.1 + 1e-9) riskOk++; }
      if (t.pnl < 0 && t.risk > 0) { lossKnown++; if (-t.pnl <= t.risk * 1.1 + 1e-9) lossOk++; }
      eq += Number(t.pnl) || 0;
    });
    var plan = planOk / ts.length, risk = riskKnown ? riskOk / riskKnown : null, stops = lossKnown ? lossOk / lossKnown : null;
    var score = 50 * plan + 30 * (risk === null ? 0.5 : risk) + 20 * (stops === null ? 1 : stops);
    return { score: Math.round(score), plan: plan, risk: risk, stops: stops, n: ts.length, riskKnown: riskKnown, lossKnown: lossKnown };
  }

  /* ---------------- learning maths ---------------- */

  /** Win rate needed to break even at a reward:risk of R (ignoring costs). */
  function breakevenWinRate(R) { return 1 / (1 + R); }

  /** Expected result per trade, in R, for win rate w (0–1) and reward:risk R. */
  function expectancyR(w, R) { return w * R - (1 - w); }

  /** Gain (%) needed to recover a loss of lossPct (%). */
  function recoveryGainPct(lossPct) { return lossPct >= 100 ? Infinity : lossPct / (100 - lossPct) * 100; }

  /** Fraction of equity left after k consecutive losses risking riskPct each time (compounded). */
  function equityAfterLosses(riskPct, k) { return Math.pow(1 - riskPct / 100, k); }

  /**
   * Probability of at least one run of k or more consecutive losses in n independent trades,
   * each lost with probability q. Exact dynamic programme over the current run length.
   */
  function probLosingStreak(q, n, k) {
    if (k <= 0) return 1;
    if (k > n) return 0;
    var p = new Array(k).fill(0);
    p[0] = 1;
    for (var t = 0; t < n; t++) {
      var next = new Array(k).fill(0);
      var alive = 0;
      for (var j = 0; j < k; j++) alive += p[j];
      next[0] = alive * (1 - q);
      for (var j2 = 0; j2 < k - 1; j2++) next[j2 + 1] = p[j2] * q;
      p = next; // mass that reached k is absorbed (the event happened)
    }
    var survive = p.reduce(function (a, b) { return a + b; }, 0);
    return 1 - survive;
  }

  /** Longest losing streak you should expect (≥ 50 % chance) in n trades. */
  function likelyLongestLosingStreak(q, n) {
    var k = 1;
    while (k <= n && probLosingStreak(q, n, k) >= 0.5) k++;
    return k - 1;
  }

  /** Small fast seeded RNG (mulberry32). */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function quantile(sorted, q) {
    if (!sorted.length) return NaN;
    var pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }

  /**
   * Monte Carlo of fixed-fractional risk: each trade risks riskPct of current equity,
   * wins pay R × risk, losses cost 1 × risk. Equity starts at 1.0.
   * ddLimitPct: a "breach" is equity falling ddLimitPct below the STARTING balance.
   * Returns percentile bands per trade step and headline probabilities.
   */
  function monteCarlo(o) {
    var w = o.winRate, R = o.R, r = o.riskPct / 100, n = o.trades, P = o.paths || 500;
    var rand = rng(o.seed || 7);
    var limit = 1 - (o.ddLimitPct || 10) / 100;
    var steps = [];
    for (var s = 0; s <= n; s++) steps.push(new Float64Array(P));
    var breached = 0, profitable = 0, worstDD = [];
    var samples = [];
    for (var p = 0; p < P; p++) {
      var eq = 1, peak = 1, maxDD = 0, hit = false;
      steps[0][p] = 1;
      var path = p < 12 ? [1] : null;
      for (var t = 1; t <= n; t++) {
        eq *= rand() < w ? 1 + r * R : 1 - r;
        if (eq > peak) peak = eq;
        maxDD = Math.max(maxDD, 1 - eq / peak);
        if (eq <= limit + 1e-12) hit = true;
        steps[t][p] = eq;
        if (path) path.push(eq);
      }
      if (hit) breached++;
      if (eq > 1) profitable++;
      worstDD.push(maxDD);
      if (path) samples.push(path);
    }
    var bands = steps.map(function (arr) {
      var sorted = Array.prototype.slice.call(arr).sort(function (a, b) { return a - b; });
      return { p5: quantile(sorted, 0.05), p25: quantile(sorted, 0.25), p50: quantile(sorted, 0.5), p75: quantile(sorted, 0.75), p95: quantile(sorted, 0.95) };
    });
    worstDD.sort(function (a, b) { return a - b; });
    return {
      bands: bands,
      samples: samples,
      final: bands[n],
      probProfit: profitable / P,
      probBreach: breached / P,
      medianMaxDD: quantile(worstDD, 0.5),
      paths: P
    };
  }

  return {
    outcome: outcome,
    sortTrades: sortTrades,
    rMultiple: rMultiple,
    summarize: summarize,
    byDay: byDay,
    groupBy: groupBy,
    disciplineScore: disciplineScore,
    breakevenWinRate: breakevenWinRate,
    expectancyR: expectancyR,
    recoveryGainPct: recoveryGainPct,
    equityAfterLosses: equityAfterLosses,
    probLosingStreak: probLosingStreak,
    likelyLongestLosingStreak: likelyLongestLosingStreak,
    monteCarlo: monteCarlo,
    rng: rng
  };
});
