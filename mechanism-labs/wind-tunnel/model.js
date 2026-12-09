/* Wind Tunnel Lab · model. Pure functions, no DOM. Loaded as a classic script in the browser
   (window.WindTunnelModel) and with require() in tests/verify.mjs.
   Formulas implemented from (see the About tab for pages):
     J. D. Anderson, Fundamentals of Aerodynamics, 6th ed. (continuity, Bernoulli, thin airfoil,
     lifting line, drag polar, isentropic relations, area-Mach relation, similarity);
     F. M. White, Fluid Mechanics, 4th ed. (Reynolds number, Sutherland viscosity law, air data).
   Loss coefficients, stall cap and nozzle shape are illustrative assumptions of this lab. */
(function (root) {
  'use strict';

  const GAMMA = 1.4;            // ratio of specific heats, air
  const R_AIR = 287;            // J/(kg K), specific gas constant of air
  const P_STD = 101325;         // Pa
  const MU_REF = 1.80e-5;       // Pa s, air at 20 degC (White, Table 1.4)
  const T_MU_REF = 293.15;      // K
  const S_SUTH = 110;           // K, Sutherland constant for air (White, eq. 1.27)
  const MA_INCOMP = 0.3;        // incompressible-flow limit used for the verdicts
  const DEG = Math.PI / 180;

  /* ---------- air ---------- */
  /** Dynamic viscosity by Sutherland's law, referenced to 1.80e-5 Pa s at 20 degC. */
  function viscosity(T) {
    return MU_REF * Math.pow(T / T_MU_REF, 1.5) * (T_MU_REF + S_SUTH) / (T + S_SUTH);
  }
  /** Perfect-gas air state at temperature T [K] and pressure p [Pa]. */
  function airState(T, p) {
    const rho = p / (R_AIR * T);
    const mu = viscosity(T);
    return { T, p, rho, mu, nu: mu / rho, a: Math.sqrt(GAMMA * R_AIR * T) };
  }
  const dynamicPressure = (rho, U) => 0.5 * rho * U * U;
  const reynolds = (rho, U, L, mu) => rho * U * L / mu;

  /* ---------- 1 · circuit ---------- */
  /* Illustrative loss model (assumed, not from a source): total-pressure losses referred to
     the test-section dynamic pressure q.
       K = K_base + K_screens / CR^2 + (open circuit: exhaust loss (1/ADR)^2)
     K_base: test section, diffuser (and corners + return duct for the closed circuit).
     Screens and honeycomb sit at the settling-chamber speed U/CR, so their loss scales with 1/CR^2.
     The open circuit throws away the kinetic energy of the exhaust jet at speed U/ADR. */
  const LOSS = { baseClosed: 0.10, baseOpen: 0.05, screens: 2.0 };

  function lossCoefficient(circuit, CR, ADR) {
    const base = circuit === 'closed' ? LOSS.baseClosed : LOSS.baseOpen;
    const screens = LOSS.screens / (CR * CR);
    const exhaust = circuit === 'closed' ? 0 : 1 / (ADR * ADR);
    return { base, screens, exhaust, total: base + screens + exhaust };
  }

  /** Tunnel readouts. p: { U, CR, ADR, T, p, At, circuit } (SI, At in m^2). */
  function circuit(p) {
    const air = airState(p.T, p.p);
    const q = dynamicPressure(air.rho, p.U);
    const Ma = p.U / air.a;
    const K = lossCoefficient(p.circuit, p.CR, p.ADR);
    const jetPower = q * p.At * p.U;               // = 1/2 rho A U^3 (kinetic-energy flux)
    return {
      air, q, Ma,
      incompressibleOK: Ma < MA_INCOMP,
      U1: p.U / p.CR,                              // settling chamber, continuity A1 U1 = A2 U2
      U3: p.U / p.ADR,                             // diffuser exit
      dp12: q * (1 - 1 / (p.CR * p.CR)),           // ideal p1 - p2 from Bernoulli
      reUnit: air.rho * p.U / air.mu,              // per metre
      massFlow: air.rho * p.At * p.U,
      K, jetPower,
      fanPower: K.total * jetPower,                // power delivered to the air, fan efficiency not included
      energyRatio: 1 / K.total
    };
  }

  /* ---------- 2 · balance ---------- */
  const A0_THIN = 2 * Math.PI;                    // thin-airfoil lift slope per rad

  /** Finite-wing lift slope, elliptic loading: a = a0 / (1 + a0 / (pi AR)). */
  function liftSlope(AR, a0 = A0_THIN) { return a0 / (1 + a0 / (Math.PI * AR)); }

  /** p: { U, alphaDeg, xref (x/c), c, b, CD0, e, CLmax, rho } */
  function balance(p) {
    const AR = p.b / p.c, S = p.b * p.c;
    const a = liftSlope(AR);
    const al = p.alphaDeg * DEG;
    const CLlin = a * al;
    const stalled = Math.abs(CLlin) > p.CLmax;
    const CL = stalled ? Math.sign(CLlin) * p.CLmax : CLlin;
    const CDi = CL * CL / (Math.PI * p.e * AR);
    const CD = p.CD0 + CDi;
    // symmetric section: aerodynamic centre at c/4 with Cm,c/4 = 0. Normal-force coefficient
    // (perpendicular to the chord) acts there; nose-up moment about a point aft of c/4 is positive.
    const CN = CL * Math.cos(al) + CD * Math.sin(al);
    const Cm = CN * (p.xref - 0.25);
    const q = dynamicPressure(p.rho, p.U);
    return {
      AR, S, a, q, CLlin, CL, CDi, CD, CN, Cm, stalled,
      alphaStallDeg: p.CLmax / a / DEG,
      L: q * S * CL, D: q * S * CD,
      M: q * S * p.c * Cm,
      LD: CD > 0 ? CL / CD : 0
    };
  }

  /** CSV text for notebook rows (array of plain objects with the same keys). */
  function toCSV(rows, cols) {
    const esc = v => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return [cols.map(c => esc(c.label)).join(',')]
      .concat(rows.map(r => cols.map(c => esc(r[c.key])).join(','))).join('\n') + '\n';
  }

  /* ---------- 3 · similarity ---------- */
  /** p: { n, Up, Lp, T, p, k (density factor of the tunnel), maLimit } */
  function similarity(p) {
    const air = airState(p.T, p.p);
    const lim = p.maLimit || MA_INCOMP;
    const Lm = p.Lp / p.n;
    const RePro = reynolds(air.rho, p.Up, p.Lp, air.mu);
    const Ureq = p.n * p.Up / p.k;                 // rho_m = k rho, same T, same mu
    const MaReq = Ureq / air.a;
    const Ulim = lim * air.a;
    const Urun = Math.min(Ureq, Ulim);
    const ReModel = reynolds(p.k * air.rho, Urun, Lm, air.mu);
    return {
      air, Lm, RePro, Ureq, MaReq, Ulim, Urun,
      MaPro: p.Up / air.a,
      MaRun: Urun / air.a,
      ReModel,
      reRatio: ReModel / RePro,
      reMatched: Ureq <= Ulim * (1 + 1e-12),
      maOK: MaReq < lim,
      kMin: p.n * p.Up / Ulim,                     // density factor that matches Re at the Mach limit
      kSameMach: p.n                               // density factor that matches Re at the prototype speed
    };
  }
  /** Re ratio reached at model Mach number Ma with density factor k (straight line through 0). */
  const reRatioAt = (Ma, k, n, Up, a) => k * Ma * a / (n * Up);

  /* ---------- 4 · nozzle (quasi-1D isentropic, gamma = 1.4) ---------- */
  const g = GAMMA;
  const T0_T = M => 1 + 0.5 * (g - 1) * M * M;
  const tRatio = M => 1 / T0_T(M);                                   // T/T0
  const pRatio = M => Math.pow(T0_T(M), -g / (g - 1));              // p/p0
  const rhoRatio = M => Math.pow(T0_T(M), -1 / (g - 1));            // rho/rho0
  /** Area-Mach relation A/A*. */
  function areaRatio(M) {
    return Math.sqrt(Math.pow(2 / (g + 1) * T0_T(M), (g + 1) / (g - 1)) / (M * M));
  }
  /** Inverse of the area-Mach relation by bisection. branch: 'sub' or 'sup'. */
  function machFromArea(Ar, branch) {
    if (Ar <= 1) return 1;
    let lo, hi;
    if (branch === 'sup') { lo = 1; hi = 2; while (areaRatio(hi) < Ar) hi *= 2; }
    else { lo = 1e-9; hi = 1; }
    for (let i = 0; i < 200; i++) {
      const mid = 0.5 * (lo + hi);
      const f = areaRatio(mid) - Ar;
      // subsonic: A/A* falls with M; supersonic: A/A* rises with M
      if ((branch === 'sup') === (f < 0)) lo = mid; else hi = mid;
      if (hi - lo < 1e-14) break;
    }
    return 0.5 * (lo + hi);
  }
  function isentropic(M) {
    return { M, A: areaRatio(M), T: tRatio(M), p: pRatio(M), rho: rhoRatio(M) };
  }
  /* Illustrative nozzle shape (own choice): inlet A_in/A* over the first 40 % of the length,
     throat at xt = 0.4, exit Ae/A*; parabolic area laws on both sides of the throat. */
  function nozzleArea(x, Ain, Ae, xt = 0.4) {
    if (x <= xt) { const s = 1 - x / xt; return 1 + (Ain - 1) * s * s; }
    const s = (x - xt) / (1 - xt); return 1 + (Ae - 1) * s * s;
  }
  /** Distribution along the nozzle. p: { Ain, Ae, branch, N } */
  function nozzle(p) {
    const N = p.N || 121, xt = 0.4, pts = [];
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1);
      const A = nozzleArea(x, p.Ain, p.Ae, xt);
      const br = x < xt ? 'sub' : p.branch;
      const M = Math.abs(x - xt) < 1e-12 ? 1 : machFromArea(A, br);
      pts.push(Object.assign({ x }, isentropic(M), { A }));
    }
    return { pts, exit: pts[pts.length - 1], xt };
  }

  const api = {
    GAMMA, R_AIR, P_STD, MU_REF, S_SUTH, MA_INCOMP, LOSS, A0_THIN, DEG,
    viscosity, airState, dynamicPressure, reynolds,
    lossCoefficient, circuit,
    liftSlope, balance, toCSV,
    similarity, reRatioAt,
    areaRatio, machFromArea, isentropic, tRatio, pRatio, rhoRatio, nozzleArea, nozzle
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WindTunnelModel = api;
})(this);
