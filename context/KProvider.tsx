'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CartContext } from './CartContext';
import { reserveGuest, recoverKCart, readKCart, saveKCart, type KCart, type KLine } from '@/lib/k-storage';
import type { KQuote } from '@/lib/k-quote';

type Command = { kind: 'refresh' } | { kind: 'confirm' } |
  { kind: 'add'; variantId: string; sku: string } |
  { kind: 'edit'; sku: string; quantity: number };

export interface ExperimentalCart {
  identity: Identity['owner'] | undefined;
  login: (code: string) => void;
  logout: () => void;
  lines: KLine[];
  quote: KQuote | null;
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

async function quote(lines: KLine[], previous: unknown, accept: boolean): Promise<KQuote | null> {
  if (!lines.length) return null;
  const response = await fetch('/api/experimental/cart/quote', {
    method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ intentions: lines, previous: previous || undefined, accept, review: previous === null }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error('quote_unavailable');
  const result: KQuote = await response.json();
  if (result.status !== 'refused' && !(Date.parse(result.expiresAt) > Date.now())) throw Error('expired');
  return result;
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

type Identity = { owner: 'A' | 'B' | null; expiresAt: number | null };
type Transition = {kind: 'login'; code: string} | {kind: 'logout'};
const channelName = 'ruah-k:identity:v1';

async function session(change?: Transition, reserve = false): Promise<Identity> {
  const response = await fetch('/api/experimental/session', {
    method: !change ? 'GET' : change.kind === 'login' ? 'POST' : 'DELETE',
    headers: { 'Content-Type': 'application/json', ...(reserve ? {'x-k-intent':'reserve'} : {}) }, cache: 'no-store',
    body: change?.kind === 'login' ? JSON.stringify({code: change.code}) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error(response.status === 401 ? 'K_CODE_INVALID' : 'K_SESSION');
  const result = await response.json();
  if (!(result?.owner === null && result.expiresAt === null) &&
      !(['A','B'].includes(result?.owner) && Number.isSafeInteger(result.expiresAt) && result.expiresAt > Date.now())) {
    throw Error('K_SESSION');
  }
  return result;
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

async function identify(action: Command | Transition, prior?: Identity) {
  const before = await session();
  if (action.kind === 'refresh') return before;
  if (!prior || prior.owner !== before.owner || prior.expiresAt !== before.expiresAt) throw Error('K_SESSION');
  if (action.kind !== 'login' && action.kind !== 'logout') return before;
  if (action.kind === 'login') {
    if (!navigator.locks) throw Error('K_LOCK_UNAVAILABLE');
    const target = await session(action, true);
    if (!target.owner || !target.expiresAt) throw Error('K_SESSION');
    await reserveGuest(target.owner, target.expiresAt);
  }
  try {
    const expected = await session(action);
    const verified = await session();
    if (verified.owner !== expected.owner || verified.expiresAt !== expected.expiresAt) throw Error('K_SESSION');
    return verified;
  } finally {
    notifyTabs();
  }
}

type View = { session?: Identity; saved: KCart | null; quote: KQuote | null; message: string; pending?: KLine[] };
const empty: View = { saved: null, quote: null, message: '' };
const refresh: Command = { kind: 'refresh' };
function unavailable() { throw Error('Operação comercial indisponível'); }

// The experimental adapter owns the same context. Never mount the ordinary storage writer alongside it.
export function KProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<View>(empty);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(true);
  const [locked, setLocked] = useState(false);
  const current = useRef(empty);
  const running = useRef(false);
  const queued = useRef(false);
  const execute = useCallback(async function execute(action: Command | Transition) {
    if (running.current) {
      if (action.kind === 'refresh') queued.current = true;
      return;
    }
    running.current = true;
    setBusy(true);
    const prior = current.current;
    const transition = action.kind === 'login' || action.kind === 'logout';
    if (transition) {
      setView(empty);
      setOpen(false);
    }
    // Session changes and mutations share an outer lock. Storage keeps its own shorter lock.
    let verified: Identity | undefined;
    const work = async () => {
      const identity = await identify(action, prior.session);
      verified = identity;
      const { owner } = identity;
      const publish = (next: View) => {
        if (identity.expiresAt && Date.now() >= identity.expiresAt) throw Error('K_SESSION');
        current.current = { ...next, session: identity };
        setView(current.current);
      };
      const saved = owner ? await recoverKCart(owner, identity.expiresAt) : await readKCart(null);
      const editing = action.kind !== 'refresh' && !transition;
      if (editing && prior.saved?.revision !== saved.revision) throw Error('K_REVISION_CONFLICT');
      const confirmation = action.kind === 'confirm';
      if (confirmation && !prior.pending) return;
      const lines = confirmation ? prior.pending! : transition ? saved.lines : compose(saved.lines, action);
      const proposal = await quote(lines, confirmation ? prior.quote?.proof : saved.lines.length ? saved.quote : undefined, confirmation);
      if (proposal?.status === 'refused') {
        const removing = action.kind === 'edit' && saved.lines.some(row =>
          row.sku === action.sku && action.quantity >= 0 && action.quantity < row.quantity);
        const snapshot = removing ? await saveKCart(owner, saved.revision, crypto.randomUUID(), lines, saved.quote, identity.expiresAt) : saved;
        publish({ saved: snapshot, quote: editing && !removing && prior.quote?.status === 'ready'
          ? await quote(saved.lines, saved.quote, false) : proposal,
          message: messages[proposal.reason ?? ''] ?? 'Seleção indisponível. Confira a oferta.' });
        return;
      }
      if (proposal?.status === 'changed') {
        publish({ saved, pending: lines, quote: proposal, message: 'Confira as novas condições antes de confirmar.' });
        if (action.kind === 'add') setOpen(true);
        return;
      }
      const snapshot = editing ? await saveKCart(owner, saved.revision, crypto.randomUUID(), lines, proposal?.proof ?? null, identity.expiresAt) : saved;
      publish({ saved: snapshot, quote: proposal, message: editing ?
        action.kind === 'add' ? 'Peça adicionada ao carrinho.' : 'Carrinho atualizado.' :
        prior.message && !prior.saved ? 'Carrinho recuperado.' : '' });
      if (action.kind === 'add') setOpen(true);
    };
    try {
      if (navigator.locks) await navigator.locks.request(channelName, work);
      else if (action.kind === 'refresh' || action.kind === 'logout') await work();
      else throw Error('K_LOCK_UNAVAILABLE');
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      const identity = verified ?? (reason === 'K_CODE_INVALID' ? prior.session : undefined);
      current.current = { ...empty, session: identity, message: messages[reason] ??
        'Não foi possível conferir o carrinho. Atualize para recuperar os itens.' };
      setView(current.current);
    } finally {
      running.current = false;
      setBusy(false);
      if (queued.current) {
        queued.current = false;
        void execute(refresh);
      }
    }
  }, []);

  useEffect(() => {
    const reload = () => void execute(refresh);
    const conceal = () => {
      current.current = empty;
      setView(empty);
      setOpen(false);
    };
    const invalidate = () => { conceal(); reload(); };
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(channelName);
    if (channel) channel.onmessage = event => { if (event.data !== tab) invalidate(); };
    const changed = (event: StorageEvent) => {
      if (event.key === channelName) return invalidate();
      if (!event.key || event.key.startsWith('ruah-k:')) reload();
    };
    void Promise.resolve().then(() => {
      setLocked(!navigator.locks);
      reload();
    });
    window.addEventListener('pagehide', conceal);
    window.addEventListener('storage', changed);
    window.addEventListener('pageshow', reload);
    window.addEventListener('focus', reload);
    return () => {
      channel?.close();
      window.removeEventListener('pagehide', conceal);
      window.removeEventListener('storage', changed);
      window.removeEventListener('pageshow', reload);
      window.removeEventListener('focus', reload);
    };
  }, [execute]);

  useEffect(() => {
    if (!view.quote || view.quote.status === 'refused') return;
    const delay = Date.parse(view.quote.expiresAt) - Date.now();
    if (!Number.isFinite(delay)) return;
    const timer = window.setTimeout(() => void execute(refresh), Math.min(delay + 10, 2147483647));
    return () => window.clearTimeout(timer);
  }, [view.quote, execute]);

  useEffect(() => {
    const expiry = view.session?.expiresAt;
    if (!expiry) return;
    const timer = window.setTimeout(() => {
      current.current = empty;
      setView(empty);
      setOpen(false);
      void execute(refresh);
    }, Math.max(0, expiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [view.session?.expiresAt, execute]);

  const lines = view.saved?.lines ?? [];
  const experimental: ExperimentalCart = {
    identity: view.session?.owner,
    login: code => void execute({kind:'login',code}), logout: () => void execute({kind:'logout'}),
    lines, quote: view.quote, message: locked ? messages.K_LOCK_UNAVAILABLE : view.message,
    readOnly: locked || !view.saved, busy,
    refresh: () => void execute(refresh), confirm: () => void execute({ kind: 'confirm' }),
    add: (variantId, sku) => void execute({ kind: 'add', variantId, sku }),
    setQuantity: (sku, quantity) => void execute({ kind: 'edit', sku, quantity }),
  };
  return <CartContext.Provider value={{
    experimental, cart: [], isCartOpen: open, setIsCartOpen: setOpen,
    addToCart: unavailable, removeFromCart: unavailable, updateQuantity: unavailable, clearCart: unavailable,
    totalQuantity: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotal: (view.quote?.subtotalCents ?? 0) / 100, total: (view.quote?.totalCents ?? 0) / 100,
    discount: 0, gifting: { isGift: false, message: '', premiumPackage: false }, setGifting: unavailable,
  }}>{children}</CartContext.Provider>;
}
