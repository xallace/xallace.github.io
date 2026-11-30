/* Lab 10 · checks against the book. Shared by the app (tab 4) and tests/verify.mjs.
   run(M) → [{ kind: 'check' | 'deviation', name, book, model, ok }]
   A deviation row is ok while the documented difference is still there. */
(function (root) {
  'use strict';
  function run(M) {
    const out = [], f = (x, d = 2) => (isFinite(x) ? Number(x).toFixed(d) : String(x));
    const near = (a, b, tol) => Math.abs(a - b) <= tol;
    const rel = (a, b, tol) => Math.abs(a / b - 1) <= tol;
    const chk = (name, book, model, ok) => out.push({ kind: 'check', name, book, model, ok: !!ok });
    const dev = (name, book, model, ok) => out.push({ kind: 'deviation', name, book, model, ok: !!ok });

    const E = M.car(M.CARS.empty), Lo = M.car(M.CARS.loaded), L1 = M.LAYOUTS[0];
    const fx = { type: 'fixed', i: M.I_BOOK };

    // §9.4, Fig. 9.9: data and adhesion
    chk('Fig. 9.9 data: lV/l from the static axle loads', '0.42', f(E.lVl, 3), near(E.lVl, 0.42, 0.001));
    chk('Eq. 9.87: rear share i for μ*h = 0.8', '0.24 (Fig. 9.9 designed on it)', f(M.iForMuStar(E, 0.8), 3), near(M.iForMuStar(E, 0.8), 0.24, 0.001));
    [[0.4, 0.46, 0.30], [0.8, 0.8, 0.8], [1.0, 0.94, 1.23]].forEach(([z, a, b]) => {
      const [mv, mh] = M.axleMu(E, fx, L1, 0, z);
      chk('p. 227: μV, μH at z = ' + f(z, 1), f(a) + ' / ' + f(b), f(mv) + ' / ' + f(mh), near(mv, a, 0.015) && near(mh, b, 0.015));
    });
    let r = M.zmax(E, fx, L1, 0, 0.46);
    chk('p. 227: μh = 0.46, front limits', 'zmax 0.40 · zmax/μh 0.87', 'zmax ' + f(r.z) + ' · ' + f(r.z / 0.46), near(r.z, 0.40, 0.01) && near(r.z / 0.46, 0.87, 0.015) && r.wheel < 2);
    r = M.zmax(E, fx, L1, 0, 0.8);
    chk('p. 229: μh = 0.8, all wheels at the limit', 'zmax/μh = 1', f(r.z / 0.8, 3), near(r.z / 0.8, 1, 0.002));
    r = M.zmax(E, fx, L1, 0, 1.23);
    chk('p. 229: μh = 1.23, rear limits', 'zmax 1.0 · zmax/μh 0.81', 'zmax ' + f(r.z) + ' · ' + f(r.z / 1.23), near(r.z, 1.0, 0.01) && near(r.z / 1.23, 0.81, 0.01) && r.wheel >= 2);
    const z1 = M.zFrontSliding(E, 0.46, 0.44), z3 = M.zRearSliding(E, 1.23, 1.1);
    chk('Eq. 9.47: front sliding, μh 0.46, μg 0.44', '0.45', f(z1, 3), near(z1, 0.45, 0.006));
    chk('Eq. 9.50: rear sliding, μh 1.23, μg 1.1', '1.22', f(z3, 3), near(z3, 1.22, 0.012));

    // §9.6, 9.7: ideal curve and legal corridor
    chk('Eq. 9.54 / Fig. 9.12: BVid/BHid at z = 0', '≈ 1.4 (read off)', f(M.idealRatio(E, 0)), near(M.idealRatio(E, 0), 1.4, 0.05));
    const mc = M.minBrakeLimit(E), m0 = mc[0], m1 = mc[mc.length - 1];
    chk('Fig. 9.14: minimum-braking limit starts on the BV axis', 'BV/G ≈ 0.2 (read off)', f(m0[0]), near(m0[0], 0.2, 0.02) && m0[1] < 0.005);
    chk('Fig. 9.14: minimum-braking limit ends at z = 0.61', 'z = 0.61', f(m1[0] + m1[1]), near(m1[0] + m1[1], 0.61, 0.006));
    const lg = M.legal(E, fx);
    chk('Eqs. 9.59, 9.60: Fig. 9.9 car (i = 0.24) inside the legal corridor', 'follows from μ*h = 0.8', (lg.stable ? 'stable' : 'unstable') + ' · ' + (lg.minBrake ? 'min. braking met' : 'short'), lg.stable && lg.minBrake);

    // §9.10.3: load
    const mus = M.equalAdhesion(Lo, fx);
    chk('p. 254 / Fig. 9.28: loaded car, equal adhesion at', 'μ*h ≈ 1.1', f(mus, 3), near(mus, 1.1, 0.03));
    const al = M.albFactors(Lo, E);
    chk('p. 256: radial ALB factors (static axle loads)', '≈ 1.25 / 1.66', f(al.aV, 3) + ' / ' + f(al.aH, 3), near(al.aV, 1.25, 0.01) && near(al.aH, 1.66, 0.01));
    const alb = Object.assign({}, fx, al);
    const fpE = M.fpFor(E, fx, L1, 0, 1), fpL = M.fpFor(Lo, fx, L1, 0, 1), fpA = M.fpFor(Lo, alb, L1, 0, 1);
    chk('p. 256: pedal force at z = 1, empty', 'about 400 N', f(fpE, 0) + ' N', rel(fpE, 400, 0.10));
    chk('p. 256: pedal force at z = 1, loaded with ALB', 'about 400 N', f(fpA, 0) + ' N', rel(fpA, 400, 0.10));
    chk('p. 256: pedal force at z = 1, loaded without ALB', 'about 550 N', f(fpL, 0) + ' N', rel(fpL, 550, 0.10));

    // §9.12: Tab. 9.4
    M.TAB94.forEach((row, k) => {
      const m = M.tab94Row(E, fx, row);
      if (k > 0) chk('Tab. 9.4 pedal force · ' + row.label, row.FP + ' N', f(m.FP, 0) + ' N', rel(m.FP, row.FP, 0.04));
      chk('Tab. 9.4 max. adhesion' + (row.unst ? ' and instability' : '') + ' · ' + row.label, f(row.mu) + (row.unst ? ' · unstable' : ''), f(m.mu) + (m.unst ? ' · unstable' : ''), near(m.mu, row.mu, 0.02) && m.unst === row.unst);
    });
    const LF = M.layout('II'), zAux = M.zmax(E, fx, LF, 1, M.MU_AUX).z, fpAux = M.fpFor(E, fx, LF, 1, M.Z_AUX);
    chk('p. 264: front circuit failed, auxiliary braking z = 0.29 with FP ≤ 500 N on μh 0.8', 'just met', 'zmax ' + f(zAux, 3) + ' · FP ' + f(fpAux, 0) + ' N', zAux >= M.Z_AUX - 0.01 && fpAux <= M.FP_AUX);
    let best = 0;
    for (let mu = 0.1; mu <= 2.0 + 1e-9; mu += 0.01) best = Math.max(best, M.efficiency(E, fx, M.layout('X'), 1, mu));
    chk('p. 265: diagonal, efficiency in the best case', '0.5', f(best, 3), near(best, 0.5, 0.01));
    const hh = M.tab94Row(E, fx, { lay: 'HH', failed: 1 }), h0 = M.tab94Row(E, fx, M.TAB94[0]);
    chk('p. 266: both circuits on every wheel, only the pedal force doubles', 'FP × 2, adhesion unchanged', 'FP × ' + f(hh.FP / h0.FP) + ' · μ ' + f(hh.mu), near(hh.FP / h0.FP, 2, 0.001) && near(hh.mu, h0.mu, 0.001));

    // known deviations
    dev('Tab. 9.4 intact system: pedal force at z = 0.29', '100 N · 35 N/(m/s²)', f(h0.FP, 0) + ' N · ' + f(h0.per, 0) + ' N/(m/s²)', !rel(h0.FP, 100, 0.04) && rel(h0.FP, 109, 0.03));
    const zp = M.zFrontSliding(E, 0.46, 0.30), zr = M.zRearSliding(E, 1.23, 1.2);
    dev('Eq. 9.48 examples p. 228/229: μg 0.30 (front) and μg 1.2 (rear)', '0.38 · 1.19', f(zp) + ' · ' + f(zr), !near(zp, 0.38, 0.01) && !near(zr, 1.19, 0.01) && near(M.zEq948Printed(E, 0.30, 0.46), 0.38, 0.005));
    const dW = (Lo.FzHs - E.FzHs) / (Lo.G - E.G);
    dev('p. 254: share of the payload on the rear axle', '80 %', f(dW * 100, 0) + ' % (from the data of Fig. 9.28)', !near(dW, 0.8, 0.03));
    return out;
  }
  const api = { run };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BrakeFailureChecks = api;
})(typeof window !== 'undefined' ? window : this);
