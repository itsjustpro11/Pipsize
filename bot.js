/*
 * PipSize Bot — strategy engine and backtester (mirrors PipSizeBot.mq5).
 * Pure functions, no DOM. Used by the app (window.FXBot) and by the Node tests.
 *
 * Strategy "Trend Pullback" (signals on closed bars, entry at the next bar's open):
 *   Trend    long when EMA(fast) > EMA(slow) and close > EMA(slow); short when the opposite.
 *   Trigger  long when RSI crosses UP through the long level (pullback ending);
 *            short when RSI crosses DOWN through the short level.
 *   Stop     ATR × multiple (at least the minimum stop); skip if wider than the maximum stop.
 *   Target   stop × reward:risk.
 *   Sizing   risk % of current balance ÷ (stop × pip value), rounded DOWN to the lot step (FXCalc).
 *   Guards   session hours, Friday cut-off, max trades per day, daily loss limit, max drawdown halt,
 *            one position at a time, optional break-even after +1R.
 * Fills: prices are BID. Longs enter at ask (open + spread) and exit on bid; shorts enter on bid
 * and exit at ask. If a bar touches both stop and target, the STOP is assumed first (conservative).
 * A bar that opens beyond the stop fills at its open (gap slippage).
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FXBot = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  var FXCalc = (typeof require === 'function' && typeof module === 'object') ? require('./calc.js') : root.FXCalc;
  var FXStats = (typeof require === 'function' && typeof module === 'object') ? require('./stats.js') : root.FXStats;

  /* ---------------- indicators ---------------- */
  function ema(values, period) {
    var out = new Array(values.length).fill(NaN);
    if (values.length < period) return out;
    var k = 2 / (period + 1), sum = 0;
    for (var i = 0; i < period; i++) sum += values[i];
    out[period - 1] = sum / period; // seeded with the simple average
    for (var j = period; j < values.length; j++) out[j] = values[j] * k + out[j - 1] * (1 - k);
    return out;
  }

  /** Wilder RSI */
  function rsi(closes, period) {
    var out = new Array(closes.length).fill(NaN);
    if (closes.length <= period) return out;
    var g = 0, l = 0;
    for (var i = 1; i <= period; i++) { var d = closes[i] - closes[i - 1]; if (d > 0) g += d; else l -= d; }
    g /= period; l /= period;
    out[period] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    for (var j = period + 1; j < closes.length; j++) {
      var dd = closes[j] - closes[j - 1];
      g = (g * (period - 1) + Math.max(dd, 0)) / period;
      l = (l * (period - 1) + Math.max(-dd, 0)) / period;
      out[j] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    }
    return out;
  }

  /** Wilder ATR */
  function atr(bars, period) {
    var out = new Array(bars.length).fill(NaN);
    if (bars.length <= period) return out;
    var tr = bars.map(function (b, i) {
      if (!i) return b.h - b.l;
      var pc = bars[i - 1].c;
      return Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc));
    });
    var s = 0;
    for (var i = 1; i <= period; i++) s += tr[i];
    out[period] = s / period;
    for (var j = period + 1; j < bars.length; j++) out[j] = (out[j - 1] * (period - 1) + tr[j]) / period;
    return out;
  }

  /* ---------------- price data ---------------- */

  /**
   * Parse bar history. Accepts MT5 "Export Bars" files (tab separated, <DATE> <TIME> <OPEN> <HIGH> <LOW>
   * <CLOSE> <TICKVOL> <VOL> <SPREAD>) and generic CSV (date[,time],open,high,low,close[,…]).
   * Times are kept as broker server time (stored as UTC milliseconds without conversion).
   * MT5's <SPREAD> column is in points: divided by 10 to get pips on 5-digit quotes.
   */
  function parseBars(text) {
    var lines = String(text).replace(/\r/g, '').split('\n').filter(function (x) { return x.trim(); });
    if (!lines.length) return { bars: [], error: 'The file is empty.' };
    var sep = lines[0].indexOf('\t') !== -1 ? '\t' : lines[0].indexOf(';') !== -1 ? ';' : ',';
    var head = lines[0].toLowerCase();
    var hasHeader = /date|time|open/.test(head);
    var cols = hasHeader ? lines[0].split(sep).map(function (h) { return h.replace(/[<>"]/g, '').trim().toLowerCase(); }) : null;
    var idx = function (name) { return cols ? cols.indexOf(name) : -1; };
    var spreadCol = idx('spread');
    var bars = [], bad = 0;
    (hasHeader ? lines.slice(1) : lines).forEach(function (line) {
      var f = line.split(sep).map(function (x) { return x.replace(/"/g, '').trim(); });
      var dateStr, timeStr, k;
      if (/\d[ T]\d/.test(f[0])) { var p = f[0].split(/[ T]/); dateStr = p[0]; timeStr = p[1]; k = 1; }
      else if (/^\d{1,2}:\d{2}/.test(f[1] || '')) { dateStr = f[0]; timeStr = f[1]; k = 2; }
      else { dateStr = f[0]; timeStr = '00:00'; k = 1; }
      var dm = dateStr.match(/^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})$/);
      var tm = (timeStr || '').match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
      var o = Number(f[k]), h = Number(f[k + 1]), l = Number(f[k + 2]), c = Number(f[k + 3]);
      if (!dm || !tm || !(o > 0) || !(h > 0) || !(l > 0) || !(c > 0) || h < Math.max(o, c) - 1e-9 || l > Math.min(o, c) + 1e-9) { bad++; return; }
      var t = Date.UTC(+dm[1], +dm[2] - 1, +dm[3], +tm[1], +tm[2], +(tm[3] || 0));
      var bar = { t: t, o: o, h: h, l: l, c: c };
      if (spreadCol !== -1 && f[spreadCol] !== undefined && f[spreadCol] !== '') { var sp = Number(f[spreadCol]); if (sp >= 0) bar.sp = sp / 10; }
      bars.push(bar);
    });
    bars.sort(function (a, b) { return a.t - b.t; });
    var dedup = bars.filter(function (b, i) { return !i || b.t !== bars[i - 1].t; });
    if (dedup.length < 300) return { bars: dedup, error: 'Found ' + dedup.length + ' valid bars. At least 300 are needed for the indicators (EMA 200) to warm up.', skipped: bad };
    return { bars: dedup, error: null, skipped: bad };
  }

  /** Mulberry32 seeded RNG */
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
  function gauss(r) { var u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  /**
   * Generated practice prices (hourly bars, weekdays only). Random-walk with drifting trend regimes and
   * a London/New York volatility pattern. NOT real market data.
   */
  function practiceBars(o) {
    o = o || {};
    var r = rng(o.seed || 1), n = o.n || 3000, price = o.start || 1.08;
    var t = Date.UTC(2025, 0, 6, 0, 0), bars = [], drift = 0, regimeLeft = 0;
    var vol = o.vol || 0.0009; // ~9 pips typical hourly range scale
    while (bars.length < n) {
      var d = new Date(t), dow = d.getUTCDay(), hr = d.getUTCHours();
      if (dow !== 0 && dow !== 6) {
        if (regimeLeft-- <= 0) { drift = (r() - 0.5) * vol * 0.35; regimeLeft = 40 + Math.floor(r() * 160); }
        var session = hr >= 7 && hr < 11 ? 1.4 : hr >= 12 && hr < 17 ? 1.5 : hr >= 21 || hr < 2 ? 0.5 : 0.85;
        var sig = vol * session * 0.55;
        var open = price, close = open + drift + gauss(r) * sig;
        var hi = Math.max(open, close) + Math.abs(gauss(r)) * sig * 0.6;
        var lo = Math.min(open, close) - Math.abs(gauss(r)) * sig * 0.6;
        bars.push({ t: t, o: round5(open), h: round5(hi), l: round5(lo), c: round5(close), sp: session >= 1 ? 0.8 : 1.6 });
        price = close;
      }
      t += 3600000;
    }
    return bars;
  }
  function round5(x) { return Math.round(x * 1e5) / 1e5; }

  /* ---------------- backtest ---------------- */

  var DEFAULTS = {
    fast: 50, slow: 200, rsiPeriod: 14, rsiLong: 40, rsiShort: 60, atrPeriod: 14,
    atrMult: 1.5, minStop: 8, maxStop: 50, rr: 3, riskPct: 1, breakEven: false,
    startHour: 7, endHour: 20, fridayCutoff: 18, maxSpread: 2, spreadPips: 1,
    maxTradesDay: 2, dailyLossPct: 4, maxDDPct: 9,
    balance: 6000, pipValue: 10, minLot: 0.01, maxLot: 50, lotStep: 0.01, commissionPerLot: 0, pip: 0.0001
  };

  function dayKey(t) { return new Date(t).toISOString().slice(0, 10); }

  function backtest(bars, params) {
    var p = {}; Object.keys(DEFAULTS).forEach(function (k) { p[k] = params && params[k] !== undefined ? params[k] : DEFAULTS[k]; });
    var closes = bars.map(function (b) { return b.c; });
    var eF = ema(closes, p.fast), eS = ema(closes, p.slow), R = rsi(closes, p.rsiPeriod), A = atr(bars, p.atrPeriod);
    var bal = p.balance, initial = p.balance, trades = [], equity = [{ t: bars.length ? bars[0].t : 0, v: bal }];
    var pos = null, halted = null, day = null, dayStart = bal, dayPnl = 0, dayTrades = 0;
    var skipped = { session: 0, spread: 0, tooWide: 0, belowMin: 0, maxTrades: 0, dailyLoss: 0, signals: 0 };

    function closePos(bar, price, reason) {
      var pips = (pos.dir === 'long' ? price - pos.entry : pos.entry - price) / p.pip;
      var pnl = Math.round((pips * pos.lots * p.pipValue - p.commissionPerLot * pos.lots) * 100) / 100;
      bal += pnl; dayPnl += pnl;
      trades.push({ id: 'bt' + trades.length, entryTime: pos.t, exitTime: bar.t, date: dayKey(pos.t), time: new Date(pos.t).toISOString().slice(11, 16),
        dir: pos.dir, entry: pos.entry, sl: pos.sl0, tp: pos.tp, exit: price, slPips: pos.stopPips, lots: pos.lots, risk: pos.risk,
        pips: Math.round(pips * 10) / 10, pnl: pnl, R: pos.risk > 0 ? pnl / pos.risk : null, reason: reason });
      equity.push({ t: bar.t, v: bal });
      pos = null;
      if (!halted && bal <= initial * (1 - p.maxDDPct / 100) + 1e-9) halted = { t: bar.t, reason: 'Max drawdown guard (' + p.maxDDPct + '%) hit. Bot stopped.' };
    }

    function manage(bar, sp) {
      if (pos.dir === 'long') {
        if (bar.o <= pos.sl) closePos(bar, bar.o, pos.be ? 'Break-even (gap)' : 'Stop (gap)');
        else if (bar.l <= pos.sl) closePos(bar, pos.sl, pos.be ? 'Break-even' : 'Stop');
        else if (bar.h >= pos.tp) closePos(bar, pos.tp, 'Target');
        else if (p.breakEven && !pos.be && bar.h >= pos.entry + pos.stopPips * p.pip) { pos.sl = pos.entry; pos.be = true; }
      } else {
        if (bar.o + sp >= pos.sl) closePos(bar, bar.o + sp, pos.be ? 'Break-even (gap)' : 'Stop (gap)');
        else if (bar.h + sp >= pos.sl) closePos(bar, pos.sl, pos.be ? 'Break-even' : 'Stop');
        else if (bar.l + sp <= pos.tp) closePos(bar, pos.tp, 'Target');
        else if (p.breakEven && !pos.be && bar.l + sp <= pos.entry - pos.stopPips * p.pip) { pos.sl = pos.entry; pos.be = true; }
      }
    }

    var warm = Math.max(p.slow, p.rsiPeriod + 1, p.atrPeriod + 1) + 1;
    for (var i = 1; i < bars.length; i++) {
      var bar = bars[i], spread = bar.sp !== undefined ? bar.sp : p.spreadPips, sp = spread * p.pip;
      var dk = dayKey(bar.t);
      if (dk !== day) { day = dk; dayStart = bal; dayPnl = 0; dayTrades = 0; }

      // 1) manage an open position on this bar
      if (pos) manage(bar, sp);
      if (halted) break;
      if (pos || i < warm) continue;

      // 2) signal on the closed bar (i-1), entry at this bar's open
      var a = i - 1, b2 = i - 2;
      var longSig = eF[a] > eS[a] && bars[a].c > eS[a] && R[a] > p.rsiLong && R[b2] <= p.rsiLong;
      var shortSig = eF[a] < eS[a] && bars[a].c < eS[a] && R[a] < p.rsiShort && R[b2] >= p.rsiShort;
      if (!longSig && !shortSig) continue;
      skipped.signals++;
      var hr = new Date(bar.t).getUTCHours(), dow = new Date(bar.t).getUTCDay();
      if (hr < p.startHour || hr >= p.endHour || (p.fridayCutoff >= 0 && dow === 5 && hr >= p.fridayCutoff)) { skipped.session++; continue; }
      if (dayTrades >= p.maxTradesDay) { skipped.maxTrades++; continue; }
      if (dayPnl <= -dayStart * p.dailyLossPct / 100 + 1e-9) { skipped.dailyLoss++; continue; }
      if (spread > p.maxSpread) { skipped.spread++; continue; }
      var stopPips = Math.max(p.minStop, A[a] * p.atrMult / p.pip);
      stopPips = Math.round(stopPips * 10) / 10;
      if (stopPips > p.maxStop) { skipped.tooWide++; continue; }
      var size = FXCalc.calculate({ balance: bal, riskPct: p.riskPct, slPips: stopPips, rr: 3, pipValue: p.pipValue, minLot: p.minLot, maxLot: p.maxLot, lotStep: p.lotStep, includeCosts: false });
      if (!size.ok || !(size.lots > 0)) { skipped.belowMin++; continue; }
      var entry = longSig ? bar.o + sp : bar.o;
      var dist = stopPips * p.pip;
      pos = { t: bar.t, dir: longSig ? 'long' : 'short', entry: entry, stopPips: stopPips, lots: size.lots, risk: Math.round(size.lossAtSL * 100) / 100,
        sl: longSig ? entry - dist : entry + dist, tp: longSig ? entry + dist * p.rr : entry - dist * p.rr, be: false };
      pos.sl0 = pos.sl;
      dayTrades++;
      manage(bar, sp); // the entry bar itself can reach the stop or the target
      if (halted) break;
    }
    var open = pos ? { dir: pos.dir, entry: pos.entry, lots: pos.lots } : null;
    var stats = FXStats.summarize(trades, initial);
    return { trades: trades, equity: equity, stats: stats, halted: halted, open: open, skipped: skipped, params: p, bars: bars.length,
      from: bars.length ? bars[0].t : null, to: bars.length ? bars[bars.length - 1].t : null };
  }

  return { ema: ema, rsi: rsi, atr: atr, parseBars: parseBars, practiceBars: practiceBars, backtest: backtest, DEFAULTS: DEFAULTS, rng: rng };
});
