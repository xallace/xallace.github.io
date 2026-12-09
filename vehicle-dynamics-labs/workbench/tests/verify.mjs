/* Verifies workbench simulation kernels against numerical values from Mitschke/Wallentowitz,
   Dynamik der Kraftfahrzeuge, 5th ed. (57 checks, 10 known deviations).
   Usage: node vehicle-dynamics-labs/workbench/tests/verify.mjs */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

for (const f of ['core', 'data', 'reifen', 'laengs', 'bremsung', 'schwingung', 'einspur', 'pruefung']) {
  require(path.join(__dirname, '..', 'js', 'engine', f + '.js'));
}

const rows = globalThis.KfzDyn.pruefung.run();
const p = (v) => Number(v).toPrecision(4).padStart(10);
let fails = 0, oks = 0, infos = 0;

for (const r of rows) {
  if (r.kind === 'sect') { console.log('\n— ' + r.label); continue; }
  if (r.kind === 'info') {
    infos++;
    const dev = (r.got - r.want) / r.want * 100;
    console.log(`info  ${r.label.padEnd(44)} ${p(r.got)}  Book ${p(r.want)}  (${dev > 0 ? '+' : ''}${dev.toFixed(1)} %, ${r.ref})`);
    continue;
  }
  if (r.ok) oks++; else fails++;
  console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.label.padEnd(44)} ${p(r.got)}  Book ${p(r.want)}  (±${+(r.tol * 100).toFixed(1)} %, ${r.ref})`);
}

console.log(`\n${oks} passed, ${fails} failed, ${infos} known deviation(s).`);
process.exitCode = fails === 0 ? 0 : 1;
