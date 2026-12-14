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

/* ---------- 3D floor loop clearance & depth-precision guards (app.js) ---------- */
const appSrc = readFileSync(path.resolve(here, '..', 'app.js'), 'utf8');

check('feeder AMR loop (track + swept OBB) clears PALLETS rack, left shelves and conveyor', () => {
  const m = appSrc.match(/const LOOP = \{\s*midX:\s*([-\d.]+),\s*midZ:\s*([-\d.]+),\s*halfRun:\s*([-\d.]+),\s*r:\s*([-\d.]+)\s*\}/);
  assert.ok(m, 'shared LOOP geometry constant present');
  const [, midX, midZ, halfRun, r] = m.map(Number);
  const leftX = midX - halfRun, rightX = midX + halfRun;
  const run = halfRun * 2, turn = Math.PI * r, perimeter = 2 * (run + turn);
  const halfLen = 1.057 / 2 + 0.034 + 0.0075; // chassis + headlights
  const halfWid = 0.786 / 2 + 0.015;          // chassis + side trim
  // Static floor obstacles around the loop (from buildBackline, buildConveyor, buildPalletizing)
  const obstacles = [
    { name: 'PALLETS table rail', x0: 4.149, x1: 9.097, z0: 2.581, z1: 3.659 },
    { name: 'PALLETS yellow rack', x0: 4.1535, x1: 6.499, z0: 2.463, z1: 3.778 },
    { name: 'left bin shelves', x0: -12.605, x1: -11.475, z0: 2.289, z1: 5.319 },
    { name: 'conveyor signs', x0: -11.54, x1: 7.83, z0: 0.30, z1: 1.514 }
  ];
  assert.ok(rightX + 1.70 < 4.149 - 0.4, `track outer cyan edge (${(rightX + 1.70).toFixed(3)}) clears PALLETS rack`);
  assert.ok(leftX - 1.70 > -11.475 + 0.4, `track outer cyan edge (${(leftX - 1.70).toFixed(3)}) clears left shelves`);
  const segDist = (ax, az, bx, bz, px, pz) => {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
    return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
  };
  let worst = Infinity;
  for (let k = 0; k < 1000; k++) {
    const s = (k / 1000) * perimeter;
    let x, z, a;
    if (s < run) { x = leftX + s; z = midZ - r; a = 0; }
    else if (s < run + turn) { const t = (s - run) / r; x = rightX + Math.sin(t) * r; z = midZ - Math.cos(t) * r; a = -t; }
    else if (s < 2 * run + turn) { x = rightX - (s - run - turn); z = midZ + r; a = -Math.PI; }
    else { const t = (s - 2 * run - turn) / r; x = leftX - Math.sin(t) * r; z = midZ + Math.cos(t) * r; a = -Math.PI - t; }
    const c = Math.cos(a), sn = Math.sin(a);
    const poly = [[-halfLen, -halfWid], [halfLen, -halfWid], [halfLen, halfWid], [-halfLen, halfWid]]
      .map(([lx, lz]) => [x + lx * c + lz * sn, z - lx * sn + lz * c]);
    for (const o of obstacles) {
      const box = [[o.x0, o.z0], [o.x1, o.z0], [o.x1, o.z1], [o.x0, o.z1]];
      let d = Infinity;
      for (const [px, pz] of poly) {
        assert.ok(!(px >= o.x0 && px <= o.x1 && pz >= o.z0 && pz <= o.z1), `AMR penetrates ${o.name}`);
        for (let i = 0; i < 4; i++) d = Math.min(d, segDist(...box[i], ...box[(i + 1) % 4], px, pz));
      }
      for (const [px, pz] of box) {
        for (let i = 0; i < 4; i++) d = Math.min(d, segDist(...poly[i], ...poly[(i + 1) % 4], px, pz));
      }
      worst = Math.min(worst, d);
    }
  }
  assert.ok(worst >= 0.5, `minimum AMR-to-obstacle clearance ${worst.toFixed(3)} < 0.50`);
});

check('factory camera near/far ratio and monitor screen offset prevent z-fighting', () => {
  const nearM = appSrc.match(/camera\.near = state\.product \? ([.\d]+) : ([.\d]+);/);
  const farM = appSrc.match(/camera\.far = state\.product \? ([.\d]+) : ([.\d]+);/);
  assert.ok(nearM && farM, 'factory camera near/far configured in resize()');
  const factoryNear = Number(nearM[2]), factoryFar = Number(farM[2]);
  assert.ok(factoryNear >= 0.15, `factory near ${factoryNear} too small for 24-bit depth precision`);
  assert.ok(factoryFar / factoryNear <= 1200, `far/near ratio ${(factoryFar / factoryNear).toFixed(0)} too large`);
  const monBox = appSrc.match(/box\(panel,\s*\.52,\s*\.355,\s*([.\d]+),\s*0,\s*0,\s*([-\d.]+),\s*P\.dark/);
  const monScr = appSrc.match(/rect\(panel,\s*\.481,\s*\.312,\s*0,\s*0,\s*([-\d.]+),\s*screenMat\)/);
  assert.ok(monBox && monScr, 'monitor housing and screen plane found');
  const screenGap = Number(monScr[1]) - (Number(monBox[2]) + Number(monBox[1]) / 2);
  assert.ok(screenGap >= 0.007, `monitor screen-to-housing gap ${screenGap.toFixed(4)} < 0.007`);
});

console.log(`\n${passed} checks passed.`);
