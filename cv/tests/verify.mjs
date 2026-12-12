#!/usr/bin/env node
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  deriveKek,
  encryptDecksFromKeks,
  decryptDeckBuffer,
  generateReadablePassword
} from '../encrypt.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cvDir = path.resolve(__dirname, '..');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

console.log('CV 3D-Deck Password Gate · encryption & privacy verification');

test('Encrypted manifest and DE/EN binary decks exist with v3 AES-256-GCM + gzip metadata', () => {
  const manifestPath = path.join(cvDir, 'manifest.enc.json');
  assert.ok(fs.existsSync(manifestPath), 'cv/manifest.enc.json missing — run node cv/encrypt.mjs');
  const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(m.v, 3);
  assert.equal(m.kdf, 'PBKDF2-SHA256');
  assert.ok(m.iter >= 100000, `Expected >= 100k PBKDF2 iterations, got ${m.iter}`);
  assert.equal(m.cipher, 'AES-256-GCM');
  assert.equal(m.compression, 'gzip');
  assert.equal(Buffer.from(m.salt, 'base64').length, 16);
  assert.ok(Array.isArray(m.slots) && m.slots.length >= 1, 'Manifest must have >= 1 key slot');

  for (const s of m.slots) {
    assert.equal(Buffer.from(s.iv, 'base64').length, 12);
    assert.equal(Buffer.from(s.wk, 'base64').length, 48); // 32B DEK + 16B GCM tag
    assert.deepEqual(Object.keys(s).sort(), ['iv', 'wk'], 'Slots must not leak label metadata');
  }

  for (const lang of ['de', 'en']) {
    const d = m.decks[lang];
    assert.ok(d && d.file, `Missing deck metadata for ${lang}`);
    assert.equal(Buffer.from(d.iv, 'base64').length, 12);
    const binPath = path.join(cvDir, d.file);
    assert.ok(fs.existsSync(binPath), `Missing binary ${d.file}`);
    const stat = fs.statSync(binPath);
    assert.equal(stat.size, d.bytes, `Byte size mismatch for ${d.file}`);
    assert.ok(stat.size > 1_000_000, `Encrypted ${lang} deck unexpectedly small (${stat.size} B)`);
  }
});

test('Public text files contain zero leaked personal CV details', () => {
  const publicFiles = ['index.html', 'style.css', 'gate.js', 'manifest.enc.json'];
  const forbidden = [
    /\+49\s*1\d{2}/,
    /92\/100/,
    /sprechernotizen/i,
    /speaker-notes/i
  ];
  for (const file of publicFiles) {
    const content = fs.readFileSync(path.join(cvDir, file), 'utf8');
    for (const rx of forbidden) {
      assert.ok(!rx.test(content), `Leak (${rx}) found in public cv/${file}`);
    }
  }
});

test('v3 multi-key envelope unlocks both DE/EN with any active key and revokes individually', () => {
  const salt = crypto.randomBytes(16);
  const pwA = generateReadablePassword();
  const pwB = generateReadablePassword();
  const pwC = 'recruiter-custom-2026';
  assert.match(pwA, /^cv-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/);

  const kA = deriveKek(pwA, salt);
  const kB = deriveKek(pwB, salt);
  const kC = deriveKek(pwC, salt);
  const deSample = Buffer.from('<!DOCTYPE html><html lang="de"><body>Deutsch · 15 Sheets</body></html>', 'utf8');
  const enSample = Buffer.from('<!DOCTYPE html><html lang="en"><body>English · 15 Sheets</body></html>', 'utf8');

  const { manifest: m3, binaries: b3 } = encryptDecksFromKeks({ de: deSample, en: enSample }, [kA, kB, kC], salt);
  assert.equal(m3.slots.length, 3);
  assert.equal(decryptDeckBuffer(m3, 'de', b3.de, pwA).toString('utf8'), deSample.toString('utf8'));
  assert.equal(decryptDeckBuffer(m3, 'en', b3.en, pwB).toString('utf8'), enSample.toString('utf8'));
  assert.equal(decryptDeckBuffer(m3, 'de', b3.de, pwC).toString('utf8'), deSample.toString('utf8'));
  assert.throws(() => decryptDeckBuffer(m3, 'de', b3.de, 'wrong-password'));

  // Revoke pwB -> fresh DEK, only pwA & pwC remain valid
  const { manifest: m2, binaries: b2 } = encryptDecksFromKeks({ de: deSample, en: enSample }, [kA, kC], salt);
  assert.equal(m2.slots.length, 2);
  assert.equal(decryptDeckBuffer(m2, 'de', b2.de, pwA).toString('utf8'), deSample.toString('utf8'));
  assert.equal(decryptDeckBuffer(m2, 'en', b2.en, pwC).toString('utf8'), enSample.toString('utf8'));
  assert.throws(() => decryptDeckBuffer(m2, 'en', b2.en, pwB));
});

const accessStorePath = path.join(cvDir, '.private', 'access.json');
if (fs.existsSync(accessStorePath)) {
  test('Local access.json stores zero plaintext passwords and decrypts both live decks', () => {
    const store = JSON.parse(fs.readFileSync(accessStorePath, 'utf8'));
    const manifest = JSON.parse(fs.readFileSync(path.join(cvDir, 'manifest.enc.json'), 'utf8'));
    const deBin = fs.readFileSync(path.join(cvDir, manifest.decks.de.file));
    const enBin = fs.readFileSync(path.join(cvDir, manifest.decks.en.file));

    assert.equal(store.v, 2);
    assert.equal(Buffer.from(store.salt, 'base64').length, 16);
    for (const k of store.keys) {
      assert.ok(!('password' in k), `Plaintext password found in access.json for "${k.label}"`);
      const kek = Buffer.from(k.kek, 'base64');
      assert.equal(kek.length, 32);
      if (k.active !== false) {
        const deHtml = decryptDeckBuffer(manifest, 'de', deBin, kek, true).toString('utf8');
        const enHtml = decryptDeckBuffer(manifest, 'en', enBin, kek, true).toString('utf8');
        assert.ok(deHtml.startsWith('<!DOCTYPE html>') && deHtml.includes('<html lang="de">'), 'DE deck sanity failed');
        assert.ok(enHtml.startsWith('<!DOCTYPE html>') && enHtml.includes('<html lang="en">'), 'EN deck sanity failed');
      }
    }
  });
}

console.log(`→ ${passed} checks passed.`);
