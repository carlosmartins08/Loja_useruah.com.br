import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const lifetimeSeconds = 1800;
type Identity = { owner: 'A' | 'B'; expiresAt: number };

function record(kind: 'code' | 'session', id: string) {
  return join(process.cwd(), '.c1', 'k-' + kind + '-' + id);
}

async function active(file: string, consume = false): Promise<Identity | null> {
  try {
    // Claim by atomic rename before opening the file, including on Windows.
    if (consume) {
      const claimed = record('code', randomBytes(32).toString('hex'));
      await rename(file, claimed);
      file = claimed;
    }
    const data = await readFile(file, 'utf8');
    if (consume) await unlink(file);
    const { owner, expiresAt } = JSON.parse(data);
    if ((owner !== 'A' && owner !== 'B') || !Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) return null;
    return { owner, expiresAt };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

function sign(id: string, identity: Identity) {
  return createHmac('sha256', process.env.AUTH_SESSION_SECRET!)
    .update(`ruah:k2:session:v1:${id}:${identity.owner}:${identity.expiresAt}`).digest('hex');
}

export async function preview(code: string) {
  if (!/^[a-f0-9]{32}$/.test(code)) return null;
  return active(record('code', createHash('sha256').update(code).digest('hex')));
}

export async function redeem(code: string) {
  if (!/^[a-f0-9]{32}$/.test(code)) return null;
  const digest = createHash('sha256').update(code).digest('hex');
  const claimed = await active(record('code', digest), true);
  if (!claimed) return null;
  const id = randomBytes(32).toString('hex');
  const identity = { owner: claimed.owner, expiresAt: Date.now() + lifetimeSeconds * 1000 };
  const token = id + '.' + sign(id, identity);
  await writeFile(record('session', id), JSON.stringify(identity), { mode: 0o600, flag: 'wx' });
  return { token, identity };
}

export async function session(token: string, revoke = false) {
  if (!/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(token)) return null;
  const [id, signature] = token.split('.');
  const file = record('session', id);
  const identity = await active(file);
  if (!identity || !timingSafeEqual(Buffer.from(signature), Buffer.from(sign(id, identity)))) return null;
  if (revoke) {
    try {
      await unlink(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    return null;
  }
  return identity;
}
