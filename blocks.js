/* Block builder: place PLL, TX and RX sub-blocks, wire them, then check structure and floorplan. */
(function () {
  // name: [label, full name, area, colour, role]
  var B = {
    REF: ['REF', 'Reference clock input', 3000, 'well', 'Brings in the clean, slow clock.'],
    PFD: ['PFD', 'Phase-frequency detector', 4400, 'a', 'Compares two clock edges and makes UP and DN pulses.'],
    CP: ['CP', 'Charge pump', 4400, 'a', 'Turns UP and DN pulses into current.'],
    LF: ['FILTER', 'Loop filter', 9000, 'diff', 'Turns current into a smooth control voltage.'],
    VCO: ['VCO', 'Voltage-controlled oscillator', 6400, 'b', 'Turns the control voltage into a frequency.'],
    DIV: ['÷ N', 'Feedback divider', 4400, 'a', 'Divides the fast clock down for comparison.'],
    BUF: ['BUFFER', 'Output clock buffer', 3600, 'well', 'Drives the clock out of the PLL.'],
    TXD: ['DATA', 'Parallel data input', 3600, 'well', 'Slow parallel bits.'],
    SER: ['SERIAL', 'Serializer', 6400, 'a', 'Combines slow bits into one fast stream.'],
    FFE: ['FFE', 'Feed-forward equalizer', 4400, 'a', 'Shapes the signal before the channel.'],
    DRV: ['DRIVER', 'Output driver', 6400, 'b', 'Drives the 50 Ω line.'],
    TPAD: ['PADNET', 'ESD and T-coil', 4900, 'diff', 'Protects the pad and hides its capacitance.'],
    PAD: ['PAD', 'Bond pad', 3600, 'well', 'The connection to the package.'],
    PLL: ['PLL', 'PLL clock source', 6400, 'diff', 'Makes the fast transmit clock.'],
    DCC: ['DCC', 'Duty-cycle correction', 3600, 'diff', 'Makes high and low times equal.'],
    RTERM: ['TERM', 'ESD and termination', 3600, 'diff', 'Protects the input and absorbs the signal.'],
    CTLE: ['CTLE', 'Linear equalizer', 4900, 'a', 'Boosts the high frequencies the channel lost.'],
    SUM: ['SUM', 'Summing node', 3000, 'a', 'Subtracts the DFE correction.'],
    SMP: ['SLICER', 'Data and edge samplers', 4400, 'b', 'Decide 0 or 1 at a clock edge.'],
    DFE: ['DFE', 'Decision feedback taps', 4400, 'b', 'Turn past decisions into a correction.'],
    CDR: ['CDR', 'Clock and data recovery', 6400, 'diff', 'Aligns the sampling clock to the data.'],
    DES: ['DESER', 'Deserializer', 5600, 'a', 'Splits the fast stream into slow bits.'],
    RXD: ['DATA', 'Parallel data output', 3600, 'well', 'Slow parallel bits for the digital side.']
  };
  // req: links needed. A link may list alternatives separated by |. opt: allowed, not needed.
  // near / far: floorplan rules [a, b, limit in px, reason]. sol: [x, y, aspect] on a 340 x 460 canvas.
  var T = {
    pll: { name: 'PLL', decoy: ['CTLE', 'SER'], req: ['REF>PFD', 'PFD>CP', 'CP>LF', 'LF>VCO', 'VCO>BUF', 'VCO>DIV|BUF>DIV', 'DIV>PFD'], opt: [],
      near: [['CP', 'LF', 40, 'the charge pump output is sensitive'], ['LF', 'VCO', 40, 'this is the control voltage, the most sensitive net'], ['VCO', 'BUF', 50, 'a ring or tank node must not drive a long wire']],
      far: [['VCO', 'PFD', 70, 'digital switching disturbs the VCO']],
      sol: { REF: [10, 10, 1], PFD: [10, 100, 1], CP: [110, 100, 1], LF: [110, 200, 1], VCO: [230, 200, 1], BUF: [240, 310, 1], DIV: [10, 310, 1] } },
    tx: { name: 'SerDes TX', decoy: ['CDR', 'CTLE'], req: ['TXD>SER', 'SER>FFE', 'FFE>DRV', 'DRV>TPAD', 'TPAD>PAD', 'PLL>DCC', 'DCC>SER'], opt: ['PLL>SER', 'DCC>FFE'],
      near: [['SER', 'FFE', 40, 'nothing retimes the data after the last multiplexer'], ['FFE', 'DRV', 40, 'this runs at full data rate'], ['DRV', 'TPAD', 40, 'wire here adds output capacitance'], ['TPAD', 'PAD', 40, 'ESD protection must sit at the pad'], ['DCC', 'SER', 50, 'the clock must be corrected close to where it is used']],
      far: [['PLL', 'DRV', 80, 'driver current spikes disturb the PLL']],
      sol: { TXD: [10, 20, 1], SER: [90, 10, 1], FFE: [190, 17, 1], DRV: [240, 110, 1], TPAD: [245, 210, 1], PAD: [250, 300, 1], DCC: [100, 110, 1], PLL: [60, 300, 1] } },
    rx: { name: 'SerDes RX', decoy: ['DRV', 'FFE'], req: ['PAD>RTERM', 'RTERM>CTLE', 'CTLE>SUM', 'SUM>SMP', 'SMP>DFE', 'DFE>SUM', 'SMP>DES', 'SMP>CDR|DES>CDR', 'CDR>SMP', 'DES>RXD'], opt: ['CDR>DES', 'SMP>CDR', 'DES>CDR'],
      near: [['PAD', 'RTERM', 40, 'the signal must meet its termination and ESD first'], ['RTERM', 'CTLE', 50, 'the signal is weak here'], ['SUM', 'SMP', 40, 'part of the DFE loop, which must close in 1 UI'], ['SMP', 'DFE', 40, 'part of the DFE loop, which must close in 1 UI'], ['DFE', 'SUM', 40, 'part of the DFE loop, which must close in 1 UI'], ['SMP', 'DES', 60, 'the first demultiplexer runs at full rate']],
      far: [['CTLE', 'RXD', 70, 'parallel data switching disturbs the weak input'], ['CTLE', 'CDR', 60, 'CDR logic is noisy']],
      sol: { PAD: [10, 20, 1], RTERM: [90, 20, 1], CTLE: [170, 15, 1], SUM: [178, 115, 1], DFE: [80, 150, 1], SMP: [170, 200, 1], DES: [255, 195, 1], RXD: [262, 300, 1], CDR: [150, 300, 1] } }
  };
  var AR = [[1 / 3, '1:3'], [1 / 2, '1:2'], [1, '1:1'], [2, '2:1'], [3, '3:1']], SHAPE = { any: null, sq: 1, wide: 1.6, tall: 0.625 };
  function size(id, ar) { var h = Math.sqrt(B[id][2] / ar); return { w: Math.round(h * ar), h: Math.round(h) }; }
  function gap(p, q) { var dx = Math.max(q.x - (p.x + p.w), p.x - (q.x + q.w), 0), dy = Math.max(q.y - (p.y + p.h), p.y - (q.y + q.h), 0); return Math.sqrt(dx * dx + dy * dy); }
  function overlap(p, q) { return p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h; }
  function verify(key, pl, links, shape) {
    var t = T[key], ids = Object.keys(pl), need = Object.keys(t.sol), st = [], fp = [], nm = function (i) { var s = B[i][1]; return /^[A-Z][A-Z]/.test(s) ? s : s[0].toLowerCase() + s.slice(1); };
    var add = function (l, ok, s) { l.push({ ok: ok, s: s }); };
    var miss = need.filter(function (i) { return !pl[i]; }), extra = ids.filter(function (i) { return need.indexOf(i) < 0; });
    add(st, !miss.length, miss.length ? miss.length + (miss.length > 1 ? ' blocks are' : ' block is') + ' still in the tray.' : 'All ' + need.length + ' blocks are placed.');
    extra.forEach(function (i) { add(st, false, 'The ' + nm(i) + ' does not belong in this circuit.'); });
    var allowed = {}; t.req.forEach(function (r) { r.split('|').forEach(function (x) { allowed[x] = 1; }); }); t.opt.forEach(function (x) { allowed[x] = 1; });
    var ok = 0;
    t.req.forEach(function (r) { if (r.split('|').some(function (x) { return links.indexOf(x) >= 0; })) ok++; else { var f = r.split('|')[0].split('>'); if (pl[f[0]] && pl[f[1]] && links.indexOf(f[1] + '>' + f[0]) < 0) add(st, false, 'A link out of the ' + nm(f[0]) + ' is missing.'); } });
    links.forEach(function (l) { if (allowed[l]) return; var f = l.split('>'); add(st, false, allowed[f[1] + '>' + f[0]] ? 'The arrow between ' + nm(f[0]) + ' and ' + nm(f[1]) + ' points the wrong way.' : 'The link from ' + nm(f[0]) + ' to ' + nm(f[1]) + ' does not belong.'); });
    add(st, ok === t.req.length, ok + ' of ' + t.req.length + ' needed links are correct.');
    var hit = 0; ids.forEach(function (a, i) { ids.slice(i + 1).forEach(function (b) { if (overlap(pl[a], pl[b])) { hit++; add(fp, false, 'The ' + nm(a) + ' overlaps the ' + nm(b) + '.'); } }); });
    if (!hit && ids.length) add(fp, true, 'No blocks overlap.');
    t.near.forEach(function (r) { if (pl[r[0]] && pl[r[1]]) { var g = gap(pl[r[0]], pl[r[1]]) <= r[2]; add(fp, g, g ? 'The ' + nm(r[0]) + ' is close to the ' + nm(r[1]) + '.' : 'Move the ' + nm(r[0]) + ' closer to the ' + nm(r[1]) + ': ' + r[3] + '.'); } });
    t.far.forEach(function (r) { if (pl[r[0]] && pl[r[1]]) { var g = gap(pl[r[0]], pl[r[1]]) >= r[2]; add(fp, g, g ? 'The ' + nm(r[0]) + ' is well away from the ' + nm(r[1]) + '.' : 'Move the ' + nm(r[0]) + ' away from the ' + nm(r[1]) + ': ' + r[3] + '.'); } });
    var m = null;
    if (ids.length) {
      var x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0, sum = 0; ids.forEach(function (i) { var p = pl[i]; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h); sum += p.w * p.h; });
      m = { ar: (x1 - x0) / (y1 - y0), use: Math.min(1, sum / ((x1 - x0) * (y1 - y0))) };
      if (SHAPE[shape]) { var s = m.ar / SHAPE[shape], good = s > 0.72 && s < 1.39; add(fp, good, good ? 'The outline fits the target shape.' : 'The outline is too ' + (s > 1 ? 'wide' : 'tall') + ' for the target shape. Change block shapes or move blocks.'); }
    }
    var all = function (l) { return l.every(function (x) { return x.ok; }); };
    return { st: st, fp: fp, stOk: all(st), fpOk: !miss.length && all(fp), m: m };
  }
  function solution(key) { var o = {}, s = T[key].sol; Object.keys(s).forEach(function (i) { var z = size(i, s[i][2]); o[i] = { x: s[i][0], y: s[i][1], w: z.w, h: z.h, ar: s[i][2] }; }); return o; }
  var api = { T: T, B: B, AR: AR, size: size, verify: verify, solution: solution };
  if (typeof module !== 'undefined') { module.exports = api; return; }
  window.BlockLogic = api;

  var $ = function (i) { return document.getElementById(i); }, key = 'pll', pl = {}, links = [], sel = null, from = null, mode = 'move', H = 460, tray = [];
  var W = function () { return $('bb-canvas').clientWidth; }, snap = function (v) { return Math.round(v / 5) * 5; };
  function clampP(p) { p.x = Math.max(0, Math.min(W() - p.w, p.x)); p.y = Math.max(0, Math.min(H - p.h, p.y)); }
  function say(s) { $('bb-say').textContent = s; }
  function stale() { $('bb-out').hidden = true; }
  function reset(k) { key = k; pl = {}; links = []; sel = from = null; tray = Object.keys(T[k].sol).concat(T[k].decoy).sort(function () { return Math.random() - 0.5; }); setMode('move'); stale(); draw(); }
  function setMode(m) { mode = m; from = null; ['move', 'link'].forEach(function (x) { $('bb-' + x).setAttribute('aria-pressed', x === m); }); $('bb-canvas').classList.toggle('linking', m === 'link'); say(m === 'move' ? 'Drag blocks from the tray, or tap one to add it.' : 'Drag from one block to the next, or tap the source and then the target.'); }
  function place(id, x, y) {
    var z = size(id, 1), p = { x: 0, y: 0, w: z.w, h: z.h, ar: 1 };
    if (x == null) { find: for (var yy = 5; yy < H - p.h; yy += 15) for (var xx = 5; xx < W() - p.w; xx += 15) { p.x = xx; p.y = yy; var big = { x: xx - 12, y: yy - 12, w: p.w + 24, h: p.h + 24 }; if (!Object.keys(pl).some(function (o) { return overlap(big, pl[o]); })) break find; } }
    else { p.x = snap(x - p.w / 2); p.y = snap(y - p.h / 2); }
    clampP(p); pl[id] = p; sel = id; stale(); draw();
  }
  function link(a, b) {
    from = null; if (a === b) { draw(); return; }
    var l = a + '>' + b, i = links.indexOf(l); if (i < 0) { links.push(l); say('Linked ' + B[a][0] + ' to ' + B[b][0] + '. Tap an arrow to remove it.'); } else { links.splice(i, 1); say('Link removed.'); }
    stale(); draw();
  }
  // Point where a line from the block centre, shifted by (ox, oy), leaves the block in direction (dx, dy).
  function edge(p, ox, oy, dx, dy) { var k = Math.min(dx ? (p.w / 2 - Math.sign(dx) * ox) / Math.abs(dx) : 1e9, dy ? (p.h / 2 - Math.sign(dy) * oy) / Math.abs(dy) : 1e9); return [p.x + p.w / 2 + ox + dx * k, p.y + p.h / 2 + oy + dy * k]; }
  function drawLinks(tmp) {
    var s = '<defs><marker id="bb-ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10Z" style="fill:var(--ink)"/></marker></defs>';
    links.forEach(function (l, i) {
      var f = l.split('>'), p = pl[f[0]], q = pl[f[1]], ax = p.x + p.w / 2, ay = p.y + p.h / 2, bx = q.x + q.w / 2, by = q.y + q.h / 2, d = Math.hypot(bx - ax, by - ay) || 1, o = links.indexOf(f[1] + '>' + f[0]) >= 0 ? 9 : 0, ox = -(by - ay) / d * o, oy = (bx - ax) / d * o;
      var u = edge(p, ox, oy, (bx - ax) / d, (by - ay) / d), v = edge(q, ox, oy, (ax - bx) / d, (ay - by) / d), path = 'M' + u.join(' ') + 'L' + v.join(' ');
      s += '<path d="' + path + '" style="stroke:var(--ink);stroke-width:2.2;fill:none" marker-end="url(#bb-ar)"/><path class="hit" data-i="' + i + '" d="' + path + '"/>';
    });
    if (tmp) s += '<path d="M' + tmp.join(' ') + '" style="stroke:var(--a);stroke-width:2.5;stroke-dasharray:5 4;fill:none"/>';
    $('bb-svg').innerHTML = s;
  }
  function draw() {
    var c = $('bb-canvas'), act = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null;
    c.querySelectorAll('.blk').forEach(function (e) { e.remove(); });
    Object.keys(pl).forEach(function (id) {
      var p = pl[id], e = document.createElement('button'); e.type = 'button'; e.className = 'blk' + (sel === id ? ' sel' : '') + (from === id ? ' from' : ''); e.dataset.id = id;
      e.style.cssText = 'left:' + p.x + 'px;top:' + p.y + 'px;width:' + p.w + 'px;height:' + p.h + 'px;--c:var(--' + B[id][3] + ')'; e.setAttribute('aria-label', B[id][1]);
      var t = document.createElement('span'); t.textContent = B[id][0]; if (p.w < B[id][0].length * 7.4 + 6) t.className = 'rot'; e.append(t); c.append(e);
    });
    if (act && pl[act]) c.querySelector('[data-id="' + act + '"]').focus({ preventScroll: true });
    drawLinks();
    var tr = $('bb-tray'); tr.innerHTML = ''; tray.filter(function (i) { return !pl[i]; }).forEach(function (id) { var b = document.createElement('button'); b.type = 'button'; b.className = 'chipb'; b.dataset.id = id; b.style.setProperty('--c', 'var(--' + B[id][3] + ')'); b.textContent = B[id][1]; tr.append(b); });
    if (!tr.children.length) tr.textContent = 'All blocks are on the canvas.';
    $('bb-info').hidden = !sel; if (sel) { $('bb-name').textContent = B[sel][1]; $('bb-role').textContent = B[sel][4]; document.querySelectorAll('#bb-ar-btns button').forEach(function (b, i) { b.setAttribute('aria-pressed', AR[i][0] === pl[sel].ar); }); }
  }
  function shape(id, ar) { var p = pl[id], cx = p.x + p.w / 2, cy = p.y + p.h / 2, z = size(id, ar); p.w = z.w; p.h = z.h; p.ar = ar; p.x = snap(cx - z.w / 2); p.y = snap(cy - z.h / 2); clampP(p); }
  function shuffle() {
    var ids = Object.keys(T[key].sol), best = null;
    for (var n = 0; n < 400 && !best; n++) {
      var o = {}, good = ids.slice().sort(function () { return Math.random() - 0.5; }).every(function (id) {
        for (var k = 0; k < 60; k++) { var ar = AR[n > 200 ? 2 : Math.floor(Math.random() * 5)][0], z = size(id, ar), p = { x: snap(Math.random() * (W() - z.w)), y: snap(Math.random() * (H - z.h)), w: z.w, h: z.h, ar: ar }; clampP(p); var big = { x: p.x - 8, y: p.y - 8, w: p.w + 16, h: p.h + 16 }; if (!Object.keys(o).some(function (q) { return overlap(big, o[q]); })) { o[id] = p; return true; } }
        return false;
      }); if (good) best = o;
    }
    if (!best) best = solution(key);
    pl = best; links = links.filter(function (l) { return l.split('>').every(function (i) { return pl[i]; }); }); sel = from = null; stale(); draw(); say('Blocks shuffled into random shapes and places. Your arrows are kept. Now fix the floorplan.');
  }
  function check() {
    var r = verify(key, pl, links, $('bb-shape').value), fill = function (id, l) { $(id).innerHTML = ''; l.slice().sort(function (a, b) { return a.ok - b.ok; }).forEach(function (x) { var e = document.createElement('li'); e.className = x.ok ? 'good' : 'bad'; e.textContent = (x.ok ? '✓ ' : '✗ ') + x.s; $(id).append(e); }); };
    fill('bb-st', r.st); fill('bb-fp', r.fp.length ? r.fp : [{ ok: false, s: 'Place some blocks first.' }]);
    $('bb-verdict').textContent = r.stOk && r.fpOk ? 'Correct circuit and a sensible floorplan.' : r.stOk ? 'The circuit is correct. The floorplan needs work.' : 'The circuit is not complete yet.';
    $('bb-m').textContent = r.m ? 'Outline ' + r.m.ar.toFixed(2) + ' : 1 (width : height), ' + Math.round(r.m.use * 100) + '% of it used by blocks.' : '';
    $('bb-out').hidden = false; $('bb-out').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  window.openBlocks = function (k) { if (T[k]) { $('bb-type').value = k; if (k !== key || !tray.length) reset(k); } else if (!tray.length) reset(key); Object.keys(pl).forEach(function (i) { clampP(pl[i]); }); draw(); };
  document.addEventListener('DOMContentLoaded', function () {
    var c = $('bb-canvas'), d = null;
    var at = function (e) { var r = c.getBoundingClientRect(); return [e.clientX - r.left - c.clientLeft, e.clientY - r.top - c.clientTop]; };
    var under = function (e) { var x = document.elementFromPoint(e.clientX, e.clientY); x = x && x.closest('.blk'); return x && x.dataset.id; };
    c.addEventListener('pointerdown', function (e) { var b = e.target.closest('.blk'); if (!b || e.button) { return; } var m = at(e), id = b.dataset.id; d = { id: id, m: m, x: pl[id].x, y: pl[id].y, moved: false, link: mode === 'link' }; });
    $('bb-tray').addEventListener('pointerdown', function (e) { var b = e.target.closest('.chipb'); if (!b || e.button) return; d = { chip: b.dataset.id, sx: e.clientX, sy: e.clientY, moved: false }; });
    window.addEventListener('pointermove', function (e) {
      if (!d) return;
      if (d.chip) { if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return; if (!d.g) { d.g = document.createElement('div'); d.g.className = 'ghost'; d.g.textContent = B[d.chip][0]; document.body.append(d.g); } d.moved = true; d.g.style.left = e.clientX + 'px'; d.g.style.top = e.clientY + 'px'; return; }
      var m = at(e); if (!d.moved && Math.hypot(m[0] - d.m[0], m[1] - d.m[1]) < 5) return; d.moved = true;
      var p = pl[d.id];
      if (d.link) { drawLinks([p.x + p.w / 2, p.y + p.h / 2, 'L', m[0], m[1]]); return; }
      p.x = snap(d.x + m[0] - d.m[0]); p.y = snap(d.y + m[1] - d.m[1]); clampP(p); var el = c.querySelector('[data-id="' + d.id + '"]'); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; drawLinks();
    });
    var skip = 0;
    window.addEventListener('pointerup', function (e) {
      if (!d) return; var q = d; d = null; if (q.g) q.g.remove(); if (!q.moved) return; skip = Date.now();
      if (q.chip) { var r = c.getBoundingClientRect(); if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) { var m = at(e); place(q.chip, m[0], m[1]); } return; }
      if (q.link) { var t = under(e); if (t && t !== q.id) link(q.id, t); else drawLinks(); return; }
      sel = q.id; stale(); draw();
    });
    window.addEventListener('pointercancel', function () { if (d && d.g) d.g.remove(); d = null; draw(); });
    c.addEventListener('click', function (e) {
      if (Date.now() - skip < 300) return;
      if (e.target.classList.contains('hit')) { links.splice(+e.target.dataset.i, 1); say('Link removed.'); stale(); draw(); return; }
      var b = e.target.closest('.blk'); if (!b) { sel = from = null; draw(); return; } var id = b.dataset.id;
      if (mode === 'link') { if (from) link(from, id); else { from = id; say('From ' + B[id][0] + '. Now tap the target block.'); draw(); } } else { sel = id; draw(); }
    });
    c.addEventListener('keydown', function (e) { var b = e.target.closest('.blk'), v = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key]; if (!b) return; var p = pl[b.dataset.id]; if (v) { e.preventDefault(); p.x += v[0]; p.y += v[1]; clampP(p); stale(); draw(); } else if (e.key === 'Delete') { sel = b.dataset.id; $('bb-del').click(); } });
    $('bb-tray').addEventListener('click', function (e) { var b = e.target.closest('.chipb'); if (b && Date.now() - skip > 300) place(b.dataset.id); });
    AR.forEach(function (a) { var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = a[1]; b.onclick = function () { shape(sel, a[0]); stale(); draw(); }; $('bb-ar-btns').append(b); });
    $('bb-del').onclick = function () { delete pl[sel]; links = links.filter(function (l) { return l.split('>').indexOf(sel) < 0; }); sel = null; stale(); draw(); };
    $('bb-move').onclick = function () { setMode('move'); draw(); }; $('bb-link').onclick = function () { setMode('link'); draw(); };
    $('bb-type').onchange = function () { var v = this.value; if (location.hash === '#blocks/' + v) reset(v); else location.hash = '#blocks/' + v; };
    $('bb-shape').onchange = stale; $('bb-check').onclick = check; $('bb-shuf').onclick = shuffle; $('bb-reset').onclick = function () { reset(key); };
    $('bb-sol').onclick = function () { pl = solution(key); links = T[key].req.map(function (r) { return r.split('|')[0]; }); $('bb-shape').value = 'any'; sel = from = null; stale(); draw(); say('One possible answer. Others also pass.'); };
    window.addEventListener('resize', function () { if (!c.offsetParent) return; Object.keys(pl).forEach(function (i) { clampP(pl[i]); }); draw(); });
  });
})();
