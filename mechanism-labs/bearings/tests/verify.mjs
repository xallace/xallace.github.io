/* Model checks for Bearing Lab. Run: node tests/verify.mjs
   Tests the app's own formulas against hand-calculated values (not conformity with any standard). */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const M = require(path.resolve(here, '..', 'model.js'));

let passed = 0;
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const relNear = (a, b, rel = 1e-6) => Math.abs(a - b) <= Math.max(1e-12, Math.abs(b) * rel);
function check(name, fn) { fn(); passed++; console.log(`  [PASS] ${name}`); }

/* ---------- 1. Bearing types & load-mix selection ---------- */
check('1. Catalog contains all 9 rolling-bearing types', () => {
  assert.equal(M.BEARING_TYPES.length, 9);
  const ids = M.BEARING_TYPES.map(b => b.id);
  for (const id of ['deep-groove', 'angular-contact', 'self-aligning-ball', 'cylindrical-roller',
    'needle-roller', 'spherical-roller', 'tapered-roller', 'thrust-ball', 'spherical-roller-thrust']) {
    assert.ok(ids.includes(id), `missing ${id}`);
  }
});

check('2. Pure radial load (axialFraction=0) marks thrust ball Unsuitable and cylindrical roller Recommended', () => {
  const res = M.evaluateTypes(0, false);
  const byId = Object.fromEntries(res.map(r => [r.id, r]));
  assert.equal(byId['thrust-ball'].status, 'Unsuitable');
  assert.equal(byId['cylindrical-roller'].status, 'Recommended');
  assert.equal(byId['needle-roller'].status, 'Recommended');
  assert.equal(byId['deep-groove'].status, 'Recommended');
});

check('3. Pure axial load (axialFraction=1) marks needle/cylindrical Unsuitable and thrust bearings Recommended', () => {
  const res = M.evaluateTypes(1, false);
  const byId = Object.fromEntries(res.map(r => [r.id, r]));
  assert.equal(byId['needle-roller'].status, 'Unsuitable');
  assert.equal(byId['cylindrical-roller'].status, 'Unsuitable');
  assert.equal(byId['thrust-ball'].status, 'Recommended');
  assert.equal(byId['spherical-roller-thrust'].status, 'Recommended');
});

check('4. Misalignment demand filters out rigid bearings and recommends spherical/self-aligning types', () => {
  const res = M.evaluateTypes(0.2, true);
  const byId = Object.fromEntries(res.map(r => [r.id, r]));
  assert.equal(byId['spherical-roller'].status, 'Recommended');
  assert.equal(byId['self-aligning-ball'].status, 'Recommended');
  assert.equal(byId['deep-groove'].status, 'Unsuitable');
  assert.equal(byId['tapered-roller'].status, 'Unsuitable');
});

/* ---------- 2. Bearing kinematics (Harris Ch. 10; Mobley pp. 156-157) ---------- */
check('5. Radial bearing (α=0°, n=1200 rpm, d=10, Dpw=50, Z=9): γ=0.2, FTF=8 Hz, BPFO=72 Hz, BPFI=108 Hz', () => {
  // fi = 1200/60 = 20 Hz, γ = 10/50 = 0.2
  // FTF = (20/2)*(1 - 0.2) = 8 Hz; nc = 480 rpm
  // BPFO = 9 * 8 = 72 Hz; BPFI = (9/2)*20*(1 + 0.2) = 108 Hz
  // BSF = (50/(2*10))*20*(1 - 0.04) = 2.5 * 20 * 0.96 = 48 Hz
  const k = M.kinematics({ n: 1200, no: 0, d: 10, Dpw: 50, Z: 9, alphaDeg: 0 });
  assert.ok(near(k.gamma, 0.2));
  assert.ok(near(k.fc, 8));
  assert.ok(near(k.nc, 480));
  assert.ok(near(k.ftf, 8));
  assert.ok(near(k.bpfo, 72));
  assert.ok(near(k.bpfi, 108));
  assert.ok(near(k.bsf, 48));
  assert.ok(near(k.bsfDefect, 96));
});

check('6. BPFO + BPFI equals Z * |fi - fo| for arbitrary contact angle α=30°', () => {
  const k = M.kinematics({ n: 1800, no: 0, d: 12, Dpw: 60, Z: 11, alphaDeg: 30 });
  // fi = 30 Hz, Z*fi = 330 Hz; γ = (12/60)*cos(30°) = 0.2 * √3/2 = 0.1732050808
  assert.ok(near(k.gamma, 0.2 * Math.sqrt(3) / 2, 1e-9));
  assert.ok(near(k.bpfo + k.bpfi, 11 * 30, 1e-9));
});

check('7. Ball spin sense is opposite to inner ring (no-slip rolling at both races for α=0°)', () => {
  const k = M.kinematics({ n: 1500, no: 0, d: 10, Dpw: 60, Z: 10, alphaDeg: 0 });
  assert.ok(k.omegaC > 0 && k.omegaBRel < 0);
  // Check exact zero-slip world velocity at outer race (R_o = 35 mm): v_c + omegaBWorld*(d/2) == 0
  const vOuterBall = k.omegaC * (60 / 2) + k.omegaBWorld * (10 / 2);
  assert.ok(near(vOuterBall, 0, 1e-9));
  // Check exact zero-slip world velocity at inner race (R_i = 25 mm): v_c - omegaBWorld*(d/2) == omegaI * R_i
  const vInnerBall = k.omegaC * (60 / 2) - k.omegaBWorld * (10 / 2);
  const vInnerRace = k.omegaI * ((60 - 10) / 2);
  assert.ok(near(vInnerBall, vInnerRace, 1e-9));
});

check('8. Outer-ring rotation (n=0, no=1200 rpm, d=10, Dpw=50, α=0°): cage nc=720 rpm (> 0.5·no) and no slip', () => {
  // Harris Eq. 10.9: nc = 0.5 * 1200 * (1 + 0.2) = 720 rpm (fc = 12 Hz)
  // Harris Eq. 10.13: nbRel = (50/20)*(1 - 0.04)*(1200) = +2880 rpm (same sense as outer ring)
  const k = M.kinematics({ n: 0, no: 1200, d: 10, Dpw: 50, Z: 9, alphaDeg: 0 });
  assert.ok(near(k.nc, 720));
  assert.ok(near(k.nbRel, 2880));
  // Outer contact velocity equals v_o = omegaO * 30
  const vOuterBall = k.omegaC * 25 + k.omegaBWorld * 5;
  assert.ok(near(vOuterBall, k.omegaO * 30, 1e-9));
  // Inner contact velocity equals 0
  const vInnerBall = k.omegaC * 25 - k.omegaBWorld * 5;
  assert.ok(near(vInnerBall, 0, 1e-9));
});

check('9. Thrust bearing (α=90°): γ=0, cage speed equals half shaft speed (Harris Eq. 10.16)', () => {
  const k = M.kinematics({ n: 1000, no: 0, d: 10, Dpw: 50, Z: 12, alphaDeg: 90 });
  assert.ok(near(k.gamma, 0, 1e-12));
  assert.ok(near(k.nc, 500, 1e-9));
  assert.ok(near(k.bpfo, k.bpfi, 1e-9));
});

check('10. Pitch-circle geometric fit check passes when clear and fails when Z·d ≥ π·Dpw', () => {
  // Clear case: Dpw=60 → π·Dpw ≈ 188.496 mm; Z=10, d=10 → Z·d = 100 mm, chord = 60*sin(18°) ≈ 18.541 mm > 10 mm
  const ok = M.kinematics({ n: 1200, d: 10, Dpw: 60, Z: 10, alphaDeg: 0 });
  assert.equal(ok.fitOk, true);
  assert.ok(near(ok.ballClearance, 60 * Math.sin(Math.PI / 10) - 10, 1e-9));
  // Fail case: Dpw=40 → π·Dpw ≈ 125.66 mm; Z=14, d=10 → Z·d = 140 mm > 125.66 mm
  const fail = M.kinematics({ n: 1200, d: 10, Dpw: 40, Z: 14, alphaDeg: 0 });
  assert.equal(fail.fitOk, false);
  assert.ok(fail.circMargin < 0);
});

/* ---------- 3. Basic rating life (Roloff/Matek §14.3.2 pp. 502-503) ---------- */
check('11. Ball bearing pure radial: C=30 kN, P=3 kN, n=1000 rpm → L10=1000×10^6 rev, L10h=16666.67 h', () => {
  // L10 = (30/3)^3 = 1000; L10h = (1e6 / 60000) * 1000 = 16666.6667 h
  const r = M.ratingLife({ type: 'ball', C: 30, Fr: 3, Fa: 0, X: 1, Y: 0, n: 1000, Lreq: 15000 });
  assert.equal(r.p, 3);
  assert.ok(near(r.P, 3));
  assert.ok(near(r.L10, 1000));
  assert.ok(near(r.L10h, 1e9 / 60000, 1e-6));
  assert.equal(r.pass, true);
});

check('12. Reference rating definition (Roloff/Matek p. 502): P=C at n=33 1/3 rpm → L10=1, L10h=500 h', () => {
  const r = M.ratingLife({ type: 'ball', C: 25, Fr: 25, Fa: 0, X: 1, Y: 0, n: 100 / 3, Lreq: 500 });
  assert.ok(near(r.L10, 1, 1e-12));
  assert.ok(near(r.L10h, 500, 1e-9));
  assert.equal(r.pass, true);
});

check('13. Combined load equivalent P = X·Fr + Y·Fa and FAIL verdict when L10h < Lreq', () => {
  // Fr=5 kN, Fa=2 kN, X=0.56, Y=1.45 → P = 2.8 + 2.9 = 5.7 kN
  // C=35 kN, p=3 → L10 = (35/5.7)^3 = 231.5316...; at n=1500 rpm → L10h = 2572.57 h < 10000 h
  const r = M.ratingLife({ type: 'ball', C: 35, Fr: 5, Fa: 2, X: 0.56, Y: 1.45, n: 1500, Lreq: 10000 });
  assert.ok(near(r.P, 5.7, 1e-9));
  assert.ok(relNear(r.L10, Math.pow(35 / 5.7, 3), 1e-9));
  assert.ok(relNear(r.L10h, (1e6 / 90000) * Math.pow(35 / 5.7, 3), 1e-9));
  assert.equal(r.pass, false);
});

check('14. Roller bearing exponent p = 10/3: C=80 kN, P=10 kN, n=1000 rpm → L10=8^(10/3)=1024', () => {
  // 8^(10/3) = (2^3)^(10/3) = 2^10 = 1024 exact!
  // L10h = (1e6 / 60000) * 1024 = 17066.6667 h
  const r = M.ratingLife({ type: 'roller', C: 80, Fr: 10, Fa: 0, X: 1, Y: 0, n: 1000, Lreq: 16000 });
  assert.ok(near(r.p, 10 / 3, 1e-12));
  assert.ok(near(r.L10, 1024, 1e-9));
  assert.ok(near(r.L10h, 1024 * 1e6 / 60000, 1e-6));
  assert.equal(r.pass, true);
});

check('15. Required capacity Creq inverts L10h back to Lreq exactly', () => {
  const r = M.ratingLife({ type: 'roller', C: 50, Fr: 8, Fa: 0, X: 1, Y: 0, n: 1200, Lreq: 20000 });
  const rCheck = M.ratingLife({ type: 'roller', C: r.Creq, Fr: 8, Fa: 0, X: 1, Y: 0, n: 1200, Lreq: 20000 });
  assert.ok(relNear(rCheck.L10h, 20000, 1e-9));
});

/* ---------- 4. Hertzian contact: point vs line (Niemann Tab. 13.1; Roloff §4.4; Harris §6.3) ---------- */
check('16. Reduced modulus E* for steel/steel (E=210000 MPa, ν=0.30) equals 115384.615 MPa', () => {
  // E* = E / (2 * (1 - ν^2)) = 210000 / 1.82 = 115384.6153846... MPa
  const EStar = M.reducedModulus(210000, 0.3, 210000, 0.3);
  assert.ok(near(EStar, 210000 / 1.82, 1e-6));
});

check('17. Point contact matches Niemann Tab. 13.1 steel/steel sphere-on-flat coefficient 2176·K^(1/3)', () => {
  // F = 1000 N, R = 5 mm (D1 = 10 mm) → K = F / D1^2 = 10 N/mm^2
  // Exact: p0 = (6 * 1000 * (210000/1.82)^2 / (π^3 * 25))^(1/3) = 4687.213... MPa
  // Niemann Tab. 13.1 rounded constant: 2175.6 * 10^(1/3) = 4687.2 MPa; p0 = 1.5 * pm
  const h = M.hertzContact({ F: 1000, R: 5, L: 10, E1: 210000, nu1: 0.3, E2: 210000, nu2: 0.3, pAllow: 4000 });
  const expectedA = Math.cbrt((3 * 1000 * 5) / (4 * (210000 / 1.82)));
  const expectedP0 = (3 * 1000) / (2 * Math.PI * expectedA * expectedA);
  assert.ok(near(h.point.a, expectedA, 1e-9));
  assert.ok(near(h.point.p0, expectedP0, 1e-6));
  assert.ok(near(h.point.p0, 1.5 * h.point.pm, 1e-6));
  assert.ok(relNear(h.point.p0, 2175.6 * Math.cbrt(10), 5e-4));
  assert.equal(h.point.pass, false); // 4687 MPa > 4000 MPa
});

check('18. Line contact matches Niemann Tab. 13.1 steel/steel cylinder-on-flat coefficient 271·K^(1/2)', () => {
  // F = 1000 N, R = 5 mm (D1 = 10 mm), L = 10 mm → K = F / (D1 * L) = 10 N/mm^2
  // Exact: p0 = sqrt(1000 * E* / (π * 5 * 10)) = 857.080... MPa
  // Niemann Tab. 13.1: 271.03 * sqrt(10) = 857.08 MPa; p0 = (4/π) * pm
  const h = M.hertzContact({ F: 1000, R: 5, L: 10, E1: 210000, nu1: 0.3, E2: 210000, nu2: 0.3, pAllow: 4000 });
  const expectedB = Math.sqrt((4 * 1000 * 5) / (Math.PI * 10 * (210000 / 1.82)));
  const expectedP0 = (2 * 1000) / (Math.PI * 10 * expectedB);
  assert.ok(near(h.line.b, expectedB, 1e-9));
  assert.ok(near(h.line.p0, expectedP0, 1e-6));
  assert.ok(near(h.line.p0, (4 / Math.PI) * h.line.pm, 1e-6));
  assert.ok(relNear(h.line.p0, 271.03 * Math.sqrt(10), 5e-4));
  assert.equal(h.line.pass, true); // 857 MPa <= 4000 MPa
  // Point pressure is ~5.47x higher than line pressure at same load & radius
  assert.ok(h.pressureRatio > 5.4 && h.pressureRatio < 5.55);
});

check('19. Scaling laws: doubling F scales p0_point by 2^(1/3) and p0_line by 2^(1/2)', () => {
  const h1 = M.hertzContact({ F: 1500, R: 6, L: 12 });
  const h2 = M.hertzContact({ F: 3000, R: 6, L: 12 });
  assert.ok(relNear(h2.point.p0 / h1.point.p0, Math.cbrt(2), 1e-9));
  assert.ok(relNear(h2.line.p0 / h1.line.p0, Math.SQRT2, 1e-9));
  assert.ok(relNear(h2.point.a / h1.point.a, Math.cbrt(2), 1e-9));
  assert.ok(relNear(h2.line.b / h1.line.b, Math.SQRT2, 1e-9));
});

console.log(`\n${passed} checks passed.`);
