// Validates GPS Fundamentals · 3D Drone Inspection Lab model, rules, SVGs,
// JM3.5 deviation math, Live Comparison, routing, and CAD archive without a browser.
// Run: node tests/verify.mjs
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '..');
const require = createRequire(import.meta.url);
const M = require(path.join(APP, 'model.js'));

const {
  TYPES, GROUPS, PRINCIPLES, checkFrame, frameOk, typeById, inGroup,
  FIG, symbolIds, frame, inspectJM35, jm35Reading, droneRoute,
  PRESETS, PAIRED, isPair, comparisonText, evaluateEnvelope
} = M;

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('FAIL:', msg); } };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

function wellFormed(svg) {
  const stack = [];
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
    const [, close, tag, , self] = m;
    if (self) continue;
    if (close) { if (stack.pop() !== tag) return false; } else stack.push(tag);
  }
  return stack.length === 0;
}

// 1. ISO 1101 & ISO 8015 catalogue
ok(TYPES.length === 14, `expected 14 tolerance types, found ${TYPES.length}`);
ok(new Set(TYPES.map((t) => t.id)).size === 14, 'unique tolerance IDs');
ok(GROUPS.length === 4, 'four tolerance groups');
ok(PRINCIPLES.length === 13 && PRINCIPLES.every((p, i) => p.n === `5.${i + 1}`), '13 ISO 8015 principles 5.1 … 5.13 in order');
ok(TYPES.every((t) => symbolIds.includes(t.id)), 'every tolerance type has an SVG symbol');
ok(TYPES.every((t) => Array.isArray(PRESETS[t.id])), 'every tolerance type has a JM3.5 preset');
const count = Object.fromEntries(GROUPS.map((g) => [g.id, TYPES.filter((t) => t.group === g.id).length]));
ok(count.form === 6 && count.richtung === 3 && count.ort === 3 && count.lauf === 2, `group sizes 6/3/3/2: ${JSON.stringify(count)}`);
ok(inGroup('richtung').length === 5 && inGroup('ort').length === 5, 'profile tolerances appear in orientation and location');
ok(TYPES.filter((t) => t.group === 'form' && t.datum === 'ja').length === 0, 'no form tolerance requires a datum');
ok(TYPES.filter((t) => ['richtung', 'lauf'].includes(t.group)).every((t) => t.datum === 'ja'), 'orientation and run-out require a datum');

// 2. Tolerance frame validation
const bad = (spec, msg) => ok(!frameOk(spec), `expected invalid: ${msg}`);
const good = (spec, msg) => ok(frameOk(spec), `expected valid: ${msg}`);
bad({ type: 'eben', datums: ['A'] }, 'flatness with datum');
bad({ type: 'para', datums: [] }, 'parallelism without datum');
bad({ type: 'lauf', datums: [] }, 'circular run-out without datum');
bad({ type: 'eben', dia: true }, 'flatness with Ø');
bad({ type: 'lauf', mmr: true, datums: ['A-B'] }, 'circular run-out with Ⓜ');
bad({ type: 'pos', dia: true, datums: ['A', 'O'] }, 'forbidden datum letter O');
bad({ type: 'pos', dia: true, datums: ['A', 'A'] }, 'duplicate datum');
bad({ type: 'pos', dia: true, datums: ['A', 'B', 'C', 'D'] }, 'four datums');
good({ type: 'pos', dia: true, mmr: true, datums: ['A', 'B', 'C'] }, 'Position Ø Ⓜ A|B|C');
good({ type: 'gerad', dia: true }, 'straightness of an axis');
good({ type: 'lauf', datums: ['A-B'] }, 'Circular run-out A-B');
good({ type: 'flaeche' }, 'surface profile without datum');
good({ type: 'flaeche', datums: ['A', 'B', 'C'] }, 'surface profile with datum system');
good({ type: 'pos', dia: true }, 'position without datum (warning only)');

// 3. All 42 schematic SVGs & frame builder
for (const t of TYPES) {
  for (const k of ['draw', 'zone', 'dev']) {
    const svg = FIG[t.id]?.[k]?.();
    ok(typeof svg === 'string' && svg.startsWith('<svg'), `${t.id}.${k} returns SVG`);
    ok(!/NaN|undefined|Infinity/.test(svg), `${t.id}.${k} without NaN/undefined`);
    ok(wellFormed(svg), `${t.id}.${k} well-formed XML`);
  }
}
const fr = frame(0, 0, { s: 'pos', value: '0.10', dia: true, mods: ['Ⓜ'], datums: ['A', 'B', 'C'] });
ok(fr.w > 100 && wellFormed(fr.svg), 'tolerance frame with 5 compartments');

// 4. Priority 03 & 07: JM3.5 bore measurement & Live Comparison (Position vs Perpendicularity)
ok(isPair('pos', 'recht') && isPair('recht', 'pos'), 'pos ↔ recht paired for Live Comparison');
ok(isPair('lauf', 'gesamt') && isPair('gesamt', 'lauf'), 'lauf ↔ gesamt paired for Live Comparison');
ok(!isPair('pos', 'eben') && Object.keys(PAIRED).length === 4, 'only matching geometry pairs are linked');

const offsetPos = inspectJM35('pos', { e: 0.06, delta: 0, ecc: 0.02, slope: 0.012, t: 0.10, f: 0 });
const offsetRecht = inspectJM35('recht', { e: 0.06, delta: 0, ecc: 0.02, slope: 0.012, t: 0.02, f: 0 });
ok(near(offsetPos.f, 0.12) && !offsetPos.passes, 'Offset 0.060 mm → Position f = 0.120 mm FAIL (> 0.100)');
ok(near(offsetPos.gap, 0.14), 'Offset 0.060 mm → local screw gap = 0.140 mm');
ok(near(offsetRecht.f, 0.0) && offsetRecht.passes, 'Same Offset bore → Perpendicularity f = 0.000 mm PASS (≤ 0.020)');
ok(/perpendicular but misplaced/i.test(comparisonText('pos', offsetPos)), 'Diagnostic explains perpendicular-but-misplaced bore');

const tiltPos = inspectJM35('pos', { e: 0, delta: 0.04, ecc: 0.02, slope: 0.012, t: 0.10, f: 0 });
const tiltRecht = inspectJM35('recht', { e: 0, delta: 0.04, ecc: 0.02, slope: 0.012, t: 0.02, f: 0 });
ok(near(tiltPos.f, 0.04) && tiltPos.passes && tiltPos.gap === null, 'Tilt 0.040 mm → Position f = 0.040 mm PASS');
ok(near(tiltRecht.f, 0.04) && !tiltRecht.passes, 'Same Tilt bore → Perpendicularity f = 0.040 mm FAIL (> 0.020)');
ok(/fits the position zone, but leans too far/i.test(comparisonText('recht', tiltRecht)), 'Diagnostic explains tilted bore');

const contactPos = inspectJM35('pos', { e: 0.20, delta: 0, ecc: 0.02, slope: 0.012, t: 0.10, f: 0 });
ok(near(contactPos.f, 0.40) && near(contactPos.gap, 0.0), 'Contact 0.200 mm → f = 0.400 mm and local gap = 0.000 mm');

// 5. Run-out & Total run-out Live Comparison
const runSingle = inspectJM35('lauf', { e: 0, delta: 0, ecc: 0.02, slope: 0.012, t: 0.05, f: 0 });
const runTotal = inspectJM35('gesamt', { e: 0, delta: 0, ecc: 0.02, slope: 0.012, t: 0.05, f: 0 });
ok(near(runSingle.f, 0.04) && runSingle.passes, 'Circular run-out f = 0.040 mm PASS (≤ 0.050)');
ok(near(runTotal.f, 0.064) && !runTotal.passes, 'Total run-out with taper f = 0.064 mm FAIL (> 0.050)');
ok(/taper across the bell/i.test(comparisonText('gesamt', runTotal)), 'Diagnostic explains circular pass vs total fail');
ok(near(jm35Reading(0, 1, { ecc: 0.02, slope: 0.012 }), 0.032), 'jm35Reading at 0°, top station = +0.032 mm');
ok(near(jm35Reading(Math.PI, 0, { ecc: 0.02, slope: 0.012 }), -0.032), 'jm35Reading at 180°, bottom station = −0.032 mm');

// 6. Envelope requirement (E) calculator
const envFree = evaluateEnvelope(19.95, 0.08, false);
const envOn = evaluateEnvelope(19.95, 0.08, true);
ok(envFree.okSize && envFree.passes, 'Ø19.95 + 0.08 bow passes under Independency (no Ⓔ)');
ok(envOn.okSize && near(envOn.hull, 20.03) && !envOn.okHull && !envOn.passes, 'Ø19.95 + 0.08 bow fails Envelope Ⓔ (20.03 > 20.00)');

// 7. Hash routing & legacy bookmarks
ok(droneRoute('#drone/pos').topic === 'pos' && droneRoute('#drone/pos').tool === '', 'route #drone/pos');
ok(droneRoute('#drone/pos/frame').topic === 'pos' && droneRoute('#drone/pos/frame').tool === 'frame', 'route #drone/pos/frame');
ok(droneRoute('#toleranzarten/recht').topic === 'recht' && droneRoute('#toleranzarten/recht').tool === 'drawings', 'legacy #toleranzarten/recht');
ok(droneRoute('#grundsaetze/5.5').topic === 'p5.5', 'legacy #grundsaetze/5.5');
ok(droneRoute('#rahmen').topic === 'home' && droneRoute('#rahmen').tool === 'frame', 'legacy #rahmen');
ok(droneRoute('#unknown/bad').topic === 'home' && droneRoute('#unknown/bad').tool === '', 'invalid route falls back to home');

// 8. JM3.5 embedded CAD archive integrity
const cadSrc = readFileSync(path.join(APP, 'models', 'jm35-cad.js'), 'utf8');
const cadWindow = {};
new Function('window', cadSrc)(cadWindow);
const cad = cadWindow.JM35CAD;
ok(cad && cad.format === 1 && cad.units === 'mm', 'JM35CAD format v1 in mm');
ok(Array.isArray(cad.links) && cad.links.length === 60, `JM35CAD has 60 instances (found ${cad?.links?.length})`);
ok(cad.parts && Object.keys(cad.parts).length === 32, `JM35CAD has 32 part definitions (found ${cad?.parts ? Object.keys(cad.parts).length : 0})`);

console.log(`${pass} checks passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
