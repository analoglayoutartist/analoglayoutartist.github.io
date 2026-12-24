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
    ['Why do end dummies help with both LOD and WPE?', 'They move the real devices away from the diffusion end and the well edge. One dummy may not be enough for either effect, so check SA, SB and the well distance after extraction.'],
    ['Why avoid antenna diodes on high-speed nets?', 'The diode adds capacitance to the net. A jumper to a higher metal fixes the ratio without that load.'],
    ['What does the Blech effect say about electromigration?', 'Very short wires, below a critical length for a given current density, tolerate more current, so shortening a wire can fix a violation.'],
    ['What is the Miller effect on a layout parasitic?', 'A capacitor between an amplifier\'s input and output looks larger by about (1 + gain) from the input, so it hurts bandwidth. Keep gate and drain nets apart.'],
    ['Why does self-heating matter for layout?', 'Heat in a thin fin escapes mostly through the contacts and lowest metals. Those wires run hot, so avoid minimum width there and keep margin in electromigration checks.'],
    ['What is the difference between a majority-carrier and a minority-carrier guard ring?', 'A majority-carrier ring (P+ in P-substrate, to ground) lowers local resistance. A minority-carrier ring (N-well in P-substrate, to the supply) collects stray electrons before they reach another device.'],
    ['Where should an antenna jumper be placed?', 'Close to the gate, so only a short piece of the lower metal is attached to the gate while that layer is processed.'],
    ['What is the difference between HBM and CDM?', 'HBM models a charged person touching a pin: about 1.3 A at 2 kV for 100 to 200 ns. CDM models the chip itself discharging through a pin: often several amps for about 1 ns, and it tends to break gate oxides.'],
    ['Why does bus resistance matter in ESD layout?', 'ESD current is over an amp, so each ohm in the path adds more than a volt at the pad. That voltage appears across the gate being protected.'],
    ['What is the ESD design window?', 'The range between the highest normal supply voltage and the voltage that damages the circuit. The protection must turn on and clamp inside it.'],
    ['Why put a clamp beside a gate that is driven from another supply domain?', 'During a CDM event the two grounds can differ by several volts for a moment, and that difference lands on the gate oxide. A local clamp limits it.'],
    ['In a current mirror, which net needs the lowest resistance: gate or source?', 'The source. It carries all the current, and any drop subtracts from VGS. The gate carries almost no DC current.'],
    ['Why send a bias current across the chip and not a gate voltage?', 'Grounds differ from place to place, and that difference adds to VGS. A current stays the same along the wire.'],
    ['Two layouts have the same metal area density. Can one still fail DRC?', 'Yes, on edge (perimeter) density or on gradient. Many narrow lines have far more edge than one wide block of the same area.'],
    ['What are dishing and erosion?', 'Both come from CMP. Dishing is copper in a wide line polished below the oxide. Erosion is a dense area where copper and oxide both wear down.'],
    ['How does an RC-triggered power clamp tell ESD from power-up?', 'By speed. In a nanosecond ESD edge the capacitor has not charged, so the driver turns the BigFET on. In a slow power-up the RC node follows VDD and the BigFET stays off.'],
    ['What does secondary ESD protection do?', 'A series resistor and a small clamp beside the gate limit the voltage the gate sees, after the primary stage at the pad has taken most of the current.'],
    ['Why can an SCR used for ESD cause latch-up?', 'If its holding voltage is below the supply, a noise spike can trigger it in operation and the supply keeps it on.'],
    ['What is the difference between P2P and CD checks?', 'P2P measures the resistance between two points of an ESD path. CD checks that every segment and via can carry the current. A short narrow neck can pass P2P and fail CD.'],
    ['What does LDL mean in PERC?', 'Logic-driven layout. It uses circuit information, such as net voltage or pad connection, to decide which geometric rule applies.'],
    ['Why interleave the stages of a ring oscillator?', 'Placed in order, the last output needs a long wire back to the first input. Interleaving keeps all the wires similar, so every stage has the same load.'],
    ['What is an LVS stamping conflict?', 'Two different nets are connected by taps to the same well or substrate. LVS picks one and reports the others as rejected.'],
    ['What is the difference between an hcell and a black box in LVS?', 'An hcell pair is compared as its own block, contents included. A black box is compared at its pins only, so errors inside it are not reported.'],
    ['When does widening a clock wire make it slower?', 'When the driver resistance dominates. Extra area capacitance then costs more than the lower wire resistance gains.'],
    ['How does the best width of an RC-limited wire change with length?', 'Slowly, at most with the square root of length. Four times the length needs up to twice the width.'],
    ['Why add your own metal after excluding automatic fill near a clock?', 'The excluded strip can fail minimum density. Your own symmetric, grounded metal meets density and loads both sides equally.'],
    ['In a half-rate transmitter, what does a duty-cycle error do?', 'It makes alternate bits longer and shorter, so it turns directly into jitter at the output.'],
    ['How do you get matched clocks out of a 2 x 2 ring?', 'Buffer each stage, bring all outputs to the centre over equal wires, buffer again, and leave as one bundle.'],
    ['What is the difference between positive and negative photoresist?', 'Positive resist washes away where light hits it. Negative resist stays where light hits it.'],
    ['Why is dry etching used for small features?', 'It removes material mainly straight down. Wet etching also cuts sideways under the mask.'],
    ['In ion implantation, what do energy and dose control?', 'Energy controls the depth. Dose controls the amount of dopant.'],
    ['Why is copper made by damascene and not by etching?', 'Copper does not etch well in plasma. So the trench is cut in the insulator, filled with copper and polished.'],
    ['What makes dual damascene different from single?', 'The via and the wire are filled and polished together, with no barrier between them.'],
    ['What is the effective width of a FinFET?', 'Number of fins × (2 × fin height + fin thickness). It comes in whole fins.'],
    ['How is a nanosheet channel released?', 'A selective etch removes the SiGe layers and leaves the silicon sheets, so the gate can surround them.'],
    ['What are the five blocks of a charge-pump PLL?', 'Phase-frequency detector, charge pump, loop filter, VCO and divider.'],
    ['What causes reference spurs in a PLL?', 'A correction that repeats every reference cycle, from UP/DN current mismatch, leakage on the control node, or coupling into it.'],
    ['Which ground should a PLL loop filter use?', 'The same reference as the VCO control input. Any difference between the two acts as control voltage noise.']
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

  // Clock wire calculator. Units: ohm, fF, um; ohm*fF = 1e-3 ps.
  function wireAt(p, w) {
    var r = p.rs * p.len / w, edge = p.cf + 2 * p.cc * p.nb / p.sp, c = p.len * (p.ca * w + edge);
    var drv = 0.69 * p.rd * (c + p.cl) / 1000, res = r * (0.38 * c + 0.69 * p.cl) / 1000;
    return { r: r, c: c, drv: drv, res: res, t: drv + res, tr: (2.2 * p.rd * (c + p.cl) + r * (0.9 * c + 2.2 * p.cl)) / 1000 };
  }
  function wireBest(p) {
    var edge = p.cf + 2 * p.cc * p.nb / p.sp;
    var raw = Math.sqrt(p.rs * (0.38 * p.len * edge + 0.69 * p.cl) / (0.69 * p.rd * p.ca));
    var best = Math.min(p.max, Math.max(p.min, raw)), lim = 1.05 * wireAt(p, best).t, lo = p.min, hi = best, i, m;
    if (wireAt(p, lo).t <= lim) hi = lo;
    else for (i = 0; i < 50; i++) { m = (lo + hi) / 2; if (wireAt(p, m).t <= lim) hi = m; else lo = m; }
    return { raw: raw, best: best, pick: hi };
  }
  if (typeof window !== 'undefined') window.WireLogic = { at: wireAt, best: wireBest };
  var W_IDS = ['rs', 'len', 'freq', 'rd', 'cl', 'ca', 'cf', 'cc', 'sp', 'nb', 'min', 'max'];
  function wfmt(x) { return x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x >= 0.1 ? x.toFixed(2) : x.toFixed(3); }
  function drawWire() {
    var p = {}, bad = false;
    W_IDS.forEach(function (k) { p[k] = parseFloat($('w-' + k).value); if (!isFinite(p[k]) || p[k] < 0 || (['cl', 'cf', 'cc'].indexOf(k) < 0 && p[k] === 0)) bad = true; });
    if (bad || p.max <= p.min) {
      ['pick', 'best', 'r', 'c', 't', 'tr'].forEach(function (k) { $('w-' + k).textContent = '–'; });
      $('w-svg').innerHTML = ''; $('w-tryv').textContent = '';
      $('w-msg').textContent = bad ? 'Enter a value above zero in every field. Load, fringe and coupling may be zero.' : 'The maximum width must be larger than the minimum.';
      return;
    }
    var o = wireBest(p), at = wireAt(p, o.pick), w = p.min * Math.pow(p.max / p.min, $('w-try').value / 100), x = wireAt(p, w);
    var pct = at.tr / (1000 / p.freq) * 100, msg;
    $('w-pick').textContent = wfmt(o.pick) + ' µm'; $('w-best').textContent = wfmt(o.best) + ' µm';
    if (o.raw > p.max) msg = 'The wire resistance is the limit, even at your maximum width. Use a thicker metal, a shorter route or a repeater.';
    else if (at.r < p.rd / 5) msg = 'The driver is the limit. More width would only add capacitance. Increase spacing or use a stronger driver.';
    else msg = 'Wire and driver both matter here. Widen up to the suggested width, then increase spacing.';
    msg += ' At the suggested width the rise time is ' + pct.toFixed(0) + '% of the clock period' + (pct <= 20 ? ', within the 20% guide.' : ', above the 20% guide' + (pct > 40 ? '. The clock may not reach full swing, so split the route with repeaters.' : ', so consider a repeater or a stronger driver.'));
    $('w-msg').textContent = msg;
    $('w-tryv').textContent = wfmt(w) + ' µm';
    $('w-r').textContent = wfmt(x.r) + ' Ω'; $('w-c').textContent = wfmt(x.c) + ' fF'; $('w-t').textContent = wfmt(x.t) + ' ps';
    $('w-tr').textContent = wfmt(x.tr) + ' ps';
    var X0 = 40, X1 = 308, Y0 = 164, Y1 = 14, n = 60, i, q, pts = [], top = 0;
    for (i = 0; i <= n; i++) { q = p.min * Math.pow(p.max / p.min, i / n); pts.push([q, wireAt(p, q)]); }
    top = Math.min(Math.max(pts[0][1].t, pts[n][1].t), 4 * wireAt(p, o.best).t) * 1.05;
    var px = function (v) { return X0 + (X1 - X0) * Math.log(v / p.min) / Math.log(p.max / p.min); };
    var py = function (v) { return Y0 - (Y0 - Y1) * Math.min(v, top) / top; };
    var line = function (k, col, wd) { return '<polyline points="' + pts.map(function (a) { return px(a[0]).toFixed(1) + ',' + py(a[1][k]).toFixed(1); }).join(' ') + '" style="fill:none;stroke:var(--' + col + ');stroke-width:' + wd + '"/>'; };
    var tx = function (a, b, s, an) { return '<text x="' + a + '" y="' + b + '" text-anchor="' + (an || 'middle') + '" style="fill:var(--muted);font:500 10px var(--mono)">' + s + '</text>'; };
    var s = '<path d="M' + X0 + ' ' + Y1 + 'V' + Y0 + 'H' + X1 + '" style="fill:none;stroke:var(--line);stroke-width:1.5"/>';
    s += '<rect x="' + px(o.pick) + '" y="' + Y1 + '" width="' + Math.max(2, px(o.best) - px(o.pick)) + '" height="' + (Y0 - Y1) + '" style="fill:var(--diff);fill-opacity:.2"/>';
    s += line('drv', 'a', 1.8) + line('res', 'b', 1.8) + line('t', 'ink', 2.6);
    s += '<circle cx="' + px(w) + '" cy="' + py(x.t) + '" r="5" style="fill:var(--panel);stroke:var(--ink);stroke-width:2.5"/>';
    s += tx(X0, 178, wfmt(p.min)) + tx(X1, 178, wfmt(p.max), 'end') + tx(px(Math.sqrt(p.min * p.max)), 178, wfmt(Math.sqrt(p.min * p.max))) + tx((X0 + X1) / 2, 194, 'width (µm), green: suggested to best') + tx(X0 - 4, Y1 + 8, wfmt(top), 'end') + tx(X0 - 4, Y0, '0', 'end') + tx(X0 - 4, 90, 'ps', 'end');
    $('w-svg').innerHTML = s;
  }
  // Edge density demo: n full-length lines in a 10 x 10 um window.
  function drawEdge() {
    var n = +$('ed-n').value, a = +$('ed-a').value, w = a / 10 / n, p = 10 / n, s = '<rect x="10" y="10" width="180" height="180" style="fill:var(--panel);stroke:var(--ink);stroke-width:1.5"/>', i, x;
    for (i = 0; i < n; i++) { x = 10 + 18 * (i * p + (p - w) / 2); s += '<rect x="' + x + '" y="10" width="' + 18 * w + '" height="180" style="fill:var(--a);fill-opacity:.45"/><path d="M' + x + ' 10V190M' + (x + 18 * w) + ' 10V190" style="stroke:var(--b);stroke-width:' + (n > 10 ? 1 : 2) + '"/>'; }
    $('ed-svg').innerHTML = s; $('ed-nv').textContent = n; $('ed-av').textContent = a + '%';
    $('ed-ad').textContent = a + '%'; $('ed-ed').textContent = (n * 0.2).toFixed(1);
    $('ed-say').textContent = n + (n > 1 ? ' lines' : ' line') + ' of ' + w.toFixed(2) + ' µm: ' + 2 * n + ' edges × 10 µm = ' + 20 * n + ' µm of edge';
  }
  // CMP animation: the same layout without and with dummy fill.
  var CM = { t: 0, on: true, last: 0, seen: false, step: -1 }, CM_T = [0, 3.5, 7, 13, 19];
  var CM_SAY = ['Step 1. Trenches are etched into the oxide. On the left the wires are dense. On the right there is empty space, or dummy fill.',
    'Step 2. Copper is deposited everywhere. It fills the trenches and leaves extra copper on top.',
    'Step 3. The pad polishes the extra copper away. Without fill, the dense area keeps wearing down while the solid oxide barely moves. With fill, both sides wear alike.',
    'Step 4. The next layer copies the surface below it. Without fill it sags, and the next pattern is out of focus there. With fill it is flat.'];
  function drawCmp() {
    var t = CM.t, k = t < CM_T[1] ? 0 : t < CM_T[2] ? 1 : t < CM_T[3] ? 2 : 3;
    var ease = function (a, d) { var x = Math.max(0, Math.min(1, (t - a) / d)); return x * x * (3 - 2 * x); };
    var etch = ease(0.4, 2), cu = ease(CM_T[1], 2), pol = ease(CM_T[2], 4.5), nxt = ease(CM_T[3], 2), out = '';
    var tx = function (x, y, s, c, a) { return '<text x="' + x + '" y="' + y + '" class="t' + (c ? ' b' : '') + '"' + (a ? ' style="fill:var(--' + a + ')"' : '') + '>' + s + '</text>'; };
    [0, 1].forEach(function (fill) {
      var y0 = fill ? 134 : 4, top = y0 + 46, bot = y0 + 104, pts = [], x, i, s = '';
      var final = function (x) { if (fill) return 3; var e = Math.max(0, Math.min(1, (x - 118) / 44)); return 13 * (1 - e * e * (3 - 2 * e)); };
      var surf = function (x) { return top - 14 * cu + (14 * cu + final(x)) * pol; };
      for (x = 10; x <= 290; x += 4) pts.push(x + ' ' + surf(x).toFixed(2));
      s += '<clipPath id="cm-c' + fill + '"><path d="M10 ' + bot + 'L' + pts.join('L') + 'L290 ' + bot + 'Z"/></clipPath><g clip-path="url(#cm-c' + fill + ')">';
      s += '<rect x="10" y="' + top + '" width="280" height="' + (bot - top) + '" style="fill:var(--line)"/><rect x="10" y="' + (top - 14) + '" width="280" height="14" style="fill:var(--well)"/>';
      for (i = 0; i < (fill ? 22 : 9); i++) s += '<rect x="' + (18 + i * 12) + '" y="' + top + '" width="8" height="' + 28 * etch + '" style="fill:var(--' + (cu < 0.02 ? 'panel' : i > 8 ? 'muted' : 'well') + ')"/>';
      s += '</g>';
      if (nxt > 0) {
        var up = pts.map(function (p) { var q = p.split(' '); return q[0] + ' ' + (q[1] - 15 * nxt).toFixed(2); });
        s += '<path d="M' + pts.join('L') + 'L' + up.slice().reverse().join('L') + 'Z" style="fill:var(--diff);fill-opacity:.35"/><path d="M' + up.join('L') + '" style="fill:none;stroke:var(--diff);stroke-width:2"/>';
        if (nxt === 1) {
          var f = surf(286) - 15; s += '<path d="M10 ' + f + 'H290" style="stroke:var(--' + (fill ? 'ink' : 'b') + ');stroke-width:1.3;stroke-dasharray:5 3"/>';
          s += fill ? tx(10, f - 8, 'surface stays in focus') : tx(10, f - 8, 'out of focus here', 1, 'b') + tx(196, f - 8, 'focus height');
        }
      }
      if (k === 2 && pol < 1) { var py = surf(286) - 11; s += '<rect x="' + (22 + 12 * Math.sin(t * 5)) + '" y="' + py + '" width="256" height="10" rx="3" style="fill:var(--ink)"/>' + tx(112, py - 4, 'polishing pad'); }
      s += tx(10, y0 + 10, fill ? 'WITH DUMMY FILL' : 'WITHOUT FILL', 1) + tx(40, bot + 13, 'dense wires') + tx(190, bot + 13, fill ? 'dummy fill' : 'empty area');
      out += s;
    });
    $('cm-svg').innerHTML = out;
    if (k !== CM.step) { CM.step = k; $('cm-say').textContent = CM_SAY[k]; document.querySelectorAll('[data-cm]').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.cm === k); }); }
  }
  function cmpTick(now) {
    CM.raf = 0; if (!CM.on || !CM.seen) return;
    CM.t = (CM.t + Math.min(0.1, (now - CM.last) / 1000)) % CM_T[4]; CM.last = now; drawCmp(); CM.raf = requestAnimationFrame(cmpTick);
  }
  function cmpRun() { $('cm-play').textContent = CM.on ? 'Pause' : 'Play'; if (CM.on && CM.seen && !CM.raf) { CM.last = performance.now(); CM.raf = requestAnimationFrame(cmpTick); } }
  function initCmp() {
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) { CM.on = false; CM.t = CM_T[4] - 0.1; }
    $('cm-play').onclick = function () { CM.on = !CM.on; cmpRun(); };
    // A step button jumps to the finished state of that step and pauses.
    document.querySelectorAll('[data-cm]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.cm; CM.on = false; CM.t = CM_T[i + 1] - 0.1; drawCmp(); cmpRun(); }; });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { CM.seen = e[e.length - 1].isIntersecting; cmpRun(); }).observe($('cm-fig')); else CM.seen = true;
    drawCmp(); cmpRun();
  }
  function initWire() {
    initCmp();
    document.querySelectorAll('.stepper').forEach(function (s) {
      var f = s.querySelectorAll('.fr'), i = 0, a = s.querySelector('.st-prev'), b = s.querySelector('.st-next');
      var go = function (d) { f[i].hidden = true; i = (i + d + f.length) % f.length; f[i].hidden = false; a.disabled = i === 0; b.textContent = i === f.length - 1 ? 'Start again' : 'Next step'; s.querySelector('.st-n').textContent = (i + 1) + ' / ' + f.length; };
      a.onclick = function () { go(-1); }; b.onclick = function () { go(1); };
    });
    ['ed-n', 'ed-a'].forEach(function (k) { $(k).addEventListener('input', drawEdge); $(k).addEventListener('change', drawEdge); });
    drawEdge();
    W_IDS.concat('try').forEach(function (k) { $('w-' + k).addEventListener('input', drawWire); $('w-' + k).addEventListener('change', drawWire); });
    drawWire();
  }

  var LESSONS = ['fab-wafer', 'fab-litho', 'fab-etch', 'fab-doping', 'fab-cmos', 'fab-metal', 'fab-finfet', 'matching', 'common-centroid', 'mirrors', 'mim-vs-mom', 'passives', 'sti', 'lde', 'pcells', 'density', 'antenna', 'guard-rings', 'esd', 'lup-esd', 'perc', 'electromigration', 'self-heating', 'miller-cap', 'clock-routing', 'pll', 'ring-vco', 'serdes', 'serdes-tx', 'serdes-rx', 'lvs', 'interview'];
  var VIEWS = ['home', 'builder', 'flashcards', 'about', 'wire', 'practice', 'quiz', 'blocks'].concat(LESSONS);
  function route() {
    var parts = (location.hash || '#home').slice(1).split('/'), h = parts[0];
    if (VIEWS.indexOf(h) < 0) h = 'home';
    document.querySelectorAll('[data-view]').forEach(function (s) { s.hidden = s.dataset.view !== h; });
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      var tool = ['builder', 'blocks', 'wire', 'flashcards', 'interview'].indexOf(h) >= 0;
      var on = a.dataset.nav === h || (a.dataset.nav === 'practice' && tool) || (a.dataset.nav === 'home' && !tool && LESSONS.indexOf(h) >= 0);
      a.setAttribute('aria-current', on ? 'page' : 'false');
    });
    window.scrollTo(0, 0);
    if (h === 'builder') drawBuilder();
    if (h === 'quiz') window.openQuiz(parts[1]);
    if (h === 'blocks') window.openBlocks(parts[1]);
  }

  document.addEventListener('DOMContentLoaded', function () {
    initHero(); initBuilder(); initDeck(); initWire();
    window.addEventListener('hashchange', route);
    route();
  });
})(typeof window !== 'undefined' ? window : globalThis);
