/* Lab 10 · Brake force distribution and circuit failure · UI and drawing. Colours from CSS tokens via VDL.colors().
   Colour code throughout: cyan = front axle, ochre = rear axle, accent = what the user set, emerald = legal limits. */
(function () {
  'use strict';
  const M = window.BrakeFailure, V = window.VDL, $ = V.$, fmt = V.fmt;
  const E = M.car(M.CARS.empty), LO = M.car(M.CARS.loaded), L1 = M.LAYOUTS[0];
  const FIX = { type: 'fixed', i: M.I_BOOK };
  const WN = ['front left', 'front right', 'rear left', 'rear right'];
  const WS = ['FL', 'FR', 'RL', 'RR'];
  const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => a + (b - a) * k / n);
  const max = (a) => Math.max(...a);

  function lockText(lk) {
    const fr = lk[0] && lk[1] ? 'front axle' : lk[0] ? 'front left' : lk[1] ? 'front right' : '';
    const re = lk[2] && lk[3] ? 'rear axle' : lk[2] ? 'rear left' : lk[3] ? 'rear right' : '';
    const p = [fr, re].filter(Boolean);
    return p.length ? p.join(' and ') + ' locked' : 'all wheels rolling';
  }
  const lockClass = (lk) => (lk[2] || lk[3] ? 'fail' : lk[0] || lk[1] ? 'warn' : 'info');
  const legalVerdict = (id, lg) => {
    if (lg.stable && lg.minBrake) V.verdict(id, 'pass', 'MET', 'rear never ahead of the front for 0.15 ≤ z ≤ 0.8, minimum braking reached');
    else if (!lg.stable) V.verdict(id, 'fail', 'VIOLATED', 'eq. 9.60: the rear axle needs more adhesion from z = ' + fmt(lg.zUnstable, 2));
    else V.verdict(id, 'fail', 'VIOLATED', 'eq. 9.59: too little braking on μh = ' + fmt(lg.muShort, 2));
  };
  /* efficiency curve with the axle that limits it */
  const effCurve = (c, ch, L, f, mus) => mus.map((mu) => { const r = M.zmax(c, ch, L, f, mu); return [mu, r.z / mu, r.wheel]; });
  function splitAxles(pts) {
    const isF = (k) => pts[k][2] < 2;
    return [
      pts.map((p, k) => [p[0], isF(k) || (k > 0 && isF(k - 1)) ? p[1] : NaN]),
      pts.map((p, k) => [p[0], !isF(k) || (k > 0 && !isF(k - 1)) ? p[1] : NaN])
    ];
  }
  const minLegal = () => steps(0.2, 0.8, 60).map((mu) => [mu, M.zMinLegal(mu) / mu]);

  /* ---------- BH/G over BV/G diagram with z-lines and the lock lines for μh ---------- */
  function diagram(cv, c, muh, series, legendLeft = true) {
    const { g, C } = cv, xr = [0, 1.1], yr = [0, 0.45];
    const zl = [0.2, 0.4, 0.6, 0.8, 1.0, 1.2].map((z) => ({ pts: [[z, 0], [0, z]], color: C.dim, width: 0.7 }));
    const fLock = steps(0, 0.45, 40).map((y) => [muh * (c.lHl + c.hl * y) / (1 - muh * c.hl), y]);
    const rLock = steps(0, 1.1, 40).map((x) => [x, muh * (c.lVl - c.hl * x) / (1 + muh * c.hl)]).filter((p) => p[1] >= 0);
    const r = V.chart(cv, { x: 0, y: 0, w: cv.w, h: cv.h }, {
      x: xr, y: yr, xlabel: 'BV / G · front brake force', title: 'BH / G · rear brake force',
      series: zl.concat([
        { pts: fLock, color: C.cyan, width: 1.3, dash: [3, 3], label: 'front wheels lock, μh = ' + fmt(muh, 2) },
        { pts: rLock, color: C.ochre, width: 1.3, dash: [3, 3], label: 'rear wheels lock, μh = ' + fmt(muh, 2) }
      ], series), legendLeft
    });
    for (const z of [0.2, 0.4, 0.6, 0.8, 1.0]) V.tag(g, C, 'z ' + fmt(z, 1), r.X(z - 0.012) + 3, r.Y(0.014), C.dim, 'left', 10);
    return r;
  }

  /* ---------- presets helper ---------- */
  function presets(id, list, onPick) {
    $(id).innerHTML = list.map((x, i) => `<button class="preset-btn${i === 0 ? ' active' : ''}" data-i="${i}">${x.label}</button>`).join('');
    const btns = () => document.querySelectorAll('#' + id + ' .preset-btn');
    btns().forEach((b) => b.addEventListener('click', () => { onPick(list[Number(b.dataset.i)]); btns().forEach((x) => x.classList.remove('active')); b.classList.add('active'); }));
    return (k) => btns().forEach((x, i) => x.classList.toggle('active', i === k));
  }
  const toggle = (pairs, on) => pairs.forEach(([id, v]) => $(id).classList.toggle('active', v === on));

  /* ================= 1 · distribution ================= */
  const D0 = { car: 'empty', type: 'fixed', i: M.I_BOOK, i1: 0.30, zk: 0.45, r: 0.45, FP: 200, muh: 0.8, mug: 0.7 };
  const SD = Object.assign({}, D0);
  let dc = null;
  const dCar = () => (SD.car === 'loaded' ? LO : E);
  const dChar = () => (SD.type === 'kinked' ? { type: 'kinked', i1: SD.i1, FPk: SD.zk * E.G / M.KP, r: SD.r } : { type: 'fixed', i: SD.i });
  $('sel-dcar').innerHTML = Object.values(M.CARS).map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
  const setD = presets('d-presets', [
    { label: 'Fig. 9.9 · i = 0.24 on μh = 0.8', o: {} },
    { label: 'Wet road μh = 0.46 · front locks', o: { muh: 0.46, mug: 0.3, FP: 160 } },
    { label: 'Dry road μh = 1.23 · rear locks', o: { muh: 1.23, mug: 1.1, FP: 450 } },
    { label: 'Too much rear brake · i = 0.35', o: { i: 0.35 } },
    { label: 'Kinked distribution (lab values)', o: { type: 'kinked', FP: 300 } }
  ], (x) => { Object.assign(SD, D0, x.o); $('sel-dcar').value = SD.car; syncD.forEach((f) => f()); setType(SD.type); updateDist(); });
  const clearD = () => setD(-1);
  const dOut = (x) => fmt(x, 3) + ' · μ*h = ' + fmt(M.muStarFixed(dCar(), x), 2);
  const syncD = [
    V.slider('in-di', SD, 'i', dOut, () => { clearD(); updateDist(); }),
    V.slider('in-di1', SD, 'i1', (x) => fmt(x, 3), () => { clearD(); updateDist(); }),
    V.slider('in-dzk', SD, 'zk', (x) => 'z = ' + fmt(x, 2) + ' · FP = ' + fmt(x * E.G / M.KP, 0) + ' N', () => { clearD(); updateDist(); }),
    V.slider('in-dr', SD, 'r', (x) => fmt(x * 100, 0) + ' %', () => { clearD(); updateDist(); }),
    V.slider('in-dfp', SD, 'FP', (x) => fmt(x, 0) + ' N', () => { clearD(); updateDist(); }),
    V.slider('in-dmuh', SD, 'muh', (x) => fmt(x, 2), () => { clearD(); if (SD.mug > SD.muh) { SD.mug = SD.muh; syncD[6](); } updateDist(); }),
    V.slider('in-dmug', SD, 'mug', (x) => fmt(x, 2), () => { clearD(); if (SD.mug > SD.muh) { SD.mug = SD.muh; syncD[6](); } updateDist(); })
  ];
  $('sel-dcar').addEventListener('change', (e) => { SD.car = e.target.value; clearD(); syncD[0](); updateDist(); });
  function setType(t) { SD.type = t; toggle([['btn-fixed', 'fixed'], ['btn-kinked', 'kinked']], t); $('grp-fixed').hidden = t !== 'fixed'; $('grp-kinked').hidden = t !== 'kinked'; }
  $('btn-fixed').addEventListener('click', () => { setType('fixed'); clearD(); updateDist(); });
  $('btn-kinked').addEventListener('click', () => { setType('kinked'); clearD(); updateDist(); });

  function updateDist() {
    const c = dCar(), ch = dChar();
    const op = M.operate(c, ch, L1, 0, SD.FP, SD.muh, SD.mug);
    const zm = M.zmax(c, ch, L1, 0, SD.muh), eff = zm.z / SD.muh;
    const mus = M.equalAdhesion(c, ch), lg = M.legal(c, ch);
    const zs = steps(0.02, 1.2, 59), am = zs.map((z) => M.axleMu(c, ch, L1, 0, z));
    dc = { c, ch, op, zm, eff, mus, zs, am, effPts: effCurve(c, ch, L1, 0, steps(0.1, 1.4, 65)) };

    V.verdict('v-dz', lockClass(op.locked), 'z = ' + fmt(op.z, 2), fmt(op.z * M.g, 2) + ' m/s² · ' + lockText(op.locked));
    if (zm.wheel < 0) V.verdict('v-dfirst', 'info', 'NONE', 'no wheel locks up to z = 1.8');
    else if (Math.abs(eff - 1) < 0.003) V.verdict('v-dfirst', 'pass', 'BOTH AXLES', 'μh equals the equal-adhesion value μ*h · zmax = μh');
    else if (zm.wheel < 2) V.verdict('v-dfirst', 'pass', 'FRONT', 'at z = ' + fmt(zm.z, 2) + ' · FP = ' + fmt(zm.FP, 0) + ' N · car stays straight, no steering');
    else V.verdict('v-dfirst', 'fail', 'REAR', 'at z = ' + fmt(zm.z, 2) + ' · FP = ' + fmt(zm.FP, 0) + ' N · rear axle loses its side grip');
    const need = SD.muh >= 0.2 - 1e-9 && SD.muh <= 0.8 + 1e-9 ? M.zMinLegal(SD.muh) / SD.muh : null;
    V.verdict('v-deff', need === null ? 'info' : eff >= need - 1e-6 ? 'pass' : 'fail', fmt(eff, 2),
      'zmax = ' + fmt(zm.z, 2) + (need === null ? ' · no legal value outside 0.2 ≤ μh ≤ 0.8' : ' · eq. 9.59b asks ≥ ' + fmt(need, 2)));
    legalVerdict('v-dlegal', lg);
    if (lg.stable && lg.minBrake) $('v-dlegal').querySelector('.v-sub').textContent = mus ? 'front and rear use the same adhesion at μ*h = ' + fmt(mus, 2) : 'front always uses more adhesion';
    $('tbl-dcar').innerHTML = [
      ['Mass m · weight G', fmt(c.m, 0) + ' kg · ' + fmt(c.G, 0) + ' N'],
      ['Static axle loads front · rear', fmt(c.FzVs, 0) + ' · ' + fmt(c.FzHs, 0) + ' N'],
      ['lV/l · lH/l · h/l', fmt(c.lVl, 3) + ' · ' + fmt(c.lHl, 3) + ' · ' + fmt(c.hl, 3)],
      ['Pedal gain kP (Fig. 9.9a)', fmt(M.KP, 1) + ' N per N']
    ].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('');
    drawDist(); drawDMu();
  }
  function drawDist() {
    const cv = V.setup($('fig-dist'), false); if (!cv || !dc) return;
    const { g, C } = cv, { c, ch, op, mus } = dc;
    const ideal = steps(0, 1.25, 100).map((z) => M.idealPoint(c, z));
    const pBV = (op.force[0] + op.force[1]) / c.G, pBH = (op.force[2] + op.force[3]) / c.G;
    const r = diagram(cv, c, SD.muh, [
      { pts: M.stabilityLimit(c), color: C.emerald, width: 5, label: '9.60 · rear must stay below ideal' },
      { pts: M.minBrakeLimit(c), color: C.emerald, width: 1.4, dash: [6, 4], label: '9.59 · minimum braking' },
      { pts: ideal, color: C.ink, width: 1.6, label: 'ideal distribution · eq. 9.56' },
      { pts: M.charCurve(c, ch, 1.25), color: C.accent, width: 2.6, label: 'installed' + (ch.type === 'kinked' ? ' · kinked' : ' · i = ' + fmt(ch.i, 3)), marks: [[pBV, pBH]], markSize: 5 },
      { pts: [], marks: mus ? [M.idealPoint(c, mus)] : [], color: C.ink, markSize: 4 }
    ]);
    if (mus && mus < 1.25) { const p = M.idealPoint(c, mus); V.tag(g, C, 'μ*h = ' + fmt(mus, 2), r.X(p[0]) - 8, r.Y(p[1]) - 12, C.ink, 'right', 10); }
    const lx = Math.min(r.X(pBV) + 9, r.px + r.pw - 4), al = lx === r.px + r.pw - 4 ? 'right' : 'left';
    V.tag(g, C, 'FP ' + fmt(SD.FP, 0) + ' N → z ' + fmt(op.z, 2), lx, Math.min(r.Y(pBH) + 14, r.py + r.ph - 10), C.accent, al, 10);
  }
  function drawDMu() {
    const cv = V.setup($('fig-dmu'), false); if (!cv || !dc) return;
    const { w, h, C } = cv, { zs, am, zm, effPts, op } = dc, hh = (h - 8) / 2;
    V.chart(cv, { x: 0, y: 0, w, h: hh }, {
      x: [0, 1.2], y: [0, 1.6], title: 'a · adhesion used, wheels rolling', xlabel: 'deceleration z', series: [
        { pts: [[0, 0], [1.6, 1.6]], color: C.dim, width: 1, dash: [5, 4], label: 'ideal: μ = z' },
        { pts: zs.map((z, k) => [z, am[k][0]]), color: C.cyan, width: 2, label: 'front μV' },
        { pts: zs.map((z, k) => [z, am[k][1]]), color: C.ochre, width: 2, label: 'rear μH' }
      ],
      hlines: [{ y: SD.muh, color: C.accent, dash: [4, 3], label: 'μh = ' + fmt(SD.muh, 2) }],
      vlines: [{ x: 0.15, color: C.emerald, dash: [2, 3], label: '9.60 applies from 0.15 to 0.8' }, { x: 0.8, color: C.emerald, dash: [2, 3] },
        { x: zm.z, color: C.accent, dash: [4, 3], label: 'zmax ' + fmt(zm.z, 2) }, { x: op.z, color: C.soft, dash: [1, 3] }],
      legendLeft: true
    });
    const [F, R] = splitAxles(effPts), mk = effPts.reduce((b, p) => (Math.abs(p[0] - SD.muh) < Math.abs(b[0] - SD.muh) ? p : b));
    V.chart(cv, { x: 0, y: hh + 8, w, h: hh }, {
      x: [0.1, 1.4], y: [Math.min(0.5, Math.floor(Math.min(...effPts.map((p) => p[1])) * 10) / 10), 1.04],
      title: 'b · efficiency zmax/μh', xlabel: 'peak adhesion μh', series: [
        { pts: minLegal(), color: C.emerald, width: 1.4, dash: [6, 4], label: 'eq. 9.59b minimum' },
        { pts: F, color: C.cyan, width: 2.2, label: 'front axle locks first' },
        { pts: R, color: C.ochre, width: 2.2, label: 'rear axle locks first' },
        { pts: [], marks: [[SD.muh, dc.eff]], color: C.accent, markSize: 5 }
      ], vlines: [{ x: mk[0], color: C.accent, dash: [4, 3] }], legendBottom: true
    });
  }

  /* ================= 2 · load & ALB ================= */
  const S_FIG = (LO.FzHs - E.FzHs) / ((LO.m - E.m) * M.g);
  const L0 = { dm: LO.m - E.m, s: S_FIG, alb: false, muh: 0.8 };
  const SL = Object.assign({}, L0);
  let lc = null;
  const setL = presets('l-presets', [
    { label: 'Loaded · Fig. 9.28', o: {} },
    { label: 'Loaded with ALB · Fig. 9.30', o: { alb: true } },
    { label: 'Empty · Fig. 9.9', o: { dm: 0 } },
    { label: 'Loaded, 80 % on the rear (text p. 254)', o: { s: 0.8 } }
  ], (x) => { Object.assign(SL, L0, x.o); syncL.forEach((f) => f()); setAlb(SL.alb); updateLoad(); });
  const clearL = () => setL(-1);
  const syncL = [
    V.slider('in-ldm', SL, 'dm', (x) => fmt(x, 0) + ' kg · m = ' + fmt(E.m + x, 0) + ' kg', () => { clearL(); updateLoad(); }),
    V.slider('in-ls', SL, 's', (x) => fmt(x * 100, 1) + ' %', () => { clearL(); updateLoad(); }),
    V.slider('in-lmuh', SL, 'muh', (x) => fmt(x, 2), () => updateLoad())
  ];
  function setAlb(on) { SL.alb = on; toggle([['btn-albon', true], ['btn-alboff', false]], on); }
  $('btn-albon').addEventListener('click', () => { setAlb(true); clearL(); updateLoad(); });
  $('btn-alboff').addEventListener('click', () => { setAlb(false); clearL(); updateLoad(); });

  function updateLoad() {
    const c = M.withPayload(E, SL.dm, SL.s), alb = Object.assign({}, FIX, M.albFactors(c, E)), ch = SL.alb ? alb : FIX;
    const mus = M.equalAdhesion(c, ch), zm = M.zmax(c, ch, L1, 0, SL.muh), lg = M.legal(c, ch);
    const fp1 = M.fpFor(c, ch, L1, 0, 1), mu = steps(0.1, 1.4, 65);
    lc = { c, ch, alb, mus, musFix: M.equalAdhesion(c, FIX), musAlb: M.equalAdhesion(c, alb),
      eE: effCurve(E, FIX, L1, 0, mu), eF: effCurve(c, FIX, L1, 0, mu), eA: effCurve(c, alb, L1, 0, mu) };
    V.verdict('v-lmu', 'info', mus ? 'μ*h = ' + fmt(mus, 2) : 'NONE', (SL.alb ? 'with ALB' : 'fixed i = 0.24') + ' · empty car 0.80 · above μ*h the rear locks first');
    V.verdict('v-leff', zm.wheel >= 2 ? 'warn' : 'info', fmt(zm.z / SL.muh, 2), (zm.wheel >= 2 ? 'rear' : 'front') + ' axle locks first at z = ' + fmt(zm.z, 2) + ' on μh = ' + fmt(SL.muh, 2));
    V.verdict('v-lfp', fp1 > 500 ? 'warn' : 'info', fmt(fp1, 0) + ' N', 'p. 256: about 400 N empty or with ALB, about 550 N loaded without');
    legalVerdict('v-llegal', lg);
    drawLoad(); drawLFp();
  }
  function drawLoad() {
    const cv = V.setup($('fig-lload'), false); if (!cv || !lc) return;
    const { g, C } = cv, { c, alb, musFix, musAlb } = lc;
    const big = (z) => steps(0, z, 100);
    const r = diagram(cv, c, SL.muh, [
      { pts: big(1.25).map((z) => M.idealPoint(E, z)), color: C.soft, width: 1.2, dash: [6, 4], label: 'ideal, empty car' },
      { pts: big(1.25).map((z) => M.idealPoint(c, z)), color: C.ink, width: 1.8, label: 'ideal, this load · m = ' + fmt(c.m, 0) + ' kg' },
      { pts: M.charCurve(c, FIX, 1.25), color: SL.alb ? C.soft : C.accent, width: SL.alb ? 1.4 : 2.6, label: 'fixed i = 0.24' },
      { pts: M.charCurve(c, alb, 1.25), color: SL.alb ? C.accent : C.soft, width: SL.alb ? 2.6 : 1.2, dash: SL.alb ? [] : [2, 3], label: 'with ALB · i = ' + fmt(alb.aH * 0.24 / (alb.aH * 0.24 + alb.aV * 0.76), 3) },
      { pts: [], marks: [M.idealPoint(E, 0.8)].concat(musFix ? [M.idealPoint(c, musFix)] : [], musAlb ? [M.idealPoint(c, musAlb)] : []), color: C.ink, markSize: 4 }
    ]);
    const lab = (mu, t, col, dy) => { if (!mu || mu > 1.25) return; const p = M.idealPoint(c, mu); V.tag(g, C, t + fmt(mu, 2), r.X(p[0]) + 8, r.Y(p[1]) + dy, col, 'left', 10); };
    lab(musFix, 'fixed μ*h ', SL.alb ? C.soft : C.accent, -12);
    lab(musAlb, 'ALB μ*h ', SL.alb ? C.accent : C.soft, 12);
  }
  function drawLFp() {
    const cv = V.setup($('fig-lfp'), false); if (!cv || !lc) return;
    const { w, h, C } = cv, { c, alb, eE, eF, eA } = lc, hh = (h - 8) / 2;
    const all = eE.concat(eF, eA).map((p) => p[1]);
    V.chart(cv, { x: 0, y: 0, w, h: hh }, {
      x: [0.1, 1.4], y: [Math.min(0.5, Math.floor(Math.min(...all) * 10) / 10), 1.04], title: 'a · efficiency zmax/μh', xlabel: 'peak adhesion μh', series: [
        { pts: minLegal(), color: C.emerald, width: 1.4, dash: [6, 4], label: 'eq. 9.59b minimum' },
        { pts: eE.map((p) => [p[0], p[1]]), color: C.soft, width: 1.4, dash: [5, 3], label: 'empty, fixed i = 0.24' },
        { pts: eF.map((p) => [p[0], p[1]]), color: SL.alb ? C.ink : C.accent, width: SL.alb ? 1.6 : 2.4, label: 'this load, fixed' },
        { pts: eA.map((p) => [p[0], p[1]]), color: SL.alb ? C.accent : C.ink, width: SL.alb ? 2.4 : 1.6, dash: SL.alb ? [] : [2, 3], label: 'this load, with ALB' }
      ], vlines: [{ x: SL.muh, color: C.accent, dash: [4, 3] }], legendBottom: true
    });
    const zs = steps(0, 1.2, 12), fp = (cc, ch) => zs.map((z) => [z, M.fpFor(cc, ch, L1, 0, z)]);
    const sE = fp(E, FIX), sF = fp(c, FIX), sA = fp(c, alb);
    V.chart(cv, { x: 0, y: hh + 8, w, h: hh }, {
      x: [0, 1.2], y: [0, Math.max(700, Math.ceil(max(sF.concat(sA).map((p) => p[1])) / 100) * 100)], title: 'b · pedal force for a deceleration', ylabel: 'FP [N]', xlabel: 'deceleration z', series: [
        { pts: sE, color: C.soft, width: 1.4, dash: [5, 3], label: 'empty', marks: [[1, M.fpFor(E, FIX, L1, 0, 1)]] },
        { pts: sF, color: SL.alb ? C.ink : C.accent, width: SL.alb ? 1.6 : 2.4, label: 'this load, fixed', marks: [[1, M.fpFor(c, FIX, L1, 0, 1)]] },
        { pts: sA, color: SL.alb ? C.accent : C.ink, width: SL.alb ? 2.4 : 1.6, dash: SL.alb ? [] : [2, 3], label: 'this load, with ALB', marks: [[1, M.fpFor(c, alb, L1, 0, 1)]] }
      ],
      hlines: [{ y: 400, color: C.dim, dash: [2, 3], label: 'p. 256 · about 400 N' }, { y: 550, color: C.dim, dash: [2, 3], label: 'p. 256 · about 550 N' }],
      vlines: [{ x: 1, color: C.dim, dash: [2, 3] }], legendBottom: true
    });
  }

  /* ================= 3 · circuit failure ================= */
  const C0 = { lay: 'II', failed: 1, FP: 300, muh: 0.8, mug: 0.7 };
  const SC = Object.assign({}, C0);
  let fc = null;
  const setLay = presets('c-layouts', M.LAYOUTS.map((L) => ({ label: L.no + ' · ' + L.name + ' · ' + L.fig, id: L.id })), (x) => { SC.lay = x.id; updateFail(); });
  const syncC = [
    V.slider('in-cfp', SC, 'FP', (x) => fmt(x, 0) + ' N', () => updateFail()),
    V.slider('in-cmuh', SC, 'muh', (x) => fmt(x, 2), () => { if (SC.mug > SC.muh) { SC.mug = SC.muh; syncC[2](); } updateFail(); }),
    V.slider('in-cmug', SC, 'mug', (x) => fmt(x, 2), () => { if (SC.mug > SC.muh) { SC.mug = SC.muh; syncC[2](); } updateFail(); })
  ];
  function setFailed(f) { SC.failed = f; toggle([['btn-f0', 0], ['btn-f1', 1], ['btn-f2', 2]], f); }
  [0, 1, 2].forEach((f) => $('btn-f' + f).addEventListener('click', () => { setFailed(f); updateFail(); }));

  function layoutText(L) {
    return [1, 2].map((k) => {
      const ws = L.c.map((cs, w) => (cs.includes(k) ? (cs.length > 1 ? 'half of ' : '') + WN[w] : null)).filter(Boolean);
      return 'Circuit ' + k + ': ' + ws.join(', ') + '.';
    }).join(' ');
  }
  function updateFail() {
    const L = M.layout(SC.lay), f = SC.failed, c = E, ch = FIX;
    const op = M.operate(c, ch, L, f, SC.FP, SC.muh, SC.mug);
    const fp29 = M.fpFor(c, ch, L, f, M.Z_AUX), fp0 = M.fpFor(c, ch, L, 0, M.Z_AUX);
    const mu29 = M.wheelMu(c, ch, L, f, M.Z_AUX), mmax = max(mu29), wmax = mu29.indexOf(mmax);
    const unst = M.unstable(mu29, L, f), side = f > 0 && M.oneSided(L, f);
    const mus = steps(0.1, 1.4, 52), zs = steps(0.02, 1.0, 49);
    fc = { L, f, op, mu29, zs, wm: zs.map((z) => M.wheelMu(c, ch, L, f, z)),
      eI: effCurve(c, ch, L, 0, mus), eF: f ? effCurve(c, ch, L, f, mus) : null };
    setLay(M.LAYOUTS.indexOf(L));
    $('o-clayout').textContent = layoutText(L);
    V.verdict('v-cz', lockClass(op.locked), 'z = ' + fmt(op.z, 2), fmt(op.z * M.g, 2) + ' m/s² · ' + lockText(op.locked));
    V.verdict('v-cfp', fp29 <= M.FP_AUX ? 'pass' : 'fail', fmt(fp29, 0) + ' N', (f ? '× ' + fmt(fp29 / fp0, 2) + ' of the intact system · ' : 'intact system · ') + 'limit 500 N');
    V.verdict('v-cmu', mmax <= 0.8 + 1e-9 ? 'pass' : mmax <= 0.82 ? 'warn' : 'fail', fmt(mmax, 2),
      WN[wmax] + ' wheel · ' + (mmax <= 0.8 + 1e-9 ? 'reachable on μh = 0.8' : mmax <= 0.82 ? 'just above μh = 0.8, book: just met' : 'not reachable on μh = 0.8'));
    if (unst) V.verdict('v-cst', 'fail', 'UNSTABLE', 'the rear axle needs more adhesion and locks first');
    else if (side) V.verdict('v-cst', 'warn', 'YAW MOMENT', 'left and right brake unequally · countered by negative scrub radius (p. 265)');
    else V.verdict('v-cst', 'pass', 'STABLE', mu29[0] + mu29[1] > 0 ? 'the front wheels lock first' : 'no rear wheel ahead of a front wheel');
    renderTab94();
    drawWheels(); drawCz();
  }
  function renderTab94() {
    const rows = M.TAB94.map((r) => Object.assign({}, r, { m: M.tab94Row(E, FIX, r) }));
    const hh = M.tab94Row(E, FIX, { lay: 'HH', failed: 1 });
    rows.push({ lay: 'HH', failed: 1, label: '5 · both circuits on every wheel, one failed', FP: null, mu: null, m: hh });
    const st = (u) => (u ? '<span class="chip fail">unstable</span>' : '<span class="chip ok">stable</span>');
    $('tbl-94').innerHTML = '<tr><th>Case</th><td>FP book · model</td><td>max. μ book · model</td><td>book · model</td></tr>' + rows.map((r, k) => {
      const cur = r.lay === SC.lay && r.failed === SC.failed;
      return `<tr data-k="${k}" style="cursor:pointer"><th>${cur ? '▸ ' : ''}${r.label}</th><td>${r.FP === null ? '2 × intact' : r.FP + ' N'} · ${fmt(r.m.FP, 0)} N</td>` +
        `<td>${r.mu === null ? '–' : fmt(r.mu, 2)} · ${fmt(r.m.mu, 2)}</td><td>${r.mu === null ? '–' : st(r.unst)} ${st(r.m.unst)}</td></tr>`;
    }).join('');
    document.querySelectorAll('#tbl-94 tr[data-k]').forEach((tr) => tr.addEventListener('click', () => {
      const r = rows[Number(tr.dataset.k)];
      Object.assign(SC, { lay: r.lay, FP: Math.round(r.m.FP), muh: 0.8, mug: 0.7 }); setFailed(r.failed); syncC.forEach((s) => s()); updateFail();
    }));
  }
  function drawWheels() {
    const cv = V.setup($('fig-cwheels'), false); if (!cv || !fc) return;
    const { g, w, h, C } = cv, { L, f, op } = fc;
    const circ = [null, C.emerald, C.slate];
    const cx = w / 2, cy = h / 2 + 4, bl = Math.min(w < 600 ? w * 0.7 : w * 0.46, 360), bw = Math.min(h * 0.36, bl * 0.42);
    const xf = cx + bl * 0.32, xr = cx - bl * 0.32, yt = cy - bw / 2, yb = cy + bw / 2;
    const pos = [[xf, yt], [xf, yb], [xr, yt], [xr, yb]], mc = [cx + bl * 0.08, cy];
    // body
    g.fillStyle = C.fill; g.strokeStyle = C.soft; g.lineWidth = 1.4;
    g.beginPath(); g.roundRect(cx - bl / 2, yt + 6, bl, bw - 12, 10); g.fill(); g.stroke();
    // lines from the master cylinder
    for (let wi = 0; wi < 4; wi++) L.c[wi].forEach((k) => {
      const dy = L.c[wi].length > 1 ? (k === 1 ? -3 : 3) : 0;
      g.strokeStyle = k === f ? C.dim : circ[k]; g.lineWidth = 1.6; g.setLineDash(k === f ? [3, 4] : []);
      g.beginPath(); g.moveTo(mc[0], mc[1] + (k === 1 ? -4 : 4)); g.lineTo(pos[wi][0], pos[wi][1] + dy); g.stroke(); g.setLineDash([]);
    });
    g.fillStyle = C.paper; g.strokeStyle = C.soft; g.lineWidth = 1.2; g.fillRect(mc[0] - 16, mc[1] - 11, 32, 22); g.strokeRect(mc[0] - 16, mc[1] - 11, 32, 22);
    g.fillStyle = C.ink; g.font = V.font(10, 600); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MC', mc[0], mc[1]);
    // wheels, force arrows, labels
    const ww = 34, wh = 14, ref = 0.3 * E.G, scale = Math.min(w * 0.16, 120) / ref;
    for (let wi = 0; wi < 4; wi++) {
      const [x, y] = pos[wi], cs = L.c[wi], top = wi % 2 === 0, sgn = top ? -1 : 1;
      cs.forEach((k, j) => {
        const n = cs.length, x0 = x - ww / 2 + j * ww / n;
        g.fillStyle = k === f ? C.paper : circ[k]; g.fillRect(x0, y - wh / 2, ww / n, wh);
        if (k === f) { g.strokeStyle = C.dim; g.setLineDash([2, 2]); g.strokeRect(x0 + 0.5, y - wh / 2 + 0.5, ww / n - 1, wh - 1); g.setLineDash([]); }
      });
      g.strokeStyle = op.locked[wi] ? C.fail : C.ink; g.lineWidth = op.locked[wi] ? 2.4 : 1.2; g.strokeRect(x - ww / 2, y - wh / 2, ww, wh);
      const F = op.force[wi], ya = y + sgn * 20;
      if (F > 1) V.arrow(g, x, ya, x - F * scale, ya, op.locked[wi] ? C.fail : C.accent, 2.2, 7);
      const t1 = WS[wi] + ' ' + fmt(F / 1000, 2) + ' kN', t2 = (op.locked[wi] ? 'LOCKED' : F > 1 ? 'rolling' : 'no brake') + (F > 1 ? ' · μ ' + fmt(op.mu[wi], 2) : '');
      V.tag(g, C, t1, x, y + sgn * 38, C.ink, 'center', 11);
      V.tag(g, C, t2, x, y + sgn * 53, op.locked[wi] ? C.fail : C.soft, 'center', 10);
    }
    // yaw moment from unequal left and right brake forces
    const dF = op.force[0] + op.force[2] - op.force[1] - op.force[3];
    if (Math.abs(dF) > 0.02 * (op.force.reduce((a, b) => a + b, 0) + 1)) {
      const rr = bw * 0.28, ccw = dF > 0;
      const ax = cx - bl * 0.2;
      g.strokeStyle = C.warn; g.lineWidth = 2; g.beginPath(); g.arc(ax, cy, rr, ccw ? 0.4 : -0.4, ccw ? -3.6 : 3.6, ccw); g.stroke();
      V.tag(g, C, 'yaw · pulls ' + (ccw ? 'left' : 'right'), ax, cy, C.warn, 'center', 10);
    }
  }
  function drawCz() {
    const cv = V.setup($('fig-cz'), false); if (!cv || !fc) return;
    const { w, h, C } = cv, { L, f, op, zs, wm, eI, eF } = fc, hh = (h - 16) / 3;
    const fps = steps(0, 600, 120);
    const ser = [{ pts: fps.map((p) => [p, M.zFree(E, FIX, L, 0, p)]), color: C.soft, width: 1.4, dash: [5, 3], label: 'intact, wheels rolling' }];
    if (f) ser.push({ pts: fps.map((p) => [p, M.zFree(E, FIX, L, f, p)]), color: C.ink, width: 1.4, dash: [2, 3], label: 'circuit ' + f + ' failed, wheels rolling' });
    ser.push({ pts: fps.map((p) => [p, M.operate(E, FIX, L, f, p, SC.muh, SC.mug).z]), color: C.accent, width: 2.4, label: 'on μh = ' + fmt(SC.muh, 2) + ', wheels may lock', marks: [[SC.FP, op.z]] });
    V.chart(cv, { x: 0, y: 0, w, h: hh }, {
      x: [0, 600], y: [0, 1.4], title: 'a · deceleration over pedal force', xlabel: 'FP [N]', series: ser,
      hlines: [{ y: M.Z_AUX, color: C.emerald, dash: [4, 3], label: 'z = 0.29 auxiliary braking' }],
      vlines: [{ x: M.FP_AUX, color: C.emerald, dash: [4, 3], label: '500 N' }], legendLeft: true
    });
    const ws = [0, 1, 2, 3].filter((k) => wm.some((m) => m[k] > 0));
    V.chart(cv, { x: 0, y: hh + 8, w, h: hh }, {
      x: [0, 1.0], y: [0, 1.6], title: 'b · adhesion each wheel needs, wheels rolling', xlabel: 'deceleration z', series: ws.map((k) => ({
        pts: zs.map((z, j) => [z, wm[j][k]]), color: k < 2 ? C.cyan : C.ochre, width: 2, dash: k % 2 ? [6, 3] : [], label: WN[k] })),
      hlines: [{ y: SC.muh, color: C.accent, dash: [4, 3], label: 'μh = ' + fmt(SC.muh, 2) }],
      vlines: [{ x: M.Z_AUX, color: C.emerald, dash: [4, 3], label: 'z = 0.29' }], legendLeft: true
    });
    const es = [{ pts: eI.map((p) => [p[0], p[1]]), color: C.soft, width: 1.4, dash: [5, 3], label: 'intact' }];
    if (eF) es.push({ pts: eF.map((p) => [p[0], p[1]]), color: C.accent, width: 2.4, label: 'circuit ' + f + ' failed' });
    es.push({ pts: [], marks: [[M.MU_AUX, M.Z_AUX / M.MU_AUX]], color: C.emerald, markSize: 5 });
    const r = V.chart(cv, { x: 0, y: 2 * hh + 16, w, h: hh }, {
      x: [0.1, 1.4], y: [0, 1.04], title: 'c · efficiency zmax/μh', xlabel: 'peak adhesion μh', series: es,
      vlines: [{ x: SC.muh, color: C.accent, dash: [4, 3] }], legendBottom: true, legendLeft: true
    });
    V.tag(cv.g, C, 'z = 0.29 on μh = 0.8', r.X(M.MU_AUX) + 8, r.Y(M.Z_AUX / M.MU_AUX) - 10, C.emerald, 'left', 10);
  }

  /* ================= 4 · checks ================= */
  function renderChecks() {
    const rows = window.BrakeFailureChecks.run(M);
    const minus = (s) => String(s).replace(/-(?=\d)/g, '−');
    $('tbl-checks').innerHTML = '<tr><th>Check</th><td>Book</td><td>Model</td><td>Result</td></tr>' + rows.map((r) =>
      `<tr><th>${r.name}</th><td>${minus(r.book)}</td><td>${minus(r.model)}</td><td>${r.kind === 'deviation'
        ? '<span class="chip warn">deviation</span>' : r.ok ? '<span class="chip ok">pass</span>' : '<span class="chip fail">fail</span>'}</td></tr>`).join('');
  }

  const draw = {
    dist: () => { drawDist(); drawDMu(); }, load: () => { drawLoad(); drawLFp(); }, fail: () => { drawWheels(); drawCz(); },
    model: () => { if (!$('tbl-checks').innerHTML) { $('tbl-checks').innerHTML = '<tr><th>Running the checks …</th></tr>'; setTimeout(renderChecks, 30); } }
  };
  V.tabs((name) => draw[name] && draw[name]());
  V.onResize(() => { const a = document.querySelector('.view.active'); const n = a && a.id.slice(5); if (draw[n] && n !== 'model') draw[n](); });
  setType(SD.type); setAlb(SL.alb); setFailed(SC.failed);
  updateDist(); updateLoad(); updateFail();
  const act = document.querySelector('.view.active');
  if (act && act.id === 'view-model') draw.model();
})();
