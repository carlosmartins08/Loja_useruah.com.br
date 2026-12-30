'use client';

import { useEffect, useRef, useState } from 'react';
import type { ExperimentalCart } from '@/context/KProvider';
import { prepareAttempt, readAttempt, reconcileAttempt, rejectAttempt, resolveAttempt, type Attempt } from '@/lib/p04-attempt';
import { offerPrice } from '@/lib/use-offer-clock';
import { CartSummary } from './KCart';
import type { KQuote } from '@/lib/k-quote';

const base = '/api/experimental/session';
type Instrument = { type: string; version: string; contentId: string; text: string };
type Consent = { term: Instrument; acceptance: { acceptanceId: string } | null };

async function terms(instrument?: Instrument, signal?: AbortSignal): Promise<Consent> {
  const response = await fetch(base + '/terms', {
    method: instrument ? 'POST' : 'GET', signal, cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: instrument && JSON.stringify({ type: instrument.type, version: instrument.version,
      contentId: instrument.contentId, accepted: true }),
  });
  if (!response.ok) throw Error('terms_unavailable');
  return response.json();
}

const orders = base + '/orders';
const button = 'rounded-xl bg-ruah-950 px-4 py-3 text-white disabled:opacity-50';
type Receipt = Pick<Extract<KQuote, { status: 'changed' | 'ready' }>, 'version' | 'subtotalCents' | 'shippingCents' | 'totalCents' | 'days'> & {
  confirmedAt: string; termsVersion: string;
  orderId: string; experimental: boolean; currency: string; lines: Omit<KQuote['lines'][number], 'image'>[];
};

function validateReceipt(receipt: Receipt, attempt: Attempt, expected?: string) {
  const conditions = attempt.body.conditions as Pick<KQuote, 'version' | 'subtotalCents' | 'shippingCents' | 'totalCents' | 'days' | 'lines'>;
  const items = attempt.body.intentions;
  if (!receipt || typeof receipt.orderId !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(receipt.orderId) ||
      (expected !== undefined && expected !== receipt.orderId) ||
      !receipt.experimental || receipt.termsVersion !== 'v1.0' || !Number.isFinite(Date.parse(receipt.confirmedAt)) ||
      receipt.currency !== 'BRL' || receipt.version !== conditions.version ||
      receipt.subtotalCents !== conditions.subtotalCents || receipt.shippingCents !== conditions.shippingCents ||
      receipt.days !== conditions.days || !Number.isSafeInteger(receipt.totalCents) || receipt.totalCents !== conditions.totalCents ||
      !Array.isArray(receipt.lines) || items.length !== receipt.lines.length ||
      !conditions.lines.every(row => receipt.lines.some(line => row.sku === line.sku &&
        row.unitCents === line.unitCents && row.totalCents === line.totalCents &&
        row.name === line.name && row.size === line.size && row.color === line.color)) ||
      !items.every(item => receipt.lines.some(line => line.sku === item.sku &&
        line.variantId === item.variantId && line.quantity === item.quantity))) throw Error('receipt_mismatch');
}

function request(url: string, attempt?: Attempt, revision?: string) {
  return fetch(url, {
    cache: 'no-store', signal: AbortSignal.timeout(15000),
    ...(revision && { headers: { 'X-Cart-Revision': revision } }),
    ...(attempt && { method: 'POST', headers: {
      'Content-Type': 'application/json', 'Idempotency-Key': attempt.key,
    }, body: JSON.stringify(attempt.body) }),
  });
}

async function lookup(attempt?: Attempt): Promise<Receipt | null> {
  const response = await request(attempt ? orders + '/attempts/' + attempt.key : orders,
    undefined, attempt?.body.revision);
  if (response.status === 401) throw Error('K_SESSION');
  const result = await response.json();
  if (response.status === 404 && result?.error === 'not_found') return null;
  if (response.status !== 200 || !result?.experimental || result.termsVersion !== 'v1.0' ||
      result.currency !== 'BRL' || typeof result.orderId !== 'string' ||
      !Number.isFinite(Date.parse(result.confirmedAt)) || !Array.isArray(result.lines) ||
      result.lines.length !== 2 || !Number.isSafeInteger(result.totalCents)) throw Error('uncertain');
  return result;
}

function OrderReceipt({ receipt }: { receipt: Receipt }) {
  return <article data-order-receipt="" className="space-y-3 break-words" aria-label="Recibo experimental">
    <h2 className="text-lg font-semibold">Pedido experimental confirmado</h2>
    <p>Recibo {receipt.orderId}</p>
    <time dateTime={receipt.confirmedAt}>{new Date(receipt.confirmedAt).toLocaleString('pt-BR')}</time>
    <ul className="space-y-2">
      {receipt.lines.map(line => <li key={line.sku} data-receipt-sku={line.sku}>
        <p>{line.name} · {line.color} · {line.size} · SKU {line.sku}</p>
        <p>{line.quantity} × {offerPrice(line.unitCents)} = {offerPrice(line.totalCents)}</p>
      </li>)}
    </ul>
    <div data-receipt-total={receipt.totalCents}>
      <CartSummary subtotalCents={receipt.subtotalCents} shippingCents={receipt.shippingCents}
        totalCents={receipt.totalCents} days={receipt.days} />
    </div>
    <p>Termo experimental {receipt.termsVersion} · Oferta {receipt.version}</p>
  </article>;
}

export function Simulation({ cart }: {cart: ExperimentalCart}) {
  const [receipt, setReceipt] = useState<Receipt>();
  const [consent, setConsent] = useState<Consent>();
  const [failure, setFailure] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState<Attempt | null>();
  const [retryKey, setRetryKey] = useState<string>();
  const [notice, setNotice] = useState('');
  const mounted = useRef(false);
  const locked = saving || cart.busy || cart.readOnly;

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    const sync = () => {
      try { setAttempt(readAttempt('A')); }
      catch { setFailure(true); }
    };
    queueMicrotask(() => { if (!controller.signal.aborted) sync(); });
    terms(undefined, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setConsent(result);
    }).catch(() => {
      if (!controller.signal.aborted) setFailure(true);
    });
    window.addEventListener('storage', sync);
    return () => {
      mounted.current = false;
      controller.abort();
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Serialize identity changes with KProvider. Check both clocks after waiting for the cart lock.
  async function authorized<T>(work: (valid: () => boolean, serverTime: () => number) => Promise<T>) {
    return navigator.locks.request('ruah-k:identity:v1', async () => {
      if (!mounted.current || cart.identity !== 'A' || !cart.simulation) throw Error('K_SESSION');
      const wall = Date.now(), start = performance.now();
      const response = await request(base);
      if (!response.ok) throw Error(response.status === 401 ? 'K_SESSION' : 'session_unavailable');
      const identity = await response.json();
      const now = Number(response.headers.get('x-k-now'));
      const serverTime = () => now + Math.max(Date.now() - wall, performance.now() - start);
      const valid = () => mounted.current && response.ok && Number.isSafeInteger(now) && now > 0 &&
        identity?.owner === 'A' && identity.expiresAt === cart.sessionExpiry && serverTime() < identity.expiresAt;
      if (!valid()) throw Error('K_SESSION');
      const value = await work(valid, serverTime);
      if (!valid()) throw Error('K_SESSION');
      return value;
    });
  }

  async function accept() {
    if (!consent || locked) return;
    setSaving(true);
    try { setConsent(await authorized(() => terms(consent.term, AbortSignal.timeout(15000)))); }
    catch { setFailure(true); }
    finally { setSaving(false); }
  }

  async function order(action: 'confirm' | 'lookup' | 'retry' | 'account') {
    if (saving || cart.busy || (action !== 'account' && cart.readOnly)) return;
    const acceptanceId = consent?.acceptance?.acceptanceId;
    setSaving(true);
    setNotice('');
    setRetryKey(undefined);
    try {
      if (action === 'account') {
        const owned = await authorized(() => lookup());
        setReceipt(owned ?? undefined);
        if (!owned) setNotice(attempt ? 'Pedido ainda não localizado. Consulte a tentativa antes de continuar.' :
          'Nenhum pedido encontrado nesta conta.');
        return;
      }
      const selected = await authorized(async (valid, serverTime) => {
        const saved = readAttempt('A');
        if (action !== 'confirm') {
          if (!saved || saved.orderId || saved.key !== attempt?.key ||
              (action === 'retry' && saved.key !== retryKey)) throw Error('attempt_changed');
          return saved;
        }
        const { quote, revision } = cart;
        if (!acceptanceId || saved || !revision || cart.pending || quote?.status !== 'ready') throw Error('unavailable');
        if (cart.recovery) {
          const owned = await lookup();
          if (owned) return owned;
        }
        const { version, expiresAt, subtotalCents, shippingCents, totalCents, days, capacity, lines } = quote;
        return prepareAttempt('A', revision, {
          revision, intentions: cart.lines, proof: quote.proof, acceptanceId, confirmed: true,
          conditions: { version, expiresAt, subtotalCents, shippingCents, totalCents, days, capacity, lines },
        }, () => valid() && serverTime() < Date.parse(expiresAt));
      });
      if (!mounted.current) return;
      if (!('key' in selected)) {
        setReceipt(selected);
        setNotice('Esta conta já possui um pedido. O carrinho foi mantido.');
        return;
      }
      setAttempt(selected);
      let confirmed: Receipt | null = null;
      if (action !== 'confirm') {
        const resolution = await authorized(async () => {
          if (cart.recovery) return resolveAttempt(selected, lookup);
          const prior = await lookup(selected);
          return prior ? { kind: 'matched', receipt: prior } as const : { kind: 'absent' } as const;
        });
        if (resolution.kind === 'other') {
          setReceipt(resolution.receipt);
          setNotice('O pedido pertence a outra tentativa. O carrinho foi mantido.');
          return;
        }
        if (resolution.kind === 'matched') confirmed = resolution.receipt;
        else if (action === 'lookup') {
          setRetryKey(selected.key);
          setNotice('Pedido não localizado. Você pode consultar de novo ou reenviar a mesma tentativa.');
          return;
        }
      }
      if (!confirmed) {
        const response = await authorized(async valid => {
          const current = readAttempt('A');
          if (!valid() || current?.key !== selected.key || current.orderId ||
              JSON.stringify(current.body) !== JSON.stringify(selected.body)) throw Error('attempt_changed');
          return request(orders, selected);
        });
        if (response.status === 401) throw Error('K_SESSION');
        const result = await response.json();
        if (!response.ok) {
          const refused = (response.status === 409 && ['offer_changed', 'expired', 'unavailable', 'sold_out',
            'capacity_exceeded'].includes(result.error)) || (response.status === 422 && result.error === 'invalid_selection');
          if (!refused) throw Error('uncertain');
          await authorized(valid => rejectAttempt('A', selected.key, valid));
          setAttempt(null);
          setNotice('Pedido recusado. Confira os itens e as condições atualizadas antes de confirmar novamente.');
          cart.refresh();
          return;
        }
        confirmed = result;
      }
      if (!confirmed) throw Error('uncertain');
      validateReceipt(confirmed, selected);
      const expected = confirmed.orderId;
      const detail = await authorized(async () => {
        const response = await request(orders + '/' + encodeURIComponent(expected));
        if (response.status === 401) throw Error('K_SESSION');
        if (!response.ok) throw Error('unconfirmed');
        const value: Receipt = await response.json();
        validateReceipt(value, selected, expected);
        return value;
      });
      const settled = await authorized(valid => reconcileAttempt('A', selected.key, detail, valid, selected.body.revision));
      setAttempt({ ...selected, orderId: detail.orderId });
      setReceipt(detail);
      if (settled.preserved) setNotice('O carrinho mudou. Mantivemos os itens para sua revisão.');
      cart.refresh();
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof Error && error.message === 'K_SESSION') {
        setReceipt(undefined);
        setNotice('Sessão vencida ou alterada. Entre novamente para consultar.');
        cart.refresh();
      } else if (action === 'account') {
        setNotice('Consulta indisponível. Tente novamente em instantes.');
      } else {
        try {
          const saved = readAttempt('A');
          setAttempt(saved);
          setNotice(saved && !saved.orderId ? 'Sem confirmação. Consulte esta tentativa antes de continuar.' :
            'Não foi possível concluir a operação. Atualize o carrinho e confira a sessão.');
        } catch { setFailure(true); }
      }
    } finally { setSaving(false); }
  }

  return <section aria-label="Simulação de pedido" className="space-y-3 rounded-2xl border p-4">
    {cart.recovery && <button type="button" className={button} disabled={saving || cart.busy}
      onClick={() => order('account')}>Consultar meu pedido</button>}
    {notice && <p role="status">{notice}</p>}
    {receipt && <OrderReceipt receipt={receipt} />}
    {attempt && !attempt.orderId && <>
      <button type="button" className={button} disabled={locked} onClick={() => order('lookup')}>
        Consultar tentativa
      </button>
      {!receipt && retryKey === attempt.key && <button type="button" className={button} disabled={locked}
        onClick={() => order('retry')}>Reenviar mesma tentativa</button>}
    </>}
    {!receipt && (failure ? <p role="alert">Não foi possível verificar o aceite ou o registro local. Recarregue para consultar a sessão.</p> :
      consent && <>
        <p className="whitespace-pre-line">{consent.term.text}</p>
        <p>Versão {consent.term.version}</p>
        {consent.acceptance ? <p role="status">Termo experimental aceito.</p> :
          <button type="button" disabled={locked} onClick={accept}
            className={button}>Aceitar termo experimental</button>}
        {attempt?.orderId && <p role="status">{cart.recovery ?
          'Tentativa registrada neste dispositivo. Consulte o pedido para ver o recibo.' :
          'Pedido experimental confirmado'}</p>}
        {consent.acceptance && attempt === null && cart.lines.length > 0 && !cart.pending && cart.quote?.status === 'ready' &&
          <button type="button" className={button} disabled={locked} onClick={() => order('confirm')}>
            Confirmar pedido experimental
          </button>}
      </>)}
  </section>;
}
