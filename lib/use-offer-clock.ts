'use client';

import { useEffect, useState } from 'react';
import type { ExperimentalGrid } from '@/lib/storefront-view-models';

// Hydrate from the server snapshot. Wake only for the next deadline or a resumed tab.
export function useOfferClock(grid?: ExperimentalGrid) {
  const [clock, setClock] = useState(0);
  useEffect(() => {
    if (!grid) return;
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      const now = Math.max(grid.nowMs, Date.now());
      setClock(now);
      const deadlines = grid.variants.map(row => row.expiresAtMs).filter(time => time > now);
      if (deadlines.length) {
        timer = window.setTimeout(refresh, Math.min(Math.min(...deadlines) - now, 2_147_483_647));
      }
    };
    refresh();
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pageshow', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [grid]);
  return Math.max(grid?.nowMs ?? 0, clock);
}

export function offerPrice(cents: number) {
  return 'R$ ' + (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
}
