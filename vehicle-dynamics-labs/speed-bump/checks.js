/* Lab 12 · checks against the book. Used by tests/verify.mjs and by the "Model & checks" tab.
   kind 'check' must pass; kind 'deviation' records a known difference (shown, not failed). */
(function (root) {
  'use strict';
  function run(M) {
    const out = [];
    const add = (kind, name, book, model, ok) => out.push({ kind, name, book, model, ok: !!ok });
    const near = (a, b, rel) => Math.abs(a - b) <= Math.abs(b) * rel;
    const p = M.VEHICLES[0].p, ch = M.characteristics(p);

    add('check', 'Veh. 1 natural frequencies ν1, ν2, ν3 (Tab. 13.2 uses 11 / 1.5 / 3.0 Hz)', '11.0 · 1.5 · 3.0 Hz',
      `${ch.f1.toFixed(2)} · ${ch.f2.toFixed(2)} · ${ch.f3.toFixed(2)} Hz`,
      near(ch.f1, 11, 0.01) && near(ch.f2, 1.5, 0.02) && near(ch.f3, 3.0, 0.01));

    const h10 = M.heightFromRoad(4e-6, 10), h100 = M.heightFromRoad(4e-6, 100);
    add('check', 'Eq. 13.24 / 11.97 example: Φh = 4 cm³, L = 10 m and 100 m (p. 345)', '0.17 · 0.54 cm',
      `${(h10 * 100).toFixed(3)} · ${(h100 * 100).toFixed(3)} cm`, near(h10 * 100, 0.17, 0.02) && near(h100 * 100, 0.54, 0.02));

    for (const r of M.TAB_13_2) {
      const f = 30 / r.L;
      add('check', `Tab. 13.2 obstacle L = ${r.L} m at 30 m/s → ω/2π`, `${r.f} Hz`, `${f.toFixed(2)} Hz`, near(f, r.f, 0.04));
    }

    const ratios = M.TAB_13_2.map((r) => r.hh / M.heightFromRoad(512e-6, r.L));
    add('deviation', 'Tab. 13.2 ĥ against eq. 13.24 with Φh = 512 cm³', 'ratio 1.00', ratios.map((x) => x.toFixed(2) + '×').join(' · '),
      ratios.every((x) => x > 1.7 && x < 2.4));

    const sims = M.TAB_13_2.map((r) => M.simulate(p, { hh: r.hh, L: r.L, v: 30, sign: 1 }).peaks);
    const [s15, s3, s11, s25] = sims;
    add('check', 'Fig. 13.5b (1.5 Hz): Fdyn extremes', '≈ +1700 / −2100 N',
      `${s15.Fmax.toFixed(0)} / ${s15.Fmin.toFixed(0)} N`, near(s15.Fmax, 1700, 0.15) && near(s15.Fmin, -2100, 0.15));
    add('check', 'Fig. 13.5e (3 Hz): Fdyn extremes', '≈ +1300 / −1800 N',
      `${s3.Fmax.toFixed(0)} / ${s3.Fmin.toFixed(0)} N`, near(s3.Fmax, 1300, 0.15) && near(s3.Fmin, -1800, 0.15));
    add('check', 'Fig. 13.5c (1.5 Hz): seat acceleration z̈3 reaches about ±10 m/s²', '≈ ±10 m/s²',
      `+${s15.a3max.toFixed(1)} / ${s15.a3min.toFixed(1)} m/s²`, s15.a3max > 8 && s15.a3max < 11 && s15.a3min < -8.5 && s15.a3min > -11.5);
    add('check', 'Long obstacles: seat accel. above body accel. (1.5 and 3 Hz)', '|z̈3| > |z̈2|',
      `${s15.a3abs.toFixed(1)} > ${s15.a2abs.toFixed(1)} · ${s3.a3abs.toFixed(1)} > ${s3.a2abs.toFixed(1)}`,
      s15.a3abs > s15.a2abs && s3.a3abs > s3.a2abs);
    add('check', 'Short obstacles: body accel. above seat accel. (11 and 25 Hz)', '|z̈2| > |z̈3|',
      `${s11.a2abs.toFixed(1)} > ${s11.a3abs.toFixed(1)} · ${s25.a2abs.toFixed(1)} > ${s25.a3abs.toFixed(1)}`,
      s11.a2abs > s11.a3abs && s25.a2abs > s25.a3abs);
    add('check', 'Largest wheel-load swing at the wheel frequency 11 Hz', 'max at 11 Hz',
      sims.map((s) => s.Fabs.toFixed(0)).join(' · ') + ' N', s11.Fabs > Math.max(s15.Fabs, s3.Fabs, s25.Fabs));
    add('check', 'Wheel stays on the road at 1.5 and 3 Hz', 'Fdyn ≥ −2820 N',
      `${s15.Fmin.toFixed(0)} · ${s3.Fmin.toFixed(0)} N`, s15.wheelContact && s3.wheelContact);
    add('deviation', 'Fig. 13.5f (3 Hz): lowest seat acceleration (text: below g in all cases; figure clipped at −10)', '> −9.81 m/s²',
      `${s3.a3min.toFixed(1)} m/s²`, s3.a3min < -11);
    add('deviation', 'Fig. 13.5h (11 Hz): lowest Fdyn', '≈ −2700 N, no lift-off', `${s11.Fmin.toFixed(0)} N`, s11.Fmin < -3000);

    // model properties
    const hole = M.simulate(p, { hh: 0.043, L: 10, v: 30, sign: -1 }).peaks;
    add('check', 'Pothole = bump mirrored about the time axis (p. 382)', 'Fmin(hole) = −Fmax(bump)',
      `${hole.Fmin.toFixed(1)} vs ${(-s3.Fmax).toFixed(1)} N`, Math.abs(hole.Fmin + s3.Fmax) < 1e-6 * s3.Fmax + 1e-6);
    const dbl = M.simulate(p, { hh: 0.086, L: 10, v: 30 }).peaks;
    add('check', 'Linear: double height → double response', '2.000×', `${(dbl.Fabs / s3.Fabs).toFixed(4)}×`, Math.abs(dbl.Fabs / s3.Fabs - 2) < 1e-6);
    const fine = M.simulate(p, { hh: 0.018, L: 2.72, v: 30 }, { dt: 1e-4 }).peaks;
    add('check', 'Time step: 0.1 ms run vs default (11 Hz case)', '< 0.5 %',
      `${(Math.abs(fine.Fmin / s11.Fmin - 1) * 100).toFixed(3)} %`, Math.abs(fine.Fmin / s11.Fmin - 1) < 0.005);
    const run = M.simulate(p, { hh: 0.062, L: 20, v: 30 });
    const n = run.F.length, tailMax = Math.max(...run.F.slice(Math.floor(n * 0.92)).map(Math.abs));
    add('check', 'Response decays after the obstacle (last 8 % of the run)', '< 3 % of peak',
      `${(tailMax / run.peaks.Fabs * 100).toFixed(2)} %`, tailMax < 0.03 * run.peaks.Fabs);
    return out;
  }
  const api = { run };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SpeedBumpChecks = api;
})(this);
