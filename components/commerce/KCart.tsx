'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';
import type { ExperimentalCart } from '@/context/KProvider';
import { AppImage } from '@/components/shared/AppImage';
import { offerPrice } from '@/lib/use-offer-clock';

const control = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl font-semibold hover:bg-ruah-100 aria-disabled:text-ruah-500 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 scroll-mt-24';

type Line = ExperimentalCart['lines'][number];

function sameLine(a: Line, b: Line) {
  return a.sku === b.sku && a.variantId === b.variantId && a.quantity === b.quantity;
}

export function ProductDetails({ identities, line, unitCents }: {
  identities: ExperimentalCart['identities']; line: Line; unitCents?: number;
}) {
  const identity = identities.find(row => row.sku === line.sku && row.variantId === line.variantId);
  return (
    <div className="flex items-center gap-3">
      {identity && (
        <AppImage context="product-thumb" decorative src={identity.image} width={72} height={72}
          sizes="72px" className="size-18 shrink-0 rounded-xl bg-ruah-50 object-contain" />
      )}
      <div className="min-w-0">
        {identity && <p className="text-base font-semibold">{identity.name}</p>}
        {identity && <p>{identity.color} · {identity.size}</p>}
        <p className="mt-1 text-xs text-ruah-800 [overflow-wrap:anywhere]">SKU {line.sku}</p>
        {unitCents !== undefined && <p className="mt-1 font-medium tabular-nums">{offerPrice(unitCents)} por peça</p>}
      </div>
    </div>
  );
}

export function KCart({ cart }: { cart: ExperimentalCart }) {
  const { lines, pending, quote, busy, message, readOnly } = cart;
  const status = React.useRef<HTMLDivElement>(null);
  const priced = quote && quote.status !== 'refused' ? quote : null;
  const locked = busy || readOnly;
  const proposed = pending && (
    pending.length !== lines.length || pending.some(item => !lines.some(line => sameLine(item, line)))
  ) ? pending : null;

  return (
    <div data-quote-status={quote?.status ?? 'none'} className="space-y-4 text-sm [overflow-wrap:anywhere]">
      <div ref={status} role="status" aria-atomic="true" tabIndex={-1}
        className="scroll-mt-24 rounded-xl text-ruah-800">
        {busy ? 'Atualizando carrinho…' : (
          <>
            {message && <p className="font-semibold">{message}</p>}
            {quote?.status === 'refused' && !message && <p>Cotação recusada. Revise os itens ou atualize a cotação.</p>}
            {quote?.status === 'changed' && !message && <p>As condições mudaram. Confira os valores e o prazo antes de confirmar.</p>}
            {!quote && !message && (lines.length > 0 || proposed) && <p>Atualize a cotação para conferir as condições.</p>}
            {!lines.length && !proposed && !readOnly && !message && <p>Seu carrinho está vazio.</p>}
          </>
        )}
      </div>
      {proposed && lines.length > 0 && <p className="font-semibold">Itens salvos</p>}
      <ul className="space-y-3">
        {lines.map(line => {
          const { sku, variantId, quantity } = line;
          const item = proposed ? null : priced?.lines.find(row => sameLine(row, line));
          return (
            <li key={sku} data-cart-sku={sku} data-variant-id={variantId}
              className="rounded-2xl border border-ruah-100 bg-white p-4">
              <ProductDetails identities={cart.identities} line={line} unitCents={item?.unitCents} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2">
                <QuantityControls sku={sku} quantity={quantity} readOnly={readOnly} busy={busy}
                  onChange={value => cart.setQuantity(sku, value)} />
                <button type="button" className={`${control} px-2 underline underline-offset-4`} aria-label={`Remover ${sku}`}
                  disabled={readOnly} aria-disabled={busy || undefined} onClick={() => {
                    if (locked) return;
                    status.current?.focus();
                    cart.setQuantity(sku, 0);
                  }}>
                  Remover
                </button>
                {item && <span className="font-semibold">{offerPrice(item.totalCents)}</span>}
              </div>
            </li>
          );
        })}
      </ul>
      {proposed && (
        <div className="rounded-2xl bg-white p-4">
          <p className="font-semibold">{priced ? 'Proposta para confirmação' : 'Seleção pendente de atualização'}</p>
          {proposed.map(line => {
            const item = priced?.lines.find(row => sameLine(row, line));
            return (
              <div key={line.sku} data-proposed-sku={line.sku} className="mt-3">
                <ProductDetails identities={cart.identities} line={line} unitCents={item?.unitCents} />
                <p>Quantidade proposta <output>{line.quantity}</output>{item && <> · {offerPrice(item.totalCents)}</>}</p>
              </div>
            );
          })}
        </div>
      )}
      {priced && <CartSummary subtotalCents={priced.subtotalCents} shippingCents={priced.shippingCents}
        totalCents={priced.totalCents} capacity={priced.capacity} days={priced.days} expiresAt={priced.expiresAt} />}
      <p className="text-ruah-700">Simulação sem reserva de estoque, pedido ou cobrança.</p>
      {(lines.length > 0 || readOnly || proposed) && (
        <div className="grid gap-2">
          {priced?.status === 'changed' && (
            <button type="button" className={`${control} bg-ruah-950 p-3 text-white hover:bg-ruah-800`}
              disabled={readOnly} aria-disabled={busy || undefined} onClick={() => {
                if (locked) return;
                status.current?.focus();
                cart.confirm();
              }}>
              Confirmar novas condições
            </button>
          )}
          <button type="button" className={`${control} border border-ruah-200`}
            aria-disabled={busy || undefined} onClick={() => {
              if (busy) return;
              status.current?.focus();
              cart.refresh();
            }}>
            Atualizar cotação
          </button>
        </div>
      )}
    </div>
  );
}

export function QuantityControls({ sku, quantity, busy, readOnly, onChange }: {
  sku: string;
  quantity: number;
  busy?: boolean;
  readOnly?: boolean;
  onChange: (quantity: number) => void;
}) {
  const locked = busy || readOnly;
  return (
    <div className="commerce-quantity flex items-center rounded-xl bg-ruah-50">
      <button type="button" className={control} aria-label={`Diminuir quantidade de ${sku}`}
        disabled={quantity <= 1 || readOnly} aria-disabled={busy || undefined}
        onClick={event => {
          if (locked || quantity <= 1) return;
          // The decrement button becomes disabled at one. Keep focus in the control.
          if (quantity === 2) event?.currentTarget.parentElement?.querySelector('output')?.focus();
          onChange(quantity - 1);
        }}>
        <Minus size={16} />
      </button>
      <output tabIndex={-1} aria-label={`Quantidade de ${sku}`} className="min-w-6 text-center font-semibold tabular-nums">{quantity}</output>
      <button type="button" className={control} aria-label={`Aumentar quantidade de ${sku}`}
        disabled={readOnly} aria-disabled={busy || undefined}
        onClick={() => !locked && onChange(quantity + 1)}>
        <Plus size={16} />
      </button>
    </div>
  );
}

export function CartSummary(priced: {
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  capacity?: number;
  days?: number;
  expiresAt?: string;
}) {
  const row = 'flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1';
  return (
    <dl className="commerce-summary space-y-3 rounded-2xl border border-ruah-200 bg-white p-4 text-sm text-ruah-950 tabular-nums sm:p-5 [&_dd]:ml-auto [&_dd]:text-right">
      {priced.capacity !== undefined && <div className={row}>
        <dt>Capacidade compartilhada</dt><dd>{priced.capacity} {priced.capacity === 1 ? 'peça' : 'peças'}</dd>
      </div>}
      <div className={row}><dt>Subtotal</dt><dd>{offerPrice(priced.subtotalCents)}</dd></div>
      <div className={row}><dt>Frete único</dt><dd className="font-semibold">{offerPrice(priced.shippingCents)}</dd></div>
      {priced.days !== undefined && <div className={row}>
        <dt>Prazo estimado</dt><dd className="font-semibold">{priced.days} {priced.days === 1 ? 'dia' : 'dias'}</dd>
      </div>}
      {priced.expiresAt !== undefined && <div className={`${row} text-ruah-800`}>
        <dt>Validade da cotação</dt>
        <dd><time dateTime={priced.expiresAt}>{new Date(priced.expiresAt).toLocaleString('pt-BR')}</time></dd>
      </div>}
      <div className={`${row} border-t border-ruah-200 pt-4`} aria-live="polite" aria-atomic="true">
        <dt className="text-base font-semibold">Total simulado</dt>
        <dd data-cart-total={priced.totalCents} className="font-serif text-3xl">
          <span key={priced.totalCents} className="rounded motion-safe:transition-colors motion-safe:duration-(--motion-base) motion-safe:starting:bg-areia-liturgica">
            {offerPrice(priced.totalCents)}
          </span>
        </dd>
      </div>
    </dl>
  );
}
