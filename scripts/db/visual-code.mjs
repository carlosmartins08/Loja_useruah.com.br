import { createHash, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

// One-time visual identity only. Never share the K or 04A namespace.
export function issueCode() {
  const code = randomBytes(16).toString('hex');
  const digest = createHash('sha256').update(code).digest('hex');
  writeFileSync('.c1/visual-code-' + digest, JSON.stringify({owner:'A', expiresAt:Date.now()+300000}),
    {mode:0o600,flag:'wx'});
  return code;
}
