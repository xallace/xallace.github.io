/* Lab 19 model checks. Run: node tests/verify.mjs
   The checks themselves live in ../checks.js (the app shows the same table). */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const M = require(path.resolve(here, '..', 'model.js'));
const C = require(path.resolve(here, '..', 'checks.js'));

let failed = 0, passed = 0, dev = 0;
for (const c of C.run(M)) {
  if (c.kind === 'deviation') { dev++; console.log(`  [DEV ] ${c.name} · book ${c.book} · model ${c.model}${c.ok ? '' : '  (deviation changed!)'}`); if (!c.ok) failed++; continue; }
  if (c.ok) { passed++; console.log(`  [PASS] ${c.name} · ${c.model}`); }
  else { failed++; console.log(`  [FAIL] ${c.name} · book ${c.book} · model ${c.model}`); }
}
console.log(`\n${passed} passed, ${failed} failed, ${dev} known deviation(s).`);
process.exit(failed ? 1 : 0);
