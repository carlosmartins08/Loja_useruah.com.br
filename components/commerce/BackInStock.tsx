'use client';

import React from 'react';
import { Bell } from 'lucide-react';

export function BackInStock({ productName }: { productName: string }) {
  return (
    <div className="bg-ruah-50 rounded-[2rem] p-8 border border-ruah-100">
      <div className="flex items-center gap-4 mb-6">
        <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-accent-gold shadow-sm">
          <Bell size={18} />
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-bold uppercase tracking-[0.1em] text-ruah-950">Aviso de Reposição</span>
          <span className="text-xs text-ruah-400 font-medium uppercase tracking-[0.1em]">Aviso temporariamente indisponível</span>
        </div>
      </div>

      <p role="status" className="text-xs text-ruah-500 font-medium leading-relaxed">
        Não é possível cadastrar um aviso para {productName} no momento. Consulte novamente mais tarde.
      </p>
    </div>
  );
}

