#!/usr/bin/env node
/**
 * Model, hygiene, hub-integration & live WebGL 2 E2E verification suite for Hash-Gebirge (APP-07).
 * Run: node hash-gebirge/tests/verify.mjs
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(HERE, '..');
const REPO_DIR = path.resolve(APP_DIR, '..');
const INDEX_PATH = path.join(APP_DIR, 'index.html');
const HTML = readFileSync(INDEX_PATH, 'utf8');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

const nodeSha256 = data => crypto.createHash('sha256').update(data).digest('hex');

// Load pure math block directly from <script id="model"> with zero DOM access.
const modelMatch = HTML.match(/<script\s+id=["']model["']>([\s\S]*?)<\/script>/i);
assert.ok(modelMatch, 'index.html must contain <script id="model">');
const mod = { exports: {} };
new Function('module', 'exports', modelMatch[1])(mod, mod.exports);
const M = mod.exports;

console.log('Hash-Gebirge · model, hygiene, hub & live WebGL 2 verification');

/* ---------- 1. Pure SHA-256 & terrain model checks ---------- */
check('FIPS 180-4 SHA-256 constants (H0, K) and official NIST test vectors', () => {
  assert.equal(M.S.H0.length, 8);
  assert.equal(M.S.K.length, 64);
  assert.equal(M.S.H0[0], 0x6a09e667);
  assert.equal(M.S.H0[7], 0x5be0cd19);
  assert.equal(M.S.K[0], 0x428a2f98);
  assert.equal(M.S.K[63], 0xc67178f2);

  const vectors = [
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
    ['Hallo Welt', nodeSha256('Hallo Welt')],
    ['hallo Welt', nodeSha256('hallo Welt')],
    ['a'.repeat(55), nodeSha256('a'.repeat(55))],
    ['a'.repeat(56), nodeSha256('a'.repeat(56))],
    ['a'.repeat(64), nodeSha256('a'.repeat(64))],
    ['ÄÖÜß · Gebirge 🏔️', nodeSha256('ÄÖÜß · Gebirge 🏔️')]
  ];
  for (const [input, expected] of vectors) {
    assert.equal(M.hex(M.sha(input)), expected, `SHA-256 mismatch for ${JSON.stringify(input)}`);
  }

  // Official 1,000,000 × 'a' preset vector
  const millionA = new Uint8Array(1_000_000).fill(97);
  assert.equal(
    M.hex(M.sha(millionA)),
    'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0'
  );
});

check('streaming SHA-256 matches one-shot hash across arbitrary chunk boundaries', () => {
  const payload = new Uint8Array(2048);
  for (let i = 0; i < payload.length; i++) payload[i] = (i * 37 + 11) & 0xff;
  const expected = nodeSha256(payload);
  assert.equal(M.hex(M.sha(payload)), expected);

  for (const chunkSize of [1, 7, 55, 56, 63, 64, 65, 513]) {
    const st = M.S.stream();
    for (let o = 0; o < payload.length; o += chunkSize) {
      st.add(payload.subarray(o, o + chunkSize));
    }
    assert.equal(M.hex(st.end()), expected, `stream chunkSize=${chunkSize} mismatch`);
  }
});

check('64-round compression trace records 65 register snapshots matching final digest', () => {
  const msgBytes = M.enc.encode('Hallo Welt');
  const tr = M.S.trace(msgBytes);
  assert.equal(tr.block.length, 64);
  assert.equal(tr.rec.length, 65);
  assert.deepEqual(Array.from(tr.rec[0]), Array.from(M.S.H0), 'round 0 must equal FIPS H0');
  assert.equal(M.hex(tr.out), M.hex(M.sha('Hallo Welt')), 'trace output must match single-block digest');

  // Verify 1-bit flip propagates across compression rounds
  const flipped = msgBytes.slice();
  flipped[0] ^= 1;
  const tr2 = M.S.trace(flipped);
  assert.equal(M.diffBits(tr.rec[0], tr2.rec[0]), 0, 'round 0 starts identical before message injection');
  const diff64 = M.diffBits(tr.rec[64], tr2.rec[64]);
  assert.ok(diff64 > 90 && diff64 < 166, `expected strong avalanche at round 64, got ${diff64} bits`);
});

check('bitwise popcount, diffBits and avalanche statistics (~128/256 bits)', () => {
  assert.equal(M.pop(0), 0);
  assert.equal(M.pop(0xffffffff), 32);
  assert.equal(M.pop(0x80000001), 2);
  const hA = M.sha('Hallo Welt');
  const hB = M.sha('hallo Welt');
  assert.equal(M.diffBits(hA, hA), 0);
  const d = M.diffBits(hA, hB);
  assert.ok(d > 90 && d < 166, `expected ~128 differing bits between Hallo/hallo Welt, got ${d}`);

  let sum = 0;
  const trials = 120;
  for (let i = 0; i < trials; i++) {
    const b1 = M.enc.encode('Lawine-Test-' + i);
    const b2 = b1.slice();
    const bit = (i * 13) % (b1.length * 8);
    b2[bit >> 3] ^= 128 >> (bit & 7);
    sum += M.diffBits(M.sha(b1), M.sha(b2));
  }
  const mean = sum / trials;
  assert.ok(mean > 118 && mean < 138, `avalanche mean ${mean.toFixed(2)} outside expected [118, 138]`);
});

check('proof-of-work mining & birthday collision job steppers produce valid cryptographic solutions', () => {
  const jobs = M.makeJobs(M.S);

  const mineStep = jobs.mine({ prefix: 'Test #', zeros: 2 });
  let mRes = null;
  for (let i = 0; i < 200; i++) {
    mRes = mineStep(25);
    if (mRes.done) break;
  }
  assert.ok(mRes && mRes.done, '2-zero mining should complete quickly');
  const mineHex = M.hex(mRes.h);
  assert.ok(mineHex.startsWith('00'), `expected leading 00, got ${mineHex}`);
  assert.equal(mineHex, nodeSha256(mRes.text), 'mined hash must match Node crypto SHA-256');

  const colStep = jobs.collide({ prefix: 'Col #', bits: 12 });
  let cRes = null;
  for (let i = 0; i < 200; i++) {
    cRes = colStep(25);
    if (cRes.done) break;
  }
  assert.ok(cRes && cRes.done, '12-bit birthday collision should complete quickly');
  assert.notEqual(cRes.text, cRes.text2, 'colliding messages must differ');
  const h1 = M.hex(cRes.h), h2 = M.hex(cRes.h2);
  assert.equal(h1, nodeSha256(cRes.text));
  assert.equal(h2, nodeSha256(cRes.text2));
  assert.equal(h1.slice(0, 3), h2.slice(0, 3), 'first 12 bits (3 hex digits) must match');
});

check('procedural 64-peak terrain heightfield is deterministic, bounded and sensitive to hash changes', () => {
  for (let i = 0; i < 64; i++) {
    const [x, z] = M.peakPos(i);
    assert.ok(Math.abs(x) < M.WX / 2 && Math.abs(z) < M.WZ / 2, `peakPos(${i}) out of bounds`);
  }
  for (let v = 0; v < 15; v++) {
    assert.ok(M.peakH(v) < M.peakH(v + 1), `peakH must strictly increase (${v} -> ${v + 1})`);
  }

  const t1 = M.terrain(M.sha('Hallo Welt'));
  const t1Repeat = M.terrain(M.sha('Hallo Welt'));
  const t2 = M.terrain(M.sha('hallo Welt'));
  assert.equal(t1.length, M.NN * 4);

  let maxDelta = 0;
  for (let i = 0; i < t1.length; i += 4) {
    assert.ok(Number.isFinite(t1[i]), 'height must be finite');
    assert.ok(t1[i + 1] >= 0 && t1[i + 1] <= 1, 'shadow must lie in [0,1]');
    assert.ok(t1[i + 2] >= 0 && t1[i + 2] <= 1, 'avalanche delay must lie in [0,1]');
    assert.ok(t1[i + 3] >= 0 && t1[i + 3] <= 1, 'AO must lie in [0,1]');
    assert.equal(t1[i], t1Repeat[i], 'terrain must be deterministic for identical hashes');
    maxDelta = Math.max(maxDelta, Math.abs(t1[i] - t2[i]));
  }
  assert.ok(maxDelta > 1.0, `distinct hashes should produce distinct mountain ranges (maxDelta=${maxDelta})`);
});

/* ---------- 2. Static portfolio, HIG v2.0 & hub checks ---------- */
check('HIG Liquid Glass v2.0 skeleton, shared fonts, back-link, footer & clean hygiene', () => {
  assert.match(HTML, /<html[^>]+lang="en"[^>]+data-accent="ochre"/i);
  assert.match(HTML, /<link\s+rel="stylesheet"\s+href="\/fonts\/xallace-type\.css"\s*\/?>/i);
  assert.match(HTML, /<link\s+rel="stylesheet"\s+href="\/design\/xallace-ui\.css"\s*\/?>/i);
  assert.match(HTML, /<script\s+src="\/fonts\/xallace-type\.js"\s+defer><\/script>/i);
  assert.match(HTML, /<a[^>]+href="\.\.\/#more-projects"[^>]*>/i);
  assert.match(HTML, /node hash-gebirge\/tests\/verify\.mjs/i);
  assert.match(HTML, /https:\/\/xallace\.github\.io\//i);
  assert.equal(/fonts\.(googleapis|gstatic)\.com/i.test(HTML), false, 'no Google Fonts allowed');
  assert.equal(/https?:\/\/(cdn\.|unpkg\.com|cdnjs\.|jsdelivr\.)/i.test(HTML), false, 'no external CDN links allowed');
  assert.equal(/1967[\s-]*(technical[\s-]*)?book[\s-]*plate/i.test(HTML), false, 'no legacy Book Plate wording');
  assert.equal(/\bIngenieur\b/i.test(HTML), false, 'must not contain protected German Ingenieur title');
  assert.equal(/\bclaude\b/i.test(HTML), false, 'must not contain stale agent metadata');
  assert.equal(/data:font\/woff2/i.test(HTML), false, 'must use self-hosted /fonts/ instead of embedded base64 fonts');

  // Verify hub card registration & counts
  const svgPath = path.join(REPO_DIR, 'assets', 'cards', 'app-07.svg');
  assert.ok(existsSync(svgPath), 'assets/cards/app-07.svg must exist');
  const svg = readFileSync(svgPath, 'utf8');
  assert.match(svg, /^<svg\b[^>]+viewBox="0 0 800 800"/);
  assert.match(svg, /<\/svg>\s*$/);

  const cardsSrc = readFileSync(path.join(REPO_DIR, 'assets', 'cards', 'cards-data.js'), 'utf8');
  const cardCtx = { window: {} };
  new Function('window', cardsSrc)(cardCtx.window);
  const cards = cardCtx.window.XALLACE_CARDS.cards;
  const app07 = cards.find(c => c.id === 'app-07');
  assert.ok(app07, 'cards-data.js must register app-07');
  assert.equal(app07.category, 'more-projects');
  assert.equal(app07.links[0].href, 'hash-gebirge/');
  assert.equal(app07.media.src, 'assets/cards/app-07.svg');

  const moreCount = cards.filter(c => c.category === 'more-projects').length;
  const hubHtml = readFileSync(path.join(REPO_DIR, 'index.html'), 'utf8');
  assert.match(hubHtml, new RegExp(`id="more-projects"[^>]*>[\\s\\S]*?<b>${String(moreCount).padStart(2, '0')}</b>`));
  assert.match(hubHtml, new RegExp(`placeholder="Search ${cards.length} projects"`));
});

/* ---------- 3. Live headless browser E2E checks (WebGL 2, 6 chapters, mobile & hub) ---------- */
async function runBrowserCheck() {
  const candidates = process.platform === 'darwin'
    ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
    : [
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
      ];
  const exe = candidates.find(p => existsSync(p));
  assert.ok(exe, 'Headless Edge or Chrome not found for live E2E verification');

  const TYPES = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
    '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png',
    '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json'
  };
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    let p = path.join(REPO_DIR, u);
    if (!p.startsWith(REPO_DIR)) { res.writeHead(403).end(); return; }
    if (existsSync(p) && statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!existsSync(p)) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream' });
    res.end(readFileSync(p));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const httpPort = server.address().port;

  const profile = mkdtempSync(path.join(os.tmpdir(), 'hash-gebirge-verify-'));
  const cdpPort = 9500 + Math.floor(Math.random() * 350);
  const isEdge = /msedge/i.test(exe);
  spawn(exe, [
    '--headless=new', isEdge ? '--inprivate' : '--incognito',
    '--disable-sync', '--disable-extensions', '--no-first-run',
    '--no-default-browser-check', '--hide-scrollbars',
    `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`, 'about:blank'
  ], { stdio: 'ignore', detached: true }).unref();

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let ver;
  for (let i = 0; i < 60 && !ver; i++) {
    try { ver = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json(); }
    catch { await sleep(250); }
  }
  assert.ok(ver, 'CDP browser did not start');

  const ws = new WebSocket(ver.webSocketDebuggerUrl);
  let msgId = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') {
      errors.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push('console.error: ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
    } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
      errors.push('log.error: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
    }
  };
  await new Promise(r => (ws.onopen = r));
  const send = (method, params = {}, sessionId) => new Promise(res => {
    const msg = { id: ++msgId, method, params };
    if (sessionId) msg.sessionId = sessionId;
    pending.set(msg.id, res);
    ws.send(JSON.stringify(msg));
  });
  const evalJS = async (sid, expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sid);
    assert.ok(!r.result?.exceptionDetails, `eval exception: ${JSON.stringify(r.result?.exceptionDetails)}`);
    return r.result?.result?.value;
  };

  try {
    const { result } = await send('Target.createTarget', { url: 'about:blank' });
    const sid = (await send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
    await send('Runtime.enable', {}, sid);
    await send('Log.enable', {}, sid);
    await send('Page.enable', {}, sid);
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sid);

    await send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/hash-gebirge/` }, sid);
    let ready = false;
    for (let i = 0; i < 60; i++) {
      ready = await evalJS(sid, 'Boolean(window.__HASH_GEBIRGE__ && window.__HASH_GEBIRGE__.ok)');
      if (ready) break;
      await sleep(150);
    }
    assert.equal(ready, true, 'Hash-Gebirge failed to initialize');
    await sleep(600);

    // 1. Initial WebGL 2 state, SHA-256("Hallo Welt") & presets
    const init = await evalJS(sid, `(() => {
      const api = window.__HASH_GEBIRGE__;
      const cv = document.getElementById('welt');
      return {
        hasWebGL: api.hasWebGL,
        glErr: api.getGlError(),
        lost: api.isContextLost(),
        w: cv.width, h: cv.height,
        hash: api.getHash(),
        dockHash: document.getElementById('ziffern').getAttribute('aria-label'),
        bilanz: document.getElementById('bilanz').textContent,
        tabs: document.querySelectorAll('nav[role="tablist"] button[role="tab"]').length,
        overflow: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    assert.equal(init.hasWebGL, true, 'WebGL 2 context must initialize');
    assert.equal(init.lost, false, 'WebGL 2 context must not be lost');
    assert.equal(init.glErr, 0, `WebGL 2 error: ${init.glErr}`);
    assert.ok(init.w >= 640 && init.h >= 400, `WebGL canvas too small: ${init.w}x${init.h}`);
    assert.equal(init.hash, nodeSha256('Hallo Welt'));
    assert.equal(init.dockHash, nodeSha256('Hallo Welt'));
    assert.equal(init.tabs, 6);
    assert.equal(init.overflow, false, 'desktop horizontal overflow');

    const shot0 = await send('Page.captureScreenshot', { format: 'png' }, sid);
    assert.ok(Buffer.from(shot0.result?.data || '', 'base64').length > 15000, 'WebGL scene screenshot looks blank');

    // Preset: Leere Nachricht -> exact empty SHA-256
    await evalJS(sid, `document.querySelector('#beispiele button[data-m=""]').click();`);
    await sleep(150);
    assert.equal(await evalJS(sid, `window.__HASH_GEBIRGE__.getHash()`), nodeSha256(''));

    // Preset: Eine Million a -> exact NIST 1M-'a' vector
    await evalJS(sid, `document.querySelector('#beispiele button[data-mio]').click();`);
    await sleep(250);
    assert.equal(await evalJS(sid, `window.__HASH_GEBIRGE__.getHash()`), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');

    // Restore Hallo Welt
    await evalJS(sid, `document.querySelector('#beispiele button[data-m="Hallo Welt"]').click();`);
    await sleep(150);

    // 2. Chapter 2: Lawine (flip 1 bit)
    await evalJS(sid, `document.querySelector('nav button[data-scene="1"]').click();`);
    await sleep(250);
    await evalJS(sid, `document.getElementById('kipp').click();`);
    await sleep(200);
    const s1 = await evalJS(sid, `({
      selected: document.querySelector('nav button[data-scene="1"]').getAttribute('aria-selected'),
      diff: window.__HASH_GEBIRGE__.getDiff(),
      lzahl: Number(document.getElementById('lzahl').textContent),
      hbHidden: document.getElementById('hb').hidden,
      histoW: document.getElementById('histo').width
    })`);
    assert.equal(s1.selected, 'true');
    assert.ok(s1.diff > 80 && s1.diff < 180, `unexpected avalanche diff ${s1.diff}`);
    assert.equal(s1.lzahl, s1.diff);
    assert.equal(s1.hbHidden, false);
    assert.ok(s1.histoW > 100);

    // 3. Chapter 3: Mahlwerk (slider to round 0 shows FIPS H0[0] = 6a09e667)
    await evalJS(sid, `document.querySelector('nav button[data-scene="2"]').click();`);
    await sleep(250);
    await evalJS(sid, `(() => { const r = document.getElementById('runde'); r.value = '0'; r.dispatchEvent(new Event('input')); })()`);
    await sleep(150);
    const s2 = await evalJS(sid, `({
      round: window.__HASH_GEBIRGE__.getRound(),
      rz: document.getElementById('rz').textContent,
      regA: document.querySelector('#reg div:first-child span').textContent,
      schichtW: document.getElementById('schicht').width
    })`);
    assert.equal(s2.round, 0);
    assert.equal(s2.rz, '0');
    assert.equal(s2.regA, '6a09e667');
    assert.ok(s2.schichtW > 100);

    // 4. Chapter 4: Einbahnstraße (mine 2 leading hex zeros)
    await evalJS(sid, `document.querySelector('nav button[data-scene="3"]').click();`);
    await sleep(200);
    await evalJS(sid, `(() => { const n = document.getElementById('nullen'); n.value = '2'; n.dispatchEvent(new Event('input')); document.getElementById('suche').click(); })()`);
    let mined = false;
    for (let i = 0; i < 60; i++) {
      mined = await evalJS(sid, `document.getElementById('mkopf').textContent.startsWith('Gefunden:')`);
      if (mined) break;
      await sleep(150);
    }
    assert.equal(mined, true, '2-zero mining in browser should succeed');
    const minedHash = await evalJS(sid, `window.__HASH_GEBIRGE__.getHash()`);
    assert.ok(minedHash.startsWith('00'), `expected mined hash starting with 00, got ${minedHash}`);

    // 5. Chapter 5: Kollision (12-bit birthday attack)
    await evalJS(sid, `document.querySelector('nav button[data-scene="4"]').click();`);
    await sleep(200);
    await evalJS(sid, `(() => { const k = document.getElementById('kbits'); k.value = '12'; k.dispatchEvent(new Event('input')); document.getElementById('ksuche').click(); })()`);
    let collided = false;
    for (let i = 0; i < 60; i++) {
      collided = await evalJS(sid, `window.__HASH_GEBIRGE__.getFinds() >= 1`);
      if (collided) break;
      await sleep(150);
    }
    assert.equal(collided, true, '12-bit birthday collision in browser should succeed');
    const s4 = await evalJS(sid, `({
      k1: document.getElementById('k1').getAttribute('aria-label'),
      k2: document.getElementById('k2').getAttribute('aria-label'),
      kurveW: document.getElementById('kurve').width
    })`);
    assert.equal(s4.k1.slice(0, 3), s4.k2.slice(0, 3));
    assert.ok(s4.kurveW > 100);

    // 6. Chapter 6: Einsatz (salt toggle + hash chain tamper & repair)
    await evalJS(sid, `document.querySelector('nav button[data-scene="5"]').click();`);
    await sleep(200);
    const s5Before = await evalJS(sid, `(() => {
      const spans = [...document.querySelectorAll('#konten .konto span')].map(e => e.textContent);
      return { sameNoSalt: spans[0] === spans[1], brokenBefore: document.querySelectorAll('#kette .glied.bruch').length };
    })()`);
    assert.equal(s5Before.sameNoSalt, true, 'without salt Mia and Ben hashes should match');
    assert.equal(s5Before.brokenBefore, 0, 'chain should start intact');

    await evalJS(sid, `(() => {
      const s = document.getElementById('salz'); s.checked = true; s.dispatchEvent(new Event('change'));
      const b2 = document.querySelectorAll('#kette .glied input')[1];
      b2.value = 'Ben zahlt Ole 9999';
      b2.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(150);
    const s5Tamper = await evalJS(sid, `(() => {
      const spans = [...document.querySelectorAll('#konten .konto span')].map(e => e.textContent);
      return { diffWithSalt: spans[0] !== spans[1], brokenAfterEdit: document.querySelectorAll('#kette .glied.bruch').length };
    })()`);
    assert.equal(s5Tamper.diffWithSalt, true, 'with salt Mia and Ben hashes must differ');
    assert.ok(s5Tamper.brokenAfterEdit >= 1, 'tampering Block 2 must break downstream chain');

    await evalJS(sid, `document.getElementById('neu').click();`);
    await sleep(100);
    assert.equal(await evalJS(sid, `document.querySelectorAll('#kette .glied.bruch').length`), 0, 'recalculating chain must repair all links');

    // 7. Film mode enter & exit
    await evalJS(sid, `document.getElementById('film').click();`);
    await sleep(300);
    const filmState = await evalJS(sid, `({
      active: document.body.classList.contains('film') && window.__HASH_GEBIRGE__.isFilm(),
      caption: document.getElementById('titel').textContent.trim()
    })`);
    assert.equal(filmState.active, true, 'film mode should activate');
    assert.ok(filmState.caption.length > 0, 'film caption should render');
    await evalJS(sid, `document.getElementById('stopp').click();`);
    await sleep(150);
    assert.equal(await evalJS(sid, `document.body.classList.contains('film')`), false, 'film mode should exit cleanly');

    // 8. Mobile 390x844 overflow check across all 6 chapters
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sid);
    await sleep(250);
    for (let i = 0; i < 6; i++) {
      await evalJS(sid, `document.querySelector('nav button[data-scene="${i}"]').click();`);
      await sleep(180);
      const ov = await evalJS(sid, `({ iw: innerWidth, sw: document.documentElement.scrollWidth })`);
      assert.ok(ov.sw <= ov.iw + 1, `mobile 390px horizontal overflow on chapter ${i + 1}: ${ov.sw} > ${ov.iw}`);
    }

    // 9. Hub /index.html verification (APP-07 card + app-07.svg loaded)
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sid);
    await send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/#more-projects` }, sid);
    await sleep(1200);
    const hub = await evalJS(sid, `(() => {
      const card = [...document.querySelectorAll('.project-card')].find(el => el.querySelector('a[href="hash-gebirge/"]'));
      const img = card?.querySelector('img[src="assets/cards/app-07.svg"]');
      return {
        found: !!card,
        imgLoaded: !!(img && img.complete && img.naturalWidth > 0),
        moreBadge: document.querySelector('#more-projects b')?.textContent.trim(),
        searchPlaceholder: document.getElementById('find-project')?.getAttribute('placeholder')
      };
    })()`);
    assert.equal(hub.found, true, 'hub must render Hash-Gebirge project card');
    assert.equal(hub.imgLoaded, true, 'assets/cards/app-07.svg must load cleanly on hub');
    assert.equal(hub.moreBadge, '08');
    assert.equal(hub.searchPlaceholder, 'Search 25 projects');

    assert.deepEqual(errors, [], `Browser reported console/page errors: ${errors.join(' | ')}`);
    await send('Target.closeTarget', { targetId: result.targetId });
    passed += 1;
    console.log('  PASS  live WebGL 2, all 6 chapters, film mode, 390px mobile layout, hub APP-07 card & 0 console/page errors');
  } finally {
    try { await send('Browser.close'); } catch { /* ignore */ }
    ws.close();
    server.close();
    await sleep(600);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* Edge may hold profile briefly */ }
  }
}

await runBrowserCheck();
console.log(`→ hash-gebirge verify: ${passed}/${passed} checks passed`);
