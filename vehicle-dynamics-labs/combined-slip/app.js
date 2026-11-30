/* Lab 3 · Combined slip · UI and drawing. Colours from CSS tokens via VDL.colors().
   Colour code: ochre = braking force Fx, emerald = side force Fy, vermilion = friction limit (Kamm circle, μ Fz),
   accent = what the user set, grey = reference curves and points read off the book. */
(function () {
  'use strict';
  const M = window.CombinedSlip, V = window.VDL, $ = V.$, fmt = V.fmt, D = M.DEG;
  const S = { tyre: 't155', road: 'dry', printed: false, Sx: 0.05, al: 4, FxkN: 1.0, FyT: 2.0, q: 'Fy', yaw: -0.65, pitch: 0.52 };
  const T = () => M.TYRES[S.tyre], R = () => M.ROADS[S.road], O = () => ({ printed: S.printed });
  const F = (Sx, alDeg) => M.forces(T(), Sx, alDeg * D, R(), O());
  const kN = (x, d = 2) => fmt(x / 1000, d) + ' kN';
  const pct = (x, d = 0) => fmt(x * 100, d) + ' %';
  const deg = (a, d = 1) => fmt(a, d) + '°';
  const thou = (x) => fmt(x, 0).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const mu0Fz = () => { const t = T(); return (t.mu01 + t.mu02 * t.Fz) * R().f * t.Fz; };
  const bookOn = () => S.road === 'dry' && !S.printed;

  /* colour mixing for the 3D surface (from tokens, no new colour values) */
  function rgb(c) {
    c = String(c).trim();
    if (c[0] === '#') { if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; const n = parseInt(c.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    const m = c.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  }
  const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',') + ')'; };

  /* ---------- shared controls ---------- */
  function presets(id, list, onPick) {
    $(id).innerHTML = list.map((x, i) => `<button class="preset-btn" data-i="${i}">${x.label}</button>`).join('');
    const btns = () => document.querySelectorAll('#' + id + ' .preset-btn');
    btns().forEach((b) => b.addEventListener('click', () => { onPick(list[Number(b.dataset.i)]); btns().forEach((x) => x.classList.remove('active')); b.classList.add('active'); }));
    return () => btns().forEach((x) => x.classList.remove('active'));
  }
  const syncs = [];
  const syncAll = () => syncs.forEach((f) => f());
  const changed = (clear) => () => { if (clear) clear(); syncAll(); redraw(); };
  const clearAll = () => { clearD(); clearF(); };

  document.querySelectorAll('.sel-tyre').forEach((el) => {
    el.innerHTML = Object.values(M.TYRES).map((t) => `<option value="${t.id}">${t.name} · ${t.fig}</option>`).join('');
    el.addEventListener('change', () => { S.tyre = el.value; clearAll(); limits(); syncAll(); redraw(); });
  });
  document.querySelectorAll('.road-btns').forEach((el) => {
    el.innerHTML = Object.keys(M.ROADS).map((k) => `<button class="mini-btn" data-road="${k}">${M.ROADS[k].name}</button>`).join('');
    el.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { S.road = b.dataset.road; clearAll(); limits(); syncAll(); redraw(); }));
  });
  syncs.push(() => {
    document.querySelectorAll('.sel-tyre').forEach((el) => { el.value = S.tyre; });
    document.querySelectorAll('.road-btns button').forEach((b) => b.classList.toggle('active', b.dataset.road === S.road));
    $('btn-cont').classList.toggle('active', !S.printed); $('btn-print').classList.toggle('active', S.printed);
  });
  $('btn-cont').addEventListener('click', () => { S.printed = false; syncAll(); redraw(); });
  $('btn-print').addEventListener('click', () => { S.printed = true; syncAll(); redraw(); });

  /* slider limits that depend on tyre and road */
  function limits() {
    const t = T(), pk = M.peakFx(t, 0, R()).Fx, fy = M.maxFyAtFx(t, 0, R()).Fy;
    const mx = Math.floor(pk / 10) / 100, my = Math.floor(fy / 10) / 100;
    $('in-fx').max = mx; $('in-fyt').max = my;
    // keep the same share of what the tyre can give when tyre or road change
    if (lastLim) { S.FxkN = Math.round(S.FxkN * mx / lastLim[0] * 100) / 100; S.FyT = Math.round(S.FyT * my / lastLim[1] * 100) / 100; }
    lastLim = [mx, my];
    S.FxkN = Math.min(S.FxkN, mx); S.FyT = Math.max(0.01, Math.min(S.FyT, my));
  }
  let lastLim = null;
  $('in-fx').step = 0.01; $('in-fyt').step = 0.01; $('in-fyt').min = 0.01;

  /* ================= 1 · friction diagram ================= */
  let clearD = () => {};
  clearD = presets('d-presets', [
    { label: 'Cornering only · α 4°', f: () => { S.Sx = 0; S.al = 4; } },
    { label: 'Braking at 50 % of the peak · α 4°', f: () => { const pk = M.peakFx(T(), 4 * D, R(), O()); S.al = 4; S.Sx = Math.round(M.slipForFx(T(), pk.Fx / 2, 4 * D, R(), O()) * 1000) / 1000; } },
    { label: 'Peak braking · α 4°', f: () => { S.al = 4; S.Sx = Math.round(M.peakFx(T(), 4 * D, R(), O()).Sx * 1000) / 1000; } },
    { label: 'Locked wheel · α 4°', f: () => { S.Sx = 1; S.al = 4; } },
    { label: 'Fig. 2.44a · Sx 10 %, α 6°', f: () => { S.tyre = 't205'; S.road = 'dry'; S.Sx = 0.1; S.al = 6; limits(); } }
  ], (p) => { p.f(); syncAll(); redraw(); });
  syncs.push(V.slider('in-sx', S, 'Sx', (v) => pct(v, 1), changed(() => clearD())));
  syncs.push(V.slider('in-al', S, 'al', (v) => deg(v), changed(() => clearD())));
  syncs.push(V.slider('in-sx3', S, 'Sx', (v) => pct(v, 1), changed(() => clearD())));
  syncs.push(V.slider('in-al3', S, 'al', (v) => deg(v), changed(() => clearD())));

  /* fine grid of (Fx, Fy) for picking and for the net: Sx step 0.005, α step 0.1° */
  let netCache = null;
  function net() {
    const key = S.tyre + S.road + S.printed;
    if (netCache && netCache.key === key) return netCache;
    const sxs = Array.from({ length: 201 }, (_, k) => k / 200), als = Array.from({ length: 201 }, (_, k) => k / 10);
    const grid = als.map((a) => sxs.map((s) => { const r = F(s, a); return [r.Fx / 1000, r.Fy / 1000]; }));
    let fmax = 0;
    for (const row of grid) for (const p of row) fmax = Math.max(fmax, Math.hypot(p[0], p[1]));
    netCache = { key, sxs, als, grid, fmax };
    return netCache;
  }
  let diagGeo = null;

  function updDiagram() {
    const t = T(), r = F(S.Sx, S.al), r0 = F(0, S.al), pk = M.peakFx(t, S.al * D, R(), O());
    const vg = t.v * Math.sqrt(S.Sx * S.Sx + Math.tan(S.al * D) ** 2);
    const past = S.Sx > pk.Sx + 0.002;
    V.verdict('v-fx', past ? 'warn' : 'info', kN(r.Fx), 'Sx ' + pct(S.Sx, 1) + ' · ' + (past ? 'past the peak ' + kN(pk.Fx) + ' at ' + pct(pk.Sx, 1) : pct(r.Fx / pk.Fx) + ' of the peak ' + kN(pk.Fx)));
    V.verdict('v-fy', 'info', kN(r.Fy), 'α ' + deg(S.al) + ' · Mz ' + fmt(r.Mz, 0) + ' Nm (lab value)');
    const fm = net().fmax * 1000;
    V.verdict('v-use', 'info', pct(Math.hypot(r.Fx, r.Fy) / fm), 'μh Fz = ' + kN(fm) + ' · sliding speed ' + fmt(vg, 2) + ' m/s · ' + (r.slide ? 'part of the patch slides' : 'no sliding zone'));
    if (r0.Fy < 1) V.verdict('v-left', 'info', '—', 'no slip angle set, no side force to lose');
    else {
      const left = r.Fy / r0.Fy;
      V.verdict('v-left', left >= 0.7 ? 'pass' : left >= 0.4 ? 'warn' : 'fail', pct(left), 'of ' + kN(r0.Fy) + ' unbraked at the same α');
    }
    const t1 = t.name + ' · ' + t.fig + ' · ' + R().name;
    $('n-diag').textContent = 'Thin grey lines: constant slip angle (labelled at the left edge); dotted: constant brake slip. Accent: your α (solid) and your Sx (dashed). Red dashed: Kamm circle through the largest force the tyre gives on this road, μh = ' + fmt(net().fmax * 1000 / t.Fz, 2) + '. ' +
      (t.id === 't205' && bookOn() ? 'Grey dots: points read off Fig. 2.44a. ' : '') + t1 + '.';
  }

  function drawDiag() {
    const el = $('fig-diag');   // equal scales on both axes: on narrow screens make the canvas about square
    el.style.height = el.clientWidth && el.clientWidth < 600 ? Math.round(el.clientWidth * 0.95) + 'px' : '';
    const cv = V.setup(el); if (!cv) return;
    const { g, C, w, h } = cv, N = net(), muFz = N.fmax;
    let fmax = muFz;
    for (const row of N.grid) for (const p of row) fmax = Math.max(fmax, p[0], p[1]);
    const pw = Math.max(10, w - 62), ph = Math.max(10, h - 56), k = Math.min(pw, ph) / (fmax * 1.1);
    const xr = [0, pw / k], yr = [0, ph / k];
    const aL = [1, 2, 3, 4, 6, 8, 12], sL = [0.02, 0.05, 0.1, 0.2, 0.4, 0.7, 1];
    const ai = (a) => Math.round(a * 10), si = (s) => Math.round(s * 200);
    const series = [];
    for (const a of aL) series.push({ pts: N.grid[ai(a)], color: C.dim, width: 0.8 });
    for (const s of sL) series.push({ pts: N.als.map((_, i) => N.grid[i][si(s)]), color: C.dim, width: 0.8, dash: [2, 3] });
    const circ = Array.from({ length: 91 }, (_, i) => [muFz * Math.cos(i * D), muFz * Math.sin(i * D)]);
    series.push({ pts: circ, color: C.vermilion, width: 1.3, dash: [6, 4], label: 'Kamm circle μh Fz · eq. 2.40' });
    if (S.tyre === 't205' && bookOn()) series.push({ pts: [], marks: M.BOOK.f244.map((p) => [p[2] / 1000, p[3] / 1000]), color: C.soft, markSize: 3 });
    const aRow = Array.from({ length: 201 }, (_, j) => { const r = F(j / 200, S.al); return [r.Fx / 1000, r.Fy / 1000]; });
    const sCol = Array.from({ length: 201 }, (_, i) => { const r = F(S.Sx, i / 10); return [r.Fx / 1000, r.Fy / 1000]; });
    series.push({ pts: sCol, color: C.accent, width: 1.4, dash: [5, 3], label: 'Sx ' + pct(S.Sx, 1) + ', α 0 … 20°' });
    series.push({ pts: aRow, color: C.accent, width: 2.2, label: 'α ' + deg(S.al) + ', Sx 0 … 100 %' });
    const r = F(S.Sx, S.al);
    series.push({ pts: [], marks: [[r.Fx / 1000, r.Fy / 1000]], color: C.accent, markSize: 6 });
    const c = V.chart(cv, { x: 0, y: 0, w, h }, { x: xr, y: yr, xlabel: 'Fx · braking force in kN', title: 'Fy · side force in kN', series });
    diagGeo = c;
    // α labels at the left edge (Sx = 0), Sx labels along α = 12°
    let last = -99;
    for (const a of aL) { const p = N.grid[ai(a)][0], y = c.Y(p[1]); if (Math.abs(y - last) < 14) continue; last = y; V.tag(g, C, deg(a, 0), c.X(0) + 4, y, C.soft, 'left', 10); }
    let lx = -99, ly = -99;
    for (const s of sL) { const p = N.grid[ai(12)][si(s)], x = c.X(p[0]), y = c.Y(p[1]); if (Math.hypot(x - lx, y - ly) < 34) continue; lx = x; ly = y; V.tag(g, C, pct(s), x + 4, y - 9, C.dim, 'left', 10); }
    const ox = c.X(r.Fx / 1000), oy = c.Y(r.Fy / 1000);
    V.tag(g, C, 'Sx ' + pct(S.Sx, 1) + ' · α ' + deg(S.al), Math.min(ox + 10, c.px + c.pw - 8), oy - 14, C.accent, ox + 10 > c.px + c.pw - 150 ? 'right' : 'left', 11);
  }

  /* picking: nearest point of the fine grid on screen */
  (function () {
    const cvEl = $('fig-diag'); let drag = false, q = false, ev = null;
    function pick() {
      q = false; if (!diagGeo || !ev) return;
      const b = cvEl.getBoundingClientRect(), mx = ev.clientX - b.left, my = ev.clientY - b.top, N = net();
      let best = Infinity, bi = 0, bj = 0;
      for (let i = 0; i < N.als.length; i++) {
        const row = N.grid[i];
        for (let j = 0; j < row.length; j++) {
          const dx = diagGeo.X(row[j][0]) - mx, dy = diagGeo.Y(row[j][1]) - my, d = dx * dx + dy * dy;
          if (d < best - 1e-9) { best = d; bi = i; bj = j; }
        }
      }
      S.al = N.als[bi]; S.Sx = N.sxs[bj]; clearD(); syncAll(); redraw();
    }
    const go = (e) => { ev = e; if (!q) { q = true; requestAnimationFrame(pick); } };
    cvEl.addEventListener('pointerdown', (e) => { drag = true; try { cvEl.setPointerCapture(e.pointerId); } catch (_) { /* synthetic event */ } go(e); });
    cvEl.addEventListener('pointermove', (e) => { if (drag) go(e); });
    const end = () => { drag = false; };
    cvEl.addEventListener('pointerup', end); cvEl.addEventListener('pointercancel', end);
  })();

  function drawSx() {
    const cv = V.setup($('fig-sx')); if (!cv) return;
    const { g, C, w, h } = cv, t = T();
    const pts = Array.from({ length: 201 }, (_, j) => { const s = j / 200, r = F(s, S.al); return [s * 100, r.Fx / 1000, r.Fy / 1000, r.mu * t.Fz / 1000]; });
    const pk = M.peakFx(t, S.al * D, R(), O()), r = F(S.Sx, S.al), ym = mu0Fz() / 1000 * 1.12;
    const c = V.chart(cv, { x: 0, y: 0, w, h }, {
      x: [0, 100], y: [0, ym], xlabel: 'Sx · brake slip in %', title: 'F · kN at α = ' + deg(S.al),
      series: [
        { pts: pts.map((p) => [p[0], p[3]]), color: C.vermilion, width: 1.3, dash: [6, 4], label: 'μ Fz of Tab. 2.3 · falls with sliding speed' },
        { pts: pts.map((p) => [p[0], p[1]]), color: C.ochre, width: 2, label: 'Fx braking force', marks: [[S.Sx * 100, r.Fx / 1000]] },
        { pts: pts.map((p) => [p[0], p[2]]), color: C.emerald, width: 2, label: 'Fy side force', marks: [[S.Sx * 100, r.Fy / 1000]] },
        { pts: [], marks: [[pk.Sx * 100, pk.Fx / 1000]], color: C.ink, markSize: 3 }
      ],
      vlines: [{ x: S.Sx * 100, color: C.accent, dash: [4, 3] }]
    });
    V.tag(g, C, 'peak ' + kN(pk.Fx) + ' at ' + pct(pk.Sx, 1), c.X(pk.Sx * 100) + 8, c.Y(pk.Fx / 1000) + 14, C.ink, 'left', 10);
  }

  /* ================= 2 · side force at fixed braking force ================= */
  let clearF = () => {};
  clearF = presets('f-presets', [
    { label: 'Fig. 2.43 · 155 SR 15, Fx 2 kN', f: () => { S.tyre = 't155'; S.road = 'dry'; limits(); S.FxkN = 2; S.FyT = 2; } },
    { label: 'Light braking · Fx 0.5 kN', f: () => { S.FxkN = 0.5; } },
    { label: 'Half the peak braking force', f: () => { S.FxkN = Math.round(M.peakFx(T(), 0, R()).Fx / 20) / 100; } },
    { label: 'Fig. 2.44 tyre · Fx 3 kN', f: () => { S.tyre = 't205'; S.road = 'dry'; limits(); S.FxkN = 3; S.FyT = 2.5; } }
  ], (p) => { p.f(); limits(); syncAll(); redraw(); });
  syncs.push(V.slider('in-fx', S, 'FxkN', (v) => fmt(v, 2) + ' kN', changed(() => clearF())));
  syncs.push(V.slider('in-fyt', S, 'FyT', (v) => fmt(v, 2) + ' kN', changed(() => clearF())));
  const fxLevels = () => (S.tyre === 't155' ? [0, 500, 1000, 1500, 2000] : [0, 1000, 2000, 3000]);
  const alGrid = Array.from({ length: 57 }, (_, i) => i * 0.25);

  function updFx() {
    const t = T(), Fx = S.FxkN * 1000, FyT = S.FyT * 1000;
    const m0 = M.maxFyAtFx(t, 0, R(), O()), mF = Fx > 0 ? M.maxFyAtFx(t, Fx, R(), O()) : m0;
    if (mF.Fy <= 0) V.verdict('v-fmax', 'fail', 'NOT REACHABLE', 'the wheel cannot carry this braking force');
    else { const drop = 1 - mF.Fy / m0.Fy; V.verdict('v-fmax', drop < 0.1 ? 'pass' : drop < 0.3 ? 'warn' : 'fail', kN(mF.Fy), 'unbraked ' + kN(m0.Fy) + ' · ' + fmt(-drop * 100, 0) + ' %'); }
    V.verdict('v-kamm', 'info', kN(M.kammFy(m0.Fy, Fx)), 'circle through the largest unbraked side force ' + kN(m0.Fy));
    const a0 = M.alphaFor(t, FyT, 0, R(), O()), aF = M.alphaFor(t, FyT, Fx, R(), O());
    if (a0 === null) V.verdict('v-alpha', 'fail', 'NOT REACHABLE', kN(FyT) + ' is more than the tyre gives even unbraked');
    else if (aF === null) V.verdict('v-alpha', 'fail', deg(a0 / D) + ' → —', kN(FyT) + ' side force is out of reach while braking with ' + kN(Fx));
    else V.verdict('v-alpha', aF > a0 * 1.05 ? 'warn' : 'pass', deg(a0 / D) + ' → ' + deg(aF / D), 'for ' + kN(FyT) + ': unbraked → with ' + kN(Fx) + ' braking force');
    const s0 = M.fyAtFx(t, 0, 1 * D, R(), O()), sF = M.fyAtFx(t, Fx, 1 * D, R(), O()), kk = M.kFit(t, 0.3, R());
    const lin = 1 - kk / t.cx * Fx;
    V.verdict('v-slope', 'info', sF ? pct(sF.Fy / s0.Fy) : '—', 'eq. 2.41 with k = ' + fmt(kk, 2) + ': ' + pct(Math.max(lin, 0)) + ' · model at α = 1°');
    $('n-fya').textContent = (S.tyre === 't155' && bookOn() ? 'Grey dots: points read off Fig. 2.43a (Fx = 0 and 2 kN up to 12°, and the five Fx steps at 12°). ' : 'Book points exist only for the 155 SR 15 on a dry road. ') +
      'Dashed: eq. 2.41 for your Fx, valid for 0 ≤ α ≤ 3° and 0 ≤ Sx ≤ 0.3, with k fitted to the model.';
  }

  function drawFya() {
    const cv = V.setup($('fig-fya')); if (!cv) return;
    const { g, C, w, h } = cv, t = T(), Fx = S.FxkN * 1000, kk = M.kFit(t, 0.3, R());
    const curve = (F0) => alGrid.map((a) => { const r = M.fyAtFx(t, F0, a * D, R(), O()); return [a, r ? r.Fy / 1000 : NaN]; });
    const fam = fxLevels().map((F0) => ({ F0, pts: curve(F0) }));
    const mine = curve(Fx), zero = fam[0].pts;
    const ym = Math.max(...zero.map((p) => p[1]).filter(isFinite)) * 1.18;
    const series = fam.slice(1).map((f) => ({ pts: f.pts, color: C.dim, width: 1 }));
    series.push({ pts: zero, color: C.ink, width: 1.6, label: 'Fx = 0' });
    if (S.tyre === 't155' && bookOn()) series.push({ pts: [], marks: M.BOOK.f243a.map((p) => [p[0], p[2] / 1000]), color: C.soft, markSize: 3.2 });
    series.push({ pts: alGrid.filter((a) => a <= 5).map((a) => [a, t.ca * (1 - kk / t.cx * Fx) * a * D / 1000]), color: C.accent, width: 1.3, dash: [5, 3], label: 'eq. 2.41, k = ' + fmt(kk, 2) });
    series.push({ pts: mine, color: C.accent, width: 2.2, label: 'Fx = ' + kN(Fx) + ' (set)' });
    const c = V.chart(cv, { x: 0, y: 0, w, h }, {
      x: [0, 14], y: [0, ym], xlabel: 'α · slip angle in °', title: 'Fy · side force in kN', series, legendBottom: true,
      hlines: [{ y: S.FyT, color: C.emerald, dash: [4, 3], label: 'Fy wanted ' + kN(S.FyT * 1000) }]
    });
    let last = -99;
    for (const f of fam.slice(1)) {
      const p = f.pts[f.pts.length - 1]; if (!isFinite(p[1])) continue;
      const y = c.Y(p[1]); if (Math.abs(y - last) < 13) continue; last = y;
      V.tag(g, C, kN(f.F0, 1), c.px + c.pw - 4, y, C.dim, 'right', 10);
    }
  }

  function drawMz() {
    const cv = V.setup($('fig-mz')); if (!cv) return;
    const { C, w, h } = cv, t = T(), Fx = S.FxkN * 1000;
    const curve = (F0) => alGrid.map((a) => { const r = M.fyAtFx(t, F0, a * D, R(), O()); return [a, r ? r.Mz : NaN]; });
    const z0 = curve(0), z1 = curve(Fx);
    const series = [{ pts: z0, color: C.ink, width: 1.6, label: 'Fx = 0' }, { pts: z1, color: C.accent, width: 2.2, label: 'Fx = ' + kN(Fx) + ' (set)' }];
    const book = S.tyre === 't155' && bookOn();
    if (book) {
      series.push({ pts: [], marks: M.BOOK.f243b.filter((p) => p[1] === 0).map((p) => [p[0], p[2]]), color: C.soft, markSize: 3.2 });
      series.push({ pts: [], marks: M.BOOK.f243b.filter((p) => p[1] > 0).map((p) => [p[0], p[2]]), color: C.warn, markSize: 3.2 });
    }
    const yr = V.range([z0.map((p) => p[1]), z1.map((p) => p[1]), book ? [[0, 60]] : []], { zero: true });
    V.chart(cv, { x: 0, y: 0, w, h }, {
      x: [0, 14], y: yr, xlabel: 'α · slip angle in °', title: 'Mz · aligning moment in Nm', series
    });
    $('n-mz').textContent = (book ? 'Dots read off Fig. 2.43b: grey for Fx = 0, amber for Fx = 2 kN. ' : 'Book points exist only for the 155 SR 15 on a dry road. ') +
      'The model follows the curve without braking, but braking force pulls its moment far too low (tab 4).';
  }

  /* ================= 3 · slip map ================= */
  const QTY = {
    Fy: { label: 'Side force Fy', unit: 'kN', get: (r) => r.Fy / 1000, f: (v) => fmt(v, 2) + ' kN' },
    Fx: { label: 'Braking force Fx', unit: 'kN', get: (r) => r.Fx / 1000, f: (v) => fmt(v, 2) + ' kN' },
    use: { label: 'Grip used |F| / μh Fz', unit: '', get: (r) => Math.hypot(r.Fx, r.Fy) / (net().fmax * 1000), f: (v) => pct(v) },
    Mz: { label: 'Aligning moment Mz (lab value)', unit: 'Nm', get: (r) => r.Mz, f: (v) => fmt(v, 0) + ' Nm' }
  };
  $('m-qty').innerHTML = Object.keys(QTY).map((k) => `<button class="mini-btn" data-q="${k}">${QTY[k].label}</button>`).join('');
  document.querySelectorAll('#m-qty button').forEach((b) => b.addEventListener('click', () => { S.q = b.dataset.q; syncAll(); redraw(); }));
  syncs.push(() => document.querySelectorAll('#m-qty button').forEach((b) => b.classList.toggle('active', b.dataset.q === S.q)));
  const VIEWS = { iso: [-0.65, 0.52], sx: [0, 0.1], al: [-Math.PI / 2, 0.1], top: [0, 1.5] };
  for (const k in VIEWS) $('btn-view-' + k).addEventListener('click', () => { [S.yaw, S.pitch] = VIEWS[k]; drawMap(); });

  const NX = 50, NA = 40;
  let mapCache = null;
  function mapData() {
    const key = S.tyre + S.road + S.printed + S.q;
    if (mapCache && mapCache.key === key) return mapCache;
    const Q = QTY[S.q], val = [];
    let lo = Infinity, hi = -Infinity, at = null;
    for (let i = 0; i <= NA; i++) {
      const row = [];
      for (let j = 0; j <= NX; j++) { const v = Q.get(F(j / NX, i / NA * 20)); row.push(v); if (v < lo) lo = v; if (v > hi) { hi = v; at = [j / NX, i / NA * 20]; } }
      val.push(row);
    }
    if (S.q !== 'Mz') lo = Math.min(lo, 0);
    const ridge = [];
    for (let i = 0; i <= NA; i++) { const a = i / NA * 20, pk = M.peakFx(T(), a * D, R(), O()); ridge.push([pk.Sx, a, Q.get(F(pk.Sx, a))]); }
    mapCache = { key, val, lo, hi, at, ridge };
    return mapCache;
  }

  function updMap() {
    const Q = QTY[S.q], m = mapData(), r = F(S.Sx, S.al), pk = M.peakFx(T(), S.al * D, R(), O());
    $('l-map').textContent = 'FIG. 5 · SLIP MAP · ' + Q.label.toUpperCase();
    V.verdict('v-mval', 'info', Q.f(Q.get(r)), 'Sx ' + pct(S.Sx, 1) + ' · α ' + deg(S.al));
    V.verdict('v-mmax', 'info', Q.f(m.hi), 'at Sx ' + pct(m.at[0]) + ' · α ' + deg(m.at[1]));
    if (pk.Sx > 0.99) V.verdict('v-mside', 'info', 'NO PEAK', 'at this slip angle the braking force rises up to the locked wheel');
    else if (S.Sx <= pk.Sx + 0.002) V.verdict('v-mside', 'pass', 'STABLE SIDE', 'peak at Sx ' + pct(pk.Sx, 1) + ': more slip still gives more braking force');
    else V.verdict('v-mside', 'fail', 'PAST THE PEAK', 'braking force falls as the slip grows; without ABS the wheel locks');
    V.verdict('v-mslide', 'info', S.Sx >= 1 ? 'LOCKED, ALL SLIDING' : r.slide ? 'PARTLY SLIDING' : 'ADHESION ONLY', 's̄R = ' + (isFinite(r.sR) ? fmt(r.sR, 2) : '∞') + ' · the sliding zone starts at 0.5 (Tab. 2.3)');
  }

  function drawMap() {
    const el = $('fig-map');
    el.style.height = el.clientWidth && el.clientWidth < 600 ? Math.round(el.clientWidth * 1.0) + 'px' : '';
    const cv = V.setup(el); if (!cv) return;
    const { g, C, w, h } = cv, m = mapData(), Q = QTY[S.q];
    const span = m.hi - m.lo || 1, ZH = 1.05;
    const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cp = Math.cos(S.pitch), sp = Math.sin(S.pitch);
    const zOf = (v) => (v - m.lo) / span * ZH;
    // world: x = Sx → −1…1, y = α → −1…1, z = 0…ZH; fit the projected box into the canvas
    const raw = (x, y, z) => { const px = x * cy - y * sy, py = x * sy + y * cy; return [px, -(z * cp + py * sp), py * cp - z * sp]; };
    let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
    for (const x of [-1.2, 1.2]) for (const y of [-1.2, 1.2]) for (const z of [0, ZH]) { const p = raw(x, y, z); bx0 = Math.min(bx0, p[0]); bx1 = Math.max(bx1, p[0]); by0 = Math.min(by0, p[1]); by1 = Math.max(by1, p[1]); }
    const narrow = w < 600, mL = narrow ? 40 : 70, mR = narrow ? 58 : 90, mT = 36, mB = 24;
    const sc = Math.min((w - mL - mR) / (bx1 - bx0), (h - mT - mB) / (by1 - by0));
    const ox = mL + (w - mL - mR - sc * (bx1 - bx0)) / 2 - sc * bx0, oy = mT + (h - mT - mB - sc * (by1 - by0)) / 2 - sc * by0;
    const P = (x, y, z) => { const p = raw(x, y, z); return [ox + sc * p[0], oy + sc * p[1], p[2]]; };
    const W = (j, i) => [j / NX * 2 - 1, i / NA * 2 - 1];
    // floor
    const fl = [P(-1, -1, 0), P(1, -1, 0), P(1, 1, 0), P(-1, 1, 0)];
    g.strokeStyle = C.dim; g.lineWidth = 1; g.beginPath(); fl.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.stroke();
    // surface, far quads first
    const quads = [];
    for (let i = 0; i < NA; i++) for (let j = 0; j < NX; j++) {
      const c4 = [[j, i], [j + 1, i], [j + 1, i + 1], [j, i + 1]].map(([a, b]) => { const [x, y] = W(a, b); return P(x, y, zOf(m.val[b][a])); });
      const hv = (m.val[i][j] + m.val[i][j + 1] + m.val[i + 1][j + 1] + m.val[i + 1][j]) / 4;
      quads.push({ c4, d: (c4[0][2] + c4[1][2] + c4[2][2] + c4[3][2]) / 4, t: (hv - m.lo) / span });
    }
    quads.sort((a, b) => b.d - a.d);
    const edge = mix(C.paper, C.ink, 0.22);
    g.lineWidth = 0.6;
    for (const q of quads) {
      g.beginPath(); q.c4.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
      g.fillStyle = mix(C.paper, C.accent, 0.12 + 0.78 * q.t); g.fill(); g.strokeStyle = edge; g.stroke();
    }
    // ridge of the Fx peak
    g.strokeStyle = C.ochre; g.lineWidth = 2; g.beginPath();
    let pen = false;
    for (const [sx, a, v] of m.ridge) {
      if (sx > 0.99) { pen = false; continue; }
      const p = P(sx * 2 - 1, a / 10 - 1, zOf(v)); if (pen) g.lineTo(p[0], p[1]); else { g.moveTo(p[0], p[1]); pen = true; }
    }
    g.stroke();
    // operating point
    const r = F(S.Sx, S.al), x0 = S.Sx * 2 - 1, y0 = S.al / 10 - 1, pb = P(x0, y0, 0), pt = P(x0, y0, zOf(Q.get(r)));
    g.strokeStyle = C.accent; g.lineWidth = 1.6; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(pb[0], pb[1]); g.lineTo(pt[0], pt[1]); g.stroke(); g.setLineDash([]);
    g.fillStyle = C.accent; g.beginPath(); g.arc(pt[0], pt[1], 5.5, 0, 2 * Math.PI); g.fill();
    g.strokeStyle = C.paper; g.lineWidth = 1.5; g.stroke();
    // axes and labels
    const lab = (x, y, z, s, col) => { const p = P(x, y, z); V.tag(g, C, s, p[0], p[1], col || C.soft, 'center', 10); };
    for (const s of [0.5, 1]) lab(s * 2 - 1, -1.14, 0, pct(s));
    for (const a of [10, 20]) lab(-1.14, a / 10 - 1, 0, deg(a, 0));
    lab(-1.12, -1.12, 0, '0');
    lab(0.5, -1.36, 0, 'brake slip Sx →', C.ink); lab(-1.4, -0.5, 0, 'slip angle α →', C.ink);
    // height axis at the corner furthest right on screen
    let zc = [-1, -1];
    for (const c2 of [[1, -1], [1, 1], [-1, 1]]) if (P(c2[0], c2[1], 0)[0] > P(zc[0], zc[1], 0)[0]) zc = c2;
    const za = P(zc[0], zc[1], 0), zb = P(zc[0], zc[1], ZH);
    g.strokeStyle = C.soft; g.lineWidth = 1; g.beginPath(); g.moveTo(za[0], za[1]); g.lineTo(zb[0], zb[1]); g.stroke();
    V.tag(g, C, Q.f(m.lo), za[0] + 6, za[1], C.soft, 'left', 10); V.tag(g, C, Q.f(m.hi), zb[0] + 6, zb[1], C.soft, 'left', 10);
    V.tag(g, C, Q.label, 12, 16, C.ink, 'left', 11);
  }
  (function () {
    const el = $('fig-map'); let drag = null, q = false;
    el.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; try { el.setPointerCapture(e.pointerId); } catch (_) { /* synthetic event */ } el.style.cursor = 'grabbing'; });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      S.yaw += (e.clientX - drag[0]) * 0.01; S.pitch = Math.min(1.55, Math.max(0.02, S.pitch + (e.clientY - drag[1]) * 0.01));
      drag = [e.clientX, e.clientY];
      if (!q) { q = true; requestAnimationFrame(() => { q = false; drawMap(); }); }
    });
    const end = () => { drag = null; el.style.cursor = 'grab'; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  })();

  /* ================= side tables ================= */
  function renderTyre() {
    const t = T(), pk = M.peakFx(t, 0, R(), O()), fy = M.maxFyAtFx(t, 0, R(), O());
    $('tbl-tyre').innerHTML = [
      ['Tyre', t.name + ' · ' + t.fig], ['Load Fz · pressure', thou(t.Fz) + ' N · ' + fmt(t.p, 1) + ' bar'],
      ['cx · cα (lab fit)', thou(t.cx) + ' N · ' + thou(t.ca) + ' N'], ['μ0 on this road', fmt(mu0Fz() / t.Fz, 2)],
      ['Largest braking force', kN(pk.Fx) + ' at Sx ' + pct(pk.Sx, 1)], ['Largest side force', kN(fy.Fy) + ' at α ' + deg(fy.al / D)]
    ].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('');
  }
  function renderTyres() {
    const A = M.TYRES.t155, B = M.TYRES.t205;
    const rows = [
      ['Figure', A.fig, B.fig, 'book'], ['Fz in N', thou(A.Fz), thou(B.Fz), 'caption'], ['Pressure in bar', fmt(A.p, 1), fmt(B.p, 1), 'caption'],
      ['Speed in km/h', fmt(A.v * 3.6, 0), fmt(B.v * 3.6, 0), '155: caption · 205: lab assumption'],
      ['cx in N', thou(A.cx), thou(B.cx), '205: p. 49 · 155: lab assumption'], ['cα in N', thou(A.ca), thou(B.ca), 'lab fit'],
      ['μ01', fmt(A.mu01, 3), fmt(B.mu01, 3), 'lab fit'], ['kR', fmt(A.kR, 3), fmt(B.kR, 3), 'lab fit (205)'], ['a in s/m', fmt(A.a, 3), fmt(B.a, 3), 'lab fit (205)'],
      ['R0 in m', fmt(A.R0, 2), fmt(B.R0, 2), 'lab assumption'], ['s1 in mm', fmt(A.s1 * 1000, 1), fmt(B.s1 * 1000, 1), 'read off Fig. 2.27'],
      ['lL in mm', fmt(M.halfPatch(A) * 1000, 1), fmt(M.halfPatch(B) * 1000, 1), 'Tab. 2.3'], ['cy in N/m', thou(A.cy), thou(B.cy), 'Tab. 2.3, c1/2'],
      ['CKor', fmt(A.CKor, 2), fmt(B.CKor, 2), 'lab fit (155, Mz at Fx = 0)']
    ];
    $('tbl-tyres').innerHTML = '<tr><th>Value</th><td>155 SR 15</td><td>205/60 R 15</td><td>Source</td></tr>' +
      rows.map((r) => `<tr><th>${r[0]}</th><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('');
  }

  /* ================= 4 · checks ================= */
  function renderChecks() {
    const rows = window.CombinedSlipChecks.run(M);
    const minus = (s) => String(s).replace(/-(?=\d)/g, '−');
    $('tbl-checks').innerHTML = '<tr><th>Check</th><td>Book</td><td>Model</td><td>Result</td></tr>' + rows.map((r) =>
      `<tr><th>${r.name}</th><td${String(r.book).length > 28 ? ' class="wrap"' : ''}>${minus(r.book)}</td><td${String(r.model).length > 28 ? ' class="wrap"' : ''}>${minus(r.model)}</td><td>${r.kind === 'deviation'
        ? '<span class="chip warn">deviation</span>' : r.ok ? '<span class="chip ok">pass</span>' : '<span class="chip fail">fail</span>'}</td></tr>`).join('');
  }

  const draw = {
    diagram: () => { updDiagram(); renderTyre(); drawDiag(); drawSx(); },
    fxconst: () => { updFx(); drawFya(); drawMz(); },
    map: () => { updMap(); drawMap(); },
    model: () => { renderTyres(); if (!$('tbl-checks').innerHTML) { $('tbl-checks').innerHTML = '<tr><th>Running the checks …</th></tr>'; setTimeout(renderChecks, 30); } }
  };
  const active = () => { const a = document.querySelector('.view.active'); return a ? a.id.slice(5) : 'diagram'; };
  function redraw() { const n = active(); if (draw[n]) draw[n](); }
  limits(); syncAll();
  V.tabs((name) => draw[name] && draw[name]());
  V.onResize(() => { const n = active(); if (n !== 'model') draw[n](); });
  redraw();
})();
