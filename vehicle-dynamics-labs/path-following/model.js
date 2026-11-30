/* Lab 19 · Path following, crosswind and hands-off driving (Mitschke/Wallentowitz §22.4–22.6).
   Linear single-track model, SI units and radians inside, y and yaw positive to the left.
   Classic script: window.PathFollowing in the browser, module.exports under Node. */
(function (root) {
  'use strict';
  const R2D = 180 / Math.PI;

  /* Tab. 21.7 (via Tab. 22.5): l = 2.5 m, iL = 19, radius of gyration i = 0.46 l. iL22 = ratio listed in Tab. 22.4. */
  const BASE = { m: 1000, l: 2.5, lVrel: 0.5, cV: 50000, cH: 50000, nV: 0.06, CL: 10000, iL: 19, iRel: 0.46 };
  const VEHICLES = [
    { id: 1, title: 'baseline', d: {}, iL22: 19 },
    { id: 2, title: 'stiffer tyres', d: { cV: 75000, cH: 75000 }, iL22: 19 },
    { id: 3, title: 'softer tyres', d: { cV: 25000, cH: 25000 }, iL22: 19 },
    { id: 4, title: 'short trail, stiff steering', d: { nV: 0.04, CL: 20000 }, iL22: 25.3 },
    { id: 5, title: 'long trail, soft steering', d: { nV: 0.08, CL: 5000 }, iL22: 11.7 },
    { id: 6, title: 'front-heavy', d: { lVrel: 0.6, cV: 45000, cH: 55000 }, iL22: 28.1 },
    { id: 7, title: 'rear-heavy', d: { lVrel: 0.4, cV: 55000, cH: 45000 }, iL22: 14.3 },
    { id: 8, title: 'heavy, front-heavy', d: { m: 1400, lVrel: 0.6 }, iL22: null }
  ].map((v) => ({ ...v, name: 'Veh. ' + v.id, p: Object.assign({}, BASE, v.d) }));

  const KY = 2.56;          // side-wind coefficient ky [N s²/m²], Tab. 22.5
  const DP_FROM_FRONT = 0.625;  // pressure point behind the front axle, Tab. 22.5 (lV − eSP = 0.625 m)
  const CAR_LENGTH = 4.5;   // gust ramp length = vehicle length, Fig. 22.33
  const FREE = { JL: 0.045, JA: 0.60, KA: 125, RL: 18, v: 22.22, ay: 4 };   // Fig. 22.27/22.28

  function derive(p) {
    const lV = p.lVrel * p.l, lH = p.l - lV, Jz = p.m * Math.pow(p.iRel * p.l, 2);
    const cVp = p.cV / (1 + p.cV * p.nV / p.CL);                 // front cornering stiffness with steering compliance
    const den = p.m * (p.cH * lH - cVp * lV);
    const vch2 = cVp * p.cH * p.l * p.l / den;                    // > 0 understeer, < 0 oversteer
    return { lV, lH, Jz, cVp, vch2, vch: vch2 > 0 ? Math.sqrt(vch2) : Infinity, vcrit: vch2 < 0 ? Math.sqrt(-vch2) : Infinity };
  }

  /* ---------- steady state ---------- */
  // steering-wheel angle on a circle of radius rho (rad)
  const steadyDeltaL = (p, v, rho) => { const d = derive(p); return p.iL * p.l / rho * (1 + v * v / d.vch2); };
  // eq. 22.58: delta*_L / (v wy), eSP measured forward from the centre of gravity
  function crosswindCoef(p, eSP, ky = KY) {
    const d = derive(p);
    return -ky * (p.cH * (d.lH + eSP) - d.cVp * (d.lV - eSP)) / (d.cVp * p.cH * p.l);
  }
  // eq. 22.59: pressure-point position (ahead of CG) that needs no steering
  function neutralESP(p) { const d = derive(p); return (d.cVp * d.lV - p.cH * d.lH) / (d.cVp + p.cH); }

  /* ---------- ideal driver (§22.4) ----------
     Point P, lP ahead of the front axle, follows the path exactly (course angle thetaP).
     Yaw equation minus lV × lateral equation gives one second-order equation in psi:
     (Jz + m lV (lV+lP)) psi'' + cH l (l+lP)/v psi' + cH l psi = m v lV thetaP' + cH l thetaP + (eSP − lV) Fw */
  function idealModes(p, lP, v) {
    const d = derive(p), Jeff = d.Jz + p.m * d.lV * (d.lV + lP);
    const nu = Math.sqrt(p.cH * p.l / Jeff), D = (p.l + lP) * nu / (2 * v);
    return { Jeff, nu, D, f0: nu / (2 * Math.PI), fd: D < 1 ? nu * Math.sqrt(1 - D * D) / (2 * Math.PI) : 0, vAperiodic: (p.l + lP) * nu / 2 };
  }

  /* o = {lP, v, eSP, path(t) -> [thetaP, thetaP'], wind(t) -> Fw, t0, T, dt, sample} */
  function simIdeal(p, o) {
    const d = derive(p), v = o.v, lP = o.lP, Jeff = d.Jz + p.m * d.lV * (d.lV + lP);
    const eSP = o.eSP ?? 0, path = o.path || (() => [0, 0]), wind = o.wind || (() => 0);
    const cl = p.cH * p.l, damp = cl * (p.l + lP) / v;
    const acc = (t, psi, r) => { const [th, thd] = path(t); return (p.m * v * d.lV * thd + cl * th + (eSP - d.lV) * wind(t) - damp * r - cl * psi) / Jeff; };
    const t0 = o.t0 ?? 0, T = o.T ?? 6, dt = o.dt ?? 1e-3, every = Math.max(1, Math.round((o.sample ?? 0.01) / dt));
    const out = { t: [], dL: [], psi: [], r: [], beta: [], ay: [], ySP: [], th: [] };
    let psi = 0, r = 0;
    const n = Math.round((T - t0) / dt);
    for (let i = 0; i <= n; i++) {
      const t = t0 + i * dt;
      if (i % every === 0) {
        const [th, thd] = path(t), Fw = wind(t), rd = acc(t, psi, r);
        const beta = th - psi - (d.lV + lP) * r / v;
        const FyH = p.cH * (-beta + d.lH * r / v);
        const ay = v * thd - (d.lV + lP) * rd;
        const FyV = p.m * ay - FyH - Fw;
        const ds = FyV / d.cVp + beta + d.lV * r / v;
        out.t.push(t); out.dL.push(p.iL * ds); out.psi.push(psi); out.r.push(r); out.beta.push(beta); out.ay.push(ay);
        out.ySP.push(-(d.lV + lP) * psi); out.th.push(th);
      }
      // RK4
      const k1p = r, k1r = acc(t, psi, r);
      const k2p = r + dt / 2 * k1r, k2r = acc(t + dt / 2, psi + dt / 2 * k1p, r + dt / 2 * k1r);
      const k3p = r + dt / 2 * k2r, k3r = acc(t + dt / 2, psi + dt / 2 * k2p, r + dt / 2 * k2r);
      const k4p = r + dt * k3r, k4r = acc(t + dt, psi + dt * k3p, r + dt * k3r);
      psi += dt / 6 * (k1p + 2 * k2p + 2 * k3p + k4p); r += dt / 6 * (k1r + 2 * k2r + 2 * k3r + k4r);
    }
    return out;
  }

  /* straight → clothoid (curvature rising linearly over A²/rho) → arc of radius rho, as seen by P */
  function clothoid(rho, A) {
    const sc = A * A / rho;
    const kappa = (s) => (s <= 0 ? 0 : s < sc ? s / (A * A) : 1 / rho);
    const theta = (s) => (s <= 0 ? 0 : s < sc ? s * s / (2 * A * A) : sc / (2 * rho) + (s - sc) / rho);
    return { sc, kappa, theta };
  }
  function simClothoid(p, { v, lP, rho, A, T, t0 = -0.5, dt }) {
    const c = clothoid(rho, A);
    const r = simIdeal(p, { v, lP, t0, T: T ?? Math.max(4, 2.2 * c.sc / v), dt: dt ?? Math.min(1e-3, 0.02 / v), path: (t) => [c.theta(v * t), v * c.kappa(v * t)] });
    r.clothoid = c;
    // top view: P runs along the path, CG sits lV + lP behind P along the heading psi
    const d = derive(p); r.xP = []; r.yP = []; r.xS = []; r.yS = [];
    let x = 0, y = 0;
    for (let i = 0; i < r.t.length; i++) {
      if (i) { const h = r.t[i] - r.t[i - 1], th = r.th[i - 1]; x += v * h * Math.cos(th); y += v * h * Math.sin(th); }
      r.xP.push(x + v * r.t[0]); r.yP.push(y);
      r.xS.push(r.xP[i] - (d.lV + lP) * Math.cos(r.psi[i])); r.yS.push(y - (d.lV + lP) * Math.sin(r.psi[i]));
    }
    return r;
  }

  /* ---------- crosswind (§22.6) ---------- */
  const gust = (v, wy, ramp = CAR_LENGTH) => (t) => (t <= 0 ? 0 : wy * Math.min(1, t * v / ramp));
  function simCrossIdeal(p, { v, wy, lP, eSP, T = 4, ky = KY }) {
    const w = gust(v, wy);
    const r = simIdeal(p, { v, lP, eSP, t0: -0.2, T, dt: 5e-4, sample: 0.005, wind: (t) => ky * v * w(t) });
    r.wy = r.t.map(w);
    return r;
  }
  // fixed control: steering wheel held at zero, eqs. 22.60/22.61 with delta*_L = 0
  function simCrossFixed(p, { v, wy, eSP, T = 4, ky = KY, dt = 5e-4, sample = 0.005 }) {
    const d = derive(p), w = gust(v, wy);
    const f = (t, s) => {
      const Fw = ky * v * w(t);
      const FyV = d.cVp * (-s.b - d.lV * s.r / v), FyH = p.cH * (-s.b + d.lH * s.r / v);
      const bd = (FyV + FyH + Fw) / (p.m * v) - s.r;
      return { b: bd, r: (FyV * d.lV - FyH * d.lH + Fw * eSP) / d.Jz, psi: s.r, y: v * (s.psi + s.b), ay: v * (bd + s.r) };
    };
    const out = { t: [], r: [], ySP: [], ay: [], beta: [], psi: [] };
    let s = { b: 0, r: 0, psi: 0, y: 0 }, t = -0.2;
    const every = Math.round(sample / dt), n = Math.round((T - t) / dt);
    const add = (a, k, h) => ({ b: a.b + h * k.b, r: a.r + h * k.r, psi: a.psi + h * k.psi, y: a.y + h * k.y });
    for (let i = 0; i <= n; i++, t = -0.2 + i * dt) {
      const k1 = f(t, s);
      if (i % every === 0) { out.t.push(t); out.r.push(s.r); out.ySP.push(s.y); out.ay.push(k1.ay); out.beta.push(s.b); out.psi.push(s.psi); }
      const k2 = f(t + dt / 2, add(s, k1, dt / 2)), k3 = f(t + dt / 2, add(s, k2, dt / 2)), k4 = f(t + dt, add(s, k3, dt));
      s = { b: s.b + dt / 6 * (k1.b + 2 * k2.b + 2 * k3.b + k4.b), r: s.r + dt / 6 * (k1.r + 2 * k2.r + 2 * k3.r + k4.r),
        psi: s.psi + dt / 6 * (k1.psi + 2 * k2.psi + 2 * k3.psi + k4.psi), y: s.y + dt / 6 * (k1.y + 2 * k2.y + 2 * k3.y + k4.y) };
    }
    return out;
  }
  // steady fixed-control yaw rate (Tab. 22.6, eq. 5, s → 0)
  function crossFixedYawStat(p, v, wy, eSP) { const d = derive(p); return -crosswindCoef(p, eSP) * (v / p.l) / (1 + v * v / d.vch2) * v * wy; }

  /* ---------- hands off, free control (§22.5) ----------
     Vehicle (22.51/22.52) with the front wheel angle deltaV as a state, front-wheel equation (22.53) with
     JA deltaV'' (the print has JA deltaL'' there), steering-wheel equation in the consistent form
     JL iL deltaL'' = CL (deltaV − deltaL/iL) − RL sgn(deltaL')   (print: JL deltaL'' = …), Coulomb stick logic.
     Before tRel the hands hold deltaL fixed on a steady circle with lateral acceleration ay. */
  function steadyCircle(p, v, ay) {
    const d = derive(p), rho = v * v / ay, w = v / rho, cV = p.cV, cH = p.cH;
    const a11 = cV + cH, a12 = -cV, b1 = -(p.m * v + (cV * d.lV - cH * d.lH) / v) * w;
    const a21 = cV * d.lV - cH * d.lH, a22 = -cV * d.lV, b2 = -(cV * d.lV * d.lV + cH * d.lH * d.lH) / v * w;
    const det = a11 * a22 - a12 * a21;
    const b = (b1 * a22 - a12 * b2) / det, dV = (a11 * b2 - b1 * a21) / det;
    const dL = p.iL / p.CL * ((p.CL + cV * p.nV) * dV - cV * p.nV * b - cV * p.nV * d.lV / v * w);
    return { rho, r: w, b, dV, dL };
  }
  function simFree(p, o) {
    const q = Object.assign({}, FREE, { tRel: 2, T: 10, dt: 2e-5, sample: 0.01, form: 'consistent' }, o);
    const d = derive(p), v = q.v, cV = p.cV, cH = p.cH, iL = p.iL, CL = p.CL, nV = p.nV;
    const s0 = steadyCircle(p, v, q.rho ? v * v / q.rho : q.ay);       // Fig. 22.28 varies v on the same radius
    let b = s0.b, r = s0.r, dV = s0.dV, dVd = 0, dL = s0.dL, dLd = 0, psi = 0, x = 0, y = 0;
    const scale = q.form === 'printed' ? 1 : 1 / iL;    // printed form: JL deltaL'' = CL(deltaV − deltaL/iL) − RL sgn
    const every = Math.max(1, Math.round(q.sample / q.dt)), n = Math.round(q.T / q.dt);
    const out = { t: [], dL: [], r: [], dV: [], ay: [], x: [], y: [], stuck: [], s0 };
    for (let i = 0; i <= n; i++) {
      const t = i * q.dt;
      const bd = (-(cV + cH) * b - (p.m * v + (cV * d.lV - cH * d.lH) / v) * r + cV * dV) / (p.m * v);
      const rd = (-(cV * d.lV - cH * d.lH) * b - (cV * d.lV * d.lV + cH * d.lH * d.lH) / v * r + cV * d.lV * dV) / d.Jz;
      const dVdd = (cV * nV * b - q.JA * rd + cV * nV * d.lV / v * r - q.KA * dVd - (CL + cV * nV) * dV + CL / iL * dL) / q.JA;
      if (i % every === 0) {
        out.t.push(t); out.dL.push(dL * R2D); out.r.push(r); out.dV.push(dV * R2D); out.ay.push(v * (bd + r));
        out.x.push(x); out.y.push(y); out.stuck.push(t >= q.tRel && dLd === 0);
      }
      b += q.dt * bd; r += q.dt * rd; dVd += q.dt * dVdd; dV += q.dt * dVd;
      const head = psi + b; x += q.dt * v * Math.cos(head); y += q.dt * v * Math.sin(head); psi += q.dt * r;
      if (t < q.tRel) { dLd = 0; continue; }
      const T = (CL * dV - CL / iL * dL) * scale, R = q.RL * scale;
      let nd;
      if (dLd === 0) nd = Math.abs(T) <= R ? 0 : q.dt * (T - R * Math.sign(T)) / q.JL;
      else { nd = dLd + q.dt * (T - R * Math.sign(dLd)) / q.JL; if (Math.sign(nd) !== Math.sign(dLd)) nd = 0; }
      dLd = nd; dL += q.dt * dLd;
    }
    return out;
  }
  // stick band of the steering wheel, eq. 22.55: deltaLR = ± RL iL / CL
  const stickBand = (p, RL) => RL * p.iL / p.CL;

  /* ---------- helpers for the checks and verdicts ---------- */
  function extremes(t, y, from = -Infinity, to = Infinity) {
    let mx = -Infinity, mn = Infinity, tmx = NaN, tmn = NaN;
    for (let i = 0; i < t.length; i++) if (t[i] >= from && t[i] <= to) { if (y[i] > mx) { mx = y[i]; tmx = t[i]; } if (y[i] < mn) { mn = y[i]; tmn = t[i]; } }
    return { max: mx, min: mn, tmax: tmx, tmin: tmn };
  }
  function crossTime(t, y, level) { for (let i = 1; i < t.length; i++) if ((y[i - 1] - level) * (y[i] - level) <= 0 && y[i] !== y[i - 1]) return t[i - 1] + (level - y[i - 1]) / (y[i] - y[i - 1]) * (t[i] - t[i - 1]); return NaN; }
  function oscFreq(t, y, from) {
    const z = [];
    for (let i = 1; i < t.length; i++) if (t[i] > from && Math.sign(y[i]) !== Math.sign(y[i - 1]) && y[i - 1] !== 0) z.push(t[i]);
    return z.length > 2 ? (z.length - 1) / 2 / (z[z.length - 1] - z[0]) : NaN;
  }
  // first extreme of the opposite sign after the first dip (overshoot back)
  function dipAndRebound(t, y, from) {
    const a = extremes(t, y, from, from + 2.5), b = extremes(t, y, a.tmin, a.tmin + 1.5);
    return { dip: a.min, tdip: a.tmin, rebound: b.max, treb: b.tmax };
  }

  const api = { R2D, BASE, VEHICLES, KY, DP_FROM_FRONT, CAR_LENGTH, FREE, derive, steadyDeltaL, crosswindCoef, neutralESP,
    idealModes, simIdeal, clothoid, simClothoid, gust, simCrossIdeal, simCrossFixed, crossFixedYawStat, steadyCircle, simFree, stickBand,
    extremes, crossTime, oscFreq, dipAndRebound };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PathFollowing = api;
})(this);
