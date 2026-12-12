#!/usr/bin/env node
/* ==========================================================================
   CV Multi-Key Encryption Tool · Zero-Plaintext AES-256-GCM Envelope (v2)
   - Reads local plaintext CV sources from cv/.private/ (git-excluded).
   - Stores ONLY one-way PBKDF2-SHA256 (310,000 iterations) derived KEKs in
     cv/.private/access.json — NO plaintext passwords are ever saved to disk,
     Google Drive, or GitHub.
   - Zero labels or company names are ever written to cv/payload.enc.json.

   Usage:
     node cv/encrypt.mjs                       Re-encrypt with all active KEKs (or init)
     node cv/encrypt.mjs add <label>           Add/update key for <label> (hidden prompt)
     node cv/encrypt.mjs add <label> --gen     Auto-generate strong password (shown once)
     node cv/encrypt.mjs revoke <label>        Revoke <label>, rotate DEK & re-encrypt
     node cv/encrypt.mjs list                  List active access labels
     CV_PASSWORD=... node cv/encrypt.mjs       Non-interactive single-key build (testing)
   ========================================================================== */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

const PRIV_DIR = path.join(__dirname, '.private');
const PLAIN_MODEL = path.join(PRIV_DIR, 'model.plain.js');
const PLAIN_WORKSPACE = path.join(PRIV_DIR, 'workspace.html');
const ACCESS_FILE = path.join(PRIV_DIR, 'access.json');
const OUT_FILE = path.join(__dirname, 'payload.enc.json');

const KDF_ITERATIONS = 310000;
const KEY_LEN = 32; // AES-256
const SALT_LEN = 16;
const IV_LEN = 12;  // GCM standard nonce

function promptHidden(label) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error('Non-interactive terminal: set CV_PASSWORD or use --gen.'));
      return;
    }
    process.stdout.write(label);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let value = '';
    function cleanup() {
      stdin.removeListener('data', onData);
      stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
    }
    function onData(chunk) {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          cleanup();
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          cleanup();
          process.stdout.write('\nCancelled.\n');
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
        } else if (ch >= ' ') {
          value += ch;
          process.stdout.write('*');
        }
      }
    }
    stdin.on('data', onData);
  });
}

export function generateReadablePassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(12);
  let chars = '';
  for (let i = 0; i < 12; i++) chars += alphabet[bytes[i] % alphabet.length];
  return `cv-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

export function deriveKek(password, saltBuf, iter = KDF_ITERATIONS) {
  return crypto.pbkdf2Sync(password, saltBuf, iter, KEY_LEN, 'sha256');
}

function aesGcmEncrypt(keyBuf, plainBuf) {
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const enc = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const tag = cipher.getAuthTag();
  return { iv, ct: Buffer.concat([enc, tag]) };
}

function aesGcmDecrypt(keyBuf, ivBuf, combinedBuf) {
  const tag = combinedBuf.subarray(combinedBuf.length - 16);
  const ciphertext = combinedBuf.subarray(0, combinedBuf.length - 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, ivBuf);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function shuffleArray(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Encrypt payloadObj using pre-derived 32-byte KEK buffers + their KDF salt.
 * Generates a fresh random 256-bit DEK and fresh IVs on every call.
 */
export function encryptFromKeks(payloadObj, kekBuffers, saltBuf, iter = KDF_ITERATIONS) {
  const uniqueHex = new Map();
  for (const k of kekBuffers) {
    if (k && k.length === KEY_LEN) uniqueHex.set(k.toString('hex'), k);
  }
  const keks = [...uniqueHex.values()];
  if (keks.length === 0) throw new Error('At least one active key is required.');

  const dek = crypto.randomBytes(KEY_LEN);
  const payloadPlain = Buffer.from(JSON.stringify(payloadObj), 'utf8');
  const { iv: payloadIv, ct: payloadCt } = aesGcmEncrypt(dek, payloadPlain);

  const slots = keks.map(kek => {
    const { iv: wrapIv, ct: wrappedDek } = aesGcmEncrypt(kek, dek);
    return {
      iv: wrapIv.toString('base64'),
      wk: wrappedDek.toString('base64')
    };
  });

  return {
    v: 2,
    kdf: 'PBKDF2-SHA256',
    iter,
    cipher: 'AES-256-GCM',
    salt: saltBuf.toString('base64'),
    iv: payloadIv.toString('base64'),
    slots: shuffleArray(slots),
    ct: payloadCt.toString('base64')
  };
}

export function encryptMultiKey(payloadObj, passwords) {
  const uniquePws = [...new Set(passwords.filter(Boolean))];
  if (uniquePws.length === 0) throw new Error('At least one active password is required.');
  const salt = crypto.randomBytes(SALT_LEN);
  const keks = uniquePws.map(pw => deriveKek(pw, salt, KDF_ITERATIONS));
  return encryptFromKeks(payloadObj, keks, salt, KDF_ITERATIONS);
}

export function encryptPayload(payloadObj, password) {
  return encryptMultiKey(payloadObj, [password]);
}

export function decryptWithKek(bundle, kekBuf) {
  if (bundle.v === 2 && Array.isArray(bundle.slots)) {
    let dek = null;
    for (const slot of bundle.slots) {
      try {
        dek = aesGcmDecrypt(kekBuf, Buffer.from(slot.iv, 'base64'), Buffer.from(slot.wk, 'base64'));
        break;
      } catch {
        // try next slot
      }
    }
    if (!dek) throw new Error('Invalid key (no matching key slot).');
    const plain = aesGcmDecrypt(dek, Buffer.from(bundle.iv, 'base64'), Buffer.from(bundle.ct, 'base64'));
    return JSON.parse(plain.toString('utf8'));
  }
  const plain = aesGcmDecrypt(kekBuf, Buffer.from(bundle.iv, 'base64'), Buffer.from(bundle.ct, 'base64'));
  return JSON.parse(plain.toString('utf8'));
}

export function decryptPayload(bundle, password) {
  const salt = Buffer.from(bundle.salt, 'base64');
  const kek = deriveKek(password, salt, bundle.iter);
  return decryptWithKek(bundle, kek);
}

function loadAccessStore() {
  if (!fs.existsSync(ACCESS_FILE)) {
    return {
      v: 2,
      kdf: 'PBKDF2-SHA256',
      iter: KDF_ITERATIONS,
      salt: crypto.randomBytes(SALT_LEN).toString('base64'),
      keys: []
    };
  }
  const raw = JSON.parse(fs.readFileSync(ACCESS_FILE, 'utf8'));
  // Transparent one-time migration from legacy plaintext access.json -> zero-plaintext KEK store
  const hasLegacyPlaintext = !raw.salt || (Array.isArray(raw.keys) && raw.keys.some(k => typeof k.password === 'string'));
  if (hasLegacyPlaintext) {
    let saltB64 = raw.salt;
    if (!saltB64 && fs.existsSync(OUT_FILE)) {
      try {
        const curBundle = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));
        if (curBundle && curBundle.salt) saltB64 = curBundle.salt;
      } catch { /* ignore */ }
    }
    if (!saltB64) saltB64 = crypto.randomBytes(SALT_LEN).toString('base64');
    const saltBuf = Buffer.from(saltB64, 'base64');
    const migratedKeys = (raw.keys || []).map(k => {
      const kekB64 = k.kek || deriveKek(k.password, saltBuf, KDF_ITERATIONS).toString('base64');
      return {
        label: k.label,
        kek: kekB64,
        active: k.active !== false,
        updatedAt: k.updatedAt || new Date().toISOString().slice(0, 16).replace('T', ' ')
      };
    });
    const migrated = {
      v: 2,
      kdf: 'PBKDF2-SHA256',
      iter: KDF_ITERATIONS,
      salt: saltB64,
      keys: migratedKeys
    };
    saveAccessStore(migrated);
    console.log(`Migrated ${migratedKeys.length} key(s) in cv/.private/access.json to zero-plaintext PBKDF2-KEK format.`);
    return migrated;
  }
  return raw;
}

function saveAccessStore(store) {
  // Enforce invariant: never serialize a plaintext password field
  for (const k of store.keys || []) {
    if ('password' in k) delete k.password;
  }
  fs.mkdirSync(PRIV_DIR, { recursive: true });
  fs.writeFileSync(ACCESS_FILE, JSON.stringify(store, null, 2) + '\n', 'utf8');
}

function rebuildFromStore(store, infoLabel) {
  if (!fs.existsSync(PLAIN_MODEL) || !fs.existsSync(PLAIN_WORKSPACE)) {
    throw new Error('Missing local plaintext sources in cv/.private/ (model.plain.js & workspace.html).');
  }
  const active = store.keys.filter(k => k.active !== false);
  const keks = active.map(k => Buffer.from(k.kek, 'base64'));
  const saltBuf = Buffer.from(store.salt, 'base64');
  const iter = store.iter || KDF_ITERATIONS;

  const plainModel = require(PLAIN_MODEL);
  const workspaceHtml = fs.readFileSync(PLAIN_WORKSPACE, 'utf8');
  const payload = { cvData: plainModel.CV_DATA, workspaceHtml };

  const bundle = encryptFromKeks(payload, keks, saltBuf, iter);
  fs.writeFileSync(OUT_FILE, JSON.stringify(bundle, null, 2) + '\n', 'utf8');

  // Round-trip self-test for EVERY active derived KEK
  for (const kek of keks) {
    const verified = decryptWithKek(bundle, kek);
    if (!verified?.cvData?.entries || verified.cvData.entries.length !== plainModel.CV_DATA.entries.length) {
      throw new Error('Round-trip verification failed!');
    }
  }

  console.log(`Encrypted ${plainModel.CV_DATA.entries.length} CV entries + workspace for ${bundle.slots.length} key slot(s) (${infoLabel}) -> cv/payload.enc.json (${fs.statSync(OUT_FILE).size} bytes).`);
  console.log('Zero plaintext passwords stored anywhere (GitHub or local disk). Push cv/payload.enc.json to publish.');
}

async function promptNewPassword(label) {
  const pw = await promptHidden(`Password for "${label}": `);
  if (pw.length < 4) throw new Error('Password must be at least 4 characters long.');
  const confirm = await promptHidden(`Confirm password for "${label}": `);
  if (pw !== confirm) throw new Error('Passwords do not match. Aborted.');
  return pw;
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0] && !args[0].startsWith('-') ? args[0].toLowerCase() : 'build';

  if (cmd === 'list' || cmd === 'ls') {
    const store = loadAccessStore();
    if (store.keys.length === 0) {
      console.log('No keys in cv/.private/access.json yet. Run: node cv/encrypt.mjs add <label>');
      return;
    }
    console.log(`CV Access Keys (${store.keys.length} total · zero-plaintext KEKs):`);
    for (const k of store.keys) {
      const status = k.active === false ? 'REVOKED' : 'ACTIVE ';
      console.log(`  [${status}] ${k.label.padEnd(20)} (updated ${k.updatedAt || 'n/a'})`);
    }
    return;
  }

  if (cmd === 'add' || cmd === 'set') {
    const label = args[1];
    if (!label || label.startsWith('-')) {
      throw new Error('Usage: node cv/encrypt.mjs add <label> [--gen]');
    }
    const useGen = args.includes('--gen');
    let password;
    if (useGen) {
      password = generateReadablePassword();
    } else if (process.env.CV_PASSWORD) {
      password = process.env.CV_PASSWORD;
      if (password.length < 4) throw new Error('CV_PASSWORD must be at least 4 characters long.');
    } else {
      password = await promptNewPassword(label);
    }

    const store = loadAccessStore();
    const saltBuf = Buffer.from(store.salt, 'base64');
    const kekB64 = deriveKek(password, saltBuf, store.iter || KDF_ITERATIONS).toString('base64');
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');

    const existing = store.keys.find(k => k.label.toLowerCase() === label.toLowerCase());
    if (existing) {
      existing.label = label;
      existing.kek = kekB64;
      existing.active = true;
      existing.updatedAt = now;
      delete existing.password;
    } else {
      store.keys.push({ label, kek: kekB64, active: true, updatedAt: now });
    }
    saveAccessStore(store);

    if (useGen) {
      console.log(`Generated password for "${label}" (shown ONCE — copy it now, not stored on disk):`);
      console.log(`  ${password}`);
    } else {
      console.log(`Saved derived one-way KEK for "${label}" in cv/.private/access.json (plaintext discarded).`);
    }

    const activeCount = store.keys.filter(k => k.active !== false).length;
    rebuildFromStore(store, `${activeCount} active label(s)`);
    return;
  }

  if (cmd === 'revoke' || cmd === 'remove' || cmd === 'rm') {
    const label = args[1];
    if (!label || label.startsWith('-')) {
      throw new Error('Usage: node cv/encrypt.mjs revoke <label>');
    }
    const store = loadAccessStore();
    const idx = store.keys.findIndex(k => k.label.toLowerCase() === label.toLowerCase());
    if (idx === -1) {
      throw new Error(`Label "${label}" not found in cv/.private/access.json.`);
    }
    store.keys.splice(idx, 1);
    saveAccessStore(store);
    console.log(`Revoked "${label}" and rotated master 256-bit DEK.`);

    const active = store.keys.filter(k => k.active !== false);
    if (active.length === 0) {
      console.warn('Warning: 0 active keys left! Add at least one key before pushing (node cv/encrypt.mjs add <label>).');
      return;
    }
    rebuildFromStore(store, `${active.length} remaining active label(s)`);
    return;
  }

  if (cmd === 'build') {
    if (process.env.CV_PASSWORD) {
      if (process.env.CV_PASSWORD.length < 4) throw new Error('CV_PASSWORD must be at least 4 characters long.');
      const salt = crypto.randomBytes(SALT_LEN);
      const tempStore = {
        v: 2,
        kdf: 'PBKDF2-SHA256',
        iter: KDF_ITERATIONS,
        salt: salt.toString('base64'),
        keys: [{ label: 'env', kek: deriveKek(process.env.CV_PASSWORD, salt).toString('base64'), active: true }]
      };
      rebuildFromStore(tempStore, 'CV_PASSWORD env');
      return;
    }
    const store = loadAccessStore();
    const active = store.keys.filter(k => k.active !== false);
    if (active.length > 0) {
      rebuildFromStore(store, `${active.length} active label(s)`);
      return;
    }
    console.log('CV Multi-Key Encryption (Zero-Plaintext AES-256-GCM Envelope · 310,000 PBKDF2 iterations)');
    const pw = await promptNewPassword('general');
    const saltBuf = Buffer.from(store.salt, 'base64');
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    store.keys.push({
      label: 'general',
      kek: deriveKek(pw, saltBuf, store.iter || KDF_ITERATIONS).toString('base64'),
      active: true,
      updatedAt: now
    });
    saveAccessStore(store);
    rebuildFromStore(store, '1 active label: general');
    return;
  }

  console.error(`Unknown command "${cmd}". Use: add <label> [--gen] | revoke <label> | list | (no args to rebuild)`);
  process.exit(1);
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  main().catch(err => {
    console.error('Error:', err.message);
    process.exit(1);
  });
}
