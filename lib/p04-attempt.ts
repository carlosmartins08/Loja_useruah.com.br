import {
  persistKValue, readKCart, readKOperations, settleKCart, validKLines, withKLock, type KLine,
} from './k-storage';

export type OrderInput = {
  revision: string; intentions: KLine[]; proof: string; acceptanceId: string; confirmed: true; conditions: unknown;
};
export type Attempt = { owner: 'A'; key: string; body: OrderInput; orderId?: string };
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function slot(owner: 'A') {
  if (owner !== 'A') throw Error('K_OWNER_INVALID');
  return 'ruah-p04:user:' + owner + ':v1';
}

function text(value: unknown) {
  return typeof value === 'string' && !!value && value.trim() === value;
}

function validate(attempt: Attempt) {
  const body = attempt?.body;
  if (attempt?.owner !== 'A' || !text(attempt.key) || !uuid.test(attempt.key) || Object.keys(attempt).length !== 3 ||
      !body || Object.keys(body).length !== 6 || !Object.hasOwn(body, 'conditions') ||
      !text(body.revision) || !text(body.acceptanceId) || !text(body.proof) || body.confirmed !== true ||
      !validKLines(body.intentions) || !body.intentions.length) throw Error('P04_ATTEMPT_INVALID');
}

function same(a: KLine[], b: KLine[]) {
  return a.length === b.length && a.every(item => b.some(line =>
    item.variantId === line.variantId && item.sku === line.sku && item.quantity === line.quantity));
}

function guard(valid: () => boolean) {
  if (!valid()) throw Error('K_SESSION');
}

export function readAttempt(owner: 'A'): Attempt | null {
  const raw = window.localStorage.getItem(slot(owner));
  if (raw === null) return null;
  const attempt: Attempt = JSON.parse(raw);
  validate(attempt);
  const prefix = 'p04:' + attempt.key + ':';
  const op = readKOperations(owner).find(value => value.startsWith(prefix));
  if (!op) return attempt;
  const [, , id, outcome, ...extra] = op.split(':');
  if (!id || extra.length || !['kept', 'applied'].includes(outcome)) throw Error('P04_ATTEMPT_INVALID');
  return { ...attempt, orderId: decodeURIComponent(id) };
}

export async function prepareAttempt(owner: 'A', revision: string, body: OrderInput, valid: () => boolean) {
  const storage = slot(owner);
  const snapshot: OrderInput = JSON.parse(JSON.stringify(body));
  return withKLock(async () => {
    guard(valid);
    const prior = readAttempt(owner);
    const cart = await readKCart(owner);
    guard(valid);
    if (prior?.orderId) throw Error('P04_DEMONSTRATION_COMPLETE');
    if (prior) {
      if (revision !== prior.body.revision || JSON.stringify(snapshot) !== JSON.stringify(prior.body)) {
        throw Error('P04_ATTEMPT_PENDING');
      }
      return prior;
    }
    const attempt: Attempt = { owner, key: crypto.randomUUID(), body: snapshot };
    validate(attempt);
    if (cart.revision !== revision || revision !== snapshot.revision ||
        cart.quote !== snapshot.proof || !same(cart.lines, snapshot.intentions)) throw Error('K_REVISION_CONFLICT');
    persistKValue(storage, attempt, () => guard(valid));
    guard(valid);
    return attempt;
  });
}

// Only a definitive refusal may release a pending key. Timeouts and ambiguous responses must retry it.
export async function rejectAttempt(owner: 'A', key: string, valid: () => boolean) {
  return withKLock(() => {
    guard(valid);
    const prior = readAttempt(owner);
    if (!prior || prior.key !== key || prior.orderId) throw Error('P04_ATTEMPT_CONFLICT');
    guard(valid);
    window.localStorage.removeItem(slot(owner));
    if (readAttempt(owner)) throw Error('K_WRITE_UNCONFIRMED');
    guard(valid);
  });
}

// Only two definitive misses allow a user-initiated replay. A winning order can
// belong to another attempt, even when the items match the current cart exactly.
export async function resolveAttempt<T extends { orderId: string }>(
  attempt: Attempt, lookup: (attempt?: Attempt) => Promise<T | null>,
) {
  const keyed = await lookup(attempt);
  const owned = await lookup();
  if (keyed && keyed.orderId !== owned?.orderId) throw Error('P04_UNCERTAIN');
  if (keyed) return { kind: 'matched', receipt: keyed } as const;
  if (owned) return { kind: 'other', receipt: owned } as const;
  return { kind: 'absent' } as const;
}

// Only pass the authoritative receipt fetched for this account and attempt.
export async function reconcileAttempt(owner: 'A', key: string, receipt: { orderId: string; lines: KLine[] }, valid: () => boolean, verifiedRevision?: string) {
  const { orderId } = receipt;
  const lines = receipt.lines.map(({ variantId, sku, quantity }) => ({ variantId, sku, quantity }));
  return withKLock(async () => {
    const check = () => guard(valid);
    check();
    const prior = readAttempt(owner);
    if (!prior || prior.key !== key || (verifiedRevision !== undefined && prior.body.revision !== verifiedRevision) ||
        !text(orderId) || !validKLines(lines) || !same(lines, prior.body.intentions)) {
      throw Error('P04_ATTEMPT_CONFLICT');
    }
    const id = encodeURIComponent(orderId);
    const token = 'p04:' + key + ':' + id;
    const recorded = readKOperations(owner).find(op => op.startsWith('p04:') && op.split(':')[2] === id);
    if (recorded || prior.orderId) {
      if (prior.orderId !== orderId || !recorded?.startsWith(token + ':')) throw Error('P04_ATTEMPT_CONFLICT');
      const cart = await readKCart(owner);
      check();
      return { cart, preserved: recorded.endsWith(':kept') };
    }
    return settleKCart(owner, prior.body.revision, prior.body.intentions, token, check);
  });
}
