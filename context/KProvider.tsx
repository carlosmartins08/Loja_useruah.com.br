'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CartContext } from './CartContext';
import { kNamespace, reserveGuest, recoverKCart, readKCart, saveKCart, type KCart, type KLine } from '@/lib/k-storage';
import type { KProductIdentity, KQuote } from '@/lib/k-quote';

type Command = { kind: 'refresh' } | { kind: 'confirm' } |
  { kind: 'add'; variantId: string; sku: string } |
  { kind: 'edit'; sku: string; quantity: number };

export interface ExperimentalCart {
  simulation?: boolean;
  recovery?: boolean;
  revision?: string;
  sessionExpiry?: number | null;
  identity: Identity['owner'] | undefined;
  login: (code: string) => void;
  logout: () => void;
  lines: KLine[];
  quote: KQuote | null;
  identities: KProductIdentity[];
  pending?: KLine[];
  busy: boolean;
  readOnly?: boolean;
  message: string;
  add: (variantId: string, sku: string) => void;
  setQuantity: (sku: string, quantity: number) => void;
  refresh: () => void;
  confirm: () => void;
}

const messages: Record<string, string> = {
  capacity_exceeded: 'Limite de capacidade da oferta atingido. Reduza a quantidade.',
  aggregate_capacity_exceeded: 'Limite de capacidade da oferta atingido. Reduza a quantidade.',
  sold_out: 'Esta variante está esgotada.',
  expired: 'Oferta vencida. Aguarde uma nova oferta e atualize a cotação.',
  invalid_proof: 'Cotação inválida. Confira a seleção antes de continuar.',
  K_CODE_INVALID: 'Código inválido, utilizado ou vencido. Atualize e solicite outro código de teste.',
  K_SESSION: 'Sessão alterada ou indisponível. Atualize para conferir a conta.',
  K_LOCK_UNAVAILABLE: 'Este navegador permite somente consulta. Use um navegador com Web Locks.',
  K_STORAGE_INVALID: 'Dados inválidos preservados. Revise o armazenamento deste navegador.',
  K_STORAGE_UNAVAILABLE: 'Não foi possível ler seu carrinho. Tente atualizar.',
  K_WRITE_FAILED: 'Não foi possível salvar. Atualize o carrinho antes de tentar novamente.',
  K_WRITE_UNCONFIRMED: 'Gravação sem confirmação. Atualize para conferir antes de repetir.',
  K_REVISION_CONFLICT: 'O carrinho mudou em outra aba. Atualize antes de editar.',
};

// Start at dispatch, not receipt. Network latency can shorten a quote, never extend it.
// Monotonic time handles wall clock changes. Wall elapsed also counts suspended tabs.
type Deadline = { wall: number; monotonic: number };
function startClock(): Deadline {
  return { wall: Date.now(), monotonic: performance.now() };
}
function deadline(start: Deadline, end: number, serverNow: number): Deadline {
  const ttl = end - serverNow;
  return { wall: start.wall + ttl, monotonic: start.monotonic + ttl };
}
function remaining(limit: Deadline) {
  return Math.min(limit.wall - Date.now(), limit.monotonic - performance.now());
}
function live(limit?: Deadline) {
  return !limit || remaining(limit) > 0;
}
type TimedQuote = KQuote & { limit?: Deadline };

async function quote(lines: KLine[], previous: unknown, accept: boolean): Promise<TimedQuote | null> {
  if (!lines.length) return null;
  const start = startClock();
  const response = await fetch('/api/experimental/cart/quote', {
    method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ intentions: lines, previous: previous || undefined, accept, review: previous === null }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error('quote_unavailable');
  const result: KQuote = await response.json();
  if (result.status === 'refused') return result;
  const limit = deadline(start, Date.parse(result.expiresAt), result.serverNowMs);
  if (!live(limit)) throw Error('expired');
  return { ...result, limit };
}

function compose(lines: KLine[], action: Command) {
  if (action.kind === 'add') {
    const existing = lines.find(row => row.sku === action.sku);
    if (!existing) return [...lines, { sku: action.sku, variantId: action.variantId, quantity: 1 }];
    if (existing.variantId !== action.variantId) throw Error('K_STORAGE_INVALID');
    return lines.map(row => row === existing ? { ...row, quantity: row.quantity + 1 } : row);
  }
  if (action.kind !== 'edit') return lines;
  return lines.flatMap(row => row.sku !== action.sku ? [row] :
    action.quantity === 0 ? [] : [{ ...row, quantity: action.quantity }]);
}

type Identity = { owner: 'A' | 'B' | null; expiresAt: number | null; limit?: Deadline };
type Transition = {kind: 'login'; code: string} | {kind: 'logout'};
const channelName = kNamespace + 'identity:v1';

async function session(change?: Transition, reserve = false): Promise<Identity> {
  const start = startClock();
  const response = await fetch('/api/experimental/session', {
    method: !change ? 'GET' : change.kind === 'login' ? 'POST' : 'DELETE',
    headers: { 'Content-Type': 'application/json', ...(reserve ? {'x-k-intent':'reserve'} : {}) }, cache: 'no-store',
    body: change?.kind === 'login' ? JSON.stringify({code: change.code}) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error(response.status === 401 ? 'K_CODE_INVALID' : 'K_SESSION');
  const result = await response.json();
  if (result?.owner === null && result.expiresAt === null) return result;
  const now = Number(response.headers?.get('x-k-now') ?? result?.serverNowMs);
  if (!['A','B'].includes(result?.owner) || !Number.isSafeInteger(result.expiresAt) ||
      !Number.isSafeInteger(now) || now <= 0) throw Error('K_SESSION');
  const limit = deadline(start, result.expiresAt, now);
  if (!live(limit)) throw Error('K_SESSION');
  return { ...result, limit };
}

function sameSession(a: Identity | undefined, b: Identity) {
  return !!a && a.owner === b.owner && a.expiresAt === b.expiresAt;
}

// Generated lazily so importing the public layout never requires browser crypto.
let tab: string | undefined;

function notifyTabs() {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(channelName);
    tab ??= crypto.randomUUID();
    channel.postMessage(tab);
    channel.close();
  } else {
    localStorage.setItem(channelName, crypto.randomUUID());
  }
}

async function identify(action: Command | Transition, prior: Identity | undefined, valid: () => boolean) {
  const before = await session();
  if (action.kind === 'refresh') return before;
  if (!valid() || !sameSession(prior, before)) throw Error('K_SESSION');
  if (action.kind !== 'login' && action.kind !== 'logout') return before;
  let targetOwner: Identity['owner'] = null;
  if (action.kind === 'login') {
    if (!navigator.locks) throw Error('K_LOCK_UNAVAILABLE');
    const target = await session(action, true);
    if (!target.owner || !target.limit) throw Error('K_SESSION');
    targetOwner = target.owner;
    await reserveGuest(target.owner, target.limit.wall, () => valid() && live(target.limit));
    if (!valid() || !live(target.limit)) throw Error('K_SESSION');
  }
  try {
    const expected = await session(action);
    const verified = await session();
    if (expected.owner !== targetOwner || verified.owner !== expected.owner || verified.expiresAt !== expected.expiresAt) throw Error('K_SESSION');
    return verified;
  } finally {
    notifyTabs();
  }
}

type View = {
  session?: Identity;
  saved: KCart | null;
  quote: TimedQuote | null;
  identities: KProductIdentity[];
  message: string;
  pending?: KLine[];
};
const empty: View = { saved: null, quote: null, identities: [], message: '' };
const refresh: Command = { kind: 'refresh' };
function unavailable() { throw Error('Operação comercial indisponível'); }

function withoutQuote(view: View, message: string): View {
  return { ...view, quote: null, message };
}

// The experimental adapter owns the same context. Never mount the ordinary storage writer alongside it.
export function KProvider({ children, simulation, recovery }: { children: ReactNode; simulation?: boolean; recovery?: boolean }) {
  const [view, setView] = useState<View>(empty);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(true);
  const [locked, setLocked] = useState(false);
  const current = useRef(empty);
  const generation = useRef(0);
  const running = useRef<Command['kind'] | Transition['kind'] | null>(null);
  const queued = useRef(false);

  const execute = useCallback(async function execute(action: Command | Transition, source?: View) {
    if (running.current) {
      if (action.kind === 'refresh') {
        queued.current = true;
        if (running.current === 'refresh') generation.current++;
      }
      return;
    }
    if (source && source !== current.current) return;
    running.current = action.kind;
    setBusy(true);
    const ticket = ++generation.current;
    const valid = () => generation.current === ticket;
    const prior = current.current;
    const transition = action.kind === 'login' || action.kind === 'logout';
    if (transition) {
      setView(empty);
      setOpen(false);
    }
    let verified: Identity | undefined;
    let fallback = empty;
    const publish = (next: View) => {
      if (!valid()) return;
      current.current = next;
      setView(next);
    };

    // All cooperating tabs serialize session changes with cart operations.
    const work = async () => {
      if (!valid()) return;
      const identity = await identify(action, prior.session, valid).catch(async error => {
        if (action.kind !== 'login' || !(error instanceof Error) || error.message !== 'K_CODE_INVALID') throw error;
        // A rejected redemption may already have detached the guest revision.
        // Only read the verified cart here, never consume a reservation on rejection.
        const fresh = await session();
        if (!sameSession(prior.session, fresh)) throw Error('K_SESSION');
        const saved = await readKCart(fresh.owner);
        if (!live(fresh.limit)) throw Error('K_SESSION');
        const compatible = saved.revision === prior.saved?.revision;
        publish({ session: fresh, saved, quote: null, message: messages.K_CODE_INVALID,
          identities: compatible ? prior.identities : [], pending: compatible ? prior.pending : undefined });
        return null;
      });
      if (!identity) return;
      verified = identity;
      const { owner, limit } = identity;
      const authorized = () => valid() && live(limit);
      if (!authorized()) throw Error('K_SESSION');
      const same = !transition && sameSession(prior.session, identity);
      if (!same) {
        setView(empty);
        setOpen(false);
      }
      const saved = owner ? await recoverKCart(owner, limit?.wall ?? null, authorized) : await readKCart(null);
      if (!authorized()) throw Error('K_SESSION');
      const compatible = same && prior.saved?.revision === saved.revision;
      const editing = action.kind !== 'refresh' && !transition;
      if (editing && !compatible) throw Error('K_REVISION_CONFLICT');
      const pending = compatible ? prior.pending : undefined;
      const confirmation = action.kind === 'confirm';
      const reviewing = action.kind === 'refresh' && pending;
      const lost = same && !compatible && prior.pending;
      const base = { saved, session: identity, identities: same ? prior.identities : [] };
      fallback = { ...base, quote: null, pending, message: '' };
      if (confirmation && (!pending || prior.quote?.status !== 'changed' || !live(prior.quote.limit))) {
        return publish(withoutQuote(fallback, messages.expired));
      }
      const lines = (confirmation || reviewing) && pending ? pending :
        transition ? saved.lines : compose(saved.lines, action);
      // A pending selection remains a proposal until the exact signed offer is accepted.
      const previous = confirmation ? prior.quote?.proof : reviewing ? null :
        saved.lines.length ? saved.quote : undefined;
      const proposal = await quote(lines, previous, confirmation);
      if (!authorized()) throw Error('K_SESSION');
      const identities = proposal?.identities?.length ? proposal.identities : base.identities;
      const save = async (proof: unknown) => {
        const fresh = await session();
        if (!authorized() || !sameSession(identity, fresh)) throw Error('K_SESSION');
        const writable = () => authorized() && live(fresh.limit) && live(proposal?.limit);
        if (!writable()) throw Error('expired');
        return saveKCart(owner, saved.revision, crypto.randomUUID(), lines, proof, limit?.wall, writable);
      };
      if (proposal?.status === 'refused') {
        const reducing = action.kind === 'edit' && saved.lines.some(row =>
          row.sku === action.sku && action.quantity >= 0 && action.quantity < row.quantity);
        const snapshot = reducing ? await save(saved.quote) : saved;
        const original = editing && !reducing && prior.quote?.status === 'ready'
          ? await quote(saved.lines, saved.quote, false) : proposal;
        if (!authorized()) throw Error('K_SESSION');
        publish({ ...base, saved: snapshot, identities, quote: original,
          pending: original?.status === 'changed' ? saved.lines : reducing ? undefined : pending,
          message: messages[proposal.reason ?? ''] ?? 'Seleção indisponível. Confira a oferta.' });
        return;
      }
      if (proposal?.status === 'changed') {
        publish({ ...base, identities, pending: lines, quote: proposal, message: lost ?
          'O carrinho mudou em outra aba. Revise a seleção atualizada.' : 'Confira as novas condições antes de confirmar.' });
        if (valid() && action.kind === 'add') setOpen(true);
        return;
      }
      if (reviewing) return publish(withoutQuote(fallback, 'Revise a proposta antes de confirmar.'));
      const snapshot = editing ? await save(proposal?.proof ?? null) : saved;
      if (!authorized()) throw Error('K_SESSION');
      publish({ ...base, saved: snapshot, identities, quote: proposal, message: lost ?
        'O carrinho mudou em outra aba. Confira a seleção atualizada.' : editing ?
        action.kind === 'add' ? 'Peça adicionada ao carrinho.' : 'Carrinho atualizado.' :
        same && prior.message === messages.K_CODE_INVALID ? prior.message :
        prior.message && !prior.saved ? 'Carrinho recuperado.' : '' });
      if (valid() && action.kind === 'add') setOpen(true);
    };
    try {
      if (navigator.locks) await navigator.locks.request(channelName, work);
      else if (action.kind === 'refresh' || action.kind === 'logout') await work();
      else throw Error('K_LOCK_UNAVAILABLE');
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      const message = messages[reason] ?? 'Não foi possível conferir o carrinho. Atualize para recuperar os itens.';
      if (!verified && action.kind === 'refresh' && valid() && prior.pending && live(prior.session?.limit)) {
        // Keep a private retry candidate. Only a matching session and revision may reveal it.
        current.current = withoutQuote(prior, message);
        setView({ ...empty, message });
        setOpen(false);
      } else if (reason === 'K_SESSION' || (verified && !live(verified.limit))) {
        publish({ ...empty, message: messages.K_SESSION });
      } else if (reason.startsWith('K_')) {
        publish({ ...empty, session: verified, message });
      } else {
        publish(withoutQuote(fallback, message));
      }
    } finally {
      running.current = null;
      setBusy(false);
      if (queued.current) {
        queued.current = false;
        void execute(refresh);
      }
    }
  }, []);

  useEffect(() => {
    const invalidateWork = () => { generation.current++; };
    const reload = () => {
      const prior = current.current;
      if (!live(prior.session?.limit)) {
        generation.current++;
        current.current = empty;
        setView(empty);
        setOpen(false);
      } else if (!live(prior.quote?.limit)) {
        const expired = withoutQuote(prior, messages.expired);
        current.current = expired;
        setView(shown => shown === prior ? expired : shown);
      }
      void execute(refresh);
    };
    const conceal = () => {
      invalidateWork();
      setView(empty);
      setOpen(false);
    };
    const invalidate = () => {
      current.current = empty;
      conceal();
      reload();
    };
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(channelName);
    if (channel) channel.onmessage = event => { if (event.data !== tab) invalidate(); };
    const changed = (event: StorageEvent) => {
      if (event.key === channelName) return invalidate();
      if (!event.key || event.key.startsWith(kNamespace)) reload();
    };
    const resume = () => {
      if (document.visibilityState !== 'hidden') reload();
    };
    void Promise.resolve().then(() => {
      setLocked(!navigator.locks);
      reload();
    });
    window.addEventListener('pagehide', conceal);
    window.addEventListener('storage', changed);
    window.addEventListener('pageshow', reload);
    window.addEventListener('focus', reload);
    document.addEventListener('visibilitychange', resume);
    return () => {
      invalidateWork();
      channel?.close();
      window.removeEventListener('pagehide', conceal);
      window.removeEventListener('storage', changed);
      window.removeEventListener('pageshow', reload);
      window.removeEventListener('focus', reload);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [execute]);

  useEffect(() => {
    const limit = view.quote?.limit;
    if (!limit) return;
    let timer: number;
    const expire = () => {
      if (current.current.quote?.limit !== limit) return;
      if (live(limit)) {
        timer = window.setTimeout(expire, Math.ceil(remaining(limit)));
        return;
      }
      const prior = current.current;
      const expired = withoutQuote(prior, messages.expired);
      current.current = expired;
      setView(shown => shown === prior ? expired : shown);
      void execute(refresh);
    };
    timer = window.setTimeout(expire, Math.max(0, Math.ceil(remaining(limit))));
    return () => window.clearTimeout(timer);
  }, [view.quote, execute]);

  useEffect(() => {
    const limit = view.session?.limit;
    if (!limit) return;
    const timer = window.setTimeout(() => {
      if (current.current.session?.limit !== limit) return;
      generation.current++;
      current.current = empty;
      setView(empty);
      setOpen(false);
      void execute(refresh);
    }, Math.max(0, Math.ceil(remaining(limit))));
    return () => window.clearTimeout(timer);
  }, [view.session?.limit, execute]);

  const lines = view.saved?.lines ?? [];
  const experimental: ExperimentalCart = {
    simulation, recovery, revision: view.saved?.revision, sessionExpiry: view.session?.expiresAt,
    identities: view.identities, pending: view.pending,
    identity: view.session?.owner,
    login: code => void execute({kind:'login',code}, view), logout: () => void execute({kind:'logout'}, view),
    lines, quote: view.quote, message: locked ? messages.K_LOCK_UNAVAILABLE : view.message,
    readOnly: locked || !view.saved, busy,
    refresh: () => void execute(refresh), confirm: () => void execute({ kind: 'confirm' }, view),
    add: (variantId, sku) => void execute({ kind: 'add', variantId, sku }, view),
    setQuantity: (sku, quantity) => void execute({ kind: 'edit', sku, quantity }, view),
  };
  return <CartContext.Provider value={{
    experimental, cart: [], isCartOpen: open, setIsCartOpen: setOpen,
    addToCart: unavailable, removeFromCart: unavailable, updateQuantity: unavailable, clearCart: unavailable,
    totalQuantity: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotal: (view.quote?.subtotalCents ?? 0) / 100, total: (view.quote?.totalCents ?? 0) / 100,
    discount: 0, gifting: { isGift: false, message: '', premiumPackage: false }, setGifting: unavailable,
  }}>{children}</CartContext.Provider>;
}
