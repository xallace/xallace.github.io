/* Lab 12 · Speed bump & pothole · model (pure maths, no DOM).
   Three-mass system per wheel after Mitschke/Wallentowitz, Dynamik der Kraftfahrzeuge, 5th ed. 2014:
   wheel m1 on tyre spring c1, body m2 on spring c2 / damper k2, seat + occupant m3 on c3 / k3
   (eqs. 13.1–13.3, data Tab. 13.1). Single obstacle h(t) = ĥ(1 − cos ωt), 0 ≤ t ≤ L/v (eq. 11.99),
   obstacle height 2ĥ, ω = 2πv/L. z points up; Fdyn = c1(h − z1) is the dynamic wheel load. */
(function (root) {
  'use strict';
  const G = 9.81;

  // Tab. 13.1, values per wheel (N/m, Ns/m, kg, N)
  const BASE = { Fzstat: 2820, m1: 31, m2: 229, m3: 28, c1: 128000, c2: 20200, c3: 9900, k2: 1140, k3: 260 };
  const VEHICLES = [
    { id: 'v1', name: 'Veh. 1', title: 'Mid-size car, 1 occupant (baseline)', p: {} },
    { id: 'v2', name: 'Veh. 2', title: 'Soft body spring, ν2/2π ≈ 0.75 Hz', p: { c2: 5100 } },
    { id: 'v4', name: 'Veh. 4', title: 'Stiff body spring, ν2/2π ≈ 2.1 Hz', p: { c2: 40400 } },
    { id: 'v8', name: 'Veh. 8', title: 'Very lightly damped body', p: { k2: 230 } },
    { id: 'v6', name: 'Veh. 6', title: 'Heavily damped body', p: { k2: 1590 } },
    { id: 'v20', name: 'Veh. 20', title: 'Heavy wheel, m1 = 62 kg', p: { m1: 62, Fzstat: 3120 } },
    { id: 'v22', name: 'Veh. 22', title: 'Soft tyre, c1 = 94 kN/m', p: { c1: 94000 } },
    { id: 'v23', name: 'Veh. 23', title: 'No occupant (two masses)', p: { Fzstat: 2450, m2: 219, m3: 0 } },
    { id: 'v25', name: 'Veh. 25', title: '3 occupants + luggage, springs unchanged', p: { Fzstat: 4410, m2: 335, m3: 84, c3: 29800, k3: 790 } }
  ].map((v) => Object.assign({}, v, { p: Object.assign({}, BASE, v.p) }));

  // Tab. 13.2 · v = 30 m/s, Veh. 1 · frequencies = ν2, ν3, ν1 and 25 Hz
  const TAB_13_2 = [
    { hh: 0.062, L: 20.0, f: 1.5, note: '= ν2/2π (body)' },
    { hh: 0.043, L: 10.0, f: 3.0, note: '= ν3/2π (seat)' },
    { hh: 0.018, L: 2.72, f: 11.0, note: '= ν1/2π (wheel)' },
    { hh: 0.013, L: 1.20, f: 25.0, note: 'high frequency' }
  ];

  function characteristics(p) {
    const n1 = Math.sqrt((p.c1 + p.c2) / p.m1), n2 = Math.sqrt(p.c2 / p.m2);
    const n3 = p.m3 > 0 ? Math.sqrt(p.c3 / p.m3) : NaN;
    return {
      f1: n1 / (2 * Math.PI), f2: n2 / (2 * Math.PI), f3: n3 / (2 * Math.PI),
      D2: p.k2 / (2 * Math.sqrt(p.c2 * p.m2)), D3: p.m3 > 0 ? p.k3 / (2 * Math.sqrt(p.c3 * p.m3)) : NaN,
      sStat: p.Fzstat / p.c1
    };
  }

  /* road input; sign +1 bump, −1 pothole */
  function obstacle(t, o) {
    const T = o.L / o.v;
    if (t < 0 || t > T) return 0;
    return (o.sign || 1) * o.hh * (1 - Math.cos(2 * Math.PI * o.v / o.L * t));
  }
  const exciteHz = (o) => o.v / o.L;

  /* eq. 13.24: ĥ for an obstacle of length L that is as rough as a road with Φh(Ω0) (m³), w = 2.
     ĥ = sqrt(0.23 · Ω0² / π · Φh(Ω0)) · √L. Book check p. 340: L = 10 m, Φh = 4 cm³ → 0.17 cm. */
  function heightFromRoad(PhiOmega0, L, Omega0 = 1) {
    return Math.sqrt(0.23 * Omega0 * Omega0 / Math.PI * PhiOmega0) * Math.sqrt(L);
  }

  function deriv(p, h, s) {
    const [z1, z2, z3, v1, v2, v3] = s;
    const F2 = p.k2 * (v2 - v1) + p.c2 * (z2 - z1);
    const F3 = p.m3 > 0 ? p.k3 * (v3 - v2) + p.c3 * (z3 - z2) : 0;
    const a1 = (F2 + p.c1 * (h - z1)) / p.m1;
    const a2 = (-F2 + F3) / p.m2;
    const a3 = p.m3 > 0 ? -F3 / p.m3 : a2;
    return [v1, v2, p.m3 > 0 ? v3 : v2, a1, a2, a3];
  }

  /* RK4 time simulation. Returns sampled arrays and peak values. tPre = flat road before the obstacle. */
  function simulate(p, o, opt = {}) {
    const ch = characteristics(p);
    const T = o.L / o.v, tPre = opt.tPre ?? 0.3;
    const tEnd = opt.tEnd ?? tPre + T + (opt.tail ?? 3.0);
    const dt = opt.dt ?? Math.min(5e-4, 1 / (40 * Math.max(ch.f1, exciteHz(o))));
    const every = Math.max(1, Math.round((opt.sample ?? 0.004) / dt));
    let s = [0, 0, 0, 0, 0, 0];
    const out = { t: [], h: [], z1: [], z2: [], z3: [], a2: [], a3: [], F: [] };
    const pk = { Fmax: -Infinity, Fmin: Infinity, a2max: -Infinity, a2min: Infinity, a3max: -Infinity, a3min: Infinity, tFmax: 0, tFmin: 0 };
    const hAt = (t) => obstacle(t - tPre, o);
    const n = Math.ceil(tEnd / dt);
    for (let i = 0; i <= n; i++) {
      const t = i * dt;
      const d = deriv(p, hAt(t), s);
      const h = hAt(t), F = p.c1 * (h - s[0]);
      if (F > pk.Fmax) { pk.Fmax = F; pk.tFmax = t; }
      if (F < pk.Fmin) { pk.Fmin = F; pk.tFmin = t; }
      pk.a2max = Math.max(pk.a2max, d[4]); pk.a2min = Math.min(pk.a2min, d[4]);
      pk.a3max = Math.max(pk.a3max, d[5]); pk.a3min = Math.min(pk.a3min, d[5]);
      if (i % every === 0) {
        out.t.push(t); out.h.push(h); out.z1.push(s[0]); out.z2.push(s[1]); out.z3.push(s[2]);
        out.a2.push(d[4]); out.a3.push(d[5]); out.F.push(F);
      }
      // RK4 step
      const k1 = d;
      const s2 = s.map((x, j) => x + dt / 2 * k1[j]), k2 = deriv(p, hAt(t + dt / 2), s2);
      const s3 = s.map((x, j) => x + dt / 2 * k2[j]), k3 = deriv(p, hAt(t + dt / 2), s3);
      const s4 = s.map((x, j) => x + dt * k3[j]), k4 = deriv(p, hAt(t + dt), s4);
      s = s.map((x, j) => x + dt / 6 * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
    }
    pk.a2abs = Math.max(pk.a2max, -pk.a2min);
    pk.a3abs = Math.max(pk.a3max, -pk.a3min);
    pk.Fabs = Math.max(pk.Fmax, -pk.Fmin);
    // validity after the book (p. 382): wheel keeps contact, occupant stays on the seat
    pk.wheelContact = pk.Fmin >= -p.Fzstat;
    pk.seated = p.m3 > 0 ? pk.a3min >= -G : pk.a2min >= -G;
    out.peaks = pk; out.tPre = tPre; out.T = T; out.dt = dt; out.ch = ch;
    return out;
  }

  /* peak responses over a sweep of excitation frequencies at constant v (L = v/f).
     heightRule: {kind:'const', hh} or {kind:'road', Phi} (eq. 13.24) */
  function sweep(p, v, rule, freqs, sign = 1) {
    return freqs.map((f) => {
      const L = v / f;
      const hh = rule.kind === 'road' ? heightFromRoad(rule.Phi, L) : rule.hh;
      const r = simulate(p, { hh, L, v, sign }, { tail: 2.5, sample: 1 }).peaks;
      return { f, L, hh, F: r.Fabs, a2: r.a2abs, a3: r.a3abs, Fmin: r.Fmin, a3min: r.a3min, wheelContact: r.wheelContact, seated: r.seated };
    });
  }

  const api = { G, BASE, VEHICLES, TAB_13_2, characteristics, obstacle, exciteHz, heightFromRoad, simulate, sweep };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SpeedBump = api;
})(this);
