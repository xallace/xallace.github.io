#!/usr/bin/env node
/* ==========================================================================
   CV 3D-Deck Multi-Key Encryption Tool · Zero-Plaintext AES-256-GCM (v3)
   - Reads built standalone DE & EN 3D decks (gzipped + AES-256-GCM binary).
   - Stores ONLY one-way PBKDF2-SHA256 (310,000 iterations) derived KEKs in
     cv/.private/access.json — NO plaintext passwords are ever saved to disk,
     Google Drive, or GitHub.
   - Outputs:
       cv/manifest.enc.json   (~500 B — KDF salt, shuffled wrapped DEK slots, IVs)
       cv/deck-de.enc.bin     (~3.8 MB — raw gzipped AES-256-GCM German deck)
       cv/deck-en.enc.bin     (~3.8 MB — raw gzipped AES-256-GCM English deck)

   Usage:
     node cv/encrypt.mjs                       Re-encrypt decks with all active KEKs
     node cv/encrypt.mjs add <label>           Add/update key for <label> (hidden prompt)
     node cv/encrypt.mjs add <label> --gen     Auto-generate strong password (shown once)
     node cv/encrypt.mjs revoke <label>        Revoke <label>, rotate DEK & re-encrypt
     node cv/encrypt.mjs list                  List active access labels
   ========================================================================== */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PRIV_DIR = path.join(__dirname, '.private');
const ACCESS_FILE = path.join(PRIV_DIR, 'access.json');
const DECK_DIR_CONFIG = path.join(PRIV_DIR, 'deck-dir.txt');
const MANIFEST_FILE = path.join(__dirname, 'manifest.enc.json');
const OUT_DE = path.join(__dirname, 'deck-de.enc.bin');
const OUT_EN = path.join(__dirname, 'deck-en.enc.bin');

const KDF_ITERATIONS = 310000;
const KEY_LEN = 32; // AES-256
const SALT_LEN = 16;
const IV_LEN = 12;  // GCM standard nonce

function readConfiguredDeckDir() {
  if (process.env.CV_DECK_DIR) return process.env.CV_DECK_DIR.trim();
  if (fs.existsSync(DECK_DIR_CONFIG)) {
    const line = fs.readFileSync(DECK_DIR_CONFIG, 'utf8')
      .split(/\r?\n/)
      .map(s => s.trim())
      .find(Boolean);
    if (line) return line;
  }
  return null;
}

function resolveDeckPath(lang) {
  const envKey = lang === 'de' ? 'CV_DECK_DE' : 'CV_DECK_EN';
  const fileName = lang === 'de' ? 'walter-lehn-lebenslauf.html' : 'walter-lehn-cv-en.html';
  const configuredDir = readConfiguredDeckDir();
  const candidates = [
    process.env[envKey],
    configuredDir ? path.join(configuredDir, fileName) : null,
    path.join(PRIV_DIR, fileName)
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`Could not find ${lang.toUpperCase()} deck (${fileName}). Set ${envKey}, CV_DECK_DIR, cv/.private/deck-dir.txt, or place it in cv/.private/.`);
}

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

export function encryptDecksFromKeks(decksMap, kekBuffers, saltBuf, iter = KDF_ITERATIONS) {
  const uniqueHex = new Map();
  for (const k of kekBuffers) {
    if (k && k.length === KEY_LEN) uniqueHex.set(k.toString('hex'), k);
  }
  const keks = [...uniqueHex.values()];
  if (keks.length === 0) throw new Error('At least one active key is required.');

  const dek = crypto.randomBytes(KEY_LEN);
  const slots = keks.map(kek => {
    const { iv: wrapIv, ct: wrappedDek } = aesGcmEncrypt(kek, dek);
    return { iv: wrapIv.toString('base64'), wk: wrappedDek.toString('base64') };
  });

  const decksMeta = {};
  const binaries = {};
  for (const [lang, htmlBuf] of Object.entries(decksMap)) {
    const gz = zlib.gzipSync(htmlBuf, { level: 6 });
    const { iv, ct } = aesGcmEncrypt(dek, gz);
    const file = `deck-${lang}.enc.bin`;
    decksMeta[lang] = { file, iv: iv.toString('base64'), bytes: ct.length };
    binaries[lang] = ct;
  }

  const manifest = {
    v: 3,
    kdf: 'PBKDF2-SHA256',
    iter,
    cipher: 'AES-256-GCM',
    compression: 'gzip',
    salt: saltBuf.toString('base64'),
    slots: shuffleArray(slots),
    decks: decksMeta
  };

  return { manifest, binaries };
}

export function unwrapDekWithKek(manifest, kekBuf) {
  for (const slot of manifest.slots || []) {
    try {
      return aesGcmDecrypt(kekBuf, Buffer.from(slot.iv, 'base64'), Buffer.from(slot.wk, 'base64'));
    } catch {
      // try next slot
    }
  }
  throw new Error('Invalid key (no matching key slot).');
}

export function decryptDeckBuffer(manifest, lang, cipherBuf, kekOrPassword, isRawKek = false) {
  const kek = isRawKek
    ? kekOrPassword
    : deriveKek(kekOrPassword, Buffer.from(manifest.salt, 'base64'), manifest.iter);
  const dek = unwrapDekWithKek(manifest, kek);
  const meta = manifest.decks[lang];
  if (!meta) throw new Error(`Unknown deck language "${lang}".`);
  const gz = aesGcmDecrypt(dek, Buffer.from(meta.iv, 'base64'), cipherBuf);
  return zlib.gunzipSync(gz);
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
  return JSON.parse(fs.readFileSync(ACCESS_FILE, 'utf8'));
}

function saveAccessStore(store) {
  for (const k of store.keys || []) {
    if ('password' in k) delete k.password;
  }
  fs.mkdirSync(PRIV_DIR, { recursive: true });
  fs.writeFileSync(ACCESS_FILE, JSON.stringify(store, null, 2) + '\n', 'utf8');
}

function rebuildFromStore(store, infoLabel) {
  const active = store.keys.filter(k => k.active !== false);
  const keks = active.map(k => Buffer.from(k.kek, 'base64'));
  const saltBuf = Buffer.from(store.salt, 'base64');
  const iter = store.iter || KDF_ITERATIONS;

  const dePath = resolveDeckPath('de');
  const enPath = resolveDeckPath('en');
  const deRaw = fs.readFileSync(dePath);
  const enRaw = fs.readFileSync(enPath);

  const { manifest, binaries } = encryptDecksFromKeks({ de: deRaw, en: enRaw }, keks, saltBuf, iter);

  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  fs.writeFileSync(OUT_DE, binaries.de);
  fs.writeFileSync(OUT_EN, binaries.en);

  // Round-trip self-test for EVERY active derived KEK on BOTH decks
  for (const kek of keks) {
    const deBack = decryptDeckBuffer(manifest, 'de', binaries.de, kek, true);
    const enBack = decryptDeckBuffer(manifest, 'en', binaries.en, kek, true);
    if (!deBack.equals(deRaw) || !enBack.equals(enRaw)) {
      throw new Error('Round-trip binary verification failed!');
    }
  }

  const deMB = (binaries.de.length / 1048576).toFixed(2);
  const enMB = (binaries.en.length / 1048576).toFixed(2);
  console.log(`Encrypted DE (${deMB} MB) & EN (${enMB} MB) 3D decks for ${manifest.slots.length} key slot(s) (${infoLabel}).`);
  console.log(`Outputs: cv/manifest.enc.json (${fs.statSync(MANIFEST_FILE).size} B), cv/deck-de.enc.bin, cv/deck-en.enc.bin`);
  console.log('Zero plaintext passwords stored anywhere (GitHub or local disk).');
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
    console.log('CV 3D-Deck Multi-Key Encryption (Zero-Plaintext AES-256-GCM · 310,000 PBKDF2 iterations)');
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
