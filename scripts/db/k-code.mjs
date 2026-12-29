import { createHash, randomBytes } from 'node:crypto';
import { readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';

const owner = process.argv[2];
const isolated = process.argv.length === 4 && process.argv[3] === '--04a';
const prefix = isolated ? 'p04-' : 'k-';
if ((!isolated && process.argv.length !== 3) || (owner !== 'A' && owner !== 'B')) {
  throw Error('Uso: node scripts/db/k-code.mjs A|B [--04a]');
}
// Inherit the existing C1 owner-only ACL. Never create an unprotected .c1.
if (!statSync('.c1/c2.json').isFile()) throw Error('C2 indisponível');
for (const name of readdirSync('.c1')) {
  if (!name.startsWith(prefix) || !/^(code|session|lock)-[a-f0-9]{64}$/.test(name.slice(prefix.length))) continue;
  try {
    const file = '.c1/' + name;
    if (Date.now() - statSync(file).mtimeMs > 3600000) unlinkSync(file);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
const code = randomBytes(16).toString('hex');
const digest = createHash('sha256').update(code).digest('hex');
writeFileSync('.c1/' + prefix + 'code-' + digest, JSON.stringify({ owner, expiresAt: Date.now() + 300000 }),
  { mode: 0o600, flag: 'wx' });
console.log(code);
