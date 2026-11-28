'use client';

import React from 'react';

interface StickyMobileBarProps {
  price: number;
  purchaseEnabled: boolean;
}

export function StickyMobileBar({ price, purchaseEnabled }: StickyMobileBarProps) {
  const handlePrimaryAction = () => {
    if (!purchaseEnabled) return;
    const buyNowButton = document.getElementById('buy-now') as HTMLButtonElement | null;
    if (buyNowButton) {
      buyNowButton.click();
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="fixed bottom-[calc(var(--bottom-nav-height)_+_env(safe-area-inset-bottom,0px))] left-0 right-0 z-sticky bg-white border-t border-ruah-100 p-4 md:bottom-0 lg:hidden flex items-center justify-between shadow-2xl">
       <div className="flex flex-col">
          <span className="text-xs font-bold text-ruah-300 uppercase tracking-[0.1em]">Preco Individual</span>
          <span className="text-lg font-serif italic text-accent-gold font-bold">R$ {price.toLocaleString('pt-BR')}</span>
       </div>
       <button
         type="button"
         disabled={!purchaseEnabled}
         aria-describedby={!purchaseEnabled ? 'purchase-unavailable' : undefined}
         className="bg-ruah-950 text-white px-8 py-4 rounded-xl font-bold uppercase text-xs tracking-[0.1em] active:scale-95 transition-all disabled:cursor-not-allowed disabled:opacity-50"
         onClick={handlePrimaryAction}
       >
          {purchaseEnabled ? 'Comprar Agora' : 'Compra indisponível'}
       </button>
    </div>
  );
}
