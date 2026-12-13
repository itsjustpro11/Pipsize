/* PipSize — lightweight SVG charts (no dependencies). Thin marks, recessive grid, crosshair + tooltip. */
(function () {
  'use strict';
  var PS = window.PS;
  var NS = 'http://www.w3.org/2000/svg';
  var uidN = 0;

  function width(host) { return Math.max(260, Math.round(host.clientWidth || host.parentElement.clientWidth || 340)); }
  function f(n) { return Math.round(n * 10) / 10; }

  function scrubber(host, svg, n, xAt, onIndex) {
    var tip = host.querySelector('.tip');
    var hair = svg.querySelector('.hair');
    function at(e) {
      var r = svg.getBoundingClientRect();
      var x = (e.clientX - r.left) * (svg.viewBox.baseVal.width / r.width);
      var best = 0, bd = Infinity;
      for (var i = 0; i < n; i++) { var d = Math.abs(xAt(i) - x); if (d < bd) { bd = d; best = i; } }
      return best;
    }
    function show(e) {
      var i = at(e);
      var info = onIndex(i);
      hair.setAttribute('x1', xAt(i)); hair.setAttribute('x2', xAt(i)); hair.style.opacity = 1;
      if (info.dot) { var d = svg.querySelector('.sdot'); d.setAttribute('cx', xAt(i)); d.setAttribute('cy', info.dot); d.style.opacity = 1; }
      tip.innerHTML = info.html;
      var r = svg.getBoundingClientRect(), hostR = host.getBoundingClientRect();
      var px = xAt(i) * r.width / svg.viewBox.baseVal.width + (r.left - hostR.left);
      var tw = tip.offsetWidth || 120;
      tip.style.left = Math.min(Math.max(px, tw / 2 + 2), hostR.width - tw / 2 - 2) + 'px';
      tip.classList.add('on');
    }
    function hide() { tip.classList.remove('on'); hair.style.opacity = 0; var d = svg.querySelector('.sdot'); if (d) d.style.opacity = 0; }
    svg.addEventListener('pointerdown', show);
    svg.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' || e.buttons || e.pressure) show(e); });
    svg.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') setTimeout(hide, 1600); });
    svg.addEventListener('pointerleave', hide);
    svg.addEventListener('pointercancel', hide);
  }

  /**
   * Line / area chart.
   * pts: [{ y, label, sub }]   o: { height, tone: 'pos'|'neg'|'accent', baseline, fmtY, axisL, axisR }
   */
  function line(host, pts, o) {
    o = o || {};
    var W = width(host), H = o.height || 170, top = 26, bot = 20;
    var id = 'g' + (++uidN);
    var ys = pts.map(function (p) { return p.y; });
    if (o.baseline !== undefined) ys.push(o.baseline);
    var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
    if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
    var padY = (hi - lo) * 0.08; lo -= padY; hi += padY;
    var n = pts.length;
    var xAt = function (i) { return n === 1 ? W / 2 : f(i / (n - 1) * (W - 8) + 4); };
    var yAt = function (v) { return f(top + (hi - v) / (hi - lo) * (H - top - bot)); };
    var color = o.tone === 'neg' ? 'var(--neg)' : o.tone === 'pos' ? 'var(--pos)' : 'var(--accent)';
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + xAt(i) + ' ' + yAt(p.y); }).join(' ');
    var area = d + ' L' + xAt(n - 1) + ' ' + (H - bot) + ' L' + xAt(0) + ' ' + (H - bot) + ' Z';
    var fmt = o.fmtY || function (v) { return v.toFixed(0); };
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + PS.esc(o.aria || 'Line chart') + '">' +
      '<defs><linearGradient id="' + id + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:' + color + ';stop-opacity:.28"/><stop offset="1" style="stop-color:' + color + ';stop-opacity:0"/></linearGradient></defs>' +
      '<g class="grid"><line x1="0" x2="' + W + '" y1="' + top + '" y2="' + top + '"/><line x1="0" x2="' + W + '" y1="' + (H - bot) + '" y2="' + (H - bot) + '"/></g>' +
      '<g class="axis"><text x="' + (W - 2) + '" y="' + (top - 6) + '" text-anchor="end">' + PS.esc(fmt(hi - padY)) + '</text>' +
      '<text x="2" y="' + (H - 4) + '">' + PS.esc(o.axisL || '') + '</text><text x="' + (W - 2) + '" y="' + (H - 4) + '" text-anchor="end">' + PS.esc(o.axisR || '') + '</text></g>' +
      (o.baseline !== undefined ? '<line x1="0" x2="' + W + '" y1="' + yAt(o.baseline) + '" y2="' + yAt(o.baseline) + '" style="stroke:var(--label-3);stroke-dasharray:3 4;stroke-width:1"/>' : '') +
      '<path d="' + area + '" fill="url(#' + id + ')"/>' +
      '<path d="' + d + '" fill="none" style="stroke:' + color + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<circle cx="' + xAt(n - 1) + '" cy="' + yAt(pts[n - 1].y) + '" r="4" style="fill:' + color + ';stroke:var(--elev)" stroke-width="2"/>' +
      '<line class="hair" y1="' + (top - 4) + '" y2="' + (H - bot) + '" style="stroke:var(--label-2);opacity:0" stroke-width="1"/>' +
      '<circle class="sdot" r="5" style="fill:' + color + ';stroke:var(--elev);opacity:0" stroke-width="2.5"/>' +
      '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="transparent"/></svg>';
    host.innerHTML = '<div class="tip"></div>' + svg;
    host.classList.add('chart');
    scrubber(host, host.querySelector('svg'), n, xAt, function (i) {
      return { dot: yAt(pts[i].y), html: '<b>' + PS.esc(pts[i].label) + '</b><br>' + (pts[i].sub || '') };
    });
  }

  /** Diverging bar chart around zero. items: [{ value, label, sub }] */
  function bars(host, items, o) {
    o = o || {};
    var W = width(host), H = o.height || 150, top = 24, bot = 18;
    var n = items.length;
    var max = Math.max.apply(null, items.map(function (x) { return Math.abs(x.value); }).concat([1e-9]));
    var hasNeg = items.some(function (x) { return x.value < 0; }), hasPos = items.some(function (x) { return x.value > 0; });
    var zero = hasNeg && hasPos ? top + (H - top - bot) / 2 : hasNeg ? top : H - bot;
    var span = hasNeg && hasPos ? (H - top - bot) / 2 : (H - top - bot);
    var slot = (W - 4) / n, bw = Math.max(3, Math.min(22, slot - 2)); // 2px gap between bars
    var xAt = function (i) { return f(2 + slot * i + slot / 2); };
    var r = Math.min(4, bw / 2);
    var marks = items.map(function (it, i) {
      var h = Math.max(1.5, Math.abs(it.value) / max * span), x = xAt(i) - bw / 2;
      if (Math.abs(it.value) < 1e-9) return '<rect x="' + f(x) + '" y="' + f(zero - .75) + '" width="' + f(bw) + '" height="1.5" style="fill:var(--label-3)"/>';
      var p;
      if (it.value > 0) { var y = zero - h; p = 'M' + f(x) + ' ' + f(zero) + 'V' + f(y + r) + 'Q' + f(x) + ' ' + f(y) + ' ' + f(x + r) + ' ' + f(y) + 'H' + f(x + bw - r) + 'Q' + f(x + bw) + ' ' + f(y) + ' ' + f(x + bw) + ' ' + f(y + r) + 'V' + f(zero) + 'Z'; }
      else { var y2 = zero + h; p = 'M' + f(x) + ' ' + f(zero) + 'V' + f(y2 - r) + 'Q' + f(x) + ' ' + f(y2) + ' ' + f(x + r) + ' ' + f(y2) + 'H' + f(x + bw - r) + 'Q' + f(x + bw) + ' ' + f(y2) + ' ' + f(x + bw) + ' ' + f(y2 - r) + 'V' + f(zero) + 'Z'; }
      return '<path d="' + p + '" style="fill:' + (it.value > 0 ? 'var(--pos)' : 'var(--neg)') + '"/>';
    }).join('');
    host.innerHTML = '<div class="tip"></div><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + PS.esc(o.aria || 'Bar chart') + '">' +
      '<line x1="0" x2="' + W + '" y1="' + zero + '" y2="' + zero + '" style="stroke:var(--sep)" stroke-width="1"/>' + marks +
      '<g class="axis"><text x="2" y="' + (H - 3) + '">' + PS.esc(o.axisL || '') + '</text><text x="' + (W - 2) + '" y="' + (H - 3) + '" text-anchor="end">' + PS.esc(o.axisR || '') + '</text></g>' +
      '<line class="hair" y1="' + (top - 4) + '" y2="' + (H - bot) + '" style="stroke:var(--label-3);opacity:0" stroke-width="1"/>' +
      '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="transparent"/></svg>';
    host.classList.add('chart');
    scrubber(host, host.querySelector('svg'), n, xAt, function (i) {
      return { html: '<b>' + PS.esc(items[i].label) + '</b><br>' + (items[i].sub || '') };
    });
  }

  /** Win/loss ring (svg string). wins + losses split the circle, with 2px gaps. */
  function ring(wins, losses, size) {
    size = size || 64;
    var sw = 8, rr = (size - sw) / 2, c = 2 * Math.PI * rr, tot = wins + losses;
    var head = '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true"><g transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')">';
    if (!tot) return head + '<circle class="bg" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + rr + '" fill="none" stroke-width="' + sw + '"/></g></svg>';
    var gap = wins && losses ? 3 : 0;
    var wl = Math.max(0, c * wins / tot - gap), ll = Math.max(0, c * losses / tot - gap);
    return head +
      '<circle class="fg" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + rr + '" fill="none" stroke-width="' + sw + '" stroke-linecap="round" stroke-dasharray="' + f(wl) + ' ' + f(c) + '"/>' +
      (losses ? '<circle class="loss" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + rr + '" fill="none" stroke-width="' + sw + '" stroke-linecap="round" stroke-dasharray="' + f(ll) + ' ' + f(c) + '" stroke-dashoffset="' + f(-(wl + gap)) + '"/>' : '') +
      '</g></svg>';
  }

  /** Monte Carlo fan: 5–95 % and 25–75 % bands, median line, start and limit references. */
  function fan(host, sim, o) {
    o = o || {};
    var b = sim.bands, n = b.length;
    var W = width(host), H = o.height || 210, top = 26, bot = 20;
    var lo = Math.min(o.limit || 1, Math.min.apply(null, b.map(function (x) { return x.p5; })));
    var hi = Math.max(1, Math.max.apply(null, b.map(function (x) { return x.p95; })));
    var pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    var xAt = function (i) { return f(i / (n - 1) * (W - 8) + 4); };
    var yAt = function (v) { return f(top + (hi - v) / (hi - lo) * (H - top - bot)); };
    function band(a, z) {
      var up = b.map(function (x, i) { return (i ? 'L' : 'M') + xAt(i) + ' ' + yAt(x[z]); }).join(' ');
      var dn = b.slice().reverse().map(function (x, j) { return 'L' + xAt(n - 1 - j) + ' ' + yAt(x[a]); }).join(' ');
      return up + ' ' + dn + ' Z';
    }
    var med = b.map(function (x, i) { return (i ? 'L' : 'M') + xAt(i) + ' ' + yAt(x.p50); }).join(' ');
    var pc = function (v) { return PS.pct((v - 1) * 100, 1, true); };
    var limY = o.limit ? yAt(o.limit) : null;
    host.innerHTML = '<div class="tip"></div><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Simulated equity paths">' +
      '<path d="' + band('p5', 'p95') + '" style="fill:var(--accent);fill-opacity:.14"/>' +
      '<path d="' + band('p25', 'p75') + '" style="fill:var(--accent);fill-opacity:.26"/>' +
      '<line x1="0" x2="' + W + '" y1="' + yAt(1) + '" y2="' + yAt(1) + '" style="stroke:var(--label-3);stroke-dasharray:3 4" stroke-width="1"/>' +
      (limY !== null ? '<line x1="0" x2="' + W + '" y1="' + limY + '" y2="' + limY + '" style="stroke:var(--neg);stroke-dasharray:5 4" stroke-width="1.5"/>' +
        '<text x="4" y="' + (limY - 5) + '" style="fill:var(--neg-ink);font-size:11px;font-weight:600">Limit ' + PS.esc(pc(o.limit)) + '</text>' : '') +
      '<path d="' + med + '" fill="none" style="stroke:var(--accent)" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<g class="axis"><text x="' + (W - 2) + '" y="' + (top - 8) + '" text-anchor="end">' + PS.esc(pc(hi - pad)) + '</text>' +
      '<text x="2" y="' + (H - 4) + '">Start</text><text x="' + (W - 2) + '" y="' + (H - 4) + '" text-anchor="end">' + (n - 1) + ' trades</text></g>' +
      '<line class="hair" y1="' + (top - 4) + '" y2="' + (H - bot) + '" style="stroke:var(--label-2);opacity:0" stroke-width="1"/>' +
      '<circle class="sdot" r="4.5" style="fill:var(--accent);stroke:var(--elev);opacity:0" stroke-width="2"/>' +
      '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="transparent"/></svg>';
    host.classList.add('chart');
    scrubber(host, host.querySelector('svg'), n, xAt, function (i) {
      var x = b[i];
      return { dot: yAt(x.p50), html: '<b>After ' + i + ' trades</b><br>Median ' + pc(x.p50) + '<br>Middle half ' + pc(x.p25) + ' to ' + pc(x.p75) + '<br>9 in 10 ' + pc(x.p5) + ' to ' + pc(x.p95) };
    });
  }

  PS.charts = { line: line, bars: bars, ring: ring, fan: fan };
})();
