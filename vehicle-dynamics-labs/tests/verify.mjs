/* Vehicle Dynamics Labs · runs every lab's tests/verify.mjs and checks the hub's lab list.
   Run: node vehicle-dynamics-labs/tests/verify.mjs */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const hub = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hubJs = readFileSync(path.join(hub, 'hub.js'), 'utf8');
const listed = [...hubJs.matchAll(/id: '([a-z-]+)', no: \d+, ready: (true|false)/g)].map((m) => ({ id: m[1], ready: m[2] === 'true' }));
let failed = 0;
const say = (ok, msg) => { console.log(`${ok ? '[PASS]' : '[FAIL]'} ${msg}`); if (!ok) failed++; };

say(listed.length > 0, `hub.js lists ${listed.length} labs`);
const dirs = readdirSync(hub, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(path.join(hub, d.name, 'index.html'))).map((d) => d.name);
for (const d of dirs) say(listed.some((l) => l.id === d && l.ready), `lab folder ${d}/ is listed in hub.js as ready`);
for (const l of listed.filter((x) => x.ready)) {
  say(existsSync(path.join(hub, l.id, 'index.html')), `ready lab ${l.id}/ has an index.html`);
  const t = path.join(hub, l.id, 'tests', 'verify.mjs');
  if (!existsSync(t)) { say(false, `${l.id}/tests/verify.mjs exists`); continue; }
  const r = spawnSync(process.execPath, [t], { encoding: 'utf8' });
  const last = (r.stdout || '').trim().split('\n').pop();
  say(r.status === 0, `${l.id}: ${last}`);
  if (r.status !== 0) console.log(r.stdout + r.stderr);
}
console.log(failed ? `\n${failed} failure(s).` : '\nAll labs pass.');
process.exit(failed ? 1 : 0);
