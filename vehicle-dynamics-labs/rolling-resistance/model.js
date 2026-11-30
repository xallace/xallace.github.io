/* Lab 1 · Rolling resistance and the deflected tyre (Mitschke/Wallentowitz, 5th ed., §2.1.1 and §2.2.2).
   Units: N, m, bar, km/h for speeds in the formulas of the book (eq. 2.4, Fig. 2.9), m/s for power.

   fR0 from a contact-patch model (Abb. 2.3: elementary springs and dampers with a hysteresis loss factor dH),
   the speed terms fR1, fR4 of eq. 2.4 from the band centres of Fig. 2.6 (HR, SR), measured on a 2 m drum. */
(function (root) {
  'use strict';
  const DEG = Math.PI / 180;

  // Drum correction p. 15: fRT/fRE = √(1 + 2r/D); for Fig. 2.5 2r ≈ 0.6 m, D = 2 m → 1.14.
  const drumFactor = (twoR, D) => Math.sqrt(1 + twoR / D);
  const DRUM = drumFactor(0.6, 2);

  // Tyre classes. f0, f1, f4 in plain numbers (Fig. 2.6 gives them in 10⁻²), band centres at nominal pressure,
  // read off by the lab; s1 slope of fR1 per bar; k4 decay of fR4 per bar (fR4 = f4 e^(−k4 Δp)).
  // zN: deflection at FzN and pN, from the subtangent band of Fig. 2.27 (H, V at 4 kN ≈ 17–21 mm).
  // pN = 2.5 bar, r = 0.30 m, b = 0.195 m and the carcass share are lab assumptions.
  const TYRES = {
    HR: { id: 'HR', name: 'HR radial · up to 210 km/h', vmax: 210, f0: 0.0089, f1: 0.0018, s1: 0.000375, f4: 0.00029, k4: 0.632,
      r: 0.30, b: 0.195, pN: 2.5, FzN: 4000, zN: 0.018, carcass: 0.1 },
    SR: { id: 'SR', name: 'SR radial · up to 180 km/h', vmax: 180, f0: 0.0090, f1: 0.0015, s1: 0.000875, f4: 0.0012, k4: 0.674,
      r: 0.30, b: 0.195, pN: 2.5, FzN: 4000, zN: 0.019, carcass: 0.1 }
  };

  // Vertical stiffness. Membrane tyre (caption Fig. 2.2: mean contact pressure ≈ inflation pressure):
  // the air carries the load, so c grows with p; a small share comes from the carcass. Lab assumption.
  function stiffness(t, p) { return t.FzN / t.zN * (t.carcass + (1 - t.carcass) * p / t.pN); }
  const deflection = (t, Fz, p) => Fz / stiffness(t, p);                    // z = Fz / c   (eq. 2.25, linear)
  const halfPatch = (t, z) => Math.sqrt(2 * t.r * z);                       // lL = √(2 r z) (as in Tab. 2.3)

  // Patch model: radial compression w(x) = z − x²/(2r) (x forward). Hysteresis with loss factor dH, the
  // deformation passes the patch as a half wave, ω = π v / (2 lL): the damping part k (dH/ω) ẇ with
  // ẇ = v x / r adds k · (2 dH lL / (π r)) · x. The pressure centre moves forward by e, and
  // fR0 = e / r = 2 dH lL / (π r), independent of speed. dH is fitted so that fR0 at pN, FzN equals
  // the road value of the band centre (f0 / 1.14).
  for (const k in TYRES) {
    const t = TYRES[k], lN = halfPatch(t, t.zN);
    t.dH = (t.f0 / DRUM) * Math.PI * t.r / (2 * lN);
  }
  const fR0road = (t, Fz, p) => 2 * t.dH * halfPatch(t, deflection(t, Fz, p)) / (Math.PI * t.r);

  // Speed terms of eq. 2.4 against the pressure deviation Δp = p − pN (Fig. 2.6, drum values).
  const fR1 = (t, dp) => Math.max(0, t.f1 + t.s1 * dp);
  const fR4 = (t, dp) => t.f4 * Math.exp(-t.k4 * dp);

  // Rolling resistance coefficient. basis 'road' (flat road) or 'drum' (2 m drum as in Fig. 2.5).
  // fR0 drum = fR0road × 1.14; the speed terms are drum values and are divided by 1.14 on the road.
  function fR(t, Fz, p, v, basis) {
    const dp = p - t.pN, u = v / 100;
    const road = fR0road(t, Fz, p) + (fR1(t, dp) * u + fR4(t, dp) * u ** 4) / DRUM;
    return basis === 'drum' ? road * DRUM : road;
  }
  // The three coefficients (drum values), to compare with Fig. 2.6.
  const coeffs = (t, Fz, p) => ({ f0: fR0road(t, Fz, p) * DRUM, f1: fR1(t, p - t.pN), f4: fR4(t, p - t.pN) });

  // Pressure along the patch, per unit length (N/m), for a given total fR (road): q = k [w(x) + fR x],
  // k so that ∫ q dx = Fz without the hysteresis term. Clamped at 0 at the rear edge (no tension).
  function patch(t, Fz, p, fRtot, n = 161) {
    const z = deflection(t, Fz, p), l = halfPatch(t, z), k = Fz * 3 * t.r / (2 * l ** 3);
    const pts = [], sym = [];
    let F = 0, M = 0;
    const dx = 2 * l / (n - 1);
    for (let i = 0; i < n; i++) {
      const x = -l + i * dx, w = Math.max(0, z - x * x / (2 * t.r));
      const q = Math.max(0, k * (w + fRtot * x)), q0 = k * w;
      pts.push([x, q]); sym.push([x, q0]);
      const wt = (i === 0 || i === n - 1) ? 0.5 : 1;
      F += wt * q * dx; M += wt * q * x * dx;
    }
    return { z, l, k, pts, sym, Fz: F, e: M / F, area: Fz / (p * 1e5), width: Fz / (p * 1e5) / (2 * l) };
  }

  // Splash resistance, eq. 2.5: FSch ∼ b vⁿ, n = 1.6 from 0.5 mm water depth (p. 16).
  // FSch/b = 0.1 N/cm · (v / v0(h))^1.6; v0 fitted with n = 1.6 to the read-off points of each line of Fig. 2.9.
  // Above the plateau of Fig. 2.9 (≈ 11.6 N/cm, radial tyre, 2 mm) the tyre floats: speed-independent.
  const SPLASH = { n: 1.6, v0: { 0.5: 14.5, 1: 9.4, 1.5: 5.8, 2: 3.85 }, cap: 11.6 };
  function splashPerWidth(h, v) {                     // N/cm
    if (!h || !SPLASH.v0[h] || v <= 0) return 0;
    return Math.min(SPLASH.cap, 0.1 * Math.pow(v / SPLASH.v0[h], SPLASH.n));
  }
  const splash = (b, h, v) => splashPerWidth(h, v) * b * 100;     // N, tyre width b in m

  // Toe-in, eqs. 2.8 and 2.9: per wheel FVS/2 = cα δ²; fVS = (cα/Fz) δ².
  const toeCoeff = (caPerFz, deltaDeg) => caPerFz * (deltaDeg * DEG) ** 2;

  // Residual brake moment, eq. 2.7: −Fx = fR Fz + MRBrems / r.
  // Whole wheel resistance, eq. 2.10 plus splash and toe-in (§2.1.1.5).
  function wheel(t, o) {
    const fr = fR(t, o.Fz, o.p, o.v, 'road');
    const FR = fr * o.Fz, FSch = splash(o.b, o.h, o.v), FVS = toeCoeff(o.caFz, o.toe) * o.Fz, FB = o.Mb / t.r;
    return { fr, FR, FSch, FVS, FB, total: FR + FSch + FVS + FB };
  }

  // Wheel hop as a measure of what the tyre stiffness does to ride: f2 = √((c + cA)/m2) / 2π.
  // m2 = 40 kg (wheel mass), cA = 25 kN/m (body spring): lab assumptions.
  const RIDE = { m2: 40, cA: 25000 };
  const wheelHop = (t, p) => Math.sqrt((stiffness(t, p) + RIDE.cA) / RIDE.m2) / (2 * Math.PI);

  // Points read off the book figures by the lab (reading error a few per cent). Only used for marks and checks.
  const BOOK = {
    // Fig. 2.6, HR band centres (×10⁻² in the book): [Δp bar, value]
    f26: { f0: [[0, 0.0089], [0.5, 0.0080]], f1: [[0, 0.0018], [0.8, 0.0021]], f4: [[0, 0.00029], [0.8, 0.000175]] },
    // Fig. 2.5, HR band on the drum: [v km/h, low, high]
    f25HR: [[20, 0.0075, 0.0105], [100, 0.0095, 0.0125], [160, 0.0125, 0.0160], [200, 0.0170, 0.0230]],
    // Fig. 2.9, radial tyres: [h mm, v km/h, FSch/b N/cm]
    f29: [[2, 19.5, 1.40], [2, 41.7, 4.3], [1.5, 19.5, 0.755], [1.5, 41.7, 2.22], [1.5, 62.9, 4.3],
      [1, 19.5, 0.36], [1, 41.7, 1.05], [1, 62.9, 1.98], [1, 84.3, 3.29],
      [0.5, 19.5, 0.153], [0.5, 41.7, 0.48], [0.5, 62.9, 1.09], [0.5, 84.3, 1.71], [0.5, 104, 2.56]],
    // Fig. 2.27, car tyres (H, V; S, T; Z) between 2 and 5 kN: subtangent 10 … 24 mm
    f227: [0.010, 0.024],
    // Fig. 2.28, loss factor between 5 and 30 km/h: 0.012 … 0.06
    f228: [0.012, 0.06],
    // Tab. 2.1, unpaved ground (construction and tractor tyres), speed-independent, as printed
    t21: [['firm dirt road, grass', 0.05], ['wet, softened heavy soil', 0.35], ['soft, spongy ground', 1.9]]
  };

  const api = { DEG, DRUM, drumFactor, TYRES, stiffness, deflection, halfPatch, fR0road, fR1, fR4, fR, coeffs, patch,
    SPLASH, splashPerWidth, splash, toeCoeff, wheel, RIDE, wheelHop, BOOK };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RollingResistance = api;
})(typeof window !== 'undefined' ? window : this);
