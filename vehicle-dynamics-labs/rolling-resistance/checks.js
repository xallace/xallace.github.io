/* Lab 1 · checks against the book. Shared by the app (tab 4) and tests/verify.mjs.
   run(M) → [{ kind: 'check' | 'deviation', name, book, model, ok }]
   A deviation row is ok while the documented difference is still there. */
(function (root) {
  'use strict';
  function run(M) {
    const out = [], f = (x, d = 2) => (isFinite(x) ? Number(x).toFixed(d) : String(x));
    const pc = (x, d = 2) => f(x * 100, d) + ' %';
    const near = (a, b, tol) => Math.abs(a - b) <= tol;
    const rel = (a, b, tol) => Math.abs(a / b - 1) <= tol;
    const chk = (name, book, model, ok) => out.push({ kind: 'check', name, book, model, ok: !!ok });
    const dev = (name, book, model, ok) => out.push({ kind: 'deviation', name, book, model, ok: !!ok });
    const H = M.TYRES.HR, S = M.TYRES.SR;

    // p. 15: drum correction
    chk('p. 15: drum against flat road, 2r = 0.6 m, D = 2 m', 'fRT/fRE = 1.14', f(M.DRUM, 3), near(M.DRUM, 1.14, 0.005));

    // Eq. 2.3b: the pressure centre ahead of the patch centre carries the rolling resistance, e = fR r
    let worstE = 0, worstF = 0;
    for (const Fz of [2500, 4000, 5500]) for (const p of [1.5, 2.5, 3.5]) for (const v of [20, 120]) {
      const fr = M.fR(H, Fz, p, v, 'road'), P = M.patch(H, Fz, p, fr, 401);
      worstE = Math.max(worstE, Math.abs(P.e / (fr * H.r) - 1)); worstF = Math.max(worstF, Math.abs(P.Fz / Fz - 1));
    }
    chk('Eq. 2.3b: moment of the patch pressure gives FR = (e/r) Fz', 'e = fR r', 'largest difference ' + pc(worstE, 1) + ' · load ' + pc(worstF, 2), worstE < 0.03 && worstF < 0.005);

    // p. 14: low-speed value
    const low = M.fR(H, 4000, H.pN, 20, 'drum');
    chk('p. 14: fR ≈ fR0 at low speed, below 0.01', '< 0.01 (< 1 % of Fz)', f(low, 4) + ' (HR, 20 km/h, drum)', low < 0.01);

    // Fig. 2.6: trends and the size of the fR0 drop
    const c0 = M.coeffs(H, 4000, H.pN), c5 = M.coeffs(H, 4000, H.pN + 0.5), c8 = M.coeffs(H, 4000, H.pN + 0.8);
    chk('p. 14 / Fig. 2.6: with higher pressure fR0 and fR4 fall, fR1 rises', 'fR0 ↓ · fR1 ↑ · fR4 ↓',
      'fR0 ' + f(c0.f0 * 100, 3) + ' → ' + f(c8.f0 * 100, 3) + ' · fR1 ' + f(c0.f1 * 100, 3) + ' → ' + f(c8.f1 * 100, 3) + ' · fR4 ' + f(c0.f4 * 100, 4) + ' → ' + f(c8.f4 * 100, 4) + ' (×10⁻²)',
      c8.f0 < c0.f0 && c8.f1 > c0.f1 && c8.f4 < c0.f4);
    const rB = M.BOOK.f26.f0[1][1] / M.BOOK.f26.f0[0][1], rM = c5.f0 / c0.f0;
    chk('Fig. 2.6a, HR: fR0 at +0.5 bar against nominal', f(rB, 3) + ' (band centres, read off)', f(rM, 3) + ' (patch model)', rel(rM, rB, 0.04));

    // Fig. 2.5: HR band on the drum
    const pts = M.BOOK.f25HR.slice(0, 3), got = pts.map(([v]) => M.fR(H, 4000, H.pN, v, 'drum'));
    chk('Fig. 2.5, HR: inside the band at 20 / 100 / 160 km/h', pts.map((p) => f(p[1] * 100, 2) + '–' + f(p[2] * 100, 2)).join(' / ') + ' % (read off)',
      got.map((x) => f(x * 100, 2)).join(' / ') + ' %', got.every((x, i) => x >= pts[i][1] && x <= pts[i][2]));

    // Fig. 2.27: deflection at nominal pressure inside the band of the subtangent for car tyres
    const zs = [3000, 4000, 5000].map((Fz) => M.deflection(H, Fz, H.pN));
    chk('Fig. 2.27: deflection z = Fz/c at 3 / 4 / 5 kN', '10–24 mm (subtangent, car tyres)', zs.map((z) => f(z * 1000, 1)).join(' / ') + ' mm',
      zs.every((z) => z >= M.BOOK.f227[0] && z <= M.BOOK.f227[1]));

    // Fig. 2.28: the fitted hysteresis factor has the size of the measured tyre loss factor
    chk('Fig. 2.28: hysteresis loss factor of the lab, order of magnitude', '0.012–0.06 (5–30 km/h)', 'dH = ' + f(H.dH, 3) + ' (HR) · ' + f(S.dH, 3) + ' (SR)',
      [H.dH, S.dH].every((d) => d >= M.BOOK.f228[0] && d <= M.BOOK.f228[1]));

    // Fig. 2.9: splash resistance against read-off points
    let worstS = 0;
    for (const [h, v, Fb] of M.BOOK.f29) worstS = Math.max(worstS, Math.abs(M.splashPerWidth(h, v) / Fb - 1));
    chk('Fig. 2.9 / eq. 2.5: FSch/b with n = 1.6 at ' + M.BOOK.f29.length + ' read-off points', 'within 15 %', 'largest difference ' + pc(worstS, 0), worstS <= 0.15);
    const fl = [80, 120, 160].map((v) => M.splashPerWidth(2, v));
    chk('p. 16: deep water and high speed, the tyre floats', 'FSch independent of v', fl.map((x) => f(x, 1)).join(' / ') + ' N/cm at 80 / 120 / 160 km/h', fl[0] === fl[2]);

    // Eq. 2.9 with the example of p. 18
    const fvs = M.toeCoeff(25, 0.3), frx = M.fR(H, 4000, H.pN, 50, 'road');
    chk('Eq. 2.9, example p. 18: cα/Fz = 25 rad⁻¹, δV0 = 0.3°', 'fVS ≈ 0.0007, about 1/10 of fR', f(fvs, 5) + ' · 1/' + f(frx / fvs, 0) + ' of fR at 50 km/h', near(fvs, 0.0007, 0.00005) && frx / fvs > 7 && frx / fvs < 15);

    // Known deviations
    const z1 = M.fR0road(H, 4000, H.pN), z2 = M.fR0road(H, 6000, H.pN);
    dev('Eq. 2.3a: FR about proportional to Fz (fR independent of load)', 'fR constant', 'fR0 4 → 6 kN at ' + f(H.pN, 1) + ' bar: +' + pc(z2 / z1 - 1, 0), z2 / z1 > 1.15);
    const a = M.fR0road(H, 4000, H.pN), b = M.fR0road(H, 3000, H.pN * 0.75);
    dev('p. 15 / Fig. 2.7b: less load with adapted pressure', 'fR rises (truck tyres)', 'fR0 4 kN, ' + f(H.pN, 2) + ' bar → 3 kN, ' + f(H.pN * 0.75, 2) + ' bar: ' + pc(b / a - 1, 1), b <= a * 1.01);
    const hi = M.fR(H, 4000, H.pN, 200, 'drum'), band = M.BOOK.f25HR[3];
    dev('Fig. 2.5, HR at 200 km/h', f(band[1] * 100, 2) + '–' + f(band[2] * 100, 2) + ' % (read off)', f(hi * 100, 2) + ' %', hi < (band[1] + band[2]) / 2 * 0.9);
    const P = M.patch(H, 4000, H.pN, 0);
    dev('Caption Fig. 2.2: mean contact pressure ≈ inflation pressure', 'Fz/p = patch area', 'Fz/p over 2lL = ' + f(P.width * 1000, 0) + ' mm mean width · tyre width ' + f(H.b * 1000, 0) + ' mm', P.width < 0.6 * H.b);
    return out;
  }
  const api = { run };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RollingResistanceChecks = api;
})(typeof window !== 'undefined' ? window : this);
