/* PipSize — Journal: every trade, searchable and grouped by day. */
(function () {
  'use strict';
  var PS = window.PS, S = window.FXStats;
  var query = '';

  function listHTML(acct) {
    var f = PS.prefs.jFilter, q = query.trim().toLowerCase();
    var ts = S.sortTrades(PS.tradesFor(acct)).reverse().filter(function (t) {
      var o = S.outcome(t.pnl);
      if (f === 'win' && o !== 'win') return false;
      if (f === 'loss' && o !== 'loss') return false;
      if (!q) return true;
      return [PS.INSTRUMENTS[t.pair], t.dir, t.tag, t.notes, t.account, t.date].join(' ').toLowerCase().indexOf(q) !== -1;
    });
    if (!ts.length) return '<div class="card" style="margin-top:12px"><p class="dim" style="margin:0;text-align:center">' + (q || f !== 'all' ? 'No trades match.' : 'No trades yet.') + '</p></div>';
    var groups = [], cur = null;
    ts.forEach(function (t) {
      if (!cur || cur.date !== t.date) { cur = { date: t.date, trades: [], pnl: 0 }; groups.push(cur); }
      cur.trades.push(t); cur.pnl += t.pnl;
    });
    return groups.map(function (g) {
      return '<div class="day-group-h"><span>' + PS.fmtDay(g.date) + '</span><b class="' + PS.cls(g.pnl) + '">' + PS.money(g.pnl, acct, { sign: true }) + '</b></div>' +
        '<div class="list">' + g.trades.map(PS.tradeRow).join('') + '</div>';
    }).join('');
  }

  PS.pages.journal = {
    title: 'Journal',
    render: function (el) {
      var acct = PS.viewAccount();
      var accts = PS.ACCOUNTS.map(function (a) { return { v: a, label: a }; });
      if (PS.sameCurrency()) accts.push({ v: 'ALL', label: 'All' });
      var n = PS.tradesFor(acct).length;
      var h = '<h1 class="large-title">Journal</h1><p class="page-sub">' + n + ' trade' + (n === 1 ? '' : 's') + ' logged</p>' +
        PS.segHTML('j_acct', accts, acct, 'lg acct-switch');
      if (!PS.journal.trades.length) {
        el.innerHTML = h + PS.emptyState('Start your journal', 'Every trade you log builds your stats, your calendar and your edge.', true);
      } else {
        h += '<label class="search">' + PS.icon('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>') +
          '<input type="search" id="j_q" placeholder="Search pair, setup or notes" value="' + PS.esc(query) + '" autocomplete="off"></label>' +
          PS.segHTML('j_f', [{ v: 'all', label: 'All' }, { v: 'win', label: '▲ Won' }, { v: 'loss', label: '▼ Lost' }], PS.prefs.jFilter) +
          '<div id="j_list">' + listHTML(acct) + '</div>';
        el.innerHTML = h;
        el.querySelector('#j_q').addEventListener('input', function (e) { query = e.target.value; el.querySelector('#j_list').innerHTML = listHTML(acct); });
        el.querySelector('#j_f').addEventListener('segchange', function (e) { PS.prefs.jFilter = e.detail; PS.save('prefs'); el.querySelector('#j_list').innerHTML = listHTML(acct); });
      }
      el.querySelector('#j_acct').addEventListener('segchange', function (e) { PS.prefs.account = e.detail; PS.save('prefs'); PS.refresh(); });
    }
  };
})();
