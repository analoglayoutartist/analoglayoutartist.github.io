/* Analog Layout Artist: routing, pattern logic, builder, flashcards. */
(function (root) {
  'use strict';

  /* ---------- pure pattern logic ---------- */

  // Spread a copies of A and b copies of B as evenly as possible along a row.
  function spread(a, b) {
    var n = a + b, out = [], pa = 0, pb = 0, i, dA, dB, pick;
    for (i = 0; i < n; i++) {
      dA = a * (i + 1) / n - pa;
      dB = b * (i + 1) / n - pb;
      if (pa >= a) pick = 'B';
      else if (pb >= b) pick = 'A';
      else pick = dA >= dB ? 'A' : 'B';
      out.push(pick);
      if (pick === 'A') pa++; else pb++;
    }
    return out;
  }

  // One row that reads the same forwards and backwards, so both centroids sit at the row centre.
  function ccRow(a, b) {
    var ha = Math.floor(a / 2), hb = Math.floor(b / 2);
    var half = spread(ha, hb), mid = [];
    if (a % 2 && b % 2) mid = ['A', 'B'];   // two odd counts: cannot be perfectly symmetric
    else if (a % 2) mid = ['A'];
    else if (b % 2) mid = ['B'];
    return half.concat(mid, half.slice().reverse());
  }

  function fillRows(seq, rows) {
    if (rows === 1) return [seq.slice()];
    var cols = Math.ceil(seq.length / 2);
    var r1 = seq.slice(0, cols), r2 = seq.slice(cols);
    while (r2.length < cols) r2.push('.');
    return [r1, r2];
  }

  // Returns { grid: [[cell]], note: string }. Cells: 'A', 'B', 'D' (dummy), '.' (empty).
  function buildGrid(o) {
    var a = o.a, b = o.b, rows = o.rows, note = '', grid, seq, r1;
    if (o.pattern === 'clustered') {
      seq = [];
      for (var i = 0; i < a; i++) seq.push('A');
      for (var j = 0; j < b; j++) seq.push('B');
      grid = fillRows(seq, rows);
    } else if (o.pattern === 'interdigitated') {
      grid = fillRows(spread(a, b), rows);
    } else {
      if (rows === 1) {
        grid = [ccRow(a, b)];
        if (a % 2 && b % 2) note = 'Both unit counts are odd, so a perfectly symmetric row is impossible. Use even counts or split a unit.';
      } else if (a % 2 === 0 && b % 2 === 0) {
        r1 = spread(a / 2, b / 2);
        grid = [r1, r1.slice().reverse()];
      } else {
        grid = fillRows(ccRow(a, b), 2);
        note = 'Two-row point symmetry needs even unit counts for both devices. Showing the closest layout.';
      }
    }
    if (o.dummies) {
      grid = grid.map(function (r) { return ['D'].concat(r, ['D']); });
    }
    return { grid: grid, note: note };
  }

  // Centroids in unit pitches (x = column, y = row). Dummies and empty cells are ignored.
  function centroids(grid) {
    var s = { A: { x: 0, y: 0, n: 0 }, B: { x: 0, y: 0, n: 0 } };
    grid.forEach(function (row, y) {
      row.forEach(function (c, x) {
        if (c === 'A' || c === 'B') { s[c].x += x; s[c].y += y; s[c].n++; }
      });
    });
    ['A', 'B'].forEach(function (k) {
      if (s[k].n) { s[k].x /= s[k].n; s[k].y /= s[k].n; }
    });
    return s;
  }

  function separation(grid) {
    var c = centroids(grid);
    var dx = c.A.x - c.B.x, dy = c.A.y - c.B.y;
    return { dx: dx, dy: dy, dist: Math.sqrt(dx * dx + dy * dy), c: c };
  }

  var api = { spread: spread, ccRow: ccRow, buildGrid: buildGrid, centroids: centroids, separation: separation };
  root.LayoutLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  /* ---------- drawing ---------- */

  var NS = 'http://www.w3.org/2000/svg';
  function el(name, attrs, style) {
    var e = document.createElementNS(NS, name), k;
    for (k in attrs) e.setAttribute(k, attrs[k]);
    if (style) for (k in style) e.style[k] = style[k];
    return e;
  }

  function drawGrid(svg, grid, cents) {
    var W = 46, H = 56, G = 8, P = 20;
    var cols = 0;
    grid.forEach(function (r) { cols = Math.max(cols, r.length); });
    var w = cols * (W + G) - G + P * 2, h = grid.length * (H + G) - G + P * 2;
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    grid.forEach(function (row, y) {
      row.forEach(function (c, x) {
        if (c === '.') return;
        var px = P + x * (W + G), py = P + y * (H + G);
        var dummy = c === 'D';
        var colr = dummy ? 'var(--muted)' : (c === 'A' ? 'var(--a)' : 'var(--b)');
        svg.appendChild(el('rect', { x: px, y: py, width: W, height: H, rx: 3 },
          { fill: dummy ? 'none' : 'var(--diff)', fillOpacity: dummy ? 0 : 0.16, stroke: dummy ? 'var(--muted)' : 'var(--diff)', strokeWidth: 1.5, strokeDasharray: dummy ? '4 3' : 'none' }));
        svg.appendChild(el('rect', { x: px + W / 2 - 5, y: py - 5, width: 10, height: H + 10, rx: 1 },
          { fill: colr, fillOpacity: dummy ? 0.45 : 0.95 }));
        var t = el('text', { x: px + 6, y: py + H - 7 }, { fill: colr, font: '600 11px IBM Plex Mono, monospace' });
        t.textContent = c;
        svg.appendChild(t);
      });
    });
    if (cents) {
      var cx = function (v) { return P + v * (W + G) + W / 2; };
      var cy = function (v) { return P + v * (H + G) + H / 2; };
      var A = cents.A, B = cents.B;
      if (A.n) svg.appendChild(el('circle', { cx: cx(A.x), cy: cy(A.y), r: 11 }, { fill: 'none', stroke: 'var(--ink)', strokeWidth: 3 }));
      if (B.n) {
        var bx = cx(B.x), by = cy(B.y), d = 7;
        svg.appendChild(el('polygon', { points: [bx, by - d, bx + d, by, bx, by + d, bx - d, by].join(',') },
          { fill: 'none', stroke: 'var(--ink)', strokeWidth: 2.5 }));
      }
    }
  }

  /* ---------- builder ---------- */

  function $(id) { return document.getElementById(id); }
  function num(id, lo, hi, dflt) {
    var v = parseInt($(id).value, 10);
    if (isNaN(v)) v = dflt;
    return Math.max(lo, Math.min(hi, v));
  }
  function fmt(v) { return (Math.abs(v) < 0.0005 ? 0 : v).toFixed(2); }

  function drawBuilder() {
    if (!$('b-svg')) return;
    var a = num('in-a', 1, 16, 4), b = num('in-b', 1, 16, 4);
    var rows = parseInt($('in-rows').value, 10) === 2 ? 2 : 1;
    var pattern = $('in-pattern').value, dummies = $('in-dummy').checked;
    var grad = parseFloat($('in-grad').value) || 0.2;
    $('out-grad').textContent = grad.toFixed(2) + ' % per pitch';

    var res = buildGrid({ a: a, b: b, rows: rows, pattern: pattern, dummies: dummies });
    var sep = separation(res.grid);
    drawGrid($('b-svg'), res.grid, sep.c);

    var perfect = sep.dist < 0.0005;
    $('m-sep').textContent = fmt(sep.dist);
    $('m-sep').className = 'n ' + (perfect ? 'good' : 'bad');
    $('m-ca').textContent = '(' + fmt(sep.c.A.x) + ', ' + fmt(sep.c.A.y) + ')';
    $('m-cb').textContent = '(' + fmt(sep.c.B.x) + ', ' + fmt(sep.c.B.y) + ')';
    $('m-err').textContent = (grad * sep.dist).toFixed(3) + ' %';
    $('m-err').className = 'n ' + (perfect ? 'good' : 'bad');
    $('pat-text').textContent = res.grid.map(function (r) { return r.join(' '); }).join('\n');
    $('b-note').textContent = res.note;
    $('b-note').hidden = !res.note;

    var names = [['clustered', 'Clustered'], ['interdigitated', 'Interdigitated'], ['common', 'Common centroid']];
    var vals = names.map(function (n) {
      var p = n[0] === 'common' ? 'common' : n[0];
      return { name: n[1], d: separation(buildGrid({ a: a, b: b, rows: rows, pattern: p, dummies: false }).grid).dist };
    });
    var max = Math.max.apply(null, vals.map(function (v) { return v.d; })) || 1;
    $('compare').innerHTML = '';
    vals.forEach(function (v) {
      var row = document.createElement('div'); row.className = 'bar';
      var l = document.createElement('span'); l.textContent = v.name;
      var wrap = document.createElement('span'); var bar = document.createElement('i');
      bar.style.width = Math.max(2, (v.d / max) * 100) + '%'; wrap.appendChild(bar);
      var n = document.createElement('span'); n.textContent = fmt(v.d);
      row.appendChild(l); row.appendChild(wrap); row.appendChild(n);
      $('compare').appendChild(row);
    });
  }

  function initBuilder() {
    ['in-a', 'in-b', 'in-rows', 'in-pattern', 'in-dummy', 'in-grad'].forEach(function (id) {
      var e = $(id);
      e.addEventListener('input', drawBuilder);
      e.addEventListener('change', drawBuilder);
    });
    document.querySelectorAll('[data-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = btn.dataset.preset.split(',');
        $('in-a').value = p[0]; $('in-b').value = p[1];
        $('in-rows').value = p[2]; $('in-pattern').value = 'common';
        drawBuilder();
      });
    });
    drawBuilder();
  }

  function initHero() {
    var r = buildGrid({ a: 4, b: 4, rows: 2, pattern: 'common', dummies: true });
    if ($('hero-svg')) drawGrid($('hero-svg'), r.grid, separation(r.grid).c);
  }

  /* ---------- flashcards ---------- */

  var CARDS = [
    ['What is the main difference between a MIM and a MOM capacitor?', 'A MIM uses a dedicated thin dielectric between two metal plates and needs extra masks. A MOM uses the normal inter-metal oxide between interdigitated metal fingers and needs no extra mask.'],
    ['Why do analog designers avoid MOS capacitors for precision work?', 'Their capacitance changes with applied voltage and the thin gate oxide leaks. They are dense, which is why they are still used for decoupling.'],
    ['Pelgrom\'s law: how does random mismatch scale with device area?', 'Standard deviation of the mismatch falls as 1 / sqrt(W x L). Four times the area gives half the random mismatch.'],
    ['What kind of error does a common-centroid layout cancel?', 'First-order (linear) gradients across the die, such as oxide thickness or doping trends. It does not fully remove higher-order gradients or random mismatch.'],
    ['Why build ratioed devices from identical unit cells?', 'Every unit sees the same shape and surroundings, so a 1:4 ratio is four copies instead of one device four times wider. Ratios then track well even when absolute values drift.'],
    ['Why add dummy devices at the ends of an array?', 'The outer devices have a different neighbourhood, which changes etching and stress. Dummies give the real devices the same surroundings as the ones in the middle.'],
    ['What does a guard ring do?', 'A ring of substrate or well taps gives carriers a low-resistance path to the supply or ground. It reduces substrate noise coupling and helps prevent latch-up.'],
    ['What causes latch-up?', 'A parasitic PNPN thyristor formed by the PMOS, NMOS, well and substrate. If it triggers, a low-impedance path forms between the supply and ground. Taps and guard rings lower the well and substrate resistances that feed it.'],
    ['What is the antenna effect?', 'During plasma etching, a long metal wire connected to a gate collects charge and can damage the thin gate oxide. Fixes include a protection diode or breaking the wire with a jumper to a higher metal.'],
    ['Why route matched signals symmetrically?', 'Unequal wire length and coupling add unequal parasitic resistance and capacitance, which breaks the matching you built into the devices.'],
    ['What do DRC and LVS check?', 'DRC checks the drawn shapes against the foundry\'s geometric rules. LVS checks that the layout\'s extracted connectivity and devices match the schematic.'],
    ['Where should the bottom plate of a MIM capacitor go in the circuit?', 'Usually to the quieter, lower-impedance node. The bottom plate has the larger parasitic capacitance to the substrate.'],
    ['What do SA and SB describe in LOD?', 'The distances from the gate to the diffusion edge on each side. STI stress depends on them, so matched devices need equal SA and SB.'],
    ['What causes the well proximity effect?', 'Implant ions scatter off the edge of the resist and raise the doping near the well edge. That shifts Vt for devices close to the edge.'],
    ['Why do end dummies help with both LOD and WPE?', 'They move the real devices away from the diffusion end and the well edge, so every real device sees the same stress and doping.'],
    ['Why avoid antenna diodes on high-speed nets?', 'The diode adds capacitance to the net. A jumper to a higher metal fixes the ratio without that load.'],
    ['What does the Blech effect say about electromigration?', 'Very short wires, below a critical length for a given current density, tolerate more current, so shortening a wire can fix a violation.'],
    ['What is the Miller effect on a layout parasitic?', 'A capacitor between an amplifier\'s input and output looks larger by about (1 + gain) from the input, so it hurts bandwidth. Keep gate and drain nets apart.'],
    ['Why does self-heating matter for layout?', 'Heat in a thin fin escapes mostly through the contacts and lowest metals. Those wires run hot, so avoid minimum width there and keep margin in electromigration checks.']
  ];
  var deck = { i: 0, back: false, order: CARDS.map(function (_, k) { return k; }) };

  function drawCard() {
    var c = CARDS[deck.order[deck.i]];
    var btn = $('card');
    btn.className = 'flash' + (deck.back ? ' back' : '');
    btn.querySelector('.side').textContent = deck.back ? 'ANSWER' : 'QUESTION';
    btn.querySelector('.txt').textContent = deck.back ? c[1] : c[0];
    $('prog').textContent = (deck.i + 1) + ' / ' + CARDS.length;
  }
  function step(d) { deck.i = (deck.i + d + CARDS.length) % CARDS.length; deck.back = false; drawCard(); }
  function initDeck() {
    $('card').addEventListener('click', function () { deck.back = !deck.back; drawCard(); });
    $('c-next').addEventListener('click', function () { step(1); });
    $('c-prev').addEventListener('click', function () { step(-1); });
    $('c-shuf').addEventListener('click', function () {
      var o = deck.order, i, j, t;
      for (i = o.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = o[i]; o[i] = o[j]; o[j] = t; }
      deck.i = 0; deck.back = false; drawCard();
    });
    document.addEventListener('keydown', function (e) {
      if (location.hash !== '#flashcards') return;
      if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
    });
    drawCard();
  }

  /* ---------- routing ---------- */

  var LESSONS = ['mim-vs-mom', 'matching', 'common-centroid', 'guard-rings', 'lde', 'antenna', 'electromigration', 'self-heating', 'miller-cap'];
  var VIEWS = ['home', 'builder', 'flashcards', 'about'].concat(LESSONS);
  function route() {
    var h = (location.hash || '#home').slice(1);
    if (VIEWS.indexOf(h) < 0) h = 'home';
    document.querySelectorAll('[data-view]').forEach(function (s) { s.hidden = s.dataset.view !== h; });
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      var on = a.dataset.nav === h || (a.dataset.nav === 'home' && LESSONS.indexOf(h) >= 0);
      a.setAttribute('aria-current', on ? 'page' : 'false');
    });
    window.scrollTo(0, 0);
    if (h === 'builder') drawBuilder();
  }

  document.addEventListener('DOMContentLoaded', function () {
    initHero(); initBuilder(); initDeck();
    window.addEventListener('hashchange', route);
    route();
  });
})(typeof window !== 'undefined' ? window : globalThis);
