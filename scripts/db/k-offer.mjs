import { mkdirSync, readdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// No DB, HTTP or automatic refresh. A CLI invocation creates one immutable revision.
const [scenario, ...extra] = process.argv.slice(2);
if (extra.length || !['base', 'price', 'shipping', 'days', 'expired', 'capacity', 'unavailable'].includes(scenario)) {
  throw new Error('Usage: node scripts/db/k-offer.mjs base|price|shipping|days|expired|capacity|unavailable');
}
const root = new URL('../../.c2-store/k-offers/', import.meta.url);
mkdirSync(root, { recursive: true, mode: 0o700 });
const lock = new URL('../p04-offer.lock',root);
writeFileSync(lock,'',{flag:'wx',mode:0o600});
try { appendRevision(); } finally { unlinkSync(lock); }

function appendRevision() {
  const index = readdirSync(root).length + 1;
  const issuedAtMs = Date.now();
  const revision = {
    index, scenario, issuedAtMs,
    expiresAtMs: issuedAtMs + (scenario === 'expired' ? 0 : 86_400_000),
  };
  const path = fileURLToPath(new URL(index + '.json', root));
  writeFileSync(path, JSON.stringify(revision) + '\n', { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify(revision));
}
