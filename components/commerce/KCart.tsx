'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';
import type { ExperimentalCart } from '@/context/KProvider';
import { AppImage } from '@/components/shared/AppImage';
import { offerPrice } from '@/lib/use-offer-clock';

const control = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl font-semibold hover:bg-ruah-100 aria-disabled:text-ruah-500 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 scroll-mt-24';

export function KCart({ cart }: { cart: ExperimentalCart }) {
  const { lines, quote, busy, message, readOnly } = cart;
  const status = React.useRef<HTMLDivElement>(null);
  const priced = quote && quote.status !== 'refused' ? quote : null;
  const locked = busy || readOnly;
  const proposed = priced?.status === 'changed' && (
    priced.lines.length !== lines.length || priced.lines.some(item => !lines.some(line =>
      item.sku === line.sku && item.variantId === line.variantId && item.quantity === line.quantity))
  ) ? priced.lines : null;

  return (
    <div data-quote-status={quote?.status ?? 'none'} className="space-y-4 text-sm [overflow-wrap:anywhere]">
      <div ref={status} role="status" aria-atomic="true" tabIndex={-1}
        className="scroll-mt-24 rounded-xl text-ruah-800">
        {busy ? 'Atualizando carrinho…' : (
          <>
            {message && <p className="font-semibold">{message}</p>}
            {quote?.status === 'refused' && <p>Cotação recusada. Revise os itens ou atualize a cotação.</p>}
            {quote?.status === 'changed' && !message && <p>As condições mudaram. Confira os valores e o prazo antes de confirmar.</p>}
            {!lines.length && !proposed && !readOnly && <p>Seu carrinho está vazio.</p>}
          </>
        )}
      </div>
      {proposed && lines.length > 0 && <p className="font-semibold">Itens salvos</p>}
      <ul className="space-y-3">
        {lines.map(({ sku, variantId, quantity }) => {
          const item = proposed ? null : priced?.lines.find(row => row.sku === sku && row.variantId === variantId && row.quantity === quantity);
          return (
            <li key={sku} data-cart-sku={sku} data-variant-id={variantId}
              className="rounded-2xl border border-ruah-100 bg-white p-4">
              <div className="flex items-center gap-3">
                {item && (
                  <AppImage context="product-thumb" decorative src={item.image} width={72} height={72}
                    sizes="72px" className="size-16 shrink-0 rounded-xl bg-ruah-50 object-contain sm:size-18" />
                )}
                <div className="min-w-0">
                  {item && <p className="text-base font-semibold">{item.color} · {item.size}</p>}
                  <p className="font-mono text-xs text-ruah-700">SKU {sku}</p>
                  {item && <p className="mt-1">{offerPrice(item.unitCents)} por peça</p>}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2">
                <div className="flex items-center rounded-xl bg-ruah-50">
                  <button type="button" className={control} aria-label={`Diminuir quantidade de ${sku}`}
                    disabled={quantity <= 1 || readOnly} aria-disabled={busy || undefined}
                    onClick={() => !locked && quantity > 1 && cart.setQuantity(sku, quantity - 1)}>
                    <Minus size={16} />
                  </button>
                  <output aria-label={`Quantidade de ${sku}`} className="min-w-6 text-center font-semibold">{quantity}</output>
                  <button type="button" className={control} aria-label={`Aumentar quantidade de ${sku}`}
                    disabled={readOnly} aria-disabled={busy || undefined}
                    onClick={() => !locked && cart.setQuantity(sku, quantity + 1)}>
                    <Plus size={16} />
                  </button>
                </div>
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
          <p className="font-semibold">Proposta para confirmação</p>
          {proposed.map(item => (
            <div key={item.sku} data-proposed-sku={item.sku} className="mt-3">
              <AppImage context="product-thumb" decorative src={item.image} width={64} height={64} sizes="64px" className="mb-2 rounded-xl bg-ruah-50" />
              <p>{item.color} · {item.size} · {item.quantity} × {offerPrice(item.unitCents)} = {offerPrice(item.totalCents)}</p>
              <p className="font-mono text-xs text-ruah-700">SKU {item.sku}</p>
            </div>
          ))}
        </div>
      )}
      {priced && (
        <dl className="space-y-2 rounded-2xl bg-white p-5">
          <div className="flex flex-wrap justify-between gap-1"><dt>Subtotal</dt><dd>{offerPrice(priced.subtotalCents)}</dd></div>
          <div className="flex flex-wrap justify-between gap-1"><dt>Frete único</dt><dd>{offerPrice(priced.shippingCents)}</dd></div>
          <div className="flex flex-wrap justify-between gap-1"><dt>Prazo estimado</dt><dd>{priced.days} {priced.days === 1 ? 'dia' : 'dias'}</dd></div>
          <div className="flex flex-wrap justify-between gap-1">
            <dt>Validade da cotação</dt>
            <dd><time dateTime={priced.expiresAt}>{new Date(priced.expiresAt).toLocaleString('pt-BR')}</time></dd>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-1 border-t border-ruah-100 pt-3 font-semibold">
            <dt>Total simulado</dt><dd data-cart-total={priced.totalCents} className="font-serif text-2xl">{offerPrice(priced.totalCents)}</dd>
          </div>
        </dl>
      )}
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
