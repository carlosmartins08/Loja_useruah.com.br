import { Star, Truck, UserCircle } from 'lucide-react';
import { TrustBadgeGrid } from '@/components/shared/TrustBadgeGrid';

const BENEFITS = [
  { label: 'Arte com Propósito', detail: 'Curadoria Cristã', icon: Star },
  { label: 'Prazo por Produto', detail: 'Consulte cada item', icon: Truck },
  { label: 'Catálogo Publicado', detail: 'Peças Reais à Venda', icon: Truck },
  { label: 'Compra com Contexto', detail: 'Coleção, Preço e Leitura', icon: UserCircle },
];

export function BenefitsBar() {
  return (
    <section className="bg-ruah-50 py-12 border-b border-ruah-100">
      <div className="section-container">
        <TrustBadgeGrid items={BENEFITS} iconSize={16} compact />
      </div>
    </section>
  );
}
