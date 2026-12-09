/* Vehicle Dynamics Labs · runs every focused chapter lab's tests/verify.mjs AND workbench/tests/verify.mjs.
   Run: node vehicle-dynamics-labs/tests/verify.mjs */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const hub = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hubJs = readFileSync(path.join(hub, 'hub.js'), 'utf8');
const listed = [...hubJs.matchAll(/id: '([a-z-]+)', no: \d+, ready: (true|false)/g)].map((m) => ({ id: m[1], ready: m[2] === 'true' }));
const wbListed = [...hubJs.matchAll(/href: 'workbench\/#([a-z-]+)'/g)].map((m) => m[1]);
let failed = 0, totalPassed = 0, totalFailed = 0, totalDevs = 0;
const say = (ok, msg) => { console.log(`${ok ? '[PASS]' : '[FAIL]'} ${msg}`); if (!ok) failed++; };

say(listed.length === 5, `hub.js lists ${listed.length} focused chapter labs`);
say(wbListed.length === 5, `hub.js lists ${wbListed.length} full-system workbench modules`);

const dirs = readdirSync(hub, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(path.join(hub, d.name, 'index.html')))
  .map((d) => d.name);

for (const d of dirs) {
  const known = d === 'workbench' || listed.some((l) => l.id === d && l.ready);
  say(known, `module folder ${d}/ is registered in hub.js`);
}

const suites = [...listed.filter((x) => x.ready).map((x) => x.id), 'workbench'];
for (const id of suites) {
  say(existsSync(path.join(hub, id, 'index.html')), `${id}/ has an index.html`);
  const t = path.join(hub, id, 'tests', 'verify.mjs');
  if (!existsSync(t)) { say(false, `${id}/tests/verify.mjs exists`); continue; }
  const r = spawnSync(process.execPath, [t], { encoding: 'utf8' });
  const last = (r.stdout || '').trim().split('\n').pop() || '';
  const m = last.match(/(\d+)\s+passed,\s+(\d+)\s+failed,\s+(\d+)\s+known deviation/);
  if (m) {
    totalPassed += Number(m[1]);
    totalFailed += Number(m[2]);
    totalDevs += Number(m[3]);
  }
  say(r.status === 0, `${id}: ${last}`);
  if (r.status !== 0) console.log(r.stdout + r.stderr);
}

console.log(`\nTotal: ${totalPassed} passed, ${totalFailed} failed, ${totalDevs} known deviation(s) across ${suites.length} suites (${listed.length + wbListed.length} modules).`);
console.log(failed ? `${failed} failure(s).` : 'All labs and workbench pass.');
process.exit(failed ? 1 : 0);
