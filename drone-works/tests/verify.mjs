/* JM35 Drone Works · model checks. Run: node tests/verify.mjs (inside drone-works/)
   Checks the plant rules in model.js against the statements on the page (help dialog and part
   viewer) and the integrity of the embedded CAD assembly. The 3D motion itself is not tested. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const M = require(path.resolve(here, '..', 'model.js'));

let passed = 0;
function check(name, fn) { fn(); passed++; console.log(`  [PASS] ${name}`); }

/* ---------- CAD assembly (models/jm35-cad.js) ---------- */
const cadSrc = readFileSync(path.resolve(here, '..', 'models', 'jm35-cad.js'), 'utf8');
const cadStart = cadSrc.indexOf('window.JM35_CAD = ') + 'window.JM35_CAD = '.length;
const cad = JSON.parse(cadSrc.slice(cadStart, cadSrc.lastIndexOf(';')));
const html = readFileSync(path.resolve(here, '..', 'index.html'), 'utf8');

const bytes = b64 => { const b = Buffer.from(b64, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

check('part viewer header "59 installed parts · 31 unique modules" matches the data', () => {
  assert.match(html, /59 installed parts · 31 unique modules/);
  assert.equal(cad.parts.length, 59);
  assert.equal(new Set(cad.parts.map(p => p[0])).size, 59, 'part names are unique');
  assert.equal(new Set(cad.parts.map(p => p[1])).size, 31);
});
check('both detail levels (factory floor and viewer) hold exactly the 31 modules', () => {
  const refs = [...new Set(cad.parts.map(p => p[1]))].sort();
  assert.deepEqual(Object.keys(cad.floor).sort(), refs);
  assert.deepEqual(Object.keys(cad.model).sort(), refs);
});
check('every placement is a rigid 4×4 transform (orthonormal rotation, det +1, last row 0 0 0 1)', () => {
  for (const [name, , m] of cad.parts) {
    assert.equal(m.length, 16, name);
    assert.ok(m.every(Number.isFinite), name);
    assert.deepEqual(m.slice(12), [0, 0, 0, 1], name);
    const r = [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const dot = r[0][i] * r[0][j] + r[1][i] * r[1][j] + r[2][i] * r[2][j];
      assert.ok(Math.abs(dot - (i === j ? 1 : 0)) < 1e-6, `${name}: columns ${i},${j} not orthonormal (${dot})`);
    }
    const det = r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) - r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0])
      + r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]);
    assert.ok(Math.abs(det - 1) < 1e-6, `${name}: det ${det}`);
  }
});
check('every mesh decodes: xyz triples, whole triangles, indices inside the vertex list', () => {
  let meshes = 0, triangles = 0;
  for (const level of ['floor', 'model']) {
    for (const [ref, subparts] of Object.entries(cad[level])) {
      for (const [hex, coords, faces] of subparts) {
        assert.match(hex, /^[0-9a-f]{6}$/i, `${level}/${ref} colour`);
        const xyz = new Int16Array(bytes(coords));
        const idx = new Uint16Array(bytes(faces));
        assert.equal(xyz.length % 3, 0, `${level}/${ref} vertices`);
        assert.equal(idx.length % 3, 0, `${level}/${ref} triangles`);
        const n = xyz.length / 3;
        for (const i of idx) assert.ok(i < n, `${level}/${ref}: index ${i} ≥ ${n}`);
        meshes++; triangles += idx.length / 3;
      }
    }
  }
  console.log(`         ${meshes} meshes, ${triangles} triangles`);
});

/* ---------- plant rules (model.js) ---------- */
check('automatic quality gate: one unit in six (serials 6, 12, 18 …)', () => {
  const flagged = [];
  for (let s = 1; s <= 36; s++) if (M.autoReject(s)) flagged.push(s);
  assert.deepEqual(flagged, [6, 12, 18, 24, 30, 36]);
});
check('passedBefore counts the serial minus the failures below it', () => {
  assert.equal(M.passedBefore(new Set([6, 12]), 13), 11);
  assert.equal(M.passedBefore(new Set([6, 12]), 12), 11);
  assert.equal(M.passedBefore(new Set([6, 12]), 6), 6);
  assert.equal(M.passedBefore(new Set(), 9), 9);
});
check('route: Alternate sends even pallets to storage, odd to shipping; fixed routes do not change', () => {
  assert.equal(M.routeFor([], 'auto', 0), 'store');
  assert.equal(M.routeFor([], 'auto', 1), 'ship');
  assert.equal(M.routeFor([], 'ship', 2), 'ship');
  assert.equal(M.routeFor(['store', 'store'], 'ship', 1), 'store');
});

// Run the line for 150 cycles in steps of 1/100 cycle, as the frame loop does.
function run(cycles, beforeStep) {
  const s = M.initialState();
  const end = M.INITIAL + cycles;
  while (s.time < end) {
    s.time = Math.min(end, s.time + 0.01);
    if (beforeStep) beforeStep(s);
    M.updateDispatch(s);
  }
  return s;
}
const line = run(150);

check('150 cycles in Auto: exactly the multiples of six fail, every graded unit is decided once', () => {
  const expected = [];
  for (let s = 5; s <= line.checked; s++) if (s % 6 === 0) expected.push(s);
  assert.deepEqual([...line.failed], expected);
  assert.ok(line.checked >= 150, `checked ${line.checked}`);
});
check('four passed cartons make one pallet: a pallet leaves at every 4th pass', () => {
  let pallets = 0;
  for (let id = 3; id <= line.lastRelease; id++) {
    if (!line.failed.has(id) && M.passedBefore(line.failed, id) % 4 === 3) pallets++;
  }
  assert.equal(line.routes.length, pallets);
  assert.ok(pallets > 25, `only ${pallets} pallets`);
});
check('Alternate: successive pallets go store, ship, store, ship …', () => {
  line.routes.forEach((r, i) => assert.equal(r, i % 2 === 0 ? 'store' : 'ship', `pallet ${i}`));
});
check('deliveries: Stored + Shipped = pallets arrived, each arrival DROP cycles after departure', () => {
  assert.equal(line.stored + line.shipped, line.arrived);
  assert.ok(line.stored - line.shipped === 0 || line.stored - line.shipped === 1);
  for (let i = 0; i < line.arrived; i++) assert.ok(line.departures[i] + M.DROP <= line.time);
  if (line.arrived < line.routes.length) assert.ok(line.departures[line.arrived] + M.DROP > line.time);
});
check('manual Fail diverts only the next ungraded unit, then the gate is back on Auto', () => {
  const s = run(10);
  const next = s.checked + 1;                     // the next unit to be graded
  assert.equal(M.autoReject(next), false, 'pick a unit that would pass');
  s.qcNext = 'fail';
  let used = false;
  while (s.checked < next + 3) { s.time += 0.01; used = M.updateDispatch(s) || used; }
  assert.equal(used, true);
  assert.equal(s.qcNext, 'auto');
  assert.ok(s.failed.has(next));
  for (let k = next + 1; k <= next + 3; k++) assert.equal(s.failed.has(k), M.autoReject(k));
});
check('manual Pass lets a unit through that Auto would have flagged', () => {
  const s = run(0);
  let target = s.checked + 1;
  while (!M.autoReject(target)) target++;
  while (s.checked < target - 1) { s.time += 0.01; M.updateDispatch(s); }
  s.qcNext = 'pass';
  while (s.checked < target) { s.time += 0.01; M.updateDispatch(s); }
  assert.equal(s.failed.has(target), false);
  assert.equal(s.qcNext, 'auto');
});

console.log(`\n${passed} checks passed.`);
