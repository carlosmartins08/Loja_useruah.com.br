'use client';

import { useEffect, useState } from 'react';
import type { ExperimentalCart } from '@/context/KProvider';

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

export function Simulation({ cart }: {cart: ExperimentalCart}) {
  const [consent, setConsent] = useState<Consent>();
  const [failure, setFailure] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    terms(undefined, controller.signal).then(setConsent).catch(() => {
      if (!controller.signal.aborted) setFailure(true);
    });
    return () => controller.abort();
  }, []);
  async function accept() {
    if (!consent || saving || cart.busy) return;
    setSaving(true);
    try { setConsent(await terms(consent.term)); }
    catch { setFailure(true); }
    finally { setSaving(false); }
  }

  return <section aria-label="Simulação de pedido" className="space-y-3 rounded-2xl border p-4">
    {failure ? <p role="alert">Não foi possível verificar o aceite. Recarregue para consultar a sessão.</p> :
      consent && <>
        <p className="whitespace-pre-line">{consent.term.text}</p>
        <p>Versão {consent.term.version}</p>
        {consent.acceptance ? <p role="status">Termo experimental aceito.</p> :
          <button type="button" disabled={saving || cart.busy} onClick={accept}
            className="rounded-xl bg-ruah-950 px-4 py-3 text-white">Aceitar termo experimental</button>}
      </>}
  </section>;
}
