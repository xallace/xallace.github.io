/* Lab 10 · Brake force distribution and circuit failure · model.
   Classic script: window.BrakeFailure in the browser, module.exports in Node.
   Mitschke/Wallentowitz §9.4–9.7, 9.10, 9.12. Two-axle car, rolling resistance and rotating masses
   neglected (eq. 9.42), brake forces proportional to pedal force (Fig. 9.9a), no lateral load transfer.
   Units: N, m, kg. z = deceleration / g. Wheel order everywhere: FL, FR, RL, RR. */
(function (root) {
  'use strict';
  const g = 9.81;
  // Brake force per pedal force. Read off Fig. 9.9a (BV + BH ≈ 8.4 kN at FP ≈ 365 N); not printed as a number.
  const KP = 23.0;
  const I_BOOK = 0.24;                       // fixed rear share of Fig. 9.9, from eq. 9.87 with μ*h = 0.8
  const Z_AUX = 0.29, FP_AUX = 500, MU_AUX = 0.8;   // auxiliary braking, Tab. 9.3 / p. 264

  const CARS = {
    empty: { id: 'empty', name: 'Empty · Fig. 9.9', m: 880, l: 2.4, FzVs: 5007, FzHs: 3626, hl: 0.225 },
    loaded: { id: 'loaded', name: 'Loaded · Fig. 9.28', m: 1250, l: 2.4, FzVs: 6254, FzHs: 6008, hl: 0.225 }
  };

  /* derived data: G, lV/l, lH/l */
  function car(c) {
    const G = c.FzVs + c.FzHs;
    return Object.assign({}, c, { G, lVl: c.FzHs / G, lHl: c.FzVs / G });
  }
  /* add a payload dm [kg], share s of its weight on the rear axle, h/l unchanged */
  function withPayload(base, dm, s) {
    const W = dm * g;
    return car({ id: 'custom', name: 'Custom load', m: base.m + dm, l: base.l, FzVs: base.FzVs + W * (1 - s), FzHs: base.FzHs + W * s, hl: base.hl });
  }

  /* axle loads, eqs. 9.44 / 9.45 */
  const axleLoads = (c, z) => [c.G * (c.lHl + c.hl * z), c.G * (c.lVl - c.hl * z)];
  /* wheel loads as a + b z (half the axle load each) */
  function wheelCoef(c) {
    const aV = c.G * c.lHl / 2, aH = c.G * c.lVl / 2, b = c.G * c.hl / 2;
    return { a: [aV, aV, aH, aH], b: [b, b, -b, -b] };
  }
  const wheelLoads = (c, z) => { const k = wheelCoef(c); return k.a.map((a, i) => a + k.b[i] * z); };

  /* ideal distribution, eq. 9.56: point (BV/G, BH/G) for deceleration z */
  const idealPoint = (c, z) => [z * (c.lHl + c.hl * z), z * (c.lVl - c.hl * z)];
  /* ideal ratio BVid/BHid, eq. 9.54 */
  const idealRatio = (c, z) => (c.lHl + c.hl * z) / (c.lVl - c.hl * z);
  /* fixed share i that meets the ideal curve at μ*h, eq. 9.87 */
  const iForMuStar = (c, mus) => c.lVl - c.hl * mus;
  const muStarFixed = (c, i) => (c.lVl - i) / c.hl;

  /* ---------- installed characteristic ----------
     ch = { type: 'fixed', i }  or  { type: 'kinked', i1, FPk, r }
     optional ch.aV, ch.aH: load-sensing factors (radial ALB, p. 256), default 1 */
  function axleDemand(ch, FP) {
    const aV = ch.aV || 1, aH = ch.aH || 1;
    if (ch.type === 'kinked') {
      const f = FP <= ch.FPk ? FP : ch.FPk + ch.r * (FP - ch.FPk);
      return [(1 - ch.i1) * KP * FP * aV, ch.i1 * KP * f * aH];
    }
    return [(1 - ch.i) * KP * FP * aV, ch.i * KP * FP * aH];
  }
  /* ALB factors: brake forces scaled with the static axle loads against the reference car */
  const albFactors = (c, ref) => ({ aV: c.FzVs / ref.FzVs, aH: c.FzHs / ref.FzHs });

  /* ---------- dual-circuit layouts, Figs. 9.37–9.40 ---------- */
  const LAYOUTS = [
    { id: 'II', no: 1, name: 'front – rear', fig: 'Fig. 9.37', c: [[1], [1], [2], [2]] },
    { id: 'X', no: 2, name: 'diagonal', fig: 'Fig. 9.38', c: [[1], [2], [2], [1]] },
    { id: 'HI', no: 3, name: 'half front + rear axle', fig: 'Fig. 9.39', c: [[1, 2], [1, 2], [1], [1]] },
    { id: 'LL', no: 4, name: 'half front + one rear wheel', fig: 'Fig. 9.40', c: [[1, 2], [1, 2], [1], [2]] },
    { id: 'HH', no: 5, name: 'both circuits on every wheel', fig: 'p. 266', c: [[1, 2], [1, 2], [1, 2], [1, 2]] }
  ];
  const layout = (id) => LAYOUTS.find((L) => L.id === id) || LAYOUTS[0];
  /* fraction of each wheel's brake that still works when circuit `failed` (0 = none) is lost */
  const alive = (lay, failed) => lay.c.map((cs) => cs.filter((k) => k !== failed).length / cs.length);

  function wheelDemand(ch, lay, failed, FP) {
    const [BV, BH] = axleDemand(ch, FP), f = alive(lay, failed);
    return [BV / 2 * f[0], BV / 2 * f[1], BH / 2 * f[2], BH / 2 * f[3]];
  }
  const sum = (a) => a.reduce((s, x) => s + x, 0);
  /* deceleration with all wheels rolling */
  const zFree = (c, ch, lay, failed, FP) => sum(wheelDemand(ch, lay, failed, FP)) / c.G;
  /* pedal force for deceleration z, all wheels rolling (bisection; Infinity if out of reach) */
  function fpFor(c, ch, lay, failed, z) {
    if (z <= 0) return 0;
    let lo = 0, hi = 100;
    while (zFree(c, ch, lay, failed, hi) < z) { hi *= 2; if (hi > 1e7) return Infinity; }
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (zFree(c, ch, lay, failed, m) < z) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  /* adhesion used at each wheel at deceleration z, eq. 9.46 per wheel */
  function wheelMu(c, ch, lay, failed, z) {
    const FP = fpFor(c, ch, lay, failed, z), D = wheelDemand(ch, lay, failed, FP), F = wheelLoads(c, z);
    return D.map((d, i) => (d === 0 ? 0 : F[i] > 0 ? d / F[i] : Infinity));
  }
  /* axle adhesion μV, μH (intact, or with a failure: brake force of the axle over its load) */
  function axleMu(c, ch, lay, failed, z) {
    const FP = fpFor(c, ch, lay, failed, z), D = wheelDemand(ch, lay, failed, FP), [FV, FH] = axleLoads(c, z);
    return [(D[0] + D[1]) / FV, (D[2] + D[3]) / FH];
  }

  /* highest deceleration before the first wheel needs more than μh (pedal raised slowly) */
  function zmax(c, ch, lay, failed, muh, zCap = 1.8) {
    const over = (FP) => {
      const D = wheelDemand(ch, lay, failed, FP), F = wheelLoads(c, sum(D) / c.G);
      let worst = -1, ex = 0;
      D.forEach((d, i) => { if (d > 0) { const e = d - muh * F[i]; if (e > ex) { ex = e; worst = i; } } });
      return worst;
    };
    const top = fpFor(c, ch, lay, failed, zCap);
    if (!isFinite(top)) return { z: 0, wheel: -1, FP: Infinity };
    const N = 400;
    let prev = 0, hit = -1;
    for (let k = 1; k <= N; k++) { const FP = top * k / N; if (over(FP) >= 0) { hit = FP; break; } prev = FP; }
    if (hit < 0) return { z: zCap, wheel: -1, FP: top };
    let lo = prev, hi = hit;
    for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (over(m) >= 0) hi = m; else lo = m; }
    return { z: zFree(c, ch, lay, failed, lo), wheel: over(hi), FP: lo };
  }
  const efficiency = (c, ch, lay, failed, muh) => zmax(c, ch, lay, failed, muh).z / muh;

  /* deceleration when one axle slides with μg and the other is at μh, eq. 9.47 and 9.50
     (derived from eqs. 9.44/9.45; see the checks for the printed form of eq. 9.48) */
  const zFrontSliding = (c, muh, mug) => (mug * c.lHl + muh * c.lVl) / (1 - c.hl * (mug - muh));
  const zRearSliding = (c, muh, mug) => (muh * c.lHl + mug * c.lVl) / (1 - c.hl * (muh - mug));
  /* eq. 9.48 exactly as printed: z = (μV lV/l + μH lH/l) / (1 + h/l (μH − μV)) */
  const zEq948Printed = (c, muV, muH) => (muV * c.lVl + muH * c.lHl) / (1 + c.hl * (muH - muV));

  /* operating point for pedal force FP on a road with adhesion μh and sliding friction μg.
     The pedal is raised from zero: a wheel that needs more than μh Fz locks and then transmits μg Fz. */
  function operate(c, ch, lay, failed, FP, muh, mug) {
    const D = wheelDemand(ch, lay, failed, FP), k = wheelCoef(c), locked = [false, false, false, false];
    let z = 0, F = [];
    for (let it = 0; it < 6; it++) {
      let num = 0, den = c.G;
      for (let w = 0; w < 4; w++) { if (locked[w]) { num += mug * k.a[w]; den -= mug * k.b[w]; } else num += D[w]; }
      z = num / den; F = wheelLoads(c, z);
      let worst = -1, ratio = 1;
      for (let w = 0; w < 4; w++) if (!locked[w] && D[w] > 0) { const r = D[w] / (muh * F[w]); if (r > ratio + 1e-12) { ratio = r; worst = w; } }
      if (worst < 0) break;
      locked[worst] = true;
    }
    const force = D.map((d, w) => (locked[w] ? mug * F[w] : d));
    return { z, FP, locked, force, load: F, mu: force.map((f, w) => (F[w] > 0 ? f / F[w] : 0)), demand: D };
  }

  /* rear axle loses its side grip first: both rear wheels braked and both above both front wheels */
  function unstable(mu, lay, failed) {
    const f = alive(lay, failed);
    if (!(f[2] > 0 && f[3] > 0)) return false;
    return Math.min(mu[2], mu[3]) > Math.max(mu[0], mu[1]) + 1e-9;
  }
  /* left and right brake forces differ: yaw moment about the vertical axis */
  const oneSided = (lay, failed) => { const f = alive(lay, failed); return Math.abs(f[0] - f[1]) > 1e-9 || Math.abs(f[2] - f[3]) > 1e-9; };

  /* equal adhesion front and rear (intact): returns z = μ*h or null */
  function equalAdhesion(c, ch) {
    const L = LAYOUTS[0], d = (z) => { const [a, b] = axleMu(c, ch, L, 0, z); return a - b; };
    let z0 = 0.01, d0 = d(z0);
    for (let z = 0.02; z <= 1.8 + 1e-9; z += 0.01) {
      const d1 = d(z);
      if (d0 > 0 !== d1 > 0) { let lo = z - 0.01, hi = z; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (d(m) > 0 === d0 > 0) lo = m; else hi = m; } return (lo + hi) / 2; }
      z0 = z; d0 = d1;
    }
    return null;
  }

  /* legal corridor, eqs. 9.59a and 9.60 (71/320/EWG as quoted in the book) */
  const zMinLegal = (muh) => 0.1 + 0.85 * (muh - 0.2);
  function legal(c, ch) {
    const L = LAYOUTS[0];
    let stable = true, zUnstable = null, minBrake = true, muShort = null, worstEff = Infinity;
    for (let z = 0.15; z <= 0.8 + 1e-9; z += 0.005) {
      const [a, b] = axleMu(c, ch, L, 0, z);
      if (a < b - 1e-6) { stable = false; zUnstable = z; break; }
    }
    for (let mu = 0.2; mu <= 0.8 + 1e-9; mu += 0.01) {
      const zm = zmax(c, ch, L, 0, mu).z, need = zMinLegal(mu);
      worstEff = Math.min(worstEff, zm - need);
      if (zm < need - 1e-6 && minBrake) { minBrake = false; muShort = mu; }
    }
    return { stable, zUnstable, minBrake, muShort, margin: worstEff };
  }
  /* boundary curves in the BH/G–BV/G diagram */
  function stabilityLimit(c) { const out = []; for (let z = 0.15; z <= 0.8 + 1e-9; z += 0.01) out.push(idealPoint(c, z)); return out; }
  function minBrakeLimit(c) {
    const out = [];
    for (let z = 0.1; z <= zMinLegal(0.8) + 1e-9; z += 0.005) {
      const mu = (z - 0.1) / 0.85 + 0.2, bv = mu * (c.lHl + c.hl * z), bh = z - bv;
      if (bh >= -1e-9) out.push([bv, Math.max(0, bh)]);
    }
    return out;
  }
  /* installed characteristic as (BV/G, BH/G) up to deceleration zTop */
  function charCurve(c, ch, zTop, lay = LAYOUTS[0], failed = 0) {
    const top = fpFor(c, ch, lay, failed, zTop), out = [];
    for (let k = 0; k <= 120; k++) { const D = wheelDemand(ch, lay, failed, top * k / 120); out.push([(D[0] + D[1]) / c.G, (D[2] + D[3]) / c.G]); }
    return out;
  }

  /* Tab. 9.4: intact system of Fig. 9.9 against one failed circuit, at z = 0.29 */
  const TAB94 = [
    { lay: 'II', failed: 0, label: 'Intact system', FP: 100, per: 35, mu: 0.34, unst: false },
    { lay: 'II', failed: 2, label: '1 front – rear · rear circuit 2 failed', FP: 142, per: 50, mu: 0.45, unst: false },
    { lay: 'II', failed: 1, label: '1 front – rear · front circuit 1 failed', FP: 456, per: 157, mu: 0.80, unst: true },
    { lay: 'X', failed: 1, label: '2 diagonal · one circuit failed', FP: 215, per: 74, mu: 0.70, unst: false },
    { lay: 'HI', failed: 1, label: '3 · half front and whole rear failed', FP: 283, per: 98, mu: 0.45, unst: false },
    { lay: 'HI', failed: 2, label: '3 · half front failed', FP: 177, per: 61, mu: 0.32, unst: true },
    { lay: 'LL', failed: 1, label: '4 · half front and one rear wheel failed', FP: 220, per: 76, mu: 0.40, unst: false }
  ];
  function tab94Row(c, ch, row, z = Z_AUX) {
    const L = layout(row.lay), FP = fpFor(c, ch, L, row.failed, z), mu = wheelMu(c, ch, L, row.failed, z);
    return { FP, per: FP / (z * g), mu: Math.max(...mu), muW: mu, unst: unstable(mu, L, row.failed) };
  }

  const api = {
    g, KP, I_BOOK, Z_AUX, FP_AUX, MU_AUX, CARS, LAYOUTS, TAB94,
    car, withPayload, axleLoads, wheelLoads, idealPoint, idealRatio, iForMuStar, muStarFixed,
    axleDemand, albFactors, layout, alive, wheelDemand, zFree, fpFor, wheelMu, axleMu,
    zmax, efficiency, zFrontSliding, zRearSliding, zEq948Printed, operate, unstable, oneSided,
    equalAdhesion, zMinLegal, legal, stabilityLimit, minBrakeLimit, charCurve, tab94Row
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BrakeFailure = api;
})(typeof window !== 'undefined' ? window : this);
