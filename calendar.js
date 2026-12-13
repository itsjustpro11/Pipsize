/* PipSize — P&L calendar. A day is green when its trades netted a win, red when they netted a loss. */
(function () {
  'use strict';
  var PS = window.PS, S = window.FXStats;
  var month = null; // 'YYYY-MM'
  var slide = '';

  function monthLabel(m) { var p = m.split('-'); return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }); }
  function shiftMonth(m, n) { var p = m.split('-'); var d = new Date(+p[0], +p[1] - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  function cellAmt(x) {
    var a = Math.abs(x), s = x > 0 ? '+' : x < 0 ? '−' : '';
    if (a < 1000) return s + Math.round(a);
    return s + (a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k').replace('.0', '');
  }

  PS.pages.calendar = {
    title: 'Calendar',
    render: function (el) {
      if (!month) month = PS.today().slice(0, 7);
      var acct = PS.viewAccount();
      var accts = PS.ACCOUNTS.map(function (a) { return { v: a, label: a }; });
      if (PS.sameCurrency()) accts.push({ v: 'ALL', label: 'All' });
      var trades = PS.tradesFor(acct);
      var days = S.byDay(trades);
      var inMonth = trades.filter(function (t) { return t.date.slice(0, 7) === month; });
      var mDays = Object.keys(days).filter(function (k) { return k.slice(0, 7) === month; }).map(function (k) { return days[k]; });
      var ms = S.summarize(inMonth, 0);
      var winDays = mDays.filter(function (d) { return d.pnl > 1e-9; }).length, lossDays = mDays.filter(function (d) { return d.pnl < -1e-9; }).length;
      var isNow = month === PS.today().slice(0, 7);

      var p = month.split('-'), y = +p[0], mo = +p[1] - 1;
      var first = new Date(y, mo, 1), nDays = new Date(y, mo + 1, 0).getDate();
      var lead = (first.getDay() + 6) % 7; // Monday first
      var cells = [], weeks = [], wk = null;
      for (var i = 0; i < lead; i++) cells.push('<span class="day out" aria-hidden="true"></span>');
      for (var d = 1; d <= nDays; d++) {
        var iso = month + '-' + String(d).padStart(2, '0');
        var dow = (lead + d - 1) % 7;
        if (dow === 0 || !wk) { wk = { from: iso, to: iso, pnl: 0, n: 0 }; weeks.push(wk); }
        wk.to = iso;
        var info = days[iso], cls = 'day', inner = '', label = PS.fmtLong(iso);
        if (dow >= 5) cls += ' wkend';
        if (iso === PS.today()) cls += ' today';
        if (info) {
          wk.pnl += info.pnl; wk.n += info.n;
          var o = info.pnl > 1e-9 ? 'win' : info.pnl < -1e-9 ? 'loss' : 'be';
          cls += ' ' + o;
          var dots = info.trades.slice(0, 3).map(function (t) { var x = S.outcome(t.pnl); return '<i class="' + (x === 'win' ? 'w' : x === 'loss' ? 'l' : 'b') + '"></i>'; }).join('');
          if (info.n > 3) dots += '<em>+' + (info.n - 3) + '</em>';
          inner = '<span class="pl">' + cellAmt(info.pnl) + '</span><span class="dots">' + dots + '</span>';
          label += ': ' + (o === 'win' ? 'won ' : o === 'loss' ? 'lost ' : 'break-even ') + PS.money(info.pnl, acct, { sign: true }) + ', ' + info.n + ' trade' + (info.n === 1 ? '' : 's');
        } else {
          inner = '<span class="pl"></span><span class="dots"></span>';
        }
        cells.push('<button type="button" class="' + cls + '" data-day="' + iso + '" aria-label="' + PS.esc(label) + '"><span class="dn">' + d + '</span>' + inner + '</button>');
      }
      while (cells.length % 7) cells.push('<span class="day out" aria-hidden="true"></span>');

      var h = '<h1 class="large-title">Calendar</h1><p class="page-sub">Green days you won, red days you lost.</p>' +
        PS.segHTML('cal_acct', accts, acct, 'lg acct-switch') +
        '<div class="cal-head"><h2>' + monthLabel(month) + '</h2><div class="arrows">' +
        (isNow ? '' : '<button type="button" class="btn sm tinted" id="cal_today" style="height:36px">Today</button>') +
        '<button type="button" id="cal_prev" aria-label="Previous month">' + PS.icon('<path d="M15 5l-7 7 7 7"/>') + '</button>' +
        '<button type="button" id="cal_next" aria-label="Next month">' + PS.icon('<path d="M9 5l7 7-7 7"/>') + '</button></div></div>' +
        '<div class="cal-sum"><div><div class="k">Net P&amp;L</div><div class="v ' + PS.cls(ms.net) + '">' + PS.money(ms.net, acct, { sign: true, compact: Math.abs(ms.net) >= 1e4 }) + '</div></div>' +
        '<div><div class="k">Days ▲ / ▼</div><div class="v"><span class="pos">' + winDays + '</span> <span class="faint">/</span> <span class="neg">' + lossDays + '</span></div></div>' +
        '<div><div class="k">Trades · win rate</div><div class="v">' + ms.n + ' <span class="dim" style="font-size:15px">· ' + (ms.winRate === null ? '—' : Math.round(ms.winRate * 100) + '%') + '</span></div></div></div>' +
        '<div class="card cal-card" id="cal_card"><div class="cal-dow"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>' +
        '<div class="cal-grid ' + slide + '">' + cells.join('') + '</div>' +
        '<div class="cal-legend"><span><i style="background:var(--pos)"></i>▲ Won day</span><span><i style="background:var(--neg)"></i>▼ Lost day</span><span><i style="background:var(--fill-2)"></i>Break-even</span></div></div>' +
        '<div class="section-h"><h2>Weeks</h2></div><div class="list">' + weeks.map(function (w, i) {
          return '<div class="row week-row"><span class="grow"><span class="t1">Week ' + (i + 1) + '</span><span class="t2" style="display:block">' + PS.fmtShort(w.from) + ' – ' + PS.fmtShort(w.to) + '</span></span>' +
            '<span class="amt ' + PS.cls(w.pnl) + '">' + (w.n ? PS.arrow(w.pnl) + ' ' + PS.money(w.pnl, acct, { sign: true }) : '<span class="faint">—</span>') + '<small>' + (w.n ? w.n + ' trade' + (w.n === 1 ? '' : 's') : 'No trades') + '</small></span></div>';
        }).join('') + '</div>' +
        '<p class="disclaimer">Tap a day to see its trades or log one for that date. Swipe the calendar left or right to change month.</p>';
      el.innerHTML = h;
      slide = '';

      el.querySelector('#cal_acct').addEventListener('segchange', function (e) { PS.prefs.account = e.detail; PS.save('prefs'); PS.refresh(); });
      el.querySelector('#cal_prev').onclick = function () { go(-1); };
      el.querySelector('#cal_next').onclick = function () { go(1); };
      var tb = el.querySelector('#cal_today'); if (tb) tb.onclick = function () { slide = 'slide-r'; month = PS.today().slice(0, 7); PS.refresh(); };
      el.querySelector('.cal-grid').addEventListener('click', function (e) { var b = e.target.closest('[data-day]'); if (b) openDay(b.dataset.day); });
      // swipe between months
      var card = el.querySelector('#cal_card'), x0 = null, y0 = null;
      card.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
      card.addEventListener('touchend', function (e) {
        if (x0 === null) return;
        var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1);
      });
    }
  };

  function go(n) { slide = n > 0 ? 'slide-l' : 'slide-r'; month = shiftMonth(month, n); PS.refresh(); }

  function openDay(iso) {
    var sh = PS.sheet({ title: PS.fmtDay(iso), cancel: 'Close', body: '', auto: false });
    function draw() {
      var acct = PS.viewAccount();
      var ts = S.sortTrades(PS.tradesFor(acct).filter(function (t) { return t.date === iso; }));
      var s = S.summarize(ts, 0);
      sh.el.innerHTML = '<p class="dim" style="margin:0 4px 12px;font-size:15px">' + PS.fmtLong(iso) + '</p>' +
        (ts.length ? '<div class="card"><div class="eyebrow">Day result</div><div class="big-num ' + PS.cls(s.net) + '" style="font-size:38px">' + PS.arrow(s.net) + ' ' + PS.money(s.net, acct, { sign: true }) + '</div>' +
          '<div class="dim" style="font-size:15px">' + s.n + ' trade' + (s.n === 1 ? '' : 's') + ' · ' + s.wins + ' won · ' + s.losses + ' lost' + (s.avgR !== null ? ' · ' + PS.r(s.rSum) + ' total' : '') + '</div></div>' +
          '<div class="list">' + ts.map(PS.tradeRow).join('') + '</div>'
          : '<div class="card"><p class="dim" style="margin:0;text-align:center">No trades on this day.</p></div>') +
        '<button class="btn" type="button" id="day_add" style="margin-top:16px">' + PS.icon('<path d="M12 5v14M5 12h14"/>') + 'Log a trade on this day</button>';
      sh.el.querySelector('#day_add').onclick = function () { PS.editTrade(null, { date: iso, account: acct === 'ALL' ? undefined : acct }); };
    }
    draw();
    PS.on('trades', function () { if (document.body.contains(sh.layer)) draw(); });
  }
})();
