/* Model checks for the Wind Tunnel Lab. Run: node tests/verify.mjs
   Every check compares the app's own formulas with a value worked out by hand (shown in the
   check name or the comment). These tests check the lab's formulas, not any standard. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const M = require(path.resolve(here, '..', 'model.js'));

let passed = 0;
const near = (a, b, tol) => Math.abs(a - b) <= tol;
function check(name, fn) { fn(); passed++; console.log(`  [PASS] ${name}`); }

/* ---------- air ---------- */
check('air at 15 °C, 101325 Pa: ρ = 101325/(287·288.15) = 1.2252 kg/m³, a = √(1.4·287·288.15) = 340.26 m/s', () => {
  const s = M.airState(288.15, 101325);
  assert.ok(near(s.rho, 1.22523, 1e-4), 'rho ' + s.rho);
  assert.ok(near(s.a, 340.264, 1e-2), 'a ' + s.a);
});
check('Sutherland: μ(20 °C) = 1.80e-5 (reference); μ(15 °C) = 1.8e-5·(288.15/293.15)^1.5·403.15/398.15 = 1.7762e-5 Pa·s', () => {
  assert.ok(near(M.viscosity(293.15), 1.80e-5, 1e-12));
  assert.ok(near(M.viscosity(288.15), 1.7762e-5, 2e-9), 'mu ' + M.viscosity(288.15));
});

/* ---------- 1 · circuit ---------- */
const base = { U: 40, CR: 9, ADR: 3, T: 288.15, p: 101325, At: 1 };
check('continuity: U = 40 m/s, CR = 9, ADR = 3 → U1 = 40/9 = 4.444 m/s, U3 = 40/3 = 13.333 m/s', () => {
  const r = M.circuit(Object.assign({ circuit: 'closed' }, base));
  assert.ok(near(r.U1, 4.4444, 1e-4) && near(r.U3, 13.3333, 1e-4));
});
check('q = ½·1.22523·40² = 980.18 Pa; Ma = 40/340.26 = 0.1176 → incompressible OK', () => {
  const r = M.circuit(Object.assign({ circuit: 'closed' }, base));
  assert.ok(near(r.q, 980.18, 0.02), 'q ' + r.q);
  assert.ok(near(r.Ma, 0.11756, 1e-4));
  assert.equal(r.incompressibleOK, true);
});
check('Ma check flips: U = 110 m/s at 15 °C → Ma = 110/340.26 = 0.323 ≥ 0.3 → CHECK', () => {
  const r = M.circuit(Object.assign({ circuit: 'closed' }, base, { U: 110 }));
  assert.ok(near(r.Ma, 0.32328, 1e-4));
  assert.equal(r.incompressibleOK, false);
});
check('unit Reynolds number: ρU/μ = 1.22523·40/1.7762e-5 = 2.759e6 per m', () => {
  const r = M.circuit(Object.assign({ circuit: 'closed' }, base));
  assert.ok(near(r.reUnit / 1e6, 2.7593, 2e-3), 'Re/m ' + r.reUnit);
});
check('fan power, closed: K = 0.10 + 2/81 = 0.12469; P = K·q·A·U = 0.12469·980.18·1·40 = 4888.7 W', () => {
  const r = M.circuit(Object.assign({ circuit: 'closed' }, base));
  assert.ok(near(r.K.total, 0.124691, 1e-6));
  assert.ok(near(r.fanPower, 4888.7, 1.0), 'P ' + r.fanPower);
});
check('fan power, open: K = 0.05 + 2/81 + 1/9 = 0.18580; P = 0.18580·39207 = 7284.8 W (exhaust loss)', () => {
  const r = M.circuit(Object.assign({ circuit: 'open' }, base));
  assert.ok(near(r.K.total, 0.185802, 1e-6));
  assert.ok(near(r.fanPower, 7284.8, 1.5), 'P ' + r.fanPower);
});
check('ideal settling-to-test pressure drop p1 − p2 = q(1 − 1/CR²) = 980.18·80/81 = 968.08 Pa', () => {
  const r = M.circuit(Object.assign({ circuit: 'closed' }, base));
  assert.ok(near(r.dp12, 968.08, 0.03));
});

/* ---------- 2 · balance ---------- */
const bal = { U: 30, alphaDeg: 5, xref: 0.25, c: 0.2, b: 1.0, CD0: 0.01, e: 0.9, CLmax: 1.2, rho: 1.225 };
check('lift slope AR = 5: a = 2π/(1 + 2π/(5π)) = 2π/1.4 = 4.4880 /rad; CL(5°) = 4.4880·0.087266 = 0.39166', () => {
  const r = M.balance(bal);
  assert.ok(near(r.a, 4.48799, 1e-5));
  assert.ok(near(r.CL, 0.39166, 1e-5));
});
check('drag polar: CD = 0.01 + 0.39166²/(π·0.9·5) = 0.01 + 0.010851 = 0.020851', () => {
  const r = M.balance(bal);
  assert.ok(near(r.CD, 0.020851, 2e-6), 'CD ' + r.CD);
});
check('forces: q = ½·1.225·30² = 551.25 Pa, S = 0.2 m² → L = 551.25·0.2·0.39166 = 43.18 N', () => {
  const r = M.balance(bal);
  assert.ok(near(r.L, 43.181, 0.01), 'L ' + r.L);
});
check('moment about c/4 is zero; about the leading edge Cm = −CN/4 (thin-airfoil cm,le = −cl/4), forces unchanged', () => {
  const r1 = M.balance(bal), r0 = M.balance(Object.assign({}, bal, { xref: 0 }));
  assert.ok(near(r1.Cm, 0, 1e-15));
  assert.ok(near(r0.Cm, -r0.CN / 4, 1e-15));
  assert.ok(near(r0.CN, 0.39166 * Math.cos(5 * M.DEG) + 0.020851 * Math.sin(5 * M.DEG), 1e-5));
  assert.ok(near(r0.L, r1.L, 1e-12) && near(r0.D, r1.D, 1e-12));
});
check('reference at 0.5c, α = 5°: M = q·S·c·CN·0.25 = 551.25·0.2·0.2·0.39200·0.25 = 2.161 N·m (nose-up)', () => {
  const r = M.balance(Object.assign({}, bal, { xref: 0.5 }));
  assert.ok(near(r.M, 2.1612, 2e-3), 'M ' + r.M);
});
check('stall cap: α = 20° → CL_lin = 4.488·0.349 = 1.567 > 1.2 → CL = 1.2, stalled', () => {
  const r = M.balance(Object.assign({}, bal, { alphaDeg: 20 }));
  assert.equal(r.stalled, true);
  assert.equal(r.CL, 1.2);
  assert.ok(near(r.alphaStallDeg, 15.320, 1e-3), 'stall angle 1.2/4.48799 rad = 15.320° ' + r.alphaStallDeg);
});
check('CSV export: header row + quoted fields', () => {
  const csv = M.toCSV([{ a: 1, b: 'x,y' }], [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]);
  assert.equal(csv, 'A,B\n1,"x,y"\n');
});

/* ---------- 3 · similarity ---------- */
const sim = { n: 10, Up: 30, Lp: 2, T: 288.15, p: 101325, k: 1 };
check('Re matching in the same air: n = 10, Up = 30 m/s → Um = 300 m/s, Ma = 300/340.26 = 0.882 → FAIL', () => {
  const r = M.similarity(sim);
  assert.ok(near(r.Ureq, 300, 1e-9));
  assert.ok(near(r.MaReq, 0.88167, 1e-4));
  assert.equal(r.maOK, false);
  assert.equal(r.reMatched, false);
});
check('capped at Ma 0.3: Um = 0.3·340.26 = 102.08 m/s → Re ratio = 102.08/300 = 0.3403', () => {
  const r = M.similarity(sim);
  assert.ok(near(r.reRatio, 0.34026, 1e-4), 'ratio ' + r.reRatio);
});
check('pressurised tunnel k = 10: Um = 30 m/s, Ma = 0.088, Re ratio = 1 → PASS; k_min = 300/102.08 = 2.939', () => {
  const r = M.similarity(Object.assign({}, sim, { k: 10 }));
  assert.ok(near(r.Ureq, 30, 1e-9) && r.maOK && r.reMatched);
  assert.ok(near(r.reRatio, 1, 1e-12));
  assert.ok(near(r.kMin, 2.9389, 1e-3));
});

/* ---------- 4 · nozzle ---------- */
check('area–Mach: M = 2 → A/A* = ½·[(2/2.4)(1.8)]³ = 1.6875 (table 1.687)', () => {
  assert.ok(near(M.areaRatio(2), 1.6875, 1e-12));
});
check('isentropic M = 2: p/p0 = 1.8^−3.5 = 0.12780, T/T0 = 1/1.8 = 0.5556, ρ/ρ0 = 1.8^−2.5 = 0.23005', () => {
  assert.ok(near(M.pRatio(2), 0.127805, 1e-6));
  assert.ok(near(M.tRatio(2), 0.555556, 1e-6));
  assert.ok(near(M.rhoRatio(2), 0.230048, 1e-6));
});
check('area–Mach: M = 0.5 → A/A* = 2·(0.875)³ = 1.33984 (table 1.340); M = 1 → 1', () => {
  assert.ok(near(M.areaRatio(0.5), 1.339844, 1e-6));
  assert.ok(near(M.areaRatio(1), 1, 1e-12));
});
check('inverse, both branches: A/A* = 1.6875 → M = 2 (supersonic) and M = 0.3722 (subsonic)', () => {
  assert.ok(near(M.machFromArea(1.6875, 'sup'), 2, 1e-9));
  const ms = M.machFromArea(1.6875, 'sub');
  assert.ok(near(M.areaRatio(ms), 1.6875, 1e-9));
  assert.ok(ms > 0.37 && ms < 0.375, 'Msub ' + ms);
});
check('nozzle: M = 1 at the throat, exit Ae/A* = 1.6875 on the supersonic branch → Me = 2, pe/p0 = 0.1278', () => {
  const r = M.nozzle({ Ain: 2.5, Ae: 1.6875, branch: 'sup', N: 101 });
  const th = r.pts.find(q => Math.abs(q.x - r.xt) < 1e-9);
  assert.equal(th.M, 1);
  assert.ok(near(r.exit.M, 2, 1e-8) && near(r.exit.p, 0.127805, 1e-6));
  for (let i = 1; i < r.pts.length; i++) assert.ok(r.pts[i].M >= r.pts[i - 1].M - 1e-12, 'M rises monotonically');
});

console.log(`\n${passed} checks passed.`);
