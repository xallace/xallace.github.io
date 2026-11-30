/* Lab 3 · Combined slip. HSRI tyre model as listed in Tab. 2.3 (Mitschke/Wallentowitz, 5th ed., p. 51),
   Kamm circle (eq. 2.40), linearised side force under longitudinal force (eq. 2.41).
   Units: N, m, rad, m/s. Slip Sx in 0…1 (brake slip), forces as magnitudes (Fx = braking force). */
(function (root) {
  'use strict';
  const DEG = Math.PI / 180;

  // Tyre data. cx from p. 49; Fz, v, pressure from the figure captions; the rest fitted by this lab
  // to points read off the figures (see checks.js). fit: true marks the lab's own values.
  // Fitted 30.11.2026: t205 to 19 points of Fig. 2.44 (cα, μ01, kR, a); t155 to 11 points of Fig. 2.43a
  // (cα, μ01, with kR and a taken over from t205) and CKor to the Fx = 0 curve of Fig. 2.43b.
  // s1 read off Fig. 2.27 for the load. cy ≈ c1/2 with c1 = Fz/s1 (Tab. 2.3, eq. 2.25).
  const TYRES = {
    t155: { id: 't155', name: '155 SR 15', fig: 'Fig. 2.43', Fz: 3000, v: 50 / 3.6, p: 1.6,
      cx: 40000, ca: 26016, mu01: 1.3886, mu02: 0, kR: 0.4004, a: 0.2474, R0: 0.30, s1: 0.0165, CKor: 1.048,
      note: '155 SR 15 · Fz 3 kN · 50 km/h · 1.6 bar · dry (Fig. 2.43). The book gives no cx for this tyre; the lab assumes 40 000 N.' },
    t205: { id: 't205', name: '205/60 R 15', fig: 'Fig. 2.44', Fz: 4000, v: 50 / 3.6, p: 2.0,
      cx: 47000, ca: 39035, mu01: 1.5264, mu02: 0, kR: 0.4004, a: 0.2474, R0: 0.30, s1: 0.018, CKor: 1.048,
      note: '205/60 R 15 · Fz 4000 N · 2.0 bar · dry (Fig. 2.44), cx ≈ 47 000 from p. 49. The figure gives no speed; the lab assumes 50 km/h.' }
  };
  for (const k in TYRES) TYRES[k].cy = TYRES[k].Fz / TYRES[k].s1 / 2;
  // Road factor on μ0, from p. 23: dry μh ≈ 1.0, wet ≈ 0.8, ice about 1/14 of dry.
  const ROADS = { dry: { f: 1, name: 'dry' }, wet: { f: 0.8, name: 'wet' }, ice: { f: 1 / 14, name: 'ice (1 : 14)' } };

  const halfPatch = (t) => Math.sqrt(2 * t.R0 * t.s1);            // Tab. 2.3: lL = √(2 R0 s1)

  // "Haftbeiwert", Tab. 2.3: μ = μ0 [1 − kR tanh((a vg)²)], μ0 = μ01 + μ02 Fz, vg = v √(Sx² + tan²α).
  // The printed placement of the square is ambiguous; the lab reads it as tanh((a vg)²).
  function mu(t, Sx, al, road) {
    const vg = t.v * Math.sqrt(Sx * Sx + Math.tan(al) ** 2);
    const m0 = (t.mu01 + t.mu02 * t.Fz) * (road ? road.f : 1);
    return m0 * (1 - t.kR * Math.tanh((t.a * vg) ** 2));
  }

  // Forces at brake slip Sx and slip angle α. opt.printed: use the adhesion branch exactly as printed
  // (Fx = cx Sx, Fy = cα tan α); default adds 1/(1 − Sx) so both branches meet at s̄R = 0.5.
  function forces(t, Sx, al, road, opt) {
    opt = opt || {};
    Sx = Math.min(Math.max(Sx, 0), 1); al = Math.abs(al);
    const ta = Math.tan(al), K = Math.hypot(t.cx * Sx, t.ca * ta);
    const m = mu(t, Sx, al, road), Fz = t.Fz, lL = halfPatch(t);
    if (K < 1e-9) return { Fx: 0, Fy: 0, Mz: 0, sR: 0, mu: m, slide: false, ny: lL / 3, nx: 0 };
    const u = m * Fz * (1 - Sx) / K;            // u = 1 / s̄R
    const sR = u > 0 ? 1 / u : Infinity, slide = sR > 0.5;
    let Fx, Fy;
    if (!slide) {
      const q = opt.printed ? 1 : 1 / (1 - Sx);
      Fx = t.cx * Sx * q; Fy = t.ca * ta * q;
    } else {                                     // cx Sx/(1−Sx)·(s̄−¼)/s̄² written without the 0/0 at Sx = 1
      const g = m * Fz / K * (1 - 0.25 * u);
      Fx = t.cx * Sx * g; Fy = t.ca * ta * g;
    }
    // aligning moment, Tab. 2.3: Mz = Fy ny − Fx nx
    let ny, nx;
    if (!slide) {
      ny = lL / 3 * (1 + 2 * sR * (0.5 - sR));
      nx = 4 / 3 * lL * ta + Fy / t.cy;
    } else if (!isFinite(sR)) {
      ny = 0; nx = Fy / t.cy;
    } else {
      ny = lL * ((12 - 1 / (sR * sR)) / (12 - 3 / sR) - 1) * (1 - (sR - 0.5) / t.CKor);
      nx = lL * ta * (sR - 1 / 3) / (sR * (sR - 0.25)) + Fy / t.cy;
    }
    return { Fx, Fy, Mz: Fy * ny - Fx * nx, sR, mu: m, slide, ny, nx };
  }

  // Peak of Fx over Sx at a given α (stable branch ends there).
  function peakFx(t, al, road, opt) {
    let best = { Sx: 0, Fx: 0 };
    for (let i = 1; i <= 400; i++) { const Sx = i / 400, F = forces(t, Sx, al, road, opt).Fx; if (F > best.Fx) best = { Sx, Fx: F }; }
    // refine
    let lo = Math.max(0, best.Sx - 0.0025), hi = Math.min(1, best.Sx + 0.0025);
    for (let k = 0; k < 40; k++) {
      const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
      if (forces(t, m1, al, road, opt).Fx < forces(t, m2, al, road, opt).Fx) lo = m1; else hi = m2;
    }
    const Sx = (lo + hi) / 2;
    return { Sx, Fx: forces(t, Sx, al, road, opt).Fx };
  }
  // Brake slip that gives the braking force Fx at angle α on the stable branch; null if Fx is out of reach.
  function slipForFx(t, Fx, al, road, opt) {
    if (Fx <= 0) return 0;
    const pk = peakFx(t, al, road, opt);
    if (Fx > pk.Fx) return null;
    let lo = 0, hi = pk.Sx;
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (forces(t, m, al, road, opt).Fx < Fx) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  // Side force at angle α under a fixed braking force Fx (Figs. 2.42, 2.43); null when the wheel cannot carry Fx.
  function fyAtFx(t, Fx, al, road, opt) {
    const Sx = slipForFx(t, Fx, al, road, opt);
    if (Sx === null) return null;
    const f = forces(t, Sx, al, road, opt);
    return Object.assign({ Sx }, f);
  }
  // Slip angle that gives side force Fy under braking force Fx (smallest α); null if not reachable.
  function alphaFor(t, Fy, Fx, road, opt) {
    let prev = 0;
    for (let i = 1; i <= 300; i++) {
      const al = i / 300 * 20 * DEG, r = fyAtFx(t, Fx, al, road, opt);
      if (r && r.Fy >= Fy) {
        let lo = prev, hi = al;
        for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2, q = fyAtFx(t, Fx, m, road, opt); if (q && q.Fy >= Fy) hi = m; else lo = m; }
        return hi;
      }
      prev = al;
    }
    return null;
  }
  // Highest side force over α (0…20°) at a fixed braking force.
  function maxFyAtFx(t, Fx, road, opt) {
    let best = { al: 0, Fy: 0 };
    for (let i = 1; i <= 200; i++) { const al = i / 200 * 20 * DEG, r = fyAtFx(t, Fx, al, road, opt); if (r && r.Fy > best.Fy) best = { al, Fy: r.Fy }; }
    return best;
  }
  // Kamm circle, eq. 2.40: largest Fy for a given Fx with radius μh Fz.
  const kammFy = (muFz, Fx) => (Math.abs(Fx) >= muFz ? 0 : Math.sqrt(muFz * muFz - Fx * Fx));
  // Eq. 2.41: Fy = cα(Fx = 0)[1 − (k/cx) Fx] α, k dimensionless here.
  const fyLinear = (t, Fx, al, k) => t.ca * (1 - k / t.cx * Fx) * al;
  // Fit k of eq. 2.41 to the model: cα(Sx)/cα(0) = 1 − k Sx over 0 ≤ Sx ≤ smax at α → 0 (secant slope at 1°).
  function kFit(t, smax, road) {
    const al = 1 * DEG, f0 = forces(t, 0, al, road).Fy;
    let sxy = 0, sxx = 0;
    for (let i = 1; i <= 30; i++) { const Sx = smax * i / 30, r = forces(t, Sx, al, road).Fy / f0; sxy += Sx * (1 - r); sxx += Sx * Sx; }
    return sxy / sxx;
  }

  // Points read off the book figures by the lab (reading error a few per cent). Only used for comparison marks.
  const BOOK = {
    // Fig. 2.44a, 205/60 R 15: [Sx, α°, Fx N, Fy N]
    f244: [[0.1, 3, 4100, 1800], [0.1, 6, 3250, 2700], [0.1, 12, 1900, 3380], [0.2, 6, 4050, 2000], [0.2, 12, 2800, 2620],
      [0.4, 6, 3850, 1050], [0.4, 12, 3350, 1580], [0.6, 12, 3250, 980], [1, 12, 3380, 440],
      [0, 3, 0, 2600], [0, 6, 0, 3400], [0, 9, 0, 3700], [0, 12, 0, 3880], [0.15, 0, 4800, 0], [1, 0, 3420, 0]],
    // Fig. 2.43a, 155 SR 15: [α°, Fx N, Fy N]
    f243a: [[2, 0, 1120], [4, 0, 1980], [6, 0, 2420], [8, 0, 2650], [12, 0, 2880], [12, 500, 2780], [12, 1000, 2660],
      [12, 1500, 2450], [12, 2000, 2200], [4, 2000, 1720], [6, 2000, 2000]],
    // Fig. 2.43b, 155 SR 15: [α°, Fx N, Mz Nm]
    f243b: [[1, 0, 38], [3, 0, 58], [6, 0, 40], [9, 0, 20], [12, 0, 5], [3, 2000, 47], [8, 2000, 20]]
  };

  const api = { DEG, TYRES, ROADS, BOOK, halfPatch, mu, forces, peakFx, slipForFx, fyAtFx, alphaFor, maxFyAtFx, kammFy, fyLinear, kFit };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CombinedSlip = api;
})(typeof window !== 'undefined' ? window : this);
