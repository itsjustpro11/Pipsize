/*
 * PipSize — position-sizing engine for EUR/USD and GBP/USD.
 * Pure functions, no DOM. Used by the app (window.FXCalc) and by the Node tests.
 *
 * Core formulas
 *   Risk amount        = balance × risk% ÷ 100
 *   Pip value / lot    = contract size × pip size (0.0001) × (USD → account-currency rate)
 *                        (= $10.00 exactly for XXX/USD pairs on a USD account, 100,000 contract)
 *   Raw lots           = risk amount ÷ (SL pips × pip value / lot [+ cost / lot, if costs are budgeted])
 *   Final lots         = raw lots rounded DOWN to the broker's lot step, then capped at max lot.
 *                        If that is below the broker's minimum lot, the result is 0 (no trade) —
 *                        it is never rounded UP to the minimum.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FXCalc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PIP_SIZE = 0.0001;               // EUR/USD and GBP/USD: 1 pip = 0.0001
  var RR_TARGETS = [3, 4, 5];
  var LIMITS = {
    balanceMax: 1e9,
    riskPctMax: 10,                    // hard block above 10 % per trade
    riskPctWarn: 2,
    slMin: 0.1,                        // 0.1 pip = 1 MT5 point on 5-digit quotes
    slMax: 2000,
    slWarnTight: 5
  };

  /**
   * Parse user text into a number. Accepts "6000", "6,000", "6 000", "1.5",
   * and a comma decimal from iPhone keypads in comma-decimal regions ("1,5", "0,25").
   * A single comma followed by exactly three digits is a thousands separator ("6,000"),
   * unless the integer part is 0 ("0,250" = 0.25).
   */
  function parseNumber(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (v === null || v === undefined) return NaN;
    var s = String(v).trim().replace(/[\s  '’_]/g, '');
    s = s.replace(/^[^\d.,-]+/, '').replace(/[^\d.,]+$/, ''); // strip leading/trailing currency/units
    if (s === '' || s === '-') return NaN;
    if (s.indexOf('.') !== -1) {
      s = s.replace(/,/g, '');
    } else if (s.indexOf(',') !== -1) {
      var parts = s.split(',');
      var intPart = parts[0].replace('-', '');
      if (parts.length === 2 && (parts[1].length !== 3 || intPart === '' || /^0+$/.test(intPart))) {
        s = parts[0] + '.' + parts[1];
      } else {
        s = parts.join('');
      }
    }
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  /** Number of decimals needed to express a lot step exactly (0.01 → 2, 0.1 → 1, 1 → 0). */
  function stepDecimals(step) {
    if (!(step > 0) || !isFinite(step)) return 2;
    for (var d = 0; d <= 8; d++) {
      var scaled = step * Math.pow(10, d);
      if (Math.abs(scaled - Math.round(scaled)) < 1e-9 * Math.max(1, scaled)) return d;
    }
    return 8;
  }

  function roundTo(x, d) {
    return Number(x.toFixed(d));
  }

  /** Pip value per 1.00 standard lot, in account currency. */
  function pipValuePerLot(contractSize, usdToAccountRate) {
    return contractSize * PIP_SIZE * usdToAccountRate;
  }

  /**
   * Largest lot size on the step grid whose loss (lots × lossPerLot) does not exceed budget.
   * Floating-point safe: the candidate is computed with a tiny epsilon, then verified
   * against the budget and stepped down until the check passes.
   */
  function maxLotsWithinBudget(budget, lossPerLot, step) {
    if (!(budget > 0) || !(lossPerLot > 0) || !(step > 0)) return { n: 0, lots: 0 };
    var d = stepDecimals(step);
    var tol = Math.max(1, budget) * 1e-12; // sub-nano-dollar tolerance for float noise only
    var n = Math.floor(budget / lossPerLot / step + 1e-9);
    var lots = roundTo(n * step, d);
    while (n > 0 && lots * lossPerLot > budget + tol) {
      n -= 1;
      lots = roundTo(n * step, d);
    }
    return { n: n, lots: n > 0 ? lots : 0 };
  }

  /**
   * Main calculation.
   * input = {
   *   balance, riskPct, slPips, rr,
   *   pipValue,                 // per 1.00 lot, account currency
   *   contractSize,             // for units display
   *   minLot, maxLot, lotStep,
   *   commissionPerLot,         // round-turn, account currency, per 1.00 lot
   *   spreadPips,               // estimated spread for the selected instrument
   *   includeCosts              // true: fit SL loss + costs inside the risk budget
   * }
   * Values may be strings (raw input) or numbers.
   */
  function calculate(raw) {
    var i = {
      balance: parseNumber(raw.balance),
      riskPct: parseNumber(raw.riskPct),
      slPips: parseNumber(raw.slPips),
      rr: parseNumber(raw.rr),
      pipValue: parseNumber(raw.pipValue),
      contractSize: parseNumber(raw.contractSize === undefined ? 100000 : raw.contractSize),
      minLot: parseNumber(raw.minLot),
      maxLot: parseNumber(raw.maxLot),
      lotStep: parseNumber(raw.lotStep),
      commissionPerLot: raw.commissionPerLot === '' || raw.commissionPerLot === undefined ? 0 : parseNumber(raw.commissionPerLot),
      spreadPips: raw.spreadPips === '' || raw.spreadPips === undefined ? 0 : parseNumber(raw.spreadPips),
      includeCosts: raw.includeCosts !== false
    };
    var sym = raw.currencySymbol || '';
    function money(x) { return sym + x.toFixed(2); }

    var errors = {};
    var warnings = [];

    if (!(i.balance > 0)) errors.balance = 'Enter an account balance greater than 0.';
    else if (i.balance > LIMITS.balanceMax) errors.balance = 'Balance looks too large — check the number.';

    if (!(i.riskPct > 0)) errors.riskPct = 'Risk % must be greater than 0.';
    else if (i.riskPct > LIMITS.riskPctMax) errors.riskPct = 'Risk above ' + LIMITS.riskPctMax + '% per trade is blocked.';
    else if (i.riskPct > LIMITS.riskPctWarn) warnings.push({ level: 'warn', text: 'Risk is above ' + LIMITS.riskPctWarn + '% per trade. Check your prop-firm daily and overall loss limits.' });

    if (!(i.slPips > 0)) errors.slPips = 'Enter a stop-loss distance greater than 0 pips.';
    else if (i.slPips < LIMITS.slMin) errors.slPips = 'Stop loss must be at least ' + LIMITS.slMin + ' pip.';
    else if (i.slPips > LIMITS.slMax) errors.slPips = 'Stop loss above ' + LIMITS.slMax + ' pips looks wrong — check it.';

    if (!(i.pipValue > 0)) errors.pipValue = 'Pip value per lot must be greater than 0.';
    if (!(i.contractSize > 0)) errors.contractSize = 'Contract size must be greater than 0.';
    if (!(i.lotStep > 0)) errors.lotStep = 'Lot step must be greater than 0.';
    if (!(i.minLot > 0)) errors.minLot = 'Minimum lot must be greater than 0.';
    if (!(i.maxLot > 0)) errors.maxLot = 'Maximum lot must be greater than 0.';
    else if (i.minLot > 0 && i.maxLot < i.minLot) errors.maxLot = 'Maximum lot must be at least the minimum lot.';
    if (!(i.commissionPerLot >= 0)) errors.commissionPerLot = 'Commission cannot be negative.';
    if (!(i.spreadPips >= 0)) errors.spreadPips = 'Spread cannot be negative.';
    if (RR_TARGETS.indexOf(i.rr) === -1) i.rr = 3;

    if (!errors.lotStep && !errors.minLot) {
      var k = i.minLot / i.lotStep;
      if (Math.abs(k - Math.round(k)) > 1e-6) {
        warnings.push({ level: 'warn', text: 'Minimum lot is not a multiple of the lot step. Check your MT5 symbol specification.' });
      }
    }

    if (Object.keys(errors).length) {
      return { ok: false, errors: errors, warnings: warnings, input: i };
    }

    var d = Math.max(2, stepDecimals(i.lotStep));
    var riskAmount = i.balance * i.riskPct / 100;
    var slLossPerLot = i.slPips * i.pipValue;                       // loss at SL per 1.00 lot, before costs
    var costPerLot = i.commissionPerLot + i.spreadPips * i.pipValue; // round-turn cost per 1.00 lot
    var budgetLossPerLot = slLossPerLot + (i.includeCosts ? costPerLot : 0);
    var rawLots = riskAmount / budgetLossPerLot;

    var fit = maxLotsWithinBudget(riskAmount, budgetLossPerLot, i.lotStep);
    var lots = fit.lots;

    var cappedAtMax = false;
    var maxOnGrid = maxLotsWithinBudget(i.maxLot, 1, i.lotStep).lots; // max lot floored to grid
    if (lots > maxOnGrid + 1e-12) {
      lots = maxOnGrid;
      cappedAtMax = true;
    }

    var belowMin = false;
    var minLotLoss = i.minLot * budgetLossPerLot;
    if (lots < i.minLot - 1e-12) {
      belowMin = true;
      lots = 0;
    }

    var lossAtSL = lots * slLossPerLot;          // price-move loss at SL, before costs
    var estCosts = lots * costPerLot;            // commission + spread
    var lossWithCosts = lossAtSL + estCosts;     // estimated loss at SL including costs
    var budgetUsed = lots * budgetLossPerLot;
    var unusedRisk = Math.max(0, riskAmount - budgetUsed);

    // Widest stop that still allows the minimum lot within budget.
    var maxSlForMinLot = (riskAmount / i.minLot - (i.includeCosts ? costPerLot : 0)) / i.pipValue;

    var targets = RR_TARGETS.map(function (r) {
      var tpPips = i.slPips * r;
      var gross = lots * tpPips * i.pipValue;
      var net = gross - estCosts;
      return {
        r: r,
        tpPips: tpPips,
        grossProfit: gross,
        netProfit: net,
        // realised reward:risk after costs (costs reduce profit and add to loss)
        netRR: lossWithCosts > 0 ? net / lossWithCosts : 0
      };
    });
    var selected = targets.filter(function (t) { return t.r === i.rr; })[0];

    if (belowMin) {
      warnings.push({
        level: 'danger',
        text: 'Stop is too wide for this risk. Even the minimum ' + i.minLot.toFixed(d) +
          ' lot would risk ' + money(minLotLoss) + ' (' + (minLotLoss / i.balance * 100).toFixed(2) +
          '% of balance). Position set to 0: reduce the stop or skip the trade.'
      });
    }
    if (cappedAtMax) {
      warnings.push({ level: 'warn', text: 'Size capped at the broker maximum of ' + maxOnGrid.toFixed(d) + ' lots per order. You are risking less than planned.' });
    }
    if (i.slPips < LIMITS.slWarnTight && !belowMin) {
      warnings.push({ level: 'warn', text: 'Very tight stop (under ' + LIMITS.slWarnTight + ' pips). Spread and slippage can be a large share of the risk.' });
    }
    if (!i.includeCosts && estCosts > 0) {
      warnings.push({ level: 'info', text: 'Costs are not deducted from your risk budget, so a full stop-out costs about ' + (lossWithCosts / i.balance * 100).toFixed(2) + '% including costs.' });
    }

    return {
      ok: true,
      errors: {},
      warnings: warnings,
      input: i,
      lotDecimals: d,
      riskAmount: riskAmount,
      pipValue: i.pipValue,
      slLossPerLot: slLossPerLot,
      costPerLot: costPerLot,
      rawLots: rawLots,
      lots: lots,
      units: lots * i.contractSize,
      valuePerPip: lots * i.pipValue,
      lossAtSL: lossAtSL,
      lossAtSLPct: lossAtSL / i.balance * 100,
      estCosts: estCosts,
      lossWithCosts: lossWithCosts,
      lossWithCostsPct: lossWithCosts / i.balance * 100,
      budgetUsed: budgetUsed,
      unusedRisk: unusedRisk,
      belowMin: belowMin,
      cappedAtMax: cappedAtMax,
      minLotLoss: minLotLoss,
      maxSlForMinLot: maxSlForMinLot,
      targets: targets,
      selected: selected
    };
  }

  return {
    PIP_SIZE: PIP_SIZE,
    RR_TARGETS: RR_TARGETS,
    LIMITS: LIMITS,
    parseNumber: parseNumber,
    stepDecimals: stepDecimals,
    pipValuePerLot: pipValuePerLot,
    maxLotsWithinBudget: maxLotsWithinBudget,
    calculate: calculate
  };
});
