#!/usr/bin/env node
/**
 * Model, hygiene & live WebGL verification suite for Fremdkörper.
 * Run: node fremdkoerper/tests/verify.mjs
 */

import assert from 'node:assert/strict';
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

const near = (a, b, tol = 1e-6) =>
  assert.ok(Math.abs(a - b) <= tol, `expected ${a} ≈ ${b} (±${tol})`);

// Load pure math block directly from <script id="model"> with zero DOM access.
const modelMatch = HTML.match(/<script\s+id=["']model["']>([\s\S]*?)<\/script>/i);
assert.ok(modelMatch, 'index.html must contain <script id="model">');
const mod = { exports: {} };
new Function('module', 'exports', modelMatch[1])(mod, mod.exports);
const M = mod.exports;

console.log('Fremdkörper · model, hygiene & live WebGL verification');

/* ---------- 1. Pure model checks ---------- */
check('hydrogen line wavelength and powers-of-seven rungs (0, 5, 8, 13)', () => {
  near(M.LAM, 0.21106114054160318, 1e-12);
  near(M.rung(0), M.LAM, 1e-12);
  near(M.rung(5), M.LAM * 16807, 1e-6);
  near(M.rung(8), M.LAM * 5764801, 1e-3);
  near(M.rung(13), M.LAM * 96889010407, 1);
  assert.deepEqual(M.FINDS.map(f => [f.id, f.n]), [
    ['tool', 0], ['machine', 5], ['craft', 8], ['software', 13]
  ]);
  assert.deepEqual(M.toBase7(0), [0]);
  assert.deepEqual(M.toBase7(7), [1, 0]);
  assert.deepEqual(M.toBase7(28), [4, 0]);
  assert.deepEqual(M.toBase7(348), [1, 0, 0, 5]);
});

check('machine gear train: 7 wheels, 1009 teeth, primes 113 & 229, positive mesh clearance', () => {
  assert.deepEqual(M.TEETH, [28, 45, 75, 113, 171, 229, 348]);
  assert.equal(M.TEETH.reduce((a, b) => a + b, 0), 1009);
  assert.equal(M.isPrime(113), true);
  assert.equal(M.isPrime(229), true);
  assert.equal(M.isPrime(28), false);
  const lay = M.layout();
  assert.equal(lay.wheels.length, 7);
  near(2 * lay.radius, M.rung(5), 1e-6);
  // Adjacent wheels rotate in opposite directions with exact tooth-ratio speed.
  for (let k = 0; k < 6; k++) {
    const a0 = M.wheelAngle(lay, k, 0);
    const a1 = M.wheelAngle(lay, k, 1);
    const b0 = M.wheelAngle(lay, k + 1, 0);
    const b1 = M.wheelAngle(lay, k + 1, 1);
    assert.ok((a1 - a0) * (b1 - b0) < 0, `wheels ${k} and ${k + 1} must turn opposite`);
    near(Math.abs((a1 - a0) / (b1 - b0)), M.TEETH[k + 1] / M.TEETH[k], 1e-12);
    const gap = M.meshGap(lay, k, 8);
    assert.ok(gap > 0.2 && gap < 2.5, `meshGap(${k}) out of expected clearance range: ${gap}`);
  }
});

check('orbital period slide rule: TRAPPIST-1 matches 7/7 within 0.2%, no other system exceeds 4/7 at 1%', () => {
  const t1 = M.SYSTEMS.find(s => s.name === 'TRAPPIST-1');
  assert.ok(t1 && t1.P.length === 7);
  const fit = M.bestShift(t1.P);
  assert.ok(fit.err < 0.002, `expected TRAPPIST-1 minimax error < 0.2%, got ${(fit.err * 100).toFixed(3)}%`);
  const t1Hits = M.hits(fit.shift, t1.P, 0.01).filter(x => x >= 0).length;
  assert.equal(t1Hits, 7);

  for (const sys of M.SYSTEMS) {
    if (sys.name === 'TRAPPIST-1') continue;
    let bestHits = 0;
    for (let s = -0.5; s <= 5.0; s += 0.005) {
      const n = M.hits(s, sys.P, 0.01).filter(x => x >= 0).length;
      if (n > bestHits) bestHits = n;
    }
    assert.ok(bestHits <= 4, `${sys.name} matched ${bestHits}/7 at 1% (expected <= 4)`);
  }
});

check('4D tool rotation is special orthogonal (det = +1) and produces watertight STL mesh', () => {
  for (const deg of [0, 37, 100, 180, 272, 317]) {
    const R = M.toolRot(deg);
    near(M.det4(R), 1, 1e-12);
    // R * R^T == I_4
    const RT = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => R[j][i]));
    const I = M.mul4(R, RT);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) near(I[i][j], i === j ? 1 : 0, 1e-12);
    }
  }
  assert.equal(M.POSES.length, 7);
  M.POSES.forEach((pose, k) => {
    const p = M.toolPose(k / 7);
    near(((p.th % 360) + 360) % 360, pose.th, 1e-9);
    near(p.w, pose.w, 1e-9);
  });
  // Verify pose 0 ("Cage") meshes cleanly as a closed solid and serializes to valid binary STL.
  const R = M.TOOL_R;
  const mesh = M.cleanMesh(M.toolSlice(M.POSES[0]), [-R, -R, -R], [R, R, R], 84);
  assert.ok(mesh.idx.length > 300, 'mesh should have triangles');
  assert.equal(M.openEdges(mesh), 0, 'mesh must have 0 open edges');
  assert.equal(M.badEdges(mesh), 0, 'mesh must have 0 non-manifold edges');
  assert.ok(M.meshVolume(mesh) > 0, 'mesh volume must be positive');
  const stlBuf = M.stl(mesh, M.TOOL_MM);
  assert.equal(stlBuf.byteLength, 84 + 50 * (mesh.idx.length / 3));
});

check('craft gyroid hull volume, 15-level wall area (> Earth land), and titanium echo (7m58s)', () => {
  const vol = M.hullVolume();
  assert.ok(vol > 4e14 && vol < 8e14, `unexpected hull volume: ${vol}`);
  const st = M.wallStats(64);
  near(st.area, M.WALL_STATS.area, 0.2);
  near(st.core, M.WALL_STATS.core, 0.005);
  const area = M.wallArea(M.LEVELS);
  assert.ok(area > 1.49e14, `15-level gyroid wall area (${area}) should exceed Earth land area`);
  near(M.echo(), 2 * M.hull.H / M.C_TI, 1e-9);
  near(M.echo(), 478.2, 1.0); // 7 min 58 s
});

check('software bit stream: 233 × 421 × 113 primes, voxel size, and autocorrelation peaks', () => {
  assert.equal(M.FOLD.p, 233);
  assert.equal(M.FOLD.h, 421);
  assert.equal(M.FOLD.d, 113);
  assert.ok(M.isPrime(M.FOLD.p) && M.isPrime(M.FOLD.h) && M.isPrime(M.FOLD.d));
  assert.equal(M.BITS, 11084509);
  near(M.VOXEL * 1000, 4.307, 0.01);
  const scan = M.scan(M.person);
  assert.ok(scan.on.length > 100000, `expected >100k solid voxels, got ${scan.on.length}`);
  assert.ok(scan.skin.length > 10000, `expected >10k skin voxels, got ${scan.skin.length}`);
  const ac233 = M.autocorr(scan.on, scan.words, M.BITS, 233, 25);
  const acOff = M.autocorr(scan.on, scan.words, M.BITS, 197, 25);
  assert.ok(ac233 > acOff + 0.15, `expected strong peak at lag 233 (${ac233}) vs 197 (${acOff})`);
  const acPage = M.autocorr(scan.on, scan.words, M.BITS, 233 * 421, 25);
  const acPageOff = M.autocorr(scan.on, scan.words, M.BITS, 233 * 380, 25);
  assert.ok(acPage > acPageOff + 0.15, `expected strong page peak at 421 (${acPage}) vs 380 (${acPageOff})`);
});

check('titanium oxide thin-film LUT & 22 Dec 2026 Stuttgart dusk ephemeris', () => {
  const lut = M.filmLUT(64, 8, 260);
  assert.equal(lut.length, 64 * 8 * 3);
  for (let i = 0; i < lut.length; i++) {
    assert.ok(Number.isFinite(lut[i]) && lut[i] >= 0 && lut[i] <= 2.0, `LUT[${i}] invalid: ${lut[i]}`);
  }
  const day = 2461396.5; // 22 Dec 2026 UTC
  const jd = M.dusk(48.78, 9.18, day, 15);
  const s = M.sunRaDec(jd);
  const loc = M.toLocal(s.ra, s.dec, M.gmst(jd) + 9.18 * Math.PI / 180, 48.78 * Math.PI / 180);
  const altDeg = Math.asin(loc[1]) * 180 / Math.PI;
  near(altDeg, -15, 0.3);
});

/* ---------- 2. Static portfolio & hygiene checks ---------- */
check('Precision Lab v1.1 opt-in, 16 tokens, shared fonts, portfolio back-link & clean hygiene', () => {
  assert.match(HTML, /<html[^>]+lang="en"[^>]+data-design="precision-lab"/i);
  assert.equal(/data-accent=/i.test(HTML), false, 'Precision Lab page must not set data-accent');
  assert.equal(/\/design\/xallace-ui\.css/i.test(HTML), false, 'Precision Lab page must not load xallace-ui.css');
  assert.match(HTML, /<link\s+rel="stylesheet"\s+href="\/fonts\/xallace-type\.css">/i);
  assert.match(HTML, /<script\s+src="\/fonts\/xallace-type\.js"\s+defer><\/script>/i);
  assert.equal(/document\.write\(/i.test(HTML), false, 'index.html must not use document.write()');
  assert.equal(/claude/i.test(HTML), false, 'index.html must not contain stale agent metadata or shims');
  assert.match(HTML, /<a\s+class="back"\s+href="\.\.\/#more-projects">/i);
  assert.equal(/fonts\.(googleapis|gstatic)\.com/i.test(HTML), false, 'no Google Fonts allowed');
  assert.equal(/1967[\s-]*(technical[\s-]*)?book[\s-]*plate/i.test(HTML), false, 'no legacy Book Plate wording');

  const tokens = [
    ['--bg-app', '#090d16'], ['--bg-panel', '#101927'], ['--bg-card', '#111d2b'], ['--bg-alt', '#0e1722'],
    ['--border', '#2b394a'], ['--border-subtle', '#223043'], ['--ink', '#edf4ff'], ['--text', '#e7eef9'],
    ['--muted', '#a4b5cc'], ['--dim', '#8da2bc'], ['--light', '#8496b1'], ['--primary', '#61c5ff'],
    ['--accent', '#ff846a'], ['--accent-2', '#f4ac63'], ['--ok', '#7fe7b6'], ['--bad', '#ff7b82']
  ];
  for (const [name, hex] of tokens) {
    assert.match(HTML, new RegExp(`${name}\\s*:\\s*${hex}\\b`, 'i'), `missing token ${name}: ${hex}`);
  }
});

/* ---------- 3. Live headless browser E2E check (WebGL + all 5 rooms + 0 errors) ---------- */
async function runBrowserCheck() {
  const candidates = process.platform === 'darwin'
    ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
    : [
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
      ];
  const exe = candidates.find(p => existsSync(p));
  assert.ok(exe, 'Headless Edge or Chrome not found for live WebGL verification');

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

  const profile = mkdtempSync(path.join(os.tmpdir(), 'fremdkoerper-verify-'));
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

    await send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/fremdkoerper/` }, sid);

    // Wait for boot() to finish (window.ok === 1)
    let ready = false;
    for (let i = 0; i < 80; i++) {
      ready = await evalJS(sid, 'window.ok === 1');
      if (ready) break;
      await sleep(200);
    }
    assert.equal(ready, true, 'Fremdkörper failed to finish boot() (window.ok !== 1)');

    // Wait two animation frames after boot & dismiss intro cleanly
    const initState = await evalJS(sid, `(() => {
      const glCv = document.getElementById('gl');
      const inkCv = document.getElementById('ink');
      const nogl = document.getElementById('nogl');
      const back = document.querySelector('header a.back');
      return {
        live: document.body.classList.contains('live'),
        noglHidden: nogl.hidden,
        glW: glCv.width,
        glH: glCv.height,
        inkW: inkCv.width,
        inkH: inkCv.height,
        room: document.getElementById('stage').dataset.room,
        backHref: back?.getAttribute('href') || ''
      };
    })()`);
    assert.equal(initState.live, true, 'body should have .live class');
    assert.equal(initState.noglHidden, true, '#nogl fallback must remain hidden when WebGL 2 is active');
    assert.ok(initState.glW >= 640 && initState.glH >= 400, `WebGL canvas too small: ${initState.glW}x${initState.glH}`);
    assert.ok(initState.inkW >= 1280 && initState.inkH >= 800, `Ink canvas too small: ${initState.inkW}x${initState.inkH}`);
    assert.equal(initState.room, 'scale', 'initial room should be scale');
    assert.equal(initState.backHref, '../#more-projects');

    // Switch through all 5 rooms and confirm active tab, readouts, WebGL context, and distinct rendered frames
    const rooms = ['scale', 'tool', 'machine', 'craft', 'software'];
    const frames = new Set();
    for (const id of rooms) {
      await evalJS(sid, `document.querySelector('nav button[data-room="${id}"]').click();`);
      await sleep(750);
      const st = await evalJS(sid, `(() => {
        const btn = document.querySelector('nav button[data-room="${id}"]');
        const glCv = document.getElementById('gl');
        const gl = glCv.getContext('webgl2');
        return {
          room: document.getElementById('stage').dataset.room,
          selected: btn?.getAttribute('aria-selected'),
          name: document.getElementById('r-name')?.textContent.trim(),
          big: document.getElementById('r-big')?.textContent.trim(),
          tapeVal: document.getElementById('tape')?.getAttribute('aria-valuenow'),
          hasGL: !!gl,
          glErr: gl ? gl.getError() : -1,
          contextLost: gl ? gl.isContextLost() : true
        };
      })()`);
      const shot = await send('Page.captureScreenshot', { format: 'png' }, sid);
      const pngBytes = Buffer.from(shot.result?.data || '', 'base64');
      assert.equal(st.room, id, `expected room ${id}, got ${st.room}`);
      assert.equal(st.selected, 'true', `tab ${id} should have aria-selected="true"`);
      assert.ok(st.name && st.name.length > 0, `room ${id} missing #r-name readout`);
      assert.ok(st.big && st.big.length > 0, `room ${id} missing #r-big readout`);
      assert.ok(st.tapeVal !== null, `room ${id} missing tape aria-valuenow`);
      assert.equal(st.hasGL, true, `room ${id} WebGL 2 context missing`);
      assert.equal(st.contextLost, false, `room ${id} WebGL 2 context lost`);
      assert.equal(st.glErr, 0, `room ${id} WebGL 2 reported error ${st.glErr}`);
      assert.ok(pngBytes.length > 15000, `room ${id} rendered frame looks blank (${pngBytes.length} bytes)`);
      frames.add(shot.result.data);
    }
    assert.equal(frames.size, rooms.length, `expected ${rooms.length} distinct rendered rooms, got ${frames.size}`);

    // Open & close the Findings/Sources panel
    await evalJS(sid, `document.getElementById('info').click();`);
    await sleep(200);
    const panelOpen = await evalJS(sid, `({
      open: document.getElementById('panel').classList.contains('open'),
      hasHeading: !!document.querySelector('#panel h2'),
      hasPortfolioLink: !!document.querySelector('#panel a[href="https://xallace.github.io/"]')
    })`);
    assert.equal(panelOpen.open, true, 'info panel should open');
    assert.equal(panelOpen.hasHeading, true, 'info panel should render heading');
    assert.equal(panelOpen.hasPortfolioLink, true, 'info panel should include xallace.github.io link');
    await evalJS(sid, `document.getElementById('close').click();`);
    await sleep(150);
    const panelClosed = await evalJS(sid, `!document.getElementById('panel').classList.contains('open')`);
    assert.equal(panelClosed, true, 'info panel should close');

    assert.deepEqual(errors, [], `Browser reported console/page errors: ${errors.join(' | ')}`);
    await send('Target.closeTarget', { targetId: result.targetId });
    passed += 1;
    console.log('  PASS  live WebGL 2 render, all 5 rooms (scale/tool/machine/craft/software), info panel & 0 console/page errors');
  } finally {
    try { await send('Browser.close'); } catch { /* ignore */ }
    ws.close();
    server.close();
    await sleep(600);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* Edge may hold profile briefly */ }
  }
}

await runBrowserCheck();
console.log(`→ fremdkoerper verify: ${passed}/${passed} checks passed`);
