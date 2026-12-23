#!/usr/bin/env node
/**
 * Hygiene, hub-integration, reducer & live browser E2E verification suite for HIVE/1 (APP-08).
 * Run: node hive1/tests/verify.mjs
 */

import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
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

console.log('HIVE/1 · hygiene, hub integration & live browser E2E verification');

/* ---------- 1. Static hygiene & Precision Lab checks ---------- */
check('public IP and privacy hygiene (0 private paths, LAN IPs, OEM names, or Doc IDs)', () => {
  const forbidden = [
    /walte/i,
    /192\.168\./,
    /LocalMotors/i,
    /RallyFighter/i,
    /Tertia/i,
    /Bewerbung/i,
    /169Yvxz/,
    /fonts\.googleapis\.com/i,
    /cdn\.jsdelivr\.net/i,
    /unpkg\.com/i,
    /https?:\/\//i,
  ];
  for (const re of forbidden) {
    assert.ok(!re.test(HTML), `Forbidden pattern matched in hive1/index.html: ${re}`);
  }
});

check('Precision Lab v1.1 markers, self-hosted fonts & portfolio back-link present', () => {
  assert.match(HTML, /<html[^>]+data-design=["']precision-lab["']/i);
  assert.ok(HTML.includes('/fonts/xallace-type.css'), 'missing /fonts/xallace-type.css');
  assert.ok(HTML.includes('/fonts/xallace-type.js'), 'missing /fonts/xallace-type.js');
  assert.match(HTML, /Iosevka Charon Mono/i);
  assert.ok(!/JetBrains Mono/i.test(HTML), 'banned font JetBrains Mono found');
  assert.match(HTML, /href=["']\/["']/, 'missing link back to portfolio root /');
});

check('all 9 scenes and 6 sandbox action buttons exist in DOM', () => {
  for (let i = 1; i <= 9; i++) {
    assert.ok(HTML.includes(`id="s${i}"`), `missing scene #s${i}`);
  }
  for (const act of ['dispatch', 'lock', 'conflict', 'secret', 'resolve', 'reset']) {
    assert.ok(HTML.includes(`data-act="${act}"`), `missing sandbox button ${act}`);
  }
});

check('hub integration: cards-data.js (app-08), app-08.svg, README.md & index.html', () => {
  const cardsRaw = readFileSync(path.join(REPO_DIR, 'assets', 'cards', 'cards-data.js'), 'utf8');
  assert.ok(cardsRaw.includes('"id": "app-08"'), 'app-08 missing in cards-data.js');
  assert.ok(cardsRaw.includes('"href": "hive1/"'), 'hive1/ href missing in cards-data.js');
  const svgPath = path.join(REPO_DIR, 'assets', 'cards', 'app-08.svg');
  assert.ok(existsSync(svgPath), 'assets/cards/app-08.svg missing');
  const svg = readFileSync(svgPath, 'utf8');
  assert.ok(svg.includes('<svg') && svg.includes('viewBox="0 0 800 800"'), 'invalid app-08.svg');
  const hubHtml = readFileSync(path.join(REPO_DIR, 'index.html'), 'utf8');
  assert.ok(hubHtml.includes('More Projects</span><b>09</b>'), 'More Projects count not updated to 09');
  assert.ok(hubHtml.includes('Search 26 projects'), 'Search placeholder not updated to 26 projects');
});

/* ---------- 2. Headless Edge/Chrome live E2E checks ---------- */
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  let p = path.join(REPO_DIR, u);
  if (!p.startsWith(REPO_DIR)) { res.writeHead(403).end(); return; }
  if (existsSync(p) && p.endsWith(path.sep) || (existsSync(p) && !path.extname(p))) {
    const idx = path.join(p, 'index.html');
    if (existsSync(idx)) p = idx;
  }
  if (!existsSync(p)) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream' });
  res.end(readFileSync(p));
});

await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/hive1/`;

const browserExe = process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const profile = mkdtempSync(path.join(os.tmpdir(), 'hive1-verify-'));
const cdpPort = 9500 + Math.floor(Math.random() * 300);
const isEdge = /msedge/i.test(browserExe);
const proc = spawn(browserExe, [
  '--headless=new',
  isEdge ? '--inprivate' : '--incognito',
  '--disable-sync',
  '--disable-extensions',
  '--no-first-run',
  '--no-default-browser-check',
  '--hide-scrollbars',
  `--remote-debugging-port=${cdpPort}`,
  `--user-data-dir=${profile}`,
  'about:blank',
], { stdio: 'ignore', detached: true });
proc.unref();

const sleep = ms => new Promise(r => setTimeout(r, ms));
let ver;
for (let i = 0; i < 60 && !ver; i++) {
  try { ver = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json(); } catch { await sleep(250); }
}
assert.ok(ver, `Headless browser failed to start: ${browserExe}`);

const ws = new WebSocket(ver.webSocketDebuggerUrl);
let seq = 0;
const pending = new Map();
const errors = [];
const extUrls = [];

ws.onmessage = ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') {
    errors.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errors.push('console.error: ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
  } else if (m.method === 'Network.requestWillBeSent') {
    const reqUrl = m.params.request.url || '';
    if (!reqUrl.startsWith(`http://127.0.0.1:${port}`) && !reqUrl.startsWith('data:') && reqUrl !== 'about:blank') {
      extUrls.push(reqUrl);
    }
  }
};
await new Promise(r => ws.onopen = r);
const send = (method, params = {}, sessionId) => new Promise(res => {
  const msg = { id: ++seq, method, params };
  if (sessionId) msg.sessionId = sessionId;
  pending.set(msg.id, res);
  ws.send(JSON.stringify(msg));
});
const evalVal = async (sid, expr) => {
  const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sid);
  assert.ok(!res.result?.exceptionDetails, `Eval exception: ${JSON.stringify(res.result?.exceptionDetails)}`);
  return res.result?.result?.value;
};

try {
  // Desktop 1440x900
  const { result: t1 } = await send('Target.createTarget', { url: 'about:blank' });
  const sid1 = (await send('Target.attachToTarget', { targetId: t1.targetId, flatten: true })).result.sessionId;
  await send('Runtime.enable', {}, sid1);
  await send('Network.enable', {}, sid1);
  await send('Page.enable', {}, sid1);
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sid1);
  await send('Page.navigate', { url }, sid1);
  await sleep(1600);

  const boot = await evalVal(sid1, '({ ok: !!window.HIVE1, s: window.HIVE1.state(), sw: document.documentElement.scrollWidth, iw: innerWidth })');
  check('desktop 1440x900 loads cleanly with 0 horizontal overflow and baseline rev=29', () => {
    assert.equal(boot.ok, true);
    assert.equal(boot.s.scene, 1);
    assert.equal(boot.s.rev, 29);
    assert.ok(boot.sw <= boot.iw + 1, `Horizontal overflow: ${boot.sw} > ${boot.iw}`);
  });

  // Step through all 9 scenes
  const sceneCheck = await evalVal(sid1, `(() => {
    const out = [];
    for (let i = 0; i < 9; i++) {
      window.HIVE1.goTo(i);
      const st = window.HIVE1.state();
      out.push({ scene: st.scene, on: document.getElementById('s' + (i + 1)).classList.contains('on'), sw: document.documentElement.scrollWidth, iw: innerWidth });
    }
    return out;
  })()`);
  check('all 9 scenes activate cleanly on desktop with 0 horizontal overflow', () => {
    assert.equal(sceneCheck.length, 9);
    for (let i = 0; i < 9; i++) {
      assert.equal(sceneCheck[i].scene, i + 1);
      assert.equal(sceneCheck[i].on, true, `scene ${i + 1} missing .on`);
      assert.ok(sceneCheck[i].sw <= sceneCheck[i].iw + 1, `overflow on scene ${i + 1}`);
    }
  });

  // Scene 09 interactive sandbox E2E
  const sb = await evalVal(sid1, `(() => {
    window.HIVE1.goTo(8);
    const s0 = window.HIVE1.state();
    const rDispatch = window.HIVE1.run('dispatch');
    const s1 = window.HIVE1.state();
    const rLock = window.HIVE1.run('lock');
    const s2 = window.HIVE1.state();
    const rConflict = window.HIVE1.run('conflict');
    const s3 = window.HIVE1.state();
    const rSecret = window.HIVE1.run('secret');
    const s4 = window.HIVE1.state();
    const rResolve = window.HIVE1.run('resolve');
    const s5 = window.HIVE1.state();
    const rReset = window.HIVE1.run('reset');
    const s6 = window.HIVE1.state();
    return { s0, rDispatch, s1, rLock, s2, rConflict, s3, rSecret, s4, rResolve, s5, rReset, s6 };
  })()`);

  check('Scene 09 live reducer: dispatch, lock, cross-OS conflict (exit 2), secret scrubber (exit 3), resolve (X), reset', () => {
    assert.equal(sb.rDispatch.exit, 0);
    assert.equal(sb.s1.rev, sb.s0.rev + 1);
    assert.notEqual(sb.s1.sha, sb.s0.sha);
    assert.match(sb.s1.sha, /^[0-9a-f]{8}$/);
    assert.ok(sb.s1.text.includes('Run validation matrix'));

    assert.equal(sb.rLock.exit, 0);
    assert.equal(sb.s2.rev, sb.s1.rev + 1);
    assert.ok(sb.s2.locks.some(l => l.actor === 'vec'));

    // Cross-OS lock conflict must return exit 2 and NOT mutate rev or sha
    assert.equal(sb.rConflict.exit, 2);
    assert.equal(sb.s3.rev, sb.s2.rev);
    assert.equal(sb.s3.sha, sb.s2.sha);

    // Secret scrubber must return exit 3 and NOT mutate rev or sha
    assert.equal(sb.rSecret.exit, 3);
    assert.equal(sb.s4.rev, sb.s3.rev);
    assert.equal(sb.s4.sha, sb.s3.sha);
    assert.ok(!sb.s4.text.includes('AIza'));

    // Resolve X must prune open message ID
    assert.equal(sb.rResolve.exit, 0);
    assert.equal(sb.s5.rev, sb.s4.rev + 1);
    assert.ok(!sb.s5.text.includes(`\n${sb.rResolve.id}|`));

    // Reset restores baseline rev=29 and sha
    assert.equal(sb.rReset.exit, 0);
    assert.equal(sb.s6.rev, sb.s0.rev);
    assert.equal(sb.s6.sha, sb.s0.sha);
  });

  // Calm motion toggle
  const calmOk = await evalVal(sid1, `(() => {
    window.HIVE1.setCalm(true);
    const on = document.documentElement.classList.contains('calm');
    window.HIVE1.setCalm(false);
    const off = !document.documentElement.classList.contains('calm');
    return { on, off };
  })()`);
  check('Calm Motion mode toggles cleanly', () => {
    assert.equal(calmOk.on, true);
    assert.equal(calmOk.off, true);
  });

  await send('Target.closeTarget', { targetId: t1.targetId });

  // Mobile 390x844
  const { result: t2 } = await send('Target.createTarget', { url: 'about:blank' });
  const sid2 = (await send('Target.attachToTarget', { targetId: t2.targetId, flatten: true })).result.sessionId;
  await send('Runtime.enable', {}, sid2);
  await send('Network.enable', {}, sid2);
  await send('Page.enable', {}, sid2);
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sid2);
  await send('Page.navigate', { url }, sid2);
  await sleep(1400);

  const mob = await evalVal(sid2, `(() => {
    const out = [];
    for (const idx of [0, 3, 6, 8]) {
      window.HIVE1.goTo(idx);
      out.push({ scene: idx + 1, sw: document.documentElement.scrollWidth, iw: innerWidth });
    }
    return out;
  })()`);
  check('mobile 390x844 renders Scenes 01/04/07/09 with 0 horizontal overflow', () => {
    for (const row of mob) {
      assert.ok(row.sw <= row.iw + 1, `Mobile overflow on scene ${row.scene}: ${row.sw} > ${row.iw}`);
    }
  });
  await send('Target.closeTarget', { targetId: t2.targetId });

  check('0 console errors, 0 uncaught exceptions, 0 external network requests', () => {
    assert.deepEqual(errors, [], `Browser errors: ${errors.join(' | ')}`);
    assert.deepEqual(extUrls, [], `External network requests: ${extUrls.join(' | ')}`);
  });
} finally {
  await send('Browser.close').catch(() => {});
  ws.close();
  server.close();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}

console.log(`\nHIVE/1 verification: ${passed}/${passed} PASS`);
