#!/usr/bin/env node
/* ==========================================================================
   The Gear Room · Model verification suite
   Run: node gear-room/tests/verify.mjs
   ========================================================================== */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const M = require('../model.js');

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `expected ${a} ≈ ${b} (±${tol})`);

console.log('The Gear Room · involute kinematics checks');

check('involute(20°) matches tan(20°) - 20° in radians', () => {
  const rad20 = 20 * Math.PI / 180;
  near(M.involute(rad20), Math.tan(rad20) - rad20, 1e-12);
  near(M.involute(rad20), 0.0149043838673, 1e-9);
});

check('20T / 40T standard pair pitch, base, centre distance & contact ratio', () => {
  const p = M.gearPair(20, 40, 2);
  near(p.ra, 20, 1e-9);
  near(p.rb, 40, 1e-9);
  near(p.centre, 60, 1e-9);
  near(p.baseA, 20 * Math.cos(M.PRESSURE), 1e-9);
  near(p.baseB, 40 * Math.cos(M.PRESSURE), 1e-9);
  near(p.tipA, 22, 1e-9);
  near(p.tipB, 42, 1e-9);
  near(p.rootA, 17.5, 1e-9);
  near(p.rootB, 37.5, 1e-9);
  assert.equal(p.stubA, false);
  assert.equal(p.stubB, false);
  near(p.contactRatio, 1.6336, 0.005);
});

check('12T / 80T triggers mating tip interference shortening on large wheel', () => {
  const p = M.gearPair(12, 80, 2);
  assert.equal(p.stubA, false);
  assert.equal(p.stubB, true);
  assert.ok(p.tipB < p.rb + 2);
  assert.ok(p.contactRatio > 1.2, `contact ratio should remain > 1.2, got ${p.contactRatio}`);
});

check('shaftAngle enforces opposite rotation sense and exact speed ratio', () => {
  const p = M.gearPair(20, 40);
  const b0 = M.shaftAngle('b', 0, p, 1);
  const b1 = M.shaftAngle('b', 2 * Math.PI, p, 1);
  near(b1 - b0, -Math.PI, 1e-12); // 1 driver turn -> -0.5 follower turns
});

check('reversing drive crosses exact backlash lag = 2 * lag', () => {
  const p = M.gearPair(20, 40);
  const fwd = M.shaftAngle('b', 0.5, p, 1);
  const rev = M.shaftAngle('b', 0.5, p, -1);
  near(fwd - rev, 2 * p.lag, 1e-12);
  assert.ok(p.lag > 0);
});

check('contactPoints stays strictly within [-approach, recess] across full rotation', () => {
  const p = M.gearPair(20, 40);
  for (let deg = 0; deg < 360; deg += 5) {
    const pts = M.contactPoints(p, M.radians(deg), 1);
    assert.ok(pts.length >= 1 && pts.length <= 2, `expected 1-2 contacts at ${deg}°, got ${pts.length}`);
    for (const t of pts) {
      assert.ok(t >= -p.approach - 1e-9 && t <= p.recess + 1e-9);
    }
  }
});

check('toothContour produces closed finite polygon with radii bounded by [root, tip]', () => {
  const p = M.gearPair(20, 40);
  const pts = M.toothContour(20, p.module, p.tipA);
  assert.ok(pts.length > 20 * 20, `expected dense tooth outline, got ${pts.length}`);
  for (const [x, y] of pts) {
    const r = Math.hypot(x, y);
    assert.ok(Number.isFinite(r));
    assert.ok(r >= p.rootA - 1e-5 && r <= p.tipA + 1e-5, `radius ${r} outside [${p.rootA}, ${p.tipA}]`);
  }
});

check('computeMetrics returns exact ratio, torque, hunting turns & speed sign', () => {
  const m = M.computeMetrics(20, 40, 2, false);
  assert.equal(m.ratioIn, 2);
  assert.equal(m.ratioOut, 1);
  assert.equal(m.category, 'Reduction');
  near(m.outputRpm, -1, 1e-12);
  near(m.torqueMultiple, 2, 1e-12);
  near(m.centreDistanceMm, 60, 1e-12);
  near(m.toothPassHz, 40 / 60, 1e-12);
  assert.equal(m.huntingTurns, 2);

  const mRev = M.computeMetrics(20, 40, 2, true);
  near(mRev.outputRpm, +1, 1e-12);

  const mPrime = M.computeMetrics(17, 29, 6, false);
  assert.equal(mPrime.huntingTurns, 29);
});

console.log(`→ ${passed}/${passed} checks passed`);
