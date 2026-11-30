/* Lab 19 · Path following, crosswind, hands off · UI and drawing. Colours from CSS tokens via VDL.colors(). */
(function () {
  'use strict';
  const M = window.PathFollowing, V = window.VDL, $ = V.$, fmt = V.fmt, D = M.R2D;
  const VEH = M.VEHICLES, P1 = VEH[0].p;
  const sgn = (x, dp) => (x > 0 ? '+' : '') + fmt(x, dp);
  const ser = (t, a, k = 1) => t.map((x, i) => [x, a[i] * k]);
  const last = (a) => a[a.length - 1];
  const kmh = (v) => fmt(v, 1) + ' m/s · ' + fmt(v * 3.6, 0) + ' km/h';

  const SI = { lP: 5, v: 20, veh: 0 };
  const SC = { rho: 500, k: 3, v: 50, lP: 5, veh: 0 };
  const SW = { wy: 10, v: 30, dp: M.DP_FROM_FRONT, lP: 8.4, veh: 0 };
  const FREE0 = { KA: 125, RL: 18, JL: 0.045, v: 22.22, rho: 123.4, nV: 0.06, form: 'consistent' };
  const SF = Object.assign({}, FREE0);
  let cl = null, wi = null, wf = null, fr = null;

  /* ---------- selects ---------- */
  const vehOpts = VEH.map((v, i) => `<option value="${i}">${v.name} · ${v.title}</option>`).join('');
  ['sel-iveh', 'sel-cveh', 'sel-wveh'].forEach((id) => { $(id).innerHTML = vehOpts; });

  /* ---------- presets ---------- */
  function presets(id, list, onPick) {
    $(id).innerHTML = list.map((x, i) => `<button class="preset-btn${i === 0 ? ' active' : ''}" data-i="${i}">${x.label}</button>`).join('');
    const btns = () => document.querySelectorAll('#' + id + ' .preset-btn');
    btns().forEach((b) => b.addEventListener('click', () => { onPick(list[Number(b.dataset.i)]); btns().forEach((x) => x.classList.remove('active')); b.classList.add('active'); }));
    return () => btns().forEach((x) => x.classList.remove('active'));
  }
  const clearC = presets('c-presets', [50, 30, 10].map((v) => ({ label: 'v = ' + v + ' m/s · ' + fmt(v * 3.6, 0) + ' km/h', v })), (x) => {
    Object.assign(SC, { rho: 500, k: 3, v: x.v, lP: 5, veh: 0 }); $('sel-cveh').value = 0; syncC.forEach((f) => f()); updateClothoid();
  });
  const clearW = presets('w-presets', [[20, 3.7], [30, 8.4], [40, 13.7]].map(([v, lP]) => ({ label: 'v = ' + v + ' m/s · lP = ' + fmt(lP, 1) + ' m', v, lP })), (x) => {
    Object.assign(SW, { wy: 10, v: x.v, dp: M.DP_FROM_FRONT, lP: x.lP, veh: 0 }); $('sel-wveh').value = 0; syncW.forEach((f) => f()); updateWind();
  });
  const FP = [
    { label: 'KA 125 · RL 18 (base)', o: {} }, { label: 'KA 125 · RL 0', o: { RL: 0 } }, { label: 'KA 0 · RL 0', o: { KA: 0, RL: 0 } },
    { label: 'v = 15 m/s', o: { v: 15 } }, { label: 'v = 25 m/s', o: { v: 25 } },
    { label: 'JL = 0.0675 kg m²', o: { JL: 0.0675 } }, { label: 'JL = 0.030 kg m²', o: { JL: 0.03 } },
    { label: 'nV = 0.03 m', o: { nV: 0.03 } }, { label: 'nV = 0.09 m', o: { nV: 0.09 } }
  ];
  const clearF = presets('f-presets', FP, (x) => { Object.assign(SF, FREE0, x.o); syncF.forEach((f) => f()); setForm(SF.form); updateFree(); });

  /* ---------- sliders ---------- */
  const syncI = [
    V.slider('in-ilP', SI, 'lP', (x) => fmt(x, 1) + ' m', () => updateIdeal()),
    V.slider('in-iv', SI, 'v', kmh, () => updateIdeal())
  ];
  const syncC = [
    V.slider('in-crho', SC, 'rho', (x) => fmt(x, 0) + ' m', () => { clearC(); updateClothoid(); }),
    V.slider('in-ck', SC, 'k', (x) => fmt(x, 1) + '  (A = ' + fmt(SC.rho / x, 0) + ' m)', () => { clearC(); updateClothoid(); }),
    V.slider('in-cv', SC, 'v', kmh, () => { clearC(); updateClothoid(); }),
    V.slider('in-clP', SC, 'lP', (x) => fmt(x, 1) + ' m', () => { clearC(); updateClothoid(); })
  ];
  const syncW = [
    V.slider('in-wwy', SW, 'wy', (x) => fmt(x, 1) + ' m/s', () => { clearW(); updateWind(); }),
    V.slider('in-wv', SW, 'v', kmh, () => { clearW(); updateWind(); }),
    V.slider('in-wdp', SW, 'dp', (x) => fmt(x, 3) + ' m', () => { clearW(); updateWind(); }),
    V.slider('in-wlP', SW, 'lP', (x) => fmt(x, 1) + ' m', () => { clearW(); updateWind(); })
  ];
  const syncF = [
    V.slider('in-fKA', SF, 'KA', (x) => fmt(x, 0) + ' N m s/rad', () => { clearF(); updateFree(); }),
    V.slider('in-fRL', SF, 'RL', (x) => fmt(x, 0) + ' N m · ±' + fmt(M.stickBand(P1, x) * D, 2) + '°', () => { clearF(); updateFree(); }),
    V.slider('in-fJL', SF, 'JL', (x) => fmt(x, 4) + ' kg m²', () => { clearF(); updateFree(); }),
    V.slider('in-fv', SF, 'v', (x) => kmh(x) + ' · ÿ ' + fmt(x * x / SF.rho, 2) + ' m/s²', () => { clearF(); syncF[4](); updateFree(); }),
    V.slider('in-frho', SF, 'rho', (x) => fmt(x, 1) + ' m', () => { clearF(); syncF[3](); updateFree(); }),
    V.slider('in-fnV', SF, 'nV', (x) => fmt(x, 3) + ' m', () => { clearF(); updateFree(); })
  ];
  $('sel-iveh').addEventListener('change', (e) => { SI.veh = Number(e.target.value); updateIdeal(); });
  $('sel-cveh').addEventListener('change', (e) => { SC.veh = Number(e.target.value); clearC(); updateClothoid(); });
  $('sel-wveh').addEventListener('change', (e) => { SW.veh = Number(e.target.value); clearW(); updateWind(); });
  function setForm(f) { SF.form = f; $('btn-cons').classList.toggle('active', f === 'consistent'); $('btn-print').classList.toggle('active', f === 'printed'); }
  $('btn-cons').addEventListener('click', () => { setForm('consistent'); updateFree(); });
  $('btn-print').addEventListener('click', () => { setForm('printed'); clearF(); updateFree(); });

  /* ================= 1 · ideal driver ================= */
  function updateIdeal() {
    const p = VEH[SI.veh].p, d = M.derive(p), m = M.idealModes(p, SI.lP, SI.v);
    V.verdict('v-nu', 'info', fmt(m.f0, 2) + ' Hz', 'lP = ' + fmt(SI.lP, 1) + ' m · Jz + m lV(lV+lP) = ' + fmt(m.Jeff, 0) + ' kg m²');
    V.verdict('v-D', 'info', fmt(m.D, 2), 'Did = 1 at v = ' + fmt(m.vAperiodic, 1) + ' m/s');
    V.verdict('v-fd', m.D < 1 ? 'warn' : 'pass', m.D < 1 ? fmt(m.fd, 2) + ' Hz' : 'NONE',
      m.D < 1 ? 'oscillates, period ' + fmt(1 / m.fd, 2) + ' s' : 'creeps back without overshoot at this speed');
    $('tbl-iveh').innerHTML = [
      ['Mass m', fmt(p.m, 0) + ' kg'], ['Wheelbase l · lV · lH', `${fmt(p.l, 2)} · ${fmt(d.lV, 2)} · ${fmt(d.lH, 2)} m`],
      ['Yaw inertia Jz', fmt(d.Jz, 0) + ' kg m²'], ['cαV · cαH', `${fmt(p.cV / 1000, 1)} · ${fmt(p.cH / 1000, 1)} kN/rad`],
      ['Trail nV · column CL', `${fmt(p.nV, 3)} m · ${fmt(p.CL / 1000, 1)} kN m/rad`], ['c′αV with compliance', fmt(d.cVp / 1000, 2) + ' kN/rad'],
      ['Steering ratio iL', fmt(p.iL, 1)], [d.vch2 > 0 ? 'Characteristic speed vch' : 'Critical speed vcrit', fmt(d.vch2 > 0 ? d.vch : d.vcrit, 1) + ' m/s']
    ].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('');
    drawCar(); drawModes();
  }
  function drawCar() {
    const c = V.setup($('fig-car')); if (!c) return;
    const { g, w, h, C } = c, p = VEH[SI.veh].p, d = M.derive(p), lP = SI.lP, cc = d.lV + lP;
    const xmin = -d.lH - 1.4, xmax = cc + 2.2, s = Math.min((w - 40) / (xmax - xmin), (h - 120) / 3.2);
    const X = (x) => 20 + (x - xmin) * s, Y = (y) => h * 0.5 - y * s;
    // schematic path: circle through CG and P
    const R = 2.4 * Math.max(cc, 4), k = Math.sqrt(R * R - cc * cc / 4);
    const py = (x) => -k + Math.sqrt(Math.max(0, R * R - (x - cc / 2) * (x - cc / 2)));
    g.strokeStyle = C.accent; g.lineWidth = 2; g.setLineDash([8, 5]); g.beginPath();
    for (let x = xmin; x <= xmax + 1e-9; x += (xmax - xmin) / 200) { const X0 = X(x), Y0 = Y(py(x)); x === xmin ? g.moveTo(X0, Y0) : g.lineTo(X0, Y0); }
    g.stroke(); g.setLineDash([]);
    // body and wheels
    g.fillStyle = C.fill; g.strokeStyle = C.ink; g.lineWidth = 1.6;
    const bx0 = X(-d.lH - 1.0), bx1 = X(d.lV + 1.0), bw = 1.75 * s;
    g.fillRect(bx0, Y(0) - bw / 2, bx1 - bx0, bw); g.strokeRect(bx0, Y(0) - bw / 2, bx1 - bx0, bw);
    const wheel = (x, y, a) => {
      g.save(); g.translate(X(x), Y(y)); g.rotate(-a); g.fillStyle = C.ink; g.fillRect(-0.32 * s, -0.11 * s, 0.64 * s, 0.22 * s); g.restore();
    };
    const tw = 0.75;
    wheel(-d.lH, tw, 0); wheel(-d.lH, -tw, 0);
    const steer = -Math.atan(p.l / R) * 1.4;
    wheel(d.lV, tw, steer); wheel(d.lV, -tw, steer);
    // CG and P
    g.fillStyle = C.ink; g.beginPath(); g.arc(X(0), Y(0), 4, 0, 2 * Math.PI); g.fill();
    g.strokeStyle = C.soft; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(d.lV + 1.0), Y(0)); g.lineTo(X(cc), Y(0)); g.stroke(); g.setLineDash([]);
    g.fillStyle = C.accent; g.beginPath(); g.arc(X(cc), Y(0), 5.5, 0, 2 * Math.PI); g.fill();
    // course angle of P: tangent of the path at P
    const slope = -(cc / 2) / k, ang = Math.atan(slope), Lt = Math.max(2.2, (xmax - xmin) * 0.12);
    V.arrow(g, X(cc), Y(0), X(cc + Lt * Math.cos(ang)), Y(Lt * Math.sin(ang)), C.accent, 1.8);
    V.tag(g, C, 'P · course θP', X(cc) + 8, Y(0) - 16, C.accent, 'left');
    V.tag(g, C, 'CG', X(0), Y(0) - bw / 2 - 12, C.ink, 'center');
    V.tag(g, C, 'desired path', X(xmin + 0.3), Y(py(xmin + 0.3)) - 12, C.accent, 'left', 10);
    // dimension line
    const yd = Y(0) + bw / 2 + 30;
    const dim = (x0, x1, label) => {
      if (x1 - x0 < 1e-6) return;
      g.strokeStyle = C.soft; g.lineWidth = 1;
      g.beginPath(); g.moveTo(X(x0), yd - 6); g.lineTo(X(x0), yd + 6); g.moveTo(X(x1), yd - 6); g.lineTo(X(x1), yd + 6); g.stroke();
      const px = X(x1) - X(x0);
      if (px > 18) { V.arrow(g, (X(x0) + X(x1)) / 2, yd, X(x0) + 1, yd, C.soft, 1, 5); V.arrow(g, (X(x0) + X(x1)) / 2, yd, X(x1) - 1, yd, C.soft, 1, 5); }
      g.font = V.font(10); g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = C.soft;
      const txt = g.measureText(label[1]).width <= px - 4 ? label[1] : label[0];
      g.fillText(txt, (X(x0) + X(x1)) / 2, yd + 8);
    };
    dim(-d.lH, 0, ['lH', 'lH ' + fmt(d.lH, 2)]); dim(0, d.lV, ['lV', 'lV ' + fmt(d.lV, 2)]); dim(d.lV, cc, ['lP', 'lP ' + fmt(lP, 1) + ' m']);
    g.font = V.font(10); g.fillStyle = C.dim; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.fillText('travel →  v = ' + fmt(SI.v * 3.6, 0) + ' km/h', w - 10, h - 10);
  }
  function drawModes() {
    const c = V.setup($('fig-modes'), false); if (!c) return;
    const { w, h, C } = c, p = VEH[SI.veh].p, vs = [];
    for (let v = 2; v <= 50.001; v += 0.25) vs.push(v);
    const curves = [[0, C.cyan], [5, C.emerald], [10, C.ochre]].map(([lP, col]) => ({ lP, col }));
    const fdS = [], DS = [];
    for (const cv of curves) {
      fdS.push({ pts: vs.map((v) => [v, M.idealModes(p, cv.lP, v).fd]), color: cv.col, width: 1.2, dash: [5, 3], label: 'lP = ' + cv.lP + ' m' });
      DS.push({ pts: vs.map((v) => [v, M.idealModes(p, cv.lP, v).D]), color: cv.col, width: 1.2, dash: [5, 3], label: 'lP = ' + cv.lP + ' m' });
    }
    const me = M.idealModes(p, SI.lP, SI.v);
    fdS.push({ pts: vs.map((v) => [v, M.idealModes(p, SI.lP, v).f0]), color: C.accent, width: 1, dash: [2, 3], label: 'undamped νid/2π' });
    fdS.push({ pts: vs.map((v) => [v, M.idealModes(p, SI.lP, v).fd]), color: C.accent, width: 2.4, label: 'your lP = ' + fmt(SI.lP, 1) + ' m', marks: [[SI.v, me.fd]] });
    DS.push({ pts: vs.map((v) => [v, M.idealModes(p, SI.lP, v).D]), color: C.accent, width: 2.4, label: 'your lP = ' + fmt(SI.lP, 1) + ' m', marks: [[SI.v, Math.min(me.D, 3)]] });
    const hh = (h - 6) / 2, vl = [{ x: SI.v, color: C.accent, dash: [2, 3] }];
    V.chart(c, { x: 0, y: 0, w, h: hh }, { x: [2, 50], y: V.range(fdS.map((s) => s.pts), { zero: true }), title: 'a · damped frequency of the remaining yaw motion', ylabel: 'Hz', series: fdS, vlines: vl, legendBottom: true });
    V.chart(c, { x: 0, y: hh + 6, w, h: hh }, { x: [2, 50], y: [0, 3], title: 'b · damping ratio Did', xlabel: 'v [m/s]', series: DS, vlines: vl,
      hlines: [{ y: 1, color: C.warn, label: 'Did = 1 · below: no overshoot' }] });
  }

  /* ================= 2 · clothoid ================= */
  function updateClothoid() {
    const p = VEH[SC.veh].p, A = SC.rho / SC.k, sc = A * A / SC.rho;
    const T = Math.min(60, Math.max(4, 2.2 * sc / SC.v + 1.5));
    cl = M.simClothoid(p, { v: SC.v, lP: SC.lP, rho: SC.rho, A, T });
    cl.p = p; cl.sc = sc; cl.T = T;
    const e = M.extremes(cl.t, cl.dL), st = M.steadyDeltaL(p, SC.v, SC.rho), ea = M.extremes(cl.t, cl.ay);
    V.verdict('v-cpeak', 'info', fmt(e.max * D, 1) + '°', 'at t = ' + fmt(e.tmax, 2) + ' s · clothoid ends at ' + fmt(sc / SC.v, 2) + ' s');
    V.verdict('v-cstat', 'info', fmt(st * D, 1) + '°', 'iL l/ρ (1 + v²/vch²) · model at the end ' + fmt(last(cl.dL) * D, 1) + '°');
    const ov = (e.max / st - 1) * 100;
    V.verdict('v-cover', ov > 10 ? 'warn' : 'pass', ov > 0.5 ? fmt(ov, 0) + ' %' : 'NONE', 'peak over steady steering-wheel angle');
    V.verdict('v-cay', 'info', fmt(ea.max, 2) + ' m/s²', 'steady v²/ρ = ' + fmt(SC.v * SC.v / SC.rho, 2) + ' m/s²');
    drawCTop(); drawCTime();
  }
  function drawCTop() {
    const c = V.setup($('fig-ctop')); if (!c || !cl) return;
    const { g, w, h, C } = c, d = M.derive(cl.p);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < cl.t.length; i++) { x0 = Math.min(x0, cl.xP[i], cl.xS[i]); x1 = Math.max(x1, cl.xP[i], cl.xS[i]); y0 = Math.min(y0, cl.yP[i], cl.yS[i]); y1 = Math.max(y1, cl.yP[i], cl.yS[i]); }
    x0 -= 4; x1 += 4; y0 -= 3; y1 += 3;
    const s = Math.min((w - 40) / (x1 - x0), (h - 40) / (y1 - y0));
    const ox = 20 + ((w - 40) - (x1 - x0) * s) / 2, oy = h - 20 - ((h - 40) - (y1 - y0) * s) / 2;
    const X = (x) => ox + (x - x0) * s, Y = (y) => oy - (y - y0) * s;
    $('o-cscale').textContent = 'to scale · grid 24 px = ' + V.sig(24 / s, 2) + ' m';
    const iEnd = cl.t.findIndex((t) => t >= cl.sc / SC.v);
    const i0 = cl.t.findIndex((t) => t >= 0);
    const seg = (a, b, col, lw, dash, xs, ys) => {
      if (b <= a) return;
      g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(dash || []); g.beginPath();
      for (let i = a; i <= b; i++) { const X0 = X(xs[i]), Y0 = Y(ys[i]); i === a ? g.moveTo(X0, Y0) : g.lineTo(X0, Y0); }
      g.stroke(); g.setLineDash([]);
    };
    const n = cl.t.length - 1, ie = iEnd < 0 ? n : iEnd;
    seg(0, i0, C.soft, 2, null, cl.xP, cl.yP); seg(i0, ie, C.emerald, 3, null, cl.xP, cl.yP); seg(ie, n, C.accent, 2, null, cl.xP, cl.yP);
    seg(0, n, C.ochre, 1.4, [5, 3], cl.xS, cl.yS);
    // cars
    const every = Math.max(0.5, cl.T / 14);
    g.strokeStyle = C.soft; g.lineWidth = 1.2;
    for (let tt = 0; tt <= cl.T; tt += every) {
      const i = cl.t.findIndex((t) => t >= tt); if (i < 0) break;
      g.save(); g.translate(X(cl.xS[i]), Y(cl.yS[i])); g.rotate(-cl.psi[i]);
      const L0 = (d.lH + 1) * s, L1 = (d.lV + 1) * s, bw = Math.max(3, 1.75 * s);
      g.strokeRect(-L0, -bw / 2, L0 + L1, bw);
      g.restore();
    }
    const mark = (i, label) => { if (i < 0) return; g.fillStyle = C.accent; g.beginPath(); g.arc(X(cl.xP[i]), Y(cl.yP[i]), 4, 0, 2 * Math.PI); g.fill(); V.tag(g, C, label, X(cl.xP[i]), Y(cl.yP[i]) + 16, C.accent, 'center', 10); };
    mark(i0, 'clothoid starts'); if (iEnd > 0) mark(iEnd, 'arc ρ = ' + fmt(SC.rho, 0) + ' m');
    g.font = V.font(10); g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillStyle = C.soft; g.fillText('— path of P: straight', 12, 10); g.fillStyle = C.emerald; g.fillText('— clothoid, curvature rising', 12, 24);
    g.fillStyle = C.accent; g.fillText('— arc', 12, 38); g.fillStyle = C.ochre; g.fillText('- - path of the CG (cuts the bend)', 12, 52);
  }
  function drawCTime() {
    const c = V.setup($('fig-ctime'), false); if (!c || !cl) return;
    const { w, h, C } = c, gap = 6, hh = (h - 3 * gap) / 4, x = [cl.t[0], cl.T], v = SC.v, rho = SC.rho;
    const vl = [{ x: 0, color: C.dim, label: 'clothoid' }, { x: cl.sc / v, color: C.accent, label: 'arc' }];
    const panel = (i, arr, k, title, unit, steady, col, xl) => {
      const s = [{ pts: ser(cl.t, arr, k), color: col }];
      V.chart(c, { x: 0, y: i * (hh + gap), w, h: hh }, { x, y: V.range([s[0].pts, [[0, steady]]], { zero: true }), title, ylabel: unit, xlabel: xl, series: s, vlines: vl,
        hlines: steady !== null ? [{ y: steady, color: C.soft, dash: [6, 4] }] : [] });
    };
    const st = M.steadyDeltaL(cl.p, v, rho) * D, stb = last(cl.beta) * D;
    panel(0, cl.dL, D, 'a · steering-wheel angle δL', '°', st, C.accent);
    panel(1, cl.r, D, 'b · yaw rate ψ̇', '°/s', v / rho * D, C.ochre);
    panel(2, cl.beta, D, 'c · side-slip angle β at the CG', '°', stb, C.emerald);
    panel(3, cl.ay, 1, 'd · lateral acceleration ÿ', 'm/s²', v * v / rho, C.cyan, 't [s]');
  }

  /* ================= 3 · crosswind ================= */
  function updateWind() {
    const p = VEH[SW.veh].p, d = M.derive(p), eSP = d.lV - SW.dp;
    wi = M.simCrossIdeal(p, { v: SW.v, wy: SW.wy, lP: SW.lP, eSP });
    wf = M.simCrossFixed(p, { v: SW.v, wy: SW.wy, eSP });
    const coef = M.crosswindCoef(p, eSP), stat = p.iL * coef * SW.v * SW.wy;
    const dl = last(wi.dL) * D;
    V.verdict('v-wstat', 'info', sgn(dl, 1) + '°', 'eq. 22.58: ' + fmt(stat * D, 2) + '° · ' +
      (Math.abs(dl) < 0.05 ? 'no steering needed' : dl < 0 ? 'steer to the right, into the wind' : 'steer to the left, with the wind'));
    const ey = M.extremes(wi.t, wi.ySP.map(Math.abs));
    V.verdict('v-wy', 'info', fmt(Math.abs(last(wi.ySP)) * 1000, 0) + ' mm', 'peak ' + fmt(ey.max * 1000, 0) + ' mm at ' + fmt(ey.tmax, 2) + ' s');
    const t1 = M.crossTime(wf.t, wf.ySP.map(Math.abs), 1);
    V.verdict('v-wedge', isFinite(t1) ? (t1 < 1.5 ? 'fail' : 'warn') : 'pass', isFinite(t1) ? fmt(t1, 2) + ' s' : '> 4 s',
      isFinite(t1) ? 'until the CG is 1 m off course, steering wheel held still' : 'CG stays within 1 m for 4 s');
    const rs = M.crossFixedYawStat(p, SW.v, SW.wy, eSP), er = M.extremes(wf.t, wf.r.map(Math.abs));
    V.verdict('v-wr', 'info', fmt(rs, 3) + ' 1/s', fmt(rs * D, 2) + ' °/s · peak ' + fmt(er.max, 3) + ' 1/s at ' + fmt(er.tmax, 2) + ' s');
    const n = M.neutralESP(p);
    $('o-wneutral').textContent = 'With DP at ' + fmt(d.lV - n, 3) + ' m behind the front axle (eq. 22.59, ' + VEH[SW.veh].name +
      ') the car needs no steering in steady side wind. DP further forward: steer into the wind; further back: steer with it.';
    renderT225();
    drawWind();
  }
  function renderT225() {
    const book = [3.71, 2.86, 6.27, 2.94, 5.63, 4.25, 3.22];
    const vw = SW.v * SW.wy;
    $('tbl-225').innerHTML = '<tr><th>Vehicle</th><td>−δ*L/(v wy) ×10⁻⁵</td><td>book (DP 0.625 m)</td><td>δL with iL = 19</td><td>δL with iL Tab. 22.4</td><td>DP neutral</td></tr>' +
      VEH.map((veh, i) => {
        const q = veh.p, dq = M.derive(q), k = M.crosswindCoef(q, dq.lV - SW.dp);
        const cur = i === SW.veh ? ' style="color:var(--accent)"' : '';
        return `<tr><th${cur}>${veh.name} · ${veh.title}</th><td>${fmt(-k * 1e5, 2)}</td><td>${i < 7 ? fmt(book[i], 2) : '—'}</td>` +
          `<td>${fmt(k * 19 * vw * D, 1)}°</td><td>${veh.iL22 ? fmt(k * veh.iL22 * vw * D, 1) + '°' : '—'}</td><td>${fmt(dq.lV - M.neutralESP(q), 2)} m</td></tr>`;
      }).join('');
    $('o-225note').textContent = 'Steering-wheel angles at v = ' + fmt(SW.v, 1) + ' m/s, wy = ' + fmt(SW.wy, 1) + ' m/s, DP ' + fmt(SW.dp, 3) +
      ' m behind the front axle. The book column holds Tab. 22.5 (30 m/s, 10 m/s, 0.625 m). Vehicle 8 is not in the table.';
  }
  function drawWind() {
    const c = V.setup($('fig-wind'), false); if (!c || !wi) return;
    const { w, h, C } = c, gap = 6, hh = (h - 3 * gap) / 4, x = [-0.2, 4];
    const vl = [{ x: 0, color: C.dim, label: 'wind' }, { x: M.CAR_LENGTH / SW.v, color: C.dim, dash: [2, 3] }];
    const p1 = [{ pts: ser(wi.t, wi.dL, D), color: C.accent, label: 'ideal driver δL' }];
    V.chart(c, { x: 0, y: 0, w, h: hh }, { x, y: V.range([p1[0].pts], { zero: true }), title: 'a · ideal driver: steering-wheel angle', ylabel: '°', series: p1, vlines: vl, legend: false });
    const p2 = [{ pts: ser(wi.t, wi.ySP), color: C.accent }];
    V.chart(c, { x: 0, y: hh + gap, w, h: hh }, { x, y: V.range([p2[0].pts], { zero: true }), title: 'b · ideal driver: lateral offset of the CG', ylabel: 'm', series: p2, vlines: vl });
    const p3 = [{ pts: ser(wf.t, wf.r), color: C.ochre }];
    V.chart(c, { x: 0, y: 2 * (hh + gap), w, h: hh }, { x, y: V.range([p3[0].pts], { zero: true }), title: 'c · fixed control: yaw rate ψ̇', ylabel: '1/s', series: p3, vlines: vl });
    const p4 = [{ pts: ser(wf.t, wf.ySP), color: C.ochre }];
    const yMin = Math.min(...wf.ySP), yMax = Math.max(...wf.ySP);
    const side = -yMin > yMax ? -1 : 1;                     // lane edge on the side the car drifts to
    const hi = Math.min(6, Math.max(side > 0 ? 1.3 : 0.15, yMax * 1.05)), lo = Math.max(-6, Math.min(side < 0 ? -1.3 : -0.15, yMin * 1.05));
    V.chart(c, { x: 0, y: 3 * (hh + gap), w, h: hh }, { x, y: [lo, hi], title: 'd · fixed control: lateral offset of the CG', ylabel: 'm', xlabel: 't [s]',
      series: p4, vlines: vl, hlines: [{ y: side, color: C.fail, label: (side > 0 ? '' : '−') + '1 m · lane edge' }] });
  }

  /* ================= 4 · hands off ================= */
  let freeTimer = 0;
  function updateFree() {
    clearTimeout(freeTimer);
    freeTimer = setTimeout(() => {
      const p = Object.assign({}, P1, { nV: SF.nV });
      fr = M.simFree(p, { KA: SF.KA, RL: SF.RL, JL: SF.JL, v: SF.v, rho: SF.rho, form: SF.form });
      fr.p = p;
      const band = M.stickBand(p, SF.RL) * D, end = last(fr.dL), dr = M.dipAndRebound(fr.t, fr.dL, 2);
      const diverged = !isFinite(end) || fr.dL.some((x) => Math.abs(x) > 720);
      V.verdict('v-fstart', 'info', fmt(fr.dL[0], 1) + '°', 'ρ = ' + fmt(fr.s0.rho, 0) + ' m · ÿ = ' + fmt(SF.v * SF.v / SF.rho, 2) + ' m/s²');
      V.verdict('v-fdip', 'info', fmt(dr.dip, 1) + '°', 'at t = ' + fmt(dr.tdip, 2) + ' s · straightening torque of the tyres');
      const reb = dr.rebound > 0.5;
      V.verdict('v-freb', reb ? 'warn' : 'pass', reb ? sgn(dr.rebound, 1) + '°' : 'NONE', reb ? 'at t = ' + fmt(dr.treb, 2) + ' s · overshoot through zero' : 'no swing through zero');
      if (diverged) V.verdict('v-fend', 'fail', 'DIVERGES', 'the free system is unstable with these values');
      else {
        const inside = Math.abs(end) <= band + 0.05, stuck = last(fr.stuck);
        V.verdict('v-fend', inside ? 'pass' : 'warn', fmt(end, 1) + '°',
          (stuck ? 'wheel sticks' : 'still moving') + (inside ? ' inside' : ' outside') + ' the ±' + fmt(band, 2) + '° stick zone of eq. 22.55');
      }
      drawFree(); drawFPath();
    }, 40);
  }
  function drawFree() {
    const c = V.setup($('fig-free'), false); if (!c || !fr) return;
    const { w, h, C } = c, gap = 6, hh = (h - 2 * gap) / 3, x = [0, 10];
    const band = M.stickBand(fr.p, SF.RL) * D, vl = [{ x: 2, color: C.accent, dash: [2, 3], label: 'hands off' }];
    const lim = (a) => a.map((v) => Math.max(-400, Math.min(400, v)));
    const s1 = [{ pts: ser(fr.t, lim(fr.dL)), color: C.accent, label: 'steering wheel δL' }, { pts: ser(fr.t, lim(fr.dV.map((v) => v * fr.p.iL))), color: C.soft, width: 1, dash: [4, 3], label: 'front wheels iL δV' }];
    V.chart(c, { x: 0, y: 0, w, h: hh }, { x, y: V.range(s1.map((s) => s.pts), { zero: true }), title: 'a · steering-wheel angle', ylabel: '°', series: s1, vlines: vl,
      bands: [{ y0: -band, y1: band, color: C.okBg }] });
    const s2 = [{ pts: ser(fr.t, lim(fr.r.map((r) => r * D))), color: C.ochre }];
    V.chart(c, { x: 0, y: hh + gap, w, h: hh }, { x, y: V.range([s2[0].pts, [[0, fr.s0.r * D * 1.3]]], { zero: true }), title: 'b · yaw rate ψ̇', ylabel: '°/s', series: s2, vlines: vl,
      hlines: [{ y: fr.s0.r * D, color: C.soft, label: 'on the circle' }] });
    const s3 = [{ pts: ser(fr.t, fr.ay.map((a) => Math.max(-30, Math.min(30, a)))), color: C.cyan }];
    V.chart(c, { x: 0, y: 2 * (hh + gap), w, h: hh }, { x, y: V.range([s3[0].pts], { zero: true }), title: 'c · lateral acceleration ÿ', ylabel: 'm/s²', xlabel: 't [s]', series: s3, vlines: vl });
  }
  function drawFPath() {
    const c = V.setup($('fig-fpath')); if (!c || !fr) return;
    const { g, w, h, C } = c, rho = fr.s0.rho, b0 = fr.s0.b, v = SF.v;
    const cx = -rho * Math.sin(b0), cy = rho * Math.cos(b0), a0 = Math.atan2(-cy, -cx);
    const circ = []; for (let s = 0; s <= v * 10; s += 1) circ.push([cx + rho * Math.cos(a0 + s / rho), cy + rho * Math.sin(a0 + s / rho)]);
    const pts = fr.x.map((x, i) => [x, fr.y[i]]).filter((q) => isFinite(q[0]) && isFinite(q[1]) && Math.abs(q[0]) < 5000 && Math.abs(q[1]) < 5000);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of pts.concat(circ)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    x0 -= 8; x1 += 8; y0 -= 8; y1 += 8;
    const s = Math.min((w - 40) / (x1 - x0), (h - 40) / (y1 - y0));
    const ox = 20 + ((w - 40) - (x1 - x0) * s) / 2, oy = h - 20 - ((h - 40) - (y1 - y0) * s) / 2;
    const X = (x) => ox + (x - x0) * s, Y = (y) => oy - (y - y0) * s;
    g.strokeStyle = C.soft; g.lineWidth = 1.4; g.setLineDash([6, 4]); g.beginPath();
    circ.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); g.setLineDash([]);
    g.strokeStyle = C.accent; g.lineWidth = 2.2; g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke();
    for (let k = 0; k <= 10; k++) {
      const i = Math.round(k / 0.01); if (i >= fr.x.length || !isFinite(fr.x[i])) break;
      g.fillStyle = k === 2 ? C.warn : C.accent; g.beginPath(); g.arc(X(fr.x[i]), Y(fr.y[i]), k === 2 ? 5 : 3, 0, 2 * Math.PI); g.fill();
      if (k === 0 || k === 2 || k === 10) V.tag(g, C, k === 2 ? 'hands off' : k + ' s', X(fr.x[i]) + 8, Y(fr.y[i]) - 12, k === 2 ? C.warn : C.soft, 'left', 10);
    }
    const iE = Math.min(fr.x.length - 1, 1000), dev = Math.hypot(fr.x[iE] - cx, fr.y[iE] - cy) - rho;
    g.font = V.font(10); g.fillStyle = C.dim; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    if (isFinite(dev)) g.fillText('after 10 s: ' + fmt(dev, 1) + ' m outside the circle · grid 24 px = ' + V.sig(24 / s, 2) + ' m', w - 10, h - 10);
  }

  /* ---------- checks table ---------- */
  function renderChecks() {
    const rows = window.PathFollowingChecks.run(M);
    const minus = (s) => String(s).replace(/-(?=\d)/g, '−');
    $('tbl-checks').innerHTML = '<tr><th>Check</th><td>Book</td><td>Model</td><td>Result</td></tr>' + rows.map((r) =>
      `<tr><th>${r.name}</th><td>${minus(r.book)}</td><td>${minus(r.model)}</td><td>${r.kind === 'deviation'
        ? '<span class="chip warn">deviation</span>' : r.ok ? '<span class="chip ok">pass</span>' : '<span class="chip fail">fail</span>'}</td></tr>`).join('');
  }

  const draw = {
    ideal: () => { drawCar(); drawModes(); }, clothoid: () => { drawCTop(); drawCTime(); },
    wind: () => drawWind(), free: () => { drawFree(); drawFPath(); },
    model: () => { if (!$('tbl-checks').innerHTML) { $('tbl-checks').innerHTML = '<tr><th>Running the checks …</th></tr>'; setTimeout(renderChecks, 30); } }
  };
  V.tabs((name) => draw[name] && draw[name]());
  V.onResize(() => { const a = document.querySelector('.view.active'); const n = a && a.id.slice(5); if (draw[n] && n !== 'model') draw[n](); });
  [syncI, syncC, syncW, syncF].forEach((l) => l.forEach((f) => f()));
  updateIdeal(); updateClothoid(); updateWind(); updateFree();
  const act = document.querySelector('.view.active');
  if (act && act.id === 'view-model') draw.model();
})();
