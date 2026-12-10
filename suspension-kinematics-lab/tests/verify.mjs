/* Analytical verification suite for Suspension Kinematics Lab.
   Run: node tests/verify.mjs
   Verifies closed-form planar geometry, link-length conservation, ground contact convergence,
   MacPherson strut kinematics, Live-Axle/Watts/Coilover/CV mechanics, and EV mass balance. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const M = require(path.resolve(here, '..', 'model.js'));

let passed = 0;
const near = (a, b, tol = 1e-4) => Number.isFinite(a) && Math.abs(a - b) <= tol;
function check(name, fn) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

const ZERO_TRIM = { bodyRollDeg: 0, leftBump: 0, rightBump: 0 };

check('circle intersection matches exact 3-4-5 right triangle', () => {
  const pt = M.intersectCircles2D({ y: 0, z: 0 }, 5, { y: 4, z: 0 }, 3, true);
  assert.ok(near(pt.y, 4, 1e-9) && near(pt.z, 3, 1e-9));
});

check('line intersection handles perpendicular axes and detects parallel lines', () => {
  const hit = M.intersectLines2D({ y: 0, z: 2 }, { y: 10, z: 2 }, { y: 5, z: -4 }, { y: 5, z: 8 });
  assert.ok(near(hit.y, 5, 1e-9) && near(hit.z, 2, 1e-9) && !hit.parallel);
  const par = M.intersectLines2D({ y: 0, z: 0 }, { y: 10, z: 0 }, { y: 0, z: 5 }, { y: 10, z: 5 });
  assert.equal(par.parallel, true);
});

check('285/70R17 tire dimensions match ISO metric formula exactly', () => {
  const t = M.computeTireMetrics({ sectionWidth: 285, aspectRatio: 70, rimIn: 17, staticDeflection: 15 });
  assert.ok(near(t.rimDia, 431.8, 1e-6));
  assert.ok(near(t.sidewall, 199.5, 1e-6));
  assert.ok(near(t.outerDia, 830.8, 1e-6));
  assert.ok(near(t.loadedRadius, 400.4, 1e-6));
});

check('all 4 presets solve cleanly at static ride height with zero ground-contact residual', () => {
  for (const [id, p] of Object.entries(M.PRESETS)) {
    const f = M.solveAxle(p.front, ZERO_TRIM);
    const r = M.solveAxle(p.rear, ZERO_TRIM);
    assert.equal(f.valid, true, `${id} front failed`);
    assert.equal(r.valid, true, `${id} rear failed`);
    assert.ok(near(f.left.contact.z, 0, 1e-4) && near(f.right.contact.z, 0, 1e-4), `${id} front contact Z`);
    assert.ok(near(f.rc.y, 0, 1e-4), `${id} front static RC.y should be 0`);
    assert.ok(near(f.left.camberDeg, f.right.camberDeg, 1e-4), `${id} front camber symmetry`);
  }
});

check('SLA link lengths & ball-joint span remain strictly conserved across +4° roll & asymmetric bump', () => {
  const axle = M.PRESETS.desert_ev_baseline.front;
  const trim = { bodyRollDeg: 4, leftBump: -45, rightBump: 65 };
  const res = M.solveAxle(axle, trim);
  assert.equal(res.valid, true);
  assert.ok(near(M.dist2D(res.right.frameU, res.right.ubj), axle.ucaLength, 1e-4));
  assert.ok(near(M.dist2D(res.right.frameL, res.right.lbj), axle.lcaLength, 1e-4));
  assert.ok(near(M.dist2D(res.left.frameU, res.left.ubj), axle.ucaLength, 1e-4));
  assert.ok(near(M.dist2D(res.left.frameL, res.left.lbj), axle.lcaLength, 1e-4));
  assert.ok(near(res.left.contact.z, -45, 1e-4));
  assert.ok(near(res.right.contact.z, 65, 1e-4));
});

check('Desert Rally EV front SLA matches CAD track (~1765 mm), positive RC, and negative jounce camber gain', () => {
  const p = M.PRESETS.desert_ev_baseline;
  const res = M.solveAxle(p.front, ZERO_TRIM);
  assert.ok(res.trackWidth > 1700 && res.trackWidth < 1830, `track=${res.trackWidth}`);
  assert.ok(res.rc.z >= 100 && res.rc.z <= 210, `rc.z=${res.rc.z}`);
  assert.ok(res.camberGainPer100mm < -0.4, `camberGain=${res.camberGainPer100mm}`);
  assert.ok(near(res.steering.tieDeltaR, 0, 1e-4), 'static tie-rod delta should be 0');
});

check('Desert Rally EV tuned preset delivers stronger camber gain & tighter scrub than baseline', () => {
  const base = M.solveAxle(M.PRESETS.desert_ev_baseline.front, ZERO_TRIM);
  const tuned = M.solveAxle(M.PRESETS.desert_ev_tuned.front, ZERO_TRIM);
  assert.ok(tuned.camberGainPer100mm < base.camberGainPer100mm,
    `tuned (${tuned.camberGainPer100mm.toFixed(2)}) should be more negative than base (${base.camberGainPer100mm.toFixed(2)})`);
  assert.ok(Math.abs(tuned.right.scrubRadius) < Math.abs(base.right.scrubRadius),
    `tuned scrub (${tuned.right.scrubRadius.toFixed(1)}) should be tighter than base (${base.right.scrubRadius.toFixed(1)})`);
});

check('MacPherson strut solver conserves LCA length and shortens strut monotonically in jounce', () => {
  const axle = M.PRESETS.street_macpherson.front;
  const s0 = M.solveAxle(axle, ZERO_TRIM);
  const sUp = M.solveAxle(axle, { bodyRollDeg: 0, leftBump: 50, rightBump: 50 });
  const sDn = M.solveAxle(axle, { bodyRollDeg: 0, leftBump: -50, rightBump: -50 });
  assert.ok(s0.valid && sUp.valid && sDn.valid);
  assert.ok(near(M.dist2D(sUp.right.frameL, sUp.right.lbj), axle.lcaLength, 1e-4));
  assert.ok(sUp.right.strutLen < s0.right.strutLen - 35, 'strut must compress in bump');
  assert.ok(sDn.right.strutLen > s0.right.strutLen + 35, 'strut must extend in droop');
});

check('Live Axle + Watts rear solver matches static 913 mm coilover & triggers Milestone 16 bump-stop/liner/binding gates', () => {
  const rear = M.PRESETS.desert_ev_baseline.rear;
  const s0 = M.solveAxle(rear, ZERO_TRIM);
  assert.ok(near(s0.shocks.staticLen, 913.1, 1.0), `static shock=${s0.shocks.staticLen}`);
  assert.equal(s0.shocks.bumpStopContact, false);
  assert.equal(s0.shocks.tireLinerContact, false);
  assert.ok(near(s0.watts.rigidUpperLinkConflictMm, 0, 1e-4));

  const sBump = M.solveAxle(rear, { bodyRollDeg: 0, leftBump: 120, rightBump: 120 });
  assert.equal(sBump.shocks.bumpStopContact, true, '120 mm bump engages bump stop');
  assert.equal(sBump.shocks.tireLinerContact, false, '120 mm bump clears 140 mm liner');

  const sDeep = M.solveAxle(rear, { bodyRollDeg: 0, leftBump: 148, rightBump: 148 });
  assert.equal(sDeep.shocks.tireLinerContact, true, '148 mm bump hits tire-to-liner limit');

  const sCross = M.solveAxle(rear, { bodyRollDeg: 3, leftBump: -70, rightBump: 70 });
  assert.ok(sCross.watts.rigidUpperLinkConflictMm > 10,
    `crossed-axle conflict should be >10 mm, got ${sCross.watts.rigidUpperLinkConflictMm}`);
});

check('EV full-vehicle balance obeys static moment equilibrium for Pack 03 +809 mm forward shift', () => {
  const p = M.PRESETS.desert_ev_baseline;
  const f = M.solveAxle(p.front, ZERO_TRIM);
  const r = M.solveAxle(p.rear, ZERO_TRIM);
  const bal = M.solveVehicleBalance(p.vehicle, f, r);
  const expectedTransfer = 144 * 809 / 2921;
  assert.ok(near(bal.packShiftTransferKg, expectedTransfer, 1e-4),
    `transfer=${bal.packShiftTransferKg} vs expected=${expectedTransfer}`);
  assert.ok(near(bal.frontWeightPct + bal.rearWeightPct, 100, 1e-6));
  assert.ok(near(bal.leftWeightPct + bal.rightWeightPct, 100, 1e-6));
  assert.ok(bal.rollMomentArmMm > 100 && bal.rollMomentArmMm < 700);
});

check('Sweep engine & Fusion ISO-4130 CSV export produce valid finite series', () => {
  const p = M.PRESETS.desert_ev_baseline;
  const pts = M.runSweep(p.front, ZERO_TRIM, 'bodyRollDeg', 'rcZ', -5, 5, 21);
  assert.equal(pts.length, 21);
  assert.ok(pts.every(pt => Number.isFinite(pt.y)));
  const f = M.solveAxle(p.front, ZERO_TRIM);
  const r = M.solveAxle(p.rear, ZERO_TRIM);
  const rows = M.buildFusionHardpointRows(p, f, r);
  assert.ok(rows.length >= 12);
  const csv = M.exportFusionCSV(rows);
  assert.ok(csv.startsWith('Group,Hardpoint,X_mm_ISO4130_Rear,Y_mm_ISO4130_Right,Z_mm_ISO4130_Up'));
});

check('Topology conversion (SLA <-> MacPherson <-> Live Axle) keeps camber, KPI & assembly realistic across all presets', () => {
  const allTopos = [M.TOPOLOGIES.SLA, M.TOPOLOGIES.MACPHERSON, M.TOPOLOGIES.LIVE_WATTS];
  for (const [id, preset] of Object.entries(M.PRESETS)) {
    for (const axleKey of ['front', 'rear']) {
      for (const target of allTopos) {
        const converted = M.convertAxleTopology(preset[axleKey], target);
        const res = M.solveAxle(converted, ZERO_TRIM);
        assert.equal(res.valid, true, `${id}.${axleKey} -> ${target} failed to solve`);
        if (target !== M.TOPOLOGIES.LIVE_WATTS) {
          assert.ok(Math.abs(res.right.camberDeg) < 3.5,
            `${id}.${axleKey} -> ${target} unrealistic camber=${res.right.camberDeg.toFixed(2)}`);
          assert.ok(res.right.kpiDeg >= 5 && res.right.kpiDeg <= 18,
            `${id}.${axleKey} -> ${target} unrealistic KPI=${res.right.kpiDeg.toFixed(2)}`);
        }
      }
    }
  }
});

check('Jacking load lever amplification & v2 Setup JSON export payload match static equilibrium', () => {
  const p = M.PRESETS.desert_ev_baseline;
  const f = M.solveAxle(p.front, ZERO_TRIM);
  const r = M.solveAxle(p.rear, ZERO_TRIM);
  const bal = M.solveVehicleBalance(p.vehicle, f, r);
  const j0 = M.computeJackingLoad(bal, p.vehicle.wheelbaseMm, 0);
  assert.ok(near(j0.amplification, 1.0, 1e-9));
  assert.ok(near(j0.frontLiftForceKN, (bal.frontAxleKg * 9.80665) / 1000, 1e-4));

  const jCross = M.computeJackingLoad(bal, p.vehicle.wheelbaseMm, 975);
  assert.ok(jCross.frontLiftForceKN > 12.7 && jCross.frontLiftForceKN < 13.1,
    `expected ~12.9 kN at X=975 mm, got ${jCross.frontLiftForceKN.toFixed(2)}`);
  assert.equal(jCross.tipRisk, false);

  const payload = M.buildSetupExportPayload(p, f, r, bal);
  assert.equal(payload.schema, 'xallace-suspension-kinematics-v2');
  assert.equal(payload.massSource, 'parametric_estimate_not_weighed');
  assert.equal(payload.vehicle.massItems.length, 8);
  assert.ok(near(payload.computedSummary.totalMassKg, 1846, 0.5));
  assert.ok(near(payload.computedSummary.frontAxleKg, 876.1, 1.0));
  assert.ok(near(payload.computedSummary.jackingLoad.frontLiftForceKN, jCross.frontLiftForceKN, 0.05));
});

console.log(`\n${passed} checks passed.`);
