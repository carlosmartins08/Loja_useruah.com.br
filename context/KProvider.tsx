'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CartContext } from './CartContext';
import { readKCart, saveKCart, type KCart, type KLine } from '@/lib/k-storage';
import type { KQuote } from '@/lib/k-quote';

type Command = { kind: 'refresh' } | { kind: 'confirm' } |
  { kind: 'add'; variantId: string; sku: string } |
  { kind: 'edit'; sku: string; quantity: number };

export interface ExperimentalCart {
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
    body: JSON.stringify({ intentions: lines, previous: previous || undefined, accept }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error('quote_unavailable');
  return response.json();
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

type View = { saved: KCart | null; quote: KQuote | null; message: string; pending?: KLine[] };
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
  const execute = useCallback(async function execute(action: Command) {
    if (running.current) {
      if (action.kind === 'refresh') queued.current = true;
      return;
    }
    running.current = true;
    setBusy(true);
    const publish = (next: View) => {
      current.current = next;
      setView(next);
    };
    const prior = current.current;
    const owner = null;
    try {
      const saved = await readKCart(owner);
      const editing = action.kind !== 'refresh';
      if (editing && prior.saved?.revision !== saved.revision) throw Error('K_REVISION_CONFLICT');
      const confirmation = action.kind === 'confirm';
      if (confirmation && !prior.pending) return;
      const lines = confirmation ? prior.pending! : compose(saved.lines, action);
      const proposal = await quote(lines, confirmation ? prior.quote?.proof : saved.quote, confirmation);
      if (proposal?.status === 'refused') {
        const removing = action.kind === 'edit' && !action.quantity;
        const snapshot = removing ? await saveKCart(owner, saved.revision, crypto.randomUUID(), lines, saved.quote) : saved;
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
      const snapshot = editing ? await saveKCart(owner, saved.revision, crypto.randomUUID(), lines, proposal?.proof ?? null) : saved;
      publish({ saved: snapshot, quote: proposal, message: editing ?
        action.kind === 'add' ? 'Peça adicionada ao carrinho.' : 'Carrinho atualizado.' :
        prior.message && !prior.saved ? 'Carrinho recuperado.' : '' });
      if (action.kind === 'add') setOpen(true);
    } catch (error) {
      publish({ ...empty, message: messages[error instanceof Error ? error.message : ''] ??
        'Não foi possível conferir o carrinho. Atualize para recuperar os itens.' });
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
    const changed = (event: StorageEvent) => {
      if (!event.key || event.key.startsWith('ruah-k:')) reload();
    };
    void Promise.resolve().then(() => {
      setLocked(!navigator.locks);
      reload();
    });
    window.addEventListener('storage', changed);
    window.addEventListener('pageshow', reload);
    window.addEventListener('focus', reload);
    return () => {
      window.removeEventListener('storage', changed);
      window.removeEventListener('pageshow', reload);
      window.removeEventListener('focus', reload);
    };
  }, [execute]);

  useEffect(() => {
    if (!view.quote || view.quote.status === 'refused') return;
    const delay = Date.parse(view.quote.expiresAt) - Date.now();
    if (!Number.isFinite(delay) || delay < -1000) return;
    const timer = window.setTimeout(() => void execute(refresh), Math.min(delay + 10, 2147483647));
    return () => window.clearTimeout(timer);
  }, [view.quote, execute]);

  const lines = view.saved?.lines ?? [];
  const experimental: ExperimentalCart = {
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
