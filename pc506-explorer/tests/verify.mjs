#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const M = require('../model.js');

const dataPath = path.join(__dirname, '..', 'data', 'pc506_explorer_data.json');
const DATA = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

console.log('PC-506 Crystal Plasticity Explorer · model & real-data verification');

test('All 9 refinement series (46 runs) reproduce exact Rev-9 quantiles from per-grain events', () => {
  let runCount = 0;
  for (const s of DATA.refinement_series) {
    for (const r of s.runs) {
      const st = M.computeSurvivalStats(r.events, r.H, 64);
      assert.equal(st.crossed, r.crossed, `${r.run_id} crossed mismatch`);
      assert.equal(st.N10, r.N10, `${r.run_id} N10 mismatch`);
      assert.equal(st.rank32, r.rank32, `${r.run_id} rank32 mismatch`);
      assert.equal(st.rank33, r.rank33, `${r.run_id} rank33 mismatch`);
      assert.equal(st.midpoint, r.midpoint, `${r.run_id} midpoint mismatch`);
      runCount++;
    }
  }
  assert.equal(runCount, 46);
});

test('Fixed-parameter refinement shifts match accepted Rev-11/12 report (−24.60% VA / −20.48% & −21.72% CA)', () => {
  const byId = Object.fromEntries(DATA.refinement_series.map(s => [s.id, s]));
  const shift = (id) => {
    const runs = byId[id].runs;
    return M.relativeShiftPct(runs[0].midpoint, runs[runs.length - 1].midpoint);
  };
  assert.ok(Math.abs(shift('va_cal_comp') - (-24.5958)) < 0.02);
  assert.ok(Math.abs(shift('va_cal_tens') - (-24.5886)) < 0.02);
  assert.ok(Math.abs(shift('ca_1.0') - (-20.4785)) < 0.02);
  assert.ok(Math.abs(shift('ca_0.8') - (-21.7202)) < 0.02);
});

test('All 6 Rev-12 5-seed cohorts (60 runs) reproduce exact quantiles, doubling verdicts & SDs', () => {
  let pairCount = 0;
  for (const c of DATA.cohorts_rev12) {
    let meets = 0;
    let exceeds = 0;
    const fineMids = [];
    for (const s of c.seeds) {
      const stC = M.computeSurvivalStats(s.coarse_events, c.H, 64);
      const stF = M.computeSurvivalStats(s.fine_events, c.H, 64);
      assert.equal(stC.midpoint, s.coarse_at_H.midpoint, `${c.id} seed ${s.seed} coarse midpoint`);
      assert.equal(stF.midpoint, s.fine_at_H.midpoint, `${c.id} seed ${s.seed} fine midpoint`);
      assert.equal(stF.N10, s.fine_at_H.N10, `${c.id} seed ${s.seed} fine N10`);

      const dbl = M.evaluateDoublingPair(stC, stF, 1.0, 1.5);
      assert.equal(dbl.verdict, s.doubling, `${c.id} seed ${s.seed} doubling verdict`);
      if (dbl.verdict === 'meets') meets++;
      if (dbl.verdict === 'exceeds') exceeds++;
      fineMids.push(stF.midpoint);
      pairCount++;
    }
    assert.equal(meets, c.doubling_counts.meets, `${c.id} meets count`);
    assert.equal(exceeds, c.doubling_counts.exceeds, `${c.id} exceeds count`);
    const sp = M.computeSpread(fineMids);
    assert.ok(Math.abs(sp.min - c.fine_midpoint_range[0]) < 0.15);
    assert.ok(Math.abs(sp.max - c.fine_midpoint_range[1]) < 0.15);
    assert.ok(Math.abs(sp.sampleSd - c.fine_midpoint_sd) < 0.15);
  }
  assert.equal(pairCount, 30);
});

test('VA Tension record-cutoff (4,443 cycles) censors seeds 2027 & 2030 exactly as reported in Rev-12', () => {
  const vaTens = DATA.cohorts_rev12.find(c => c.id === 'v3_rev8_ca_trans_tension');
  const bySeed = Object.fromEntries(vaTens.seeds.map(s => [s.seed, M.computeSurvivalStats(s.fine_events, 4443, 64)]));
  assert.equal(bySeed[2026].midpoint, 3964.0);
  assert.equal(bySeed[2026].crossed, 33);
  assert.equal(bySeed[2027].crossed, 32);
  assert.equal(bySeed[2027].rank32, 3978);
  assert.equal(bySeed[2027].rank33, null);
  assert.equal(bySeed[2027].midpoint, null);
  assert.equal(bySeed[2027].midpointStatus, 'Censored');
  assert.equal(bySeed[2028].midpoint, 3985.5);
  assert.equal(bySeed[2029].midpoint, 3881.5);
  assert.equal(bySeed[2030].crossed, 28);
  assert.equal(bySeed[2030].midpoint, null);
  assert.equal(bySeed[2030].midpointStatus, 'Censored');
});

test('Dual tolerance boundary (1.0% central / 1.5% N10) accepts legacy 128->256 (−1.06% N10) and rejects uniform 1.0%', () => {
  const leg = DATA.refinement_series.find(s => s.id === 'va_leg_comp');
  const r128 = leg.runs.find(r => r.n_sub === 128);
  const r256 = leg.runs.find(r => r.n_sub === 256);
  const st128 = M.computeSurvivalStats(r128.events, leg.H, 64);
  const st256 = M.computeSurvivalStats(r256.events, leg.H, 64);

  const dual = M.evaluateDoublingPair(st128, st256, 1.0, 1.5);
  const strictUniform = M.evaluateDoublingPair(st128, st256, 1.0, 1.0);
  assert.equal(dual.verdict, 'meets');
  assert.equal(strictUniform.verdict, 'exceeds');
});

test('Kaplan-Meier curve starts at (0, 1.0), is non-increasing, and ends at (H, (64-crossed)/64)', () => {
  const vaComp = DATA.refinement_series.find(s => s.id === 'va_cal_comp');
  const fine = vaComp.runs[vaComp.runs.length - 1];
  const pts = M.buildKaplanMeierCurve(fine.events, vaComp.H, 64);
  assert.deepEqual(pts[0], { x: 0, y: 1.0 });
  assert.equal(pts[pts.length - 1].x, vaComp.H);
  assert.ok(Math.abs(pts[pts.length - 1].y - (64 - fine.crossed) / 64) < 1e-12);
  for (let i = 1; i < pts.length; i++) {
    assert.ok(pts[i].x >= pts[i - 1].x);
    assert.ok(pts[i].y <= pts[i - 1].y + 1e-12);
  }
});

test('Formatter uses true Unicode minus sign (−) and preserves sign semantics', () => {
  assert.equal(M.formatNumber(-24.6, 1), '\u221224.6');
  assert.equal(M.formatSignedPct(-24.596, 2), '\u221224.60%');
  assert.equal(M.formatSignedPct(6.52, 2), '+6.52%');
  assert.equal(M.formatNumber(null, 1), '—');
});

console.log(`→ ${passed} checks passed.`);
