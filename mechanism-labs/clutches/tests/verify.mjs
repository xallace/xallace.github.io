/* Model checks for Clutch Lab. Run: node tests/verify.mjs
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
const relNear = (a, b, rel = 1e-6) => Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * rel);
function check(name, fn) { fn(); passed++; console.log(`  [PASS] ${name}`); }

/* ---------- 1 · Mean radii & friction torque (plate & cone) ---------- */

check('uniform-wear mean radius: ri=60, ro=100 → r_m = (60+100)/2 = 80 mm', () => {
  assert.ok(near(M.meanRadiusUniformWear(60, 100), 80, 1e-9));
});

check('uniform-pressure mean radius: ri=60, ro=100 → (2/3)*(1e6−216000)/(10000−3600) = 81.666667 mm', () => {
  const expected = (2 / 3) * (100 ** 3 - 60 ** 3) / (100 ** 2 - 60 ** 2); // 784000 / 6400 * 2/3 = 81.6666667
  assert.ok(near(M.meanRadiusUniformPressure(60, 100), expected, 1e-9));
  assert.ok(near(expected, 81.6666666667, 1e-6));
});

check('single-plate friction torque (z=2): μ=0.30, F=5000 N, ri=70, ro=110 → r_m_uw=90 mm, T_uw = 0.30*5000*2*0.09 = 270 N·m', () => {
  const r = M.evaluateFriction({
    type: 'plate', mu: 0.30, F: 5000, ri: 70, ro: 110, z: 2,
    alphaDeg: 12, Tdemand: 150, K: 1.5, pAllow: 0.40
  });
  assert.ok(near(r.T_uw, 270, 1e-9));
  const rmUP = (2 / 3) * (110 ** 3 - 70 ** 3) / (110 ** 2 - 70 ** 2) / 1000;
  assert.ok(near(r.T_up, 0.30 * 5000 * 2 * rmUP, 1e-9));
  assert.ok(r.T_up > r.T_uw, 'uniform pressure always exceeds uniform wear for ro > ri');
  assert.equal(r.capacityPass, true); // 270 >= 1.5*150 = 225
});

check('plate contact pressures: F=5000 N, ri=70, ro=110 → p_up=0.22105 MPa, p_max_uw=0.28421 MPa', () => {
  const r = M.evaluateFriction({
    type: 'plate', mu: 0.30, F: 5000, ri: 70, ro: 110, z: 2,
    alphaDeg: 12, Tdemand: 150, K: 1.5, pAllow: 0.30
  });
  const expectedPup = 5000 / (Math.PI * (110 * 110 - 70 * 70)); // 5000 / (7200 pi) = 0.2210485 MPa
  const expectedPmax = 5000 / (2 * Math.PI * 70 * (110 - 70));   // 5000 / (5600 pi) = 0.2842052 MPa
  assert.ok(near(r.p_up, expectedPup, 1e-7));
  assert.ok(near(r.p_max_uw, expectedPmax, 1e-7));
  assert.ok(near(r.p_min_uw, expectedPmax * (70 / 110), 1e-7));
  assert.equal(r.pressurePass, true);
});

check('multi-plate torque scales linearly with active faces z (z=6 → 3× z=2)', () => {
  const r2 = M.evaluateFriction({ type: 'plate', mu: 0.12, F: 3000, ri: 50, ro: 80, z: 2, Tdemand: 100, K: 1.2, pAllow: 1.0 });
  const r6 = M.evaluateFriction({ type: 'plate', mu: 0.12, F: 3000, ri: 50, ro: 80, z: 6, Tdemand: 100, K: 1.2, pAllow: 1.0 });
  assert.ok(near(r6.T_uw, 3 * r2.T_uw, 1e-9));
  assert.ok(near(r6.T_up, 3 * r2.T_up, 1e-9));
});

check('cone clutch torque: μ=0.25, F=2000 N, ri=80, ro=120, z=1, α=12° → T_uw = 0.25*2000*0.10 / sin(12°) = 240.487 N·m', () => {
  const r = M.evaluateFriction({
    type: 'cone', mu: 0.25, F: 2000, ri: 80, ro: 120, z: 1,
    alphaDeg: 12, Tdemand: 150, K: 1.5, pAllow: 0.50
  });
  const expected = (0.25 * 2000 * 0.10) / Math.sin(12 * Math.PI / 180);
  assert.ok(near(r.T_uw, expected, 1e-6));
  assert.ok(near(r.N, 2000 / Math.sin(12 * Math.PI / 180), 1e-6));
  // tan(12°) = 0.21256 < mu = 0.25 → self-locking warning flagged!
  assert.equal(r.selfLocking, true);
});

check('cone clutch pressure equals F / A_proj under uniform pressure (sin α cancels between N and cone area)', () => {
  const r = M.evaluateFriction({
    type: 'cone', mu: 0.20, F: 3000, ri: 80, ro: 120, z: 1,
    alphaDeg: 15, Tdemand: 100, K: 1.2, pAllow: 0.50
  });
  assert.ok(near(r.p_up, 3000 / (Math.PI * (120 * 120 - 80 * 80)), 1e-7));
  assert.equal(r.selfLocking, false); // tan(15°)=0.2679 > 0.20
});

check('capacity FAIL and pressure FAIL flags trigger cleanly when thresholds exceeded', () => {
  const r = M.evaluateFriction({
    type: 'plate', mu: 0.20, F: 6000, ri: 40, ro: 60, z: 1,
    Tdemand: 100, K: 1.5, pAllow: 0.40
  });
  // T_uw = 0.20 * 6000 * 1 * 0.05 = 60 N·m < 150 N·m; p_max = 6000 / (2*pi*40*20) = 1.1937 MPa > 0.40
  assert.ok(near(r.T_uw, 60, 1e-9));
  assert.equal(r.capacityPass, false);
  assert.equal(r.pressurePass, false);
});

/* ---------- 2 · Engagement dynamics & slip heat ---------- */

check('step engagement without load (TL=0, tr=0): J2=2, ω1=100 rad/s, Tc=200 N·m → ts=1.0 s, E=½·J2·ω1²=10000 J', () => {
  const n1 = (100 * 60) / (2 * Math.PI);
  const r = M.evaluateEngagement({ n1, n20: 0, J2: 2.0, Tc: 200, TL: 0, tr: 0, mPlate: 5.0, cPlate: 500, dTLimit: 40 });
  assert.equal(r.lockUp, true);
  assert.ok(near(r.slipTime, 1.0, 1e-9));
  assert.ok(near(r.slipHeat, 10000, 1e-6));
  assert.ok(near(r.peakPower, 20000, 1e-6));
  assert.ok(near(r.deltaT, 10000 / (5 * 500), 1e-9)); // 4.0 K
  assert.equal(r.thermalPass, true);
});

check('step engagement with load (TL=50, Tc=200, J2=1.5, ω1=100 rad/s): ts=1.0 s, E=½·1.5·100²·(200/150)=10000 J', () => {
  const n1 = (100 * 60) / (2 * Math.PI);
  const r = M.evaluateEngagement({ n1, n20: 0, J2: 1.5, Tc: 200, TL: 50, tr: 0, mPlate: 2.0, cPlate: 500, dTLimit: 8 });
  assert.ok(near(r.slipTime, 1.0, 1e-9));
  assert.ok(near(r.slipHeat, 10000, 1e-6));
  assert.ok(near(r.deltaT, 10.0, 1e-9)); // 10000 / 1000 = 10 K > 8 K
  assert.equal(r.thermalPass, false);
});

check('ramped engagement with TL=0 preserves 50% slip-heat invariance (E = ½·J2·ω1²) and extends slip time by tr/2', () => {
  const n1 = (100 * 60) / (2 * Math.PI);
  const r = M.evaluateEngagement({ n1, n20: 0, J2: 2.0, Tc: 200, TL: 0, tr: 0.40, mPlate: 5.0, cPlate: 500, dTLimit: 40 });
  assert.equal(r.lockUp, true);
  assert.ok(near(r.slipTime, 1.0 + 0.20, 1e-9)); // ts = ts0 + tr/2 = 1.20 s
  assert.ok(relNear(r.slipHeat, 10000, 1e-9));   // exact invariance for TL = 0!
  assert.ok(r.peakPower < 20000, 'ramping reduces peak slip power');
});

check('ramped engagement with load (TL>0): slip time ts = ts0 + (tr/2)*(1 + TL/Tc) and energy balance W_drv = E_slip + E_kin + W_load', () => {
  const n1 = (100 * 60) / (2 * Math.PI);
  const r = M.evaluateEngagement({ n1, n20: 0, J2: 1.5, Tc: 200, TL: 50, tr: 0.40, mPlate: 4.0, cPlate: 460, dTLimit: 40 });
  const expectedTs = 1.0 + 0.20 * (1 + 50 / 200); // 1.25 s
  assert.ok(near(r.slipTime, expectedTs, 1e-9));
  assert.ok(r.slipHeat > r.analyticE, 'ramping against a positive load increases slip heat');
  // Conservation of energy: driver work = dissipated slip heat + kinetic energy gain + load work
  assert.ok(relNear(r.driverWork, r.slipHeat + r.kineticGain + r.loadWork, 1e-9));
});

check('engagement fails to lock when Tc <= TL', () => {
  const r = M.evaluateEngagement({ n1: 1500, n20: 0, J2: 0.8, Tc: 40, TL: 50, tr: 0, mPlate: 4, cPlate: 460, dTLimit: 40 });
  assert.equal(r.lockUp, false);
  assert.equal(r.slipTime, Infinity);
  assert.equal(r.thermalPass, false);
});

/* ---------- 3 · Automatic & overload clutches ---------- */

check('centrifugal engagement speed: Fspring=200 N, m=0.5 kg, rg=100 mm → ω_e = √(200/(0.5*0.1)) = √4000 = 63.24555 rad/s', () => {
  const r = M.evaluateCentrifugal({ n: 4, mu: 0.30, rd: 120, m: 0.5, rg: 100, Fspring: 200, nRun: 1200, Tload: 40 });
  const expectedWe = Math.sqrt(4000);
  assert.ok(near(r.omegaE, expectedWe, 1e-6));
  assert.ok(near(r.nE, (expectedWe * 60) / (2 * Math.PI), 1e-4));
  // Torque at ω = 100 rad/s: 4 * 0.30 * 0.12 * (0.5 * 0.1 * 10000 - 200) = 0.144 * 300 = 43.2 N·m
  assert.ok(near(r.torqueAtOmega(100), 43.2, 1e-9));
  // Below engagement speed → zero torque
  assert.equal(r.torqueAtOmega(50), 0);
});

check('centrifugal clutch reports disengaged below ω_e and locked above ω_lock', () => {
  const low = M.evaluateCentrifugal({ n: 4, mu: 0.30, rd: 120, m: 0.5, rg: 100, Fspring: 200, nRun: 500, Tload: 40 });
  assert.equal(low.engaged, false);
  assert.equal(low.T_run, 0);
  assert.equal(low.holdsLoad, false);
  const high = M.evaluateCentrifugal({ n: 4, mu: 0.30, rd: 120, m: 0.5, rg: 100, Fspring: 200, nRun: 1200, Tload: 40 });
  assert.equal(high.engaged, true);
  assert.equal(high.holdsLoad, true);
});

check('shear-pin breaking torque & inverse diameter: τ_u=300 MPa, d=10 mm, R=50 mm, n=2 → T_break = 300*(25π)*0.05*2 = 2356.1945 N·m', () => {
  const expectedT = 300 * (Math.PI * 100 / 4) * 0.05 * 2;
  const r = M.evaluateShearPin({ tauU: 300, d: 10, R: 50, nPlanes: 2, Ttarget: expectedT });
  assert.ok(near(r.Tbreak, expectedT, 1e-6));
  assert.ok(near(r.dReq, 10.0, 1e-9));
  assert.equal(r.withinBand, true);
});

check('friction slip clutch limiting torque: μ=0.25, F=2000 N, z=2, ri=40, ro=80 → r_m=60 mm, T_lim = 60 N·m', () => {
  const r = M.evaluateSlipClutch({ mu: 0.25, F: 2000, z: 2, ri: 40, ro: 80, Tnom: 40, TmaxDrive: 80, nSlip: 600 });
  assert.ok(near(r.Tlim, 60.0, 1e-9));
  assert.equal(r.windowPass, true);
  // Slip power at 600 rpm (20π rad/s): 60 * 20π = 3769.911 W
  assert.ok(near(r.slipPowerW, 60 * 20 * Math.PI, 1e-5));
});

/* ---------- 4 · Tab 1 kinematics checks ---------- */

check('claw clutch kinematics: engaged → ω₂ = ω₁; released → ω₂ = 0', () => {
  const on = M.evaluateType('claw', { engaged: true, rpm1: 600, loadTorque: 50 });
  const off = M.evaluateType('claw', { engaged: false, rpm1: 600, loadTorque: 50 });
  assert.equal(on.status, 'LOCKED');
  assert.ok(near(on.omega2, on.omega1, 1e-9));
  assert.equal(off.status, 'DISENGAGED');
  assert.equal(off.omega2, 0);
});

check('roller freewheel kinematics: locks forward, overruns in reverse or when ω₂ > ω₁', () => {
  const fwd = M.evaluateType('freewheel', { rpm1: 600, loadTorque: 50, overrun: false });
  const rev = M.evaluateType('freewheel', { rpm1: -600, loadTorque: 50, overrun: false });
  const ovr = M.evaluateType('freewheel', { rpm1: 400, loadTorque: 50, overrun: true });
  assert.equal(fwd.status, 'LOCKED');
  assert.equal(fwd.wedged, true);
  assert.ok(near(fwd.omega2, fwd.omega1, 1e-9));
  assert.equal(rev.status, 'OVERRUNNING');
  assert.equal(rev.wedged, false);
  assert.equal(rev.omega2, 0);
  assert.equal(ovr.status, 'OVERRUNNING');
  assert.ok(ovr.omega2 > ovr.omega1);
  assert.equal(ovr.torqueTransmitted, 0);
});

check('friction slip clutch kinematics: locks below T_lim and slips capped at T_lim above', () => {
  const ok = M.evaluateType('slip', { rpm1: 750, loadTorque: 60, capacity: 80 });
  const ov = M.evaluateType('slip', { rpm1: 750, loadTorque: 110, capacity: 80 });
  assert.equal(ok.status, 'LOCKED');
  assert.ok(near(ok.omega2, ok.omega1, 1e-9));
  assert.equal(ov.status, 'SLIPPING');
  assert.ok(ov.omega2 < ov.omega1);
  assert.equal(ov.torqueTransmitted, 80);
});

check('shear-pin coupling kinematics: shears permanently above T_break and disconnects driven shaft', () => {
  const ok = M.evaluateType('shear-pin', { rpm1: 600, loadTorque: 80, capacity: 100, pinIntact: true });
  const brk = M.evaluateType('shear-pin', { rpm1: 600, loadTorque: 120, capacity: 100, pinIntact: true });
  const after = M.evaluateType('shear-pin', { rpm1: 600, loadTorque: 20, capacity: 100, pinIntact: false });
  assert.equal(ok.status, 'LOCKED');
  assert.equal(ok.sheared, false);
  assert.equal(brk.status, 'SHEARED');
  assert.equal(brk.omega2, 0);
  assert.equal(after.status, 'SHEARED');
  assert.equal(after.omega2, 0);
});

check('centrifugal demo kinematics: stays disengaged below nₑ and locks at high speed', () => {
  const slow = M.evaluateType('centrifugal', { rpm1: 400, loadTorque: 30 });
  const fast = M.evaluateType('centrifugal', { rpm1: 1800, loadTorque: 30 });
  assert.equal(slow.status, 'DISENGAGED');
  assert.equal(slow.omega2, 0);
  assert.equal(fast.status, 'LOCKED');
  assert.ok(near(fast.omega2, fast.omega1, 1e-9));
});

console.log(`\n${passed} checks passed.`);
