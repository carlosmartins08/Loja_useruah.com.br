import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const lifetimeSeconds = 1800;
type Identity = { owner: 'A' | 'B'; expiresAt: number };

const isolated = process.env.USERUAH_04A === '1';
const visual = process.env.USERUAH_VISUAL === '1';
const pilotRun = process.env.USERUAH_04B_RUN;
if (process.env.USERUAH_04B !== undefined || pilotRun !== undefined) {
  if (process.env.USERUAH_04B !== '1' || !isolated || process.env.USERUAH_VISUAL !== undefined ||
      process.env.USERUAH_C2 !== '1' || process.env.USERUAH_K !== '1' ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(pilotRun ?? '')) {
    throw new Error('p04b_session_configuration_invalid');
  }
}
const directory = pilotRun ? join(process.cwd(), '.c1', '04b', pilotRun) : join(process.cwd(), '.c1');
export const sessionCookie = isolated ? 'ruah_p04_session' : visual ? 'ruah_visual_session' : 'ruah_k_session';

export function tokenFrom(request: Request) {
  const values = (request.headers.get('cookie') ?? '').split(/;\s*/).filter(v => v.startsWith(sessionCookie + '='));
  return values.length === 1 ? values[0].slice(sessionCookie.length + 1) : '';
}

export function trustedRequest(request: Request) {
  const host = '127.0.0.1:3311';
  const origin = 'http://' + host;
  const source = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  const referer = request.headers.get('referer');
  return request.headers.get('host') === host &&
    (source === origin || (request.method === 'GET' && source === null)) &&
    (site === null || site === 'same-origin') &&
    (referer === null || referer.startsWith(origin + '/'));
}

// Serialize experimental requests and revocation across workers without holding a DB lease.
// A crash leaves the token blocked until expiry. Never steal a live lock.
export async function withSessionLock<T>(token: string, run: () => Promise<T>): Promise<T> {
  if (!isolated || !/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(token)) return run();
  const file = join(directory, 'p04-lock-' + createHash('sha256').update(token).digest('hex'));
  for (let i = 0; ; i++) {
    try {
      await writeFile(file, '', { mode: 0o600, flag: 'wx' });
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || i >= 100) throw error;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  }
  try {
    return await run();
  } finally {
    await unlink(file);
  }
}

function record(kind: 'code' | 'session', id: string) {
  return join(directory, (isolated ? 'p04-' : visual ? 'visual-' : 'k-') + kind + '-' + id);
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
    .update(`ruah:${pilotRun ? 'p04b:' + pilotRun : isolated ? 'p04' : visual ? 'visual' : 'k2'}:session:v1:${id}:${identity.owner}:${identity.expiresAt}`).digest('hex');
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
  if (revoke && isolated) return withSessionLock(token, () => resolveSession(token, true));
  return resolveSession(token, revoke);
}

async function resolveSession(token: string, revoke: boolean) {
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
