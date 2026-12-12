#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { encryptMultiKey, decryptPayload, generateReadablePassword } from '../encrypt.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cvDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const M = require('../model.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

console.log('CV Timeline & Career Infographic · model & multi-key encryption verification');

test('Encrypted payload bundle exists with strong AES-256-GCM + PBKDF2 metadata', () => {
  const encPath = path.join(cvDir, 'payload.enc.json');
  assert.ok(fs.existsSync(encPath), 'cv/payload.enc.json missing — run node cv/encrypt.mjs');
  const bundle = JSON.parse(fs.readFileSync(encPath, 'utf8'));
  assert.ok(bundle.v === 1 || bundle.v === 2, `Unsupported bundle version ${bundle.v}`);
  assert.equal(bundle.kdf, 'PBKDF2-SHA256');
  assert.ok(bundle.iter >= 100000, `Expected >= 100k PBKDF2 iterations, got ${bundle.iter}`);
  assert.equal(bundle.cipher, 'AES-256-GCM');
  assert.ok(Buffer.from(bundle.salt, 'base64').length === 16);
  assert.ok(Buffer.from(bundle.iv, 'base64').length === 12);
  assert.ok(Buffer.from(bundle.ct, 'base64').length > 1000);
  if (bundle.v === 2) {
    assert.ok(Array.isArray(bundle.slots) && bundle.slots.length >= 1, 'v2 bundle must have >= 1 slot');
    for (const s of bundle.slots) {
      assert.equal(Buffer.from(s.iv, 'base64').length, 12);
      assert.equal(Buffer.from(s.wk, 'base64').length, 48); // 32B DEK + 16B GCM tag
      assert.deepEqual(Object.keys(s).sort(), ['iv', 'wk'], 'Slots must not leak label metadata');
    }
  }
});

test('Public CV files contain zero leaked plaintext career details', () => {
  const publicFiles = ['index.html', 'model.js', 'app.js', 'gate.js', 'payload.enc.json'];
  const schemaLeakMarkers = [
    /"dateLabel"\s*:/,
    /"threadNote"\s*:/,
    /"org"\s*:/,
    /\+49\s*1\d{2}/,
    /92\/100/
  ];
  for (const file of publicFiles) {
    const content = fs.readFileSync(path.join(cvDir, file), 'utf8');
    for (const rx of schemaLeakMarkers) {
      assert.ok(!rx.test(content), `Plaintext leak (${rx}) found in public cv/${file}`);
    }
  }
});

test('Multi-Key v2 envelope unlocks with any active password and revokes individually', () => {
  const sample = { ok: true, count: 24, note: 'Multi-Key AES-GCM' };
  const pwA = generateReadablePassword();
  const pwB = generateReadablePassword();
  const pwC = 'custom-recruiter-pw';
  assert.match(pwA, /^cv-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/);

  const bundle3 = encryptMultiKey(sample, [pwA, pwB, pwC]);
  assert.equal(bundle3.v, 2);
  assert.equal(bundle3.slots.length, 3);
  assert.deepEqual(decryptPayload(bundle3, pwA), sample);
  assert.deepEqual(decryptPayload(bundle3, pwB), sample);
  assert.deepEqual(decryptPayload(bundle3, pwC), sample);
  assert.throws(() => decryptPayload(bundle3, 'wrong-password'));

  // Simulate revoking pwB -> fresh DEK & salt, only pwA & pwC remain valid
  const bundle2 = encryptMultiKey(sample, [pwA, pwC]);
  assert.equal(bundle2.slots.length, 2);
  assert.notEqual(bundle2.salt, bundle3.salt);
  assert.deepEqual(decryptPayload(bundle2, pwA), sample);
  assert.deepEqual(decryptPayload(bundle2, pwC), sample);
  assert.throws(() => decryptPayload(bundle2, pwB));
});

const accessStorePath = path.join(cvDir, '.private', 'access.json');
if (fs.existsSync(accessStorePath)) {
  test('Local access.json stores zero plaintext passwords (only derived 32B KEKs)', () => {
    const store = JSON.parse(fs.readFileSync(accessStorePath, 'utf8'));
    assert.equal(store.v, 2);
    assert.equal(Buffer.from(store.salt, 'base64').length, 16);
    for (const k of store.keys) {
      assert.ok(!('password' in k), `Plaintext password field found in access.json for "${k.label}"`);
      assert.equal(Buffer.from(k.kek, 'base64').length, 32, `Invalid KEK length for "${k.label}"`);
    }
  });
}

const plainModelPath = path.join(cvDir, '.private', 'model.plain.js');
if (fs.existsSync(plainModelPath)) {
  const plain = require(plainModelPath);
  M.setData(plain.CV_DATA);
  const { CV_DATA } = M;

  test('All 24 entries present with unique IDs and valid tracks', () => {
    assert.equal(CV_DATA.entries.length, 24);
    const ids = new Set(CV_DATA.entries.map(e => e.id));
    assert.equal(ids.size, 24);
    const trackIds = new Set(CV_DATA.tracks.map(t => t.id));
    for (const e of CV_DATA.entries) {
      assert.ok(trackIds.has(e.track), `Unknown track ${e.track}`);
      assert.ok(e.segments.length >= 1);
      for (const s of e.segments) {
        assert.ok(M.ymToIdx(s.start) <= M.ymToIdx(s.end), `Invalid range in ${e.id}`);
      }
    }
  });

  test('Track counts match 11 experience, 5 internship, 3 education, 5 continuing', () => {
    const stats = Object.fromEntries(M.computeTrackStats().map(s => [s.track.id, s]));
    assert.equal(stats.experience.count, 11);
    assert.equal(stats.internship.count, 5);
    assert.equal(stats.education.count, 3);
    assert.equal(stats.continuing.count, 5);
  });

  test('Multi-segment Automotive Engineering study duration equals 66 months (48 + 18)', () => {
    const study = CV_DATA.entries.find(e => e.id === 'e18');
    assert.equal(study.segments.length, 2);
    assert.equal(M.entryDurationMonths(study), 66);
    assert.equal(M.formatDuration(66), '5y 6m');
  });

  test('Overlap detection captures parallel tracks accurately', () => {
    const byId = Object.fromEntries(CV_DATA.entries.map(e => [e.id, e]));
    assert.equal(M.entriesOverlap(byId.e03, byId.e04), true);
    assert.equal(M.entriesOverlap(byId.e18, byId.e22), true);
    assert.equal(M.entriesOverlap(byId.e18, byId.e21), true);
    assert.equal(M.entriesOverlap(byId.e18, byId.e19), true);
    assert.equal(M.entriesOverlap(byId.e06, byId.e07), true);
    assert.equal(M.entriesOverlap(byId.e24, byId.e01), true);
    assert.equal(M.entriesOverlap(byId.e23, byId.e01), false);
  });

  test('Concurrency density peaks at 3 parallel tracks over 292-month span', () => {
    assert.equal(M.TOTAL_MONTHS, 292);
    const { series, peak } = M.computeConcurrencySeries();
    assert.equal(series.length, 292);
    assert.equal(peak, 3);
  });

  test('Sub-lane clip packing produces zero horizontal collisions across widths & directions', () => {
    for (const w of [720, 1080, 2400]) {
      for (const rev of [false, true]) {
        for (const t of CV_DATA.tracks) {
          const { items } = M.layoutTrackClips(t.id, w, rev);
          const byRow = new Map();
          for (const it of items) {
            if (!byRow.has(it.subRow)) byRow.set(it.subRow, []);
            byRow.get(it.subRow).push(it);
          }
          for (const rowItems of byRow.values()) {
            rowItems.sort((a, b) => a.left - b.left);
            for (let i = 0; i < rowItems.length - 1; i++) {
              const gap = rowItems[i + 1].left - (rowItems[i].left + rowItems[i].width);
              assert.ok(gap >= 2.9, `Overlap on ${t.id} at width ${w} (gap=${gap})`);
            }
          }
        }
      }
    }
  });

  test('Public portfolio privacy & no-photo invariant holds', () => {
    const dump = JSON.stringify(CV_DATA);
    assert.ok(!/\+49\s*1\d{2}/.test(dump), 'Mobile phone number leaked');
    assert.ok(!/image\/jpeg|portrait|\.jpg|\.png/i.test(dump), 'Photo reference leaked');
  });
} else {
  console.log('  INFO  cv/.private/model.plain.js not present — ran public & crypto checks only.');
}

console.log(`→ ${passed} checks passed.`);
