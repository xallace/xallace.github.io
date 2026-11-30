/* Lab 1 · Rolling resistance · UI and drawing. Colours from CSS tokens via VDL.colors().
   Colour code: accent = what the user set and the rolling resistance, grey = nominal pressure and book values,
   vermilion = forces against the travel direction, cyan = splash and stiffness, ochre = toe-in and patch length. */
(function () {
  'use strict';
  const M = window.RollingResistance, V = window.VDL, $ = V.$, fmt = V.fmt;
  const S = { tyre: 'HR', Fz: 4000, p: 2.5, v: 80, basis: 'road', x3: false, h: 0, b: 0.195, toe: 0.3, caFz: 25, Mb: 0 };
  const T = () => M.TYRES[S.tyre];
  const thou = (x) => fmt(x, 0).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const N = (x) => thou(x) + ' N';
  const mm = (x, d = 1) => fmt(x * 1000, d) + ' mm';
  const pc = (x, d = 2) => fmt(x * 100, d) + ' %';
  const dpc = (x, d = 0) => (x >= 0 ? '+' : '') + fmt(x * 100, d) + ' %';
  const bar = (p) => fmt(p, 2) + ' bar';
  const kmh = (v) => fmt(v, 0) + ' km/h';
  const W = (x) => (x >= 1000 ? fmt(x / 1000, 2) + ' kW' : fmt(x, 0) + ' W');
  const E_X = 20;   // exaggeration of e in Fig. 1

  /* ---------- shared controls ---------- */
  function presets(id, list, onPick) {
    $(id).innerHTML = list.map((x, i) => `<button class="preset-btn" data-i="${i}">${x.label}</button>`).join('');
    const btns = () => document.querySelectorAll('#' + id + ' .preset-btn');
    btns().forEach((b) => b.addEventListener('click', () => { onPick(list[Number(b.dataset.i)]); btns().forEach((x) => x.classList.remove('active')); b.classList.add('active'); }));
    return () => btns().forEach((x) => x.classList.remove('active'));
  }
  const syncs = [];
  const syncAll = () => syncs.forEach((f) => f());
  const clears = [];
  const clearAll = () => clears.forEach((f) => f());
  const changed = () => { clearAll(); syncAll(); redraw(); };
  const pick = (p) => { p.f(); syncAll(); redraw(); };

  document.querySelectorAll('.sel-tyre').forEach((el) => {
    el.innerHTML = Object.values(M.TYRES).map((t) => `<option value="${t.id}">${t.name}</option>`).join('');
    el.addEventListener('change', () => { S.tyre = el.value; changed(); });
  });
  syncs.push(() => {
    document.querySelectorAll('.sel-tyre').forEach((el) => { el.value = S.tyre; });
    $('btn-true').classList.toggle('active', !S.x3); $('btn-x3').classList.toggle('active', S.x3);
    $('btn-road').classList.toggle('active', S.basis === 'road'); $('btn-drum').classList.toggle('active', S.basis === 'drum');
    document.querySelectorAll('#w-water button').forEach((b) => b.classList.toggle('active', Number(b.dataset.h) === S.h));
  });
  $('btn-true').addEventListener('click', () => { S.x3 = false; syncAll(); redraw(); });
  $('btn-x3').addEventListener('click', () => { S.x3 = true; syncAll(); redraw(); });
  $('btn-road').addEventListener('click', () => { S.basis = 'road'; syncAll(); redraw(); });
  $('btn-drum').addEventListener('click', () => { S.basis = 'drum'; syncAll(); redraw(); });

  for (const n of [1, 2, 3]) {
    syncs.push(V.slider('in-fz' + n, S, 'Fz', N, changed));
    syncs.push(V.slider('in-p' + n, S, 'p', bar, changed));
    syncs.push(V.slider('in-v' + n, S, 'v', kmh, changed));
  }

  /* ================= 1 · contact patch ================= */
  clears.push(presets('p-presets', [
    { label: 'Nominal · 4 kN, 2.5 bar', f: () => { S.Fz = 4000; S.p = T().pN; } },
    { label: '+0.5 bar', f: () => { S.Fz = 4000; S.p = T().pN + 0.5; } },
    { label: '−0.5 bar', f: () => { S.Fz = 4000; S.p = T().pN - 0.5; } },
    { label: 'Half pressure · 1.25 bar', f: () => { S.Fz = 4000; S.p = T().pN / 2; } },
    { label: 'Heavy load · 5.5 kN', f: () => { S.Fz = 5500; S.p = T().pN; } }
  ], pick));

  function updPatch() {
    const t = T(), fr = M.fR(t, S.Fz, S.p, S.v, 'road'), P = M.patch(t, S.Fz, S.p, fr), c = M.stiffness(t, S.p);
    const fN = M.fR(t, S.Fz, t.pN, S.v, 'road'), rel = fr / fN - 1;
    V.verdict('v-z', 'info', mm(P.z), 'c = ' + fmt(c / 1000, 0) + ' kN/m at ' + bar(S.p));
    V.verdict('v-patch', 'info', mm(2 * P.l, 0), 'Fz/p = ' + fmt(P.area * 1e4, 0) + ' cm² · mean width ' + mm(P.width, 0));
    V.verdict('v-e', 'info', mm(P.e, 2), 'fR r = ' + mm(fr * t.r, 2) + ' · fR = ' + pc(fr));
    const cls = Math.abs(rel) < 0.05 ? 'pass' : rel > 0.15 ? 'fail' : 'warn';
    V.verdict('v-fr', cls, N(fr * S.Fz), (Math.abs(rel) < 0.005 ? 'nominal pressure' : dpc(rel) + ' against ' + bar(t.pN)) + ' · ' + W(fr * S.Fz * S.v / 3.6) + ' at ' + kmh(S.v));
    $('n-tyre').textContent = 'Flat road, free-rolling wheel at ' + kmh(S.v) + '. Grey dashed: the undeformed tyre. ' +
      (S.x3 ? 'Deflection drawn 3 times larger; ' : 'Deflection to scale; ') + 'the shift e of the pressure centre drawn ' + E_X + ' times larger. ' +
      'Below the road: the pressure along the patch (Fig. 2). The load acts ahead of the axle by e, so the car has to push the axle with FR to keep the wheel rolling: Fz e = FR r.';
  }

  function drawTyre() {
    const el = $('fig-tyre');   // on narrow screens size the canvas to the drawing
    el.style.height = el.clientWidth && el.clientWidth < 600 ? Math.round(el.clientWidth * 1.12) + 'px' : '';
    const cv = V.setup(el); if (!cv) return;
    const { g, C, w, h } = cv, t = T(), fr = M.fR(t, S.Fz, S.p, S.v, 'road'), P = M.patch(t, S.Fz, S.p, fr);
    const r = t.r, zD = P.z * (S.x3 ? 3 : 1), lD = Math.sqrt(2 * r * zD), qDepth = 0.4 * r;
    const sc = Math.min((h - 74) / (2 * r - zD + qDepth), (w - 40) / (2 * r * 1.3));
    if (!(sc > 0)) return;
    const cx = w / 2, top = 26, roadY = top + (2 * r - zD) * sc, hubY = roadY - (r - zD) * sc, R = r * sc;
    // the reference for the pressure scale: the highest pressure over the whole slider range of this tyre
    const qRef = M.patch(t, 6000, 4, 0, 21).k * M.deflection(t, 6000, 4);
    const qs = qDepth * sc / qRef, xs = lD / P.l;            // patch x drawn with the drawn deflection
    // tyre above the road
    g.save(); g.beginPath(); g.rect(0, 0, w, roadY); g.clip();
    g.fillStyle = C.fill; g.strokeStyle = C.ink; g.lineWidth = 1.6;
    g.beginPath(); g.arc(cx, hubY, R, 0, 2 * Math.PI); g.fill(); g.stroke();
    g.strokeStyle = C.dim; g.lineWidth = 1; g.beginPath(); g.arc(cx, hubY, R * 0.92, 0, 2 * Math.PI); g.stroke();
    g.restore();
    g.fillStyle = C.paper; g.strokeStyle = C.soft; g.lineWidth = 1.4;
    g.beginPath(); g.arc(cx, hubY, R * 0.6, 0, 2 * Math.PI); g.fill(); g.stroke();
    g.beginPath(); g.arc(cx, hubY, R * 0.1, 0, 2 * Math.PI); g.stroke();
    // rotation (rolling to the right = clockwise on screen)
    g.strokeStyle = C.soft; g.lineWidth = 1.4; g.beginPath(); g.arc(cx, hubY, R * 0.4, -2.3, -0.9); g.stroke();
    const ra = -0.9, rx = cx + R * 0.4 * Math.cos(ra), ry = hubY + R * 0.4 * Math.sin(ra);
    V.arrow(g, rx - 4 * Math.cos(ra + Math.PI / 2), ry - 4 * Math.sin(ra + Math.PI / 2), rx, ry, C.soft, 1.4, 7);
    // road
    g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(10, roadY); g.lineTo(w - 10, roadY); g.stroke();
    g.strokeStyle = C.accent; g.lineWidth = 3.5; g.beginPath(); g.moveTo(cx - lD * sc, roadY); g.lineTo(cx + lD * sc, roadY); g.stroke();
    // pressure below the road: springs only (dashed) and with hysteresis (filled)
    const poly = (pts) => pts.map(([x, q]) => [cx + x * xs * sc, roadY + q * qs]);
    const A = poly(P.pts), B = poly(P.sym);
    g.fillStyle = C.accentSoft; g.strokeStyle = C.accent; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(A[0][0], roadY); A.forEach((p) => g.lineTo(p[0], p[1])); g.lineTo(A[A.length - 1][0], roadY); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = C.soft; g.setLineDash([4, 3]); g.lineWidth = 1.2; g.beginPath(); B.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); g.setLineDash([]);
    // undeformed tyre below the road
    g.save(); g.beginPath(); g.rect(0, roadY + 1, w, h); g.clip();
    g.strokeStyle = C.ink; g.setLineDash([4, 3]); g.lineWidth = 1; g.beginPath(); g.arc(cx, hubY, R, 0, Math.PI); g.stroke(); g.setLineDash([]);
    g.restore();
    for (let i = 10; i < A.length - 5; i += 12) if (A[i][1] - roadY > 10) V.arrow(g, A[i][0], A[i][1] - 1, A[i][0], roadY + 3, C.accent, 1, 5);
    // axle line and resultant at e (exaggerated)
    const yLow = roadY + qDepth * sc + 8, xe = cx + P.e * E_X * sc;
    g.strokeStyle = C.dim; g.setLineDash([5, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(cx, hubY - R - 4); g.lineTo(cx, yLow + 10); g.stroke(); g.setLineDash([]);
    V.arrow(g, xe, yLow + 6, xe, roadY + 2, C.ink, 2.4, 9);
    g.strokeStyle = C.soft; g.lineWidth = 1; g.beginPath(); g.moveTo(cx, yLow + 14); g.lineTo(xe, yLow + 14); g.stroke();
    V.tag(g, C, 'e = ' + mm(P.e, 2) + ' (×' + E_X + ')', xe + 8, yLow + 14, C.ink, 'left', 10);
    // forces: Fz on the axle, FR at the road, the push of the car on the axle
    V.arrow(g, cx, hubY - R * 0.55, cx, hubY - 3, C.ink, 2, 8);
    V.tag(g, C, 'Fz ' + N(S.Fz), cx + 8, hubY - R * 0.5, C.ink, 'left', 10);
    const fl = Math.max(26, Math.min(R * 0.7, fr / 0.02 * R * 0.5));
    V.arrow(g, cx - lD * sc - 4, roadY - 9, cx - lD * sc - 4 - fl, roadY - 9, C.vermilion, 2.2, 8);
    V.tag(g, C, 'FR ' + N(fr * S.Fz), cx - lD * sc - 8 - fl, roadY - 22, C.vermilion, 'left', 10);
    V.arrow(g, cx + R * 0.12, hubY, cx + R * 0.12 + fl, hubY, C.soft, 1.8, 8);
    V.tag(g, C, 'push from the car', cx + R * 0.12 + fl + 6, hubY, C.soft, 'left', 10);
    // deflection and patch labels
    const zx = cx + R + 10;
    g.strokeStyle = C.soft; g.lineWidth = 1; g.beginPath(); g.moveTo(zx - 6, roadY + zD * sc); g.lineTo(zx + 6, roadY + zD * sc); g.stroke();
    V.tag(g, C, 'z = ' + mm(P.z) + (S.x3 ? ' (×3)' : ''), Math.min(zx + 2, w - 8), roadY + Math.max(12, zD * sc + 10), C.ink, zx + 110 > w ? 'right' : 'left', 10);
    V.tag(g, C, '2lL = ' + mm(2 * P.l, 0), cx - lD * sc - 6, roadY + 14, C.accent, 'right', 10);
    V.arrow(g, w - 96, 14, w - 22, 14, C.soft, 1.4, 7);
    V.tag(g, C, 'v = ' + kmh(S.v), w - 100, 14, C.soft, 'right', 10);
  }

  function drawQ() {
    const cv = V.setup($('fig-q')); if (!cv) return;
    const { C, w, h } = cv, t = T(), fr = M.fR(t, S.Fz, S.p, S.v, 'road'), P = M.patch(t, S.Fz, S.p, fr);
    const nominal = Math.abs(S.p - t.pN) > 0.01;
    const PN = M.patch(t, S.Fz, t.pN, M.fR(t, S.Fz, t.pN, S.v, 'road'));
    const k = (pts) => pts.map(([x, q]) => [x * 1000, q / 1000]);
    const series = [];
    if (nominal) series.push({ pts: k(PN.pts), color: C.dim, width: 1.2, label: 'nominal ' + bar(t.pN) + ', same load' });
    series.push({ pts: k(P.sym), color: C.soft, width: 1.3, dash: [5, 3], label: 'springs only · symmetric' });
    series.push({ pts: k(P.pts), color: C.accent, width: 2.2, label: 'with hysteresis · ' + bar(S.p) });
    const diff = P.pts.map((p, i) => [p[0] * 1000, (p[1] - P.sym[i][1]) / 1000 * 5]);
    series.push({ pts: diff, color: C.ochre, width: 1.4, dash: [2, 2], label: 'difference × 5 · the part that brakes' });
    const xm = Math.max(P.l, PN.l) * 1000 * 1.08;
    const ym = Math.max(...P.pts.map((p) => p[1]), ...PN.pts.map((p) => p[1])) / 1000 * 1.3;
    const dm = Math.max(...diff.map((p) => Math.abs(p[1]))) * 1.15;
    V.chart(cv, { x: 0, y: 0, w, h }, {
      x: [-xm, xm], y: [-dm, ym], xlabel: 'x · along the patch in mm, travel →', title: 'q · contact pressure per length in N/mm', series, legendLeft: true,
      vlines: [{ x: 0, color: C.dim, dash: [3, 3] }, { x: P.e * 1000, color: C.accent, dash: [4, 3], label: 'e' }]
    });
  }

  function renderTyre() {
    const t = T(), c = M.coeffs(t, t.FzN, t.pN);
    $('tbl-tyre').innerHTML = [
      ['Nominal pN · load', bar(t.pN) + ' · ' + N(t.FzN)], ['Radius r · width b', mm(t.r, 0) + ' · ' + mm(t.b, 0)],
      ['Stiffness at pN', fmt(M.stiffness(t, t.pN) / 1000, 0) + ' kN/m'], ['fR0 · fR1 · fR4 at pN (drum)', fmt(c.f0 * 100, 2) + ' · ' + fmt(c.f1 * 100, 2) + ' · ' + fmt(c.f4 * 100, 3) + ' ×10⁻²'],
      ['Loss factor dH (fit)', fmt(t.dH, 3)], ['Speed rating', 'up to ' + kmh(t.vmax)]
    ].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('');
  }

  /* ================= 2 · speed and pressure ================= */
  clears.push(presets('s-presets', [
    { label: 'Nominal · 100 km/h', f: () => { S.Fz = 4000; S.p = T().pN; S.v = 100; } },
    { label: 'Motorway · 160 km/h', f: () => { S.Fz = 4000; S.p = T().pN; S.v = 160; } },
    { label: '+0.5 bar at 160 km/h', f: () => { S.Fz = 4000; S.p = T().pN + 0.5; S.v = 160; } },
    { label: 'Half pressure at 100 km/h', f: () => { S.Fz = 4000; S.p = T().pN / 2; S.v = 100; } },
    { label: 'Fig. 2.5 · HR on the drum', f: () => { S.tyre = 'HR'; S.Fz = 4000; S.p = T().pN; S.v = 160; S.basis = 'drum'; } }
  ], pick));

  function updSpeed() {
    const t = T(), fr = M.fR(t, S.Fz, S.p, S.v, S.basis), fRoad = M.fR(t, S.Fz, S.p, S.v, 'road'), co = M.coeffs(t, S.Fz, S.p);
    const over = S.v > t.vmax;
    V.verdict('v-frv', over ? 'warn' : 'info', pc(fr), (S.basis === 'drum' ? '2 m drum' : 'flat road') + ' · ' + (over ? 'above the speed rating ' + kmh(t.vmax) : 'fR0 share ' + pc((S.basis === 'drum' ? co.f0 : co.f0 / M.DRUM) / fr, 0)));
    const P1 = fRoad * S.Fz * S.v / 3.6;
    V.verdict('v-pow', 'info', W(P1), 'one wheel, flat road · four such wheels ' + W(4 * P1));
    const c = M.stiffness(t, S.p), f2 = M.wheelHop(t, S.p);
    V.verdict('v-c', 'info', fmt(c / 1000, 0) + ' kN/m', 'wheel hop ' + fmt(f2, 1) + ' Hz · z = ' + mm(M.deflection(t, S.Fz, S.p)));
    const fN = M.fR(t, S.Fz, t.pN, S.v, 'road'), rel = fRoad / fN - 1, cr = c / M.stiffness(t, t.pN) - 1;
    if (Math.abs(S.p - t.pN) < 0.01) V.verdict('v-nom', 'pass', 'NOMINAL', bar(t.pN) + ' · move the pressure slider to compare');
    else V.verdict('v-nom', rel > 0.1 ? 'fail' : rel > 0.02 ? 'warn' : 'pass', 'fR ' + dpc(rel), 'stiffness ' + dpc(cr) + ' · wheel hop ' + dpc(f2 / M.wheelHop(t, t.pN) - 1) + ' against ' + bar(t.pN));
    $('n-fv').textContent = 'Accent: set pressure; grey: nominal pressure ' + bar(t.pN) + '; dashed: the speed-independent part fR0 from the contact patch. ' +
      (S.tyre === 'HR' ? 'Bars: HR range read off Fig. 2.5 (drum, nominal pressure for 160 km/h)' + (S.basis === 'road' ? ', divided by 1.14 for the flat road. ' : '. ') : 'Fig. 2.5 shows ranges for SR too; the lab compares only the HR range. ') +
      'Above about 150 km/h the fourth-power term takes over: standing waves round the tyre (p. 13).';
  }

  function drawFv() {
    const cv = V.setup($('fig-fv')); if (!cv) return;
    const { g, C, w, h } = cv, t = T(), vm = Math.max(t.vmax, S.v), bf = S.basis === 'drum' ? 1 : 1 / M.DRUM;
    const vs = Array.from({ length: 106 }, (_, i) => i / 105 * vm);
    const cur = vs.map((v) => [v, M.fR(t, S.Fz, S.p, v, S.basis) * 100]);
    const nom = vs.map((v) => [v, M.fR(t, S.Fz, t.pN, v, S.basis) * 100]);
    const f0 = M.fR(t, S.Fz, S.p, 0, S.basis) * 100;
    const band = S.tyre === 'HR' ? M.BOOK.f25HR : [];
    const yr = V.range([cur, nom, band.map((b) => [0, b[2] * bf * 100]), [[0, 0]]], { zero: true, pad: 0.1 });
    const series = [{ pts: [[0, f0], [vm, f0]], color: C.accent, width: 1.1, dash: [3, 4], label: 'fR0 at ' + bar(S.p) }];
    if (Math.abs(S.p - t.pN) > 0.01) series.push({ pts: nom, color: C.soft, width: 1.4, label: 'nominal ' + bar(t.pN) });
    series.push({ pts: cur, color: C.accent, width: 2.2, label: 'eq. 2.4 at ' + bar(S.p), marks: [[S.v, M.fR(t, S.Fz, S.p, S.v, S.basis) * 100]] });
    const c = V.chart(cv, { x: 0, y: 0, w, h }, {
      x: [0, vm], y: [0, yr[1]], xlabel: 'v · speed in km/h', title: 'fR · rolling resistance coefficient in % · ' + (S.basis === 'drum' ? '2 m drum' : 'flat road'), series, legendLeft: true,
      vlines: [{ x: S.v, color: C.accent, dash: [4, 3] }]
    });
    for (const [v, lo, hi] of band) {
      const x = c.X(v), y1 = c.Y(lo * bf * 100), y2 = c.Y(hi * bf * 100);
      g.strokeStyle = C.ink; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y2);
      g.moveTo(x - 4, y1); g.lineTo(x + 4, y1); g.moveTo(x - 4, y2); g.lineTo(x + 4, y2); g.stroke();
    }
    if (band.length) V.tag(g, C, 'Fig. 2.5 HR', c.X(band[1][0]) + 8, c.Y(band[1][2] * bf * 100) - 4, C.ink, 'left', 10);
  }

  const PS = Array.from({ length: 61 }, (_, i) => 1 + i * 0.05);
  function drawSweep() {
    const cv = V.setup($('fig-sweep')); if (!cv) return;
    const { C, w, h } = cv, t = T(), pN = t.pN;
    const rel = (fn) => { const n = fn(pN); return PS.map((p) => [p, fn(p) / n * 100]); };
    const s = [
      { pts: rel((p) => M.stiffness(t, p)), color: C.cyan, width: 1.6, label: 'stiffness c' },
      { pts: rel((p) => M.wheelHop(t, p)), color: C.slate, width: 1.6, dash: [5, 3], label: 'wheel hop frequency' },
      { pts: rel((p) => M.halfPatch(t, M.deflection(t, S.Fz, p))), color: C.ochre, width: 1.6, label: 'patch length 2lL' },
      { pts: rel((p) => M.fR(t, S.Fz, p, S.v, 'road')), color: C.accent, width: 2.2, label: 'fR at ' + kmh(S.v) }
    ];
    s[3].marks = [[S.p, M.fR(t, S.Fz, S.p, S.v, 'road') / M.fR(t, S.Fz, pN, S.v, 'road') * 100]];
    const yr = V.range(s.map((x) => x.pts), { pad: 0.06 });
    V.chart(cv, { x: 0, y: 0, w, h }, {
      x: [1, 4], y: yr, xlabel: 'p · inflation pressure in bar', title: 'relative to nominal pressure in %', series: s, legendBottom: true,
      vlines: [{ x: pN, color: C.dim, dash: [3, 3], label: 'nominal' }, { x: S.p, color: C.accent, dash: [4, 3] }], hlines: [{ y: 100, color: C.dim, dash: [2, 3] }]
    });
  }

  function drawCoef() {
    const cv = V.setup($('fig-coef')); if (!cv) return;
    const { C, w, h } = cv, t = T(), c0 = M.coeffs(t, S.Fz, t.pN), B = M.BOOK.f26, hr = S.tyre === 'HR';
    const rel = (k) => PS.map((p) => [p, M.coeffs(t, S.Fz, p)[k] / c0[k] * 100]);
    const mk = (pts) => (hr ? pts.map(([dp, v]) => [t.pN + dp, v / pts[0][1] * 100]) : []);
    const s = [
      { pts: rel('f4'), color: C.cyan, width: 1.8, label: 'fR4 · fourth-power term', marks: mk(B.f4), markSize: 4 },
      { pts: rel('f1'), color: C.ochre, width: 1.8, label: 'fR1 · linear term', marks: mk(B.f1), markSize: 4 },
      { pts: rel('f0'), color: C.accent, width: 2.2, label: 'fR0 · patch model', marks: mk(B.f0), markSize: 4 }
    ];
    const yr = V.range(s.map((x) => x.pts), { pad: 0.06, zero: true });
    V.chart(cv, { x: 0, y: 0, w, h }, {
      x: [1, 4], y: yr, xlabel: 'p · inflation pressure in bar', title: 'coefficient relative to nominal in %', series: s,
      vlines: [{ x: t.pN, color: C.dim, dash: [3, 3], label: 'nominal' }, { x: S.p, color: C.accent, dash: [4, 3] }], hlines: [{ y: 100, color: C.dim, dash: [2, 3] }]
    });
    $('n-coef').textContent = 'fR0 follows from the patch model: a stiffer tyre deflects less, the patch gets shorter and the hysteresis loss falls (about with c^(−1/2)). ' +
      'fR1 and fR4 are lab fits through the band centres of Fig. 2.6, linear and exponential in the pressure step. ' +
      (hr ? 'Dots: band centres read off Fig. 2.6 for HR tyres, at nominal, +0.5 bar (fR0) and +0.8 bar (fR1, fR4).' : 'Book points are shown for HR tyres only; the SR bands of Fig. 2.6 are wide.');
  }

  /* ================= 3 · wheel resistance ================= */
  const WATER = [0, 0.5, 1, 1.5, 2];
  $('w-water').innerHTML = WATER.map((x) => `<button class="mini-btn" data-h="${x}">${x ? fmt(x, 1) + ' mm water' : 'dry'}</button>`).join('');
  document.querySelectorAll('#w-water button').forEach((b) => b.addEventListener('click', () => { S.h = Number(b.dataset.h); changed(); }));
  clears.push(presets('w-presets', [
    { label: 'Dry · example of p. 18', f: () => { S.h = 0; S.toe = 0.3; S.caFz = 25; S.Mb = 0; S.v = 100; } },
    { label: 'Wet road · 1 mm water', f: () => { S.h = 1; S.toe = 0.3; S.caFz = 25; S.Mb = 0; S.v = 100; } },
    { label: 'Standing water · 2 mm', f: () => { S.h = 2; S.toe = 0.3; S.caFz = 25; S.Mb = 0; S.v = 100; } },
    { label: 'Rubbing brake · 10 Nm', f: () => { S.h = 0; S.toe = 0.3; S.caFz = 25; S.Mb = 10; S.v = 100; } },
    { label: 'Toe-in out of spec · 0.8°', f: () => { S.h = 0; S.toe = 0.8; S.caFz = 25; S.Mb = 0; S.v = 100; } }
  ], pick));
  syncs.push(V.slider('in-b', S, 'b', (v) => mm(v, 0), changed));
  syncs.push(V.slider('in-toe', S, 'toe', (v) => fmt(v, 2) + '°', changed));
  syncs.push(V.slider('in-cafz', S, 'caFz', (v) => fmt(v, 1) + ' rad⁻¹', changed));
  syncs.push(V.slider('in-mb', S, 'Mb', (v) => fmt(v, 1) + ' Nm', changed));
  const wheelAt = (v) => M.wheel(T(), { Fz: S.Fz, p: S.p, v, h: S.h, b: S.b, caFz: S.caFz, toe: S.toe, Mb: S.Mb });

  function updWheel() {
    const r = wheelAt(S.v);
    V.verdict('v-tot', r.total > 2 * r.FR ? 'warn' : 'info', N(r.total), fmt(r.total / S.Fz * 100, 2) + ' % of Fz · ' + W(r.total * S.v / 3.6) + ' at ' + kmh(S.v));
    V.verdict('v-roll', 'info', N(r.FR), 'fR = ' + pc(r.fr) + ' at ' + bar(S.p) + ' · ' + pc(r.FR / r.total, 0) + ' of the total');
    if (!S.h) V.verdict('v-spl', 'info', '0 N', 'dry road · choose a water depth');
    else {
      const fb = M.splashPerWidth(S.h, S.v), float = fb >= M.SPLASH.cap;
      V.verdict('v-spl', float ? 'fail' : r.FSch > r.FR ? 'warn' : 'info', N(r.FSch), fmt(S.h, 1) + ' mm · ' + fmt(fb, 2) + ' N/cm × ' + fmt(S.b * 100, 1) + ' cm' + (float ? ' · tyre floats' : ''));
    }
    V.verdict('v-toe', 'info', N(r.FVS), 'fVS = ' + fmt(r.FVS / S.Fz, 5) + (r.FVS > 0 ? ' · 1/' + fmt(r.FR / r.FVS, 0) + ' of fR' : '') + (S.Mb ? ' · brake ' + N(r.FB) : ''));
    $('n-stack').textContent = 'One front wheel (toe-in acts on the steered axle) at the set load and pressure. Residual brake: MRBrems / r = ' + N(r.FB) + ' at every speed. ' +
      'Rear wheels running in the track of the front wheels see less water; the lab gives every wheel the full depth. Bearing friction is left out (eq. 2.6, small for rolling-element bearings).';
  }

  function drawStack() {
    const cv = V.setup($('fig-stack')); if (!cv) return;
    const { g, C, w, h } = cv, t = T(), vm = Math.max(t.vmax, S.v);
    const vs = Array.from({ length: 106 }, (_, i) => i / 105 * vm), R = vs.map(wheelAt);
    const layers = [
      { key: 'FR', color: C.accent, label: 'rolling fR Fz' },
      { key: 'FSch', color: C.cyan, label: '+ splash' },
      { key: 'FVS', color: C.ochre, label: '+ toe-in' },
      { key: 'FB', color: C.vermilion, label: '+ residual brake' }
    ].filter((l) => R.some((r) => r[l.key] > 0.05));
    const acc = vs.map(() => 0), lines = [];
    for (const l of layers) { const lo = acc.slice(); R.forEach((r, i) => { acc[i] += r[l.key]; }); lines.push({ l, lo, hi: acc.slice() }); }
    const ym = Math.max(...acc) * 1.15 || 1;
    const c = V.chart(cv, { x: 0, y: 0, w, h }, {
      x: [0, vm], y: [0, ym], xlabel: 'v · speed in km/h', title: 'resistance of one wheel in N', legendLeft: true,
      series: lines.map((x) => ({ pts: vs.map((v, i) => [v, x.hi[i]]), color: x.l.color, width: 1.8, label: x.l.label })),
      vlines: [{ x: S.v, color: C.accent, dash: [4, 3] }]
    });
    g.save(); g.beginPath(); g.rect(c.px, c.py, c.pw, c.ph); g.clip(); g.globalAlpha = 0.2;
    for (const x of lines) {
      g.fillStyle = x.l.color; g.beginPath();
      vs.forEach((v, i) => (i ? g.lineTo(c.X(v), c.Y(x.hi[i])) : g.moveTo(c.X(v), c.Y(x.hi[i]))));
      for (let i = vs.length - 1; i >= 0; i--) g.lineTo(c.X(vs[i]), c.Y(x.lo[i]));
      g.closePath(); g.fill();
    }
    g.restore();
  }

  function drawSplash() {
    const cv = V.setup($('fig-splash')); if (!cv) return;
    const { g, C, w, h } = cv;
    const vs = Array.from({ length: 81 }, (_, i) => 5 * Math.pow(210 / 5, i / 80));
    const series = [];
    for (const d of WATER.slice(1)) series.push({ pts: vs.map((v) => [v, M.splashPerWidth(d, v)]), color: d === S.h ? C.accent : C.dim, width: d === S.h ? 2.2 : 1.1 });
    series.push({ pts: [], marks: M.BOOK.f29.map((p) => [p[1], p[2]]), color: C.soft, markSize: 3.2 });
    const vl = S.v >= 5 ? [{ x: S.v, color: C.accent, dash: [4, 3] }] : [];
    const c = V.chart(cv, { x: 0, y: 0, w, h }, {
      x: [5, 210], y: [0.02, 20], logx: true, logy: true, xlabel: 'v · speed in km/h', title: 'FSch / b · splash resistance per width in N/cm', series, vlines: vl
    });
    for (const d of WATER.slice(1)) {
      const v = 9, y = c.Y(M.splashPerWidth(d, v));
      if (y > c.py + 8 && y < c.py + c.ph - 8) V.tag(g, C, fmt(d, 1) + ' mm', c.X(v), y - 9, d === S.h ? C.accent : C.soft, 'center', 10);
    }
  }

  /* ================= 4 · model and checks ================= */
  function renderTyres() {
    const A = M.TYRES.HR, B = M.TYRES.SR;
    const rows = [
      ['fR0 at pN (drum) ×10⁻²', fmt(A.f0 * 100, 2), fmt(B.f0 * 100, 2), 'Fig. 2.6a, band centre read off'],
      ['fR1 at pN ×10⁻²', fmt(A.f1 * 100, 2), fmt(B.f1 * 100, 2), 'Fig. 2.6b, band centre read off'],
      ['fR1 slope ×10⁻² per bar', fmt(A.s1 * 100, 4), fmt(B.s1 * 100, 4), 'Fig. 2.6b, lab fit'],
      ['fR4 at pN ×10⁻²', fmt(A.f4 * 100, 3), fmt(B.f4 * 100, 3), 'Fig. 2.6c, band centre read off'],
      ['fR4 decay k4 per bar', fmt(A.k4, 3), fmt(B.k4, 3), 'Fig. 2.6c, lab fit'],
      ['Deflection at pN, 4 kN', mm(A.zN), mm(B.zN), 'inside Fig. 2.27 (H, V ≈ 17–21 mm)'],
      ['Loss factor dH', fmt(A.dH, 4), fmt(B.dH, 4), 'fit: fR0 at pN = f0 / 1.14'],
      ['pN · r · b', bar(A.pN) + ' · ' + mm(A.r, 0) + ' · ' + mm(A.b, 0), bar(B.pN) + ' · ' + mm(B.r, 0) + ' · ' + mm(B.b, 0), 'lab assumption'],
      ['Speed rating', kmh(A.vmax), kmh(B.vmax), 'H and S rating']
    ];
    $('tbl-tyres').innerHTML = '<tr><th>Value</th><td>HR</td><td>SR</td><td>Source</td></tr>' +
      rows.map((r) => `<tr><th>${r[0]}</th><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('');
    const road = M.fR(A, 4000, A.pN, 20, 'road');
    $('tbl-ground').innerHTML = '<tr><th>Ground</th><td>fR (as printed)</td><td>× paved road</td></tr>' +
      M.BOOK.t21.map(([n, f]) => `<tr><th>${n}</th><td>${fmt(f, 2)}</td><td>${fmt(f / road, 0)} ×</td></tr>`).join('') +
      `<tr><th>paved road · HR at 20 km/h (lab)</th><td>${fmt(road, 4)}</td><td>1 ×</td></tr>`;
  }
  function renderChecks() {
    const rows = window.RollingResistanceChecks.run(M);
    const minus = (s) => String(s).replace(/-(?=\d)/g, '−');
    const cell = (s) => `<td${String(s).length > 28 ? ' class="wrap"' : ''}>${minus(s)}</td>`;
    $('tbl-checks').innerHTML = '<tr><th>Check</th><td>Book</td><td>Model</td><td>Result</td></tr>' + rows.map((r) =>
      `<tr><th>${r.name}</th>${cell(r.book)}${cell(r.model)}<td>${r.kind === 'deviation'
        ? '<span class="chip warn">deviation</span>' : r.ok ? '<span class="chip ok">pass</span>' : '<span class="chip fail">fail</span>'}</td></tr>`).join('');
  }

  const draw = {
    patch: () => { updPatch(); renderTyre(); drawTyre(); drawQ(); },
    speed: () => { updSpeed(); drawFv(); drawSweep(); drawCoef(); },
    wheel: () => { updWheel(); drawStack(); drawSplash(); },
    model: () => { renderTyres(); if (!$('tbl-checks').innerHTML) renderChecks(); }
  };
  const active = () => { const a = document.querySelector('.view.active'); return a ? a.id.slice(5) : 'patch'; };
  function redraw() { const n = active(); if (draw[n]) draw[n](); }
  syncAll();
  V.tabs((name) => draw[name] && draw[name]());
  V.onResize(() => { const n = active(); if (n !== 'model') draw[n](); });
  redraw();
})();
