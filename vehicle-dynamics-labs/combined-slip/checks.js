/* Lab 3 · checks against the book. Shared by the app (tab 4) and tests/verify.mjs.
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
    const D = M.DEG, A = M.TYRES.t155, B = M.TYRES.t205, kN = (x) => f(x / 1000, 2) + ' kN';

    // Eq. 2.40: Kamm circle bounds every operating point
    let worst = 0;
    for (const t of [A, B]) for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
      const Sx = i / 40, al = j / 40 * 20 * D, r = M.forces(t, Sx, al);
      worst = Math.max(worst, Math.hypot(r.Fx, r.Fy) / (r.mu * t.Fz));
    }
    chk('Eq. 2.40: √(Fx² + Fy²) ≤ μ Fz on a 41 × 41 grid, both tyres', '≤ 1', 'max ' + f(worst, 3), worst <= 1 + 1e-9);

    // Tab. 2.3: the two branches meet at s̄R = 0.5 (with the 1/(1 − Sx) factor)
    let jump = 0;
    for (const al of [0, 2, 4, 6].map((x) => x * D)) {
      // find Sx with s̄R = 0.5 by bisection
      let lo = 0, hi = 1;
      for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (M.forces(B, m, al).sR < 0.5) lo = m; else hi = m; }
      const a = M.forces(B, lo, al), b = M.forces(B, hi, al);
      jump = Math.max(jump, Math.abs(a.Fx - b.Fx) + Math.abs(a.Fy - b.Fy));
    }
    chk('Tab. 2.3: adhesion and sliding branch meet at s̄R = 0.5', 'continuous', 'jump ' + f(jump, 2) + ' N', jump < 1);

    // Eq. 2.34: trail lL/3, and the example 2lL = 240 mm → 40 mm
    const r0 = M.forces(A, 0, 0.01 * D), lL = M.halfPatch(A);
    chk('Eq. 2.34: trail at small α equals lL/3', 'nR = lL/3 · example 2lL = 240 mm → 40 mm', f(r0.ny * 1000, 1) + ' mm = ' + f(lL * 1000 / 3, 1) + ' mm · 240/6 = ' + f(240 / 6, 0) + ' mm', near(r0.ny, lL / 3, 1e-4) && near(240 / 6, 40, 1e-9));

    // Fig. 2.44 (205/60 R 15, 4 kN), read-off points
    const pk = M.peakFx(B, 0);
    chk('Fig. 2.44b: α = 0, largest braking force', '≈ 4800 N (read off)', f(pk.Fx, 0) + ' N', rel(pk.Fx, 4800, 0.07));
    chk('Fig. 2.44b: α = 0, slip at the peak', 'Sx ≈ 0.15 (read off)', f(pk.Sx, 3), near(pk.Sx, 0.15, 0.03));
    const lk = M.forces(B, 1, 0);
    chk('Fig. 2.44b: α = 0, locked wheel Sx = 1', '≈ 3420 N (read off)', f(lk.Fx, 0) + ' N', rel(lk.Fx, 3420, 0.08));
    const p106 = M.forces(B, 0.1, 6 * D);
    chk('Fig. 2.44a: Sx = 10 %, α = 6°', 'Fx ≈ 3250 N · Fy ≈ 2700 N (read off)', f(p106.Fx, 0) + ' N · ' + f(p106.Fy, 0) + ' N', rel(p106.Fx, 3250, 0.08) && rel(p106.Fy, 2700, 0.08));
    const p412 = M.forces(B, 0.4, 12 * D);
    chk('Fig. 2.44a: Sx = 40 %, α = 12°', 'Fx ≈ 3350 N · Fy ≈ 1580 N (read off)', f(p412.Fx, 0) + ' N · ' + f(p412.Fy, 0) + ' N', rel(p412.Fx, 3350, 0.08) && rel(p412.Fy, 1580, 0.1));

    // Fig. 2.43a (155 SR 15, 3 kN): side force at 12° under fixed Fx
    const pts = [[0, 2.88], [500, 2.78], [1000, 2.66], [1500, 2.45], [2000, 2.20]];
    const got = pts.map(([Fx]) => M.fyAtFx(A, Fx, 12 * D));
    const okA = got.every((g, i) => g && rel(g.Fy, pts[i][1] * 1000, 0.1));
    chk('Fig. 2.43a: Fy at α = 12° for Fx = 0 / 0.5 / 1 / 1.5 / 2 kN', pts.map((p) => f(p[1])).join(' / ') + ' kN (read off)', got.map((g) => (g ? f(g.Fy / 1000) : '–')).join(' / ') + ' kN', okA);
    const kamm = pts.map(([Fx]) => M.kammFy(2880, Fx));
    chk('Eq. 2.40 against Fig. 2.43a: circle of radius 0.96 Fz', pts.map((p) => f(p[1])).join(' / ') + ' kN (read off)', kamm.map((x) => f(x / 1000)).join(' / ') + ' kN', kamm.every((x, i) => rel(x, pts[i][1] * 1000, 0.07)));
    const g4 = M.fyAtFx(A, 2000, 4 * D);
    chk('Fig. 2.43a: Fx = 2 kN, α = 4°', '≈ 1.72 kN (read off)', g4 ? kN(g4.Fy) : '–', g4 && rel(g4.Fy, 1720, 0.08));

    // Statements of p. 46 and p. 49
    const aa = [0, 1000, 2000].map((Fx) => M.alphaFor(A, 2000, Fx));
    chk('p. 46 / Fig. 2.42: α for Fy = 2 kN, Fx = 0 → 2 kN', 'α grows', f(aa[0] / D, 2) + '° → ' + f(aa[2] / D, 2) + '°', aa[0] !== null && aa[2] !== null && aa[2] > aa[0] * 1.05);
    const sl = [0, 0.1, 0.2].map((Sx) => M.forces(B, Sx, 1 * D).Fy);
    chk('p. 49 / Fig. 2.44a: initial slope of Fy at Sx = 0 / 10 / 20 %', 'falls', sl.map((x) => f(x, 0)).join(' > ') + ' N at 1°', sl[0] > sl[1] && sl[1] > sl[2]);
    let aMz = 0, mMz = -1e9, a90 = null; const fyMax = M.maxFyAtFx(A, 0).Fy;
    for (let i = 1; i <= 200; i++) { const al = i / 200 * 15 * D, r = M.forces(A, 0, al); if (r.Mz > mMz) { mMz = r.Mz; aMz = al; } if (a90 === null && r.Fy >= 0.9 * fyMax) a90 = al; }
    chk('p. 40: Mz peaks at a fairly small α', 'Mz peak before 90 % of Fy max', 'Mz peak ' + f(aMz / D, 1) + '° · 90 % Fy at ' + f(a90 / D, 1) + '°', aMz < a90);

    // Known deviations
    const fy0 = M.forces(B, 0, 3 * D).Fy, fyM = M.maxFyAtFx(B, 0).Fy;
    dev('Fig. 2.44a: lower grip sideways than lengthways (one μ in Tab. 2.3)', 'Fy 2600 N at 3° · max ≈ 3900 N · Fx max 4800 N', f(fy0, 0) + ' N · ' + f(fyM, 0) + ' N · ' + f(pk.Fx, 0) + ' N', fyM > 3900 * 1.04 && fy0 < 2600 * 0.9);
    const kB = M.kFit(B, 0.3);
    dev('Eq. 2.41: factor k of cα(Sx)/cα(0) = 1 − k Sx', 'k ≈ 2500 N (printed; makes 1 − k Sx carry a unit)', 'k = ' + f(kB, 2) + ' (dimensionless, fit over 0 ≤ Sx ≤ 0.3)', kB > 1 && kB < 5);
    const mz0 = M.fyAtFx(A, 0, 3 * D).Mz, mz2 = M.fyAtFx(A, 2000, 3 * D).Mz;
    dev('Fig. 2.43b: Mz at 3° with Fx = 0 and 2 kN', '58 Nm · 47 Nm (read off)', f(mz0, 0) + ' Nm · ' + f(mz2, 0) + ' Nm', !rel(mz2, 47, 0.3));
    const s0 = M.fyAtFx(A, 0, 1 * D).Fy, s2 = M.fyAtFx(A, 2000, 1 * D).Fy;
    dev('Fig. 2.43a: small α, Fx = 0 against Fx = 1–2 kN',
      'unchanged', f(s0, 0) + ' N → ' + f(s2, 0) + ' N at 1° · α for Fy = 2 kN: ' + f(aa[0] / D, 2) + '° → ' + f(aa[1] / D, 2) + '° with Fx = 1 kN', s2 > s0 * 1.01 && aa[1] < aa[0]);
    let lo = 0, hi = 1;
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (M.forces(B, m, 0).sR < 0.5) lo = m; else hi = m; }
    const pr = M.forces(B, lo, 0, null, { printed: true }).Fx, ct = M.forces(B, hi, 0).Fx;
    dev('Tab. 2.3 as printed: Fx = cx Sx in the adhesion branch', 'jump at s̄R = 0.5', f(pr, 0) + ' N → ' + f(ct, 0) + ' N at Sx = ' + f(lo, 3), ct / pr - 1 > 0.01);
    return out;
  }
  const api = { run };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CombinedSlipChecks = api;
})(typeof window !== 'undefined' ? window : this);
