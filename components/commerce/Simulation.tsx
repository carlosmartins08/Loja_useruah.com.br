'use client';

import { useEffect, useRef, useState } from 'react';
import type { ExperimentalCart } from '@/context/KProvider';
import { prepareAttempt, readAttempt, reconcileAttempt, rejectAttempt, type Attempt } from '@/lib/p04-attempt';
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
type Receipt = Pick<KQuote, 'version' | 'subtotalCents' | 'shippingCents' | 'totalCents' | 'days'> & {
  orderId: string; experimental: boolean; currency: string; lines: Omit<KQuote['lines'][number], 'image'>[];
};

function validateReceipt(receipt: Receipt, attempt: Attempt, expected?: string) {
  const conditions = attempt.body.conditions as Pick<KQuote, 'version' | 'subtotalCents' | 'shippingCents' | 'totalCents' | 'days' | 'lines'>;
  const items = attempt.body.intentions;
  if (!receipt || typeof receipt.orderId !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(receipt.orderId) ||
      (expected !== undefined && expected !== receipt.orderId) ||
      !receipt.experimental || receipt.currency !== 'BRL' || receipt.version !== conditions.version ||
      receipt.subtotalCents !== conditions.subtotalCents || receipt.shippingCents !== conditions.shippingCents ||
      receipt.days !== conditions.days || !Number.isSafeInteger(receipt.totalCents) || receipt.totalCents !== conditions.totalCents ||
      !Array.isArray(receipt.lines) || items.length !== receipt.lines.length ||
      !conditions.lines.every(row => receipt.lines.some(line => row.sku === line.sku &&
        row.unitCents === line.unitCents && row.totalCents === line.totalCents &&
        row.name === line.name && row.size === line.size && row.color === line.color)) ||
      !items.every(item => receipt.lines.some(line => line.sku === item.sku &&
        line.variantId === item.variantId && line.quantity === item.quantity))) throw Error('receipt_mismatch');
}

function request(url: string, attempt?: Attempt) {
  return fetch(url, {
    cache: 'no-store', signal: AbortSignal.timeout(15000),
    ...(attempt && { method: 'POST', headers: {
      'Content-Type': 'application/json', 'Idempotency-Key': attempt.key,
    }, body: JSON.stringify(attempt.body) }),
  });
}

export function Simulation({ cart }: {cart: ExperimentalCart}) {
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
    terms(undefined, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      sync();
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
      const identity = await response.json();
      const now = Number(response.headers.get('x-k-now'));
      const serverTime = () => now + Math.max(Date.now() - wall, performance.now() - start);
      const valid = () => mounted.current && response.ok && Number.isSafeInteger(now) && now > 0 &&
        identity?.owner === 'A' && identity.expiresAt === cart.sessionExpiry && serverTime() < identity.expiresAt;
      if (!valid()) throw Error('K_SESSION');
      return work(valid, serverTime);
    });
  }

  async function accept() {
    if (!consent || locked) return;
    setSaving(true);
    try { setConsent(await authorized(() => terms(consent.term, AbortSignal.timeout(15000)))); }
    catch { setFailure(true); }
    finally { setSaving(false); }
  }

  async function order(action: 'confirm' | 'lookup' | 'retry') {
    if (locked || !consent?.acceptance) return;
    const { acceptanceId } = consent.acceptance;
    setSaving(true);
    setNotice('');
    setRetryKey(undefined);
    try {
      const selected = await authorized(async (valid, serverTime) => {
        const saved = readAttempt('A');
        if (action !== 'confirm') {
          if (!saved || saved.orderId || saved.key !== attempt?.key ||
              (action === 'retry' && saved.key !== retryKey)) throw Error('attempt_changed');
          return saved;
        }
        const { quote, revision } = cart;
        if (saved || !revision || cart.pending || quote?.status !== 'ready') throw Error('unavailable');
        const { version, expiresAt, subtotalCents, shippingCents, totalCents, days, capacity, lines } = quote;
        return prepareAttempt('A', revision, {
          revision, intentions: cart.lines, proof: quote.proof, acceptanceId, confirmed: true,
          conditions: { version, expiresAt, subtotalCents, shippingCents, totalCents, days, capacity, lines },
        }, () => valid() && serverTime() < Date.parse(expiresAt));
      });
      if (!mounted.current) return;
      setAttempt(selected);
      const lookup = action === 'lookup';
      const response = lookup ? await request(orders + '/attempts/' + selected.key) : await request(orders, selected);
      if (!mounted.current) return;
      const result = await response.json();
      if (lookup && response.status === 404 && result.error === 'not_found') {
        setRetryKey(selected.key);
        setNotice('Pedido não localizado. Você pode consultar de novo ou reenviar a mesma tentativa.');
        return;
      }
      if (!response.ok) {
        const refused = (response.status === 409 && ['offer_changed', 'expired', 'unavailable', 'sold_out',
          'capacity_exceeded'].includes(result.error)) || (response.status === 422 && result.error === 'invalid_selection');
        if (action === 'lookup' || !refused) throw Error('uncertain');
        await authorized(valid => rejectAttempt('A', selected.key, valid));
        setAttempt(null);
        setNotice('Pedido recusado. Confira os itens e as condições atualizadas antes de confirmar novamente.');
        cart.refresh();
        return;
      }
      validateReceipt(result, selected);
      const detail = await request(orders + '/' + encodeURIComponent(result.orderId));
      if (!detail.ok) throw Error('unconfirmed');
      const receipt: Receipt = await detail.json();
      validateReceipt(receipt, selected, result.orderId);
      const settled = await authorized(valid => reconcileAttempt('A', selected.key, receipt, valid));
      setAttempt({ ...selected, orderId: receipt.orderId });
      if (settled.preserved) setNotice('O carrinho mudou. Mantivemos os itens para sua revisão.');
      cart.refresh();
    } catch {
      if (!mounted.current) return;
      try {
        const saved = readAttempt('A');
        setAttempt(saved);
        setNotice(saved && !saved.orderId ? 'Sem confirmação. Consulte esta tentativa antes de continuar.' :
          'Não foi possível concluir a operação. Atualize o carrinho e confira a sessão.');
      } catch { setFailure(true); }
    } finally { setSaving(false); }
  }

  return <section aria-label="Simulação de pedido" className="space-y-3 rounded-2xl border p-4">
    {failure ? <p role="alert">Não foi possível verificar o aceite. Recarregue para consultar a sessão.</p> :
      consent && <>
        <p className="whitespace-pre-line">{consent.term.text}</p>
        <p>Versão {consent.term.version}</p>
        {consent.acceptance ? <p role="status">Termo experimental aceito.</p> :
          <button type="button" disabled={locked} onClick={accept}
            className={button}>Aceitar termo experimental</button>}
        {consent.acceptance && attempt !== undefined && <>
          {attempt?.orderId && <p role="status">Pedido experimental confirmado</p>}
          {notice && <p role="status">{notice}</p>}
          {attempt && !attempt.orderId ? <>
            <button type="button" className={button} disabled={locked} onClick={() => order('lookup')}>
              Consultar tentativa
            </button>
            {retryKey === attempt.key && <button type="button" className={button} disabled={locked}
              onClick={() => order('retry')}>Reenviar mesma tentativa</button>}
          </> : !attempt && cart.lines.length > 0 && !cart.pending && cart.quote?.status === 'ready' &&
            <button type="button" className={button} disabled={locked} onClick={() => order('confirm')}>
              Confirmar pedido experimental
            </button>}
        </>}
      </>}
  </section>;
}
