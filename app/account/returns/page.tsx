'use client';

import Link from 'next/link';
import { ArrowRight, FileText, MessageCircle, Package } from 'lucide-react';

export default function ReturnsPage() {
  return (
    <div className="flex flex-col gap-12">
      <div>
        <h2 className="text-4xl font-serif italic uppercase leading-none">Trocas e Devoluções</h2>
        <p className="text-sm font-medium text-ruah-500 mt-4">A solicitação online ainda não está disponível. Consulte as regras e fale com o suporte usando o contexto do seu pedido.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          { href: '/account/orders', label: 'Consultar pedido', description: 'Localize a compra relacionada à solicitação.', icon: Package },
          { href: '/account/support', label: 'Falar com suporte', description: 'Abra um chamado autenticado com contexto do pedido.', icon: MessageCircle },
          { href: '/policies#trocas-e-devolucoes', label: 'Consultar política', description: 'Leia as condições publicadas antes de solicitar atendimento.', icon: FileText },
        ].map(({ href, label, description, icon: Icon }) => (
          <Link key={href} href={href} className="group flex flex-col gap-4 rounded-[2rem] border border-ruah-100 bg-white p-8 hover:border-accent-gold/50 transition-colors">
            <Icon size={22} className="text-accent-gold" aria-hidden="true" />
            <h3 className="text-lg font-semibold text-ruah-950">{label}</h3>
            <p className="text-sm text-ruah-500 flex-1">{description}</p>
            <span className="text-xs font-semibold uppercase tracking-[0.1em] text-accent-gold flex items-center gap-2">
              Continuar <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
