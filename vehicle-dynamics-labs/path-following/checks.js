/* Lab 19 · checks against the book. Used by tests/verify.mjs and by the "Model & checks" tab.
   kind 'check' must pass; kind 'deviation' records a known difference (shown, not failed). */
(function (root) {
  'use strict';
  function run(M) {
    const out = [], D = M.R2D;
    const add = (kind, name, book, model, ok) => out.push({ kind, name, book, model, ok: !!ok });
    const near = (a, b, rel) => Math.abs(a - b) <= Math.abs(b) * rel;
    const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);
    const p = M.VEHICLES[0].p, d = M.derive(p);

    /* Tab. 22.5 · eq. 22.58 */
    const book225 = [3.71, 2.86, 6.27, 2.94, 5.63, 4.25, 3.22], dl19 = [12, 9, 20, 10, 18, 14, 11], dl224 = [12, 9, 20, 13, 11, 21, 8];
    const k = M.VEHICLES.slice(0, 7).map((v) => -M.crosswindCoef(v.p, M.derive(v.p).lV - M.DP_FROM_FRONT) * 1e5);
    add('check', 'Tab. 22.5: δ*L/(v wy) for vehicles 1–7 (eq. 22.58), ×10⁻⁵ rad s²/m²', book225.join(' · '),
      k.map(f2).join(' · '), k.every((x, i) => Math.abs(x - book225[i]) <= 0.006));
    const a19 = k.map((x) => x * 1e-5 * 19 * 300 * D), a224 = k.map((x, i) => x * 1e-5 * M.VEHICLES[i].iL22 * 300 * D);
    add('check', 'Tab. 22.5: δL at v = 30 m/s, wy = 10 m/s with iL = 19', dl19.join(' · ') + '°', a19.map((x) => x.toFixed(0)).join(' · ') + '°',
      a19.every((x, i) => Math.abs(x - dl19[i]) <= 0.5));
    add('check', 'Tab. 22.5: same with the steering ratios of Tab. 22.4', dl224.join(' · ') + '°', a224.map((x) => x.toFixed(0)).join(' · ') + '°',
      a224.every((x, i) => Math.abs(x - dl224[i]) <= 0.5));

    /* Fig. 22.23 · ideal driver eigenfrequency */
    const m0 = M.idealModes(p, 0, 20), m5 = M.idealModes(p, 5, 20), m10 = M.idealModes(p, 10, 20);
    add('check', 'Fig. 22.23: undamped νid/2π for lP = 0 · 5 · 10 m (eq. 22.44)', '≈ 1.05 · 0.59 · 0.45 Hz',
      `${f2(m0.f0)} · ${f2(m5.f0)} · ${f2(m10.f0)} Hz`, near(m0.f0, 1.05, 0.04) && near(m5.f0, 0.59, 0.04) && near(m10.f0, 0.45, 0.04));
    add('check', 'Fig. 22.23: damped frequency reaches zero (D = 1) for lP = 0 · 5 m', '≈ 8.2 · 13.9 m/s',
      `${f1(m0.vAperiodic)} · ${f1(m5.vAperiodic)} m/s`, near(m0.vAperiodic, 8.2, 0.04) && near(m5.vAperiodic, 13.9, 0.04));

    /* Fig. 22.25 · clothoid A = rho/3, rho = 500 m, lP = 5 m */
    const cl = (v, T) => M.simClothoid(p, { v, lP: 5, rho: 500, A: 500 / 3, T });
    const c50 = cl(50, 4), c30 = cl(30, 5), c10 = cl(10, 8);
    const ex = (r, a) => M.extremes(r.t, a), last = (a) => a[a.length - 1];
    const e50 = ex(c50, c50.dL);
    add('check', 'Fig. 22.25 (v = 50 m/s): steering-wheel peak at the end of the clothoid, then steady', '≈ 25° at 1.1 s → 22°',
      `${f1(e50.max * D)}° at ${f2(e50.tmax)} s → ${f1(last(c50.dL) * D)}°`, near(e50.max * D, 25, 0.08) && Math.abs(e50.tmax - 1.1) < 0.15 && near(last(c50.dL) * D, 22, 0.05));
    add('check', 'Fig. 22.25 (v = 50 m/s): yaw rate peak → steady', '≈ 8.7 → 5.7 °/s',
      `${f1(ex(c50, c50.r).max * D)} → ${f1(last(c50.r) * D)} °/s`, near(ex(c50, c50.r).max * D, 8.7, 0.1) && near(last(c50.r) * D, 5.7, 0.04));
    add('check', 'Fig. 22.25 (v = 50 m/s): side-slip angle minimum → steady', '≈ −3.1 → −2.7°',
      `${f1(ex(c50, c50.beta).min * D)} → ${f1(last(c50.beta) * D)}°`, near(ex(c50, c50.beta).min * D, -3.1, 0.1) && near(last(c50.beta) * D, -2.7, 0.05));
    add('check', 'Fig. 22.25 (v = 50 m/s): lateral acceleration peak → steady', '≈ 5.7 → 5.0 m/s²',
      `${f1(ex(c50, c50.ay).max)} → ${f1(last(c50.ay))} m/s²`, near(ex(c50, c50.ay).max, 5.7, 0.08) && near(last(c50.ay), 5.0, 0.03));
    add('check', 'Fig. 22.25 (v = 30 m/s): steering-wheel peak → steady', '≈ 12.3 → 11.5°',
      `${f1(ex(c30, c30.dL).max * D)} → ${f1(last(c30.dL) * D)}°`, near(ex(c30, c30.dL).max * D, 12.3, 0.06) && near(last(c30.dL) * D, 11.5, 0.04));
    const i6 = c10.t.findIndex((t) => t >= 6);
    add('check', 'Fig. 22.25 (v = 10 m/s): steering-wheel angle at 6 s', '≈ 6°', `${f1(c10.dL[i6] * D)}°`, near(c10.dL[i6] * D, 6, 0.06));
    add('check', 'Steady state on the arc equals iL l/ρ (1 + v²/vch²) (v = 50 m/s)', f1(M.steadyDeltaL(p, 50, 500) * D) + '°',
      f1(last(c50.dL) * D) + '°', near(last(c50.dL), M.steadyDeltaL(p, 50, 500), 0.01));

    /* Fig. 22.33 · crosswind ramp over the car length, wy = 10 m/s */
    const eSP = d.lV - M.DP_FROM_FRONT, lPs = { 20: 3.7, 30: 8.4, 40: 13.7 };
    const ci = {}, cf = {};
    for (const v of [20, 30, 40]) { ci[v] = M.simCrossIdeal(p, { v, wy: 10, lP: lPs[v], eSP }); cf[v] = M.simCrossFixed(p, { v, wy: 10, eSP }); }
    const st = (r, a) => last(r[a]);
    add('check', 'Ideal driver in steady crosswind reaches eq. 22.58 (v = 30 m/s)', f2(p.iL * M.crosswindCoef(p, eSP) * 300 * D) + '°',
      f2(st(ci[30], 'dL') * D) + '°', near(st(ci[30], 'dL'), p.iL * M.crosswindCoef(p, eSP) * 300, 0.005));
    add('check', 'Fig. 22.33b (ideal driver): steady steering-wheel angle at 20 · 30 · 40 m/s', '≈ −8 · −12 · −16.3°',
      [20, 30, 40].map((v) => f1(st(ci[v], 'dL') * D)).join(' · ') + '°',
      near(st(ci[20], 'dL') * D, -8, 0.05) && near(st(ci[30], 'dL') * D, -12, 0.05) && near(st(ci[40], 'dL') * D, -16.3, 0.05));
    add('check', 'Fig. 22.33c (ideal driver): steady lateral offset of the CG', '≈ 0.014 · 0.038 · 0.076 m',
      [20, 30, 40].map((v) => st(ci[v], 'ySP').toFixed(3)).join(' · ') + ' m',
      near(st(ci[20], 'ySP'), 0.014, 0.15) && near(st(ci[30], 'ySP'), 0.038, 0.1) && near(st(ci[40], 'ySP'), 0.076, 0.1));
    add('check', 'Fig. 22.33c (ideal driver): overshoot of the CG offset at 30 · 40 m/s', '≈ 0.043 · 0.090 m',
      `${ex(ci[30], ci[30].ySP).max.toFixed(3)} · ${ex(ci[40], ci[40].ySP).max.toFixed(3)} m`,
      near(ex(ci[30], ci[30].ySP).max, 0.043, 0.1) && near(ex(ci[40], ci[40].ySP).max, 0.090, 0.1));
    add('check', 'Fig. 22.33g (fixed control): steady yaw rate', '≈ 0.040 · 0.067 · 0.083 1/s',
      [20, 30, 40].map((v) => st(cf[v], 'r').toFixed(3)).join(' · ') + ' 1/s',
      near(st(cf[20], 'r'), 0.040, 0.06) && near(st(cf[30], 'r'), 0.067, 0.06) && near(st(cf[40], 'r'), 0.083, 0.06));
    add('check', 'Fig. 22.33g (fixed control): yaw-rate overshoot at 40 m/s', '≈ 0.107 1/s at ≈ 0.6 s',
      `${ex(cf[40], cf[40].r).max.toFixed(3)} 1/s at ${f2(ex(cf[40], cf[40].r).tmax)} s`, near(ex(cf[40], cf[40].r).max, 0.107, 0.08) && Math.abs(ex(cf[40], cf[40].r).tmax - 0.6) < 0.15);
    const t1 = [40, 30, 20].map((v) => M.crossTime(cf[v].t, cf[v].ySP, 1));
    add('check', 'p. 704 (fixed control): CG offset reaches 1 m (lane edge) at 40 m/s', '≈ 1.0 s', f2(t1[0]) + ' s', Math.abs(t1[0] - 1.0) <= 0.12);
    add('deviation', 'p. 704 and Fig. 22.33h: time to the lane edge at 30 · 20 m/s', '≈ 1.1 · 1.3 s', `${f2(t1[1])} · ${f2(t1[2])} s`,
      t1[1] > 1.25 && t1[1] < 1.4 && t1[2] > 1.7 && t1[2] < 2.0);

    /* Fig. 22.27 / 22.28 · hands off */
    const fr = (o, q = p) => M.simFree(q, o);
    const base = fr({}), dr = M.dipAndRebound(base.t, base.dL, 2);
    add('check', 'Fig. 22.27: steering-wheel angle on the 123 m circle before release (ÿ = 4 m/s², 80 km/h)', '≈ 35°', f1(base.dL[0]) + '°', near(base.dL[0], 35, 0.04));
    add('check', 'Fig. 22.27/28 (KA = 125, RL = 18): first dip and rebound after release', '≈ −45° · +19°', `${f1(dr.dip)}° · ${f1(dr.rebound)}°`,
      near(dr.dip, -45, 0.12) && near(dr.rebound, 19, 0.25));
    const rl0 = fr({ RL: 0 }), ka0 = fr({ KA: 0, RL: 0 });
    add('check', 'Fig. 22.27 (KA = 125, RL = 0): first dip runs past the −60° edge', '< −55°', f1(M.dipAndRebound(rl0.t, rl0.dL, 2).dip) + '°', M.dipAndRebound(rl0.t, rl0.dL, 2).dip < -55);
    const fKA0 = M.oscFreq(ka0.t, ka0.r, 4);
    add('check', 'Fig. 22.27 (KA = 0, RL = 0): ringing at 8–10 s, period ≈ 0.73 s', '≈ 1.4 Hz', f2(fKA0) + ' Hz', near(fKA0, 1.37, 0.1));
    add('deviation', 'p. 693 text: free oscillation without damping (KA = 0, RL = 0)', '≈ 1 Hz', f2(fKA0) + ' Hz (the figure agrees with the model)', fKA0 > 1.25 && fKA0 < 1.55);
    const v15 = fr({ v: 15, rho: 123.4 }), v25 = fr({ v: 25, rho: 123.4 });
    add('check', 'Fig. 22.28a: start angle on the same 123 m circle at 15 · 22.2 · 25 m/s', '≈ 28 · 35 · 39°',
      `${f1(v15.dL[0])} · ${f1(base.dL[0])} · ${f1(v25.dL[0])}°`, near(v15.dL[0], 28, 0.05) && near(v25.dL[0], 39, 0.05));
    const r15 = M.dipAndRebound(v15.t, v15.dL, 2), r25 = M.dipAndRebound(v25.t, v25.dL, 2);
    add('check', 'Fig. 22.28a: at 15 m/s no swing through zero; at 25 m/s dip past −60° and rebound', '15: stays < +3° · 25: < −60°, ≈ +38°',
      `15: max ${f1(M.extremes(v15.t, v15.dL, 2.3, 10).max)}° · 25: ${f1(r25.dip)}°, ${f1(r25.rebound)}°`,
      M.extremes(v15.t, v15.dL, 2.3, 10).max < 3 && r25.dip < -60 && near(r25.rebound, 38, 0.15));
    const jl1 = fr({ JL: 0.0675 }), jl2 = fr({ JL: 0.03 });
    const rj1 = M.dipAndRebound(jl1.t, jl1.dL, 2), rj2 = M.dipAndRebound(jl2.t, jl2.dL, 2);
    add('check', 'Fig. 22.28b: more steering-wheel inertia, less damping (rebound JL = 0.0675 > 0.045 > 0.030)', '≈ +36 > +19 > +8°',
      `${f1(rj1.rebound)} > ${f1(dr.rebound)} > ${f1(rj2.rebound)}°`, rj1.rebound > dr.rebound && dr.rebound > rj2.rebound && near(rj1.rebound, 36, 0.15));
    const n03 = fr({}, Object.assign({}, p, { nV: 0.03 })), n09 = fr({}, Object.assign({}, p, { nV: 0.09 }));
    const rn03 = M.dipAndRebound(n03.t, n03.dL, 2), rn09 = M.dipAndRebound(n09.t, n09.dL, 2);
    add('check', 'Fig. 22.28c: start angle and first dip for caster trail nV = 0.03 · 0.09 m', '≈ 28.6°, −20° · 42°, −58°',
      `${f1(n03.dL[0])}°, ${f1(rn03.dip)}° · ${f1(n09.dL[0])}°, ${f1(rn09.dip)}°`,
      near(n03.dL[0], 28.6, 0.04) && near(rn03.dip, -20, 0.2) && near(n09.dL[0], 42, 0.04) && near(rn09.dip, -58, 0.1));
    add('check', 'Eq. 22.55: stick band of the steering wheel for RL = 18 N m', '±2°', '±' + f2(M.stickBand(p, 18) * D) + '°', near(M.stickBand(p, 18) * D, 2, 0.03));
    add('deviation', 'Fig. 22.28a (15 m/s): residual steering-wheel angle after the hands let go', '≈ 0° at 8 s', f1(last(v15.dL)) + '°', last(v15.dL) < -2 && last(v15.dL) > -6);
    const pr = fr({ form: 'printed' }), rpr = M.dipAndRebound(pr.t, pr.dL, 2);
    const fPrinted = Math.sqrt(p.CL / (p.iL * M.FREE.JL)) / (2 * Math.PI), fCons = Math.sqrt(p.CL / (p.iL * p.iL * M.FREE.JL)) / (2 * Math.PI);
    add('deviation', 'Eq. 22.54 as printed (JL δ̈L instead of JL iL δ̈L): first dip; steering-wheel mode √(CL/(iL JL))/2π', 'Fig. 22.27: ≈ −45°',
      `${f1(rpr.dip)}°; ${f1(fPrinted)} Hz instead of ${f1(fCons)} Hz`, rpr.dip > -30 && fPrinted > 15);

    /* model properties */
    const fine = M.simFree(p, { dt: 1e-5 }), rf = M.dipAndRebound(fine.t, fine.dL, 2);
    add('check', 'Time step: free control with 10 µs vs 20 µs', '< 0.5° difference', `${f2(Math.abs(rf.dip - dr.dip))}° · ${f2(Math.abs(rf.rebound - dr.rebound))}°`,
      Math.abs(rf.dip - dr.dip) < 0.5 && Math.abs(rf.rebound - dr.rebound) < 0.5);
    const lin = M.simCrossIdeal(p, { v: 30, wy: 20, lP: 8.4, eSP });
    add('check', 'Linear: double side wind → double steering angle', '2.000×', (last(lin.dL) / st(ci[30], 'dL')).toFixed(4) + '×', Math.abs(last(lin.dL) / st(ci[30], 'dL') - 2) < 1e-6);
    return out;
  }
  const api = { run };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PathFollowingChecks = api;
})(this);
