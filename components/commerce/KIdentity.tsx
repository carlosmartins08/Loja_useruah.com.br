'use client';

import React from 'react';
import type { ExperimentalCart } from '@/context/KProvider';

const action = 'min-h-11 rounded-xl bg-ruah-950 px-5 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-offset-4';

export function KIdentity({ cart }: { cart: ExperimentalCart }) {
  const { identity, busy, readOnly } = cart;
  const input = React.useRef<HTMLInputElement>(null);
  const status = React.useRef<HTMLHeadingElement>(null);

  function enter() {
    const field = input.current;
    if (!field || identity !== null || busy || readOnly) return;
    const code = field.value.trim();
    field.value = '';
    if (!code) {
      field.reportValidity();
      return;
    }
    status.current?.focus();
    cart.login(code);
  }

  return (
    <section aria-label="Sessão de teste" className="rounded-2xl border border-ruah-100 bg-white p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 ref={status} tabIndex={-1} aria-live="polite" className="text-base font-semibold">
          {identity === undefined ? (busy ? 'Consultando sessão…' : 'Sessão indisponível')
            : identity === null ? 'Visitante' : `Consumidor ${identity}`}
        </h2>
        {identity && (
          <button type="button" className={action} disabled={busy} onClick={() => {
            status.current?.focus();
            cart.logout();
          }}>
            Sair
          </button>
        )}
      </div>
      {identity === null && (
        <div className="mt-3 space-y-2">
          <label htmlFor="k-access" className="block font-semibold">Código de acesso</label>
          <p id="k-access-hint" className="text-ruah-700">Use apenas o código temporário gerado no terminal para um consumidor fictício.</p>
          <div className="flex flex-wrap gap-2">
            <input ref={input} id="k-access" type="password" autoComplete="off" required
              aria-describedby="k-access-hint" disabled={busy || readOnly}
              className="min-h-11 min-w-0 flex-1 basis-40 rounded-xl border border-ruah-500 px-3 text-base focus-visible:outline-offset-2"
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  enter();
                }
              }} />
            <button type="button" className={action} disabled={busy || readOnly} onClick={enter}>Entrar</button>
          </div>
        </div>
      )}
    </section>
  );
}
